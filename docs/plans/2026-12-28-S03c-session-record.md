# Session record: S03c, the ranked lists and the state of each button

Session `my7p62p6-w9r2w9`, tarlatan v0.3.18, Bun 1.5.0, opened on 2026-12-28 from
`6bdb63e`, closed finished the same day and landed as `9c2521f`. `tl account` finds
no path that landed from outside the session.

- Task: `docs/plans/2026-12-28-S03c-lists-and-buttons-task.md`, from the design
  `docs/plans/2026-12-27-click-entry-design.md`. The owner approved four additions to the design with the task.
- Roles: approved by the owner on 2026-12-28. Codex (`gpt-6.2-sol`) implemented and corrected;
  Claude reviewed.
- Rounds: both corrections. The approved back-up was not needed.
- Cost: Claude $1.89 for three reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 5, 0 | four fixed: two rules with no test that fails without them, one stronger test, and 49 lines over 80 columns. The fifth was the coordinator's, to mark three backlog items done |
| 2 | Claude | whole | 2, 0, 0 | fixed: the two points under "What the coordinator missed" |
| 3 | Claude | whole | 0, 1, 0 | overruled by the owner's practice and filed in the backlog, "Left by S03c" |

The task review had nine findings, all answered in the task. Two asked what to do with tables that the shipped one can never be,
so the task limits its input and a test checks the shipped table. Every row of the task's test table has a named test.

## What the coordinator missed

`choicesFor` had ten local names and more than 30 lines, over the house budgets. The coordinator read it before the first review
and did not see that. The first review also asked for a test of a case that the rules cannot produce, and the coordinator
passed it on. Codex then replaced the step with a stand-in to make the case. The second correction split the function
and removed the test. The impossible case came from the coordinator's own test table (ruling 7), which the review had held the code to.

A fresh agent that read the run (skill `retrospective`) found that the coordinator had told the owner more than its checks showed. The
cause of the ground balls was inferred and called listed, and the number was wrong. The rewritten fault was counted as caught. The time of `buttonsAt` was one
average with another table. All three were then checked, and the owner was told before landing.

## Which version each check ran on

| Check | First | First correction | Landed |
| --- | --- | --- | --- |
| `bun run check` and `bun run test` | passed, 2,630 tests | passed, 2,632 | passed, 2,631 |
| `bun run engine` | passed, 2,151 tests | passed, 2,153 | passed, 2,152 |
| Core tests on GitHub: run, slowest | 52375589331, 1,153 ms | 52378772050, 961 ms | 52380443453, 702 ms |
| Planted faults that fail an assertion | 42 of 45 new ones | 44 of the same 45 | 151 of 151, S03a's and S03b's among them |
| Lists over the real plays | below | same counts | same counts |

The one new fault that is never caught changes nothing. It was rewritten into a stronger one after the first run, and the
151 has the stronger one. `buttonsAt` was timed on the landed version with the shipped table, on 20 real states for each of the 24 sets of bases and outs: the
median was 0.45 to 1.82 ms, and the slowest single call 10.96 ms.

## The lists over the real plays

The table came from 2010 to 2017 and the plays from 2018, 2019 and 2023. These are the 144,455 balls in play with
runners on, by the place of the real result in the list:

| Place | S03c | The design's test script |
| --- | --- | --- |
| First | 118,929 | 118,857 |
| Second or third | 21,236 | 21,250 |
| Fourth or fifth | 1,976 | 1,979 |
| Later | 1,950 | 1,998 |
| Not listed | 364 | 371 |

Three things explain the difference. The plays of the second and third were listed. The first was shown by building the table
the script's way, which gives the script's counts for Error:

- S02's table does not say that a batter who reached on an error did so on one. That changes the lists of Error only.
- A result with a run that would not count leaves the list on a walk-off. That moves 31 plays up to first.
- The script used the rule for the order of a double play only when two or more fielders were clicked, the first baseman
  among them. The design's text has neither limit, and S03c follows the text. Nine double plays by the first baseman alone move, six
  down and three up, which makes the other three counts. The rule for the shortstop moves no real play. The owner approved a
  change for S04: the rule will need two or more fielders.

With nobody on there were 186,576 balls in play. The first result was the real one for 185,288, and a later one in Error's list for 331.
For 957 the real result was not offered, such as a batter out stretching a hit, and the scorer changes it on the card. Of the 16,190 runner plays, 14,673 are first in
their list, 1,327 second or third, 111 later and 79 not listed. Of the 182,779 plays with one of the nine new buttons, 81 did
not end in the usual way.

Every real play's button was ready, and each of the 28 buttons was used, from 31 inside-the-park home runs to 115,053 strikeouts. The
step refused none of the choices listed: 1,063,105 were ready, and 1,301,858 asked for a fielder, which the check
did not answer. Left out were 1,480 strikeouts and walks with a runner play on the same pitch, which are S04's, and the 441 games that the
checker does not replay to the end. The check made up no answer.
