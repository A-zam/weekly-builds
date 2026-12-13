// Squint: pure game logic. No DOM here, so it runs in the browser (window.Squint) and in Node tests.
(function (root) {
  const EPOCH = Date.UTC(2026, 11, 7); // Squint #1 = Mon 7 Dec 2026
  const ROUNDS = ['hue', 'ruler', 'area', 'middle', 'lineup'];

  // Value ranges, in each round's own units: degrees of hue, stage units (stage is 100 across),
  // fraction along the line (middle), y of the exit point (lineup).
  const DIALS = { hue: [0, 360], ruler: [10, 62], area: [8, 44], middle: [0, 1], lineup: [8, 92] };

  // Error at which a round scores 0. Linear from 100 (perfect) down to 0.
  const TOL = { hue: 40, ruler: Math.log(1.3), area: Math.log(1.6), middle: 0.06, lineup: 6 };

  // Puzzle number from the viewer's local calendar date (everyone gets the same set on the same date).
  function dayNumber(d = new Date()) {
    return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5) + 1;
  }

  // mulberry32: small, fast, seedable PRNG
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---- Area shapes. Each is a polygon around (0,0) scaled to area 1; R = distance to its farthest point.
  const SHAPE_KINDS = ['circle', 'square', 'triangle', 'hexagon', 'rect', 'ellipse', 'diamond', 'cross'];
  const ngon = (n, sx = 1, sy = 1, rot = 0) => Array.from({ length: n }, (_, i) => {
    const a = rot + (i / n) * 2 * Math.PI;
    return [sx * Math.cos(a), sy * Math.sin(a)];
  });
  const RAW = {
    circle: () => ngon(72),
    square: () => [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    triangle: () => ngon(3, 1, 1, -Math.PI / 2),
    hexagon: () => ngon(6),
    rect: () => [[-2, -1], [2, -1], [2, 1], [-2, 1]],
    ellipse: () => ngon(72, 2.2, 1),
    diamond: () => [[0, -1.8], [1, 0], [0, 1.8], [-1, 0]],
    cross: () => [[-1, -3], [1, -3], [1, -1], [3, -1], [3, 1], [1, 1], [1, 3], [-1, 3], [-1, 1], [-3, 1], [-3, -1], [-1, -1]],
  };
  const polyArea = (pts) => Math.abs(pts.reduce((a, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return a + x * v - u * y; }, 0)) / 2;
  const SHAPES = {};
  for (const k of SHAPE_KINDS) {
    const raw = RAW[k](), f = 1 / Math.sqrt(polyArea(raw));
    const pts = raw.map(([x, y]) => [x * f, y * f]);
    const ds = pts.map(([x, y]) => Math.hypot(x, y));
    SHAPES[k] = { pts, R: Math.max(...ds), far: ds.indexOf(Math.max(...ds)) };
  }
  const shape = (k) => SHAPES[k];
  const AREA_FIT = 30; // a shape may reach this far from its centre on the stage

  // The area dial is the side of a square of the same area, so 10% too big reads the same for every shape.
  function range(kind, p) { return kind === 'area' && p && p.area && p.area.max ? [6, p.area.max] : DIALS[kind]; }

  function makePuzzle(seed) {
    const r = rng(Math.imul(seed, 2654435761));
    const btw = (a, b) => a + r() * (b - a);
    const sign = () => (r() < 0.5 ? -1 : 1);
    // Start each dial well away from the answer, so leaving it alone never scores.
    // If one side would hit the end of the dial, use the other side instead of clamping near the answer.
    const away = (t, [a, b]) => {
      const lo = t * btw(0.55, 0.75), hi = t * btw(1.35, 1.6);
      const pick = r() < 0.5 ? (lo >= a ? lo : hi) : (hi <= b ? hi : lo);
      return clamp(pick, a, b);
    };

    const h = Math.round(btw(0, 360));
    const len = btw(30, 58);
    const radius = btw(10, 17);
    return {
      seed,
      hue: { h, s: Math.round(btw(55, 85)), l: Math.round(btw(45, 58)), start: Math.round(h + btw(90, 270)) % 360 },
      ruler: { len, tilt: sign() * btw(0, 18), start: away(len, DIALS.ruler) },
      // Its own random stream, so Middle and Line-up keep the puzzles they had before Area changed
      // (rooms in progress stay valid). The two draws below are kept only to hold that order.
      area: (away(radius * Math.sqrt(Math.PI), DIALS.area), makeArea(seed)),
      // Müller-Lyer bisection: arrowhead fins at one end, tail fins at the other. Line is off-centre on purpose.
      middle: { len: btw(46, 64), cx: 50 + sign() * btw(3, 7), cy: btw(40, 60), fin: btw(7, 10), headLeft: r() < 0.5, start: 0.5 + sign() * btw(0.15, 0.3) },
      // Poggendorff: a slanted line passes behind a band; find where it comes out.
      lineup: (() => {
        const ang = btw(25, 50), w = btw(12, 20), dir = sign(), c = 50 + btw(-8, 8);
        const d = Math.tan((ang * Math.PI) / 180) * w;
        const y1 = c + (dir * d) / 2;
        return { ang, w, dir, y0: c - (dir * d) / 2, y1, start: clamp(y1 + sign() * btw(10, 18), 8, 92) };
      })(),
    };
  }

  // Area: compare two different shapes, each turned to a random angle.
  function makeArea(seed) {
    const r = rng(Math.imul(seed ^ 0x5a5a5a5a, 2246822519));
    const btw = (a, b) => a + r() * (b - a);
    const a = SHAPE_KINDS[Math.floor(r() * SHAPE_KINDS.length)];
    let b = SHAPE_KINDS[Math.floor(r() * (SHAPE_KINDS.length - 1))];
    if (b === a) b = SHAPE_KINDS[SHAPE_KINDS.length - 1];
    const target = btw(13, 23);
    const max = Math.min(44, AREA_FIT / SHAPES[b].R);
    const lo = target * btw(0.55, 0.75), hi = target * btw(1.35, 1.6);
    const start = r() < 0.5 ? (lo >= 6 ? lo : hi) : (hi <= max ? hi : lo);
    return { a, b, ra: btw(0, 360), rb: btw(0, 360), target, max, start: clamp(start, 6, max) };
  }

  function error(kind, p, g) {
    switch (kind) {
      case 'hue': { const d = Math.abs(g - p.hue.h) % 360; return Math.min(d, 360 - d); }
      case 'ruler': return Math.abs(Math.log(g / p.ruler.len));
      case 'area': return Math.abs(Math.log((g * g) / p.area.target ** 2));
      case 'middle': return Math.abs(g - 0.5);
      case 'lineup': return Math.abs(g - p.lineup.y1);
    }
    throw new Error('unknown round ' + kind);
  }

  function score(kind, p, g) {
    if (!(g > -Infinity && g < Infinity)) return 0;
    if ((kind === 'ruler' || kind === 'area') && g <= 0) return 0;
    return Math.round(100 * Math.max(0, 1 - error(kind, p, g) / TOL[kind]));
  }

  function pctOff(ratio, more, less) {
    const pct = Math.round(Math.abs(ratio - 1) * 100);
    return pct < 1 ? 'spot on' : `${pct}% too ${ratio > 1 ? more : less}`;
  }

  // Plain-words feedback shown after each round
  function describe(kind, p, g) {
    switch (kind) {
      case 'hue': { const e = Math.round(error('hue', p, g)); return e < 1 ? 'spot on' : `${e}° off the colour`; }
      case 'ruler': return pctOff(g / p.ruler.len, 'long', 'short');
      case 'area': return 'area ' + pctOff((g * g) / p.area.target ** 2, 'big', 'small');
      case 'middle': { const e = (g - 0.5) * 100; return Math.abs(e) < 0.1 ? 'dead centre' : `${Math.abs(e).toFixed(1)}% of the line too far ${e < 0 ? 'left' : 'right'}`; }
      case 'lineup': { const e = g - p.lineup.y1; return Math.abs(e) < 0.1 ? 'a perfect line' : `${Math.abs(e).toFixed(1)}% of the stage too ${e < 0 ? 'high' : 'low'}`; }
    }
  }

  const RANKS = [[450, 'Eagle eye'], [390, 'Sharp'], [320, 'Steady'], [240, 'Fuzzy'], [0, 'Squinting']];
  const rank = (total) => RANKS.find(([min]) => total >= min)[1];
  const tile = (s) => (s >= 90 ? '🟩' : s >= 70 ? '🟨' : s >= 40 ? '🟧' : '🟥');

  function shareText(day, scores, practice) {
    const total = scores.reduce((a, b) => a + b, 0);
    const head = practice ? 'Squint practice' : `Squint #${day}`;
    return `${head} · ${total}/500 · ${rank(total)}\n${scores.map(tile).join('')}`;
  }

  // Stats are only ever applied once per day; calling again for the same day is a no-op.
  function applyResult(stats, day, total) {
    const s = { played: 0, streak: 0, best: 0, lastDay: null, history: {}, ...(stats || {}) };
    s.history = { ...s.history };
    if (s.history[day] != null) return s;
    s.history[day] = total;
    s.played += 1;
    s.streak = s.lastDay === day - 1 ? s.streak + 1 : 1;
    s.best = Math.max(s.best, total);
    s.lastDay = day;
    return s;
  }

  function average(stats) {
    const v = Object.values((stats && stats.history) || {});
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0;
  }

  // ---- Rooms: a friend group plays the same chosen games. The whole room lives in its id,
  // e.g. "k7qd2m-hral-2" = code k7qd2m, games Hue/Length/Area/Line-up, 2 rounds of each.
  const LETTER = { hue: 'h', ruler: 'r', area: 'a', middle: 'm', lineup: 'l' };
  const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'; // no 0/o, 1/i/l lookalikes
  const ROOM_RE = /room-([a-z2-9]{6})-([hraml]{1,5})-([1-3])\b/;

  function newCode(rand = Math.random) {
    let c = '';
    for (let i = 0; i < 6; i++) c += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)];
    return c;
  }

  function roomId(code, kinds, reps) {
    const letters = ROUNDS.filter((k) => kinds.includes(k)).map((k) => LETTER[k]).join('');
    return `${code}-${letters}-${reps}`;
  }

  // Accepts a full invite link, "#room-…", "room-…" or a bare id; returns null if it isn't a room.
  function parseRoom(text) {
    const m = String(text || '').toLowerCase().replace(/\s+/g, '').match(ROOM_RE) ||
      ('room-' + String(text || '').toLowerCase().trim()).match(ROOM_RE);
    if (!m) return null;
    const kinds = ROUNDS.filter((k) => m[2].includes(LETTER[k]));
    return { code: m[1], kinds, reps: Number(m[3]), id: roomId(m[1], kinds, Number(m[3])) };
  }

  // FNV-1a: room code → 32-bit seed
  function strSeed(s) {
    let h = 0x811c9dc5;
    for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return h;
  }

  // The rounds to play: each game once per rep, in the usual order. Every rep gets its own puzzle.
  function roomRounds(room) {
    const out = [];
    for (let r = 0; r < room.reps; r++) {
      const p = makePuzzle((strSeed(room.code) + r * 7919) >>> 0);
      for (const k of room.kinds) out.push({ k, p });
    }
    return out;
  }

  function dailyRounds(day) {
    const p = makePuzzle(day);
    return ROUNDS.map((k) => ({ k, p }));
  }

  // Scoreboard rows from every player document: finished players first by total, then by progress.
  function leaderboard(players, id, nRounds) {
    const key = id.replace(/-/g, '_');
    return players
      .map(({ uid, rooms }) => ({ uid, e: rooms && rooms[key] }))
      .filter(({ e }) => e && Array.isArray(e.s))
      .map(({ uid, e }) => {
        const s = e.s.slice(0, nRounds).map((v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0))));
        return { uid, scores: s, total: s.reduce((a, b) => a + b, 0), done: s.length >= nRounds, at: Number(e.at) || 0 };
      })
      .sort((a, b) => (b.done - a.done) || (b.total - a.total) || (b.scores.length - a.scores.length) || (a.at - b.at));
  }

  function shareRoom(room, scores) {
    const total = scores.reduce((a, b) => a + b, 0), max = scores.length * 100;
    return `Squint room ${room.code} · ${total}/${max} · ${rank(Math.round((total * 500) / max))}\n${scores.map(tile).join('')}`;
  }

  const api = { EPOCH, ROUNDS, DIALS, TOL, LETTER, SHAPE_KINDS, shape, range, dayNumber, rng, makePuzzle, error, score, describe, rank, tile, shareText, applyResult, average,
    newCode, roomId, parseRoom, strSeed, roomRounds, dailyRounds, leaderboard, shareRoom };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Squint = api;
})(typeof window !== 'undefined' ? window : globalThis);
