# Fantasy CBB repo guidance

- Live app: https://fantasycbb.web.app/
- Canonical source: https://github.com/1maxwellwelch/gameday, branch `main`.
- Main league app: `fantasy/index.html`; supporting deploy files live under `fantasy/`. The build also copies `gamecast.html` and `gamecast-icon*` from the repo root.
- Hosting workflow: `.github/workflows/fantasy-hosting.yml` builds and deploys to Firebase. A push to `main` only deploys when its configured paths change. Do not run a separate manual Firebase deploy.
- The old Claude Artifact and the old local `CBB FANTASY/claude` folder are historical references, not the live app. Never edit or republish them as the production site.
- Make small, targeted edits. Do not rewrite the large HTML app wholesale.
- Claude Code cloud sessions use a `claude/*` branch. Make requested edits there, review the diff, and open a pull request to `main`. Do not claim a change is live until it is merged and the hosting workflow succeeds.
- Do not change league data, scoring, draft state, Firestore rules/data, Firebase secrets, or deployment configuration unless Max specifically asks.
- Tests live in `tests/` (see `tests/README.md`). Run the unit tests before opening a pull request; CI runs unit and smoke tests on every pull request.
