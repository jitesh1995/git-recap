/* Git Recap 2026 — free, open-source year-in-review for any GitHub user.
   Everything runs in the browser using public data. MIT License. */
(() => {
'use strict';

const YEAR = 2026;
const API = 'https://api.github.com';
const CONTRIB_API = u => `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(u)}?y=${YEAR}`;
// After you publish, set this to your repo so the "Star it" links point to it.
const REPO_URL = 'https://github.com/jitesh1995/git-recap';
const SLIDE_MS = 6500;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => Number(n || 0).toLocaleString('en-US');
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const LANG_COLORS = {JavaScript:'#f1e05a',TypeScript:'#3178c6',Python:'#3572A5',Java:'#b07219',Go:'#00ADD8',Rust:'#dea584',
  'C++':'#f34b7d',C:'#8b8b8b','C#':'#178600',Ruby:'#cc342d',PHP:'#4F5D95',Swift:'#F05138',Kotlin:'#A97BFF',Dart:'#00B4AB',
  HTML:'#e34c26',CSS:'#563d7c',Shell:'#89e051',Vue:'#41b883','Jupyter Notebook':'#DA5B0B',Lua:'#000080',Zig:'#ec915c',
  Elixir:'#6e4a7e',Haskell:'#5e5086',Scala:'#c22d40',SCSS:'#c6538c',Svelte:'#ff3e00',Nix:'#7e7eff',HCL:'#844FBA',Dockerfile:'#384d54'};
const langColor = l => LANG_COLORS[l] || '#c6ff3d';

$('repo-link').href = REPO_URL;

/* ---------------- fetching ---------------- */
async function gh(path) {
  const r = await fetch(API + path, { headers: { Accept: 'application/vnd.github+json' } });
  if (r.status === 404) throw new Error('NOT_FOUND');
  if (r.status === 403 || r.status === 429) {
    const reset = Number(r.headers.get('x-ratelimit-reset')) * 1000;
    const mins = reset ? Math.max(1, Math.ceil((reset - Date.now()) / 60000)) : 60;
    throw new Error('RATE:' + mins);
  }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function getEvents(u) {
  const events = [];
  for (let p = 1; p <= 3; p++) {
    let page;
    try { page = await gh(`/users/${u}/events/public?per_page=100&page=${p}`); } catch { return { events, complete: false }; }
    events.push(...page);
    if (page.length < 100) break;
  }
  return { events, complete: true };
}

async function getContrib(u) {
  try {
    const r = await fetch(CONTRIB_API(u));
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j.contributions) ? j : null;
  } catch { return null; }
}

function cacheGet(u) {
  try { const c = JSON.parse(sessionStorage.getItem('gr:' + u.toLowerCase()));
    if (c && Date.now() - c.t < 30 * 60000) return c.d; } catch { /* storage unavailable (private mode): skip cache */ }
  return null;
}
function cacheSet(u, d) { try { sessionStorage.setItem('gr:' + u.toLowerCase(), JSON.stringify({ t: Date.now(), d })); } catch { /* storage full or blocked: caching is optional */ } }

async function gather(u) {
  const cached = cacheGet(u);
  if (cached) return cached;
  const user = await gh(`/users/${encodeURIComponent(u)}`);
  // Repos are required: without them the recap would claim 0 stars and no languages, so let a failure
  // reach the error screen. Events and the calendar are optional and the recap works around them.
  const [repos, { events, complete }, contrib] = await Promise.all([
    gh(`/users/${encodeURIComponent(u)}/repos?per_page=100&sort=pushed&type=owner`),
    getEvents(encodeURIComponent(u)),
    getContrib(u),
  ]);
  const raw = { user, repos, events, contrib };
  // Only cache full results, so a brief outage isn't replayed for the next 30 minutes.
  if (complete && contrib) cacheSet(u, raw);
  return raw;
}

/* ---------------- analysis ---------------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// `now` is a parameter so tests can pick the date.
function analyze({ user, repos, events, contrib }, now = new Date()) {
  const todayISO = iso(now);
  const yStart = `${YEAR}-01-01`, yEnd = `${YEAR}-12-31`;
  const lastDay = todayISO < yEnd ? todayISO : yEnd;

  // daily contributions
  let days = {}; let limited = false;
  if (contrib) {
    for (const c of contrib.contributions) if (c.date >= yStart && c.date <= lastDay) days[c.date] = c.count;
  } else {
    limited = true;
    for (const e of events) {
      const d = iso(new Date(e.created_at));
      if (d >= yStart && d <= lastDay) days[d] = (days[d] || 0) + 1;
    }
  }

  // walk every day of the year so far
  let total = 0, active = 0, longest = 0, run = 0, longestEnd = null, best = { date: null, count: 0 };
  const monthTotals = Array(12).fill(0), weekdayTotals = Array(7).fill(0);
  const cells = [];
  const start = new Date(YEAR, 0, 1);
  for (let i = 0; i < start.getDay(); i++) cells.push(-1);
  for (let d = new Date(start); iso(d) <= yEnd; d.setDate(d.getDate() + 1)) {
    const k = iso(d), c = days[k] || 0;
    cells.push(k > lastDay ? -2 : c);
    if (k > lastDay) continue;
    total += c;
    monthTotals[d.getMonth()] += c;
    weekdayTotals[d.getDay()] += c;
    if (c > 0) { active++; run++; if (run > longest) { longest = run; longestEnd = k; } } else run = 0;
    if (c > best.count) best = { date: k, count: c };
  }
  const daysSoFar = cells.filter(c => c >= 0).length || 1;
  const busiestMonth = monthTotals.indexOf(Math.max(...monthTotals));
  const busiestWeekday = weekdayTotals.indexOf(Math.max(...weekdayTotals));
  const weekendShare = total ? (weekdayTotals[0] + weekdayTotals[6]) / total : 0;
  const maxC = Math.max(1, ...cells);
  const heat = cells.map(c => c < 0 ? c : c === 0 ? 0 : Math.min(4, Math.ceil((c / maxC) * 4)));

  // repos & languages
  const own = (repos || []).filter(r => !r.fork);
  const forks = (repos || []).length - own.length;
  const stars = own.reduce((s, r) => s + (r.stargazers_count || 0), 0);
  const topRepo = own.slice().sort((a, b) => b.stargazers_count - a.stargazers_count)[0] || null;
  const newRepos = (repos || []).filter(r => (r.created_at || '').startsWith(String(YEAR))).length;
  const zeroStar = own.filter(r => !r.stargazers_count).length;
  const pushedThisYear = own.filter(r => (r.pushed_at || '').startsWith(String(YEAR)));
  const langBase = pushedThisYear.length ? pushedThisYear : own;
  const langW = {};
  for (const r of langBase) if (r.language) langW[r.language] = (langW[r.language] || 0) + 1 + Math.sqrt(r.size || 0) / 20;
  const lwTotal = Object.values(langW).reduce((a, b) => a + b, 0) || 1;
  const langs = Object.entries(langW).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([name, w]) => ({ name, pct: Math.max(1, Math.round((w / lwTotal) * 100)) }));

  // activity clock + event types (public events cover roughly the last 90 days)
  const hours = Array(24).fill(0); const types = {};
  let pushes = 0, prs = 0, issues = 0, starred = 0, reviews = 0;
  for (const e of events || []) {
    hours[new Date(e.created_at).getHours()]++;
    types[e.type] = (types[e.type] || 0) + 1;
    if (e.type === 'PushEvent') pushes++;
    if (e.type === 'PullRequestEvent' && e.payload?.action === 'opened') prs++;
    if (e.type === 'IssuesEvent' && e.payload?.action === 'opened') issues++;
    if (e.type === 'WatchEvent') starred++;
    if (e.type === 'PullRequestReviewEvent') reviews++;
  }
  const hasClock = (events || []).length >= 5;
  const peakHour = hasClock ? hours.indexOf(Math.max(...hours)) : null;

  const langCount = Object.keys(langW).length;
  const s = {
    login: user.login, name: user.name || user.login, avatar: user.avatar_url, followers: user.followers || 0,
    joined: (user.created_at || '').slice(0, 4), publicRepos: user.public_repos || 0,
    total, active, longest, longestEnd, best, busiestMonth, busiestWeekday, weekendShare, daysSoFar,
    perDay: total / daysSoFar, heat, limited,
    stars, topRepo, newRepos, zeroStar, forks, ownCount: own.length, langs, langCount,
    hours, peakHour, hasClock, pushes, prs, issues, starred, reviews, eventCount: (events || []).length,
  };
  s.persona = persona(s);
  s.roasts = roasts(s);
  s.hypes = hypes(s);
  return s;
}

const hourLabel = h => h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
const pretty = d => { if (!d) return ''; const [, m, dd] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${dd}`; };

function persona(s) {
  if (s.total < 30) return { emoji: '👀', title: 'The Quiet Observer', line: 'Few commits, big plans. Your best work is still loading.' };
  if (s.longest >= 100) return { emoji: '🔥', title: 'The Unbreakable Streak', line: `${s.longest} days in a row. Rest days are a rumor to you.` };
  const h = s.peakHour;
  if (h !== null && h >= 0 && h <= 4) return { emoji: '🦉', title: 'The Midnight Merger', line: 'You ship while the rest of the world sleeps.' };
  if (s.weekendShare >= 0.35) return { emoji: '⚔️', title: 'The Weekend Warrior', line: 'Weekdays pay the bills. Weekends are for building.' };
  if (h !== null && h >= 5 && h <= 8) return { emoji: '🌅', title: 'The Dawn Deployer', line: 'Coffee, commit, conquer. Before 9 AM.' };
  if (h !== null && h >= 18) return { emoji: '🌙', title: 'The After-Hours Hacker', line: 'Your best ideas show up after dinner.' };
  if (s.langs.length >= 5) return { emoji: '🧩', title: 'The Polyglot', line: `${s.langs.length}+ languages. You don't pick a stack, you collect them.` };
  if (s.weekendShare < 0.12) return { emoji: '💼', title: 'The 9-to-5 Machine', line: 'Consistent, reliable, done by dinner. Respect.' };
  return { emoji: '⚡', title: 'The Steady Shipper', line: 'Not flashy. Just always shipping.' };
}

function roasts(s) {
  const top = s.langs[0], p = top ? top.pct : 0, out = [];
  const add = (cond, t) => { if (cond) out.push(t); };
  add(s.total > 0 && s.total < 50, `${fmt(s.total)} contributions all year. Your contribution graph has more empty space than an office on a Friday afternoon.`);
  add(s.longest > 0 && s.longest <= 3, `Longest streak: ${s.longest} day${s.longest === 1 ? '' : 's'}. Your commitment issues have their own commit history.`);
  add(s.peakHour !== null && s.peakHour <= 4, `Peak hour: ${hourLabel(s.peakHour)}. Nothing good gets pushed at ${hourLabel(s.peakHour)}. You know this. You did it anyway.`);
  add(s.weekendShare >= 0.35, `${Math.round(s.weekendShare * 100)}% of your work happened on weekends. Your repos have seen more of your Saturdays than your friends have.`);
  add(s.zeroStar >= 5, `${s.zeroStar} of your repos have zero stars. They're not abandoned, they're "in stealth mode."`);
  add(s.newRepos >= 8, `${s.newRepos} new repos this year. Finishing projects is overrated anyway.`);
  add(s.forks >= 10 && s.forks > s.ownCount, `${s.forks} forks vs ${s.ownCount} repos of your own. You collect other people's code like trading cards.`);
  add(s.eventCount >= 20 && s.prs === 0, `Zero pull requests opened lately. Straight to main, no questions asked. Brave.`);
  add(s.best.count >= 40, `${s.best.count} contributions on ${pretty(s.best.date)}. Whatever deadline that was, we hope it was worth it.`);
  if (top) {
    const L = {
      JavaScript: `${p}% JavaScript. You looked at every language and chose undefined.`,
      TypeScript: `${p}% TypeScript. You spent the year arguing with the compiler. The compiler won.`,
      Python: `${p}% Python. Somewhere, an indentation error is still thinking about you.`,
      Rust: `${p}% Rust. We know. You've mentioned it.`,
      Go: `${p}% Go. if err != nil { return "this roast" }`,
      Java: `${p}% Java. Some of your class names are longer than this sentence.`,
      'C++': `${p}% C++. You enjoy pain, and segfaults are your love language.`,
      C: `${p}% C. You manage memory by hand, like a medieval scribe.`,
      HTML: `${p}% HTML. Centering a div is still a group project.`,
      CSS: `${p}% CSS. !important is doing a lot of heavy lifting in your life.`,
      Shell: `${p}% Shell. Half your code is one-liners that only work on your machine.`,
      PHP: `${p}% PHP. Bold choice. Genuinely. We admire the confidence.`,
      'Jupyter Notebook': `${p}% notebooks. Cell 47 runs. Nobody knows why. Don't touch it.`,
    };
    add(!!L[top.name], L[top.name]);
  }
  if (!out.length) out.push('We looked hard for something to roast and came up empty. Honestly, suspicious.');
  return out.slice(0, 3);
}

function hypes(s) {
  const out = [];
  const add = (c, t) => { if (c) out.push(t); };
  add(s.total >= 1000, `${fmt(s.total)} contributions. That's ${s.perDay.toFixed(1)} a day, every single day. Machine.`);
  add(s.longest >= 30, `A ${s.longest}-day streak. Most people can't keep a plant alive that long.`);
  add(s.stars >= 100, `${fmt(s.stars)} stars across your repos. People genuinely love what you build.`);
  add(s.langs.length >= 4, `${s.langs.length} languages in rotation. Range.`);
  add(s.prs >= 10, `${s.prs} pull requests opened in the last few months. Collaboration king.`);
  add(s.active >= 100, `You showed up on ${s.active} days this year. Consistency is the whole game.`);
  add(s.reviews >= 5, `${s.reviews} code reviews lately. You make other people's code better too.`);
  if (!out.length) out.push(`Every commit counts. ${fmt(s.total)} this year, and 2027 is wide open.`);
  return out.slice(0, 3);
}

/* ---------------- slides ---------------- */
function buildSlides(s, roastMode) {
  const out = [];
  out.push(`<div class="slide s-intro">
    <img class="avatar anim" src="${esc(s.avatar)}&s=240" alt="" onerror="this.style.visibility='hidden'">
    <div class="k anim">Git Recap ${YEAR}</div>
    <h2 class="anim">Hey ${esc(s.name.split(' ')[0])}.<br>Let's look back at your year in code.</h2>
    <p class="anim">Tap to continue →</p></div>`);

  const heat = s.heat.map(l => `<i class="${l > 0 ? 'l' + l : ''}"${l === -1 ? ' style="visibility:hidden"' : ''}></i>`).join('');
  out.push(`<div class="slide s-total">
    <div class="k anim">This year you made</div>
    <div class="big anim">${fmt(s.total)}</div>
    <h2 class="anim">contributions</h2>
    <p class="anim">That's about ${s.perDay.toFixed(1)} a day, across ${fmt(s.active)} active days.${s.limited ? ' (Based on your recent public activity.)' : ''}</p>
    <div class="heat anim">${heat}</div></div>`);

  out.push(`<div class="slide s-streak">
    <div class="k anim">Your longest streak</div>
    <div class="big anim">${s.longest}</div>
    <h2 class="anim">day${s.longest === 1 ? '' : 's'} in a row</h2>
    <p class="anim">${s.best.date ? `Your biggest day was <b>${pretty(s.best.date)}</b> with ${fmt(s.best.count)} contributions.` : ''}
    ${s.total ? ` Busiest month: <b>${MONTHS[s.busiestMonth]}</b>. Favorite day: <b>${DAYS[s.busiestWeekday]}</b>.` : ''}</p></div>`);

  if (s.langs.length) {
    const rows = s.langs.map(l => `<div class="lang-row anim"><div class="lbl"><span>${esc(l.name)}</span><span>${l.pct}%</span></div>
      <div class="bar"><span data-w="${l.pct}" style="background:${langColor(l.name)}"></span></div></div>`).join('');
    out.push(`<div class="slide s-lang">
      <div class="k anim">Your top language</div>
      <h2 class="anim">${esc(s.langs[0].name)}</h2>
      <div class="langs">${rows}</div></div>`);
  }

  const clock = s.hasClock ? `<div class="clock anim">${s.hours.map((v, i) => {
      const m = Math.max(...s.hours) || 1; return `<i class="${i === s.peakHour ? 'peak' : ''}" style="height:${Math.max(3, (v / m) * 100)}%"></i>`; }).join('')}</div>
      <div class="clock-l anim"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div>` : '';
  out.push(`<div class="slide s-time">
    <div class="k anim">Your developer personality</div>
    <div class="persona-emoji anim">${s.persona.emoji}</div>
    <h2 class="anim">${esc(s.persona.title)}</h2>
    <p class="anim">${esc(s.persona.line)}${s.hasClock ? ` Peak hour: <b>${hourLabel(s.peakHour)}</b>.` : ''}</p>
    ${clock}</div>`);

  if (s.topRepo && s.topRepo.stargazers_count > 0) {
    out.push(`<div class="slide s-repo">
      <div class="k anim">Your star repo</div>
      <h2 class="anim" style="word-break:break-word">${esc(s.topRepo.name)}</h2>
      <p class="anim">${esc((s.topRepo.description || '').slice(0, 140))}</p>
      <div class="big anim" style="font-size:clamp(64px,18vw,96px)">★ ${fmt(s.topRepo.stargazers_count)}</div>
      <p class="anim">${fmt(s.stars)} stars across all your repos${s.newRepos ? `, and ${s.newRepos} new repo${s.newRepos === 1 ? '' : 's'} this year` : ''}.</p></div>`);
  }

  const lines = roastMode ? s.roasts : s.hypes;
  out.push(`<div class="slide ${roastMode ? 's-roast' : 's-hype'}">
    <div class="k anim">${roastMode ? 'You asked for this 🔥' : 'Real talk'}</div>
    <h2 class="anim">${roastMode ? 'The roast' : 'Your highlights'}</h2>
    <ul class="roast-list">${lines.map(l => `<li class="anim">${esc(l)}</li>`).join('')}</ul></div>`);

  out.push(`<div class="slide s-card">
    <div class="k" style="text-align:center">Your ${YEAR} card</div>
    <canvas id="card-canvas" width="1080" height="1350" aria-label="Your Git Recap card"></canvas>
    <div class="actions">
      <button class="primary" id="dl">⬇ Download card</button>
      <button id="share-x">Post on X</button>
      <button id="share-li">LinkedIn</button>
      <button id="copy-link">Copy link</button>
      <button id="again">Try another</button>
    </div>
    <div class="badge-box">⚔️ <b style="color:#fff">Battle a friend.</b> See who had the better year:
      <div class="battle-box"><input id="battle-input" placeholder="friend's username" spellcheck="false" autocapitalize="off" maxlength="39"><button id="battle-go">Fight</button></div>
    </div>
    <div class="badge-box">Add this badge to your GitHub profile README:
      <img id="badge-img" alt="Git Recap badge">
      <code id="badge-md"></code>
      <div class="actions" style="margin-top:10px"><button id="copy-badge" style="grid-column:1/-1">Copy badge code</button></div>
    </div>
    <p style="text-align:center;font-size:13px;color:#7c7c99;margin-top:16px">Free & open source. <a href="${esc(REPO_URL)}" target="_blank" rel="noopener" style="font-weight:800">★ Star Git Recap on GitHub</a></p>
  </div>`);
  return out;
}

/* ---------------- story player ---------------- */
let idx = 0, timer = null, startT = 0, slidesEls = [], barEls = [];

function showSlide(i) {
  idx = Math.max(0, Math.min(slidesEls.length - 1, i));
  slidesEls.forEach((el, n) => el.classList.toggle('on', n === idx));
  barEls.forEach((b, n) => { b.classList.toggle('done', n < idx); b.firstChild.style.width = n < idx ? '100%' : '0'; });
  const el = slidesEls[idx];
  el.querySelectorAll('.bar span').forEach(b => { b.style.width = '0'; requestAnimationFrame(() => setTimeout(() => b.style.width = b.dataset.w + '%', 150)); });
  const last = idx === slidesEls.length - 1;
  $('story').classList.toggle('on-card', last);
  cancelAnimationFrame(timer);
  if (last) { barEls[idx].firstChild.style.width = '100%'; return; }
  startT = performance.now();
  const tick = t => {
    const p = Math.min(1, (t - startT) / SLIDE_MS);
    barEls[idx].firstChild.style.width = p * 100 + '%';
    if (p >= 1) showSlide(idx + 1); else timer = requestAnimationFrame(tick);
  };
  timer = requestAnimationFrame(tick);
}

function openStory(s, roastMode) {
  const html = buildSlides(s, roastMode);
  $('slides').innerHTML = html.join('');
  slidesEls = [...$('slides').children];
  $('bars').innerHTML = slidesEls.map(() => '<div><span></span></div>').join('');
  barEls = [...$('bars').children];
  show('story');
  showSlide(0);
  wireCard(s, roastMode);
}

function show(id) { document.querySelectorAll('.screen').forEach(e => e.classList.toggle('active', e.id === id)); }
function closeStory() { cancelAnimationFrame(timer); show('home'); history.replaceState(null, '', location.pathname); }

$('tap-left').addEventListener('click', () => showSlide(idx - 1));
$('tap-right').addEventListener('click', () => showSlide(idx + 1));
$('close').addEventListener('click', closeStory);
document.addEventListener('keydown', e => {
  if (!$('story').classList.contains('active')) return;
  if (e.key === 'Escape') return closeStory();
  // Don't steal keys from controls inside the story: arrows move the text cursor, Space presses a button.
  if (e.target.closest('#story input')) return;
  if (e.key === ' ' && e.target.closest('#story button')) return;
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); showSlide(idx + 1); }
  if (e.key === 'ArrowLeft') showSlide(idx - 1);
});

