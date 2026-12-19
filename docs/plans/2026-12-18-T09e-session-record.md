# Session record: T09e, the writer spells outs as the files do

Session `mxtsty7o-vhvdvw`, tarlatan v0.3.12, opened on 2026-12-18 from
`5bf180d`, closed finished on 2026-12-18 and landed as `c399113`, whose tree is
the session's final tree (`e9470b7`, `tl account`).

- Task: `docs/plans/2026-12-18-T09e-writer-outs-task.md`, item 2 of "Found by
  T09d" in `docs/backlog.md`. The owner ruled before the task that an out
  recorded without its fielders is refused by name.
- Roles: the owner's choice of 2026-12-16, with live draws paused. Codex
  (`gpt-6.2-sol`) ran the task review, implemented and corrected. Claude ran the
  five reviews.
- Rounds: four corrections, the two allowed and two granted under the standing
  rule for minor findings.
- Cost: Claude $3.60 for five reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 2, 0 | answered: a chain with no batter fielders and no stated batter outcome is refused (ruling R9); `listed` made private | $0.67 |
| 2 | Claude | whole | 0, 1, 0 | answered: bare empty strings in the four files the task changed | $0.66 |
| 3 | Claude | whole | 0, 1, 0 | answered after a round grant: a T09e line in the TSDoc gate's history | $0.58 |
| 4 | Claude | whole | 0, 1, 0 | answered after the second grant: the minimum set to the counted 603 (ruling R13) | $0.93 |
| 5 | Claude | whole | 0, 1, 0 | overruled as minor test strength (ruling R15) and filed in "Found by T09e" | $0.76 |

The task review, `mxtsie8b-bk4267`, had ten findings, all accepted; the task's
"Task review" section gives where each went. Two of them caught errors in the
coordinator's draft: ordinary outs such as `K.BX1` would have been refused, and
the projection would have checked an order the writer no longer emits.

Why reviews 2 to 4 found what they did: no gate checks bare identity values
yet, and the TSDoc gate's minimum is set by hand. The identity lint the owner
has with Codex in the skills repository covers the first.

## What the run found

The owner's check after each code change (rulings R8, R10 and R11):
`bun run verify` passed (1,827 tests at the end), `bun run engine` passed (1,540),
and `bun run chadwick:export` ran in 1,075 s, 1,538 s and 909 s. Each game's
result was compared with the report kept before the task
(`~/Desktop/fourth-out-checks/runs/T09e/export-report-before-T09e.md`): none
moved from `agrees`, and the two runs after corrections equal the implementer's.

| Real-game result | Before T09e | After |
| --- | --- | --- |
| `agrees` | 4,981 | 22,664 |
| `encodeRefused:MissingBatterFielder` | 18,311 | 277 |
| `encodeRefused:MissingRunnerFielders` | 948 | 19 |
| `encodeRefused:MissingOutFielders` | none | 593 |
| `differsFromReplay:after:outs` | 180 | 675 |
| `differsFromOriginal:RUN1_DEST_ID` | none | 196 |
| `noPlacedRunnerBefore2020` | 2,122 | 2,122 |

The 277 and 19 left are plays the rules do not spell: credits on the batter's
outcome (277), a part whose runner is out (16), and a part with no error group
(3). Correction, 2026-12-19: the 277 are not by design, as this record first
said. Most are a force out with the batter advancing on an error
(`36(1)/FO/G34S.B-2(E6/TH1)`), which ruling 1 refuses because an error group sits
on the batter's outcome ("Found by T09e", item 3). Every one of the 593 `MissingOutFielders` games
has a form the checker does not read, so its outs have no credits ("Found by
T09e", item 2). The new differences come from games the writer could not write
before; their examples are runner moves the file does not state, the next
task's.

The spelling rule was measured against the files before the task: it agrees on
85,903 of 87,373 runner outs on fielded outs (98.3%). The scripts, both check
logs and every report are in `~/Desktop/fourth-out-checks/runs/T09e/`.
