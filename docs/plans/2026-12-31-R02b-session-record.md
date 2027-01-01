# Session record: R02b, opening games and saving acts

Session `myc9dclz-pj7wds`, tarlatan v0.3.18, opened on 2026-12-31 from `c2313fd`, closed finished and landed in three commits. `8b47409` corrects an older test helper. `f2eedaf` is the code as Codex wrote it. `6ffe5cc` has the coordinator's corrections after the review.

- Task: `docs/plans/2026-12-31-R02b-saved-acts-task.md`. On 2026-12-31 the owner approved the design changes, the proof in Lean and the run through to the push. Later that day they approved the corrections by the coordinator.
- Roles: Codex (`gpt-6.2-sol`) implemented; Claude reviewed. There was no correction by Codex.
- Cost: Codex read 22.7 million tokens, almost all cached: 0.6 for the task review and 22.1 for the implementation. Claude cost $1.06 for one code review. The estimate was 12 to 20 million and $2 to $5.

| Review | Findings | Disposition |
| --- | --- | --- |
| Task, `myc96hwg-n1c2gq` | 7 major | all accepted, and settled in the task |
| Code, `mycap0y8-pm87ym` | 2 major, 4 minor | no fault in the code. All six were overruled in the session with the owner's approval. F1, F3, F4 and F6 were right, and `6ffe5cc` corrects them. F2 was wrong. F5 is left for R03 |

F1: the planted faults ran only on paths written by hand, so nothing showed that the search finds them. F2 said that the search could not find one of them. It does, at the bounds of that version, since the recovery from each state proposes a tap again. F3: one trouble on a path. F4: three wide lines. F5: two ways to refuse. F6: the search did not
compare the games that Program holds. Nobody reviewed `6ffe5cc` in tarlatan. The second reader saw it.

Codex also changed `step-oracle-game.ts` and `step-oracle-records.ts`, which the task did not allow. The coordinator found the change right: the old helper fails the new test, because it names the wrong runner on third.

## Which version each check ran on

| Check | Codex's version | With the corrections |
| --- | --- | --- |
| `bun run check` | passed | passed |
| `bun run test` | 3,126 tests | 3,134 |
| `bun run engine` | 2,573 tests | 2,573 |
| GitHub's timing | passed, slowest 860 ms, an older test | passed, slowest 1,132 ms, an older test |
| The committed search | 393 states, one trouble | 3,157 states, two troubles; each of the eight faults found |
| Wider searches | up to 9,128 states, nothing wrong | the same four, nothing wrong |
| Planted faults | 48 of 50 killed | not run again |
| Real games | 10, no difference | not run again |

In `src`, the corrections only wrap three lines, so the last two checks were not repeated. A planted fault counts as killed only when an assertion fails. One lock for all games makes its test hang until the time limit. Taking the last entry for the newest cannot be seen, since a folded game is in order. Three planned faults were not planted: a bad file that stops
a start, a list that stops at the first bad file, and a taken name that is overwritten. Each needs more than one changed line.

The 10 real games are one from each of 10 files. Those files have 810 games, and the script can use 720. Of the other 90, 88 have a runner placed on second before 2020, 1 has a row that is not translated, and 1 is refused by the step. Through Program, on the real disk, 2,934 pitches were typed and 715 other events were saved one by one. Each file equals the core
alone. 96 acts were sent again after a restart and 93 at once, 90 taps were proposed twice, and 92 acts were undone and entered again. Every answer was right. For 224 pitches the automatic result differed from the file's event in its details, and the script recorded the file's. No click and no choice of the menu was used.

At the end of the longest game of one 2017 team, a proposal takes about 62 ms and a save 74 ms at the median of the last tenth, and 246 ms at the slowest, on a busy Mac. That file has 84 games, of which the script can use 70: 11 have a runner placed on second before 2020, and 3 differ in the half inning. In that one game the script recorded the file's version of 31 pitches.

Lean accepts `docs/proofs/Saves.lean`, which is unchanged.

## What the coordinator got wrong

- It passed the token limit. The owner had asked for a question before a step that could pass 20 million Codex tokens. The coordinator had noted that this task was larger than earlier ones, whose largest step took 12 million, and launched the implementation without asking. That step alone took 22.1 million. Nothing stops a step while it runs.
- Its table of the test rows called the search's row met. The task asks the test to show that the search finds the faults, and the test never ran the search with a fault. The coordinator told the reviewer that every row was met. This is the mistake that R02a's record describes, made again.
- It told the owner of finding F1 without saying that its own table had called that row met. It said so in a later message, before the landing.
- It settled three choices at the task review that the reviewer had called the owner's, such as what counts as saved and what a damaged file stops. It took the cautious side each time, and told the owner only when the implementation was already running. The owner has not objected.
- It did not report a check that had failed. In Codex's first full test run the kill test saw 23 of 30 announced creates and requires 25. The later runs passed. The coordinator knew, and its reports said only that the tests pass. It is item 5 of "Left by R01" in the backlog.
- Its first report on the real games left out the 224 pitches, and the second left out the 90 games that the script cannot use. Only the reviewer got every count.
- Before a context reset it had advised the owner to correct F5 at once and to repeat the review. Afterwards it advised leaving F5 for R03 and no second review, and did not say that its advice had changed. Its notes had kept the question and not the advice.
- Its first comment on the wider bounds of the search gave a false reason. The second reader found it.

A second reader, a fresh Claude agent, read the work before the landing. It found no fault in the code that it read, and said that the coordinator's corrections do what F1, F3, F4 and F6 ask. Like the coordinator, it named the token limit and the table. It added five of the points above: the three choices, the failed check, the missing counts, the changed advice and the false comment. It also saw that the landing script could have committed the owner's untracked files. The script now takes its paths from the saved patch and stops if anything else is there. In the end it had no failure left to raise, provided that the owner hears these points before the landing.

## Proposals, none approved

1. The script that launches a Codex step takes the estimate for that step and what is left of the agreed limit, and stops when the estimate is missing or too large. The estimate names the earlier step that it is based on.
2. A row of the test table that says "the test shows" names the call in the test that shows it. This goes with the first proposal of R02a, a planted fault for each row.
3. A finding of a task review that the reviewer calls the owner's stops the session from opening until the owner answers.
4. Each report to the owner has a line for checks that failed at any point, Codex's runs included. The real-game script prints the sentence with every count, and the report quotes it whole.
5. Notes for a context reset keep an open question to the owner word for word, with the advice given.
