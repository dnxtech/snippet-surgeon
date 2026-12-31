# Submission draft: BNB Privacy Hackathon (closes 2027-01-15 23:59 UTC)

- **Project name:** Snippet Surgeon
- **Track:** AnomaPay, Onchain Privacy Made Easy
- **One-liner:** Finds the AnomaPay doc examples that no longer compile and gives developers and coding agents replacements that run in simulation.
- **Problem:** A developer following AnomaPay's SDK docs today hits compile errors: 41 of 85 TypeScript blocks do not type-check, and 26 of the 51 imported names are gone from the current SDK.
- **What it does:** Type-checks every doc block against four SDK releases and reports what broke and when; ships deposit, private send, withdraw and balance for 2.0.1 (client, send and balance adapted from Anoma's open pull request 90), as files and over MCP; runs them on a local fork of BNB Chain with a stand-in for Anoma's backend, with Anoma's own circuits checking every request.
- **AnomaPay use:** `@anomaorg/anoma-app-sdk` 2.0.1; Anoma's deployed protocol adapter and ERC-20 forwarder on a BSC fork.
- **What is checked for real:** the transfer and compliance circuits named by the BNB Chain contracts accept the deposit, send and withdrawal the client builds (executed, not proved), and the SDK reads the records those circuits encrypt.
- **What is simulated:** proof checking is off, the backend and indexer are a stand-in, tokens are made up. It has not been run against Anoma's service and no transaction was sent to any real network.
- **Tech stack:** TypeScript, viem, TypeScript compiler API, Foundry anvil, Model Context Protocol, Rust and the RISC Zero executor.
- **Team:** TBD-post-build:team-details
- **Code repository:** TBD-post-build:public-repo-url
- **App website:** TBD-post-build:hosted-report-url (host the `site/` folder)
- **Video:** TBD-post-build:video-url
- **X post:** TBD-post-build:x-post-url

## Video script (about 90 seconds; the 15-second core is steps 2 to 4)
1. The report page: "26 of 51 imported names are gone".
2. A terminal with the docs' private-send block pasted in: red errors such as `TransferBackendClient`.
3. `snippet-surgeon swap send`.
4. `npm run demo`: deposit, private send, the recipient's balance appears. Keep the "SIMULATED" banner on screen.
5. Say what the simulation does not show (the README table).
