# Snippet Surgeon: finds AnomaPay's broken code examples and hands you working ones

## Problem
A developer on their first AnomaPay day copies the official build guide and its imports fail: across the SDK
section of the docs, 27 of the 50 imported names are not exported by the current version (2.0.1). Hackathon
builders have filed public issues asking how to reach the backend
([#88](https://github.com/anoma/anoma-app-sdk/issues/88), [#89](https://github.com/anoma/anoma-app-sdk/issues/89)).

## Solution
It flags the AnomaPay doc examples that no longer compile against the current SDK, and gives developers and coding agents working replacements.

## Must-have demo features
1. **Doc check, published as a web page.** Fetch the ten pages of the docs' SDK section, type-check each code block
   against a chosen SDK version (0.18.1, 1.0.0, 2.0.0, 2.0.1), and report each failing line with page, block and
   reason, plus each page's fetch date and content hash. One command, and a scheduled CI job in our repo so a new SDK
   release is checked without anyone asking. The static report page is the submission's app website.
2. **Repaired deposit, private send and withdraw.** Hand-written replacements plus the few backend and indexer HTTP
   calls the SDK dropped. Served as plain files and as an MCP tool, so a coding agent reads them instead of the stale
   page. Swaps and earn are flagged, not repaired.
3. **Proof they run, with no money.** A local stand-in for the backend and indexer on an anvil fork of BNB Smart
   Chain, with Anoma's contracts deployed fresh against the mock verifier, so the three repaired flows execute.

Order of work: 1, 2, 3. If 3 cannot be finished, 1 and 2 still ship, repaired examples are shown doing only the
offline SDK calls (keys, Pay Address, building the transfer), and the video says so.

**Optional live check (needs the user):** one deposit and one private send on BNB Smart Chain through the repaired
client against the real backend. It is the only evidence that the client works with AnomaPay itself. The user would
provide a throwaway wallet with a few dollars of USDT or USDC on BSC mainnet (deposits need a little BNB for the
token approval; confirm amounts and fees on the day). Without it, say the repairs are verified against the local
stand-in only.

## Target sponsor track
AnomaPay (Onchain Privacy Made Easy). No second track fits.

## Judging criteria (published)
Provisional, no weights, paraphrased from the track page: how the entry puts AnomaPay to use or helps adoption;
identified audience and value; makes privacy easier to use or understand; coherent practical result, technical depth
a plus. Technical, LLM-assisted and non-code entries are all accepted. Every submission needs a codebase, an app
website, an X post and a video.

## Why it wins
Anoma's open fix ([PR 90](https://github.com/anoma/anoma-app-sdk/pull/90)) rewrites one example, which runs against
production with real funds. Snippet Surgeon would check the whole SDK section, recheck on each release, and run the
repaired flows without money. No hackathon entry or tool found checks the docs (gallery AnomaPay filter and GitHub
search, 2026-12-26). Some entries say the SDK lost its backend client (Sitr) or carry their own backend calls for
their own app, and several ship MCP tools. Type-checking doc snippets is a known technique; what is new here is
applying it to AnomaPay, where nobody has.

## Demo money shot (about 15 seconds, chain started beforehand)
1. **Before:** the report page lists every failing example, headed "27 of 50 imported names missing"; the docs'
   private-send block, pasted into a project, shows red lines such as `TransferBackendClient is not exported`.
2. **Action:** one command, `snippet-surgeon swap send`, puts the repaired example in its place.
3. **After:** it runs on the local fork: deposit, private send, the recipient's balance appears, and the private
   send's transaction shows no sender, receiver or amount. Label on screen: local fork, mock proofs.

## Out of scope
- A hosted or public testnet; real proofs.
- A replacement SDK or payments app; repairs for swaps and earn; runtime checking of every doc block.
- A wallet guard against phishing of the login signature (scored higher as an idea, lost on track fit).
- Republishing Anoma's docs: fetch them at run time; commit only our own examples, page hashes and import names.
- New Solidity.

## Feasibility notes for the architect (primitives, not design)
Checked 2026-12-26 by reading published packages, public endpoints and source. Nothing was built or run.

**Docs and SDK**
- Docs: `https://docs.anoma.net/<page>` for `sdk-overview`, `getting-started`, `key-management`, `resources`,
  `transfers`, `swaps`, `earn`, `api-clients`, `best-practices`, `build-simple-app`. No sitemap or llms.txt.
- npm `@anomaorg/anoma-app-sdk`: 2.0.1 (Apache-2.0), entry points `.` and `./primitives`, re-exports
  `@anomaorg/arm-bindings`. 1.0.0 (2026-08-25) removed `./api`, `./lib`, `./constants`, `./domain`. 2.0.0
  (2026-11-25) changed `Parameters` to `{ resources }`. Peers: viem ^2.53, zod ^4.
- The count of 27 compares import names only. 0.18.1 already missed some; the gap widened at 1.0.0.
- 0.18.1 still has the old API clients and response schemas under `./api` (Apache-2.0): a starting point, with older
  paths (`/api/v1/...`).
- PR 90 (`examples/balance/src/api.ts`, `transfer.ts`) shows current backend and indexer calls.

**Running without funds**
- The SDK's `Parameters` carries each resource, its nullifier key and typed witness data, so a local server can
  turn a request into circuit witnesses.
- [`anomapay-erc20-forwarder`](https://github.com/anoma/anomapay-erc20-forwarder) `crates/integration-test` (MIT)
  already does wrap, transfer and unwrap on a local chain with `anoma-pa-testkit` `LocalProver` (mock seals).
- [`pa-evm`](https://github.com/anoma/pa-evm) `contracts/src/ProtocolAdapter.sol` (MIT) takes the RISC Zero verifier
  router and selector as immutables, so a local deploy can use the mock verifier.
- **License:** `anoma-pa-testkit` 1.1.0 and `anomapay_erc20_witness` 2.x on crates.io are GPL-3.0. A server that
  links them must be GPL-3.0; keep it a separate package from the checker.
- The forwarder pins its circuit crates to `=2.0.0`; another build has another logic ref, which it refuses.
- Rust 1.93.1 and Foundry (in `~/.foundry/bin`) are installed on the builder's Mac.
- Production: `https://pay.v2.prod.heliax.app/configuration/all` (public). BSC (56) protocol adapter
  `0x96F77C57a9fD3C3bD9fa249dEd3D81335BFD053b`, forwarder `0x4902fdf89caa9f5957892367fe6ef2fa65daa607`, Permit2
  `0x000000000022D473030F116dDEE9F6B43aC78BA3`. No testnet is listed. Whether third-party requests are accepted
  without credentials is unverified: the docs say "contact Heliax for credentials".

**Day-1 checks, before anything else**
1. Build and run the forwarder's local wrap, transfer, unwrap test. If it fails, drop feature 3.
2. Re-run the count against the live docs and PR 90. If Anoma has fixed the docs, make the version history the
   headline (report page stepping 0.18.1 → 2.0.1), or stop.

**External dependency to request on day 1:** none required to build. Ask on the hackathon Telegram whether a
developer or staging backend exists.

## Assumptions
- assumed: target track = AnomaPay only
- assumed: builder = AI agents plus the user; skills = Solidity and TypeScript, with agents writing the Rust server
- assumed: risk appetite = novel-wow
