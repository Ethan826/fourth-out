# Session record: T08a3, the checker's fielding credits

Session `mxtowz5h-huqi3x`, tarlatan v0.3.12, opened on 2026-12-18 from
`138b184`, closed finished on 2026-12-18 and landed as `b22d429`. That commit
applies the session's final tree (`08bd650`, `tl account`) onto main, which had
gained `da422bb` and `b6de669` since the session opened; every landed file
matched the worktree.

- Task: `docs/plans/2026-12-18-T08a3-checker-credits-task.md`, item 1 of
  "Found by T09d" in `docs/backlog.md`.
- Roles: the owner's choice of 2026-12-16, with live draws paused. Codex
  (`gpt-6.2-sol`) ran the task review, implemented and corrected. Claude ran the
  three reviews.
- Rounds: two corrections of the two allowed.
- Cost: Claude $2.00 for three reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 4, 0 | answered: named identity values for the new counters, existing test expectations gain credits without losing fields, the handoff lists changed assertions, Retrosheet tokens as decoder constants | $0.76 |
| 2 | Claude | whole | 0, 1, 0 | answered: three bare identity values on lines the task touched; the repository-wide sweep stays with the identity lint | $0.68 |
| 3 | Claude | whole | 0, 0, 0 | none | $0.56 |

The task review, `mxtolaeb-tuzdv1`, had ten findings, answered in the task's
"Task review" section before the session opened.

Why review 2's finding got through: no gate checks bare identity values yet. The
lint the owner has with Codex in the skills repository will catch them; when it
is vendored, the sweep lands in the same change.

## What the run found

The owner's check after each correction (rulings R13 and R14): `bun run verify`
passed (1,778 tests), `bun run engine` passed (1,491 tests), and
`bun run chadwick:check` passed in 268 s and 336 s. The game results equal
those of `data/cwevent/report-before-T08a3.md`, and the second run's report is
byte-identical to the first's.

| Fielding credits | Count |
| --- | --- |
| agree with Chadwick's putouts, assists and errors | 2,048,148 |
| differ | 0 |
| not read, counted by name | 7,055 |
| of those, `throwTarget` | 6,294 |
| of those, `main:$E$` | 757 |
| of those, `main:POCSH($E$)(UR)` | 2 |
| of those, `main:CSH($E$)(UR)` | 1 |
| of those, `partOutcome` | 1 |

`bun run chadwick:export`, run on the implementer's tree (the corrections did
not change a credit), now agrees on 4,981 games (18.64%), up from T09d's 331.
The writer's refusals are now mostly outs written without the fielders the
files always give, item 2 of "Found by T09d":

| Result | Games |
| --- | --- |
| `agrees` | 4,981 |
| `encodeRefused:MissingBatterFielder` | 18,311 |
| `encodeRefused:MissingRunnerFielders` | 948 |
| `encodeRefused:OutAdvanceWithMixedCredit` | 2 |
| `noPlacedRunnerBefore2020` | 2,122 |
| `differsFromReplay:after:outs` | 180 |
| every other result | 183 |

Raw outputs, the findings files, both check logs and the export report are in
`~/Desktop/fourth-out-checks/runs/T08a3/`.