/* ---------------- share card (canvas) ---------------- */
async function loadAvatar(url) {
  try {
    const r = await fetch(url + '&s=240'); if (!r.ok) return null;
    const blobUrl = URL.createObjectURL(await r.blob());
    return await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = blobUrl; });
  } catch { return null; }
}

function wrap(ctx, text, x, y, maxW, lh, maxLines = 4) {
  const words = text.split(' '); let line = '', lines = [];
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s+\S*$/, '') + '…'; }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return lines.length;
}

async function drawCard(s, roastMode) {
  const c = $('card-canvas'); if (!c) return; const ctx = c.getContext('2d');
  const W = 1080, H = 1350, F = getComputedStyle(document.body).fontFamily;
  const g = ctx.createLinearGradient(0, 0, W, 620); g.addColorStop(0, '#7b5cff'); g.addColorStop(1, '#ff4fa3');
  ctx.fillStyle = '#0b0b14'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = g; roundRect(ctx, 0, 0, W, 560, 0); ctx.fill();
  // header
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `800 30px ${F}`; ctx.letterSpacing = '6px';
  ctx.fillText(`GIT RECAP ${YEAR}`, 70, 100); ctx.letterSpacing = '0px';
  const av = await loadAvatar(s.avatar);
  ctx.save(); ctx.beginPath(); ctx.arc(160, 260, 90, 0, Math.PI * 2); ctx.closePath();
  if (av) { ctx.clip(); ctx.drawImage(av, 70, 170, 180, 180); }
  else { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `900 90px ${F}`; ctx.textAlign = 'center'; ctx.fillText(s.login[0].toUpperCase(), 160, 292); ctx.textAlign = 'left'; }
  ctx.restore();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(160, 260, 92, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `900 64px ${F}`; fitText(ctx, s.name, 290, 250, 720, 64, F);
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `700 36px ${F}`; ctx.fillText('@' + s.login, 290, 305);
  // persona
  ctx.fillStyle = '#fff'; ctx.font = `900 54px ${F}`;
  fitText(ctx, `${s.persona.emoji}  ${s.persona.title}`, 70, 460, 940, 54, F);
  // stats grid
  const stats = [
    ['Contributions', fmt(s.total), '#c6ff3d'],
    ['Longest streak', `${s.longest} days`, '#ff8a3d'],
    ['Top language', s.langs[0] ? s.langs[0].name : '—', s.langs[0] ? langColor(s.langs[0].name) : '#fff'],
    ['Stars earned', '★ ' + fmt(s.stars), '#3de0ff'],
  ];
  stats.forEach(([k, v, col], i) => {
    const x = 70 + (i % 2) * 480, y = 610 + Math.floor(i / 2) * 200;
    ctx.fillStyle = 'rgba(255,255,255,.06)'; roundRect(ctx, x, y, 460, 180, 28); ctx.fill();
    ctx.fillStyle = '#a7a7c2'; ctx.font = `700 28px ${F}`; ctx.fillText(k.toUpperCase(), x + 32, y + 56);
    ctx.fillStyle = col; ctx.font = `900 64px ${F}`; fitText(ctx, v, x + 32, y + 140, 400, 64, F);
  });
  // line
  const line = (roastMode ? s.roasts : s.hypes)[0];
  ctx.fillStyle = roastMode ? '#ff8a3d' : '#c6ff3d'; ctx.font = `800 26px ${F}`;
  ctx.fillText(roastMode ? 'THE ROAST 🔥' : 'HIGHLIGHT', 70, 1040);
  ctx.fillStyle = '#fff'; ctx.font = `600 34px ${F}`; wrap(ctx, line, 70, 1088, 940, 46, 3);
  // mini heatmap: the most recent 40 weeks
  const filled = s.heat, size = 11, gap = 3, hx = 70, hy = 1215;
  const lastIdx = filled.reduce((m, v, i) => v >= 0 ? i : m, 0);
  const endCol = Math.floor(lastIdx / 7), startCol = Math.max(0, endCol - 39);
  for (let col = startCol; col <= endCol; col++) for (let r = 0; r < 7; r++) {
    const v = filled[col * 7 + r]; if (v === undefined || v < 0) continue;
    ctx.fillStyle = ['rgba(255,255,255,.08)', '#3f6212', '#65a30d', '#a3e635', '#c6ff3d'][v];
    ctx.fillRect(hx + (col - startCol) * (size + gap), hy + r * (size + gap), size, size);
  }
  ctx.fillStyle = '#6f6f8c'; ctx.font = `700 26px ${F}`; ctx.textAlign = 'right';
  ctx.fillText(siteHost(), W - 70, H - 40); ctx.textAlign = 'left';
}
function fitText(ctx, t, x, y, maxW, size, F) {
  const weight = ctx.font.split(' ')[0];
  let sz = size; while (sz > 22) { ctx.font = `${weight} ${sz}px ${F}`; if (ctx.measureText(t).width <= maxW) break; sz -= 2; }
  ctx.fillText(t, x, y);
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
const siteBase = () => location.origin + location.pathname;
const siteHost = () => (location.host + location.pathname).replace(/\/$/, '').replace(/index\.html$/, '') || 'git-recap';
const shareUrl = s => `${siteBase()}?u=${encodeURIComponent(s.login)}`;

function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1800); }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied!'); } catch { prompt('Copy this:', text); } }

