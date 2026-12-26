# BNB Privacy Hackathon — resource pack (Step 0a)

Collected 2026-12-25. Built to the format in the kit's `resource-extractor/SKILL.md`.

**Submission closes 2027-01-15 23:59 UTC.**

## Files
- [event.md](event.md) — dates, submission rules, support
- [tracks.md](tracks.md) — 9 tracks: prize, requirements, judging
- [prior-art.md](prior-art.md) — 428 gallery entries: crowded themes and leaders
- sponsors/: [zama](sponsors/zama.md) · [privacy-pools](sponsors/privacy-pools.md) · [flap](sponsors/flap.md) · [nym](sponsors/nym.md) · [near-intents](sponsors/near-intents.md) · [anomapay](sponsors/anomapay.md) · [zcash-noirwallet](sponsors/zcash-noirwallet.md) · [four-meme](sponsors/four-meme.md) · [hinkal](sponsors/hinkal.md) · [bnb-chain](sponsors/bnb-chain.md)

## Read before choosing an idea
1. Privacy Pools documents BNB **mainnet** only, and deposit approval can take up to 7 days.
2. Privacy Pools' quickstart says the SDK is private; npm has 1.1.0 public.
3. Hinkal requires mainnet. Flap mainnet factories need Flap's audit, so use testnet there.
4. NEAR confidential cross-chain swaps do not hide deposits or payouts.
5. Sealed-bid launches, payroll and agent payments are already crowded.

## Provenance
| Source | Tool | Type | Confidence / gap |
|---|---|---|---|
| hackquest.io hackathon page, all tabs | built-in browser | primary | high; no rules document or eligibility |
| Zama docs (chains, configure) and template READMEs | curl | primary | high |
| Privacy Pools docs, npm registry, monorepo README | curl | primary | high; docs/npm conflict noted |
| Flap docs and example repo | curl | primary | high |
| Nym docs, npm | curl | primary | high |
| NEAR Intents docs | curl | primary | medium; only confidential swap, auth, asset pages |
| Anoma docs, Hinkal docs | curl | primary | medium; no addresses or testnet found |
| NoirWallet adapter README | curl | primary | medium; not run |
| OpenFour Notion guide | built-in browser | primary | **low/partial**: page loads lazily, only opening and closing sections captured |
| OpenFour GitHub READMEs | curl | primary | medium |
| BNB RPC and faucet docs | curl | primary | faucets not tried |

Page URLs are inside each file. On-chain check: `eth_getCode` on public BSC RPCs showed code at the Zama,
Flap Portal and Privacy Pools addresses listed as checked. That shows something is deployed, not that it is the right contract.

Text is paraphrased with exact figures, not copied verbatim as the kit asks; open the source URL for official wording.

## Not done
- Stage 0 tollgate (tool/access checks).
- No GitHub repo created, nothing committed or pushed.
- seeds.md (optional): the kit's `references/web3-seed-pack.md` still applies.
- Past winners from other events; full 428-entry list; opening any competitor project.
- Idea selection (the kit's next step, idea-forge).
