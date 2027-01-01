# R03a: one way to refuse, and a game from another device

Task kind: a change to the answers of Program, new code in Domain, Features and Program, and an extended search. The first half of R03 in `docs/plans/2026-12-29-keeping-games-design.md`. Read that design, sections 5.5, 6.9, 8.10 and 11.3 of the event model, and `docs/proofs/Saves.lean`. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

Program receives a handoff text and joins it with the game in the folder, and it gives a game's handoff text. Every refusal of Program is a typed failure of its effect. A refusal by the rules of baseball is an answer of `proposeAct`, and it stays a success. Nothing calls Program yet.

## Input domain

The files, the views and the troubles are those of R02b (`docs/plans/2026-12-31-R02b-saved-acts-task.md`, "Input domain"). A received text can be any text. When it is a game, its acts were made under the rules of saving, on this device or on another. A copy can be old, arrive late or come twice. Acts that someone wrote or changed by hand are outside the two theorems of `Saves.lean`: no text has a tap twice, and no identifier names two acts. The checks of the format and of the fold still hold for them.

## Rulings

All are settled. Ruling 1 is the owner's, of 2026-12-31. The others are the coordinator's.

1. **One way to refuse.** A call of Program succeeds with what its caller asked for, and fails with everything else. No refusal changes its name or its fields.

   | Call | Succeeds with | Fails with |
   | --- | --- | --- |
   | `newGameId`, `listGames`, `openGame` | as now | as now |
   | `startGame` | `GameStarted` | all its other answers of today, the refusals of `decideStart` included |
   | `proposeAct` | `AlreadySaved`, and the whole `ScorerAnswer` of Features: a question, a refusal by the rules of baseball or a proposal | `SaveUnclear`, and the failures of today |
   | `commitAct` | `ActSaved` | `IdentifierTaken`, `ViewOutOfDate`, `ProposalDiffers`, `GameDoesNotFold`, `SaveUnclear`, `NotSaved`, and the failures of today |

   What Program does before it answers stays the same: which game it closes, what it writes and what it keeps open. `checkPublished` and `publishGame` also give their refusals as failures of their effects. The pure functions in Features stay as they are.
2. **A removed file.** While its game is open, a call that compares or replaces the file fails with `SaveUnclear` and closes the game. After that, `startGame` and `receiveGame` create the game. The other four calls that take a game fail with `GameNotFound`. Opening and a new proposal do not compare the file, as now.
3. **Receiving** is `receiveGame(text)`. `decodeLedger` reads the text, and `receive` of Features, with no local entries, folds it alone. A text that either refuses fails with that refusal, before any file is read and before any lock is taken. The game is the one whose identifier is in its setup. From there the call holds that game's lock and then the store's, as a start does.
4. **No file has the game, and it is not open:** the received game is created. Its name is that of `gameFileName`, from the setup in force, so a corrected team counts. A taken name fails with `GameNameTaken`. A game whose setup the step refuses is received too, since it folds.
5. **One file has it, or it is open:** `findSavedGame` gives the game, with the one that Program holds first, as for a start. `receive` joins its entries with the received ones.
   - The joined game has more entries than the game found: the file is replaced, and Program then holds the joined game, whether or not it was open before. A created game is held too.
   - It has no more: nothing is written, and the file is compared as for a saved act (`checkPublished`).
6. **The answer** is `GameReceived`, with the current game and `added`, the number of entries that the file did not have before this call. It is zero for an older copy or for the same one, and the number of all entries for a new game. `GameReceived` is a fourth member of `SavedKind`.
7. **A fork,** or any other union that does not fold, fails with `LedgersDoNotJoin`. Nothing is written, and the file is not compared with the held text. An open game stays open as it was, and a closed one stays closed.
8. **Several files with the game, or one that does not fold,** fail as for a start. A received copy never repairs a file. A file that cannot be read or decoded does not stop a receipt.
9. **Failed and unclear saves** are those of R02b, by `publishGame`. The same text can be sent again at any time.
10. **The handoff text** is `handoffFile(game)`. It opens the game when it must, compares the file with the text that Program holds, by `checkPublished`, and succeeds with that text as a plain string, in the file's own spelling. When they differ, or when the file cannot be read, it fails with `SaveUnclear` and closes the game.
11. **What is written** is always what `encodeLedger` gives for the folded game's entries. So a received text with Windows line ends, a byte-order mark or its lines in another order is stored in our own spelling. A file that gets nothing new keeps its own.
12. **Features decides.** One total function there takes the `OpenGame` that `findSavedGame` gave, or none, and the decoded entries of the received text. It calls `receive` and fails with its refusal. Otherwise it gives the joined game, the number of added entries and what to do: create under a name, replace, or only compare. Program reads, calls it and writes.

`LocalDoesNotFold` and `DifferentGames` cannot arise here. They stay in the failure type, since `receive` has them.

