# Session record: T08a4, the checker reads a throw's target base

Session `mxulxd68-bx8lil`, opened on 2026-12-19 from `cc0713f` under tarlatan
v0.3.12 and closed finished under v0.3.13 (the owner's OK to switch; the log
format is unchanged). It landed as `75975a3`, whose tree is the
session's final tree (`7f9376c`, `tl account`).

- Task: `docs/plans/2026-12-19-T08a4-throw-targets-task.md`. The owner ruled
  before it that the checker reads the target and drops it.
- Roles: Codex (`gpt-6.2-sol`) ran the task review and implemented, Claude
  reviewed. The session opened before live draws resumed, so its roles stand
  as recorded.
- Rounds: none used of two.
- Cost: Claude $0.41 for one review. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 0, 0 | none | $0.41 |

The task review, `mxukoxb9-m2rdjv`, had eight findings, all accepted; the
task's "Task review" section gives where each went. It caught a test that asked
`E1/TH1/SH` to keep a flag the batter play cannot hold.

## What the run found

| Checker count | Before | After |
| --- | --- | --- |
| `creditsAgree` | 2,048,148 | 2,054,438 |
| `creditsDiffer` | 0 | 0 |
| `creditsNotRead` | 7,055 | 765 |
| of those, `throwTarget` | 6,294 | none |
| of those, `main:$E$` | 757 | 761 |

The coordinator compared every game with the reports kept before the task, in
`data/cwevent/`: none of the 26,727 games changed its checker result, and none
moved from `agrees` in the export, which rose from 22,664 to 23,146 games.
`encodeRefused:MissingOutFielders` fell from 593 to 3.

`encodeRefused:MissingBatterFielder` rose from 277 to 393: 116 games that were
refused for uncredited outs now reach the writer's batter check. 303 of the 393
are a force out with the batter advancing on an error
(`36(1)/FO/G34S.B-2(E6/TH1)`), which T09e's ruling 1 refuses; that is a defect
in T09e, filed as "Found by T09e", item 3, and fixed by T09f's ruling 5.

The coordinator's first record of the checker comparison (ruling R7) claimed a
per-game result before it was checked, and R8 then wrongly said the report has
no per-game list; R9 replaced both with the comparison made. `bun run verify`
passed (1,863 tests) and `bun run engine` passed (1,540). Raw outputs and both
baselines are in `~/Desktop/fourth-out-checks/runs/T08a4/`.
