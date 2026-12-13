# Week 02: Squint (daily perception game)

> Five 20-second tests of your eye, built on well-known perception illusions. Everyone gets the same set each day, then compares scores out of 500.

**Category:** Game · **Mode:** 🤖 Autopilot · **Dates:** Mon Dec 7 – Sun Dec 13, 2026

**▶ Demo:** open `game/index.html` in a browser (no build, no server). Live link: _GitHub Pages on Sunday_.

| Hue: drag around the ring | Length: your line vs the truth | Middle: Müller-Lyer fins |
|---|---|---|
| ![hue](screenshots/1-hue.png) | ![length](screenshots/2-length-reveal.png) | ![middle](screenshots/3-middle.png) |

| Line-up: reveal | Results | Phone |
|---|---|---|
| ![lineup](screenshots/3b-lineup-reveal.png) | ![results](screenshots/4-results.png) | ![phone](screenshots/5-phone-lineup.png) |

| Room: pick the games | Room: live scoreboard |
|---|---|
| ![create a room](screenshots/6-room-create.png) | ![room scoreboard](screenshots/7-room-scoreboard.png) |

## Play with friends (rooms)
- **Create a room:** pick any of the five games and 1–3 rounds of each. You get a 6-character code and an invite link.
- **The room lives in its id.** `k7qd2m-hral-2` means code `k7qd2m`, games **H**ue, **R**uler/Length, **A**rea, **L**ine-up, 2 rounds each. The puzzles are generated from the code, so everyone with the link gets the same ones, on any device, with no server.
- **Live scoreboard** (only on the claude.ai-hosted version): each player has one database document, `players/<their id>`, holding a map of room → scores. Rules let everyone read and each person write only their own. The scoreboard listens to all player documents and ranks finished players by total, then players still going by progress.
- **One attempt per person:** progress saves after every round. A reload resumes, and playing on a second device picks up the scores already posted.
- **Who can post:** friends need a claude.ai account and Contributor access to the artifact. View-only people can play but can't post: the platform refuses view-level writes regardless of rules (confirmed when declaring them). Off claude.ai (GitHub Pages, a local file), rooms still work as "same puzzles for everyone"; the page says the scoreboard isn't available and players compare copied results.

## The problem
Daily puzzle games (Wordle and the many "-dles" after it) work because they are short, the same for everyone, and easy to compare. Almost all of them test **words or trivia**. A few test perception, but the best-known one, Perceptle, has been copied by at least ten lookalike sites running the same five tests, so a clone would add nothing.

Squint picks **different tests, each based on a documented perception effect**, so a score says something specific about how your eye misleads you.

## The five rounds
| Round | You do | What it tests | Scored on |
|---|---|---|---|
| **Hue** | See a colour for 3 s, then dial it back in | Colour memory | Degrees around the colour wheel (0 pts at 40°) |
| **Length** | Stretch a flat line to match an upright one | Vertical–horizontal illusion: upright lines look longer | Ratio of lengths (0 pts at 30% off) |
| **Area** | Resize your shape to cover the same area as a different shape. Eight shapes (circle, square, triangle, hexagon, 2:1 rectangle, 2.2:1 ellipse, diamond, cross), always two different ones, each at a random angle | Area estimation: people judge area poorly and lean on width or length, which long shapes exaggerate | Ratio of areas (0 pts at 60% off) |
| **Middle** | Drag a mark to the exact middle of a line with arrowhead fins on one end and tail fins on the other | Müller-Lyer illusion: the fins stretch one half and shrink the other. The line is never centred on the stage, so the stage can't be used as a ruler | Distance from true middle, as a share of the line (0 pts at 6%) |
| **Line-up** | A slanted line runs behind a grey band; drag the line on the far side so it continues exactly | Poggendorff illusion: people misjudge where an interrupted diagonal comes out | Distance from the true exit point, in % of stage height (0 pts at 6%) |

Each round is 0–100, linear in the error. Ratios use `|ln(guess/target)|`, so 10% too long and 10% too short cost the same. Sliders always start well away from the answer, so doing nothing never scores.

**Ranks:** Eagle eye ≥ 450 · Sharp ≥ 390 · Steady ≥ 320 · Fuzzy ≥ 240 · Squinting below.

## MVP scope (set on Monday)
**In:**
- [x] Five rounds, the same puzzle for everyone on a given date (seeded PRNG from the puzzle number)
- [x] Score per round with plain-words feedback ("7% too short") and the correct answer drawn in magenta
- [x] Results screen, copyable share text with a coloured-square grid
- [x] One official play per day: progress is saved after each round, so reloading can't re-roll a bad round
- [x] Stats in the browser: played, streak, average, best
- [x] Unlimited practice sets that don't count
- [x] Works on a phone (one-thumb slider, everything fits one screen)

