# Session record: S04a, automatic results and the pitch after a missed count

Session `my82i9pe-d2zhtd`, tarlatan v0.3.18, Bun 1.5.0, opened on 2026-12-28 from
`845ae88`, closed finished the same day and landed as `f7e991e`. The landed files are the same, byte for byte, as the reviewed ones.

- Task: `docs/plans/2026-12-28-S04a-automatic-results-task.md`, from the design
  `docs/plans/2026-12-27-click-entry-design.md`. The owner approved the split of S04 in three and one change to the design.
- Roles: approved by the owner on 2026-12-28. Codex (`gpt-6.2-sol`) implemented and corrected;
  Claude reviewed.
- Rounds: one correction of two.
- Cost: Claude $1.27 for two reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 4, 0 | all fixed: a number with the wrong name, repeated fielders removed twice, a property test that did not compare with the step, and a short comment |
| 2 | Claude | whole | 0, 0, 0 | passed |

The task review had ten findings, three of them major. Nine were accepted, and one needed no change.

## What the coordinator missed

- The list of the design's rules left out the section on the buttons, which the task changes. The draft would have dropped the only legal entry of
  a walk-off ground-rule double. The task review found it.
- The reviewer was told that every function is within the house budgets before anyone had counted them with a tool. A parser then counted 59 functions, and all are.
- One row of the test table was marked as met by a test that was too weak. The first review found it.
- The question to the owner named the ball-in-play buttons. The design and the code also have three buttons of the Other group: Ground-rule double,
  Inside-the-park home run and Catcher's interference. A second reader found it, and the owner approved the three before landing.

The owner approved two additions to AGENTS.md, "Working under tarlatan", for the first and the third.

## Which version each check ran on

| Check | First | Landed |
| --- | --- | --- |
| `bun run check` and `bun run test` | passed, 2,702 tests | passed, 2,702 |
| `bun run engine` | passed, 2,223 tests | passed, 2,223 |
| Core tests on GitHub: run, slowest | 52432293603, 919 ms | 52434477746, 879 ms |
| Planted faults that fail an assertion | 182 of 183 | 183 of 183 |
| Real pitches and the lists | below | same counts |

The fault that was not caught changed nothing, since the code removed repeated fielders twice. The correction took that line out, and
a stronger fault replaced it. Of the 183, 151 are from S03a to S03c, and nine of those were restated for lines that this task reshaped.

## Real pitches

All 2,019,504 pitches of the 6,849 games of 2018, 2019 and 2023 that the checker replays to the end went through `pitchActFor`. The other 441 games
were left out. No pitch was refused, and none has a mark.

| Pitch | Count |
| --- | --- |
| No result, and none given | 1,855,607 |
| A result, no runner play, the real state | 162,339 |
| A result, no runner play, another state | 78 |
| A result with a runner play too, which is S04b's | 1,480 |

The 78 are 59 strikeouts and 19 walks on which someone advanced or an error was made. They are the same figures as the design's.

The event files of 2010 to 2019 and 2023 have 15 at-bats that went on after ball four, and none after strike three. Their pitches were run alone, outside their games, with
the offered count accepted. Each reached the same walk (5), strikeout (6) or ball in play (4) as the real one. One of the four was also clicked with no
`X`, and the app asked for the count and then added the marked pitch.

## The lists

S03c's check ran again over the same games. Only Ground with runners on changed: second or third from 3,758 to 3,761, fourth or fifth from 205 to 204, and later
from 133 to 131. These are the counts of the design's own test script. Nine plays make the change, all double plays by the first baseman alone: six go up and three go
down. The first place has 118,929 as before. The order of 483 lists of 331,031 changed.
