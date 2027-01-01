# R03a: one way to refuse, and a game from another device

Task kind: a change to the answers of Program, and new code in Domain, Features and Program. The first part of R03 in `docs/plans/2026-12-29-keeping-games-design.md`. Read that design, sections 5.5, 6.9, 8.10 and 11.3 of the event model, and `docs/proofs/Saves.lean`. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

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
   | `startGame` | `GameStarted` | all its other answers of today, the refusals of `decideStart` included, and the failures of today |
   | `proposeAct` | `AlreadySaved`, and the whole `ScorerAnswer` of Features: a question, a refusal by the rules of baseball or a proposal | `SaveUnclear`, and the failures of today |
   | `commitAct` | `ActSaved` | `IdentifierTaken`, `ViewOutOfDate`, `ProposalDiffers`, `GameDoesNotFold`, `SaveUnclear`, `NotSaved`, and the failures of today |

   What Program does before it answers stays the same: which game it closes, what it writes and what it keeps open. `checkPublished` and `publishGame` also give their refusals as failures of their effects. The pure functions in Features stay as they are.
2. **A removed file.** While its game is open, a call that compares or replaces the file fails with `SaveUnclear` and closes the game. After that, `startGame` and `receiveGame` create the game. The calls `openGame`, `proposeAct`, `commitAct` and `handoffFile` then fail with `GameNotFound`. Opening and a new proposal do not compare the file, as now.
3. **Receiving** is `receiveGame(text)`. `decodeLedger` reads the text, and `receive` of Features, with no local entries, folds it alone. A text that either refuses fails with that refusal, before any file is read and before any lock is taken. The game is the one whose identifier is in its setup. From there the call holds that game's lock and then the store's, as a start does.
4. **No file has the game, and it is not open:** the received game is created. Its name is that of `gameFileName`, from the setup in force, so a corrected team counts. A taken name fails with `GameNameTaken`. A game whose setup the step refuses is received too, since it folds.
5. **One file has it, or it is open:** `findSavedGame` gives the game, with the one that Program holds first, as for a start. `receive` joins its entries with the received ones.
   - The joined game has more entries than the game found: the file is replaced, and Program then holds the joined game, whether or not it was open before. A created game is held too.
   - It has no more: nothing is written, and the file is compared as for a saved act (`checkPublished`).
6. **The answer** is `GameReceived`, with the current game and `added`, the number of entries that the game did not have before this call. Both sides are counted as folded games, where a repeated line counts once. It is zero for an older copy or for the same one, and the number of all entries for a new game. `GameReceived` is a fourth member of `SavedKind`.
7. **A fork,** or any other union that does not fold, fails with `LedgersDoNotJoin`. Nothing is written, and the file is not compared with the held text. An open game stays open as it was, and a closed one stays closed.
8. **Several files with the game, or one that does not fold,** fail as for a start. A received copy never repairs a file. A file that cannot be read or decoded does not stop a receipt.
9. **Failed and unclear saves** are those of R02b, by `publishGame`. After `NotSaved` or `GameNameTaken` the open games are as before the call: an open game stays open as it was, and a closed one stays closed. After `SaveUnclear` the game is closed. The same text can be sent again at any time.
10. **The handoff text** is `handoffFile(game)`, in two stages under the game's lock. First it gives the open game, or opens it as `openGame` does and fails as `openGame` does. Then, with the lock still held, it compares the file with the text that Program holds, by `checkPublished`, and succeeds with that text as a plain string, in the file's own spelling. When they differ, or when the file cannot be read in this second stage, it fails with `SaveUnclear` and closes the game.
11. **What is written** is always what `encodeLedger` gives for the folded game's entries. So a received text with Windows line ends, a byte-order mark or its entry lines in another order is stored in our own spelling. A file that gets nothing new keeps its own.
12. **Features decides.** One total function there takes the `OpenGame` that `findSavedGame` gave, or none, and the decoded entries of the received text. It calls `receive` and fails with its refusal. Otherwise it gives the joined game, the number of added entries and what to do: create under a name, replace, or only compare. Program reads, calls it and writes. The function is a parameter of `makeGameProgram` with the real one as its default, like `planCommit`.

`LocalDoesNotFold` and `DifferentGames` cannot arise here. They stay in the failure type, since `receive` has them.

## The search of one device

`test/program/save-search.ts` and its helpers change only where ruling 1 moves a refusal. The bounds, the 3,157 states, the 20,992 transitions and the eight planted faults stay as they are. A search of two devices that send each other copies is a task of its own, which follows this one (owner, 2026-12-31).

## Tests

