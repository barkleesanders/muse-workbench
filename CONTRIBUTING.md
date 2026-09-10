# Contributing

Keep changes small and explain the observed behavior, desired result, and verification.

- Add original code and prose. Do not submit proprietary binaries, raw decompiler output, copied private prompts, cookies, credentials, personal data, or raw HAR captures.
- Label research claims: live observation, static reconstruction, vendor documentation, inference, or unknown. State the exact version and what would falsify the claim.
- Preserve corrections. An earlier file’s guessed function name is not a recovered Rust symbol.
- Keep UI actions available through the API. Keep failure states visible.
- Test cancellation, interrupted work, conflicting state access, and installation as well as the happy path.
- Do not add automatic retries to side-effecting operations without explicit idempotency or reconciliation.
- Document new providers using their supported interfaces. An internal routing string is not an entitlement.

Run `npm test`, `npm run check`, and `npm run docs`. If changing the magazine, inspect desktop, mobile, and print output. Never use a test echo result as proof of hosted inference.
