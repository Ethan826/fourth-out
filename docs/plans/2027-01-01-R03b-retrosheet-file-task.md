# R03b: the Retrosheet file and the command

Task kind: new code in Domain, Features, Program, Runtime and Facade. The third part of R03 in `docs/plans/2026-12-29-keeping-games-design.md`. Read that design and sections 8.5, 11.2 and 11.5 of the event model. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

Program gives a saved game as a Retrosheet event file. A game that is not over, or one with an event that Retrosheet cannot express, gives a file that is marked as partial. A command, `bun run games`, lists the games in a folder, receives a handoff file, and writes handoff and Retrosheet files. The crash tests are the next task.

## Input domain

Any game that Program can open, at any point: with no event yet, in the middle of an at-bat, between innings, over, or called. The team identifiers are any nonempty text. Arguments of the command are any text, and files it is given can hold any bytes.

## Rulings

Rulings 3 to 6 and 9 are the owner's choices. The others are the coordinator's.

1. **The call** is `retrosheetFile(game, { date, number })`, with the two types of `ExportHeader`. The record's identifier is the home team's identifier as it is in the setup, then the date as eight digits, then the number: `BAL201404010`. It takes the game's lock, opens the game and compares its file as `handoffFile` does, and fails as that call does. It writes nothing.
2. **The answer** is `RetrosheetFile`: the text, the file name of ruling 5, `status`, and `leftOut`, every omission with its event, its reason and the whole event. `status` is `Whole` or `Partial`. A `Partial` one says whether the game is over, how many events that change the game are missing, and where the file stops: the inning, the half and the outs. The refusals of `projectForExport` and `encodeEventFile` are failures, unchanged.
3. **Partial** means that the game is not over, or that the export is `exportIncomplete`. A game is over when its status after the last event is `gameEnded`, for any reason. The name of the kind of export does not decide it, since a game that stops between two at-bats is `exportComplete` today.
4. **A called game is over.** Its file is `Whole` when nothing but the call or a comment is left out. Retrosheet has no record for the call, and the design keeps such an export complete. The call and the comments are still in `leftOut`.
5. **The name** is the record's identifier without the characters that are not ASCII letters or digits, then `-partial` for a partial file, then `.txt`: `BAL201404010.txt`, `BAL201404010-partial.txt`.
6. **The comment.** A partial file ends with one `com` record after all others. Its text has the first sentence, then those of the other two that hold, then the last:
   - `fourth-out: partial game.`
   - `The game is not over.`
   - `1 event is left out.` or `7 events are left out.` This counts the omissions that change the game.
   - `The file stops in the bottom of inning 5 with 1 out.` The half is `top` or `bottom`, and the outs are `0 outs`, `1 out` or `2 outs`.
   The file stops at the state before the first omitted event that changes the game, or at the state after the last event when there is none. A `Whole` file has no such record. The scorer's own comments are never changed.
7. **Who decides.** One total function in Features takes the game and the header. It calls `projectForExport` and gives the records to write, with the comment as a record, and the answer without its text. Program encodes the records. Neither `projectForExport` nor the meaning of `exportComplete` changes.
8. **One function** in Program, `withGames(folder, use)`, builds the services for a folder on the real disk, runs `use` with the Program value and frees the lock when it ends, also on a failure or an interruption. The command uses it, and the server of the next step will. Its failures include those of the lock.
9. **The command** has four forms. `<file>` names a game by its file in the folder, as `list` prints it. `--folder` holds for each and is `~/fourth-out/games` when it is not given.

   | Form | Does |
   | --- | --- |
   | `bun run games list` | one line for each file, in store order: the name, then the teams and the state of play, or the reason why it does not open. An empty folder gives `No games.` |
   | `bun run games receive <path>` | receives that handoff file and prints the number of new entries |
   | `bun run games handoff <file> [--to <path>]` | writes the handoff text |
   | `bun run games retrosheet <file> --date 2014-04-01 [--number 0] [--to <path>]` | writes the Retrosheet file. For a partial one it prints that the file is partial, and the three facts of ruling 2. For any file it prints each omitted event with its reason |

   Without `--to` a file goes into the current folder, under the game's file name or the name of ruling 5. With `--to` the path is used as given, and a partial file whose path lacks `partial` is written there, with its comment and the printed warning.
