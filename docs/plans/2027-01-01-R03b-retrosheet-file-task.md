# R03b: the Retrosheet file and the command

Task kind: new code in Domain, Features, Program, Runtime and Facade. The third part of R03 in `docs/plans/2026-12-29-keeping-games-design.md`. Read that design and sections 8.5, 11.2 and 11.5 of the event model. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

Program gives a saved game as a Retrosheet event file. A game that is not over, or one with an event that Retrosheet cannot express, gives a file that is marked as partial. A command, `bun run games`, lists the games in a folder, receives a handoff file, and writes handoff and Retrosheet files. The crash tests are the next task.

## Input domain

Any game that Program can open, at any point: with no event yet, in the middle of an at-bat, between innings, over, or called. The team identifiers are any nonempty text. Arguments of the command are any text, and files it is given can hold any bytes.

## Rulings

Rulings 3 to 6 and 9 are the owner's choices. The others are the coordinator's.

1. **The call** is `retrosheetFile(game, { date, number })`, with the two types of `ExportHeader`. The record's identifier is the home team's identifier as it is in the setup, then the date as eight digits, then the number: `BAL201404010`. It takes the game's lock, opens the game and compares its file as `handoffFile` does, and fails as that call does. It writes nothing.
2. **The answer** is `RetrosheetFile`: the text, the file name of ruling 5, `status`, and `leftOut`, every omission with its event, its reason and the whole event. `status` is `Whole` or `Partial`. A `Partial` one says whether the game is over, how many events that change the game are missing, and where the file stops: the inning, the half and the outs. The refusals of `projectForExport` and `encodeEventFile` stay as they are and are failures of the call. In that case there is no file. So a game that opens can still be refused: when replay refuses it, or when the writer has no spelling for a text in it, such as a comma in a team's identifier or a line break in a name or a comment. A comment that the projection leaves out is different. It is in `leftOut`, and the file is written.
3. **Partial** means that the game is not over, or that the export is `exportIncomplete`. A game is over when its status after the last event is `gameEnded`, for any reason. The name of the kind of export does not decide it, since a game that stops between two at-bats is `exportComplete` today.
4. **A called game is over.** Its file is `Whole` when nothing but the call or a comment is left out. Retrosheet has no record for the call, and the design keeps such an export complete. The call and the comments are still in `leftOut`.
5. **The name** is the record's identifier without the characters that are not ASCII letters or digits, then `-partial` for a partial file, then `.txt`: `BAL201404010.txt`, `BAL201404010-partial.txt`.
6. **The comment.** A partial file ends with one `com` record after all others. Its text has the first sentence, then those of the other two that hold, then the last:
   - `fourth-out: partial game.`
   - `The game is not over.`
   - `1 event is left out.` or `7 events are left out.` This counts the omissions for which `changesState` in `src/features/export.ts` is true, so a call and a comment never count.
   - `The file stops in the bottom of inning 5 with 1 out.` The half is `top` or `bottom`, and the outs are `0 outs`, `1 out` or `2 outs`.
   The file stops at the state before the first omitted event for which `changesState` is true, or at the state after the last event when there is none. Pitches that are already on an `NP` line are written, so an open at-bat can stop after some of its pitches. A call after the place where the export stopped still makes the game over. A `Whole` file has no such record. The scorer's own comments are never changed.
7. **Who decides.** One total function in Features takes the game and the header. It calls `projectForExport` and gives the records to write, with the comment as a record, and the answer without its text. Program encodes the records. Neither `projectForExport` nor the meaning of `exportComplete` changes.
8. **One function** in Program, `withGames(folder, use)`, builds the services for a folder on the real disk, runs `use` with the Program value and frees the lock when it ends, also on a failure or an interruption. The command uses it, and the server of the next step will. Its failures include those of the lock. A second caller fails before its `use` starts.
9. **The command** has four forms. Each takes `--folder <path>`, which is `~/fourth-out/games` when it is not given.

   | Form | Does |
   | --- | --- |
   | `bun run games list` | one line for each file, in store order: the name, then the teams, then `inning 5, bottom, 1 out` or `over`, or the name of the refusal. A game that folds and that replay refuses shows `cannot be replayed`. An empty folder gives `No games.` |
   | `bun run games receive <path>` | receives that handoff file and prints the game's file name and the number of new entries |
   | `bun run games handoff <file> [--to <path>]` | writes the handoff text |
   | `bun run games retrosheet <file> --date 2014-04-01 [--number 0] [--to <path>]` | writes the Retrosheet file. For a partial one it prints that the file is partial, and the three facts of ruling 2. For any file it prints each omitted event with its kind and its reason |

   - `<file>` is the exact name of a row of `listGames`, with its case. No such row is the refusal `NoSuchGameFile`, with the name. A row with a refusal gives that refusal. Otherwise the game's identifier goes to Program.
   - The state of play in the list comes from Features, by replay.
   - Without `--to` a file goes into the current folder, under the game's file name or the name of ruling 5. With `--to` the path is used as given. A partial file whose path lacks `partial` is written there, with its comment and the printed warning.
   - A destination directly in the folder of the games is refused with `DestinationInGameFolder`, and nothing is written. The next start could delete it or fail on it. The two folders are compared after links are resolved. Its subfolders are allowed.
