const { test } = require('node:test');
const BEFORE = JSON.stringify([279, "51.256421", "61.368604", "51.874299"]);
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
    assert.ok(p.ruler.len >= S.DIALS.ruler[0] && p.ruler.len <= S.DIALS.ruler[1]);
    assert.notEqual(p.area.a, p.area.b, 'area always compares two different shapes');
    assert.ok(p.area.target <= p.area.max, 'the answer is reachable');
    // both shapes fit on their half of the stage at the answer, and the player's at its largest
    assert.ok(S.shape(p.area.a).R * p.area.target <= 26 && S.shape(p.area.b).R * p.area.max <= 30.0001);
    assert.ok(p.lineup.y1 >= 25 && p.lineup.y1 <= 75, 'lineup exit stays mid-stage');
    assert.ok(Math.abs(p.middle.cx - 50) >= 3, 'middle line is never centred on the stage');
    // whole Müller-Lyer figure, fins included, fits on the stage
    assert.ok(p.middle.cx - p.middle.len / 2 - p.middle.fin >= 0 && p.middle.cx + p.middle.len / 2 + p.middle.fin <= 100);
    for (const k of ['ruler', 'area', 'middle', 'lineup']) {
      const [a, b] = S.range(k, p);
      assert.ok(p[k].start >= a && p[k].start <= b, `${k} start in range`);
    }
  }
});

test('leaving the dial where it starts scores low', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const p = S.makePuzzle(seed);
    for (const k of ['hue', 'ruler', 'area', 'middle', 'lineup']) {
      assert.ok(S.score(k, p, p[k].start) <= 30, `seed ${seed} ${k} start scored ${S.score(k, p, p[k].start)}`);
    }
  }
});

test('lineup answer is where the hidden line really comes out', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { lineup: q } = S.makePuzzle(seed);
    const slope = Math.tan((q.ang * Math.PI) / 180) * q.dir;
    assert.ok(Math.abs(q.y0 + slope * q.w - q.y1) < 1e-9);
  }
});

test('perfect answers score 100 and errors past tolerance score 0', () => {
  const p = S.makePuzzle(7);
  assert.equal(S.score('hue', p, p.hue.h), 100);
  assert.equal(S.score('hue', p, p.hue.h + 360), 100);
  assert.equal(S.score('ruler', p, p.ruler.len), 100);
  assert.equal(S.score('area', p, p.area.target), 100);
  assert.equal(S.score('middle', p, 0.5), 100);
  assert.equal(S.score('lineup', p, p.lineup.y1), 100);
  assert.equal(S.score('hue', p, p.hue.h + 180), 0);
  assert.equal(S.score('middle', p, 0.57), 0);
  assert.equal(S.score('lineup', p, p.lineup.y1 + 7), 0);
  assert.equal(S.score('ruler', p, 0), 0);
  assert.equal(S.score('lineup', p, NaN), 0);
});

test('hue error wraps around the colour wheel', () => {
  const p = { hue: { h: 355 } };
  assert.equal(S.error('hue', p, 5), 10);
  assert.equal(S.score('hue', p, 5), 75);
});

test('too long and too short by the same factor score the same', () => {
  const p = S.makePuzzle(3);
  assert.equal(S.score('ruler', p, p.ruler.len * 1.1), S.score('ruler', p, p.ruler.len / 1.1));
  assert.equal(S.score('area', p, p.area.target * 1.1), S.score('area', p, p.area.target / 1.1));
});

