# Session record: T09g, a chained play whose batter is out on an advance

Session `mxxflv3l-u9bvbj`, tarlatan v0.3.15, Bun 1.5.0, opened on 2026-12-21
from `5ad4613`, closed finished the same day and landed as `2157518`, whose
tree is the session's final tree (`a3fcb27`).

- Task: `docs/plans/2026-12-20-T09g-batter-out-advance-task.md`, task ID
  `8e67bdbe…`.
- Roles by live draw (wave w2, its first draws), receipts in
  `docs/plans/2026-12-20-T09g-batter-out-advance-task.md.live-draw.json`: Codex
  implemented (receipt `83b65e1b…`); Claude ran every review; the corrector
  draw (receipt `da30cb38…`) gave Codex.
- Rounds: one correction of two, by Codex. Two back-ups, below.
- Cost: Claude $1.23 for three counted reviews and one set aside. Codex
  reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 0, 0 | set aside by back-up (owner): the coordinator's mutation check found the projection test could not fail (ruling R13) | $0.38 |
| 2 | Claude | whole | 1, 0, 0 | fixed: a projection test that fails on the old order | $0.46 |
| 3 | Claude | whole | 0, 0, 0 | none | $0.39 |

The task review had nine findings, all answered in the task; none needed the
owner. The wave w1 implementer cap had been reached, and the owner approved the
w2 draw once the Tarlatan coordinator reported w2 frozen.

## Back-ups

1. **The first implementation stopped `Work incomplete`.** A row the
   coordinator added while answering task-review F9 asked for
   `5(2)/FO/G56/NDP…`: `PlayMark` has no `NDP`, and the writer puts the batted
   ball before the marks. Codex wrote the field the writer can spell and
   stopped with tarlatan 0.3.14's marker, so the attempt was unusable. Its
   checks and both corpus runs passed. The coordinator backed up to the open
   point, ruled the row's field (R11), and relaunched.
2. **A clean review over a test that could not fail.** After review 1 passed,
   the coordinator restored `src/features/export-play.ts` alone to the base
   and the projection test still passed. `beforeThird`
   (`src/features/line.ts`) moves a crossing listed after the third out to
   just before it, so with one batter out and one crossing the order never
   shows. tl refused another review (`NoReviewOwed`); the owner chose to back
   up to the implementation and review again, and review 2 raised it.

## The draw study

- Implementer outcome: failure (`committed` false, hash `639361c5…`), caused by
  the task's defective row; the note in `runs/T09g/outcome-implementer.md`
  gives the evidence that every other check passed.
- Corrector outcome: success (hash in `runs/T09g/outcome-corrector.json`): the
  frozen witness passed (`runs/T09g/witnesses-after.log`). It had failed on the
  incoming tree and passed on a minimal fix in a scratch copy before the
  freeze.

## What the run found

- All 35 games refused with `MissingBatterFielder` now agree, and no other
  game's export result changed. The checker's per-game index equals the
  baseline's.
- The order of a batter's out written on an advance matters only when another
  runner's out is written between the chain and his. With the true order
  batter, then that runner, the text in its own order makes the batter's force
  out at first the third out and cannot record the run, so the projection now
  leaves the play out (`reimportRefused`) where it used to call the game
  complete.
