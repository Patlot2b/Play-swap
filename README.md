# Play Swap

A GIWA Sepolia interface prototype powered by the official Ammora ALMM SDK.

## Stack

- Next.js 15 / React 19
- TypeScript
- `@ammora-protocol/sdk@0.3.9`
- GIWA Sepolia (chain ID `91342`)

## Current implementation

- Wallet connection and GIWA Sepolia chain detection.
- Swap, Pools, and Create Pool sections.
- Server-side, read-only ALMM pool-creation preflight at `POST /api/almm/preflight`.
- Token contract-code and ERC-20 metadata checks.
- Ammora SDK `ALMMFactoryClient.planCreatePool` preflight and predicted pool address.
- No private keys, seed phrases, or server-side signing credentials.

## Current limitations

The preflight endpoint does not submit transactions, create pools, approve tokens, or move funds. A successful preflight is not an on-chain deployment or a complete runtime-code-hash audit.

Before enabling pool creation or swaps, the next steps are:

1. Complete the official GIWA Sepolia deployment/runtime verification for the selected Ammora generation.
2. Verify the Factory and all ALMM dependencies against reviewed runtime pins.
3. Add read-only pool discovery and pool-state views.
4. Add SDK quote and transaction planners with browser-wallet signing only after the deployment checks pass.
5. Add liquidity management and swap flows with explicit user confirmation and transaction receipt verification.

The interface accepts ERC-20 token addresses for preflight. Native ETH used for gas is not itself an ERC-20 token address; do not assume that it is a supported quote asset.

## Local development

Use Node.js 22 or 24:

```bash
npm install
npm run dev
```

## Safety

- GIWA Sepolia testnet only.
- Never put wallet secrets in frontend code or commit `.env`.
- Never share a private key or seed phrase.
- A predicted pool address is not proof that a pool exists on-chain.