test('describe gives readable feedback', () => {
  const p = { ruler: { len: 40 }, hue: { h: 100 }, area: { target: 20 }, lineup: { y1: 50 } };
  assert.equal(S.describe('ruler', p, 44), '10% too long');
  assert.equal(S.describe('ruler', p, 40), 'spot on');
  assert.equal(S.describe('hue', p, 88), '12° off the colour');
  assert.equal(S.describe('middle', p, 0.477), '2.3% of the line too far left');
  assert.equal(S.describe('middle', p, 0.5), 'dead centre');
  assert.equal(S.describe('lineup', p, 47.5), '2.5% of the stage too high');
  assert.equal(S.describe('lineup', p, 51), '1.0% of the stage too low');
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

test('room ids round-trip through links, hashes and bare codes', () => {
  const id = S.roomId('k7qd2m', ['lineup', 'hue', 'area'], 2);
  assert.equal(id, 'k7qd2m-hal-2'); // canonical game order, whatever order they were picked in
  for (const t of [id, '#room-' + id, 'room-' + id, 'https://claude.ai/artifact/x#room-' + id, ' K7QD2M-HAL-2 ']) {
    assert.deepEqual(S.parseRoom(t), { code: 'k7qd2m', kinds: ['hue', 'area', 'lineup'], reps: 2, id });
  }
  assert.equal(S.parseRoom('hello'), null);
  assert.equal(S.parseRoom('room-k7qd2m-hal-4'), null); // 1–3 rounds only
  assert.equal(S.parseRoom('room-k7qd2m--2'), null); // at least one game
});

test('new codes use the unambiguous alphabet', () => {
  for (let i = 0; i < 200; i++) assert.match(S.newCode(), /^[a-hj-km-np-z2-9]{6}$/);
});

test('room rounds: same room, same puzzles; each rep differs', () => {
  const room = S.parseRoom('abcdef-hm-3');
  const a = S.roomRounds(room), b = S.roomRounds(room);
  assert.deepEqual(a, b);
  assert.deepEqual(a.map((r) => r.k), ['hue', 'middle', 'hue', 'middle', 'hue', 'middle']);
  assert.notDeepEqual(a[0].p, a[2].p);
  assert.notDeepEqual(S.roomRounds(S.parseRoom('abcdeg-hm-3'))[0].p, a[0].p);
});

test('leaderboard: finished first, by total; junk data is clamped', () => {
  const id = 'abcdef-hr-1';
  const players = [
    { uid: 'u1', rooms: { abcdef_hr_1: { s: [90, 80], at: 5 } } },
    { uid: 'u2', rooms: { abcdef_hr_1: { s: [100], at: 1 } } },
    { uid: 'u3', rooms: { abcdef_hr_1: { s: [999, -4], at: 2 } } },
    { uid: 'u4', rooms: { other_room_1: { s: [100, 100] } } },
    { uid: 'u5' },
  ];
  const lb = S.leaderboard(players, id, 2);
  assert.deepEqual(lb.map((r) => [r.uid, r.total, r.done]), [['u1', 170, true], ['u3', 100, true], ['u2', 100, false]]);
});

test('room share text scales the rank to the number of rounds', () => {
  assert.equal(S.shareRoom({ code: 'abcdef' }, [90, 90]), 'Squint room abcdef · 180/200 · Eagle eye\n🟩🟩');
});

test('every area shape is normalised to area 1', () => {
  for (const k of S.SHAPE_KINDS) {
    const pts = S.shape(k).pts;
    const a = Math.abs(pts.reduce((acc, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return acc + x * v - u * y; }, 0)) / 2;
    assert.ok(Math.abs(a - 1) < 1e-9, k);
  }
});

test('area pairs vary: all eight shapes show up on both sides over a month of seeds', () => {
  const left = new Set(), right = new Set(), pairs = new Set();
  for (let seed = 1; seed <= 400; seed++) { const { area } = S.makePuzzle(seed); left.add(area.a); right.add(area.b); pairs.add(area.a + area.b); }
  assert.equal(left.size, 8);
  assert.equal(right.size, 8);
  assert.ok(pairs.size >= 50, `only ${pairs.size} pairs`);
});

test('changing Area did not change the other rounds of existing puzzles', () => {
  // values recorded from the version before Area shapes varied
  const p = S.makePuzzle(4);
  assert.equal(JSON.stringify([p.hue.h, p.ruler.len.toFixed(6), p.middle.len.toFixed(6), p.lineup.y1.toFixed(6)]), BEFORE);
});
