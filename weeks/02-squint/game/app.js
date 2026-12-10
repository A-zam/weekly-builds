{
  const S = window.Squint;
  const $ = (id) => document.getElementById(id);
  const KEY = 'squint.v1';
  const NAMES = { hue: 'Hue', ruler: 'Length', area: 'Area', middle: 'Middle', lineup: 'Line-up' };
  const ACC = { hue: 'var(--rd)', ruler: 'var(--ye)', area: 'var(--or)', middle: 'var(--cy)', lineup: 'var(--vi)' };
  const HOW = {
    hue: 'Memorize this colour. When it fades, drag around the ring until the circle matches it.',
    ruler: 'Drag the end of the blue line until it is exactly as long as the white one.',
    area: 'Drag the corner until the square covers the same area as the circle.',
    middle: 'Drag the blue mark to the exact middle of the white line. The fins at the ends are there to fool you.',
    lineup: 'The white line runs behind the grey band. Drag the blue line up or down so it comes out exactly where the white one would.',
  };
  const STEP = { hue: 1, ruler: 0.2, area: 0.2, middle: 0.002, lineup: 0.1 }; // one fine nudge, in each round's units
  const W = 'vector-effect="non-scaling-stroke"';

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode: play on without saving */ } };
  let store = load();
  let st = null;
  let token = 0;
  let tick = null;

  const stage = $('stage');
  const kind = () => S.ROUNDS[st.idx];
  const hsl = (h, p) => `hsl(${h} ${p.s}% ${p.l}%)`;
  const rad = (d) => (d * Math.PI) / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const total = (rs) => rs.reduce((a, r) => a + r.s, 0);
  const slope = (q) => Math.tan(rad(q.ang)) * q.dir; // line-up: dy per dx
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // A straight hairline with optional end ticks, constant pixel width at any stage size
  function line(x1, y1, x2, y2, col, px, ticks) {
    let s = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${px}" stroke-linecap="round" ${W}/>`;
    if (ticks) {
      const dx = x2 - x1, dy = y2 - y1, n = Math.hypot(dx, dy) || 1, ox = (-dy / n) * ticks, oy = (dx / n) * ticks;
      for (const [x, y] of [[x1, y1], [x2, y2]]) s += `<line x1="${x - ox}" y1="${y - oy}" x2="${x + ox}" y2="${y + oy}" stroke="${col}" stroke-width="${px}" ${W}/>`;
    }
    return s;
  }
  const knob = (x, y, col = 'var(--cy)') =>
    `<circle cx="${x}" cy="${y}" r="2.6" fill="var(--stage)" stroke="${col}" stroke-width="1.5" ${W}/><circle cx="${x}" cy="${y}" r=".7" fill="${col}"/>`;
  const polar = (r, deg) => [50 + r * Math.sin(rad(deg)), 50 - r * Math.cos(rad(deg))];
  function arc(r, frac) {
    const f = clamp(frac, 0.001, 0.999), [x, y] = polar(r, f * 360);
    return `M50 ${50 - r} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y}`;
  }

  function draw() {
    const k = kind(), p = st.puzzle[k], g = st.guess, ph = st.phase, rev = ph === 'reveal', live = ph === 'play';
    let h = '';
    if (k === 'hue') {
      const c = st.puzzle.hue;
      if (ph === 'memo') {
        h = `<circle cx="50" cy="50" r="30" fill="${hsl(c.h, c)}"/>
             <path class="timer" d="${arc(40, 0.9999)}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="0" fill="none" stroke="var(--ink)" stroke-width=".5"/>`;
      } else {
        for (let a = 0; a < 360; a += 4) h += `<path d="M${polar(40, a).join(' ')} A40 40 0 0 1 ${polar(40, a + 4.6).join(' ')}" fill="none" stroke="${hsl(a, c)}" stroke-width="4"/>`;
        h += rev
          ? `<path d="M50 20 A30 30 0 0 0 50 80 Z" fill="${hsl(c.h, c)}"/><path d="M50 20 A30 30 0 0 1 50 80 Z" fill="${hsl(g, c)}"/>
             <g class="me">${line(...polar(34, g), ...polar(46, g), 'var(--cy)', 2)}</g>
             <g class="truth">${line(...polar(34, c.h), ...polar(46, c.h), 'var(--mg)', 2)}</g>`
          : `<circle cx="50" cy="50" r="30" fill="${hsl(g, c)}"/>${knob(...polar(40, g), 'var(--ink)')}`;
      }
    } else if (k === 'ruler') {
      const t = rad(p.tilt), dx = (Math.sin(t) * p.len) / 2, dy = (Math.cos(t) * p.len) / 2;
      h = line(20 - dx, 50 + dy, 20 + dx, 50 - dy, 'var(--ink)', 1.5, 1.4);
      h += `<g class="me">${line(34, 50, 34 + g, 50, 'var(--cy)', 1.5, 1.4)}</g>`;
      if (live) h += knob(34 + g, 50);
      if (rev) h += `<g class="truth">${line(34, 57, 34 + p.len, 57, 'var(--mg)', 1.5, 1.4)}</g>`;
    } else if (k === 'area') {
      const x = 70 - g / 2, y = 50 - g / 2;
      h = `<circle cx="27" cy="50" r="${p.r}" fill="var(--ink)"/>
           <g class="me"><rect x="${x}" y="${y}" width="${g}" height="${g}" fill="rgb(30 200 255 / .16)" stroke="var(--cy)" stroke-width="1.5" ${W}/></g>`;
      if (live) h += knob(x + g, y + g);
      if (rev) { const s = p.r * Math.sqrt(Math.PI); h += `<g class="truth"><rect x="${70 - s / 2}" y="${50 - s / 2}" width="${s}" height="${s}" fill="none" stroke="var(--mg)" stroke-width="1.5" ${W}/></g>`; }
    } else if (k === 'middle') {
      // Müller-Lyer figure: the fins at both ends point the same way, so one end is an arrowhead and the other a tail
      const x1 = p.cx - p.len / 2, x2 = p.cx + p.len / 2, y = p.cy, fx = p.fin * Math.cos(rad(35)), fy = p.fin * Math.sin(rad(35));
      const L = p.headLeft ? 1 : -1, gx = x1 + g * p.len;
      h = line(x1, y, x2, y, 'var(--ink)', 1.5);
      for (const x of [x1, x2]) h += line(x, y, x + L * fx, y - fy, 'var(--ink)', 1.5) + line(x, y, x + L * fx, y + fy, 'var(--ink)', 1.5);
      h += `<g class="me">${line(gx, y - 6, gx, y + 6, 'var(--cy)', 2)}</g>`;
      if (live) h += line(gx, y + 6, gx, y + 9, 'var(--cy)', 1) + knob(gx, y + 11.6);
      if (rev) h += `<g class="truth">${line(p.cx, y - 9, p.cx, y + 9, 'var(--mg)', 1.5)}</g>`;
    } else if (k === 'lineup') {
      // Poggendorff figure: a slanted line disappears behind a band; you place where it comes out
      const xl = 50 - p.w / 2, xr = 50 + p.w / 2, sl = slope(p);
      h = line(6, p.y0 - sl * (xl - 6), xl, p.y0, 'var(--ink)', 1.5);
      if (rev) h += `<g class="truth">${line(xl, p.y0, 94, p.y1 + sl * (94 - xr), 'var(--mg)', 1.5)}</g>`;
      h += `<rect x="${xl}" y="-1" width="${p.w}" height="102" fill="#2a2f39" fill-opacity="${rev ? 0.72 : 1}"/>`;
      h += `<g class="me">${line(xr, g, 94, g + sl * (94 - xr), 'var(--cy)', 1.5)}</g>`;
      if (live) h += knob(xr + 10, g + sl * 10);
    }
    stage.innerHTML = h;
  }

  function progress() {
    $('prog').innerHTML = S.ROUNDS.map((k, i) => {
      const r = st.results[i], cur = i === st.idx && st.phase !== 'done';
      const w = r ? r.s : cur ? 0 : 0;
      return `<div class="seg${cur ? ' now' : ''}" style="--c:${ACC[k]}"><i style="width:${w}%"></i><b>${NAMES[k]}</b><em>${r ? r.s : ''}</em></div>`;
    }).join('');
  }

  function countUp(el, to) {
    if (calm.matches) { el.firstChild.nodeValue = to; return; }
    const t0 = performance.now();
    const step = (t) => { const f = Math.min(1, (t - t0) / 600); el.firstChild.nodeValue = Math.round(to * (1 - (1 - f) ** 3)); if (f < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  function ui() {
    const k = kind(), p = st.puzzle[k], ph = st.phase;
    document.documentElement.style.setProperty('--acc', ACC[k]);
    $('step').textContent = `Round ${st.idx + 1} of 5${st.mode === 'practice' ? ' · practice' : ''}`;
    $('q').textContent = NAMES[k];
    $('q').className = k === 'hue' ? 'rainbow' : '';
    $('how').textContent = HOW[k];
    $('how').hidden = ph === 'reveal';
    const tunable = !!STEP[k] && ph !== 'reveal';
    $('less').hidden = $('more').hidden = !tunable;
    $('less').disabled = $('more').disabled = ph !== 'play';
    $('hint').hidden = ph === 'reveal';
    $('less').textContent = k === 'lineup' ? '↑' : '‹';
    $('more').textContent = k === 'lineup' ? '↓' : '›';
    const act = $('act');
    act.disabled = ph === 'memo';
    act.textContent = { memo: 'Memorize…', play: 'Lock in', reveal: st.idx < 4 ? 'Next round' : 'See results' }[ph];
    $('verdict').hidden = $('key').hidden = ph !== 'reveal';
    stage.style.cursor = ph === 'play' ? 'crosshair' : 'default';
    progress();
    draw();
  }

  function setGuess(v) {
    const k = kind(), [a, b] = S.DIALS[k];
    st.guess = k === 'hue' ? ((v % 360) + 360) % 360 : clamp(v, a, b);
    draw();
  }

  function startRound() {
    const k = kind(), p = st.puzzle[k], my = ++token;
    st.phase = k === 'hue' ? 'memo' : 'play';
    if (S.DIALS[k]) st.guess = p.start;
    if (k === 'hue') setTimeout(() => { if (my === token && st.phase === 'memo') { st.phase = 'play'; ui(); stage.focus({ preventScroll: true }); } }, 3000);
    ui();
  }

  function lock(g) {
    const k = kind();
    const r = { k, g, s: S.score(k, st.puzzle, g) };
    st.results.push(r);
    st.phase = 'reveal';
    if (st.mode === 'daily') { store.progress = { day: st.seed, results: st.results }; save(); }
    $('pts').innerHTML = `0<small> / 100</small>`;
    $('err').textContent = S.describe(k, st.puzzle, g);
    ui();
    countUp($('pts'), r.s);
    $('act').focus({ preventScroll: true });
  }

  function act() {
    if (st.phase === 'play') lock(st.guess);
    else if (st.phase === 'reveal') { st.idx += 1; st.idx < 5 ? startRound() : finish(); }
  }
  $('act').addEventListener('click', act);
  $('less').addEventListener('click', () => setGuess(st.guess - STEP[kind()]));
  $('more').addEventListener('click', () => setGuess(st.guess + STEP[kind()]));

  // Direct manipulation: the pointer position on the stage sets the value
  function fromPointer(e) {
    const m = stage.getScreenCTM();
    if (!m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const x = pt.x - 50, y = pt.y - 50, k = kind();
    if (k === 'hue') setGuess((Math.atan2(x, -y) * 180) / Math.PI);
    else if (k === 'ruler') setGuess(pt.x - 34);
    else if (k === 'area') setGuess(2 * Math.max(Math.abs(pt.x - 70), Math.abs(y)));
    else if (k === 'middle') { const q = st.puzzle.middle; setGuess((pt.x - (q.cx - q.len / 2)) / q.len); }
    else if (k === 'lineup') { const q = st.puzzle.lineup, xr = 50 + q.w / 2; setGuess(pt.y - slope(q) * (Math.max(pt.x, xr) - xr)); } // the line passes through your finger
  }
  stage.addEventListener('pointerdown', (e) => {
    if (st.phase !== 'play') return;
    stage.setPointerCapture(e.pointerId);
    fromPointer(e);
  });
  stage.addEventListener('pointermove', (e) => { if (st.phase === 'play' && stage.hasPointerCapture(e.pointerId)) fromPointer(e); });

  document.addEventListener('keydown', (e) => {
    if (!st || st.phase === 'done' || $('play').hidden) return;
    // Enter always means "lock in / next", even right after pressing a nudge button
    const k = kind(), onBtn = e.target === $('act');
    if (st.phase === 'play' && STEP[k] && /^Arrow/.test(e.key)) {
      // Up means up on screen for line-up (smaller y); elsewhere Left/Down mean less
      const dir = k === 'lineup' ? (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1) : (e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1);
      setGuess(st.guess + dir * STEP[k] * (e.shiftKey ? 10 : 1));
      e.preventDefault();
    } else if (e.key === 'Enter' && !onBtn && !e.repeat) {
      act(); e.preventDefault();
    }
  });

  function finish() {
    st.phase = 'done';
    const sum = total(st.results);
    if (st.mode === 'daily') { store.stats = S.applyResult(store.stats, st.seed, sum); save(); }
    $('play').hidden = true; $('done').hidden = false;
    $('dlabel').textContent = st.mode === 'daily' ? `Squint #${st.seed} · today's score` : 'Practice score (not counted)';
    $('total').innerHTML = `${sum}<small>/500</small>`;
    $('rank').textContent = S.rank(sum);
    $('rows').innerHTML = st.results.map((r) => `<div class="row" style="--c:${ACC[r.k]}"><b>${NAMES[r.k]}</b><div class="bar"><i style="width:${r.s}%"></i></div>
      <span class="n">${r.s}</span><span class="d">${S.describe(r.k, st.puzzle, r.g)}</span></div>`).join('');
    const s = store.stats || {};
    $('stats').innerHTML = [[s.played || 0, 'Played'], [s.streak || 0, 'Streak'], [S.average(s), 'Average'], [s.best || 0, 'Best']]
      .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    $('today').hidden = st.mode === 'daily';
    $('copyout').hidden = true;
    document.documentElement.style.setProperty('--acc', 'var(--cy)');
    progress();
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
      ? `#${seed} · ${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`
      : 'Practice set: a random puzzle that does not count toward your stats.';
    if (st.idx >= 5) return finish();
    $('play').hidden = false; $('done').hidden = true; clearInterval(tick);
    startRound();
  }

  function boot(data) {
    if (data && data.mode === 'practice' && Array.isArray(data.results)) return begin('practice', data.seed, data.results);
    const day = S.dayNumber();
    let pr = store.progress && store.progress.day === day ? store.progress.results : [];
    if (!pr.every((r, i) => r.k === S.ROUNDS[i])) pr = []; // saved under an older set of rounds
    begin('daily', day, pr);
  }

  window.claude?.hot?.snapshot?.(() => (st ? { mode: st.mode, seed: st.seed, results: st.results } : {}));
  if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
}
