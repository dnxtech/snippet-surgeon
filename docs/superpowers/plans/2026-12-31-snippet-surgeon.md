# Snippet Surgeon: plan

Built by one agent in one session (to save usage), so tasks are listed with their gates only. No task deploys,
moves funds or needs a key, so there is no manifest and no human gate.

Stack: Node 26, TypeScript, `tsx`, `node:test`, viem 2.x, `@anomaorg/anoma-app-sdk` 2.0.1,
`@modelcontextprotocol/sdk`, Foundry (`anvil`).

| # | Task | Files | Gate |
|---|---|---|---|
| 1 | Scaffold and Node loader shim | `package.json`, `tsconfig.json`, `.gitignore`, `src/node-wasm.ts` | `npm run typecheck` |
| 2 | Stand-in: parameters to transaction, rule checks, record encoding | `src/standin/{record,transaction,checks}.ts`, `test/standin.test.ts` | `npm test` |
| 3 | Repaired examples | `examples/{client,keys,deposit,send,withdraw,balance}.ts` | `npm run typecheck` |
| 4 | Stand-in server, fork harness, end-to-end | `src/standin/{fork,server}.ts`, `src/demo.ts`, `test/e2e.test.ts` | `npm run test:e2e`: deposit, send, recipient balance, withdraw, refused forgeries |
| 5 | Doc checker and report | `src/checker/{fetch,extract,typecheck,report}.ts`, `test/checker.test.ts` | `npm test`; `npm run check` writes `site/` |
| 6 | CLI and MCP server | `src/cli.ts`, `src/mcp.ts`, `test/cli.test.ts` | `npm test` |
| 7 | README, CI workflow, submission draft | `README.md`, `LICENSE`, `.github/workflows/check.yml`, `docs/gates/submission-draft.md` | commands in the README run as written |
| 8 | Independent review, fixes | — | all gates again |

Commit after each task or pair of tasks.
