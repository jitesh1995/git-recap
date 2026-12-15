# Learning notes

Short "explain it" notes for each change: what was built, how it works, and how to talk about it in an interview.

## 2026-12-14 · Tests for the recap logic, and three bugs they exposed

### What was built

A test suite (`test/app.test.js`, 15 tests, run in CI) and fixes for three bugs:

| Bug | What users saw | Fix in `app.js` |
|---|---|---|
| A failed repos request was replaced with an empty list | A recap claiming 0 stars and no languages, with no hint that anything went wrong | `gather()` lets the error through, so the existing "free limit was hit" message appears |
| Incomplete results were cached | One brief outage was replayed for 30 minutes | `gather()` caches only when events and the calendar both loaded |
| The story's keyboard shortcuts ignored focus | Space did nothing on the Download button; the left arrow changed slide while typing a friend's username | The `keydown` handler skips keys that belong to the focused control |

The first one is easy to hit: GitHub allows 60 unauthenticated calls an hour per network and one recap makes about 5, so the limit can land in the middle of a recap.

### How it works, step by step

1. `loadPage()` builds a jsdom window from the real `index.html`, with `?u=tester` in the URL when a test wants a recap to start.
2. It replaces `window.fetch` with a stub that answers by URL. A test can swap one answer for a 403, for example `responses: { repos: rateLimited() }`.
3. It runs the real `app.js` in that window. Nothing is copied or re-implemented for testing.
4. `analyze()` tests call the function directly with small hand-made data. Loading and keyboard tests drive the page and check what is on screen.
5. `npm test` runs `node --test`, the runner built into Node.

### Key lines to look at

- `gather()`: repos are **required** (an error propagates); events and the calendar are **optional** (the recap degrades, and says so when the calendar is missing).
- `analyze(raw, now = new Date())`: passing the date in makes "today" something a test can choose. The page still uses the default.
- `load`: `.then(raw => analyze(raw))`, so only the data is passed and `now` keeps its default.
- `counts each day once when the clocks change`: see question 3.

### Design choice and alternatives

- **jsdom, not Playwright:** the whole suite takes about a second and needs no browser download. The cost is that jsdom has no canvas or layout, so the share card's drawing is not tested. The keyboard fix was also checked once in real Chromium, because focus behavior is something jsdom only approximates.
- **No split into modules:** moving `analyze()` to its own file would make it importable, but would change how a live, no-build site loads just to suit the tests.
- **Don't cache partial results, rather than cache them briefly:** simpler, but if the calendar service is down for a while, each reload spends about 5 of the 60 calls. A short cache lifetime for partial results would be the next step if that became a problem.

### How to run and verify locally

```bash
npm ci
npm test
```

To see a test earn its place, change `d.setDate(d.getDate() + 1)` in `analyze()` to `d.setTime(+d + 864e5)` and run it again: the clock-change test fails with 182 days instead of 181.

### Likely interview questions

1. **When should a failed request stop the page, and when should it degrade?** Ask whether the result would be *wrong* or just *less complete*. No activity clock is less complete. "0 stars" for someone with 500 is wrong, and the user can't tell, so that one has to be an error.
2. **What is the risk of caching a fallback value?** The cache outlives the outage. A one-second failure becomes a 30-minute one, and it is hard to debug because the upstream service looks healthy. Cache complete results, or give partial ones a much shorter lifetime.
3. **How do you know a test would actually catch the bug?** Break the code on purpose and check the test fails (mutation testing). The first version of the clock-change test covered a full year and passed even with broken code: the day counted twice in April cancelled out the day skipped in September. Ending the range in June exposed it.

## 2026-12-13 · CI for a static site: HTML validation and ESLint

### What was built

A GitHub Actions workflow (`.github/workflows/ci.yml`) that runs on every push to `main` and every pull request. It validates `index.html` with html-validate and lints `app.js` with ESLint. The first run found a few real issues, which are fixed in the same change:

