# Session record: T08a2, the checker reads where outs were made

Session `mxscwkpa-yr1kvn`, tarlatan v0.3.12, opened on 2026-12-17 from
`86cdf1f`, closed finished on 2026-12-17 and landed as `f41feeb`, whose tree is
the session's final tree.

- Task kind: a local check against real data, with no change to `src/`.
- Roles: the owner's choice of 2026-12-16, with live draws paused. Codex
  (`gpt-6.2-sol`) implemented and corrected. Claude ran the two reviews.
- Rounds: one correction of the two allowed.
- Cost: Claude $2.01 for two reviews. Codex ran the task review, the
  implementation and the correction, reported in tokens.

| # | Client | Scope | Position | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | first | 0, 3, 0 | answered; no gate stood yet | $0.97 |
| 2 | Claude | whole | last | 0, 3, 0 | all three overruled as minor, kept in `docs/backlog.md` | $1.04 |

The task review, `mxsc2cg7-is90g`, had nine findings, all accepted. Its first
showed that leaving a third-out runner unstated still collides in the step. The
coordinator confirmed it in the data: on third outs written `5(2)`, `65(2)` or
`15(2)` with runners on first and second, Retrosheet writes the forced runner's
`1-2` 724 times and leaves it out 141 times. The task then stated his forced
advance, as most of Retrosheet's lines do.

The coordinator broke the checker six ways in copies, and each failed a test.
One mutant, a partial order of outs, survived at first because the coordinator's
change left the check it meant to remove; done again, it failed.

The rerun read 26,727 games in 262 seconds. 22,973 agree, 1,481 agree with an
inferred order, 2,118 are extra innings before 2020, and 155 end otherwise, down
from 1,623: 9 score differences, 38 combined runner plays, 34 pitch prefixes, 20
dangling markers, 7 `PlayInconsistentWithPitch`, and fewer of the rest. The first
review found that the report listed every routine tally on every play, 325 MB;
the correction cut it to 84 MB. Raw outputs and `report-2.md`, the last full
report, are in `~/Desktop/fourth-out-checks/runs/T08a2/`.

At landing, `bun run verify` passed (1,413 tests) and `bun run engine` passed
(1,224 tests).
