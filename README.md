# Play Swap

A GIWA Sepolia testnet DEX interface powered by the official Ammora ALMM SDK.

## Stack

- Next.js 15.5.29 / React 19.1.2 (patched release line)
- TypeScript
- `@ammora-protocol/sdk@0.3.9`
- GIWA Sepolia (chain ID `91342`)

## Current implementation

- Wallet connection and GIWA Sepolia chain detection.
- Swap, Pools, Create Pool, and Liquidity sections.
- Read-only ALMM pool-state lookup at `GET /api/almm/pool?pool=0x...`.
- Read-only ALMM preflight at `POST /api/almm/preflight`.
- Transaction planning at `POST /api/almm/plan` for:
  - Exact-input ALMM swap with a 50 bps slippage bound.
  - Factory-backed pool creation.
  - Strategy position creation around the active bin.
  - Add liquidity to an existing position NFT.
  - Remove liquidity from an existing position NFT.
- ERC-20 metadata reads and exact SDK-generated approval requirements.
- Browser-wallet transaction signing only; no server-side private keys or signing credentials.
- Client-side transaction simulation before each wallet request and receipt-status checks.
- Local-session transaction links to the GIWA Sepolia explorer.

## Important limitations

This is an incremental testnet implementation, not a production-ready exchange. Pool discovery and NFT position enumeration are not yet implemented; users must supply an ALMM pool address and, for existing liquidity positions, a position NFT ID. The pool inspector is read-only and does not independently establish factory provenance. Write planners rely on the SDK's deployment profile and pool validation.

The UI currently does not show a USD valuation, token list registry, multi-pool routing, price impact aggregation, or persistent transaction history. Swap quotes are indicative and can change before execution. Liquidity creation uses the SDK's strategy planner with a symmetric range around the active bin. Adding liquidity retains the position's existing bin range and weights. Removal follows the SDK's position-withdrawal planner.

Before mainnet or production use, independently review the deployed Factory and dependency runtime code, deployment generation, token policies, transaction planners, RPC reliability, and explorer configuration. Do not treat a successful read or predicted pool address as proof of a reviewed deployment.

## Local development

Use Node.js 22 or 24:

```bash
npm install
npm run dev
```

Set `AMMORA_RPC_URL` only to a trusted GIWA Sepolia RPC if the SDK's published endpoint is unavailable. Never put a private key, seed phrase, or wallet secret in `.env`, frontend code, or Git.

## Safety

- GIWA Sepolia testnet only.
- Use test tokens only.
- Never share a private key or seed phrase.
- Review every token approval and wallet confirmation.
- A predicted pool address is not proof that a pool exists on-chain.
