# R02b: opening a game and saving its acts

Task kind: new code in Domain and Features, and the first code in Program. The second half of step 4 of `docs/plans/2026-12-29-keeping-games-design.md`. Read that design, sections 5.1, 6.9, 8.10 and 11.3 of the event model, and `docs/proofs/Saves.lean`. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

Program lists the games in the folder, starts one, opens one, proposes an act and commits it. A tap is in the file at most once, whatever answer is lost and whenever the process is killed. No identifier names two acts. A view that got no answer sends the same request again, also after a restart, and gets the right answer. Nothing calls Program until R03.

## Input domain

The files are those of `GameFiles`. Two or more views of one game may send at the same time, and may repeat any call at any later time. An answer may be lost. The process may be killed at any moment. Another program may put back any text that the file once had, or remove the file. Two equal random identifiers are outside the domain. So is another program that writes acts of its own into a file.

## Rulings

All are settled. Rulings 1, 2 and 5 are the owner's, of 2026-12-31. The others are the coordinator's.

1. **Each proposal has an identifier of its own.** Program takes a new one from `RandomIds` for each proposal and each start, and the entry has it as its `device`. In `RandomIds` the member `opening` becomes `act`. In `propose-act.ts` and `scorer-record.ts` the parameter `opening` becomes `identifier`. The comments there and the comment of `DeviceId` say what it is now. Their behavior does not change.
2. **No tokens, and no name for an opening.** The entry shows whether an act is saved.
3. **A proposal** takes the game, the intent and the identifiers of the earlier proposals of the same tap, if any. If the game has an entry with one of them, the answer is that the tap is saved. Otherwise it is the answer of `proposeAct` in Features, unchanged.
4. **A commit** takes the game, the intent and the proposed entry. The first of these that applies is the answer.
   1. The game has this entry: saved.
   2. The game has another entry with this entry's whole identifier: `ProposalDiffers`.
   3. The entry's only parent is not the newest entry: `ViewOutOfDate`. Nothing was recorded.
   4. `proposeAct`, with the entry's own identifier, gives a question, a refusal or another entry: `ProposalDiffers`, with that answer.
   5. The file is replaced, and the act is saved.
5. **When a save fails.** After `GameFileUncertain`, `GameFileChanged` or `GameFileNotPlain` Program closes the game, and the answer is `SaveUnclear`. The same request again then opens the game from the file and gets the right answer. After `GameFileFailed` nothing was written. The same holds for `GameTextNotUnicode`, and for an entry that `encodeLedger` refuses. The answer is then `NotSaved` with that error, and the game stays open. When a file cannot be read while a game is opened, the answer is the read error.
6. **One after another.** Calls that name one game run one after another, and so do all starts and openings in the store. A game that is open already is given as it is. An interrupted call leaves no lock held, and a game whose write was interrupted is closed.
7. **A start** takes the new game's identifier, which the view got from Program before, and the setup. If a file has that game, the answer is that it is started. An illegal lineup is refused as `decideStart` does. If the file name is taken, the answer is `GameNameTaken`. An uncertain creation is `SaveUnclear`, and a failed one `NotSaved`.
8. **The file's name** has the visitors' team, the home team and the first eight letters or digits of the game's identifier, in lowercase, joined by hyphens, such as `det-bal-3f9a0c2e.jsonl`. Of a team's identifier only the ASCII letters and digits are kept. A part with nothing left is left out with its hyphen.
9. **The list** gives each file, in the order of `GameFiles`, with its game or the reason that it cannot be opened: the read error, the refusal of `decodeLedger`, the refusals of the fold, or the other files with the same game. Files that share a game are all listed with that reason, and none of them opens. A game whose setup the step refuses still folds, so it opens. Listing changes nothing. Opening a game that no file has is `GameNotFound`, and one in several files is `GameInSeveralFiles`.
10. **Program decides nothing.** What a proposal, a commit, a start, a failed save and a list answer are total functions in Features over plain records. Features never imports Format, so the list's function takes each file's decoded entries or its refusal. The names of refusals are in Domain. Program reads, calls these functions and writes.
11. **Program's state is a value.** The open games are plain data: the file's name, its text and its entries. Program is built over a `Ref` of them, so that a test can start from any state and read the next one.

## The proof and the search

`docs/proofs/Saves.lean` proves the two theorems for any number of events. Do not change it.

The search is a function in `test/program` that takes bounds and runs the real Program, over a `GameFiles` in memory that can fail. Its moves are those of the proof and of the input domain: a tap, a proposal made again, a request with each kind of failure, an answer lost, a request that arrives late, a kill before or after the write, a restart, and an old text put back. A kill after the write leaves the new text in the file and no open game. `proposeAct` may be passed in with a memory of its earlier answers, so that the search is fast enough.

- At each write it compares Program with the model of the proof. The entry was proposed. Its parent is the newest entry of the text that it replaces. That text is what the game held. When it was proposed, no earlier proposal of its tap was in the game.
- It also checks what the proof does not cover. "Saved" was in the file. An act answered with `ViewOutOfDate` is not in the file by that request. No save writes over another program's change. Every text folds. From every state, once nothing more goes wrong, each waiting tap ends in the file once. The only exception is an act that was in the file before an old text was put back.
- The committed test uses small bounds and takes at most 30 seconds on this Mac. Say its bounds, its number of states and its time in a comment. The coordinator runs wider bounds with the same function.
- The test also shows that the search finds each of these faults, planted through the functions that it passes in, or in a copy of the decision: one identifier for two proposals, no look at earlier proposals, no check of the newest entry, no check of the file, and an unclear save called saved.

## Other tests

The pure functions are tested in `test/features`, and the rest in `test/program`. Each answer is compared whole.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | two equal taps in a row have two identifiers, and both are recorded | one identifier for both |
| 3 | a tap proposed again, when the first of two earlier proposals is in the game, and when neither is | only the newest one looked up |
| 4 | each of the five answers. Then two at once: an entry in the game that is not the newest, and an old parent with an intent that would be refused | another order |
| 4 | an entry with another intent, and one with a saved identifier and other content | the view's entry trusted |
| 4, 5 | the same request after a restart, when the act was saved and when it was not | an answer from memory |
| 5 | each error of `replace` and a refusal of `encodeLedger`, with the open games before and after | a game left open after an unclear save |
| 5 | an undo takes back an act from before a restart | an undo that knows only the acts of one run |
| 6 | two commits at once on one game, and on two games. An interruption while the write is held | a lost act, or a lock that stays |
| 7 | the same start twice, and with a restart between: one file. An uncertain creation with the text there, and without it. A taken name | two games |
| 8 | teams with capitals, accents, spaces and slashes, and with nothing left | a path outside the folder |
| 9 | one file for each reason, and three files with one game, with good files between them | a bad file that stops the list |

## Rules

AGENTS.md and the code skills hold. These are the first files in `src/program`. If a gate does not know that folder, say so in the handoff and name the gate. Do not loosen it. A new vocabulary is registered in `eslint.config.js`. No line of a new file in `src` is over 80 columns. Set the TSDoc minimums and the count of tagged errors to the exact numbers, and say at each list when it is empty. Change no existing test, apart from those counts and the rename of ruling 1. Comments name no ruling and no task. Tests of Program stay out of CI.

## Done when

The tests pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete. The handoff lists, for each row above and each point of the search, the test and the assertion that meets it. The coordinator runs Lean and the wider search, plants faults, and plays real games through Program on the real disk. It compares each file with the core alone, counts the games that it cannot use, and gives the time of an act in a game of 512 entries, of a list of 100 games, and of a start among them.
