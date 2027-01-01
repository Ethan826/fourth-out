# R02b: opening a game and saving its acts

Task kind: new code in Domain and Features, and the first code in Program. The second half of step 4 of `docs/plans/2026-12-29-keeping-games-design.md`. Read that design, sections 5.1, 6.9, 8.10 and 11.3 of the event model, and `docs/proofs/Saves.lean`. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

Program lists the games in the folder, starts one, opens one, proposes an act and commits it. A tap is in the file at most once, whatever answer is lost and whenever the process is killed. No identifier names two acts. A view that got no answer sends the same request again, also after a restart, and gets the right answer. Nothing calls Program until R03.

## Input domain

The files are those of `GameFiles`. Two or more views of one game may send at the same time, and may repeat any call at any later time. An answer may be lost. The process may be killed at any moment. Another program may put back any text that the file once had, or remove the file, at any time but one: the moment between the last comparison of the bytes and the rename, which the design leaves out.

A view sends back what Program gave it, unchanged: the proposed entry, its intent and its game. When it proposes a tap again, it names every earlier proposal of that tap. Views are our own screens, and the proof relies on this.

Three things are outside the domain: two equal random identifiers, another program that writes acts of its own into a file, and a view that makes up an entry. For such a view the answers below still hold, and the two theorems do not.

## Rulings

All are settled. Rulings 1, 2 and 6 are the owner's, of 2026-12-31. The others are the coordinator's. Ruling 5 came from the task review.

1. **Each proposal has an identifier of its own.** Program takes a new one from `RandomIds` for each proposal and each start, and the entry has it as its `device`. A failure of `RandomIds` goes to the caller as it is, and nothing is changed. In `RandomIds` the member `opening` becomes `act`. In `propose-act.ts` and `scorer-record.ts` the parameter `opening` becomes `identifier`. The comments there and the comment of `DeviceId` say what it is now. Their behavior does not change. The rename also touches `src/runtime/identifiers.ts`, `test/runtime/identifiers.test.ts` and `test/runtime/fixed-ids.ts`.
2. **No tokens, and no name for an opening.** The entry shows whether an act is saved.
3. **A proposal** takes the game, the intent and the earlier identifiers of the same tap, if any. Each is a `DeviceId`, since no two proposals share one. If the game has an entry with one of them, the answer is `AlreadySaved` with that entry, under the condition of ruling 5. Otherwise it is the answer of `proposeAct` in Features, unchanged.
4. **A commit** takes the game, the intent and the proposed entry. The first of these that applies is the answer.
   1. The game has this entry: `ActSaved`, under the condition of ruling 5.
   2. The game has another entry with this entry's whole identifier: `IdentifierTaken`, with the game's entry.
   3. The entry has one parent, which is not the newest entry: `ViewOutOfDate`, with the current game. Nothing was recorded.
   4. `proposeAct`, with the entry's own identifier, gives a question, a refusal or another entry: `ProposalDiffers`, with that answer. An entry with no parent or with several always ends here.
   5. The file is replaced: `ActSaved`, with the current game.

   The newest entry is the head of the folded game. The lines of a file can be in another order.
