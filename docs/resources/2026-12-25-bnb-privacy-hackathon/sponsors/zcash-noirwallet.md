# Shielded Labs × NoirWallet (ZEC)

- `pnpm add @rhea-finance/zcash-wallet-adapter` (npm 0.2.14). https://github.com/NoirWallet/zcash-wallet-adapter
- `new NoirZcashWalletAdapter({network})`, `WalletStore`, `signAndSendTransaction({to, amount, memo, fundingSource})`.
  Subpaths: /react, /walletconnect, /aggregation (cross-chain via RHEA).
- Memo up to 512 bytes, private only to shielded recipients. Use `fundingSource: 'shielded'`.
- Mainnet and testnet are separate wallet builds. The WalletConnect path requests mainnet only.
- No signTransaction (PCZT). The repo has **no selected project license** yet.
- Also: https://zknoir.com/ · https://zcash.readthedocs.io/ · https://shieldedlabs.net/
