# R03b2: the crash tests

Task kind: tests only. The last part of R03 in `docs/plans/2026-12-29-keeping-games-design.md`. Read that design, `src/runtime/disk-saves.ts`, `src/program/game-program.ts`, and the tests in `test/runtime` and `test/program`. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. If you find a fault in `src`, describe it in the handoff and leave it.

## Task

Real processes run Program on a real disk. They are killed at each step of a save and at random moments, and the folder is checked after each kill. Other tests give the disk the troubles that only files in memory have had so far.

## What is checked already

R01 kills a process that saves plain text, and has twelve processes compete for the lock. The searches of R02b and R03a2 try every trouble within bounds with files in memory. No test runs Program in a process that is killed.

## Input domain

One game, two real folders at most, and acts given as events. The disk is that of GitHub's Linux and Mac runners. A power cut is outside, since a killed process leaves its writes with the system.

## Rulings

All are the coordinator's. None changes the design.

1. **The child.** A small process builds Program on the disk, with the lock, as `withGames` does. It does one job: start a game, play acts one after another, or receive a text. It prints a line before it begins, and a line with the number of acts after each answer of Program. It never prints before the answer.
2. **Aimed kills.** The child can wrap `nodeFileCalls` and kill its own process with SIGKILL just before or just after one named call of one save: reserve, write, file flush, close, the read before a replacement, link or rename, folder flush, remove. A kill during the write leaves half of the text in the temporary file. Every call is tried before and after, for each of these: a start, an act, a receipt that creates, and a receipt that replaces. A call that the operation does not make is left out by name.
3. **Random kills.** The parent kills the child from outside, at a random point of a save timed by the child's own saves, as `test/runtime/kill-writer.test.ts` does. The seed is fixed. At least 20 kills each for acts and for receipts.
4. **After each kill** a new process, or the test itself, opens the folder through Program. These must hold:
   - The folder can be locked, and there is one game file or, when no start or creation was answered, none.
   - The game opens, and it has every act that was answered. It can also have the act that was under way, and no other. The acts are the given ones, in order.
   - For a receipt, the game is either as before the call or as after it.
   - No temporary file is left after the opening.
   - The same request is sent again: an act with the identifiers of its earlier proposals, a start with the same game identifier, a receipt with the same text. It is answered as done already, or it is done now. The file has each act once.
5. **The expected file** of each aimed kill is written in the test as a table: for each call, whether the file is the old one or the new one. The link or the rename is the line between the two.
6. **The checks can fail.** The same checks run on three wrong children, and each must be reported: one that prints before Program answers, one that writes the game's file in place, and one that leaves the act under way out of its second request's identifiers.
7. **Troubles without a kill**, each on the real disk through Program:
   - A file that another program changes while the game is open: `SaveUnclear`, the change is kept, and the next opening reads it.
   - A file that is removed while the game is open, and an old copy that is put back: the answers of R03a, rulings 2 and 5.
   - A request whose answer was lost, sent again by a new process.
   - Two processes that start on one folder at once: one works and one fails with `FolderInUse`. After the first is killed, a third opens the game.
   - Two folders that send each other the game after each has been killed in a save: both end with the same bytes.
8. **Time.** An aimed kill needs a process of its own. They run side by side, four at most. A test that needs more than 1,250 ms sets its own limit, with a comment that gives its measured time on GitHub.

## Tests

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 2, 5 | every line of the table, for the four operations: the file's bytes, the temporary file before the next opening, and the number of acts | a kill that never lands in a save |
| 2 | the child reports which call it was at, and the test compares it with the one that it asked for. The number of kills for each call is compared with the table | a name that matches no call |
| 3, 4 | 20 or more random kills for acts and 20 for receipts, each with all the checks of ruling 4. At least 5 of each leave a temporary file, and the trial goes on to 120 kills at most to find them | kills that all fall between saves |
| 4 | after a kill on each side of the rename: the same request is sent again, and the act is in the file once | a second copy of the act |
| 6 | each wrong child is reported by the check that is meant for it, by name | checks that accept anything |
| 7 | each trouble: the whole answer, the bytes of the folder before and after, and what the next opening gives | an answer from memory |
| 7 | the two folders after kills on both sides: equal bytes, and every act that either had | a lost act that both folders lack |

## Rules

AGENTS.md and the code skills hold. Change only files in `test/runtime` and `test/program`, and a count or an inventory that a new file there makes wrong. No existing test is removed or made weaker. Every folder is made for the test and removed after it, also when it fails, and no child process outlives its test. Run no checks and no tests: GitHub runs them after the handoff. That does not make the work incomplete. Lint refuses a number in a template, `void` as a type argument, and a bare word of a registered vocabulary. Comments name no ruling and no task. Do not change `docs/`.

## Done when

`verify.yml`, `timing.yml` and `mac.yml` pass for the tree of the handoff, and the new tests pass ten times in a row on a Linux runner and on a Mac runner. The handoff lists, for each row above, the test and the assertion that meets it. The coordinator plants faults in `src` on GitHub, such as a rename before the flush of the file, an answer before the write, and temporary files that are never removed. It also plays real games of Retrosheet act by act on a disk there. It uses a click wherever one gives the same event, and compares each file with the core alone.