10. **Files outside the folder** go through a Domain service, `TextFiles`, with `read(path)` and `create(path, text)`, and with implementations on disk and in memory. Reading is strict UTF-8. Creating never writes over anything that has the name. The file appears whole or not at all, by the steps of `createOnDisk`, whose name type may widen for it. Its failures are named and hold the path: the name exists, the file is missing, it is not text, it failed, and it is uncertain.
11. **Output.** Results go to standard output, and refusals and the partial warning to standard error. The exit code is 0 for success, 1 for a refusal and 2 for wrong arguments, which print the four forms. A partial file is a success. Each refusal is printed as one or more plain lines with its name and its fields. No stack trace is printed for a typed failure.
12. **Arguments** are read by `parseArgs` of `node:util`, in strict mode. An unknown option, a missing or extra word, a date that is not in the calendar and a number other than 0, 1 or 2 are wrong arguments. They are found before the folder is opened, so nothing is created.
13. **Where the code goes.** The command is in `src/facade/games/` and imports no Runtime. Turning arguments into a request, and an answer into lines, are pure functions there. A file that only starts the process holds the rest. The folder of the current user comes from Runtime.

## Tests

Pure functions are tested in `test/features` and `test/facade`, and the rest in `test/program` and `test/runtime`. Each answer is compared whole. An expected text is written out in the test and never built by the code under test.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | the whole text of a short finished game, with its identifier, its date and number 0, 1 and 2. A team identifier in lower case stays so in the record | a changed identifier |
| 1 | the file changed under an open game: `SaveUnclear`, and the game is closed. Each refusal of `openGame`. A call waits while another holds the game's lock. No call writes | text from memory |
| 2 | a game with a replay refusal and one whose setup is refused: the whole failures. A player's name with a line break: the writer's whole refusal | a file with a hole |
| 3 | a game that stops between two at-bats, whose export is `exportComplete`: `Partial` with no events missing | `exportComplete` taken for "over" |
| 3 | a game that is over and has a play that cannot be written: `Partial`, over, with the count of the events from there on | "over" taken for whole |
| 3 | no event at all: `Partial`, top of inning 1, 0 outs | a failure on an empty list |
| 3, 4 | games that end at the close of a half, on a walk-off and by a call: `Whole`, with no comment. The called one has its call in `leftOut`. So does a finished game with a comment that could not be written | a call that marks the file |
| 5 | both names. An identifier with `/`, `..`, a space and a letter outside ASCII. One with no usable character gives the date and number alone | a path in a name |
| 6 | the exact last line for: not over; one event left out; several; both; each half; 0, 1 and 2 outs. A game in the middle of an at-bat stops at the state before its first pitch. The third out of a half stops in the next half with 0 outs | the state after the lost events |
| 6 | a scorer's comment equal to ours stays where it is and is no mark | a mark found by its text |
| 7 | Program with another function in its place writes that one's records and name | a decision made again in Program |
| 8 | the folder can be opened again after success, a failure and an interruption of `use`. Two at once: the second fails with `FolderInUse` | a lock that stays |
| 9 | each form on a folder in memory: every printed line and every file. `list` with a good game, a finished one, one that does not decode and two files of one game | a bad file that hides the others |
| 9 | `receive` of a new game, an older copy and a cut file: the lines, the exit code, and the folder as the receipt leaves it | a refusal with code 0 |
| 9 | `--to` with a partial file and a plain path | a silent partial file |
| 10 | on disk: a name that exists as a file, a link or a folder is left as it is. Each failing step of a creation leaves no file under the name, or reports that it is uncertain. Bytes that are not UTF-8 | a file written in place |
| 11, 12 | each wrong argument: code 2, the four forms, and no folder made. 29 February in a leap year and in another | a folder made by a typing error |
| 11 | the real command, started as a process on a new folder: each form once, with its exit code and its two outputs | code that only the tests call |

## Rules

AGENTS.md and the code skills hold. Run no checks and no tests: GitHub runs them after the handoff. That does not make the work incomplete. Change no existing test, apart from counts, inventories and the test of the layer table. New vocabularies are registered in `eslint.config.js`. A Node call that is new here is declared in a `.d.ts` beside its use. No package is added. No line of a new or changed file in `src` is over 80 columns. Set the TSDoc minimums and the count of tagged errors to the exact numbers. In the TSDoc of each property that is a list or a number, say when it is empty or zero. Comments name no ruling and no task. Do not change `docs/`. If you find a fault elsewhere, describe it in the handoff and leave it.

## Done when

`verify.yml` and `timing.yml` pass on GitHub for the tree of the handoff. The handoff lists, for each row above, the test and the assertion that meets it, and says that no check was run. The coordinator plants the faults of its plan on GitHub. It also exports real games there, each whole and cut at random points, and gives them to Chadwick's `cwevent`. The rows must equal those of the same game's own export up to the cut.
