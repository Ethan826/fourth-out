# Session record: S03b, the other buttons and a missed pitch

Session `my7l3d7g-ujvs6w`, tarlatan v0.3.18, Bun 1.5.0, opened on 2026-12-28 from
`5cb6714`, closed finished the same day and landed as `bf7c098`. `tl account` finds
no path that landed from outside the session.

- Task: `docs/plans/2026-12-28-S03b-other-buttons-task.md`, from the design
  `docs/plans/2026-12-27-click-entry-design.md`.
- Roles: approved by the owner on 2026-12-28. Codex (`gpt-6.2-sol`) implemented and corrected;
  Claude reviewed.
- Rounds: one correction of the two approved. The approved back-up was not needed.
- Cost: Claude $1.65 for two reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 6, 1, 0 | six fixed: four rules with no test that fails without them, and two kinds of play that the generator left out. The coordinator had listed all six. The minor one was overruled: it asked for an engine run that the coordinator had made |
| 2 | Claude | whole | 0, 3, 0 | overruled by the owner's practice and filed in the backlog, "Left by S03b" |

The task review had nine findings, all answered in the task. Every row of the task's test table has
a named test.

One of the six gaps came from the task. Its ruling 10 said that no safe runner may end at or behind the base where
the batter was put out. That is wrong for a strikeout, where a runner on first usually stays. Codex followed the
ruling, so the generated plays lost the most common strikeout. The coordinator found it by reading the generator.

## Which version each check ran on

The first version is the implementation, and the landed version is the correction, `bf7c098`. The correction
changed tests only.

| Check | First | Landed |
| --- | --- | --- |
| `bun run check` and `bun run test` | passed, 2,583 tests | passed, 2,597 |
| `bun run engine` | passed, 2,104 tests | passed, 2,118 |
| Core tests on GitHub: run, slowest | 52356697586, 789 ms | 52360988017, 730 ms |
| Planted faults that fail an assertion | 102 of 106 | 106 of 106 |
| Real plays of 2018, 2019 and 2023 | same state in all | same state in all |

The real plays are S03a's 347,221 and 182,779 with one of the nine results. Another 1,480 strikeouts and walks have a
runner play on the same pitch, which is S04's, and were left out. Of the 182,779, 81 were set by hand, because someone
did not end where the usual entry puts him.

Each play in which the ball was put in play was then made again from the state before its last pitch, as if the scorer
had missed it. That is 331,026 plays from the table's buttons and 18,478 from the new ones. All of them end in the real state,
and the pitch is added exactly when the at-bat had an earlier one.

The marks differ from the event files on 36 of the 182,779. In 28, the file has an interference mark. Seven are
strikeouts with a runner out that the file marks `NDP`, for no double play. One is a strikeout with both `DP` and
`INT`. The scorer can change the marks on the card.

The fielding credits differ on 18 plays. Sixteen have two or more outs and are in S03a's record. The other two are
inside-the-park home runs for which the file names two fielders, since a click keeps the first. On 543 strikeouts the file writes
the throw on the batter's out, as in `K.BX1(23)`. The check clicked those fielders and took the result as the same as `K23`. The
checker skipped 441 games, as in S03a. The script made up one answer, for a pickoff whose out has no fielders in the model's play.

The checker does not read the file's inside-the-park mark, so this run clicked those plays as plain home runs. A second run
found the mark in the event text and used the Inside-the-park button. All 31 such plays in the games replayed end
in the real state, and so do all 31 when made again from the state before the last pitch.

## What the coordinator missed

The coordinator's report to the owner said that 36 plays differed only in a mark. It left out the credits, the strikeouts, the
skipped games, the plays left out and the made-up answer. It also said that the real plays covered all nine new buttons, when none had used
Inside-the-park home run. A fresh agent that read the run (skill `retrospective`) found both. The owner approved landing
after the first correction and before the second was known, and approved two new steps in AGENTS.md.