function wireCard(s, roastMode) {
  drawCard(s, roastMode);
  const text = roastMode
    ? `Got roasted by my Git Recap ${YEAR} 🔥 I'm "${s.persona.title}" with ${fmt(s.total)} contributions. Get yours:`
    : `My ${YEAR} in code: ${fmt(s.total)} contributions, a ${s.longest}-day streak, mostly ${s.langs[0]?.name || 'code'}. I'm "${s.persona.title}" ${s.persona.emoji} Get yours:`;
  $('dl').onclick = () => $('card-canvas').toBlob(async b => {
    const file = new File([b], `git-recap-${YEAR}-${s.login}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer:coarse)').matches) {
      try { await navigator.share({ files: [file], text: text + ' ' + shareUrl(s) }); return; } catch { /* share cancelled or unsupported: fall back to download */ }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
  $('share-x').onclick = () => window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl(s))}`, '_blank', 'noopener');
  $('share-li').onclick = () => window.open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl(s))}`, '_blank', 'noopener');
  $('copy-link').onclick = () => copy(shareUrl(s));
  $('again').onclick = closeStory;
  const shield = t => encodeURIComponent(t.replace(/-/g, '--').replace(/_/g, '__'));
  const badge = `https://img.shields.io/badge/${shield('Git Recap ' + YEAR)}-${shield(s.persona.title)}-ff4fa3?style=for-the-badge`;
  const md = `[![Git Recap ${YEAR}](${badge})](${shareUrl(s)})`;
  $('badge-img').src = badge; $('badge-md').textContent = md;
  $('copy-badge').onclick = () => copy(md);
  const fight = () => { const v = $('battle-input').value.trim(); if (v) runVersus(s.login, v); };
  $('battle-go').onclick = fight;
  $('battle-input').onkeydown = e => { if (e.key === 'Enter') fight(); };
}

