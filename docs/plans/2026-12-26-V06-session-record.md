# Session record: V06, the replay and the cursor returned from each step

Session `my4k7qnc-v6mnk5`, tarlatan v0.3.16, Bun 1.5.0, opened on 2026-12-26 from
`4aaf1a2`, closed finished the same day and landed as `e620329`, whose tree is the
session's final tree (`35cb80a`). `tl account` passes its self-check and is complete.

- Task: `docs/plans/2026-12-25-V06-chadwick-lint-4-task.md`.
- Roles: the owner's choice of 2026-12-26. Codex (`gpt-6.2-sol`) implemented and
  corrected; Claude reviewed.
- Rounds: one correction of two. The owner approved two back-ups, below.
- Cost: Claude $2.01 for three reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 0, 0 | set aside by the second back-up: the full comparison then showed the code too slow |
| 2 | Claude | whole | 2, 0, 0 | fixed: a game's tally is totaled once at its end, with a test of the new function |
| 3 | Claude | whole | 0, 1, 0 | overruled as minor under the owner's rule of 2026-12-13, and filed in "Left by V06" |

The task review had nine findings, all answered in the task. Two of them corrected
rulings that were wrong about the old code.

## The two back-ups

1. The first attempt finished the code. It then reported "Work incomplete", because it
   could not copy protected lint files for the clean copy that row 11 asked for.
   tarlatan refuses a review after such a report. The session went back to its start,
   the coordinator logged Codex's own change back in, and Codex checked it and handed
   it off. The coordinator made the copy.
2. The first review was clean, and tarlatan takes no correction after a clean review.
   The session went back to the attempt before it so that a new review could raise the
   slowdown.

## What the coordinator checked

- `bun run check`, `bun run test` (2,268 tests) and `bun run engine` (1,822 tests)
  pass.
- The old and the new code ran side by side over the real games. The check reports
  are equal byte for byte. The export reports are equal apart from the elapsed time,
  and the 343 exported files have the same digests.
- With all four runs going at once, the new code took 863 s against 855 s for
  `chadwick:check`, and 1,272 s against 1,247 s for `chadwick:export`. The task allowed
  a tenth more.
- Eight mutants of the final tree each fail an assertion: the replay's state reported
  for a count difference, a preview on the replay from before the row, a walk that goes
  on after a problem, a refused fold that hides the first problem, the first of two
  replays kept, applied events lost on refusal, credit examples cleared with the cursor,
  and only the last record's tally totaled.
- `bun run check` fails on V05's fault and names `tools/chadwick/export-io.ts`. The same
  tree without the fault passes.

## What the run found

- The first version merged the whole game's tally once for each record. The memory kept
  for a finished game rose from 48 KB to 74 KB, and `chadwick:check` took 3,388 s against
  2,618 s on a Mac that was already swapping. The tests and the sample of 648 games
  passed, since the results were equal. After the correction a finished game keeps
  46 KB.
- The coordinator started the full comparison beside the review and not before it, so a
  clean review came first. For a task with a speed limit, measure memory and CPU time
  before the review. `bench.ts` and `heap.ts` in `~/Desktop/fourth-out-checks/tools/` do
  that in about a minute.
