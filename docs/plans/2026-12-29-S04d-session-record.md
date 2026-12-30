# Session record: S04d, the menu on a strikeout, a walk or a hit batter

Session `my9fiss0-nhrtm9`, tarlatan v0.3.18, Bun 1.5.0, opened on 2026-12-29 from `2a9a1a6`, closed finished and landed as `3f2285c`. The landed files are the same, byte for byte, as the
reviewed ones.

- Task: `docs/plans/2026-12-29-S04d-result-menu-task.md`, from the design `docs/plans/2026-12-27-click-entry-design.md`. The owner approved seven changes to the design on 2026-12-29.
- Roles: Codex (`gpt-6.2-sol`) implemented and corrected; Claude reviewed.
- Rounds: three corrections. The owner approved the third, since two were allowed.
- One back-up, approved by the owner. The third correction did its work. In Codex's full run an older test then reached its 5-second timeout while other projects kept the machine busy, and the
  handoff said that the work was incomplete. tarlatan refuses a review after that. The session went back to the third review, the coordinator put the same three files back and logged
  them, and Codex handed them off.
- Cost: Claude $5.34 for four code reviews. Codex read 29.4 million tokens, 28.0 million of them cached, over seven task reviews, one implementation and four launches of corrections.
  The estimate before the task was S04c's 12.6 million.

| Task review | Findings | Major |
| --- | --- | --- |
| 1 | 14 | 6 |
| 2 | 7 | 2 |
| 3 | 6 | 3 |
| 4 | 7 | 2 |
| 5 | 5 | 2 |
| 6 | 6 | 2 |
| 7 | 4 | 2 |

One finding of the second was accepted in part. The rest were accepted. The owner agreed to start without an eighth review.

| Code review | Major, minor, nit | Disposition |
| --- | --- | --- |
| 1 | 0, 4, 0 | all fixed: a comment that said the opposite of the rule, a second copy of the counter rule, comments without their rule, and a handoff that did not map tests to faults |
| 2 | 2, 0, 0 | both fixed: a test that replaced a core function to reach a case that cannot happen, and a test that passed only after others had run. The coordinator had found both |
| 3 | 1, 2, 0 | all fixed: five tests over GitHub's time limit, which the coordinator had found, an expected value taken from the code under test, and a blank line |
| 4 | 0, 2, 0 | none in the source. Both were overruled without a round, by the owner's practice for minor findings, and are in the backlog |

## Which version each check ran on

| Check | First | After correction 1 | After 2 | Landed |
| --- | --- | --- | --- | --- |
| `bun run check` | passed | passed | passed | passed |
| `bun run test` | 2,965 tests | 3,054 | 2,972 | 2,988 |
| `bun run engine` | 2,486 tests | 2,575 | 2,493 | 2,509 |
| Core tests on GitHub: run, slowest | 52654158388, 900 ms | 52657192025, 907 ms | 52659035877, FAILED, 1,620 ms | 52661464500, 860 ms |
| Planted faults that fail an assertion | 115 of 119 | 118 of 119 | 117 of 119 | 117 of 119 |
| Real games | all agree | the same | the same | the same |

The source did not change after correction 1. The two faults left at the end change nothing that can be reached. One of them counted as caught after correction 1 only because of the test that
the second review had removed.

## Real games

The seasons are 2018, 2019 and 2023. The checker replays 6,849 of their games to the end and skips 441.

| Check | Tried | Real state reached | Refused, different or not built |
| --- | --- | --- | --- |
| A strikeout or walk changed with `changeResult` | 1,558 | 1,558 | 0 |
| The 1,480 of them with a runner play, through `joinOnPitch` too | 1,480 | 1,480 | 0 |
| An at-bat cut short by a runner's third out, through `replaceAtBatEnd` | 1,085 | 1,085 | 0 |

- `changeResult` asked for fielders in 486 plays and `joinOnPitch` in 430. The script answered from the real play each time.
- Another 134 strikeouts and walks with a runner play on the pitch are in skipped games, so they were not tried. Those with only an advance or an error there were not counted.
- The three seasons have 1,182 at-bats cut short, and 97 of them are in skipped games.
- A strikeout stood in for each cut-short end, and the script made up 2,016 strikes for them. Up to five later events were recorded before the replacement. In 1,077 at-bats all of them still
  applied after it. The other eight had no later event.

On the landed code, 194 of the 202 tests in the ten test files are failed by at least one fault. The other eight are the one for a refused setup, which only an exception fails, and seven of
the 32 groups of random histories. Those groups ran only on the two faults that no other test caught.

## What the coordinator got wrong

A second reader found most of these. The note, the missing forecast and the missing count of 134 were new to the coordinator. The owner was told before landing.

- Its reports to the owner on the real games left out the 134 results in skipped games.
- It ruled that a test must show a refusal that cannot happen. That cost part of two corrections.
- It asked for counts over a whole list of draws, which led to a test that depended on others.
- It told the owner and the reviewer that the random histories covered what the task asked. It had counted the choices and results, and not the cases inside them.
- Its note for the third correction pointed Codex to an example that copied references from the code under test, which is a weaker form of the fault being fixed.
- It gave no new forecast of the cost when the first estimate was passed.
- It gave Codex no time limit for this machine that allowed for GitHub's slower runner, so a round was spent on five slow tests.
- It left out the sentence that a failed check does not make the work incomplete, which it had written down after V06. That cost the back-up.
- Its script for planted faults once left faults in place. It threw those results away and ran them again.

## Proposals, none approved

1. Before a ruling asks for a test, the coordinator shows one input on which the fault changes the answer.
2. A ruling on random tests gives the numbers to pin and says that each test pins only its own draws. The handoff shows the counts that it reached.
3. A new core test may take 500 ms alone on this machine, or its split is timed on a `perf/**` branch before the correction ends.
4. The reviewer is told to raise the known gaps as findings too, since only a finding can be corrected.
5. A script builds the findings file for each correction.
6. Before a gap in coverage is called closed, each ruling's accepted and refused cases are listed with the count reached for each. Agreement with a model is reported with those counts.
7. When a finding names a pattern, every new test is searched for it before the correction, and so is any example that the note gives.
8. When the running cost passes the estimate, the report gives the total, the estimate and a new forecast, and asks whether to go on.
9. A review request that lists known gaps also asks for the whole change to be read.
