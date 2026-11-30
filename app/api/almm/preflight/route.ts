import { NextRequest, NextResponse } from "next/server";
import { ALMMFactoryClient, createAmmoraDeploymentSource, giwaSepoliaAutoRouteDeployment, giwaSepoliaAutoRoutePoolProfiles } from "@ammora-protocol/sdk";
import { createPublicClient, defineChain, erc20Abi, getAddress, http, isAddress } from "viem";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const deployment = giwaSepoliaAutoRouteDeployment;
const chain = defineChain({
  id: deployment.chain.id,
  name: deployment.chain.name,
  nativeCurrency: deployment.chain.nativeCurrency,
  rpcUrls: { default: { http: deployment.chain.rpcUrls } },
  ...(deployment.chain.blockExplorerUrl ? { blockExplorers: { default: { name: "GIWA Explorer", url: deployment.chain.blockExplorerUrl } } } : {}),
});
const clientOptions = {
  deploymentSource: createAmmoraDeploymentSource([deployment]),
  factoryProfiles: giwaSepoliaAutoRoutePoolProfiles,
};

function jsonError(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const baseInput = String(body?.baseToken ?? "").trim();
    const quoteInput = String(body?.quoteToken ?? "").trim();
    const stepInput = Number(body?.binStepBps);
    const activeInput = body?.activeId === undefined || body?.activeId === "" ? 0 : Number(body.activeId);

    if (!isAddress(baseInput) || !isAddress(quoteInput)) return jsonError("Masukkan dua contract address ERC-20 yang valid.");
    const baseToken = getAddress(baseInput);
    const quoteToken = getAddress(quoteInput);
    if (baseToken.toLowerCase() === quoteToken.toLowerCase()) return jsonError("Base token dan quote token tidak boleh sama.");
    if (!Number.isSafeInteger(stepInput) || stepInput <= 0 || stepInput > 10000) return jsonError("Bin step harus berupa bilangan bulat positif dalam rentang yang valid.");
    if (!Number.isSafeInteger(activeInput)) return jsonError("Active ID harus berupa bilangan bulat.");

    const rpcUrl = process.env.AMMORA_RPC_URL?.trim() || deployment.chain.rpcUrls[0];
    if (!rpcUrl) return jsonError("RPC GIWA Sepolia belum dikonfigurasi.", 503);
    const client = createPublicClient({ chain, transport: http(rpcUrl, { retryCount: 0 }) });
    const actualChainId = await client.getChainId();
    if (actualChainId !== 91342) return jsonError(`RPC chain mismatch: expected 91342, received ${actualChainId}.`, 503);

    const factoryAddress = deployment.contracts.liquidityMarketMaker.factory;
    const [factoryCode, baseCode, quoteCode] = await Promise.all([
      client.getBytecode({ address: factoryAddress }),
      client.getBytecode({ address: baseToken }),
      client.getBytecode({ address: quoteToken }),
    ]);
    if (!factoryCode || factoryCode === "0x") return jsonError("ALMM Factory tidak ditemukan pada RPC GIWA Sepolia.", 503);
    if (!baseCode || baseCode === "0x") return jsonError("Base token tidak memiliki contract code pada GIWA Sepolia.");
    if (!quoteCode || quoteCode === "0x") return jsonError("Quote token tidak memiliki contract code pada GIWA Sepolia.");

    const readToken = async (address: `0x${string}`) => {
      const [symbol, decimals] = await Promise.all([
        client.readContract({ address, abi: erc20Abi, functionName: "symbol" }),
        client.readContract({ address, abi: erc20Abi, functionName: "decimals" }),
      ]);
      return { address, symbol, decimals: Number(decimals) };
    };
    const [base, quote] = await Promise.all([readToken(baseToken), readToken(quoteToken)]);
    const factory = new ALMMFactoryClient(client, factoryAddress, clientOptions);
    const plan = await factory.planCreatePool({
      baseToken,
      quoteToken,
      binStepBps: stepInput,
      activeId: activeInput,
    });

    return NextResponse.json({
      ok: true,
      mode: "read-only-preflight",
      chainId: actualChainId,
      factory: factoryAddress,
      base,
      quote,
      binStepBps: stepInput,
      activeId: activeInput,
      predictedPool: plan.predictedPool,
      transactionPrepared: false,
      transactionSent: false,
      note: "SDK preflight succeeded. This is not a runtime-pin audit or an on-chain pool creation.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown ALMM preflight error";
    return jsonError(message, 422);
  }
}
