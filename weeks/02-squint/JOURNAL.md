# Journal: Week 02 (Squint)

Keep it to 2–4 lines a day: what moved, what's stuck, what got decided.

## Mon: Pick
- Started late (Thu Dec 10), straight from a search for "sites like perceptle.io".
- Considered: a Perceptle clone (rejected: at least ten copies already exist, and copying a specific game isn't the point), then original tests built on known illusions.
- Picked because: Game category (week 01 was Real-life), demo-able in 30 seconds, no backend, a share grid makes it spread.
- MVP in one line: five 20-second perception rounds, the same for everyone each day, scored out of 500 with a shareable result.

## Tue
-

## Wed
-

## Thu
- Built the whole MVP in one session: logic + 10 tests, UI, screenshots.
- Tests caught a start-position bug (slider could start near the answer). Browser check caught the round score sitting below the fold on phones.
- Open: tolerances are guesses; need a few real players to tune them.
- PO feedback on v1: clunky, lines too bold for a precision game, visuals dull. v2: direct drag on the stage + fine-step nudges, 1.5px non-scaling hairlines, dark lightbox look with per-round colours, animated reveal and score count-up.
- PO: change the last two rounds. Level and Clock → Middle (Müller-Lyer bisection) and Line-up (Poggendorff). Both are precise drag rounds; a scripted run confirmed every input lands exactly.
- PO: rooms to play with friends, choosing the games. Built on the artifact database (one doc per player, each writes only their own). Found: view-only viewers can never write, so friends need Contributor access; off claude.ai rooms fall back to same-puzzles-by-link.
- PO: Area got too easy on repeat (always circle vs square). Now two different shapes from eight, random angles; dragging the far corner resizes. Kept other rounds' puzzles unchanged for rooms in progress.

## Fri
-

## Sat
-

## Sun: Ship
-

---

## Retro
- **Shipped vs. planned:** what made it, what got cut
- **Best decision:**
- **Worst decision:**
- **Where the AI helped most / least:**
- **Something I can now do or explain that I couldn't on Monday:**
- **Score (1–5):** fun ☐ · usefulness ☐ · portfolio value ☐
