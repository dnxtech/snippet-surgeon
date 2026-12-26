# Privacy Pools v2 (0xbow)

## SDK: the docs and npm disagree
- Quickstart says the v2 SDK is not yet public and needs early access.
  https://docs.privacypools.com/introduction/quickstart
- npm has `@0xbow/privacy-pools-v2-sdk` 1.1.0 (published 2026-11-20, maintainers *-0xbow), README shows a plain
  `npm install`. So the quickstart looks stale (inference). https://www.npmjs.com/package/@0xbow/privacy-pools-v2-sdk
- Old imports of `@privacy-pools-v2/sdk` work via alias `npm:@0xbow/privacy-pools-v2-sdk@1.1.0`.

## Entry points
`PoolSessionBuilder.create|fromConfig(...)`; session methods `isKeystoreRegistered`, `registerKeystore`, `deposit`,
`discoverNotes`, `exportAccount`, `prepareTransfer`, `relayTransfer`.

## BNB Chain mainnet (56)
From https://docs.privacypools.com/deployments/bnb

| Contract | Address |
|---|---|
| PoolVault | 0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed |
| Entrypoint | 0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3 |
| Keystore | 0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71 |
| ASPRegistry | 0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0 |
| AccessRouter | 0x40a6bC296D87f71Ab31Ca3Bfb50513441fBD5160 |
| PrivacyPoolRelay | 0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461 |
| RelaySwaps | 0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8 |
| Deposit verifier | 0x49Ab3f48Ff9fa603EE81E5f28eB4214798E29862 |
| Ragequit verifier | 0x687059Fc9C2488f333e06aa72CBea7E4b1D05B57 |
| ppUSDT | 0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2 |
| PPRouter | 0x9929Ad2Edc2E0B5D59C3f5b2910812D0c8b84E16 |

- ASP: https://api-v2.0xbow.io  Relayer: https://relayer-v2-prod-149184580131.us-east1.run.app (read `/v1/details`; chain key `bsc`).
- Assets: native BNB (min 0.02), ppUSDT (min 10 shares), FDUSD (enabled, not relayed). Plain USDT is not enabled.
- Code present on chain 56 for PoolVault, Entrypoint, Keystore, ASPRegistry, Relay (2026-12-25).

## Gotchas
- **No BSC testnet deployment in the docs** (only Sepolia as testnet). Plan on mainnet with real BNB.
- SDK's built-in deployment table is Sepolia only: pass `deployment` explicitly.
- The public BSC RPC refuses `eth_getLogs`; use an archive provider (docs call an Alchemy key effectively required).
- Deposits wait for ASP approval: the quickstart says often within an hour, up to 7 days. Deposit early.
- Contracts are BUSL-1.1 (use against 0xbow-authorized deployments); SDK is MIT.

## Links
https://docs.privacypools.com/sdk · https://github.com/0xbow-io/privacy-pools-v2-monorepo · https://t.me/privacypoolspublic
