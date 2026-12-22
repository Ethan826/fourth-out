# Session record: T06g, a mark for a play the rules let stand

Session `mxxtqsey-s0r5r4`, tarlatan v0.3.15, Bun 1.5.0, opened on 2026-12-21
from `4491a29`, closed finished the same day and landed as `9924d5b`, whose
tree is the session's final tree (`670422a`).

- Task: `docs/plans/2026-12-21-T06g-divergence-mark-task.md`, task ID
  `b66376d7…`. Spec: the owner's design change of 2026-12-18, items 1 to 4.
- Roles by live draw (wave w2), receipts in
  `docs/plans/2026-12-21-T06g-divergence-mark-task.md.live-draw.json`: Claude
  implemented (receipt `878489d1…`); Codex ran every review; the corrector
  draw (receipt `8937cb31…`) gave Claude.
- Rounds: two corrections of two, both by Claude.
- Cost: Claude $12.79 ($8.78 to implement, $2.33 and $1.68 to correct).
  Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Codex | whole | 2, 2, 0 | fixed: the raw line refuses a mark; a marked continuation clears the old third strike's eligibility; the re-entry's list entry; every fixture byte for byte |
| 2 | Codex | whole | 1, 1, 0 | fixed: the export's schemas refuse a mark, with a sweep of every schema built from the event schemas; the umpire's count keeps its bounded type |
| 3 | Codex | whole | 0, 0, 0 | none |

The task review had twelve findings, all answered in the task; none needed
the owner. Three changed the build: a marked re-entry keeps its own slot
without being its batter (Chris Young, `BOS201708250`); the projection leaves
every marked event out until T09h; only a missed fourth ball or third strike
can be continued.

## The draw study

- Implementer outcome: success. Every required check passed on the first
  attempt.
- Corrector outcome: success: both of correction 1's frozen witnesses passed
  (`runs/T06g/witnesses-after.log`), each shown first to fail on the incoming
  tree and to pass on a minimal fix in a scratch copy. Correction 2's witness
  was frozen and proven the same way.

## What the run found

- The checker's per-game index is unchanged after each step, since no
  translation sets a mark yet.
- The same cause came back twice: a schema built from `Pitch` or `BatterPlay`
  accepted the new optional field because each reuse had to block it by hand.
  Correction 2 swept every such schema; "Found by T06g" in the backlog files a
  gate for the next one.
- Three tests timed out in the implementer's first runs while the machine's
  load average was 80 to 100 and about 50 tests were failing with large diffs.
  On a quiet machine every new test takes at most 116 ms.
- The design text went into sections 7, 7.2, 7.8, a new 7.10, 8.3, 8.6, 8.7
  and 9 at landing (ruling 10).
