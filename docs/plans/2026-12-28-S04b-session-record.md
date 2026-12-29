# Session record: S04b, a runner play on the pitch of a strikeout or a walk

Session `my854ko0-eoecbg`, tarlatan v0.3.18, Bun 1.5.0, opened on 2026-12-28 from
`3506851`, closed finished the same day and landed as `95befa1`. The landed files are the same, byte for byte, as the reviewed ones.

- Task: `docs/plans/2026-12-28-S04b-runner-play-on-pitch-task.md`, from the design
  `docs/plans/2026-12-27-click-entry-design.md`. The owner approved two changes to the design with the task, and a third before landing.
- Roles: approved by the owner on 2026-12-28. Codex (`gpt-6.2-sol`) implemented and corrected;
  Claude reviewed.
- Rounds: one correction of two.
- Cost: Claude $0.92 for two reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 2, 4, 0 | five fixed: a test over the time limit, a missing test for a stated out that needs an order, a guard that changed nothing, a comment, and an order written in two places. One overruled: the implementer may not run `engine`, and the coordinator does |
| 2 | Claude | whole | 0, 0, 0 | passed |

The task review had ten findings, nine of them major, all accepted. The draft contradicted itself about where the batter goes, and the rulings were rewritten before
any code. The task was committed before its review, so no finding came from an old design.

## What the coordinator missed

A second reader found these, and the owner was told before landing.

- A runner button is dimmed when nothing is left on its list. That follows from leaving out the results that change nothing, but the design made a button ready when the
  step takes one of its entries. The list of rules said that this rule was kept. The owner approved the change before landing.
- The question that the owner approved said that all 1,480 such plays had been tried. The raw files have 1,614. It also left out some of the plays that the list missed, and the
  trial put the batter where the real play had him.
- The two defects of the first review were fixed without a word on their causes. The task asked for one test over everything, with a limit that the implementer cannot measure. The row
  for ruling 3 did not say that a recorded outcome can be stated or left out.

## Which version each check ran on

| Check | First | Landed |
| --- | --- | --- |
| `bun run check` and `bun run test` | passed, 2,751 tests | passed, 2,759 |
| `bun run engine` | passed, 2,272 tests | passed, 2,280 |
| Core tests on GitHub: run, slowest | 52442242751, failed at 1,537 ms | 52444338239, 891 ms |
| Planted faults that fail an assertion | 225 of 227 | 227 of 227 |
| Real plays | below | same counts |
| S03c's lists over the real plays | not run | the same as after S04a |

Of the two that were not caught, one showed the missing test. The other changed nothing. Its line is gone, and a fault in the order of the buttons replaced it. Of the 227, 44 are new. Three older ones were restated
for lines that this task moved. `runnerButtonsAfter`, timed on the landed version with the shipped table over 48 situations, took 0.8 to 7.7 ms at the median and 9.8 ms at worst.

## Real plays

The files of 2018, 2019 and 2023 have 1,614 strikeouts and walks with a runner play on the pitch. 1,480 are in the 6,849 games that the checker replays to the end, and 134 are in the 441 games
that it does not. The table came from 2010 to 2017. The place of the real play in the list, by the state that it leaves:

| Place | Plays |
| --- | --- |
| First | 1,373 |
| Second or third | 80 |
| Later | 5 |
| Not listed | 22 |

Of the 22, four are a steal of second with two outs on which the batter reached first, and Steal was not ready for them. The step refused none of the choices.

The 1,480 and S04a's 78 with an advance or an error were also set by hand from `startingEntry`. All 1,558 gave the real state. In 486 the function asked for fielders, and the check took them from the
real play. It made up none. In eight, two outs give our double play mark where the file has `NDP`: PIT201905300, CIN201909020, ANA201806030, NYN201904070, SDN201804130, HOU202308020, MIL201905220 and MIN201908230.
