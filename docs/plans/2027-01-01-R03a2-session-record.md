# Session record: R03a2, the search of two devices

Session `myck9y4z-s5r4gw`, tarlatan v0.3.18, opened on 2027-01-01 from `fbc03fc`, closed finished and landed as `1f9eec7`. It adds tests only. The search found no fault in `src`.

- Task: `docs/plans/2027-01-01-R03a2-two-devices-task.md`. The owner approved the run through to the push on 2027-01-01, and the back-up below the same day.
- Roles: Codex (`gpt-6.2-sol`) implemented and corrected; Claude reviewed.
- Cost: Codex read 22.4 million tokens, almost all cached. The task review took 0.7, the first implementation 16.1, the second 5.0 and the correction 0.6. The estimate was 20 to 30 million.

| Review | Findings | Disposition |
| --- | --- | --- |
| Task, `myck3dey-mm9k6a` | 5 major, 2 minor | all accepted and settled in the task |
| Code, `myda304w-dbj3qc` | 1 major, 1 minor | both accepted and corrected |
| Code, second review, `myda973l-mkrami` | none | clean, over the whole change |

Claude cost $1.08 for the two code reviews. F1 of the first was the time limit of the search with both files, 30 s, which it had passed twice under load. It is 65 s now. F2 was a condition of the cache that no comment named. The reviewer could not run tests and relied on the coordinator's results. It said that the bounds are forced. They are not, since the task allows seven moves, and eight were kept because they cost little.

## The back-up

Codex finished the search in its first attempt and began its report with "Work incomplete", because the two kill tests on the disk had failed in its full run. The task excused only a check that cannot run, and these ran and failed, so the words were fair. tarlatan then refuses a review. With the owner's approval the coordinator went back to the start of the session, put the same files back and ran Codex again. That run also closed a gap. Without the recovery from every state, no test had failed, and now two do.

## What the search covers

Both starts use eight moves, two taps, two proposals for each tap and one trouble. With the game on both devices there are 30,261 states and 142,150 transitions. With one device empty there are 11,783 and 49,634. Alone on a quieter Mac they take 4.8 s and 1.9 s.

| Check on the landed version | Result |
| --- | --- |
| `bun run check` | passed |
| `bun run test` | 3,235 tests |
| `bun run engine` | 2,576 tests |
| GitHub's timing | passed |

| Check on the version before the correction | Result |
| --- | --- |
| Planted faults | 31 of 31 fail an assertion: 14 in `src`, 12 in the search and 5 in its cache |
| Six wider searches, up to 69,515 states each | nothing wrong |
| A separate count from the task's definitions | equal in all nine numbers at three sets of bounds |

The separate count is a script of the coordinator that uses neither Program nor the code of the search. It gives the states, the transitions and the seven counts of what was reached, for both starts at the committed bounds and for one wider search. It was written after the search's numbers were known, which makes it weaker than one made before. Only the count of settled taps has no second source.

The correction changed one time limit and two comments. Two planned faults were not planted: a held game that is not compared after a receipt, and a number of added entries that is not compared. They only make a check weaker, and five and two of the faults in `src` show those checks at work.

Not covered: more moves, taps or troubles than these, clicks, several games, two calls at once, a real disk, and acts written by hand.

## Checks that failed at some point

- In Codex's first run: five type checks, three lint runs, two searches that ran out of time and five wrong counts. In its second run the search with both files passed its limit of 30 s twice, and the search of one device passed its own once. Two runs each had two failures that it had planned. The kill tests on the disk failed in both. Item 5 of "Left by R01" in the backlog has the counts.
- In the coordinator's work: the prose check blocked two drafts of the task, and both were mended before a commit.

## What the coordinator got wrong

- It proposed to write the search itself, so that step 5 stayed under 90 million tokens. That limit came from its own estimates. The owner refused.
- It told the reviewer that the search takes 15.7 s alone. That was Codex's figure on a busy Mac. Its own runs took 4.5 to 4.8 s.
- Its first run of the wider searches recorded no counts and would have passed without searching. It was thrown away and run again.
- Its test table had no row that fails when the recovery is taken out. A planted fault showed that.
- It told the owner that the task already excused the failed disk test. The task's sentence covers only a check that cannot run.
- It told the owner and Codex that load was the cause of that failure and that the backlog had it. The backlog had another count, and the cause is not checked.
- It did not pass on that the search had run out of time twice in Codex's first run, and later called the problem new. The time limit then cost a correction.
- Its first rough count of the cases differed from the search by up to a fifth, and it told nobody. The rough count numbered proposals over both devices. The separate count above replaced it after the second reader asked.
- It read the code without the two code skills, and called it sound. It loaded them afterward and read the code again. Two points of style were left: the file of tests has 253 lines where the skill allows 250, and 183 lines of the seven files are wider than 80 columns. Older tests of Program are like that too, and no gate checks it.
- It committed the settled task after the linter and its own reading, without the prose skill's full audit, and it opened the retrospective skill only after those commits.

A second reader, a fresh Claude agent, read the work before the landing. It found no fault in the code. It found six failures in the coordinator's work and two lessons. The coordinator checked all of them, and they are right. The list above has each failure that it had not reported itself. The most useful was the fourth, which led to the separate count. After it read the coordinator's own account and the report to the owner, its verdict was that only lessons remain. They are in proposals 5 and 7.

## Proposals, none approved

1. A number that the coordinator estimated stays an estimate in the notes. It never decides roles or scope.
2. A time in a ruling names who measured it and the load of the Mac.
3. Each script of the coordinator that searches, samples or counts must first fail on empty input.
4. One fixed sentence goes into every task and correction. It excuses a check that cannot run and each older test, by name, that is known to fail at times.
5. The plan of planted faults is written before the task review, and each fault names the row that catches it.
6. Every check that failed in a handoff is copied into the next message to the owner, and settled before the next ruling.
7. A search has a second count from the task's definitions, at one set of bounds or more. It is made before the build, and the task states its numbers, so that it cannot be fitted to the search.
8. The script that copies a build for reading prints the skills to load first, and the commit script asks for the retrospective and the prose review.
