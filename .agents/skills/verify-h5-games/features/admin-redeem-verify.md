# Admin redeem verify

Admin redeem verify protects `POST /api/admin/redeem/verify` with `ADMIN_API_KEY`, rejects missing or invalid keys, verifies an issued redeem code once via the workbench Redeem Verify Desk, and blocks any repeat redemption attempt.

## Sub-features

- `redeem-wrong-key` rejects a verification request carrying an invalid `ADMIN_API_KEY` with `FORBIDDEN`.
- `redeem-valid-once` redeems a newly issued `redeem_code` prize with the matching `ADMIN_API_KEY` and displays the redeemed record.
- `redeem-replay-blocked` rejects a second submission of the same code with `REDEEM_CODE_ALREADY_REDEEMED`.

## How to get to it (user POV)

- Open `/workbench.html` in a desktop browser and choose `兑换码核销台` in the top navigation bar.

## Driving it with control-h5-games

Preconditions:

- Stack launched with `--run-id <id>` and known `--admin-key <key>` (for example `h5g-verify-admin-key-2026`).
- `doctor --run-id <id>` exited `0`.
- An issued redeem code exists (won through `c-end-lottery`, or visible in `[data-testid='prize-redeem-code']`).

- **Open verify desk.** Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser goto --run-id <id> --url "/workbench.html" --viewport desktop`, click `[data-testid='workbench-nav-verify']`, and wait for `[data-testid='redeem-submit-btn']`.
- **Verify wrong admin key is rejected.** Fill `[data-testid='redeem-code-input']` with `CF-FAKE-9999`, fill `[data-testid='redeem-admin-key-input']` with `wrong-admin-key`, and click `[data-testid='redeem-submit-btn']`. Wait for `[data-testid='redeem-result-banner'][data-verify-status='error']` and read attribute `data-error-code` (returns `FORBIDDEN`). Capture `admin-redeem-verify/wrong-key.png` and `admin-redeem-verify/wrong-key.json`.
- **Verify valid code once (when a real issued code is available).** Fill `[data-testid='redeem-code-input']` with the issued redeem code, fill `[data-testid='redeem-admin-key-input']` with the launch `--admin-key`, and click `[data-testid='redeem-submit-btn']`. Wait for `[data-testid='redeem-result-banner'][data-verify-status='success']`. Capture `admin-redeem-verify/success.png`.
- **Verify replay rejection.** Submit the same redeem code and valid admin key a second time. Wait for `[data-testid='redeem-result-banner'][data-verify-status='error']` and confirm `data-error-code` returns `REDEEM_CODE_ALREADY_REDEEMED`. Capture `admin-redeem-verify/replay-blocked.png`.
- **Check browser errors.** Run `node .agents/skills/verify-h5-games/scripts/control-h5-games.mjs browser errors --run-id <id>`. Exit code `0`.

## Gotchas

- `ADMIN_API_KEY` is never bundled into the frontend. You must pass the exact key given to `launch --admin-key` into `[data-testid='redeem-admin-key-input']`.
- Do not confuse a missing-key client validation error (`UNAUTHORIZED`) with the server-side wrong-key rejection (`FORBIDDEN`). Test with a non-empty wrong key to prove the backend gate rejects it.
- If a single random lottery draw does not land on a `redeem_code` prize, draw again until an issued code appears or report that the live one-time redeem step was gated on obtaining a `redeem_code` outcome.
