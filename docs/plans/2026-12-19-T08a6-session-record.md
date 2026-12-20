# Session record: T08a6, an advance's wild pitch or passed ball is its cause

Session `mxv20cra-xtsysd`, tarlatan v0.3.13, Bun 1.5.0, opened on 2026-12-19
from `1b2b1fd`, closed finished on 2026-12-20 and landed as `14afca1`, whose tree
is the session's final tree (`e9b6c96`).

- Task: `docs/plans/2026-12-19-T08a6-advance-cause-task.md`, task ID
  `58fe3691…`.
- Roles by live draw (wave w1, period 2, Codex share 1/2), receipts in
  `docs/plans/2026-12-19-T08a6-advance-cause-task.md.live-draw.json`: Codex
  implemented (receipt `fd6078a4…`); Claude ran every review; the corrector
  draw (receipt `e99cb924…`) gave Codex, so no review judged its own
  client's work.
- Rounds: two corrections of two, both by Codex.
- Cost: Claude $1.80 for three reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 3, 0 | F1 and F2 fixed: replay states for the newly translated balk and two-cause plays; F3, the before-and-after list below, written by the coordinator | $0.66 |
| 2 | Claude | whole | 0, 1, 0 | fixed: tests for the fallback's two other branches, each shown to fail without its guard | $0.59 |
| 3 | Claude | whole | 0, 0, 0 | none | $0.55 |

The task review had seven findings, all answered in the task; none needed the
owner.

## The draw study

- Implementer outcome: success (hash `591efce4…`); evidence in
  `runs/T08a6/outcome-implementer.md`. The implementer's export ran before its
  last guards, so the coordinator reran both corpus runs on the final tree.
- Corrector outcome: success (hash `79e069a8…`): both frozen witnesses passed
  (`runs/T08a6/witnesses-after.log`); each had been shown to fail on the
  incoming tree and to pass on a minimal fix before the freeze.

## Changed existing tests (review 1, F3)

From the diff of `test/chadwick/text-outcomes.test.ts`:

- The three cases of the steal-with-cause table (code-4 and code-9 wild-pitch
  steals, and the passed ball with `PB_FL` unset). Before: a separate `WP` or
  `PB` part beside the steal and `read:advance:<token>` 1. After: where the
  flag is set, no separate part, the runner from third's outcome has the cause,
  and `read:advanceCause:<token>` 1; the unset-flag case keeps its part and
  `read:advance:PB`. All three now also assert `expectEquivalent`: the old and
  new events give the same state.
- "refuses a WP advance attributed to an already flagged steal runner" became
  "reads a WP cause on an already flagged steal runner". Before: `translate`
  of `SB3;SB2.1-2(WP)` failed with `combinedRunnerPlay` and counted nothing.
  After: two steal parts, the runner from first at second with cause
  `WildPitch`, `read:advanceCause:WP` 1, and the replayed state with both
  runners moved up.

## What the run found

The coordinator reran `bun run chadwick:check` (323 s) and
`bun run chadwick:export` (850 s) on the final tree and compared every game:
the checker report equals the implementer's byte for byte, and only the 38
`combinedRunnerPlay` games changed: in the checker 35 now agree, 2
`agreesWithInferredOrder` and 1 `noPlacedRunnerBefore2020`; in the export 36
agree, 1 `noPlacedRunnerBefore2020` and 1 `agreesIncomplete:reimportRefused`.
In the export none moved from `agrees`, which rose from 24,371 to 24,453 games. Games differing in the batting
side's score went from 27 to 0 and in the runner on first from 13 to 0. A test
timed out once under concurrent load, filed with the earlier timeouts. At
landing, `bun run verify` passed (1,945 tests) and `bun run engine` passed
(1,574).