5. **"Saved" is said only of the file.** Before an answer says that an act is saved or that a game is started, and no write was needed, Program reads the file. If its text is not the one that the game holds, or if it cannot be read, Program closes the game and answers `SaveUnclear`.
6. **When a save fails.** After `GameFileUncertain`, `GameFileChanged` or `GameFileNotPlain` Program closes the game, and the answer is `SaveUnclear`. The same request again then opens the game from the file and gets the right answer. After `GameFileFailed` nothing was written. The same holds for `GameTextNotUnicode`, and for an entry that `encodeLedger` refuses. The answer is then `NotSaved` with that error, and the game stays open.
7. **One after another.** Calls that name one game run one after another, and so do all starts and openings in the store. A call waits for its game first and for the store after that, so that two calls never wait for each other. A game that is open already is given as it is. An interrupted call leaves no lock held, and a game whose write was interrupted is closed.
8. **A start** takes the new game's identifier and the setup. The view gets the identifier from Program before, by a call of its own. If one file has that game, the answer is `GameStarted` with the game as it is, under the condition of ruling 5. If several have it, or if the one that has it does not fold, the answer is that of ruling 10 for opening it. A file that cannot be read or decoded does not stop a start, since one bad file must not stop every new game. An illegal lineup is refused as `decideStart` does. If the file name is taken, the answer is `GameNameTaken`. An uncertain creation is `SaveUnclear`, and a failed one `NotSaved`.
9. **The file's name** has the visitors' team, the home team and the game's identifier, in lowercase, joined by hyphens, such as `det-bal-3f9a0c2e.jsonl`. Of each only the ASCII letters and digits are kept, and of the game's identifier the first eight of those. Letters are filtered before they are put in lowercase. A part with nothing left is left out with its hyphen, and a name with no part is `game.jsonl`.
10. **The list and opening.** A file has a game when it decodes and its setup names that game, also when it does not fold. The list gives each file, in the order of `GameFiles`, with its game or the reason that it cannot be opened: the read error, the refusal of `decodeLedger`, the refusals of the fold, or the other files with the same game. Files that share a game are all listed with that reason, and none of them opens. A game whose setup the step refuses still folds, so it opens. Listing changes nothing, and a failure of `list` itself goes to the caller. Opening takes the game's identifier. Several files have it: `GameInSeveralFiles`, with their names. One has it and does not fold: `GameDoesNotFold`, with the refusals. None has it: `GameNotFound`, with each file that could not be read or decoded and the reason, since one of those may be the game.
11. **Program decides nothing.** What a proposal, a commit, a start, a failed save and a list answer are total functions in Features over plain records. Features never imports Format, so the list's function takes each file's decoded entries or its refusal. The names of refusals are in Domain. Program reads, calls these functions and writes.
12. **Program's state is a value.** The open games are plain data: the file's name, its text and its folded game. Program is built over a `Ref` of them, so that a test can start from any state and read the next one.

## The proof and the search

`docs/proofs/Saves.lean` proves the two theorems for any number of events. Do not change it.

The search is a function in `test/program` that takes bounds and runs the real Program, over a `GameFiles` in memory that can fail. Its moves are those of the proof and of the input domain: a tap, a proposal made again, a request with each kind of failure, an answer lost, a request that arrives late, a kill before or after the write, a restart, an old text put back, and the file removed and put back. A kill after the write leaves the new text in the file and no open game. `proposeAct` may be passed in with a memory of its earlier answers, so that the search is fast enough.

The search keeps its own record of taps and of the proposals that were given out, and reads Program's answers and the files only.

- At each write it compares Program with the model of the proof. The entry was proposed. Its parent is the newest entry of the text that it replaces. That text is what the game held. When it was proposed, no earlier proposal of its tap was in the game.
- It asserts both theorems by itself: no text that the file ever had records a tap twice, and no identifier names two acts in any two of those texts.
- It also checks what the proof does not cover. An act is in the file at the moment when the answer says so. A request that is answered with `ViewOutOfDate` writes nothing. No save writes over another program's change. Every text folds.
- From every state it puts a removed file back and lets nothing more go wrong. Each waiting tap then ends in the file once. The taps of the search are pitches that the game always accepts, so none of them ends in a question.
- The committed test uses small bounds and takes at most 30 seconds on this Mac. Say its bounds, its number of states and its time in a comment. The test sets its own timeout, with the reason. The coordinator runs wider bounds with the same function.
- The test also shows that the search finds faults. Each is planted through the functions that the search passes in, or in a copy of the decision. Each has to fail the assertion named here.

  | Fault | Fails |
  | --- | --- |
  | one identifier for all proposals of a run | an act called saved that is not in the file, since an equal act of another tap is |
  | no look at earlier proposals, or at the newest of them only | a tap twice in a text |
  | no check of the newest entry | a text that does not fold |
  | no check of the file before a write | a write over another program's change |
  | an unclear save called saved | an act called saved that is not in the file |
  | "saved" said without reading the file | the same |
  | an unclear answer that makes the view propose anew, without naming the earlier proposal | a tap twice in a text |