## The search

`test/program/save-search.ts` gets a second device: its own files in memory, its own open games and its own Program. Each tap belongs to one device. Random identifiers never repeat across the two. Both devices begin with the same started game, and a second run begins with a game on one of them only.

- New moves: a device sends its game by `handoffFile`, and the text that this gives joins the sent texts. Either device receives any sent text, at any later time and any number of times, with each kind of failure of a save.
- The two theorems hold over all texts that either file ever had. Each old assertion holds for each device.
- After `GameReceived` the file has every entry that it had before the call and every entry of the received text. `added` is the number of entries in the file after the call, less the number before it. A missing file counts as zero entries. After `LedgersDoNotJoin` the file is as it was.
- From every state, recovery first puts a removed file back. A device that never had the game gets no tap before it has received the game. Then nothing more goes wrong, and each waiting tap ends in its own device's file once.
- The state's key has the sent texts and every part of both devices that can change a later answer.
- The search of one device keeps its bounds and its counts. The search of two devices has its own bounds, the same for both of its runs. The two runs together take at most 30 seconds on this Mac. The decision of ruling 12 is a parameter of `makeGameProgram` with the real function as its default, like `planCommit`. The first two new faults are planted through it, and the other two through the files in memory. Each fault runs through `programSearch`, and its message is compared with the one in the table. Say the bounds, the states and the time in a comment.

  | New fault | Fails |
  | --- | --- |
  | on a fork, the file is replaced with the received copy and the answer is `GameReceived` | an act lost by receiving |
  | a received copy that always replaces the file | the same |
  | a received game written over a file that another program changed | a write over another program's change |
  | "nothing new" said without reading the file | an act lost by receiving, with the same message when the file is missing |

## Other tests

Pure functions are tested in `test/features`, and the rest in `test/program`. Each answer is compared whole, in its channel: a test that would pass for a refusal in the success channel does not meet its row.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | each refusal in the "Fails with" column is a failure. A question and a refusal by the rules of baseball are successes | one refusal left as a value |
| 3 | an empty text, no handoff file, a newer version, a cut text, a missing entry with a right count, no setup: each refusal, with no file call | a file read or changed for a bad text |
| 4 | a new game, and one whose teams were corrected: the name, the file and the answer. A taken name. A refused setup, which is then listed and opens | the name of the first setup |
| 5, 6 | more entries, the same copy, an older copy, and the setup alone: the answer, the number of writes and the file | an older copy that takes acts away |
| 5 | a game that is open: after more acts came in, a proposal made before is `ViewOutOfDate`, and the next one has the newest received entry as its parent. None of these calls, from the receipt to the commit of the next proposal, fails with `SaveUnclear` | an open game that is not renewed |
| 5 | an old text put back while the game is open, then an older copy received: `SaveUnclear`. Then the same text again: `GameReceived`, with the entries of the old text and of the copy joined, and `added` counted from the old text. With the file removed, the first answer is the same, and the second creates the game with `added` as the number of all entries | "nothing new" from memory |
| 7 | a fork of one act on each side: the whole refusal, the file and the open game as before | one side chosen |
| 8 | two files with the game, one that does not fold, and a bad file beside a good one | a copy that repairs or doubles a file |
| 9 | each error of `create` and of `replace` during a receipt, then the same text again | a received act called saved |
| 9 | two receipts of one game at once, and a receipt beside a commit. An interruption while it waits and while it writes | a lock that stays, or an act lost |
| 10 | the text of a closed game, of an open one, and after an old text was put back | a text from memory |
| 11 | a received text with CRLF, a byte-order mark and reversed lines: the file is our spelling. A file with CRLF that gets nothing new is unchanged, and one that gets more is replaced | the received bytes stored as they came |
| 12 | each answer of the pure function | a decision in Program |

## Rules

AGENTS.md and the code skills hold. Existing test cases in `test/program` change where ruling 1 moves a refusal to the other channel, and only there. The search and its helper files also change as "The search" says. In the coordinator's trial that touched 27 of 44. Each keeps its comparison of whole answers, and none is removed or made weaker. Change no other existing test, apart from counts and the vocabulary inventory. If you find a fault elsewhere, describe it in the handoff and leave it. No line of a new or changed file in `src` is over 80 columns. Set the TSDoc minimums and the count of tagged errors to the exact numbers. In the TSDoc of each property that is a list or a number, say when it is empty or zero. Comments name no ruling and no task. Do not change `docs/`. Tests of Program stay out of CI.

## Done when

The tests pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete. The handoff lists, for each row above and each point of the search, the test and the assertion that meets it. It also names every check that failed at any point, with its count. The coordinator runs Lean and wider bounds of the search, plants faults, and passes real games between two folders on the real disk, on the last version. It compares each file with the core alone, counts the games that it cannot use by reason, and gives the time of a receipt.
