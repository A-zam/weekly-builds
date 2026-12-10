{
  const S = window.Squint;
  const $ = (id) => document.getElementById(id);
  const KEY = 'squint.v1';
  const NAMES = { hue: 'Hue', ruler: 'Length', area: 'Area', level: 'Level', clock: 'Clock' };
  const HOW = {
    hue: 'Memorize this colour. When it fades, turn the dial until the circle matches it.',
    ruler: 'Stretch the flat line until it is exactly as long as the upright one.',
    area: 'Resize the square until it covers the same area as the circle.',
    level: 'Turn the blue rod until it is perfectly level. Ignore the tilted frame.',
    clock: 'Press Start, then Stop when exactly {s} seconds have passed. No clock is shown.',
  };

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode: play on without saving */ } };
  let store = load();
  let st = null;
  let token = 0;
  let tick = null;

  const kind = () => S.ROUNDS[st.idx];
  const hsl = (h, p) => `hsl(${h} ${p.s}% ${p.l}%)`;
  const rad = (d) => (d * Math.PI) / 180;
  const total = (rs) => rs.reduce((a, r) => a + r.s, 0);
  const dial = $('dial');

  function dialToValue(k) { const [a, b] = S.DIALS[k]; return a + ((b - a) * dial.value) / 1000; }
  function valueToDial(k, v) { const [a, b] = S.DIALS[k]; dial.value = Math.round(((v - a) / (b - a)) * 1000); }

  function arc(r, frac) {
    const f = Math.min(Math.max(frac, 0.001), 0.999), a = f * 2 * Math.PI;
    return `M50 ${50 - r} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${50 + r * Math.sin(a)} ${50 - r * Math.cos(a)}`;
  }

  function draw() {
    const k = kind(), p = st.puzzle[k], g = st.guess, rev = st.phase === 'reveal';
    let h = '';
    if (k === 'hue') {
      const c = st.puzzle.hue;
      if (st.phase === 'memo') {
        h = `<circle cx="50" cy="50" r="34" fill="${hsl(c.h, c)}"/>
             <circle class="timer" cx="50" cy="50" r="42" fill="none" stroke="var(--ink)" stroke-width="2" stroke-dasharray="264" stroke-dashoffset="0"/>`;
      } else if (rev) {
        h = `<path d="M50 16 A34 34 0 0 0 50 84 Z" fill="${hsl(c.h, c)}"/><path d="M50 16 A34 34 0 0 1 50 84 Z" fill="${hsl(g, c)}"/>
             <line x1="50" y1="12" x2="50" y2="88" stroke="var(--bg)" stroke-width="1.2"/>
             <rect x="14" y="90" width="12" height="3" fill="var(--mg)"/><rect x="74" y="90" width="12" height="3" fill="var(--cy)"/>`;
      } else {
        h = `<circle cx="50" cy="50" r="34" fill="${hsl(g, c)}"/>`;
      }
    } else if (k === 'ruler') {
      const t = rad(p.tilt), dx = (Math.sin(t) * p.len) / 2, dy = (Math.cos(t) * p.len) / 2;
      h = `<line x1="${20 - dx}" y1="${50 + dy}" x2="${20 + dx}" y2="${50 - dy}" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/>
           <line x1="34" y1="50" x2="${34 + g}" y2="50" stroke="var(--cy)" stroke-width="2.4" stroke-linecap="round"/>`;
      if (rev) h += `<line x1="34" y1="56" x2="${34 + p.len}" y2="56" stroke="var(--mg)" stroke-width="1.6" stroke-dasharray="2 1.5"/>`;
    } else if (k === 'area') {
      h = `<circle cx="27" cy="50" r="${p.r}" fill="var(--ink)"/>
           <rect x="${70 - g / 2}" y="${50 - g / 2}" width="${g}" height="${g}" fill="var(--cy)"/>`;
      if (rev) { const s = p.r * Math.sqrt(Math.PI); h += `<rect x="${70 - s / 2}" y="${50 - s / 2}" width="${s}" height="${s}" fill="none" stroke="var(--mg)" stroke-width="1.2" stroke-dasharray="2 1.5"/>`; }
    } else if (k === 'level') {
      h = `<circle cx="50" cy="50" r="49" fill="var(--stage2)"/>
           <rect x="17" y="17" width="66" height="66" fill="none" stroke="var(--ink)" stroke-width="2.2" transform="rotate(${p.tilt} 50 50)"/>
           <line x1="26" y1="50" x2="74" y2="50" stroke="var(--cy)" stroke-width="2.6" stroke-linecap="round" transform="rotate(${g} 50 50)"/>
           <circle cx="50" cy="50" r="1.6" fill="var(--ink)"/>`;
      if (rev) h += `<line x1="8" y1="50" x2="92" y2="50" stroke="var(--mg)" stroke-width="1" stroke-dasharray="2 1.5"/>`;
    } else if (k === 'clock') {
      const run = st.phase === 'running';
      h = `<circle cx="50" cy="50" r="34" fill="${run ? 'var(--stage2)' : 'none'}" stroke="var(--line)" stroke-width="5"/>`;
      if (rev) {
        const max = Math.max(10, p.secs * 1.5, g);
        h += `<path d="${arc(34, p.secs / max)}" fill="none" stroke="var(--mg)" stroke-width="5"/>
              <path d="${arc(26, g / max)}" fill="none" stroke="var(--cy)" stroke-width="5"/>`;
      }
      h += `<circle cx="50" cy="50" r="${run ? 4 : 2}" fill="var(--ink)"/>`;
    }
    $('stage').innerHTML = h;
  }

  function marks() {
    $('marks').innerHTML = S.ROUNDS.map((k, i) => {
      const r = st.results[i], cur = i === st.idx && st.phase !== 'done';
      const fill = r ? `<circle class="fill" cx="15" cy="15" r="9" opacity="${Math.max(0.12, r.s / 100)}"/>` : '';
      return `<svg class="mk${cur ? ' now' : ''}" viewBox="0 0 30 30" aria-label="${NAMES[k]}${r ? ': ' + r.s : ''}">${fill}
        <circle class="ring" cx="15" cy="15" r="9" fill="none" stroke="currentColor" stroke-width="1.4"/>
        <path d="M15 1v28M1 15h28" stroke="currentColor" stroke-width="1"/></svg>`;
    }).join('');
  }

  function ui() {
    const k = kind(), p = st.puzzle[k], ph = st.phase;
    $('step').textContent = `Round ${st.idx + 1} of 5${st.mode === 'practice' ? ' · practice' : ''}`;
    $('q').textContent = NAMES[k];
    $('how').textContent = HOW[k].replace('{s}', p.secs?.toFixed(1));
    $('dialrow').hidden = k === 'clock' || ph === 'reveal';
    $('how').hidden = ph === 'reveal';
    dial.disabled = ph !== 'play';
    dial.style.setProperty('--trk', k === 'hue'
      ? `linear-gradient(90deg,${[0, 60, 120, 180, 240, 300, 360].map((h) => hsl(h, st.puzzle.hue)).join(',')})` : '');
    const act = $('act');
    act.disabled = ph === 'memo';
    act.textContent = { memo: 'Memorize…', play: 'Lock in', ready: 'Start', running: 'Stop', reveal: st.idx < 4 ? 'Next round' : 'See results' }[ph];
    $('verdict').hidden = $('key').hidden = ph !== 'reveal';
    if (ph === 'reveal') {
      const r = st.results[st.idx];
      $('pts').innerHTML = `${r.s}<small> / 100</small>`;
      $('err').textContent = S.describe(k, st.puzzle, r.g);
    }
    marks();
    draw();
  }

  function startRound() {
    const k = kind(), p = st.puzzle[k], my = ++token;
    st.phase = k === 'hue' ? 'memo' : k === 'clock' ? 'ready' : 'play';
    if (S.DIALS[k]) { valueToDial(k, p.start); st.guess = dialToValue(k); }
    if (k === 'hue') setTimeout(() => { if (my === token && st.phase === 'memo') { st.phase = 'play'; ui(); dial.focus(); } }, 3000);
    ui();
  }

  function lock(g) {
    const k = kind();
    st.results.push({ k, g, s: S.score(k, st.puzzle, g) });
    st.phase = 'reveal';
    if (st.mode === 'daily') { store.progress = { day: st.seed, results: st.results }; save(); }
    ui();
    $('act').focus();
  }

  $('act').addEventListener('click', () => {
    if (st.phase === 'play') lock(st.guess);
    else if (st.phase === 'ready') { st.t0 = performance.now(); st.phase = 'running'; ui(); }
    else if (st.phase === 'running') lock((performance.now() - st.t0) / 1000);
    else if (st.phase === 'reveal') { st.idx += 1; st.idx < 5 ? startRound() : finish(); }
  });
  dial.addEventListener('input', () => { if (st.phase === 'play') { st.guess = dialToValue(kind()); draw(); } });

  function finish() {
    st.phase = 'done';
    const sum = total(st.results);
    if (st.mode === 'daily') { store.stats = S.applyResult(store.stats, st.seed, sum); save(); }
    $('play').hidden = true; $('done').hidden = false;
    $('dlabel').textContent = st.mode === 'daily' ? `Squint #${st.seed} · today's score` : 'Practice score (not counted)';
    $('total').innerHTML = `${sum}<small>/500</small>`;
    $('rank').textContent = S.rank(sum);
    $('rows').innerHTML = st.results.map((r) => `<div class="row"><b>${NAMES[r.k]}</b><div class="bar"><i style="width:${r.s}%"></i></div>
      <span class="n">${r.s}</span><span class="d">${S.describe(r.k, st.puzzle, r.g)}</span></div>`).join('');
    const s = store.stats || {};
    $('stats').innerHTML = [[s.played || 0, 'Played'], [s.streak || 0, 'Streak'], [S.average(s), 'Average'], [s.best || 0, 'Best']]
      .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    $('today').hidden = st.mode === 'daily';
    $('copyout').hidden = true;
    marks();
    clearInterval(tick); countdown(); tick = setInterval(countdown, 30000);
  }

  function countdown() {
    const now = new Date(), mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const m = Math.ceil((mid - now) / 60000);
    $('next').textContent = `Next set in ${Math.floor(m / 60)} h ${m % 60} min.`;
    if (st.mode === 'daily' && S.dayNumber() !== st.seed) boot({});
  }

  $('share').addEventListener('click', async () => {
    const text = S.shareText(st.seed, st.results.map((r) => r.s), st.mode === 'practice');
    try { await navigator.clipboard.writeText(text); $('share').textContent = 'Copied'; setTimeout(() => { $('share').textContent = 'Copy result'; }, 1600); }
    catch { const o = $('copyout'); o.hidden = false; o.value = text; o.select(); }
  });
  $('practice').addEventListener('click', () => begin('practice', 100000 + Math.floor(Math.random() * 1e9), []));
  $('today').addEventListener('click', () => boot({}));

  function begin(mode, seed, results) {
    st = { mode, seed, puzzle: S.makePuzzle(seed), idx: Math.min(results.length, 5), results: [...results], phase: 'play', guess: 0 };
    $('sub').textContent = mode === 'daily'
      ? `Squint #${seed} · ${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`
      : 'Practice set: a random puzzle that does not count toward your stats.';
    if (st.idx >= 5) return finish();
    $('play').hidden = false; $('done').hidden = true; clearInterval(tick);
    startRound();
  }

  function boot(data) {
    if (data && data.mode === 'practice' && Array.isArray(data.results)) return begin('practice', data.seed, data.results);
    const day = S.dayNumber();
    const pr = store.progress && store.progress.day === day ? store.progress.results : [];
    begin('daily', day, pr);
  }

  window.claude?.hot?.snapshot?.(() => (st ? { mode: st.mode, seed: st.seed, results: st.results } : {}));
  if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
}
