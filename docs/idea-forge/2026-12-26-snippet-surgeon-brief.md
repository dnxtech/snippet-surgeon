# Snippet Surgeon: finds AnomaPay's broken code examples and hands you fixed ones

## Problem
A developer on their first AnomaPay day copies the official build guide and its imports fail: across the SDK
section of the docs, 26 of the 51 imported names are not exported by the current version (2.0.1; count by the built
checker, 2026-12-31). Hackathon
builders have filed public issues asking how to reach the backend
([#88](https://github.com/anoma/anoma-app-sdk/issues/88), [#89](https://github.com/anoma/anoma-app-sdk/issues/89)).

## Solution
It flags the AnomaPay doc examples that no longer compile against the current SDK, and gives developers and coding agents replacements that run in simulation.

## Must-have demo features
1. **Doc check, published as a web page.** Fetch the ten pages of the docs' SDK section, type-check each code block
   against a chosen SDK version (0.18.1, 1.0.0, 2.0.0, 2.0.1), and report each failing line with page, block and
   reason, plus each page's fetch date and content hash. One command, and a scheduled CI job in our repo so a new SDK
   release is checked without anyone asking. The static report page is the submission's app website.
2. **Repaired deposit, private send and withdraw.** Hand-written replacements plus the few backend and indexer HTTP
   calls the SDK dropped. Served as plain files and as an MCP tool, so a coding agent reads them instead of the stale
   page. Swaps and earn are flagged, not repaired.
3. **A free simulated run.** A local fork of BNB Smart Chain keeps Anoma's deployed contract code; proof checking
   is switched off on the fork, and a small TypeScript stand-in plays the backend and indexer. The repaired deposit,
   private send and withdraw run with made-up tokens. Every screen and the README say "simulated: proofs off".

Order of work: 1, 2, 3. If 3 cannot be finished, 1 and 2 still ship, repaired examples are shown doing only the
offline SDK calls (keys, Pay Address, building the transfer), and the video says so.

### What the simulated run can and cannot show
No real money is used anywhere in this project (user decision, 2026-12-27).

- **Can show:** the repaired code compiles against SDK 2.0.1; keys, Pay Address, building and signing run; a deposit
  moves test tokens through the real Permit2 and token forwarder code, and a withdrawal pays them out, on the deployed
  protocol adapter. A private send and the recipient's balance rest on our stand-in (to be built).
- **Cannot show:** that real proofs can be made for what the client builds, or would be accepted; that Anoma's backend
  and indexer accept its requests; that any spending rule holds (ownership, balanced amounts, the authorization
  signature); that anything is private in a proven sense. With proofs off, the fork accepted a withdrawal backed by a
  made-up note.

**Free checks against the real service**
- Without anyone's help: read calls only, such as `GET /configuration/all` (works with no key today). Other read
  calls are untested.
- If Heliax grants staging access (the user would ask; free of charge and availability unverified): run the repaired
  flows with real proofs on Sepolia or Base Sepolia, where Anoma has staging contracts. That is the only free way
  found to show the client against Anoma's own service. It is a test network, not BNB Chain. The build does not
  depend on it.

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
repaired flows in a free simulation. No hackathon entry or tool found checks the docs (gallery AnomaPay filter and GitHub
search, 2026-12-26). Some entries say the SDK lost its backend client (Sitr) or carry their own backend calls for
their own app, and several ship MCP tools. Type-checking doc snippets is a known technique; what is new here is
applying it to AnomaPay, where nobody has.

## Demo money shot (about 15 seconds, chain started beforehand)
1. **Before:** the report page lists every failing example, headed "26 of 51 imported names are gone"; the docs'
   private-send block, pasted into a project, shows red lines such as `TransferBackendClient is not exported`.
2. **Action:** one command, `snippet-surgeon swap send`, puts the repaired example in its place.
3. **After:** it runs on the local fork: deposit, private send, and the recipient's balance appears. Label on screen:
   simulated, local fork of BNB Chain, proof checking off.

## Out of scope
- Any real-money transaction. A hosted or public testnet of our own; real proofs (unless Heliax staging is granted).
- A replacement SDK or payments app; repairs for swaps and earn; runtime checking of every doc block.
- A wallet guard against phishing of the login signature (scored higher as an idea, lost on track fit).
- Republishing Anoma's docs: fetch them at run time; commit only our own examples, page hashes and import names.
- New Solidity.

## Feasibility notes for the architect (primitives, not design)
Checked 2026-12-26 and 27 by reading published packages, public endpoints and source. No product code was built;
the only thing run is the fork test below.

**Docs and SDK**
- Docs: `https://docs.anoma.net/<page>` for `sdk-overview`, `getting-started`, `key-management`, `resources`,
  `transfers`, `swaps`, `earn`, `api-clients`, `best-practices`, `build-simple-app`. No sitemap or llms.txt.
- npm `@anomaorg/anoma-app-sdk`: 2.0.1 (Apache-2.0), entry points `.` and `./primitives`, re-exports
  `@anomaorg/arm-bindings`. 1.0.0 (2026-08-25) removed `./api`, `./lib`, `./constants`, `./domain`. 2.0.0
  (2026-11-25) changed `Parameters` to `{ resources }`. Peers: viem ^2.53, zod ^4.
- The first hand count was 27 of 50; the built checker finds 26 of 51. 0.18.1 already missed 13.
- 0.18.1 still has the old API clients and response schemas under `./api` (Apache-2.0): a starting point, with older
  paths (`/api/v1/...`).
- PR 90 (`examples/balance/src/api.ts`, `transfer.ts`) shows current backend and indexer calls.

**Running without funds (contract part tested 2026-12-27)**
- Test: `anvil --fork-url https://bsc-rpc.publicnode.com` (chain 56, fork block 141764350); fresh throwaway key;
  its BSC-USD balance written with `anvil_setStorageAt` (balances mapping at slot 1); hand-built transactions.
- With proof checking on, the deposit transaction with a dummy proof reverted. After `anvil_setCode(router, 0x00)` on
  the verifier router `0x7C1B7b8fEB636eA9Ecd32152Bce2744a0EEf39C7`, the same transaction succeeded on the deployed
  adapter (VERSION 2.0.2) and forwarder (2.0.0): 5 test USDT moved through Permit2. A second transaction with a
  random nullifier then withdrew 5 to a new address. Not tested: a private send, any stand-in, any SDK call.
- A hand-built transaction needs: the aggregation proof starting with selector `0x2f34b762`; the empty kind tree
  root; consumed resources citing a historical commitment tree root; the forwarder's logic ref
  (`getLogicRef()`); and a delta proof, which is an ordinary secp256k1 signature the stand-in makes with any key.
- SDK 2.0.1 (with `arm-bindings`) exports `commitment()`, `nullifier()`, `decrypt`, `aesDecrypt`,
  `attachNullifiers` and `deserializeResourcesPayload`, so a TypeScript stand-in looks feasible. Unverified.
- From the source, not tested: the adapter still rejects a repeated nullifier with proofs off.
- **Optional, stronger:** check spending rules too by running the circuit logic natively.
  [`anomapay-erc20-forwarder`](https://github.com/anoma/anomapay-erc20-forwarder) `crates/integration-test` (MIT)
  does wrap, transfer and unwrap with `anoma-pa-testkit` `LocalProver` (mock seals); whether that enforces the circuit
  constraints is unverified. It is Rust, and `anoma-pa-testkit` 1.1.0 and `anomapay_erc20_witness` 2.x are GPL-3.0.
- Rust 1.93.1 and Foundry (in `~/.foundry/bin`) are installed on the builder's Mac.
- Production: `https://pay.v2.prod.heliax.app/configuration/all` (public). BSC (56) protocol adapter
  `0x96F77C57a9fD3C3bD9fa249dEd3D81335BFD053b`, forwarder `0x4902fdf89caa9f5957892367fe6ef2fa65daa607`, Permit2
  `0x000000000022D473030F116dDEE9F6B43aC78BA3`.
- **No BNB testnet deployment.** Staging adapters and token forwarders are listed for Sepolia and Base Sepolia
  ([pa-evm](https://github.com/anoma/pa-evm/blob/main/crates/bindings/deployments.json) and the forwarder's
  `crates/bindings/deployments.json`); the two adapters answer as 2.0.2. The docs say to "contact Heliax for
  credentials" ([build guide](https://docs.anoma.net/build-simple-app)). The staging entry on chain 56 is BSC
  mainnet, so it is not free.
- The [track text](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon) (read 2026-12-27) names no network or
  deployment for AnomaPay.

**Day-1 checks, before anything else**
1. Repeat the fork test, then produce one private send from SDK 2.0.1 output and decrypt it as the recipient. If
   the SDK cannot supply what the stand-in needs, cut feature 3 to deposit and withdraw, or drop it.
2. Re-run the count against the live docs and PR 90. If Anoma has fixed the docs, make the version history the
   headline (report page stepping 0.18.1 → 2.0.1), or stop.

**External dependency to request on day 1:** none required to build. Optionally, the user asks on the hackathon
Telegram for Heliax staging access.

## Assumptions
- assumed: target track = AnomaPay only
- assumed: builder = AI agents plus the user; skills = Solidity and TypeScript; the stand-in is TypeScript
- assumed: risk appetite = novel-wow
