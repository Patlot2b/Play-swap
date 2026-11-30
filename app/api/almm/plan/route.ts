import { NextRequest, NextResponse } from "next/server";
import {
  ALMMClient,
  ALMMFactoryClient,
  createAmmoraDeploymentSource,
  giwaSepoliaAutoRouteDeployment,
  giwaSepoliaAutoRoutePoolProfiles,
  planERC20Approvals,
} from "@ammora-protocol/sdk";
import {
  createPublicClient,
  defineChain,
  erc20Abi,
  getAddress,
  http,
  isAddress,
  parseUnits,
  type Address,
  type PublicClient,
} from "viem";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deployment = giwaSepoliaAutoRouteDeployment;
const chain = defineChain({
  id: deployment.chain.id,
  name: deployment.chain.name,
  nativeCurrency: deployment.chain.nativeCurrency,
  rpcUrls: { default: { http: deployment.chain.rpcUrls } },
  ...(deployment.chain.blockExplorerUrl
    ? { blockExplorers: { default: { name: "GIWA Explorer", url: deployment.chain.blockExplorerUrl } } }
    : {}),
});
const clientOptions = {
  deploymentSource: createAmmoraDeploymentSource([deployment]),
  factoryProfiles: giwaSepoliaAutoRoutePoolProfiles,
};

type Transaction = { to: Address; data: `0x${string}`; value?: bigint };
const json = (value: unknown) => JSON.parse(JSON.stringify(value, (_key, item) =>
  typeof item === "bigint" ? item.toString() : item,
));
const fail = (message: string, status = 400) =>
  NextResponse.json({ ok: false, error: message }, { status });
const isInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;