**Out (on purpose):**
- A public global leaderboard and anti-cheat (room scoreboards are among friends; anyone with Contributor access could post a fake score)
- Sound or rhythm rounds (autoplay audio is unreliable on mobile)
- Archive of past days

## How it works
- `logic.js` is pure: puzzle generation (mulberry32 PRNG seeded by the puzzle number), scoring, feedback text, stats. It runs unchanged in the browser and in Node tests.
- `app.js` is the UI: one SVG "stage" you drag on directly (pointer position → value, so the shape follows your finger), ‹ › buttons and arrow keys for fine steps (Shift for ×10), Enter to lock in. A small state machine per round (`memo → play → reveal` for Hue, `play → reveal` for the rest).
- Lines are drawn with `vector-effect: non-scaling-stroke`, so they stay 1.5–2 px wide at any screen size instead of thickening on big screens.
- Puzzle #1 is Mon 7 Dec 2026, counted by the **local** calendar date, the way Wordle does it.

## Stack
- Plain HTML, CSS and JS. No build step, no dependencies. Google Font (Archivo, expanded width for headings) with a system fallback.
- Tests: Node's built-in `node:test`.

## Run it locally
```bash
cd weeks/02-squint/game
```
```bash
open index.html            # or just double-click it
```
```bash
node --test test/*.test.js # 19 logic tests
```

## Who did what
| | |
|---|---|
| **Human decisions** | "Let's build one" after a search for games like Perceptle; it goes in as Week 02. |
| **Delegated to AI** | Choosing the five tests (with the rule "no Perceptle clone"), scoring tolerances, the whole implementation, visual design (printer's calibration sheet: registration marks, CMY inks), docs. |
| **Verification** | 10 unit tests over 2,000 seeds (ranges, determinism, scoring symmetry, streaks). A scripted headless-browser run of a full day at 1280px and 390px: no console errors, no sideways scroll, reload shows the finished result instead of a replay. |
| **Where AI was wrong** | Its first "start the slider far from the answer" code clamped to the dial's edge. For long targets the start landed near the answer: a seed scored 53 by not touching the slider. The tests caught it; the start now flips to the other side. On a phone the round score first appeared below the fold; moved above the controls after a screenshot check. **v2 (owner feedback: "clunky, lines too bold, dull")**: the slider was replaced by direct dragging, lines became fixed-width hairlines, and the look moved to a dark lightbox with one colour per round. The scripted run caught two v2 bugs: Enter right after a ‹ › press nudged again instead of locking in, and a CSS selector blew the small corner marks up into a full-stage crosshair (which would also have handed players a level reference). **v3 (owner call: replace the last two rounds)**: Level and Clock became Middle (Müller-Lyer) and Line-up (Poggendorff), both drag-and-precision rounds. Clock was the only non-visual test, and Level's illusion was weakened by the square stage edges. Progress saved under the old rounds is dropped, so that day replays instead of crashing on missing rounds. **v4 (owner: rooms with friends, choose the games)**: room ids carry the whole config, and scores go into one database document per player. Verified: the rules refuse writing another player's document; a scripted run with an in-memory fake database posted one write per round, resolved a friend's name and ranked them; the join box rejects junk; daily mode is unchanged. Not verified: two real accounts on claude.ai at once. **v5 (owner: "same shapes every time makes Area too easy")**: Area now pairs two different shapes from eight, at random angles. It uses its own random stream so existing rooms' other rounds didn't change (a test pins the old values). |

## What's missing / next
- **Rooms haven't been tested with two real people yet.** The database code ran against a fake in the test; the first real two-account game is the real test.
- Room entries are never pruned. One player document holds about 400 rooms before hitting the platform's 256 KiB document limit, which is plenty for friends but not forever.
- **Scoring tolerances are guesses**, not measured. The 6% cut-offs for Middle and Line-up are the least certain: I didn't base them on published bias sizes. They need real players: log a week of scores and tune so the median round lands around 60–70.
- Drag uses absolute position. On a phone, your finger covers the knob; a "drag anywhere, move relative" mode might feel better, so test it with real players.
- Colours are chosen in HSL, which isn't perceptually even: 10° of hue in greens looks smaller than 10° in reds. Switching to OKLCH would make Hue rounds fairer.
- No live link yet (GitHub Pages).
