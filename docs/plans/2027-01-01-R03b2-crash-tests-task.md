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

1. **The child.** A small process builds Program on the disk, with the lock, as `withGames` does. It does one job. It starts games, plays acts one after another, or receives texts. Before each request it prints a line that names the request, with the identifiers of its proposals. After each answer of Program it prints the number of requests answered. It never prints an answer before Program gives it. The parent keeps the last request named, so it can send that one again when no answer came.
2. **The calls of a save.** The test has this table as data of its own. The game file is the old one until the line in bold, and the new one from there on. For a creation, the old one is no file.

   | Moment | Creation (a start, a received new game) | Replacement (an act, a longer copy) |
   | --- | --- | --- |
   | before reserve | no temporary file | no temporary file |
   | after reserve, before write | an empty one | an empty one |
   | during write | half of the text | half of the text |
   | after write, and on each side of file flush and close | the whole text | the whole text |
   | on each side of the read that compares | there is no such call | the whole text |
   | before link or rename | the whole text | the whole text |
   | **after link or rename** | the whole text, beside the new file | none, since the rename used it |
   | on each side of folder flush, and before remove | the whole text | none |
   | after remove | none | none |

3. **Aimed kills.** The child can wrap `nodeFileCalls` and kill its own process with SIGKILL at one moment of the table, in the save of one named request. Reads and lists that come before the save do not count as its calls. Before it dies it prints the call, the side and the request. Each moment is tried once for each of four operations: a start, an act in a game with at least two acts, a receipt that creates, and a receipt that replaces. The parent checks the printed moment, the signal and the number of cases against the table.
4. **Random kills.** The parent kills the child from outside. The time comes from the child's own saves, as in `test/runtime/kill-writer.test.ts`: the pace of the saves so far, and a random part of the next. There are three trials, counted apart: starts of new games one after another, acts of one game, and ever longer copies of one game. The new games have identifiers whose first eight characters differ, so their files have different names. Each trial has at least 20 kills, and goes on to 120 at most until 5 have left a temporary file of the request under way. The seed is fixed. It fixes the chosen moments and not where the kill lands.
5. **Before the folder is opened again** the test reads the raw bytes of the game files and the temporary files. The lock file is never opened by a test.
6. **After the opening** through Program these hold:
   - The folder can be locked, and no temporary file is left.
   - Every answered request is in a file, whole and in order. The request under way is there or is not, and nothing else is.
   - For an aimed kill, the table says which.
7. **The same request again.** It goes to a new process after every aimed kill, and after every random one. The exact answer is checked.

   | Request | When it was in the file | When it was not |
   | --- | --- | --- |
   | a start, with the same game identifier and setup | `GameStarted`, and no write | `GameStarted`, and the file is made |
   | an act, by `proposeAct` with the identifiers printed for it | `AlreadySaved` with the first entry, and no write | a new proposal, and `commitAct` gives `ActSaved` |
   | a receipt, with the same text | `GameReceived` with `added` 0, and no write | `GameReceived` with the number of entries that the file lacked |

   In the end each act is in the file once.
8. **The checks can fail.** Three wrong children run under the same checks. Each has to be reported by the check named here:
   - One prints the answer before Program gives it, and is killed before the link or the rename. The check of answered requests reports it.
   - One writes the game's file in place, and is killed after half of the text. The check that the file is whole reports it.
   - One is right, and the parent leaves out the identifiers when it sends an act again after the rename. The check that each act is there once reports it.
9. **Troubles without a kill**, each on the real disk, through one Program that stays open unless it says otherwise:
   - Another program changes the file while the game is open, before the next save begins. The commit gives `SaveUnclear`, the change is kept byte for byte, and the next call in the same Program reads the changed file.
   - The file is removed while the game is open. A new proposal still answers. Its commit gives `SaveUnclear`. After that `openGame` gives `GameNotFound`, and a start makes the game again.
   - An old copy is put back while the game is open. A receipt of a text longer than the old copy gives `SaveUnclear`. The same text again gives `GameReceived`, with `added` counted from the old copy.
   - A start whose file name is taken by another file gives `GameNameTaken`, and that file keeps its bytes.
   - A request is answered by Program and the process is killed before it prints the answer. A new process sends it again, as in ruling 7.
   - Two processes start on one folder. The winner is held until the other has reported `FolderInUse`. Then it is killed, and a third opens the exact game.
   - Two folders have unequal parts of one history: the first has more acts than the second. The first is killed in an act of its own. The second is killed in the receipt of a longer part of the same history, since an act of its own would be a fork, which Program refuses. Both are opened again, and the first still has more acts. The older copy goes to the longer folder first, which gives `added` 0 and changes no byte. Then the longer one goes to the shorter folder, which gives the exact number. Both folders then have the same bytes, and every act that the test played. Each answer and the bytes after it are checked.
