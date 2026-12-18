# Session record: T08a, real games checked against Chadwick

Session `mxs9odnt-rfn73m`, tarlatan v0.3.12, opened on 2026-12-17 from
`3e30d38`, closed finished on 2026-12-17 and landed as `0116475`, whose tree is
the session's final tree.

- Task kind: a local check against real data, with no change to `src/`.
- Roles: the owner's choice of 2026-12-16, with live draws paused. Codex
  (`gpt-6.2-sol`) implemented and corrected. Claude ran the two reviews.
- Rounds: one correction of the two allowed.
- Cost: Claude $2.13 for two reviews. Codex ran the task review, the
  implementation and the correction, reported in tokens.

| # | Client | Scope | Position | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | first | 5, 1, 0 | answered; the coordinator's run had found two | $1.06 |
| 2 | Claude | whole | last | 0, 5, 0 | all five overruled as minor, kept in `docs/backlog.md` | $1.07 |

The task review, `mxs9fn9i-aq9vss`, had thirteen findings, all accepted. The
coordinator settled the three it left to the owner (reading `NP` pitches, the
final-state comparison and the report's claims), since none changes how the app
scores, and checked `cwevent`'s codes by running it: 12 is `OA` and 13 is `FLE`.

The coordinator's first run of the checker found two things the task had wrong.
`cwevent` needs the season's team file in its working directory. And on a runner
play the files write the count both ways: of 6,284 runner-play rows in 2023,
Chadwick's count is the count before the last pitch in 5,464, after it in 401,
both in 404 and neither in 15. Before the correction, 21,073 games differed first
on the count. Rulings R4 and the correction made the count on a runner play a
tally rather than a comparison, and translated steals and caught stealing on a
batter play.

After the correction, the checker read 26,727 games from 2010 to 2019 and 2023 in
249 seconds. 22,332 agree, 760 agree with an inferred order, 2,012 are extra
innings before 2020, and 1,623 end otherwise: 753 score differences, 410
`PlayInconsistentWithPitch`, 198 `RunnersOnOneBase`, 82 combined runner plays,
79 pitch prefixes and fewer of the rest. Only 2 differ first on the count. These
are findings about the rules or the data, sorted after landing. Raw outputs and
`report-2.md`, the last full report, are in
`~/Desktop/fourth-out-checks/runs/T08a/`.

At landing, `bun run verify` passed (1,387 tests) and `bun run engine` passed
(1,224 tests).