/* ---------------- battle mode ---------------- */
function battleRows(a, b) {
  return [
    ['Contributions', a.total, b.total, fmt],
    ['Longest streak', a.longest, b.longest, v => `${v} day${v === 1 ? '' : 's'}`],
    ['Active days', a.active, b.active, fmt],
    ['Biggest day', a.best.count, b.best.count, fmt],
    ['Stars earned', a.stars, b.stars, v => '★ ' + fmt(v)],
    ['Languages', a.langCount, b.langCount, fmt],
  ].map(([k, x, y, f]) => ({ k, fx: f(x), fy: f(y), win: x > y ? 'a' : y > x ? 'b' : 'tie' }));
}

function verdict(a, b, rows) {
  const aw = rows.filter(r => r.win === 'a').length, bw = rows.filter(r => r.win === 'b').length;
  if (aw === bw) return { winner: null, score: `${aw}–${bw}`, line: `${aw}–${bw}. Too close to call. Rematch in 2027.` };
  const [w, l, hi, lo] = aw > bw ? [a, b, aw, bw] : [b, a, bw, aw];
  const outs = [`${l.login}, there's always 2027.`, `${l.login} has been notified. Thoughts and prayers.`,
    `${l.login}, maybe touch some code this December.`, `${l.login} demands a rematch.`];
  const pick = lo === 0 ? 'Flawless victory.' : outs[(a.login.length + b.login.length) % outs.length];
  return { winner: w, score: `${hi}–${lo}`, line: `${w.login} wins ${hi}–${lo}. ${pick}` };
}