## Other tests

The pure functions are tested in `test/features`, and the rest in `test/program`. Each answer is compared whole.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | two equal taps, both proposed before either is saved, have two identifiers. The second is out of date, is proposed again, and both are recorded | one identifier for both, hidden by the counter |
| 1 | no random bytes: for a new game, a proposal and a start. Nothing is changed | a start without an identifier |
| 3 | a tap proposed again, when the first of two earlier proposals is in the game, and when neither is. The first writes nothing | only the newest one looked up |
| 4 | each of the five answers, and `ProposalDiffers` for a question, for a refusal, for no parent and for two parents | a part of the answer lost |
| 4 | two at once: an entry in the game that is not the newest. A taken identifier with an old parent. An old parent with an intent that would be refused | another order |
| 4 | an entry with another legal intent | the view's entry trusted |
| 4 | a file whose lines are in another order | the last line taken for the newest entry |
| 4, 6 | the same request after a restart, when the act was saved and when it was not. The number of writes, and the file | an answer from memory |
| 5 | an old text put back, and the file removed, while the game is open: the request for a saved act, the tap proposed again, and the start again. Then each of them once more | "saved" said of an act that is not there |
| 6 | each error of `replace`, and an entry that `encodeLedger` refuses. Each test compares the open games, the file and the number of calls with those before | a game left open after an unclear save |
| 6 | an undo takes back an act from before a restart | an undo that knows only the acts of one run |
| 7 | one game's write is held, and another game's commit ends first. Two commits at once on one game: one is saved, the other is out of date. Two equal starts at once | one lock for everything, or none |
| 7 | an interruption while a call waits, and while its write is held. The next call gets a right answer | a lock that stays |
| 8 | the same start twice, and with a restart between: one file, with its setup as it was. An uncertain creation with the text there, and without it, each sent again. A failed creation, an illegal lineup, a taken name | two games |
| 8 | a start beside a file that cannot be read | one bad file that stops every new game |
| 9 | the exact name for teams with capitals, with accents, with spaces, with slashes and with the Kelvin sign. Then with one team left out, and with both | a path outside the folder, or a sign that becomes a `k` |
| 10 | one file for each reason, one with several refusals of the fold, and three files with one game, one of which does not fold, with good files between them: the whole list in order | a bad file that stops the list |
| 10 | opening: each of the three refusals, a game whose setup the step refuses, and a failure of `list` | `GameNotFound` for a game that is there |

## Rules

AGENTS.md and the code skills hold. These are the first files in `src/program`. If a gate does not know that folder, say so in the handoff and name the gate. Do not loosen it. A new vocabulary is registered in `eslint.config.js` and in `test/support/vocabulary-inventory.ts`. No line of a new file in `src` is over 80 columns. Set the TSDoc minimums and the count of tagged errors to the exact numbers, and say at each list when it is empty. Change no existing test, apart from those counts, the inventory and the rename of ruling 1. Comments name no ruling and no task. Tests of Program stay out of CI.

## Done when

The tests pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete. The handoff lists, for each row above and each point of the search, the test and the assertion that meets it. The coordinator runs Lean and the wider search, plants faults, and plays real games through Program on the real disk. It does this on the last version. It compares each file with the core alone, counts the games that it cannot use by reason, and gives the time of an act in a game of 512 entries, of a list of 100 games, and of a start among them.

## Task review

Review `myc96hwg-n1c2gq` (2026-12-31) had seven findings, all major, all accepted. F1: ruling 5, which a search of a model confirmed. F2 and F3: Input domain, and the search. F4: rulings 8 and 10. F5: rulings 1, 3, 4, 8 and 9. F6: the search and the test table. F7: Rules.
