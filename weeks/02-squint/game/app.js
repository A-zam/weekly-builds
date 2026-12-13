{
  const S = window.Squint;
  const $ = (id) => document.getElementById(id);
  const KEY = 'squint.v1';
  // Invite links: inside claude.ai the page runs in a frame whose own address is not shareable
  const ARTIFACT_URL = 'https://claude.ai/artifact/WfajG5c1tMTNDXGHDpidFg';
  const NAMES = { hue: 'Hue', ruler: 'Length', area: 'Area', middle: 'Middle', lineup: 'Line-up' };
  const ACC = { hue: 'var(--rd)', ruler: 'var(--ye)', area: 'var(--or)', middle: 'var(--cy)', lineup: 'var(--vi)' };
  const HOW = {
    hue: 'Memorize this colour. When it fades, drag around the ring until the circle matches it.',
    ruler: 'Drag the end of the blue line until it is exactly as long as the white one.',
    area: 'Drag the corner until the blue shape covers exactly the same area as the white one. Different shapes every time.',
    middle: 'Drag the blue mark to the exact middle of the white line. The fins at the ends are there to fool you.',
    lineup: 'The white line runs behind the grey band. Drag the blue line up or down so it comes out exactly where the white one would.',
  };
  const STEP = { hue: 1, ruler: 0.2, area: 0.2, middle: 0.002, lineup: 0.1 }; // one fine nudge, in each round's units
  const W = 'vector-effect="non-scaling-stroke"';

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* private mode: play on without saving */ } };
  let store = load();
  store.rooms = store.rooms || {};
  let st = null;
  let token = 0;
  let tick = null;

  const stage = $('stage');
  const cur = () => st.rounds[st.idx];
  const kind = () => cur().k;
  const P = () => cur().p;
  const hsl = (h, p) => `hsl(${h} ${p.s}% ${p.l}%)`;
  const rad = (d) => (d * Math.PI) / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const total = (rs) => rs.reduce((a, r) => a + r.s, 0);
  const slope = (q) => Math.tan(rad(q.ang)) * q.dir; // line-up: dy per dx
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const VIEWS = ['play', 'done', 'create', 'lobby'];
  const show = (v) => { for (const x of VIEWS) $(x).hidden = x !== v; $('prog').hidden = !(v === 'play' || v === 'done'); };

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
  const AX = 26, BX = 72; // centres of the two Area shapes
  const turn = ([x, y], cx, cy, sc, deg) => { const c = Math.cos(rad(deg)), n = Math.sin(rad(deg)); return [cx + sc * (x * c - y * n), cy + sc * (x * n + y * c)]; };
  const poly = (pts, cx, cy, sc, deg) => pts.map((q) => turn(q, cx, cy, sc, deg).map((v) => v.toFixed(2)).join(',')).join(' ');
  const polar = (r, deg) => [50 + r * Math.sin(rad(deg)), 50 - r * Math.cos(rad(deg))];
  function arc(r, frac) {
    const f = clamp(frac, 0.001, 0.999), [x, y] = polar(r, f * 360);
    return `M50 ${50 - r} A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y}`;
  }

  function draw() {
    const k = kind(), p = P()[k], g = st.guess, ph = st.phase, rev = ph === 'reveal', live = ph === 'play';
    let h = '';
    if (k === 'hue') {
      const c = P().hue;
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
      // Two different shapes at random angles: white is the target, blue is yours (its size = side of an equal-area square)
      const A = S.shape(p.a), B = S.shape(p.b);
      h = `<polygon points="${poly(A.pts, AX, 50, p.target, p.ra)}" fill="var(--ink)"/>
           <g class="me"><polygon points="${poly(B.pts, BX, 50, g, p.rb)}" fill="rgb(30 200 255 / .16)" stroke="var(--cy)" stroke-width="1.5" stroke-linejoin="round" ${W}/></g>`;
      if (live) h += knob(...turn(B.pts[B.far], BX, 50, g, p.rb));
      if (rev) h += `<g class="truth"><polygon points="${poly(B.pts, BX, 50, p.target, p.rb)}" fill="none" stroke="var(--mg)" stroke-width="1.5" stroke-linejoin="round" ${W}/></g>`;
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
    const n = st.rounds.length;
    $('prog').style.setProperty('--n', n);
    $('prog').classList.toggle('many', n > 5);
    $('prog').innerHTML = st.rounds.map(({ k }, i) => {
      const r = st.results[i], now = i === st.idx && st.phase !== 'done';
      return `<div class="seg${now ? ' now' : ''}" style="--c:${ACC[k]}" title="${NAMES[k]}"><i style="width:${r ? r.s : 0}%"></i><b>${NAMES[k]}</b><em>${r ? r.s : ''}</em></div>`;
    }).join('');
  }

  function countUp(el, to) {
    if (calm.matches) { el.firstChild.nodeValue = to; return; }
    const t0 = performance.now();
    const step = (t) => { const f = Math.min(1, (t - t0) / 600); el.firstChild.nodeValue = Math.round(to * (1 - (1 - f) ** 3)); if (f < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  function ui() {
    const k = kind(), ph = st.phase, n = st.rounds.length;
    document.documentElement.style.setProperty('--acc', ACC[k]);
    $('step').textContent = `Round ${st.idx + 1} of ${n}` + (st.mode === 'practice' ? ' · practice' : st.mode === 'room' ? ` · room ${st.room.code.toUpperCase()}` : '');
    $('q').textContent = NAMES[k];
    $('q').className = k === 'hue' ? 'rainbow' : '';
    $('how').textContent = HOW[k];
    $('how').hidden = ph === 'reveal';
    $('less').hidden = $('more').hidden = ph === 'reveal';
    $('less').disabled = $('more').disabled = ph !== 'play';
    $('hint').hidden = ph === 'reveal';
    $('less').textContent = k === 'lineup' ? '↑' : '‹';
    $('more').textContent = k === 'lineup' ? '↓' : '›';
    const act = $('act');
    act.disabled = ph === 'memo';
    act.textContent = { memo: 'Memorize…', play: 'Lock in', reveal: st.idx < n - 1 ? 'Next round' : 'See results' }[ph];
    $('verdict').hidden = $('key').hidden = ph !== 'reveal';
    stage.style.cursor = ph === 'play' ? 'crosshair' : 'default';
    progress();
    draw();
  }

  function setGuess(v) {
    const k = kind(), [a, b] = S.range(k, P());
    st.guess = k === 'hue' ? ((v % 360) + 360) % 360 : clamp(v, a, b);
    draw();
  }

  function startRound() {
    const k = kind(), my = ++token;
    st.phase = k === 'hue' ? 'memo' : 'play';
    st.guess = P()[k].start;
    if (k === 'hue') setTimeout(() => { if (my === token && st.phase === 'memo') { st.phase = 'play'; ui(); stage.focus({ preventScroll: true }); } }, 3000);
    ui();
  }

  function lock(g) {
    const k = kind();
    const r = { k, g, s: S.score(k, P(), g) };
    st.results.push(r);
    st.phase = 'reveal';
    if (st.mode === 'daily') store.progress = { day: st.seed, results: st.results };
    if (st.mode === 'room') { store.rooms[st.room.id] = { results: st.results, at: Date.now() }; postRoom(); }
    save();
    $('pts').innerHTML = `0<small> / 100</small>`;
    $('err').textContent = S.describe(k, P(), g);
    ui();
    countUp($('pts'), r.s);
    $('act').focus({ preventScroll: true });
  }

  function act() {
    if (st.phase === 'play') lock(st.guess);
    else if (st.phase === 'reveal') { st.idx += 1; st.idx < st.rounds.length ? startRound() : finish(); }
  }
  $('act').addEventListener('click', act);
  $('less').addEventListener('click', () => setGuess(st.guess - STEP[kind()]));
  $('more').addEventListener('click', () => setGuess(st.guess + STEP[kind()]));

  // Direct manipulation: the pointer position on the stage sets the value
  function fromPointer(e) {
    const m = stage.getScreenCTM();
    if (!m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const x = pt.x - 50, y = pt.y - 50, k = kind(), p = P();
    if (k === 'hue') setGuess((Math.atan2(x, -y) * 180) / Math.PI);
    else if (k === 'ruler') setGuess(pt.x - 34);
    else if (k === 'area') setGuess(Math.hypot(pt.x - BX, y) / S.shape(p.area.b).R); // drag the outermost corner
    else if (k === 'middle') { const q = p.middle; setGuess((pt.x - (q.cx - q.len / 2)) / q.len); }
    else if (k === 'lineup') { const q = p.lineup, xr = 50 + q.w / 2; setGuess(pt.y - slope(q) * (Math.max(pt.x, xr) - xr)); } // the line passes through your finger
  }
  stage.addEventListener('pointerdown', (e) => {
    if (!st || st.phase !== 'play') return;
    stage.setPointerCapture(e.pointerId);
    fromPointer(e);
  });
  stage.addEventListener('pointermove', (e) => { if (st && st.phase === 'play' && stage.hasPointerCapture(e.pointerId)) fromPointer(e); });

  document.addEventListener('keydown', (e) => {
    if (!st || $('play').hidden) return;
    // Enter always means "lock in / next", even right after pressing a nudge button
    const k = kind(), onBtn = e.target === $('act');
    if (st.phase === 'play' && /^Arrow/.test(e.key)) {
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
    const sum = total(st.results), max = st.rounds.length * 100, room = st.mode === 'room';
    if (st.mode === 'daily') { store.stats = S.applyResult(store.stats, st.seed, sum); save(); }
    show('done');
    $('dlabel').textContent = st.mode === 'daily' ? `Squint #${st.seed} · today's score`
      : room ? `Room ${st.room.code.toUpperCase()} · your score` : 'Practice score (not counted)';
    $('total').innerHTML = `${sum}<small>/${max}</small>`;
    $('rank').textContent = S.rank(Math.round((sum * 500) / max));
    $('rows').innerHTML = st.results.map((r, i) => `<div class="row" style="--c:${ACC[r.k]}"><b>${NAMES[r.k]}</b><div class="bar"><i style="width:${r.s}%"></i></div>
      <span class="n">${r.s}</span><span class="d">${S.describe(r.k, st.rounds[i].p, r.g)}</span></div>`).join('');
    const s = store.stats || {};
    $('stats').hidden = room;
    $('stats').innerHTML = [[s.played || 0, 'Played'], [s.streak || 0, 'Streak'], [S.average(s), 'Average'], [s.best || 0, 'Best']]
      .map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
    $('today').hidden = st.mode === 'daily';
    $('toroom').hidden = !room;
    $('practice').hidden = room;
    $('copyout').hidden = true;
    document.documentElement.style.setProperty('--acc', 'var(--cy)');
    progress();
    clearInterval(tick);
    if (room) { $('next').textContent = ''; return; }
    countdown(); tick = setInterval(countdown, 30000);
  }

  function countdown() {
    const now = new Date(), mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const m = Math.ceil((mid - now) / 60000);
    $('next').textContent = `Next daily set in ${Math.floor(m / 60)} h ${m % 60} min.`;
    if (st.mode === 'daily' && S.dayNumber() !== st.seed) route();
  }

  async function copy(btn, text, label) {
    try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = label; }, 1600); }
    catch { const o = $($('lobby').hidden ? 'copyout' : 'copyout2'); o.hidden = false; o.value = text; o.select(); }
  }
  $('share').addEventListener('click', () => copy($('share'), st.mode === 'room'
    ? S.shareRoom(st.room, st.results.map((r) => r.s)) + '\n' + inviteLink(st.room)
    : S.shareText(st.seed, st.results.map((r) => r.s), st.mode === 'practice'), 'Copy result'));
  $('practice').addEventListener('click', () => begin('practice', 100000 + Math.floor(Math.random() * 1e9), []));
  $('today').addEventListener('click', () => go(''));
  $('toroom').addEventListener('click', () => openRoom(st.room));

  function begin(mode, seed, results, room) {
    const rounds = mode === 'room' ? S.roomRounds(room) : S.dailyRounds(seed);
    st = { mode, seed, room, rounds, idx: Math.min(results.length, rounds.length), results: [...results], phase: 'play', guess: 0 };
    $('sub').textContent = mode === 'daily'
      ? `#${seed} · ${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}`
      : mode === 'room' ? `Room ${room.code.toUpperCase()} · ${rounds.length} round${rounds.length > 1 ? 's' : ''} with friends`
      : 'Practice set: a random puzzle that does not count toward your stats.';
    if (st.idx >= rounds.length) return finish();
    show('play'); clearInterval(tick);
    startRound();
  }

  // ---------- Rooms ----------
  let DB = null, USER = null, ME = null, shared = 'connecting'; // connecting | on | off
  let players = [], unsub = null, subFor = null, boardState = 'idle', boardTimer = null, writeState = '', meExists = null, writing = Promise.resolve();
  const names = {};
  let pick = { kinds: [...S.ROUNDS], reps: 1 };

  function inviteLink(room) {
    const framed = window.top !== window;
    const base = framed || !/^https?:/.test(location.protocol) ? ARTIFACT_URL : location.origin + location.pathname;
    return `${base}#room-${room.id}`;
  }

  function renderCreate() {
    $('gpick').innerHTML = S.ROUNDS.map((k) => `<button type="button" class="gchip" data-k="${k}" aria-pressed="${pick.kinds.includes(k)}" style="--c:${ACC[k]}"><i></i>${NAMES[k]}</button>`).join('');
    for (const b of document.querySelectorAll('#reps button')) b.setAttribute('aria-pressed', String(Number(b.dataset.n) === pick.reps));
    const n = pick.kinds.length * pick.reps;
    $('csum').textContent = n ? `${n} round${n > 1 ? 's' : ''} · about ${Math.max(1, Math.round((n * 25) / 60))} min` : 'Pick at least one game.';
    $('create-go').disabled = !n;
    const recent = Object.entries(store.rooms).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 4);
    $('recent').hidden = !recent.length;
    $('recentlist').innerHTML = recent.map(([id, v]) => {
      const r = S.parseRoom(id);
      return r ? `<button type="button" class="btn ghost small" data-room="${esc(id)}">${esc(r.code.toUpperCase())} · ${v.results.length}/${r.kinds.length * r.reps}</button>` : '';
    }).join('');
  }
  $('gpick').addEventListener('click', (e) => {
    const b = e.target.closest('.gchip'); if (!b) return;
    const k = b.dataset.k;
    pick.kinds = pick.kinds.includes(k) ? pick.kinds.filter((x) => x !== k) : S.ROUNDS.filter((x) => x === k || pick.kinds.includes(x));
    renderCreate();
  });
  $('reps').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { pick.reps = Number(b.dataset.n); renderCreate(); } });
  $('create-go').addEventListener('click', () => go('room-' + S.roomId(S.newCode(), pick.kinds, pick.reps)));
  $('join').addEventListener('submit', (e) => {
    e.preventDefault();
    const r = S.parseRoom($('joincode').value);
    $('joinerr').hidden = !!r;
    if (r) go('room-' + r.id);
  });
  $('recentlist').addEventListener('click', (e) => { const b = e.target.closest('[data-room]'); if (b) go('room-' + b.dataset.room); });

  function openCreate() { st = null; clearInterval(tick); show('create'); $('sub').textContent = 'Pick the games, send the room, compare scores.'; renderCreate(); }

  function myResults(room) { return (store.rooms[room.id] && store.rooms[room.id].results) || []; }

  function openRoom(room) {
    st = null; clearInterval(tick);
    show('lobby');
    lobbyRoom = room;
    $('sub').textContent = 'Everyone plays the same puzzles, once. Scores appear as they land.';
    $('rcode').textContent = room.code.toUpperCase();
    $('rgames').innerHTML = room.kinds.map((k) => `<span class="gchip on" style="--c:${ACC[k]}"><i></i>${NAMES[k]}${room.reps > 1 ? ` ×${room.reps}` : ''}</span>`).join('');
    subscribe(room);
    renderLobby();
  }
  let lobbyRoom = null;

  function renderLobby() {
    const room = lobbyRoom; if (!room || $('lobby').hidden) return;
    const n = room.kinds.length * room.reps, mine = myResults(room);
    $('rmeta').textContent = `${n} round${n > 1 ? 's' : ''} · one attempt each`;
    $('rplay').textContent = mine.length >= n ? 'See my result' : mine.length ? `Continue · round ${mine.length + 1} of ${n}` : 'Start playing';
    renderBoard();
  }
  $('rplay').addEventListener('click', () => begin('room', 0, myResults(lobbyRoom), lobbyRoom));
  $('rinvite').addEventListener('click', () => copy($('rinvite'), `Play my Squint room: ${inviteLink(lobbyRoom)}\n(or open Squint → Play with friends → code ${lobbyRoom.id})`, 'Copy invite'));

  function subscribe(room) {
    if (!DB || subFor === room.id) return;
    if (unsub) unsub();
    subFor = room.id; boardState = 'loading'; players = [];
    clearTimeout(boardTimer);
    boardTimer = setTimeout(() => { if (boardState === 'loading') { boardState = 'slow'; renderBoard(); } }, 10000);
    unsub = DB.collection('players').onSnapshot((snap) => {
      players = snap.docs.filter((d) => d.exists).map((d) => ({ uid: d.id, rooms: (d.data() || {}).rooms }));
      if (!snap.metadata.fromCache) { clearTimeout(boardTimer); boardState = 'live'; adoptRemote(room); }
      renderLobby();
    }, () => { clearTimeout(boardTimer); boardState = 'error'; unsub = null; subFor = null; renderBoard(); });
  }

  // Played this room on another device? Take the saved scores so it stays one attempt per person.
  function adoptRemote(room) {
    if (!ME) return;
    const me = players.find((p) => p.uid === ME), e = me && me.rooms && me.rooms[room.id.replace(/-/g, '_')];
    const rounds = S.roomRounds(room), local = myResults(room);
    if (!e || !Array.isArray(e.s) || e.s.length <= local.length) return;
    store.rooms[room.id] = { at: Date.now(), results: e.s.slice(0, rounds.length).map((s, i) => ({ k: rounds[i].k, s: clamp(Number(s) || 0, 0, 100), g: Number(e.g && e.g[i]) || 0 })) };
    save();
  }

  async function renderBoard() {
    const room = lobbyRoom, el = $('board'), note = $('bnote');
    if (!room) return;
    const n = room.kinds.length * room.reps;
    const rows = S.leaderboard(players, room.id, n);
    const ks = S.roomRounds(room).map((r) => r.k);
    const msg = shared === 'off'
      ? 'The live scoreboard needs Squint opened on claude.ai while signed in. Here, everyone with the link still gets the same puzzles: compare copied results.'
      : shared === 'connecting' ? 'Connecting to the scoreboard…'
      : boardState === 'loading' ? 'Loading scores…'
      : boardState === 'slow' ? 'The scoreboard can’t be reached yet. Scores will appear when it connects.'
      : boardState === 'error' ? 'The scoreboard stopped updating. Reopen the room to try again.'
      : !rows.length ? 'No scores yet. Be the first, then send the invite.' : '';
    note.textContent = [msg, writeState].filter(Boolean).join(' ');
    note.hidden = !note.textContent;
    el.innerHTML = rows.map((r, i) => `<li class="brow${r.uid === ME ? ' me' : ''}">
        <span class="bn">${r.done ? i + 1 : '·'}</span>
        <span class="bname" data-uid="${esc(r.uid)}">${r.uid === ME ? 'You' : names[r.uid] ? esc(names[r.uid]) : 'Player'}</span>
        <span class="bsegs">${Array.from({ length: n }, (_, j) => `<i style="--c:${ACC[ks[j]]};--s:${(r.scores[j] ?? 0) / 100}"${j < r.scores.length ? '' : ' class="todo"'}></i>`).join('')}</span>
        <span class="bt">${r.done ? r.total : `${r.scores.length}/${n}`}</span></li>`).join('');
    const ids = rows.map((r) => r.uid).filter((id) => id !== ME && !names[id]);
    if (USER && ids.length) {
      try {
        const ps = await USER.profiles(ids);
        for (const id of ids) names[id] = (ps && ps[id] && ps[id].name) || '';
        for (const s of el.querySelectorAll('.bname')) if (s.dataset.uid !== ME && names[s.dataset.uid]) s.textContent = names[s.dataset.uid];
      } catch { /* names are a nicety */ }
    }
  }

  // Save my scores for this room: one write at a time, merged into my own player document.
  function postRoom() {
    if (!DB || !ME || st.mode !== 'room') return;
    const key = st.room.id.replace(/-/g, '_');
    const entry = { s: st.results.map((r) => r.s), g: st.results.map((r) => Math.round(r.g * 1e4) / 1e4), at: Date.now() };
    writing = writing.then(async () => {
      const ref = DB.doc('players/' + ME);
      try {
        if (meExists === null) meExists = (await ref.get()).exists;
        if (meExists) await ref.update({ rooms: { [key]: entry } });
        else { await ref.set({ rooms: { [key]: entry } }); meExists = true; }
        writeState = '';
      } catch (e) {
        writeState = e && e.code === 'invalid_argument'
          ? 'Your scores can’t be posted: ask whoever shared Squint to give you Contributor access.'
          : 'Your latest score didn’t post yet; it will on your next round.';
        if (e && e.code !== 'invalid_argument') meExists = null;
      }
    });
  }

  async function connect() {
    if (!window.claude || typeof window.claude.use !== 'function') { shared = 'off'; renderBoard(); return; }
    try {
      [DB, USER] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      ME = USER ? await USER.id() : null;
    } catch { DB = null; }
    shared = DB && ME ? 'on' : 'off';
    if (shared === 'on' && lobbyRoom) subscribe(lobbyRoom);
    renderBoard();
  }

  // ---------- Routing: #room-<id> opens a room, #friends the room maker, anything else today's set ----------
  function go(h) { if (location.hash.replace(/^#/, '') === h) route(); else location.hash = h; }
  function route(data) {
    const h = location.hash.replace(/^#/, '');
    const room = S.parseRoom(h);
    if (room) return openRoom(room);
    if (h === 'friends') return openCreate();
    lobbyRoom = null;
    if (data && data.mode === 'practice' && Array.isArray(data.results)) return begin('practice', data.seed, data.results);
    const day = S.dayNumber();
    let pr = store.progress && store.progress.day === day ? store.progress.results : [];
    if (!pr.every((r, i) => r.k === S.ROUNDS[i])) pr = []; // saved under an older set of rounds
    begin('daily', day, pr);
  }
  window.addEventListener('hashchange', () => route());
  $('nav-today').addEventListener('click', () => go(''));
  $('nav-friends').addEventListener('click', () => go('friends'));

  window.claude?.hot?.snapshot?.(() => (st && st.mode === 'practice' ? { mode: st.mode, seed: st.seed, results: st.results } : {}));
  if (window.claude?.hot?.ready) window.claude.hot.ready((d) => route(d)); else route(window.claude?.hot?.data ?? {});
  connect();
}
