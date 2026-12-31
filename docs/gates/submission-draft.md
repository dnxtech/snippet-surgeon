# Submission kit: BNB Privacy Hackathon (closes 2027-01-15 23:59 UTC)

Nothing here has been sent, posted or uploaded. The answers have not been checked against the live HackQuest form.

## Form answers

- **Project name:** Snippet Surgeon
- **Track:** AnomaPay, Onchain Privacy Made Easy
- **One-liner:** Finds the AnomaPay doc examples that no longer compile and gives developers and coding agents replacements that run in simulation.
- **Problem:** A developer following AnomaPay's SDK docs today hits compile errors: 41 of 85 TypeScript blocks do not type-check, and 26 of the 51 imported names are gone from the current SDK.
- **Target user:** a developer, or their coding agent, adding AnomaPay's private transfers to an app.
- **What it does:** Type-checks every doc block against four SDK releases and reports what broke and when; ships deposit, private send, withdraw and balance for 2.0.1 (client, send and balance adapted from Anoma's open pull request 90), as files and over MCP; runs them on a local fork of BNB Chain with a stand-in for Anoma's backend, with Anoma's own circuits checking every request.
- **AnomaPay use:** `@anomaorg/anoma-app-sdk` 2.0.1; Anoma's deployed protocol adapter and ERC-20 forwarder on a BSC fork; Anoma's transfer and compliance circuits.
- **What is checked for real:** the transfer and compliance circuits named by the BNB Chain contracts accept the deposit, send and withdrawal the client builds (executed, not proved), and the SDK reads the records those circuits encrypt. That a spent note exists on chain is checked by the stand-in, not by these runs.
- **What is simulated:** proof checking is off, the backend and indexer are a stand-in, tokens are made up. It has not been run against Anoma's service and no transaction was sent to any real network.
- **Tech stack:** TypeScript, viem, TypeScript compiler API, Foundry anvil, Model Context Protocol, Rust and the RISC Zero executor.
- **Licence and attribution:** MIT; three files adapted from Anoma's pull request 90 are Apache-2.0; `verify/` is GPL-3.0.

## Only you can provide

| Field | Value |
|---|---|
| Team details | to fill in |
| Code repository | `https://github.com/dnxtech/snippet-surgeon` (private on 2026-12-31; judges need it public) |
| App website | `https://dnxtech.github.io/snippet-surgeon/` once Pages is on; does not exist yet |
| Video | upload `video/snippet-surgeon.mp4`, then paste its link |
| X post | post the text below, then paste its link |

## X post

Replace `LINK` with the video or repository link.

```text
AnomaPay's SDK docs import 51 names. 26 of them are gone from SDK 2.0.1.

Snippet Surgeon finds the broken examples and gives you ones that run in simulation (local BNB Chain fork, proofs off), checked by Anoma's own circuits.

LINK
```

## Video

`npx tsx scripts/make-video.ts` builds `video/snippet-surgeon.mp4` (about 90 seconds, computer voice,
captions in the `.srt` beside it) from the real output of each command. The AnomaPay track states no video length.

## Order of steps

1. Push the latest commits.
2. Decide about `docs/resources/`, `docs/idea-forge/` and `docs/superpowers/`: working notes that become public with the repository.
3. Make the repository public.
4. Settings → Actions: enable them (they were off on 2026-12-31). Settings → Pages: source "GitHub Actions". Then run `publish-report`.
5. Upload the video, post on X, fill in the HackQuest form and submit.