async function drawVersus(a, b) {
  const c = $('vs-canvas'), ctx = c.getContext('2d');
  const W = 1080, H = 1350, F = getComputedStyle(document.body).fontFamily;
  const rows = battleRows(a, b), v = verdict(a, b, rows);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0b0b14'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#7b5cff'); g.addColorStop(1, '#ff4fa3');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `800 30px ${F}`; ctx.letterSpacing = '6px';
  ctx.fillText(`GIT RECAP ${YEAR} · BATTLE`, W / 2, 84); ctx.letterSpacing = '0px';
  const [avA, avB] = await Promise.all([loadAvatar(a.avatar), loadAvatar(b.avatar)]);
  const people = [[a, avA, 270], [b, avB, 810]];
  for (const [p, av, x] of people) {
    ctx.save(); ctx.beginPath(); ctx.arc(x, 250, 110, 0, Math.PI * 2); ctx.closePath();
    if (av) { ctx.clip(); ctx.drawImage(av, x - 110, 140, 220, 220); }
    else { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `900 100px ${F}`; ctx.fillText(p.login[0].toUpperCase(), x, 285); }
    ctx.restore();
    const won = v.winner && v.winner.login === p.login;
    ctx.strokeStyle = won ? '#c6ff3d' : '#fff'; ctx.lineWidth = won ? 12 : 8;
    ctx.beginPath(); ctx.arc(x, 250, 113, 0, Math.PI * 2); ctx.stroke();
    if (won) { ctx.font = `80px ${F}`; ctx.fillText('👑', x + 95, 175); }
    ctx.fillStyle = '#fff'; ctx.font = `900 44px ${F}`; fitText(ctx, p.login, x, 425, 400, 44, F);
  }
  ctx.fillStyle = '#c6ff3d'; ctx.beginPath(); ctx.arc(W / 2, 250, 62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#111'; ctx.font = `900 50px ${F}`; ctx.fillText('VS', W / 2, 268);
  rows.forEach((r, i) => {
    const y = 545 + i * 102;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.fillRect(40, y - 10, W - 80, 102); }
    ctx.fillStyle = '#a7a7c2'; ctx.font = `700 24px ${F}`; ctx.fillText(r.k.toUpperCase(), W / 2, y + 52);
    const col = side => r.win === 'tie' ? '#fff' : r.win === side ? '#c6ff3d' : '#5d5d78';
    ctx.font = `900 52px ${F}`;
    ctx.fillStyle = col('a'); fitText(ctx, r.fx, 230, y + 62, 330, 52, F);
    ctx.fillStyle = col('b'); fitText(ctx, r.fy, 850, y + 62, 330, 52, F);
  });
  ctx.fillStyle = v.winner ? '#c6ff3d' : '#fff'; roundRect(ctx, 40, 1175, W - 80, 110, 26); ctx.fill();
  ctx.fillStyle = '#111'; ctx.font = `900 38px ${F}`; fitText(ctx, v.line, W / 2, 1243, W - 140, 38, F);
  ctx.fillStyle = '#6f6f8c'; ctx.font = `700 24px ${F}`; ctx.fillText(siteHost(), W / 2, 1325);
  ctx.textAlign = 'left';
  return v;
}

