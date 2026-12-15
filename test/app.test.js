// Tests run the real index.html + app.js inside jsdom, with the network stubbed.
// app.js is a plain browser script (no exports), so loading the page is the only honest way in.
const { test, describe, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

process.env.TZ = 'UTC'; // the app uses local time, so pin it to keep results the same on every machine

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const SITE = 'https://jitesh1995.github.io/git-recap/';

const user = { login: 'tester', name: 'Test Er', avatar_url: 'https://avatars.test/u/1?v=4', created_at: '2020-01-01T00:00:00Z' };
const repo = (over = {}) => ({ name: 'r', fork: false, stargazers_count: 0, size: 0, language: 'Go',
  created_at: '2024-01-01T00:00:00Z', pushed_at: '2026-06-01T00:00:00Z', ...over });
const event = (created_at, type = 'PushEvent') => ({ type, created_at, payload: {} });
const calendar = counts => ({ contributions: Object.entries(counts).map(([date, count]) => ({ date, count })) });

const ok = body => ({ ok: true, status: 200, headers: new Headers(), json: async () => body });
const rateLimited = () => ({ ok: false, status: 403, headers: new Headers(), json: async () => ({}) });

let dom;
afterEach(() => dom?.window.close());

function loadPage({ query = '', responses = {} } = {}) {
  dom = new JSDOM(html, { url: SITE + query, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const calls = [];
  window.fetch = async url => {
    calls.push(url);
    if (url.includes('jogruber')) return responses.contrib ?? ok(calendar({ '2026-01-05': 4 }));
    if (url.includes('/events/')) return responses.events ?? ok([]);
    if (url.includes('/repos?')) return responses.repos ?? ok([repo({ stargazers_count: 7 })]);
    if (url.includes('/users/')) return ok(user);
    return { ok: false, status: 404, headers: new Headers() }; // avatar: the card falls back to an initial
  };
  // jsdom has no canvas. Drawing is not under test, so accept every call and ignore it.
  window.HTMLCanvasElement.prototype.getContext = () => new Proxy({ font: '' }, {
    get: (t, k) => k in t ? t[k] : () => ({ width: 0, addColorStop() {} }),
  });
  window.eval(script);
  return { window, calls, $: id => window.document.getElementById(id) };
}

async function until(check, what) {
  for (let i = 0; i < 200; i++) { if (check()) return; await new Promise(r => setTimeout(r, 5)); }
  assert.fail(`timed out waiting for ${what}`);
}
const isActive = (page, id) => page.$(id).classList.contains('active');

describe('analyze()', () => {
  const analyze = (raw, now = '2026-12-14T12:00:00Z') =>
    loadPage().window.__gitRecap.analyze({ user, repos: [], events: [], contrib: calendar({}), ...raw }, new Date(now));

  test('counts totals, active days and the longest streak', () => {
    const s = analyze({ contrib: calendar({ '2026-03-01': 1, '2026-03-02': 2, '2026-03-03': 9, '2026-03-05': 1 }) });
    assert.equal(s.total, 13);
    assert.equal(s.active, 4);
    assert.equal(s.longest, 3);
    assert.equal(s.longestEnd, '2026-03-03');
    assert.equal(s.best.date, '2026-03-03');
    assert.equal(s.busiestMonth, 2);
  });

  test('ignores other years and days that have not happened yet', () => {
    const s = analyze({ contrib: calendar({ '2025-12-31': 50, '2026-12-14': 1, '2026-12-15': 50 }) });
    assert.equal(s.total, 1);
    assert.equal(s.daysSoFar, 348); // Jan 1 to Dec 14 inclusive
  });

  test('covers exactly one full year when viewed after it ends', () => {
    assert.equal(analyze({}, '2027-02-01T12:00:00Z').daysSoFar, 365);
  });

  // Chile's clocks go back in April, so stepping by 24 hours would count that day twice. Stop in June:
  // over a full year the hour lost in September would cancel it out and hide the bug.
  test('counts each day once when the clocks change', t => {
    process.env.TZ = 'America/Santiago';
    t.after(() => { process.env.TZ = 'UTC'; });
    const days = {};
    for (let ms = Date.UTC(2026, 0, 1); ms <= Date.UTC(2026, 5, 30); ms += 864e5) days[new Date(ms).toISOString().slice(0, 10)] = 1;
    const s = analyze({ contrib: calendar(days) }, '2026-06-30T16:00:00Z');
    assert.equal(s.longest, 181);
    assert.equal(s.total, 181);
  });

  test('falls back to public events when the calendar is missing, and says so', () => {
    const s = analyze({ contrib: null, events: [event('2026-12-01T10:00:00Z'), event('2026-12-01T11:00:00Z')] });
    assert.equal(s.limited, true);
    assert.equal(s.total, 2);
    assert.equal(s.active, 1);
  });

  test('leaves forks out of stars and languages', () => {
    const s = analyze({ repos: [repo({ stargazers_count: 3 }), repo({ fork: true, stargazers_count: 900, language: 'C' })] });
    assert.equal(s.stars, 3);
    assert.equal(s.forks, 1);
    assert.equal(s.langs.map(l => l.name).join(), 'Go');
  });

  test('picks the personality from the peak hour', () => {
    const contrib = calendar({ '2026-03-02': 40 });
    const at = hour => Array.from({ length: 5 }, () => event(`2026-12-01T${hour}:30:00Z`));
    assert.equal(analyze({ contrib, events: at('02') }).persona.title, 'The Midnight Merger');
    assert.equal(analyze({ contrib, events: at('21') }).persona.title, 'The After-Hours Hacker');
  });
});

describe('loading a recap', () => {
  const cached = page => page.window.sessionStorage.getItem('gr:tester') !== null;

  test('caches a complete result', async () => {
    const page = loadPage({ query: '?u=tester' });
    await until(() => isActive(page, 'story'), 'the story');
    assert.ok(cached(page));
  });

  test('shows the rate-limit message instead of a recap with zero stars', async () => {
    const page = loadPage({ query: '?u=tester', responses: { repos: rateLimited() } });
    await until(() => !isActive(page, 'loading'), 'loading to finish');
    assert.ok(isActive(page, 'home'));
    assert.match(page.$('error').textContent, /free limit/);
    assert.ok(!cached(page));
  });

  for (const source of ['events', 'contrib']) {
    test(`shows but does not cache a recap when ${source} failed`, async () => {
      const page = loadPage({ query: '?u=tester', responses: { [source]: rateLimited() } });
      await until(() => isActive(page, 'story'), 'the story');
      assert.ok(!cached(page));
    });
  }
});

describe('story keyboard controls', () => {
  async function openLastSlide() {
    const page = loadPage({ query: '?u=tester' });
    await until(() => isActive(page, 'story'), 'the story');
    const slides = [...page.$('slides').children];
    const current = () => slides.findIndex(el => el.classList.contains('on'));
    // dispatchEvent returns false when the page called preventDefault()
    const press = (key, el = page.window.document.body) =>
      el.dispatchEvent(new page.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    while (current() < slides.length - 1) press('ArrowRight');
    return { page, press, current, last: slides.length - 1 };
  }

  test('arrow keys move between slides', async () => {
    const { press, current, last } = await openLastSlide();
    press('ArrowLeft');
    assert.equal(current(), last - 1);
  });

  test('arrow keys move the cursor, not the slide, while typing a username', async () => {
    const { page, press, current, last } = await openLastSlide();
    press('ArrowLeft', page.$('battle-input'));
    assert.equal(current(), last);
  });

  test('Space still activates a focused button', async () => {
    const { page, press } = await openLastSlide();
    assert.equal(press(' ', page.$('dl')), true);
  });

  test('Escape closes the story, even from the text box', async () => {
    const { page, press } = await openLastSlide();
    press('Escape', page.$('battle-input'));
    assert.ok(isActive(page, 'home'));
  });
});
