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
      area: { r: radius, start: away(radius * Math.sqrt(Math.PI), DIALS.area) },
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

  function error(kind, p, g) {
    switch (kind) {
      case 'hue': { const d = Math.abs(g - p.hue.h) % 360; return Math.min(d, 360 - d); }
      case 'ruler': return Math.abs(Math.log(g / p.ruler.len));
      case 'area': return Math.abs(Math.log((g * g) / (Math.PI * p.area.r ** 2)));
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
      case 'area': return 'area ' + pctOff((g * g) / (Math.PI * p.area.r ** 2), 'big', 'small');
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

  const api = { EPOCH, ROUNDS, DIALS, TOL, dayNumber, rng, makePuzzle, error, score, describe, rank, tile, shareText, applyResult, average };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Squint = api;
})(typeof window !== 'undefined' ? window : globalThis);