async function tokenInfo(client: PublicClient, address: Address) {
  const [symbol, decimals] = await Promise.all([
    client.readContract({ address, abi: erc20Abi, functionName: "symbol" }),
    client.readContract({ address, abi: erc20Abi, functionName: "decimals" }),
  ]);
  return { address, symbol, decimals: Number(decimals) };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const action = String(body?.action ?? "");
    const callerInput = String(body?.account ?? "").trim();
    if (!isAddress(callerInput)) return fail("Connect wallet dengan address yang valid.");
    const caller = getAddress(callerInput);

    const rpcUrl = process.env.AMMORA_RPC_URL?.trim() || deployment.chain.rpcUrls[0];
    if (!rpcUrl) return fail("RPC GIWA Sepolia belum tersedia.", 503);
    const client = createPublicClient({ chain, transport: http(rpcUrl, { retryCount: 0 }) });
    const chainId = await client.getChainId();
    if (chainId !== 91342) return fail(`RPC chain mismatch: expected 91342, received ${chainId}.`, 503);

    const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
    const contracts = deployment.contracts.liquidityMarketMaker;
    const sdkFor = async (poolInput: unknown) => {
      const input = String(poolInput ?? "").trim();
      if (!isAddress(input)) throw new Error("Masukkan alamat ALMM pool yang valid.");
      const pool = getAddress(input);
      const code = await client.getBytecode({ address: pool });
      if (!code || code === "0x") throw new Error("Alamat pool tidak memiliki contract code di GIWA Sepolia.");
      const sdk = new ALMMClient(client, pool, contracts.positionManager, contracts.binLens, clientOptions);
      const state = await sdk.getPoolState();
      return { pool, sdk, state };
    };

    if (action === "quote" || action === "swap") {
      const { pool, sdk, state } = await sdkFor(body.pool);
      const baseForQuote = body.direction === "base-for-quote";
      const [base, quote] = await Promise.all([
        tokenInfo(client, state.baseToken),
        tokenInfo(client, state.quoteToken),
      ]);
      const input = baseForQuote ? base : quote;
      const output = baseForQuote ? quote : base;
      const amountText = String(body.amountIn ?? "").trim();
      if (!/^\\d+(\\.\\d+)?$/.test(amountText) || (amountText.split(".")[1]?.length ?? 0) > input.decimals) {
        return fail(`Jumlah input harus angka desimal dengan maksimal ${input.decimals} digit pecahan.`);
      }
      const includedAmountIn = parseUnits(amountText, input.decimals);
      if (includedAmountIn <= BigInt(0)) return fail("Jumlah input harus lebih besar dari nol.");

      if (action === "quote") {
        const quoteResult = await sdk.quoteExactInput(includedAmountIn, baseForQuote);
        return NextResponse.json(json({
          ok: true, action, chainId, pool,
          pair: { base, quote }, direction: body.direction,
          amountIn: includedAmountIn, amountOut: quoteResult.amountOut,
          amountInLeft: quoteResult.amountInLeft,
          activeId: state.activeId, currentFeeBps: state.currentFeeBps,
        }));
      }

      const plan = await sdk.planSwapExactInput({
        includedAmountIn,
        baseForQuote,
        allowPartialFill: true,
        slippageBps: 50,
        recipient: caller,
        deadline,
      });
      const approvalPlans = await planERC20Approvals(client, caller, plan.approvalRequirements);
      const approvalTransactions = approvalPlans.flatMap((item) => item.transactions);
      for (const tx of approvalTransactions) {
        await client.call({ account: caller, ...tx });
      }
      if (approvalTransactions.length === 0) {
        await client.call({ account: caller, ...plan.transaction });
      }
      return NextResponse.json(json({
        ok: true, action, chainId, pool, pair: { base, quote },
        direction: body.direction, quote: plan.quote,
        approvalTransactions, transaction: plan.transaction,
        review: {
          recipient: caller, slippageBps: 50,
          note: "Exact SDK approval only. Requote after approvals; transaction must be confirmed in the connected wallet.",
        },
      }));
    }

    if (action === "create-pool") {
      const baseInput = String(body.baseToken ?? "").trim();
      const quoteInput = String(body.quoteToken ?? "").trim();
      if (!isAddress(baseInput) || !isAddress(quoteInput)) return fail("Masukkan dua address ERC-20 yang valid.");
      const baseToken = getAddress(baseInput);
      const quoteToken = getAddress(quoteInput);
      if (baseToken.toLowerCase() === quoteToken.toLowerCase()) return fail("Base dan quote token tidak boleh sama.");
      const binStepBps = Number(body.binStepBps);
      const activeId = Number(body.activeId ?? 0);
      if (!isInteger(binStepBps, 1, 10000) || !Number.isSafeInteger(activeId)) return fail("Bin step atau active ID tidak valid.");
      const factory = deployment.contracts.liquidityMarketMaker.factory;
      const [factoryCode, baseCode, quoteCode] = await Promise.all([
        client.getBytecode({ address: factory }),
        client.getBytecode({ address: baseToken }),
        client.getBytecode({ address: quoteToken }),
      ]);
      if (!factoryCode || factoryCode === "0x") return fail("ALMM Factory tidak memiliki code pada GIWA Sepolia.", 503);
      if (!baseCode || baseCode === "0x" || !quoteCode || quoteCode === "0x") return fail("Kedua token harus berupa kontrak ERC-20 di GIWA Sepolia.");
      const [base, quote] = await Promise.all([tokenInfo(client, baseToken), tokenInfo(client, quoteToken)]);
      const factoryClient = new ALMMFactoryClient(client, factory, clientOptions);
      const plan = await factoryClient.planCreatePool({ baseToken, quoteToken, binStepBps, activeId });
      await client.call({ account: caller, ...plan.transaction });
      return NextResponse.json(json({
        ok: true, action, chainId, factory, base, quote, binStepBps, activeId,
        predictedPool: plan.predictedPool, approvalTransactions: [],
        transaction: plan.transaction,
      }));
    }

    if (action === "create-position") {
      const { pool, sdk, state } = await sdkFor(body.pool);
      const [base, quote] = await Promise.all([
        tokenInfo(client, state.baseToken), tokenInfo(client, state.quoteToken),
      ]);
      const baseText = String(body.baseAmount ?? "0").trim();
      const quoteText = String(body.quoteAmount ?? "0").trim();
      const width = Number(body.width ?? 2);
      if (!/^\\d+(\\.\\d+)?$/.test(baseText) || !/^\\d+(\\.\\d+)?$/.test(quoteText)) return fail("Jumlah token tidak valid.");
      if (!isInteger(width, 1, 20)) return fail("Range width harus 1 sampai 20 bin.");
      const totalBaseAmount = parseUnits(baseText, base.decimals);
      const totalQuoteAmount = parseUnits(quoteText, quote.decimals);
      if (totalBaseAmount === BigInt(0) && totalQuoteAmount === BigInt(0)) return fail("Isi minimal satu jumlah token.");
      const plan = await sdk.planCreateStrategyPosition({
        lowerBinId: state.activeId - width,
        upperBinId: state.activeId + width,
        totalBaseAmount, totalQuoteAmount,
        strategy: 0,
        shareSlippageBps: 100,
        maxActiveBinSlippage: 5,
        recipient: caller,
        deadline,
      });
      const approvalPlans = await planERC20Approvals(client, caller, plan.approvalRequirements);
      const approvalTransactions = approvalPlans.flatMap((item) => item.transactions);
      for (const tx of approvalTransactions) await client.call({ account: caller, ...tx });
      if (approvalTransactions.length === 0) await client.call({ account: caller, ...plan.transaction });
      return NextResponse.json(json({
        ok: true, action, chainId, pool, pair: { base, quote }, activeId: state.activeId,
        range: { lower: state.activeId - width, upper: state.activeId + width },
        quote: plan.quote, approvalTransactions, transaction: plan.transaction,
      }));
    }

    if (action === "add-liquidity") {
      const { pool, sdk, state } = await sdkFor(body.pool);
      const tokenIdText = String(body.tokenId ?? "");
      if (!/^\\d+$/.test(tokenIdText) || BigInt(tokenIdText) <= BigInt(0)) return fail("Position NFT ID tidak valid.");
      const tokenId = BigInt(tokenIdText);
      const [base, quote] = await Promise.all([
        tokenInfo(client, state.baseToken), tokenInfo(client, state.quoteToken),
      ]);
      const baseText = String(body.baseAmount ?? "0").trim();
      const quoteText = String(body.quoteAmount ?? "0").trim();
      if (!/^\\d+(\\.\\d+)?$/.test(baseText) || !/^\\d+(\\.\\d+)?$/.test(quoteText)) return fail("Jumlah token tidak valid.");
      const totalBaseAmount = parseUnits(baseText, base.decimals);
      const totalQuoteAmount = parseUnits(quoteText, quote.decimals);
      if (totalBaseAmount === BigInt(0) && totalQuoteAmount === BigInt(0)) return fail("Isi minimal satu jumlah token.");
      const context = await sdk.getPositionContext(tokenId, caller);
      const binIds: number[] = [];
      for (let id = context.lowerBinId; id <= context.upperBinId; id += 1) binIds.push(id);
      if (binIds.length === 0 || binIds.length > 64) return fail("Range posisi harus berisi 1 sampai 64 bin.");
      const plan = await sdk.planAddLiquidityByWeight({
        tokenId, caller, totalBaseAmount, totalQuoteAmount,
        weights: binIds.map((binId) => ({ binId, baseWeight: BigInt(1), quoteWeight: BigInt(1) })),
        shareSlippageBps: 100, deadline,
      });
      const approvalPlans = await planERC20Approvals(client, caller, plan.approvalRequirements);
      const approvalTransactions = approvalPlans.flatMap((item) => item.transactions);
      for (const tx of approvalTransactions) await client.call({ account: caller, ...tx });
      if (approvalTransactions.length === 0) await client.call({ account: caller, ...plan.transaction });
      return NextResponse.json(json({
        ok: true, action, chainId, pool, tokenId, pair: { base, quote },
        quote: plan.quote, approvalTransactions, transaction: plan.transaction,
      }));
    }

    if (action === "remove-liquidity") {
      const { pool, sdk } = await sdkFor(body.pool);
      const tokenIdText = String(body.tokenId ?? "");
      if (!/^\\d+$/.test(tokenIdText) || BigInt(tokenIdText) <= BigInt(0)) return fail("Position NFT ID tidak valid.");
      const shareBps = Number(body.shareBps);
      if (!isInteger(shareBps, 1, 10000)) return fail("Persentase penarikan harus 1 sampai 10000 bps.");
      const tokenId = BigInt(tokenIdText);
      const plan = await sdk.planRemovePositionLiquidity({
        tokenId, shareBps, caller, recipient: caller, deadline,
      });
      const approvalPlans = await planERC20Approvals(client, caller, plan.approvalRequirements);
      const approvalTransactions = approvalPlans.flatMap((item) => item.transactions);
      for (const tx of approvalTransactions) await client.call({ account: caller, ...tx });
      const transactions = plan.transactions;
      if (!Array.isArray(transactions) || transactions.length === 0) return fail("SDK tidak mengembalikan rencana penarikan yang valid.", 422);
      return NextResponse.json(json({
        ok: true, action, chainId, pool, tokenId, shareBps,
        quote: plan.quote, approvalTransactions, transactions,
      }));
    }

    return fail("Action tidak dikenal.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown ALMM planning error";
    return fail(message, 422);
  }
}
