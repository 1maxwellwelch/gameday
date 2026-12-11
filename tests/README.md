# Tests

- `node --test unit/*.test.mjs` (from `tests/`): unit tests. They load the app's own code from `fantasy/index.html`, `fantasy/scraper.js` and `fantasy/fb.js` into a Node sandbox, so they test the real functions. No install needed.
- `npm ci && npx playwright install chromium && npx playwright test`: smoke tests. Every tab in light and dark at 390×844 and 1440×900, plus the team card, player card and Gamecast, must load with zero page errors and zero console errors. The app runs against `smoke/fake-shim.js`, an in-memory stand-in for `shim.js`, seeded from `smoke/fixture.mjs`. Outside network is blocked except the pinned script and font CDNs, so nothing reaches Firebase or ESPN.
- Fixtures are synthetic: invented players and box scores. Never add league exports, real accounts or paid data here.
- CI (`.github/workflows/ci.yml`) runs both on every pull request with read-only permissions and no secrets.
- Every bug fix gets a test that fails before the fix.