10. **Files outside the folder** go through a Domain service, `TextFiles`, with `read(path)` and `create(path, text)`. It has one implementation on disk and one in memory.
   - Reading follows links, takes plain files only and is strict UTF-8.
   - Creating takes the steps of `createOnDisk`, whose name type may widen for it: a temporary file in the same folder, a flush, a link to the name, a flush of the folder. Anything that has the name is left as it is, a dangling link included. A missing parent folder, a path that ends in `/` and a text with half of a surrogate pair are refused before a file is made.
   - A failure before the link leaves no file under the name. A failed link for another reason than a taken name, or a failed flush of the folder, is uncertain. A failure to close or to remove the temporary file is logged and does not change the answer, as today.
   - Each failure has a name of its own and the path as given. There is one for a taken name, a missing file or parent, an entry of another kind than a plain file, bytes or text that are not Unicode, a failed call and an uncertain result. The last two also have a detail.
11. **Output.** Results go to standard output. Refusals, the partial warning and the four forms after wrong arguments go to standard error. The exit code is 0 for success, 1 for a refusal and 2 for wrong arguments. A partial file is a success. A refusal is its name, then a line for each field. A nested refusal is indented under its field. Text from a file, a name or a path is printed with each control character as `\u` and four digits, so that it stays on one line. No stack trace is printed for a typed failure.
12. **Arguments** are read by `parseArgs` of `node:util`, in strict mode, and then checked for the form. These are wrong arguments: an unknown option, an option of another form, an option given twice or without a value, a missing or extra word, a date that is not exactly `YYYY-MM-DD` with a real day from the year 1000 on, and a number other than `0`, `1` or `2` in one digit. A word that begins with `-` comes after `--`. Wrong arguments are found before any file or folder is touched.
13. **Where the code goes.** The command is in `src/facade/games/` and imports no Runtime. Turning arguments into a request, and an answer into lines, are pure functions there. A file that only starts the process holds the rest. Program gives it the `TextFiles` on disk and the home folder, which come from Runtime. The table of layers does not change.

## Tests