- two unused variables (`current`, `vsPair`) and an unused destructured value (`y` in `pretty()`): dead code removed
- the battle-card `<canvas>` had an `aria-label` but no role, so screen readers ignored the label: added `role="img"`
- the "Star on GitHub" link in battle mode had no `href` until JavaScript set it: the URL is now in the HTML, so the link works without JS
- a raw `&` in text: encoded as `&amp;`
- three empty `catch {}` blocks: kept on purpose (storage and share APIs are best effort) but now each says why

None of these change how the page looks.

### How it works, step by step

1. GitHub starts an `ubuntu-latest` runner when you push or open a PR.
2. `actions/checkout` fetches the code; `actions/setup-node` installs Node 22 and caches the npm download cache, keyed on `package-lock.json`.
3. `npm ci` installs the exact tool versions from `package-lock.json` (it fails if `package.json` and the lockfile disagree, which is what you want in CI).
4. `npm run lint:html` runs `html-validate index.html` using `.htmlvalidate.json`.
5. `npm run lint:js` runs `eslint app.js` using `eslint.config.mjs`.
6. Any error exits non-zero, the job goes red, and the PR shows a failed check.

### Key lines to look at

- `ci.yml` → `permissions: contents: read`. The default `GITHUB_TOKEN` can write to the repo; a lint job never needs that, so it gets the least privilege.
- `ci.yml` → `timeout-minutes: 5`. A hung job fails fast instead of burning the default 6 hours.
- `eslint.config.mjs` → `sourceType: "script"` and `globals.browser`. `app.js` is loaded with a plain `<script>` tag, not as a module, so it is linted that way; browser globals (`document`, `fetch`) are declared so ESLint doesn't flag them as undefined.
- `eslint.config.mjs` → `no-empty` with `allowEmptyCatch`. A narrow exception, not turning the rule off.
- `.htmlvalidate.json` turns off two style-only rules: `no-inline-style` (the slides are generated with inline styles on purpose in a no-build app) and `no-implicit-button-type` (that rule protects buttons inside forms from accidentally submitting them; both buttons in the form already set an explicit `type`, and the buttons outside it can't submit anything).

### Design choice and alternatives

- **Why add tooling to a "no dependencies" site?** The site deploys straight from `main` via GitHub Pages, so a typo in `app.js` goes live immediately. A one-minute check on every PR is cheap insurance. The tools are dev-only: the site still ships three static files.
- **Pinned versions with a lockfile** instead of `npx html-validate@latest` in the workflow: the same input always gives the same result, and a new rule in a future release can't suddenly turn CI red.
- **Alternatives:** Prettier (formatting only, no bug finding), the W3C Nu validator (needs Java or a network call), a full bundler setup (overkill for one JS file), or pre-commit hooks (only run on machines that install them; CI runs for everyone, including outside contributors).

### How to run and verify locally

```bash
npm ci
npm run lint                 # both checks
python3 -m http.server 8000  # then open http://localhost:8000 and click through
```

To see CI catch something, add `let unused = 1;` to `app.js` and run `npm run lint:js`: it fails with `no-unused-vars`.

### Likely interview questions

1. **Why `npm ci` instead of `npm install` in a pipeline?** `npm ci` installs exactly what the lockfile says, removes any existing `node_modules` first, and fails if the lockfile is out of sync. That makes builds reproducible; `npm install` may resolve newer versions and rewrite the lockfile.
2. **What does `permissions: contents: read` do, and why set it?** It limits the `GITHUB_TOKEN` the job receives to reading repository contents. If a dependency in the job were compromised, it could not push code, create releases or change issues. Least privilege by default, raised per job only when needed.
3. **How do you stop a linter from becoming noise people ignore?** Start from a recommended preset, fix real findings, and turn off only rules that conflict with a deliberate design choice, with the reason written next to the setting. Prefer narrow exceptions (like `allowEmptyCatch`) over disabling a rule outright, and keep CI fast so it stays a required check.