10. **What is not promised.** A program that changes the file between the comparison and the rename can lose its change. The design says so, and no test here tries it.
11. **Time and processes.** At most four children run at once over all the new tests. So the tests that start children are in one file, or run in turn. Each child is killed and waited for before its folder is removed, also when the test fails. A test that takes more than 1,250 ms sets its own limit. Its comment gives the measured time on GitHub and says why it needs so many processes. The coordinator gives the times, and the first version may say that they are not measured yet.

## Tests

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | an answer is printed only after its file is on the disk: a kill before the link or the rename leaves no answer for that request | an early answer |
| 2, 3 | for each moment and each operation: the raw bytes of the game file, the raw bytes of the temporary file or its absence, and after the opening the exact acts | a file that changes one call early, or the right number with a wrong act |
| 3 | the printed call, side and request are those of the table, the child died of SIGKILL, and each case ran once | a kill in an earlier read, or a name that matches no call |
| 4 | three trials, each with at least 20 kills, 5 of them with a temporary file of the request under way | creations counted as replacements, or old leftovers counted |
| 6 | an opening after each kill: lock, files, acts, and no temporary file | leftovers that stay |
| 7 | each line of the table, on both sides of the link and the rename, for all four operations: the exact answer and the bytes | a second copy of an act, or a write where none is due |
| 8 | each wrong child is reported by its own check, and by the expected difference | checks that fail for another reason |
| 9 | each trouble: the whole answers, the bytes before and after, and that the game was closed in the same Program | an answer from memory |
| 9 | the loser's whole failure while the winner lives, and the exact game for the third process | a lock that the loser frees |
| 9 | each receipt between the two folders, with its answer and bytes | a receipt that puts the older copy in place, hidden by the next one |
| 11 | a test that fails on purpose inside its body leaves neither a child nor a folder | a child that outlives its test |

## Rules

AGENTS.md and the code skills hold. Change only files in `test/runtime` and `test/program`, and a count or an inventory that a new file there makes wrong. No existing test is removed or made weaker. `test/runtime/child.ts` serves older tests too. Add to it and do not change what it does for them. A platform call that is new here is declared in a `.d.ts` beside its use. Run no checks and no tests: GitHub runs them after the handoff. That does not make the work incomplete. Lint refuses a number in a template, `void` as a type argument, and a bare word of a registered vocabulary. Comments name no ruling and no task. Do not change `docs/`.

## Done when

`verify.yml` and `timing.yml` pass for the tree of the handoff. The handoff lists, for each row above, the test and the assertion that meets it, and says that no check was run.

The coordinator does the rest on GitHub, for the same tree:

- It runs the new tests ten times in a row on Linux and on a Mac, and times each test alone. If GitHub has no Mac free, it says so, and the landing does not wait.
- It plants faults in `src`, each with the check that has to report it: an answer before the write, a write in place, a link or a rename before the whole text is written, temporary files that are never removed, no comparison before a replacement, a game kept open after an unclear save, earlier identifiers ignored, no lock, a receipt that writes the received text alone, and a taken name that is overwritten. A missing flush cannot be seen by a kill, and R01's test of the order of calls covers it.
- It plays real games of 2010 and 2023 act by act on a disk, with a fixed seed. It uses a click wherever one gives the same event. Each file must equal what the core alone gives. The report has the number of games, acts and clicks, and everything that was skipped or differs, by reason.

## Task review

Review `mydn2ocu-iojaw5` (2027-01-01) had eight major findings, all accepted. F1: ruling 4. F2: rulings 2, 3 and 5. F3: rulings 1 and 7. F4: rulings 9 and 10. F5: ruling 9, the last point. F6: ruling 11 and "Done when". F7: ruling 8 and "Done when". F8: rulings 9 and 11. Nothing in it changes the design or what the owner approved.

**Changed on 2027-01-01, after the build.** Ruling 9 assumed that one of two starts at the same moment always wins. Both can be refused, so the test starts the second process when the first has the lock. Ruling 4 no longer asks for five random kills that leave a temporary file, since that is chance. A kill counts toward its 20 only when it interrupts a request.
