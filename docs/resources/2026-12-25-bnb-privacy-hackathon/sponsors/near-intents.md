# NEAR Intents (Confidential)

- Docs index https://docs.near-intents.org/llms.txt ; integration is the 1Click Swap REST API (+ SDK).
- Confidential swap: add `confidentiality: "basic" | "advanced"` to a normal quote request.
  https://docs.near-intents.org/integration/distribution-channels/1click-api/quickstart/confidential-swaps
- Funds already inside Confidential Intents: use `CONFIDENTIAL_INTENTS` types with signed intent execution.
- API key (JWT) from https://partners.near-intents.org/home , header `X-API-Key`. Without it, +25 bps fee.
- Reading private balances/history needs a separate user-session token.

## Gotchas
- **A dry-run quote with `confidentiality: "basic"` and no sign-in returned 401, "User authentication is required"** (tested 2026-12-25).
  Budget for a partner account and user-session token; the docs' quickstart does not make this obvious.
- Non-confidential dry run BSC USDT to ZEC (t-address) worked: 10 USDT quoted about 0.012 ZEC, about 150 s.
- In cross-chain mode, the deposit and payout are still public and can often be matched by time and value.
  Do not claim unlinkability.
- No BSC testnet was found in the pages read; assume live funds for a real swap (unverified).
- Check restricted jurisdictions and terms before building: /security-compliance/
