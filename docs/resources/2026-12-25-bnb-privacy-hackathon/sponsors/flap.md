# Flap (Pool Launch)

Sources: https://docs.flap.sh/en/flap/v2/developers/pool-launch/build-on-pool-launch ,
.../deployed-contract-addresses , https://github.com/flap-sh/FlapPoolLaunchVaultExample (2026-12-25)

## Addresses
| Contract | BSC mainnet (56) | BSC testnet (97) |
|---|---|---|
| Pool Launch Portal | 0x000042108465206185A077Edc3F3fd2b49060000 | same |
| TaxTokenHelper | 0x53841c73217735F37BC1775538b03b23feFD8346 | 0xD64441e5FcD02D342B8cf6eBA10Ef6E40d0dA90f |
| AllocationStrategy | 0x000051353ef814E4779B692cb2Bb3A6Cb3710000 | same |
| TokenDockRouter | 0x000048E888aBf09f690a952E1b386b2D031a0000 | same |

The bonding-curve Portal is a different contract; do not mix them.

## Entry points
- `newLauncher(address launcherFactory, bytes data) payable returns (address)` on the Portal
- `launchTaxTokenV2(CreateTaxTokenParams, Distribution, CreatorBuyParams) payable returns (address token, address pool)`
- You implement: factory `_newLauncher`, `launcherDataSchema`, `upgradeVaultImplementation`; vault factory `newVault(token, creator, launchKind, launchParams)`.
- `factorySpecVersion()`: "lf-v1" for launcher factories, "pl-v1" for vault factories. Build on the provided base contracts.

## Gotchas
- **Mainnet beta: Launcher and Vault factories must be audited and enabled by Flap.** Build and demo on testnet.
- Testnet preview form: `/create/launcher?chain=bnb-testnet&factory=<FACTORY>` (on a BSC testnet preview that supports it).
- One launch per Launcher. Token address must end in 7777. Salt lock costs 0.01 BNB on mainnet.
- Native quote: `msg.value` must equal `poolQuote + creatorBuyQuote` exactly. Tax at most 1000 bps each way.
