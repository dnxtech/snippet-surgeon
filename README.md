# Snippet Surgeon

Finds the AnomaPay SDK doc examples that no longer compile, and gives developers and coding agents replacements
that do. An independent hackathon project, not affiliated with Anoma or Heliax.

On 2026-12-31, **26 of the 51 names** the SDK docs import were gone from `@anomaorg/anoma-app-sdk` 2.0.1, 5 more
still existed but not at the import path the docs use, and 41 of 85 TypeScript blocks did not type-check.
The full report is [`site/index.html`](site/index.html).

## Use it

Needs Node (tested with 26) and, for the demo, [Foundry](https://getfoundry.sh).

```bash
npm install --ignore-scripts
```

Check the docs yourself. The first run downloads four SDK versions into `.cache/`.

```bash
npm run check
```

Put the working files for a flow (`deposit`, `send`, `withdraw`, `balance`, `keys`) into your project. Existing
files are never overwritten. The files import each other with `.js` paths, which bundlers and TypeScript resolve.

```bash
node bin/snippet-surgeon.mjs swap send --dir ./my-app/anomapay
```

Run deposit, private send and withdraw end to end (simulated, about a minute, nothing to pay or sign up for):

```bash
npm run demo
```

Give a coding agent the findings and the files, as an MCP server:

```json
{ "mcpServers": { "snippet-surgeon": { "command": "node", "args": ["/path/to/this/repo/bin/snippet-surgeon.mjs", "mcp"] } } }
```

## What the demo is, and is not

**Simulated: a local fork of BNB Chain, proof checking off, made-up tokens.**

The fork keeps Anoma's deployed protocol adapter and token forwarder. One thing is changed: the proof verifier is
replaced, so every proof is accepted. A stand-in in `src/standin/` plays Anoma's backend and indexer.

| It shows | It does not show |
|---|---|
| The replacement code compiles against SDK 2.0.1 and runs | That real proofs can be made for what it builds |
| A deposit moves tokens through the real Permit2 and forwarder contracts; a withdrawal pays them out | That Anoma's service accepts these requests |
| The recipient decrypts their record with the SDK and can spend it | That anything is private in a proven sense |
| The adapter refuses spending the same note twice | That the circuits' spending rules hold |

With proofs off the contracts alone would accept a withdrawal backed by nothing. The stand-in therefore re-checks
signature, ownership, amounts and that a spent note exists. That is our own code, **not Anoma's circuits**.

Nobody has run these files against Anoma's service: it needs real funds, or staging credentials from Heliax. Its
production URLs, as named in Anoma's pull request 90, are `https://pay.v2.prod.heliax.app` and
`https://galileo.v2.prod.heliax.app`; they are mainnet. The hosts the docs name under `anoma.money` did not answer
on 2026-12-31.

## What is adapted and what is new

`examples/client.ts`, `examples/send.ts` and `examples/balance.ts` are adapted from the `examples/balance` app in
pull request 90 of [`anoma/anoma-app-sdk`](https://github.com/anoma/anoma-app-sdk/pull/90) (Apache-2.0, see
`LICENSES/`; each file says what changed). New here: `deposit.ts`, `withdraw.ts`, the doc check and its report, the
stand-in, the CLI and the MCP server. The pull request was still open on 2026-12-31.

## Worth knowing about SDK 2.0.1

It does not start under Node unaided: it loads its WebAssembly with `fetch()` on a `file:` URL.
`import "./src/node-wasm.ts"` first is the workaround. Browsers and bundlers are unaffected.

## The check

`src/checker/` reads ten pages of the docs' SDK section, type-checks every `ts` and `tsx` block against SDK 0.18.1,
1.0.0, 2.0.0 and 2.0.1, and keeps the errors the SDK is responsible for. It is a type check: code that compiles and
then fails is not found. Errors from fragments are ignored. Doc source is fetched at run time and not committed.
`.github/workflows/check.yml` repeats the check daily once the repository is hosted.

## Tests

```bash
npm test
```

```bash
npm run test:e2e
```

The second needs Foundry and a BSC RPC to read from (`FORK_URL`, default a public one).

MIT licence, except the three adapted files, which are Apache-2.0.
