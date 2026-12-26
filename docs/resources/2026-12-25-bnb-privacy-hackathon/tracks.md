# Tracks

Source: hackathon page, "Prizes & Judging" tab (2026-12-25). Paraphrased; figures exact.
"Network" = where the track says it must run. "Entries" = gallery projects whose name or one-liner mentions the tech
(keyword count, overlapping, not official track assignment).

| Track | Prize (USD) | Network | Hard requirement | Entries |
|---|---|---|---|---|
| NEAR Intents | 10,000 | not stated | confidential intents in a core flow | 27 |
| Zama | 10,000 (paid in cUSDT) | BSC **testnet** | FHE essential to the use case | 109 |
| Shielded Labs × NoirWallet (ZEC) | 10,000 | "BNB Chain", unspecified | one verifiable end-to-end ZEC flow | 23 |
| AnomaPay | 10,000 | not stated | use AnomaPay or help people use it | 79 |
| Nym | 10,000 | BNB Chain | traffic through mixnet + routing report | 56 |
| Flap | 5,000 | not stated | integrate Flap Pool Launch | 21 |
| Four.meme | 5,000 | no mainnet needed | privacy tool for launches/trading/assets | 18 |
| Privacy Pools | 2,500 | BNB mainnet or testnet (see sponsor note) | v2 TypeScript SDK for ≥1 core operation | 14 |
| Hinkal | 2,500 | BNB **mainnet** | ≥1 end-to-end Hinkal flow | 9 |

## NEAR Intents — Confidential Intents
- Pick one nomination: confidential agents, DeFi, or payments. Split across them is pending.
- Judged on originality, real-world applicability with a clear user, production readiness. No weights.
- Submit: no "What to submit" section. Build rule: confidential intents in a core user flow, showing the value confidentiality adds. Allocation across nominations pending.

## Zama — Confidential Onchain Finance
- 10,000 cUSDT, up to five winners; proposed 3,500 / 2,500 / 2,000 / 1,000 / 1,000 (Zama may change it).
- Submit: working BSC testnet deployment, live web demo, contract and frontend code, docs, 3-minute video, X thread or article.
- Judged on use case, confidentiality design (say what is encrypted and who can decrypt), end-to-end function, UX, mainnet readiness. No weights.
- Help: developer@zama.org
- Per criterion: use case = what becomes possible when financial data stays confidential; functionality = full app on BSC testnet; UX = encrypted state easy to use; mainnet readiness = clean, tested, documented code and a path to production.
- The 3-minute video pitches the project; the X thread or article introduces it.

## Shielded Labs × NoirWallet — ZEC to BNB Chain
- Ideas: private or cross-chain payments, swaps, ZEC-backed lending, wallet funding. Existing apps may add ZEC features.
- Native ZEC and the NoirWallet adapter are encouraged; compatible alternatives accepted.
- Submit: demo or run instructions, GitHub repo with setup, proof of the flow (e.g. tx hashes), short problem/value note.
- Judged on functionality, ZEC adoption, BNB Chain value, UX, adoption potential. No weights.
- Also to submit: GitHub repo needs **integration** instructions as well as setup; the note covers the problem, **your ZEC use case** and value to BNB Chain; if extending an existing app, highlight the new functionality.
- Per criterion: complete verifiable flow; how it widens ZEC's practical use; assets, liquidity, users or value brought to BNB Chain; easy and secure to complete; who would use it and why it lasts.
- Prize allocation pending.

## AnomaPay — Onchain Privacy Made Easy
- Technical, LLM-assisted and non-code entries all accepted.
- Criteria (provisional): AnomaPay use, real user value, ease of use, quality. No weights.
- Submit: no "What to submit" section.
- Per criterion: how the entry puts AnomaPay to use or helps adoption; identified audience and value; makes privacy easier to use or understand; coherent practical result, technical depth a plus.
- Prize allocation pending.

## Nym — Network Privacy
- Wallet, dApp or agent on BNB Chain whose network traffic goes through the mixnet.
- Routing report: every outbound flow marked mixnet/clearnet with reasons; source IP with vs without mixnet;
  bypass detection or prevention; latency for at least three real flows.
- Weights: flow coverage 30, routing report 25, end-to-end on BNB Chain 25, use of BNB stack 20.
- Out of scope: grid trading, MEV-sensitive swaps, bulk uploads, B402 merchant-to-facilitator traffic, on-chain address privacy.
- Routing report, exact list: (1) each outbound flow marked mixnet or clearnet, every clearnet exception explained; (2) source IP seen by an echo service **with and without** the mixnet; (3) the check that detects or prevents accidental bypass; (4) latency for at least three real flows **with and without** the mixnet.
- Prize allocation pending.

## Flap — Privacy-Powered Token Launches
- Ideas: confidential auctions, private fundraising, anonymous participation, private rewards.
- Criteria (provisional): Pool Launch integration, privacy design, originality/utility, working prototype. No weights.
- Submit: integrate Flap Pool Launch with privacy technology and demonstrate a working prototype. **The partner's submission requirements are preliminary.**
- Per criterion: working integration; what the mechanism protects and how privacy works in the prototype; what it adds for issuers or participants; core launch flow end to end.
- Prize allocation pending.

## Four.meme — Private Moves, Public Memes
- 1st 3,000, 2nd 2,000. OpenFour Hub/Boost encouraged; show a credible integration path.
- Submit: team and problem, licensed repo, reproducible prototype, 2–3 minute demo, architecture, privacy model, tests,
  limitations, misuse risks, next milestone, prior work. Label simulations and mocks.
- Weights (provisional): privacy/threat model 30, ecosystem fit 25, innovation 20, execution/tests/security 15, UX 10.
- Partner form: https://forms.gle/PHLkDp7UPaMd7tog8
- Submit, full list: project and team details; **target user** and problem; **why it matters to the ecosystem**; accessible source repo with license **and attribution**; reproducible working prototype; 2-3 minute demo; architecture; privacy model; tests; known limitations; misuse risks; next milestone; prior work **and what is new**; simulated and mocked parts labelled.
- Challenge asks: what stays private, **who can still see it**, and **how others can verify the rules**.
- Partner guide lists a Partner submission form (link above). Track deadline pending.

## Privacy Pools — Payments, Swaps, Yield
- Core operations: deposit, transfer, withdrawal, swap, yield.
- Submit: public repo with setup, working demo, addresses of your contracts, video up to 3 minutes, write-up.
- Weights: usefulness 30, use of v2 features 25, UX 20, privacy design 15, execution 10.
- Also to submit: the video shows the private flow end to end; the write-up covers the user problem, the SDK features used and what stays private; include the **four links** required by the hackathon submission form.

## Hinkal — Private Transactions
- SDK, API, Wallet-as-a-Service or MCP. Public→private, private→private, private→public, or privately routed public→public.
- Submit: the full flow, the user problem, the integration, what stays private.
- Judged (provisional) on usefulness, end-to-end integration, privacy design, usability. No weights.
- Also to submit: the **four links** required by the hackathon submission form.

Missing items and per-criterion notes added 2026-12-26 from the live "Prizes & Judging" tab.
