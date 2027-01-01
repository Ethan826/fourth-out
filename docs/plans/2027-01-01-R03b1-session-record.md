# Session record: R03b1, the Retrosheet file and the command

Session `mydi3lmj-tyvno5`, tarlatan v0.3.18, opened on 2027-01-01 from `f839816`, closed finished and landed as `f50b445`. It is the first half of R03b.

- Task: `docs/plans/2027-01-01-R03b-retrosheet-file-task.md`. On 2027-01-01 the owner approved four choices (when a file is partial, its name, its comment, and a name that the user chooses) and the run through to the push. Later that day they approved going back one step and a third correction, for the fault below.
- Roles: Codex (`gpt-6.2-sol`) implemented and corrected; Claude reviewed.
- Cost: Codex read 10.1 million tokens, almost all cached: 0.8 for the task review, 7.3 for the implementation, and 0.7, 0.1 and 1.1 for the corrections. Claude cost $1.74 for five code reviews. The estimate was 10 to 25 million and $1 to $4.

| Review | Findings | Disposition |
| --- | --- | --- |
| Task, `mydhxjsp-g3b3nd` | 8 major, 2 minor | all accepted and settled in the task |
| Code, `mydjc1vv-fn4edz` | 3 major | all accepted and corrected: type errors, lint errors, and a test that missed a planted fault |
| Code, `mydjmel1-n1sfha` | 1 major | accepted and corrected: one `await` that lint refuses |
| Code, `mydjw048-k1j6bt` | none | clean. It read the last correction and relied on the earlier reading for the rest. The fault below was in the code that it passed |
| Code, `mydkbleu-r67l6t` | 2 major, 1 minor | all accepted and corrected: the fault below |
| Code, `mydkpfiy-xn51dt` | none | clean. It read the last correction |

The first three code reviews found nothing that the coordinator's checks on GitHub had not shown first.

## The fault that the second reader found

A second reader, a fresh Claude agent, read the work when it was ready to land. It found that a file could lack a pitch and not say so. A foul with two strikes changes no state. The task said that only an event that changes the state counts as missing. So a game that was called after two strikes, a comment and a foul gave a file with no mark, against the owner's first choice. A game that stopped after two strikes and two fouls said that 2 events were left out, and 4 were.

The rule was the coordinator's. It wrote it when it settled finding F2 of the task review, which had asked for it. The code followed the rule, the tests were written from it, and the script for the real games copied it, so none of them could see the fault. The reader tried ordinary at-bats by hand. After the correction every omitted event counts unless it is a comment or the call. The script now makes its own count from the written records. On the faulty version it reported the fault, and on the landed one it finds nothing.

Two things were settled after the owner's approval. A destination directly in the folder of the games is refused, which is new. A game whose text Retrosheet cannot spell gives no file, which the approved task said already and one sentence of the storage design denied. The owner was told of both while the build ran.

## What ran, and on which version

This is the first task under the rule that no check runs on the owner's Mac. Everything ran on GitHub.

| Check | First build | First correction | Second correction | Landed version |
| --- | --- | --- | --- | --- |
| Tests | passed | 3,305 passed | 3,305 passed | 3,308 passed |
| `bun run check` | 3 type errors, 21 lint errors | 1 lint error | passed | passed |
| Timing of the core | passed | passed | passed | passed |
| Planted faults | 37 of 38 | 38 of 38 | 38 of 38 | 42 of 42 |
| Real games | nothing wrong, but blind to the fault | not run | nothing wrong, but blind to the fault | nothing wrong |

The landed version has the same git tree as the one that was checked. A planted fault counts as caught only when an assertion fails. In the last run the script also names the tests that catch each fault.

The real games are the 60 event files of 2010 and 2023, with 4,860 games. The checker cannot use 234: 219 have a runner placed on second before 2020, 8 differ from `cwevent`, 3 have a row that is not translated, and 4 are refused by the step. The sample took every sixth of the rest, 771 games, and left out 3,855. Each was exported whole, with its setup alone, and cut after up to two random events. That gives 3,082 cases for the landed version. In 3,079 the text equals what the core's own projection and writer give, plus the expected last line, under the expected name. In the other three, both refuse with `MissingRunnerFielders`. In 193 cases a two-strike foul is lost, and each is counted. 1,144 cases have one act for each event, as the app writes them, and the others have all events in one act. The runs before the last had only the second kind.

The text of each record comes from the same projection and writer on both sides, so this check says nothing new about them. `cwevent` gives the same 119,963 rows for both texts, which shows only that it ignores our last line. Each of the 12 parts also had to notice a play that the script removed from the text.

Seven of the eight new test files were timed alone, each test on its own, on the version before the last. The slowest takes 1,048 ms, and the next takes 107 ms. The task asked for `bun run test:slow`, which times every test. The coordinator used a script of its own for the new files only.

Not covered: a real game that was called early, a kill while the command writes, and two commands at the same moment in two processes. The tests on a Mac's disk run after the landing.

## Checks that failed at some point

- Those in the table.
- The prose check blocked six phrases in the settled task, before its commit.
- The coordinator's first run of the real games was stopped. It tried every game and would have passed its limit of 15 minutes.
- The first trial with Chadwick, before the task was written, tested nothing, since its input file was missing. It was seen at once and run again.

## What the coordinator got wrong

- It wrote the rule of the fault above, and did not try it on an ordinary at-bat with a foul at two strikes. `AGENTS.md` asks for exactly that before a task review. The rule came from settling the review, and the step was not repeated.
- Its script for the real games used the code's own rule for the expected count.
- It sized the first run of the real games without multiplying the number of cases by the time of one.
- Its note to Codex asked for a `ManagedRuntime` and did not say that lint refuses `await` in `src`. That cost the second of the two corrections. Before the second note, it ran the exact lines on GitHub.
- It recorded that the core's timing had not run on the last version. It had, and the ruling was replaced before the review read it.
- When it moved the checks to GitHub earlier that day, it left a sentence in the storage design and a row in the backlog that said the old thing. It found them by chance, while it read the design for this task.
- Format and Program were still marked as planned in the README's diagram after they had code. No check notices that.

## Proposals, none approved

1. A task for Codex lists the lint rules that are broken most often, now that Codex runs no checks: no number in a template, no `void` as a type argument, no `await` and no bare word of a vocabulary in `src`.
2. The coordinator runs exact code on GitHub before it puts the code in a note to Codex.
3. A script that runs over real games prints its number of cases times the time of one case before it starts, and stops when that passes its limit.
4. When a rule of the owner changes, the coordinator searches the repository for the old rule's date and words in the same commit.
5. A test fails when a layer that has files is drawn as planned, unless the layer's note says what is missing.
6. Each ruling that changes while a task review is settled is tried on ordinary plays again, before the commit.
7. A script that checks a count makes its own, from other data than the code uses. It is run once on a version with the fault.
8. The second reader works before the first code review, when a correction is cheap.
