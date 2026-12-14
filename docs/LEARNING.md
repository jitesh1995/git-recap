# Learning notes

Short "explain it" notes for each change: what was built, how it works, and how to talk about it in an interview.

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
