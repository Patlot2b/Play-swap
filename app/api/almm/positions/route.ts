import { NextRequest, NextResponse } from "next/server";
import {
  almmPositionManagerAbi,
  giwaSepoliaAutoRouteDeployment,
} from "@ammora-protocol/sdk";
import {
  ContractFunctionRevertedError,
  ExecutionRevertedError,
  createPublicClient,
  defineChain,
  getAddress,
  http,
  isAddress,
  parseAbiItem,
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
const transferEvent = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
);
const BLOCK_CHUNK = BigInt(50_000);
const CHUNKS_PER_PAGE = 8;

const isRevert = (error: unknown): boolean => {
  let current: unknown = error;
  const seen = new Set<unknown>();
  while (current && !seen.has(current)) {
    seen.add(current);
    if (current instanceof ContractFunctionRevertedError || current instanceof ExecutionRevertedError) return true;
    current = typeof current === "object" && "cause" in current
      ? (current as { cause?: unknown }).cause
      : undefined;
  }
  return false;
};

const json = (value: unknown) => JSON.parse(JSON.stringify(value, (_key, item) =>
  typeof item === "bigint" ? item.toString() : item,
));

const fail = (message: string, status = 400) =>
  NextResponse.json({ ok: false, error: message }, { status });

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const ownerInput = String(params.get("owner") ?? "").trim();
    if (!isAddress(ownerInput)) return fail("Alamat wallet tidak valid.");
    const owner = getAddress(ownerInput);

    const rpcUrl = process.env.AMMORA_RPC_URL?.trim() || deployment.chain.rpcUrls[0];
    if (!rpcUrl) return fail("RPC GIWA Sepolia belum tersedia.", 503);
    const client = createPublicClient({ chain, transport: http(rpcUrl, { retryCount: 0 }) });
    const chainId = await client.getChainId();
    if (chainId !== 91342) return fail(`RPC chain mismatch: expected 91342, received ${chainId}.`, 503);

    const manager = deployment.contracts.liquidityMarketMaker.positionManager;
    const head = await client.getBlockNumber({ cacheTime: 0 });
    const startBlock = deployment.startBlock;
    const requestedFrom = params.get("fromBlock");
    let fromBlock = requestedFrom ? BigInt(requestedFrom) : startBlock;
    if (fromBlock < startBlock || fromBlock > head) return fail("Rentang block untuk pemindaian posisi tidak valid.");

    const maxSpan = BLOCK_CHUNK * BigInt(CHUNKS_PER_PAGE);
    const scanEnd = fromBlock + maxSpan - BigInt(1) > head
      ? head
      : fromBlock + maxSpan - BigInt(1);
    const candidateIds = new Set<bigint>();

    for (let start = fromBlock; start <= scanEnd; start += BLOCK_CHUNK) {
      const end = start + BLOCK_CHUNK - BigInt(1) > scanEnd
        ? scanEnd
        : start + BLOCK_CHUNK - BigInt(1);
      const logs = await client.getLogs({
        address: manager,
        event: transferEvent,
        args: { to: owner },
        fromBlock: start,
        toBlock: end,
      });
      for (const log of logs) {
        if (log.args.tokenId !== undefined) candidateIds.add(log.args.tokenId);
      }
    }

    const positions: Array<{
      tokenId: string;
      pool: string;
      lowerBinId: number;
      upperBinId: number;
    }> = [];

    for (const tokenId of [...candidateIds].sort((a, b) => a < b ? -1 : a > b ? 1 : 0)) {
      const currentOwner = await client.readContract({
        address: manager,
        abi: almmPositionManagerAbi,
        functionName: "ownerOf",
        args: [tokenId],
        blockNumber: head,
      }).catch((error: unknown) => {
        if (isRevert(error)) return null;
        throw error;
      });
      if (!currentOwner || currentOwner.toLowerCase() !== owner.toLowerCase()) continue;

      const context = await client.readContract({
        address: manager,
        abi: almmPositionManagerAbi,
        functionName: "positions",
        args: [tokenId],
        blockNumber: head,
      }) as readonly unknown[];
      positions.push({
        tokenId: tokenId.toString(),
        pool: String(context[0]),
        lowerBinId: Number(context[1]),
        upperBinId: Number(context[2]),
      });
    }

    const nextFromBlock = scanEnd < head ? scanEnd + BigInt(1) : null;
    return NextResponse.json(json({
      ok: true,
      chainId,
      owner,
      manager,
      snapshotBlock: head,
      scannedFromBlock: fromBlock,
      scannedToBlock: scanEnd,
      nextFromBlock,
      positions,
    }));
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Gagal membaca posisi ALMM.", 422);
  }
}
