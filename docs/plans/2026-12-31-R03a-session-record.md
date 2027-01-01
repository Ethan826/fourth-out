# Session record: R03a, a game from another device

Session `mych2afv-33yn6l`, tarlatan v0.3.18, opened on 2026-12-31 from `56df7ef`, closed finished and landed in two commits. `cbbb9dd` is the code as Codex wrote it. `bfd64d7` has two tests that the coordinator added after the review.

- Task: `docs/plans/2026-12-31-R03a-receive-task.md`. On 2026-12-31 the owner approved the changes to the design, the run through to the push, and a limit of 90 million Codex tokens for step 5. After the task review they approved taking the search of two devices out, and landing without it.
- Roles: Codex (`gpt-6.2-sol`) implemented; Claude reviewed. No correction by Codex ran.
- Cost: Codex read 7.1 million tokens, almost all cached: 1.2 for the task review and 5.9 for the implementation. Claude cost $0.96 for one code review. The estimate for the implementation was 7 to 14 million after the split.

| Review | Findings | Disposition |
| --- | --- | --- |
| Task, `mycgo1bd-mev604` | 7 major | all accepted. F1, F2, F6 and F7 are settled in the task. F3 to F5 go to R03a2 |
| Code, `mychsetp-uo0czl` | 1 minor, 1 nit | no fault in the code. Both were overruled in the session, by the owner's practice for minor findings, and `bfd64d7` adds the tests. Nobody reviewed that commit in tarlatan. The second reader saw it |

F1: no test noticed a handoff that lets go of the game's lock between its two stages. A planted fault had shown that, and the coordinator asked the reviewer to judge it. F2: no test killed a receipt while it created a file. The review called that gap small because the search kills a start's creation. That is not so, since the search never starts a game.

## Which version each check ran on

| Check | Codex's version | With the two tests |
| --- | --- | --- |
| `bun run check` | passed | passed |
| `bun run test` | 3,195 tests | 3,198 |
| `bun run engine` | 2,576 tests | 2,576 |
| GitHub's timing | passed, slowest 839 ms, an older test | not run again |
| Planted faults | 41 of 44 killed | eight more, 7 killed, and the one that survived is killed |
| Wider searches of one device | up to 9,128 states, nothing wrong | not run again |
| Random walks of two devices | 29,712, nothing wrong | three planted wrong decisions, each caught |
| Real games and kills | nothing wrong | not run again |

The second version changes no file in `src`. A planted fault counts as killed only when an assertion fails. Of 52 faults in all, 49 are killed. Three only make a test hang until its limit: two that take a lock before the text is checked, and one that leaves out the fold of the text alone.

The walks had two devices over files in memory, with failed and unclear saves, kills, restarts, old texts put back and removed files. 777 of the copies were forks, and 32,760 receipts added acts. Three wrong decisions planted in the landed version were each caught: a fork that takes the copy, an older copy that replaces the file, and new acts that are not written. The same walks over a rough version, before the task was written, caught four of five planted faults. The fifth, an open game that is not renewed, loses nothing and has a test of its own.

Ten real games, one from each of ten files, went nine times each between two folders on the real disk. 90 newer, 90 repeated and 90 older copies, and 90 of a folder's own, were answered rightly. 90 cut copies and 20 forks were refused and changed nothing. Both files equal the core alone. So does the Retrosheet text, where the script gave every game the same made-up date, number and identifier. The files have 810 games, and the script can use 720. Of the other 90, 88 have a runner placed on
second before 2020, 1 has a row that is not translated, and 1 is refused by the step. No act was a click. A receipt took 16 to 39 ms at the median of each game and 162 ms at the slowest, on a busy Mac.

There were 112 random kills of a process that saves acts, 9 of them before its game was ready. None was wrong. One left a saved act without its answer, and three left a temporary file, so few of them landed inside a save. A process that reports too early was caught in 19 of 35 kills, 1 of them before the game was ready. No kill was made during a receipt.

Lean accepts `docs/proofs/Saves.lean`, which now has any number of devices. It proves that no text has a tap twice and that no identifier names two acts. It does not prove that receiving loses no act.

Nobody reviewed the task again after its seven major findings were settled and the search was taken out.

## Checks that failed at some point

- R01's kill test, twice, both under load. In the coordinator's first try to commit the task, both of its trials ran past 15 s. In one of Codex's runs, 21 of 30 trials saw a second save, and 25 are required. It is item 5 of "Left by R01" in the backlog, and R03b corrects it.
- The prose check, once, on the coordinator's task. The commit was refused and the text was mended.
- Codex had three type errors and nine lint errors in new tests, and corrected them.

## What the coordinator got wrong

- Its first estimate for the implementation, 7 to 14 million tokens, was for a task with a search of two devices, and compared it with tasks that had none. The owner approved the run on that estimate. The coordinator saw this after the task review and asked again before the launch.
- No row of the test table covered the lock of the handoff. The last prose round had added that lock to ruling 10, after the table was written, and the coordinator did not compare the two again.
- It told the owner that receiving needs no exception from a proof, and named the proof first among the evidence for landing without the search. The theorems do not cover the claim that receiving loses no act. The owner heard this before the landing.
- It told the reviewer and the owner that four planned faults were not planted. There were five. Its plan said to compare it with the script before the first run, and it did so only after the results. All five were planted before the landing, and three more.
- It did not tell the owner that the row on interruptions was met only for a replacement. The reviewer knew, and the finding F2 came from that.
- Its reports to the owner left out the kills that came before a game was ready, 13 of 287 and 9 of 112, and the made-up header of the Retrosheet text.
- Its draft said that the search would catch an open game that is not renewed. Its own trial showed that it would not, before the task was written.

A second reader, a fresh Claude agent, read the work before the landing. It found no fault in the code and no error in the two added tests. It found what the record says above about the proof, the count of planned faults, the partly met row and the missing counts. It also named the estimate and the missing row for the lock, which the coordinator had found too. It asked for planted faults in the walks on the landed version, and those were run.

## Proposals, none approved

1. After the last prose round, the coordinator compares each part of each ruling with the test table once more.
2. An estimate for a step names an earlier step that had the same parts, such as a search.
3. The evidence table has a row for each claim, with the theorem, search or test that covers it. An empty cell is an exception that the owner is asked for.
4. Each planned fault has an identifier. The script reads the plan and does not run while a planned fault has neither a mutant nor a reason.
5. A random check stops with an error when it has too few of the events that it is for, such as forks. It also has to catch a planted fault on the version that lands.
6. The plan of planted faults is written from the final task, before anyone sees the code. It caught the missing row for the lock here, and no rule asks for it.
7. Each case that was tried by hand goes into the test table. A killed creation had been tried, and the row did not name it.
8. The fault that proves a new test is one that the older tests miss.
