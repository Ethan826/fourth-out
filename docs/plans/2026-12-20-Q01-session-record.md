# Session record: Q01, slow tests keep their margin under load

Session `mxw8bf47-56oni1`, tarlatan v0.3.13, Bun 1.5.0, opened on 2026-12-20
from `08eef70`, closed finished the same day and landed as `eb88f15`, whose
tree is the session's final tree (`bab20ca`).

- Task: `docs/plans/2026-12-20-Q01-test-time-budget-task.md`, task ID
  `31bbb3ec…`.
- Roles by live draw (wave w1, period 2, Codex share 1/2), receipts in
  `docs/plans/2026-12-20-Q01-test-time-budget-task.md.live-draw.json`: Codex
  implemented (receipt `744d4824…`); Claude ran every review; the corrector
  draw (receipt `e10353ab…`) gave Codex.
- Rounds: one correction of two, by Codex.
- Cost: Claude $1.27 for two reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 3, 0 | fixed: a bare `false` accumulator; one failing case per batched comparison, against its reference; the fixed scripts' draws named | $0.77 |
| 2 | Claude | whole | 0, 0, 0 | none | $0.50 |

The task review had seven findings, all answered in the task; none needed the
owner. The owner approved the 1,250 ms budget and the AGENTS.md rule with the
task, and the coordinator added that rule at landing, since the session
protects AGENTS.md (ruling 6).

## The draw study

- Implementer outcome: success (hash `cdc0ac4f…`); evidence in
  `runs/Q01/outcome-implementer.md`.
- Corrector outcome: success (hash `d10dd22e…`): both frozen witnesses passed
  (`runs/Q01/witnesses-after.log`). Each had failed on the incoming tree and
  passed on a minimal fix in a scratch copy before the freeze. The first run of
  that self-test failed on the witness itself, which matched a test's own title
  where the packet names its full name; the witness was fixed before the
  freeze.

## What the run found

- The timeouts come from load. Alone, P16 took up to 2.7 s against the default
  5 s; three concurrent suite runs timed it out every time.
- After the change, on a quiet machine, the slowest of three lone runs of every
  test the task covers is within 1,250 ms (the slowest is 782 ms). Three rounds
  of three concurrent `bun run test` runs passed on both the implementer's and
  the corrected tree, with the load average up to 187.
- Lone timings mean little while other projects run: at a load average of 47,
  three of the task's tests read 1.4 to 1.8 s and untouched tests slowed by a
  third (ruling R9). Measure `test:slow` on a quiet machine.
- In Codex's sandbox, 13 tests outside the task read over 1,250 ms; on the Mac,
  only the deep-ledger test, which sets its own 120 s timeout, is over.
