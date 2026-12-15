<div align="center">

# Git Recap 2026

**Your year in code, in 60 seconds.** Type any GitHub username and get a story-style year-in-review: contributions, streaks, top languages, your developer personality and, if you dare, a roast. 🔥

### [▶ Try it now](https://jitesh1995.github.io/git-recap/)

Free · No login · No tracking · No server · 100% open source

<img src="docs/slides.png" alt="Git Recap story slides" width="900">

</div>

## What you get

- **Contributions and heatmap** for 2026, with your active days and daily average
- **Longest streak**, biggest day, busiest month and favorite weekday
- **Top languages** across the repos you worked on this year
- **Your developer personality**: The Midnight Merger 🦉, The Weekend Warrior ⚔️, The Dawn Deployer 🌅 and more, based on when you actually code
- **Your star repo** and total stars earned
- **Battle a friend ⚔️**: two usernames go head to head on 6 stats, with a winner and a battle card (`?u=you&vs=friend`)
- **Roast mode 🔥**: gentle, specific roasts built from your real stats (or switch it off for highlights)
- **A shareable card** (1080×1350), ready for X, LinkedIn or Instagram
- **A badge for your profile README**:

```md
[![Git Recap 2026](https://img.shields.io/badge/Git%20Recap%202026-The%20Midnight%20Merger-ff4fa3?style=for-the-badge)](https://jitesh1995.github.io/git-recap/?u=your-username)
```

<img src="docs/example-card.png" alt="Example share card (sample data)" width="360">

*Example card made with sample data.*

## Share links

Every recap has its own link: `https://jitesh1995.github.io/git-recap/?u=your-username`. Add `&roast=1` to send someone straight to the roast.

## Privacy

There's no backend. Your browser fetches public data directly from:

- the GitHub REST API (profile, public repos, recent public events)
- [github-contributions-api](https://github.com/grubersjoe/github-contributions-api) for the yearly contribution calendar

Nothing is stored except a 30-minute cache in your own browser tab. No analytics, no cookies, no accounts.

## Run it yourself

It's three static files. No build step, no dependencies.

```bash
git clone https://github.com/jitesh1995/git-recap.git
cd git-recap
python3 -m http.server 8000   # then open http://localhost:8000
```

### Checks

The site has no build step, but every push and pull request runs three quick checks in GitHub Actions (`.github/workflows/ci.yml`): HTML validation with [html-validate](https://html-validate.org/), JavaScript linting with [ESLint](https://eslint.org/), and tests that load the real page in [jsdom](https://github.com/jsdom/jsdom) with the network stubbed. Run them locally with:

```bash
npm ci
npm run lint
npm test
```

`package.json` only lists these dev tools; nothing from `node_modules` is shipped to the site.

To host your own copy for free: fork the repo, go to **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.

## Good to know

- Unauthenticated GitHub API calls are limited to 60 per hour per network. One recap uses about 5, so that's around 12 recaps an hour from one network.
- The activity clock and personality use your last ~90 days of public events (that's all GitHub's public events API returns), shown in the viewer's time zone.
- Contribution counts include private contributions only if the user has turned on "Include private contributions" on their profile.
- If the contributions calendar can't be loaded, the recap falls back to recent public activity and says so.

## Contributing

PRs are welcome, especially:

- new roast lines and personalities (see `roasts()` and `persona()` in `app.js`)
- more card themes
- translations

If it made you laugh, **a ⭐ helps other people find it.**

## License

MIT. Not affiliated with or endorsed by GitHub.