async function openVersus(a, b) {
  show('versus');
  history.replaceState(null, '', `?u=${encodeURIComponent(a.login)}&vs=${encodeURIComponent(b.login)}`);
  const v = await drawVersus(a, b);
  const link = `${siteBase()}?u=${encodeURIComponent(a.login)}&vs=${encodeURIComponent(b.login)}`;
  const text = `${a.login} vs ${b.login} on Git Recap ${YEAR} ⚔️ ${v.line} Battle your friends:`;
  $('vs-dl').onclick = () => $('vs-canvas').toBlob(blob => {
    const el = document.createElement('a'); el.href = URL.createObjectURL(blob);
    el.download = `git-recap-${YEAR}-${a.login}-vs-${b.login}.png`; el.click(); setTimeout(() => URL.revokeObjectURL(el.href), 4000);
  }, 'image/png');
  $('vs-x').onclick = () => window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`, '_blank', 'noopener');
  $('vs-copy').onclick = () => copy(link);
  $('vs-rematch').onclick = () => openVersus(b, a);
  $('vs-back').onclick = () => { cancelAnimationFrame(timer); show('home'); history.replaceState(null, '', location.pathname); };
}

/* ---------------- main ---------------- */
const LOADING = ['Reading your commits…', 'Counting your streaks…', 'Judging your variable names…', 'Measuring your caffeine intake…', 'Wrapping it up…'];
const cleanName = u => String(u || '').trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').split('/')[0];
const validName = u => /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(u);

async function withLoading(fn) {
  $('error').textContent = '';
  cancelAnimationFrame(timer);
  show('loading');
  let li = 0; $('loading-text').textContent = LOADING[0];
  const iv = setInterval(() => { li = (li + 1) % LOADING.length; $('loading-text').textContent = LOADING[li]; }, 1100);
  try { await fn(); }
  catch (e) {
    show('home');
    const m = String(e.message);
    $('error').textContent = m.startsWith('NOT_FOUND') ? `No GitHub user called "${m.split(':')[1] || ''}".`
      : m.startsWith('RATE:') ? `GitHub's free limit was hit for your network. Try again in about ${m.slice(5)} min.`
      : 'Could not reach GitHub. Check your connection and try again.';
  } finally { clearInterval(iv); }
}
const load = u => gather(u).then(raw => analyze(raw)).catch(e => { throw new Error(e.message === 'NOT_FOUND' ? 'NOT_FOUND:' + u : e.message); });