Pure functions are tested in `test/features`, and the rest in `test/program`. Each answer is compared whole, in its channel: a test that would pass for a refusal in the success channel does not meet its row.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | each refusal in the "Fails with" column is a failure, `IdentifierTaken` and `ProposalDiffers` included. A `GameDoesNotFold` from the commit's own decision, through the parameter that exists, is a failure too. A question and a refusal by the rules of baseball are successes | one refusal left as a value |
| 2 | the file removed while the game is open: opening and a new proposal still answer from the held game. A commit of a new entry fails with `SaveUnclear`. After that, each of `openGame`, `proposeAct`, `commitAct` and `handoffFile` fails with `GameNotFound` | a new check of the file, or none |
| 3 | an empty text, a line that is no header, a newer version, a cut text, a file with no entries and a right count, a bad entry line with a right count, a missing entry with a right count, and no setup: each whole refusal, with no file call, while another call holds the store's lock | a file read or a lock taken for a bad text |
| 4 | a new game, and one whose team identifiers were corrected: the name, the file and the answer. A taken name: the whole refusal, and the other file's bytes as before. A refused setup, which is then listed and opens as the same folded game | the name of the first setup |
| 5, 6 | more entries, the same copy, an older copy, and the setup alone, each with the game open and closed: the answer, the number of writes, the file's name and bytes, and the open games right after the call | an older copy that takes acts away, or a joined game that is not held |
| 6 | the file here has its setup line twice, and the copy has the setup and one act: `added` is one, and the file is replaced | lines counted in place of entries |
| 5 | a game that is open: after more acts came in, a commit of an older proposal fails with the whole `ViewOutOfDate`. The next proposal has the newest received entry as its parent and a counter one higher, and its commit succeeds. None of these calls fails with `SaveUnclear` | an open game that is not renewed |
| 5 | the game is open with many entries, and a file with few is put back. A copy is received that is longer than the file and shorter than the open game: `SaveUnclear`, and the game is closed. The same text again: `GameReceived`, with `added` counted from the file | "nothing new" from memory |
| 5 | the file is removed while the game is open. A copy with nothing new, and one with more: `SaveUnclear` for each, and the folder still has no file. The first calls neither `create` nor `replace`. The second calls `replace` once, which is refused. The same text again creates the game, with `added` as the number of all entries | "nothing new" from memory, or a file made again without a `SaveUnclear` first |
| 7 | a fork of one act on each side, with the game open and closed: the whole refusal, no comparison of the file, no write, and the open games as before. Two setups with one game identifier: `LedgersDoNotJoin` with `MultipleRoots` | one side chosen, or a game opened by a refusal |
| 8 | two files with the game, one of which does not fold, while the game is open: `GameInSeveralFiles` with both names, and the game stays open as it was. One file with the game that does not fold, while the game is closed: `GameDoesNotFold` with its refusals. Neither writes. A file that cannot be read, and one that cannot be decoded, each beside a good file of the received game: `GameReceived`, and the bad file is as before | a copy that repairs or doubles a file |
| 9 | each error of `create` and of `replace` during a receipt: the whole failure, the open games, the file, and the number of calls of `create` and `replace`. Then the same text again. An uncertain write is tried with the text in the file and without it, and where it is there, `added` is zero the second time | a received act called saved |
| 9 | the first write is held, and the test shows that the second call waits. Two receipts of one new game, a short copy first. A commit that waits for a receipt: `ViewOutOfDate`. A receipt that waits for a commit of another act: `LedgersDoNotJoin` | two calls that only happened to run in turn |
| 9 | an interruption while a receipt waits for the game's lock, while it waits for the store's, and before and after its write. The next call gets the right answer | a lock that stays, or a game left open |
| 10 | a closed game whose file has CRLF: exactly that text. The refusals of `openGame`, each for a closed game. An old text put back, and a read that fails in the second stage only: `SaveUnclear`, and the game is closed | a text from memory, or one in our own spelling |
| 11 | a received text with CRLF, a byte-order mark, several entry lines in another order and no last line end: the file is our spelling, byte for byte. A file with CRLF that gets nothing new is unchanged. One that gets more is replaced under its own name, after a comparison with its own spelling | the received bytes stored as they came |
| 12 | each answer and each refusal of the pure function. Program with another function in its place does what that one says: it creates under that name, it replaces, or it only compares | a decision made again in Program |

## Rules

AGENTS.md and the code skills hold. Existing test cases in `test/program` change where ruling 1 moves a refusal to the other channel, and only there. In the coordinator's trial, ruling 1 changed 27 of the 44 cases. Each case keeps its comparison of whole answers, and none is removed or made weaker. `GameReceived` joins the registration of `SavedKind` in `eslint.config.js`. Change no other existing test, apart from counts and the vocabulary inventory. If you find a fault elsewhere, describe it in the handoff and leave it. No line of a new or changed file in `src` is over 80 columns. Set the TSDoc minimums and the count of tagged errors to the exact numbers. In the TSDoc of each property that is a list or a number, say when it is empty or zero. Comments name no ruling and no task. Do not change `docs/`. Tests of Program stay out of CI.

## Done when

The tests pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete. The handoff lists, for each row above, the test and the assertion that meets it. It also names every check that failed at any point, with its count. The coordinator runs Lean, wider bounds of the search of one device, and random walks of two devices over the real Program. It plants faults, and it passes real games between two folders on the real disk, on the last version. It compares each file with the core alone, counts the games that it cannot use by reason, and gives the time of a receipt.

## Task review

Review `mycgo1bd-mev604` (2026-12-31) had seven findings, all major, all accepted. F1: ruling 6 and its row. F2: ruling 10 and its row. F3, F4 and F5: the search of two devices, now in its own task. F6: Rules. F7: the test table and ruling 12. The estimate for the build had passed the limit that was left, so the owner split the task on 2026-12-31.
