# Play Swap

A GIWA Sepolia testnet DEX interface scaffold using the public Ammora SDK.

## Stack

- Next.js 15 / React 19
- TypeScript
- `@ammora-protocol/sdk@0.3.9`
- GIWA Sepolia (chain ID `91342`)

## Current status

The initial UI includes wallet connection and chain detection. Swap actions are deliberately disabled until the exact Ammora deployment, Config, quote-asset policy and supported trading route are verified. The TAMM token address shown in the UI is:

`0x10B3Cc2fc981277Ada576891CF649D0ABA768B06`

This repository does not contain private keys, seed phrases or server-side signing credentials.

## Local development

Use Node.js 22 or 24:

```bash
npm install
npm run dev
```

## Safety and verification

- Testnet only; do not use real funds.
- Never put wallet secrets in frontend code or commit `.env`.
- Native ETH used for gas must not be assumed to be an approved swap quote asset.
- WETH and native ETH are distinct assets.
- Read deployment and Config state before enabling any transaction.
