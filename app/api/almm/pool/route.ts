import { NextRequest, NextResponse } from "next/server";
import { ALMMClient, createAmmoraDeploymentSource, giwaSepoliaAutoRouteDeployment, giwaSepoliaAutoRoutePoolProfiles, almmBinPoolAbi } from "@ammora-protocol/sdk";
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

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function GET(request: NextRequest) {
  try {
    const input = request.nextUrl.searchParams.get("pool")?.trim() ?? "";
    if (!isAddress(input)) return fail("Masukkan alamat pool yang valid.");
    const pool = getAddress(input);
    const rpcUrl = process.env.AMMORA_RPC_URL?.trim() || deployment.chain.rpcUrls[0];
    if (!rpcUrl) return fail("RPC GIWA Sepolia belum dikonfigurasi.", 503);

    const client = createPublicClient({ chain, transport: http(rpcUrl, { retryCount: 0 }) });
    const chainId = await client.getChainId();
    if (chainId !== 91342) return fail(`RPC chain mismatch: expected 91342, received ${chainId}.`, 503);

    const code = await client.getBytecode({ address: pool });
    if (!code || code === "0x") return fail("Alamat tersebut tidak memiliki contract code di GIWA Sepolia.");

    const contracts = deployment.contracts.liquidityMarketMaker;
    const sdk = new ALMMClient(client, pool, contracts.positionManager, contracts.binLens, clientOptions);
    const state = await sdk.getPoolState();
    const [baseSymbol, baseDecimals, quoteSymbol, quoteDecimals] = await Promise.all([
      client.readContract({ address: state.baseToken, abi: erc20Abi, functionName: "symbol" }),
      client.readContract({ address: state.baseToken, abi: erc20Abi, functionName: "decimals" }),
      client.readContract({ address: state.quoteToken, abi: erc20Abi, functionName: "symbol" }),
      client.readContract({ address: state.quoteToken, abi: erc20Abi, functionName: "decimals" }),
    ]);
    const bin = await client.readContract({
      address: pool,
      abi: almmBinPoolAbi,
      functionName: "bins",
      args: [state.activeId],
    }) as readonly [bigint, bigint, bigint, bigint, ...unknown[]];
    const [reserveBase, reserveQuote, , totalShares] = bin;

    return NextResponse.json({
      ok: true,
      chainId,
      pool,
      pair: {
        base: { address: state.baseToken, symbol: baseSymbol, decimals: Number(baseDecimals) },
        quote: { address: state.quoteToken, symbol: quoteSymbol, decimals: Number(quoteDecimals) },
      },
      binStepBps: state.binStepBps,
      activeId: state.activeId,
      currentFeeBps: state.currentFeeBps,
      status: state.status,
      reserves: { base: reserveBase.toString(), quote: reserveQuote.toString(), totalShares: totalShares.toString() },
      readOnly: true,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown ALMM pool read error";
    return fail(message, 422);
  }
}