function run(u, roastMode) {
  u = cleanName(u);
  if (!validName(u)) { $('error').textContent = "That doesn't look like a GitHub username."; return; }
  return withLoading(async () => {
    const s = await load(u);
    history.replaceState(null, '', `?u=${encodeURIComponent(s.login)}${roastMode ? '&roast=1' : ''}`);
    openStory(s, roastMode);
  });
}

function runVersus(u1, u2) {
  u1 = cleanName(u1); u2 = cleanName(u2);
  if (!validName(u1) || !validName(u2)) { show('home'); $('error').textContent = "One of those doesn't look like a GitHub username."; return; }
  if (u1.toLowerCase() === u2.toLowerCase()) { show('home'); $('error').textContent = "You can't battle yourself. Pick a friend!"; return; }
  return withLoading(async () => {
    const [a, b] = await Promise.all([load(u1), load(u2)]);
    await openVersus(a, b);
  });
}

$('vs-toggle').addEventListener('click', () => {
  const on = $('vs-wrap').hidden;
  $('vs-wrap').hidden = !on;
  $('vs-toggle').textContent = on ? '← Just my recap' : '⚔️ Battle a friend instead';
  $('go').textContent = on ? 'Start the battle ⚔️' : 'Unwrap my year';
  if (on) $('vs-user').focus();
});
$('form').addEventListener('submit', e => {
  e.preventDefault();
  if (!$('vs-wrap').hidden && $('vs-user').value.trim()) runVersus($('username').value, $('vs-user').value);
  else run($('username').value, $('roast').checked);
});
document.querySelectorAll('.examples button').forEach(b => b.addEventListener('click', () => { $('username').value = b.dataset.u; run(b.dataset.u, $('roast').checked); }));

const q = new URLSearchParams(location.search);
if (q.get('u') && q.get('vs')) { $('username').value = q.get('u'); runVersus(q.get('u'), q.get('vs')); }
else if (q.get('u')) { $('username').value = q.get('u'); $('roast').checked = q.get('roast') === '1'; run(q.get('u'), q.get('roast') === '1'); }

window.__gitRecap = { analyze }; // used by test/app.test.js
})();