Pure functions are tested in `test/features` and `test/facade`, and the rest in `test/program` and `test/runtime`. Each answer is compared whole. An expected text is written out in the test and never built by the code under test.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | the whole text of a short finished game, for number 0, 1 and 2, with a month and a day of one digit. A team identifier in lower case stays so in the record | a changed identifier, or a date without its zeros |
| 1 | the file changed under an open game: `SaveUnclear`, and the game is closed. Each refusal of `openGame`, with the game closed. A call waits for the game's lock, and keeps it while the comparison is held up. No call writes, whether it succeeds or fails | text from memory, or a lock let go between the two stages |
| 2 | a game with a replay refusal and one whose setup is refused: the whole failures. A comma in the home team's identifier, and a line break in a player's name and in a comment: the writer's whole refusals | a file with a hole, or a failure in a wrapper |
| 3 | a game that stops between two at-bats: its projection is `exportComplete`, and the answer is `Partial` with no events missing | `exportComplete` taken for "over" |
| 3 | a game that is over, has a play that cannot be written, and later a comment and a call: `Partial`, over, with the count of the events that change the game | "over" taken for whole, or every omission counted |
| 3 | no event at all: the whole answer, top of inning 1, 0 outs, and the last line | a wrong place that still succeeds |
| 3, 4 | games that end at the close of a half, on a walk-off and by a call: the three whole answers, `Whole`, with no comment of ours. The called one has its call in `leftOut`. A finished game with a comment between a third strike and its strikeout is `Whole`, with the comment in `leftOut` | a call or a comment that marks the file |
| 5 | both names. An identifier with `/`, `..`, a space, a dash and a letter outside ASCII. One with no usable character gives the date and number alone | a path in a name |
| 6 | the exact last line for: not over; one event left out; several; both; each half; 0, 1 and 2 outs. An omitted play after which the inning, the half and the outs all change. An at-bat that is cut after a substitution put its first pitches on an `NP` line. A game cut right after the third out of a half stops in the next half with 0 outs | the state after the lost events |
| 6 | a scorer's comment equal to ours, with a play after it, stays where it is and keeps its source. Our comment is last and has no source | a mark found by its text |
| 7 | Program with another function in its place passes on what that one gives: its records as text, its name and status, and its omissions. That function is not called when the comparison fails | a decision made again in Program |
| 8 | the folder can be opened again after success, a failure and an interruption of `use`. While one holds it, a second fails with `FolderInUse` and its `use` never starts. A third fails until the first ends | a lock that stays, or one that is let go early |
| 9 | each form on a folder in memory: every printed line and every file. `list` on a store that gives its names out of order: a game in play, a finished one, one that replay refuses, one that does not decode and two files of one game | a bad file that hides the others |
| 9 | `<file>` with another case, with no such row, with a row that does not decode, and with one of two files of a game: the whole refusals | a game chosen by a near name |
| 9 | `receive` of a new game, a newer copy, an older one and a cut file: the lines and the exit code of each. The folder's bytes are compared before and after, and the writes are counted. A file that is not UTF-8 never reaches Program | a refusal with code 0 |
| 9 | `--to` with a partial file and a plain path: the exact path, the bytes, both outputs and code 0. A `Whole` file with omissions prints them | a silent partial file |
| 9 | a destination in the games' folder, given directly, through a link, and by leaving out `--to` there: the refusal, and no new file. One in a subfolder is written | an export that the next start deletes |
| 10 | on disk: a name that exists as a file, a folder, a link and a dangling link is left as it is. Each failing step of a creation, by its stage: the whole failure, and what has the name. At the moment of the link the temporary file is whole. A missing parent, a path ending in `/`, half a surrogate pair. Reading a missing file, a folder, a link to a file, and bytes that are not UTF-8 | a file written in place |
| 11 | a refusal inside a refusal, and a name with a line break: the exact lines | a name that makes a second line |
| 11, 12 | each kind of wrong argument of ruling 12 alone: code 2, the four forms on standard error, and no call to a file or a folder. 29 February in a leap year and in another | a folder made by a typing error |
| 11 | the real command, started as a process with a home folder of its own: each form once, a wrong argument and a refusal, with the exit code and both outputs | code that only the tests call |

## Rules

AGENTS.md and the code skills hold. Run no checks and no tests: GitHub runs them after the handoff. That does not make the work incomplete. Change no existing test, apart from counts, inventories and the test of the layer table. New vocabularies are registered in `eslint.config.js` and in `test/support/vocabulary-inventory.ts`. Every test on a disk makes a folder of its own and removes it, and none uses the user's home. Tests on a disk, the real command included, go under `test/runtime` or `test/program`, which GitHub also runs on a Mac. A Node call that is new here is declared in a `.d.ts` beside its use. No package is added. No line of a new or changed file in `src` is over 80 columns. Set the TSDoc minimums and the count of tagged errors to the exact numbers. In the TSDoc of each property that is a list or a number, say when it is empty or zero. Comments name no ruling and no task. Do not change `docs/`. If you find a fault elsewhere, describe it in the handoff and leave it.

## Done when

`verify.yml` and `timing.yml` pass on GitHub for the tree of the handoff. The handoff lists, for each row above, the test and the assertion that meets it, and says that no check was run. The coordinator plants the faults of its plan on GitHub, and times the tests outside the core there with `bun run test:slow`.

The coordinator also runs real games on GitHub, with files of Retrosheet's 2010 and 2023 seasons and a fixed seed. Each game is exported whole and with its ledger cut after a number of acts, the setup alone included. For each, the core's own projection and writer on the same cut ledger give the expected text. The public text must equal it, plus our last line when the file is partial. Chadwick's `cwevent` must then give the same rows for both texts. The report has the numbers of games and cuts, and every one that was refused, skipped or different, by reason.

## Task review

Review `mydhxjsp-g3b3nd` (2027-01-01) had ten findings, eight major and two minor, all accepted. F1: ruling 2, and a sentence of the storage design that promised a file for every game. F2: ruling 6. F3 and F4: ruling 9. F5: rulings 9, 11 and 12. F6: rulings 10 and 13. F7: the test table. F8 and F10: "Done when". F9: "Rules" and ruling 13. The refusal of a destination in the games' folder is new since the owner approved the task.

**Changed on 2027-01-01, after the build (owner).** Rulings 3 and 6 used `changesState` and `exportIncomplete`. That was wrong. A foul with two strikes leaves the state as it is, so its loss had no mark and was not counted. An omitted event now counts when it is neither a comment nor the call of the game. A file is partial when the game is not over or when one event counts, and it stops before the first of those. The command prints `Events left out`.
