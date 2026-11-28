# tools/redesign

Work folder for the site restructure (branch `site-redesign-2026-11`, owner: LY Site).

- Plan, copy and design live in the claude.ai project "LY Sites" (`claude/site-redesign/`), not here.
- Tests for the new engine (`test_topic.mjs`, `test_rev.mjs`) will be added here. Run with `node tools/redesign/<file>`.
- Local check: `python3 -m http.server 8765` from the repo root, then open pages at 390 x 844 in headless Chromium.
  `/api/` and `_redirects` do not work locally, so new pages must open with `?t=` / `?s=` query strings.
- Every commit on the work branch starts with `[CF-Pages-Skip] ` so Cloudflare Pages does not build it.
  Only the final PR (task B-12) is built.
- Nothing is deleted. Before each push: `git diff --diff-filter=D --name-only origin/main...HEAD` must print nothing.
