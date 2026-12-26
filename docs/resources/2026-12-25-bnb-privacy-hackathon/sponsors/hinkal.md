# Hinkal

Source: https://hinkal.io/docs/choose-your-integration-comparison (2026-12-25)

| Path | Custody | Note |
|---|---|---|
| SDK | user keeps wallet, proving client-side | TypeScript/Web, React Native, Go, iOS, Android |
| API | you keep wallet; enclave holds shielded key | REST, optional partner key |
| WaaS | Hinkal enclave custodies user wallets | REST, Ed25519 X-Stamp, base https://api.hinkal.io |
| MCP | custodial wallet for the agent's user | `@hinkal/mcp` (npm 0.0.8), Node 18+, stdio; call `list_chains` |

## Gotchas
- Track requires BNB **mainnet**: real funds.
- MCP and WaaS are custodial. Say so in the privacy model.
- Gap: no Hinkal contract addresses or BNB token list in the pages read.

## Links
/docs/hinkal-sdk-hinkal-sdk · /docs/hinkal-api-api-reference · /docs/hinkal-waas-quick-start · /docs/hinkal-mcp-overview (all on hinkal.io)
