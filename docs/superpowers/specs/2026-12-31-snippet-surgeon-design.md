# Snippet Surgeon: design

Source: [brief](../../idea-forge/2026-12-26-snippet-surgeon-brief.md). Track: AnomaPay. Deadline 2027-01-15 23:59 UTC.
Free only: no mainnet transactions, accounts, keys, hosting or publishing.

## Day-1 checks (2026-12-31, both passed)
- A record written in JavaScript (bincode layout of `ResourceWithLabel`, then `Ciphertext.encrypt`) is read back by
  the SDK's `ResourceWithLabel.fromEncrypted` with a matching commitment. A stand-in can serve real-looking records.
- Anoma has not fixed the docs: SDK still 2.0.1, PR 90 still open.
- Found on the way: SDK 2.0.1 cannot start under Node unaided (it `fetch`es a `file:` URL for its WebAssembly).

## Parts
| Part | Where | Does |
|---|---|---|
| Checker | `src/checker/` | Fetch the ten doc pages, extract `ts`/`tsx` blocks, type-check each against SDK 0.18.1, 1.0.0, 2.0.0, 2.0.1, keep only SDK-related errors, write `site/report.json` and `site/index.html` |
| Repaired examples | `examples/` | `deposit`, `send`, `withdraw`, `balance` and the HTTP client the SDK dropped, on the routes used by PR 90 |
| Stand-in | `src/standin/` | Same routes, backed by a local anvil fork of BSC with the proof check off |
| CLI | `src/cli.ts` | `check`, `swap <flow>`, `demo` |
| MCP server | `src/mcp.ts` | `list_broken_examples`, `get_fixed_example` |

## Design decisions (question → answer → source)
- Which language for the stand-in? TypeScript. No Rust, no GPL code. → brief.
- Does the client change between stand-in and Anoma's service? Only the two base URLs. → derived: makes the examples useful.
- What does the stand-in check, with proofs off? Before building a transaction it re-checks: authorization signature,
  nullifier key against the resource, owner keys against `value_ref`, token label, per-token balance, and that a
  spent note was really created on the fork. These are our re-implementation, **not Anoma's circuits**. → derived
  from the published witness code (`anomapay_erc20_witness`, read for behaviour only, not copied).
- Where does the stand-in's state live? On the fork: records and nullifiers are read from the adapter's events. → derived.
- Is the fee real? The stand-in quotes a small flat fee so the fee-output code path runs. It is made-up. → derived.
- What goes in the report? Page, block, line, error code and reason; never a doc source line. Page hash and fetch
  date. → brief ("do not republish").
- Which errors count as broken? Missing module or export; and type errors inside calls, constructions or property
  access on a symbol declared by the SDK. Errors from fragments (undeclared names, missing local files, other
  libraries) are ignored. Blocks that do not parse are listed separately and not counted. → derived.
- Licence: MIT (open decision).

## Labels
Every demo screen, the stand-in's start-up line, `README.md` and the report's "fixed" section say:
**simulated: local fork of BNB Chain, proof checking off**.

## Not in scope
Swaps and earn repairs, real proofs, any real-money transaction, hosting, publishing.
