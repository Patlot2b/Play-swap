# Play Swap

A read-only DEX interface prototype for exploring Ammora ALMM on GIWA Sepolia.

## Stack

- Next.js 15 / React 19
- TypeScript
- `@ammora-protocol/sdk@0.3.9`
- GIWA Sepolia (chain ID `91342`)

## Current implementation

- Wallet connection and chain detection.
- Swap, Pools, and Create Pool sections.
- TAMM token explorer link and copy-address control.
- Explicit read-only status; no approvals or transaction submission.
- No unverified Factory, Config, WETH or quote-token address is hard-coded.

TAMM token address:

`0x10B3Cc2fc981277Ada576891CF649D0ABA768B06`

## Local development

Use Node.js 22 or 24:

```bash
npm install
npm run dev
```

## Verification notes

The Ammora SDK 0.3.9 documentation describes ALMM pool creation as a token-pair operation with a preflight that checks supported assets, allowed bin step and duplicate pool state. The public SDK quickstart also requires selecting one deployment generation and verifying live contract runtime/state before preparing a transaction.

This repository does not yet connect the ALMM read provider or execute any SDK planner. The quote asset and GIWA Sepolia Factory must be verified before adding a transaction flow. Native ETH for gas is not automatically an ERC-20 quote token, and no WETH address is assumed.

- Testnet only; do not use real funds.
- Never put wallet secrets in frontend code or commit `.env`.
- Do not interpret a UI status or SDK preview as an on-chain transaction.
