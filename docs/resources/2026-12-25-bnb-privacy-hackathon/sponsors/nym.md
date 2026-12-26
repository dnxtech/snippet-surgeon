# Nym (mixnet)

## Integration
- `npm install @nymproject/mix-fetch` (latest 3.1.2). ESM; browser, WebView, or Node 22+.
- `setupMixTunnel()`, `mixFetch(url, init)`, `disconnectMixTunnel()`; or `createMixFetch()`. One tunnel per page/process.
- Also mix-dns, mix-websocket; native Rust: smolmix.

## Routing report (matches the judging list)
https://nym.com/docs/developers/routing-report has methods, sample code and a sample report:
outbound flows, source-IP check, bypass check (`net.client.socket` diagnostics channel in Node; leak guard + CSP in browser), latency.
Node bypass check needs 22.17.0+ or 24.2.0+.

## Numbers and gotchas (their BSC mainnet tests, Dec 2026)
- Tunnel setup 4–30 s; later JSON-RPC calls about 0.6–2.6 s vs about 0.1 s direct. Warm the tunnel before recording.
- The nym-api topology fetch and the gateway WebSocket are always clearnet; list both.
- HTTPS only in practice; no cookies or cache; abort does not cancel the request.

## Links
https://nym.com/docs/developers/mix-fetch · /smolmix · /integrating#prove-the-traffic-went-through-the-mixnet · /browser-routing
