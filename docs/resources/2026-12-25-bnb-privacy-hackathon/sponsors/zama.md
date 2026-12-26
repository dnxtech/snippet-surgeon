# Zama (FHEVM)

## Addresses — BSC testnet, chain 97
From https://docs.zama.org/protocol/solidity-guides/foundry/reference/chains-and-rpc (2026-12-25)

| Contract | Address |
|---|---|
| ACL | 0x9Adac873Ae2f737AF011f0778305Cff0B220ac36 |
| FHEVMExecutor | 0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08 |
| InputVerifier | 0xDd378841F0125656b97818d9d371e1027Df4c424 |
| KMSVerifier | 0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB |
| ProtocolConfig | 0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED |
| Decryption (gateway) | 0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478 |
| InputVerification (gateway) | 0x483b9dE06E4E4C7D35CCf5837A1668487406D955 |
| Confidential token registry | 0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43 |
| cUSDCMock | 0xbD875FBC6048461f703691793049Da082CeF9e78 |
| USDCMock | 0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc |

Last three come from the hackathon page links. Relayer: https://relayer.testnet.zama.org
Code present on chain 97 (checked 2026-12-25): ACL, Executor, InputVerifier, KMSVerifier, registry, cUSDCMock, USDCMock.

## Integration
- Inherit `ZamaBscConfig` (56, 97, 31337) or `ZamaMultiChainConfig` from `@fhevm/solidity/config/ZamaConfig.sol`.
  Imports: `FHE`, `euint64` from `@fhevm/solidity/lib/FHE.sol`. Other chains revert.
  https://docs.zama.org/protocol/solidity-guides/confidential-smart-contracts/configure
- npm latest: `@fhevm/solidity` 0.13.4, `@zama-fhe/sdk` 3.10.0, `@fhevm/hardhat-plugin-v3` 0.14.2.

## Gotchas
- Decryption requests may be publicly visible on the gateway, so *who reads* can leak. Source: the Hesokuri gallery
  entry's own account (https://www.hackquest.io/projects/Hesokuri). Not verified against Zama docs.
- The Hardhat template is preconfigured for Sepolia; add a chain-97 network yourself.
- The template says its plugin encrypts/decrypts on local dev networks only, so use the SDK for the live demo.
  https://github.com/zama-ai/fhevm-hardhat-template

## Links
- Docs https://docs.zama.org/protocol (add `.md` to pages; index at /llms.txt)
- Foundry quickstart https://docs.zama.org/protocol/solidity-guides/foundry/quickstart
- Foundry tutorial https://docs.zama.org/protocol/solidity-guides/foundry/tutorial
- Hardhat tutorial https://docs.zama.org/protocol/solidity-guides/hardhat/tutorial
- Templates https://github.com/zama-ai/fhevm-foundry-template , https://github.com/zama-ai/fhevm-hardhat-template
- SDK https://docs.zama.org/protocol/sdk
- OpenZeppelin confidential contracts https://github.com/OpenZeppelin/openzeppelin-confidential-contracts
- Agent skills https://github.com/zama-ai/skills (`npx skills add zama-ai/skills`)
- Indexing transfers https://docs.goldsky.com/turbo-pipelines/sources/zama-decrypted-transfers
