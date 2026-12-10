const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../logic.js');

test('day number counts local calendar days from launch', () => {
  assert.equal(S.dayNumber(new Date(2026, 11, 7, 0, 1)), 1);
  assert.equal(S.dayNumber(new Date(2026, 11, 7, 23, 59)), 1);
  assert.equal(S.dayNumber(new Date(2026, 11, 10, 12)), 4);
  assert.equal(S.dayNumber(new Date(2027, 2, 29, 12)), 113); // across a DST change
});

test('same seed gives the same puzzle, different seeds differ', () => {
  assert.deepEqual(S.makePuzzle(42), S.makePuzzle(42));
  assert.notDeepEqual(S.makePuzzle(42), S.makePuzzle(43));
});

test('puzzles stay inside their dial ranges for many seeds', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const p = S.makePuzzle(seed);
    const side = p.area.r * Math.sqrt(Math.PI);
    assert.ok(p.ruler.len >= S.DIALS.ruler[0] && p.ruler.len <= S.DIALS.ruler[1]);
    assert.ok(side >= S.DIALS.area[0] && side <= S.DIALS.area[1]);
    assert.ok(p.clock.secs >= 2.5 && p.clock.secs <= 7);
    assert.ok(Math.abs(p.level.tilt) >= 10 && Math.abs(p.level.tilt) <= 26);
    for (const k of ['ruler', 'area', 'level']) {
      const [a, b] = S.DIALS[k];
      assert.ok(p[k].start >= a && p[k].start <= b, `${k} start in range`);
    }
  }
});

test('leaving the dial where it starts scores low', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const p = S.makePuzzle(seed);
    for (const k of ['hue', 'ruler', 'area', 'level']) {
      assert.ok(S.score(k, p, p[k].start) <= 30, `seed ${seed} ${k} start scored ${S.score(k, p, p[k].start)}`);
    }
  }
});

test('perfect answers score 100 and errors past tolerance score 0', () => {
  const p = S.makePuzzle(7);
  assert.equal(S.score('hue', p, p.hue.h), 100);
  assert.equal(S.score('hue', p, p.hue.h + 360), 100);
  assert.equal(S.score('ruler', p, p.ruler.len), 100);
  assert.equal(S.score('area', p, p.area.r * Math.sqrt(Math.PI)), 100);
  assert.equal(S.score('level', p, 0), 100);
  assert.equal(S.score('clock', p, p.clock.secs), 100);
  assert.equal(S.score('hue', p, p.hue.h + 180), 0);
  assert.equal(S.score('level', p, 12), 0);
  assert.equal(S.score('clock', p, 0), 0);
  assert.equal(S.score('clock', p, NaN), 0);
});

test('hue error wraps around the colour wheel', () => {
  const p = { hue: { h: 355 } };
  assert.equal(S.error('hue', p, 5), 10);
  assert.equal(S.score('hue', p, 5), 75);
});

test('too long and too short by the same factor score the same', () => {
  const p = S.makePuzzle(3);
  assert.equal(S.score('ruler', p, p.ruler.len * 1.1), S.score('ruler', p, p.ruler.len / 1.1));
  assert.equal(S.score('clock', p, p.clock.secs * 1.2), S.score('clock', p, p.clock.secs / 1.2));
});

test('describe gives readable feedback', () => {
  const p = { ruler: { len: 40 }, clock: { secs: 4 }, hue: { h: 100 }, area: { r: 10 } };
  assert.equal(S.describe('ruler', p, 44), '10% too long');
  assert.equal(S.describe('ruler', p, 40), 'spot on');
  assert.equal(S.describe('hue', p, 88), '12° off the colour');
  assert.equal(S.describe('level', p, -2.34), '2.3° off level');
  assert.equal(S.describe('clock', p, 4.256), '4.26 s against 4.0 s');
});

test('share text and ranks', () => {
  assert.equal(S.shareText(4, [95, 80, 50, 10, 100]), 'Squint #4 · 335/500 · Steady\n🟩🟨🟧🟥🟩');
  assert.equal(S.rank(500), 'Eagle eye');
  assert.equal(S.rank(0), 'Squinting');
});

test('stats: streaks, best, and no double counting', () => {
  let s = S.applyResult(undefined, 1, 300);
  s = S.applyResult(s, 2, 350);
  s = S.applyResult(s, 2, 499); // same day again: ignored
  assert.equal(s.played, 2);
  assert.equal(s.streak, 2);
  assert.equal(s.best, 350);
  s = S.applyResult(s, 5, 200); // missed days: streak resets
  assert.equal(s.streak, 1);
  assert.equal(S.average(s), 283);
});
