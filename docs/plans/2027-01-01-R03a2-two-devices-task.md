# R03a2: the search of two devices

Task kind: new tests. Nothing in `src` changes. The second part of R03 in `docs/plans/2026-12-29-keeping-games-design.md`. Read that design's section "What backs the claims about saving", the task of R03a (`docs/plans/2026-12-31-R03a-receive-task.md`), `docs/proofs/Saves.lean`, and `test/program/save-search.ts` with its helpers. Load the skills `effect-v4`, `readable-functional-code` and `gate-integrity`. If the search finds a fault in `src`, leave `src` alone and give the shortest path to it in the handoff. That is a good result, and the work is then complete.

## Task

A search over the real Program tries every order of moves, within bounds, on two devices that send each other copies of one game. It checks three claims after each move. No text has a tap twice. No identifier names two acts. Receiving loses no act that either copy had.

## Input domain

Two devices, each with its own files in memory, its own open games and its own Program. They share one game. Each tap belongs to one device and is a pitch, as in the search of one device. Every act is made by Program under the rules of saving. Acts written by hand, clicks, several games and two calls at the same time are outside this search. R03a's tests cover calls that wait for each other.

## Rulings

1. **Two starts.** No game is open at the start. In the first, both devices have the started game. In the second, one device has it and the other has never had a file. Random identifiers never repeat across the devices.
2. **The file's name** is the one that `gameFileName` gives, on both devices. So a game that is created again after a removal has the name of the removed file, and an old text is put back under that name.
3. **Moves.** Those of the search of one device, each on one device: propose, commit, restart, remove the file, and put back a text that this device's file had. A device that never had a file is offered only a receipt. A file is removed only where there is one, and the text that the file has now is not put back. Two moves are new.
   - *Send:* `handoffFile`. It writes nothing. When the file is exactly the text that Program holds, or that it has just opened, the answer is exactly that text. The text then joins the sent texts, and the game is held. When the file differs or is missing while the game is open, it fails with `SaveUnclear`, and the game is closed. With no file and no open game it fails with `GameNotFound`. A failed send adds nothing.
   - *Receive:* `receiveGame` with any sent text, on either device, at any later time and any number of times.
4. **Troubles.** A receipt that writes can have each trouble that a commit can have. These are each error of its own file call and a lost answer. An unclear write and a kill each come twice, before the text is in place and after. `create` and `replace` each fail with their own errors, and for `create` that includes a taken name. A trouble is tried only where the same move without a trouble would write. Each restart, each removal, each old text put back and each trouble uses one of the troubles in the bounds, which both devices share.
5. **The model.** For each device it keeps the file, the text that Program holds, every text that the file ever had, and whether there ever was a file. An entry in the model is a tap with its entry, so the same bytes from two taps are two acts. The model keeps the sent texts and the taps once for both devices. The state's key has every part that can change a later answer or a count.
6. **Every write is checked against the model.** A commit keeps its old rule. For a receipt that replaces a file, the file at the moment of the comparison is the text that Program held or had just read. Its entries are a beginning of the received entries, which are more, and the written text has exactly the received entries. When the file's entries are no beginning of the received ones, the message is "an act lost by receiving". For a receipt that creates a file, there was no file, and the written text has exactly the received entries. These checks run for each write, also when the answer is `SaveUnclear`, an interruption or lost.
7. **Every receipt has one expected result.** The model works it out from its lists of entries, without `decideReceive` and without `receive`. The *local* list is that of the held game. With no held game it is that of the file, and with no file either it is none. The search compares the whole answer in its channel, the file, the held game and the number of writes. A write is a text that was put in place, so a refused `replace` is none.

   | Local list and received list | No trouble | File and held game after |
   | --- | --- | --- |
   | no local list | `GameReceived`, `added` is the number of all entries | both are the received text |
   | the local one is a beginning of the received one, which has more, and the file is the local text | `GameReceived`, `added` is the difference | both are the received text |
   | the received one is a beginning of the local one or equal to it, and the file is the local text | `GameReceived`, `added` is zero, no write | the file is as before, and the game is held |
   | one is a beginning of the other, and the file is not the local text | `SaveUnclear` | the file is as before, and the game is closed |
   | neither is a beginning of the other | `LedgersDoNotJoin`, no write | both are as before, also when the file is not the local text |

   With a trouble, the answer is the one that R03a's ruling 9 gives for it. The file has the received text if the text was put in place, and otherwise it is as before. After `SaveUnclear` or a kill the game is closed, and after `NotSaved` or `GameNameTaken` it is as before. A lost answer is checked before it is lost. `GameReceived.game` is the folded received text, or the local game when nothing is new.

   After `GameReceived` the file also has every entry that it had before the call and every entry of the received text. This is checked before the rest of the answer, and its message is "an act lost by receiving".
8. **The older claims hold for both devices together.** No text has a tap twice, and no identifier names two acts, over every text that either file ever had. After `ActSaved` and `AlreadySaved` the file of that device has the act at that moment, also when the view then loses the answer.
9. **Recovery from every state.** A removed file is first put back. A device that never had a file gets no tap until it has received the game. Then nothing more goes wrong, and each waiting tap ends exactly once in the file of its own device. Also, after each receipt that ends in `SaveUnclear` or a kill, the same text is sent again at once with no trouble. Its result is the one of the table above. Like a recovery, this is a check on the side, outside the counts of states and transitions.
10. **Bounds:** at least seven moves, two taps in all, two proposals for each tap and one trouble, the same for both starts. The two runs together take at most 30 s alone on this Mac. Use wider bounds if they fit. A transition is one move tried from one state, also when it changes nothing or leads to a known state. A move with a trouble is a transition of its own. The test asserts each run's exact numbers of states and transitions. A comment gives them with the bounds and the measured time.
11. **The search shows what it reached.** For each start the test asserts the exact number of each of these.
    - Transitions in which a receipt put a file in place by `create`, and those by `replace`, whatever the answer was.
    - Transitions with `GameReceived` and no write, and those with `LedgersDoNotJoin`.
    - Receipts sent again after `SaveUnclear` or a kill that gave `GameReceived`: those with `added` zero, and those with more.
    - Commits of B that put an act in its file, whatever the answer was.

    None is zero, apart from forks in the second start, which need eight moves.
12. **Planted faults.** Each fault under "Planted faults" is found by the whole search, and it fails on its short path with the same message. With its fault, each path fails at its last move and not before. Without it, the path passes, and its last answer is `LedgersDoNotJoin`, `GameReceived` with `added` zero, `SaveUnclear`, `SaveUnclear`, `SaveUnclear` and `ActSaved`, in the order of the table. In the third path without its fault, `replace` is called and refused, the file stays missing and the game is closed. The first two faults come in through the parameter `planReceive` of `makeGameProgram`, the next two through the files in memory, and the last through the source of identifiers. The two in the files act only while a game is received. In a commit or a recovery they would stop the search earlier, for another reason.
13. **The search of one device** keeps its bounds, its 3,157 states, its 20,992 transitions and its eight faults. Share its helpers where they fit. A helper that changes for two devices must leave those numbers as they are.

## Planted faults

A is the device that has the game in both starts, and B is the other. Every path begins with the game on both. "Saves" is a proposal and its commit.

| Fault | Short path | Message |
| --- | --- | --- |
| on a fork, the file is replaced with the received copy and the answer is `GameReceived` | A saves, B saves, A sends, B receives | an act lost by receiving |
| a received copy with fewer entries replaces the file | B sends, A saves, A receives. The copy is no fork | an act lost by receiving |
| a replacement that does not compare the file | A proposes, A's file is removed, B saves, B sends, A receives | a write over another program's change |
| "nothing new" without reading the file | A saves, A sends, A's old text is put back, A receives | an act lost by receiving |
| the same fault | A saves, A sends, A's file is removed, A receives | an act lost by receiving |
| each device counts its own identifiers, so both make the same ones | A saves, B saves. The two files are then equal, byte for byte | one identifier names two acts |

The fourth fault has two paths, since an old text and a missing file are different cases. The whole search stops at the first path that it meets, so both are also tried alone. The coordinator ran all six paths on the real Program on 2027-01-01. Each passed without its fault. A check of the entries alone caught the first five. It missed the last, which needs the tap of each entry.

## Tests

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1, 10 | both starts: the exact numbers of states and transitions | a search that stops early |
| 3, 4, 11 | each count of ruling 11, exact | a search that never receives, never creates or never forks |
| 4, 7 | a receipt that creates and one that replaces, each with each of its troubles: the whole answer, the file, the held game and the writes | a trouble that is never tried, or the right tag with another payload, file or held game |
| 7 | A saves, A's old text is put back, B saves, B sends, A receives: `LedgersDoNotJoin`, and A's file and held game are as before | a fork judged by the file in place of the held game |
| 3 | a send of an unchanged file, over an old text that was put back, and twice over a removed file: the whole answer, no write and the held game | a send that gives an older copy |
| 8 | on each device, `ActSaved` and `AlreadySaved` with the act in the file, and an `ActSaved` whose answer is lost | an act called saved on the second device only by its answer |
| 6, 7, 8, 12 | each planted fault: found by the search, with its message | an assertion that cannot fail |
| 12 | each of the six short paths: its message at the last move with the fault, and its last answer without it | a path that fails for another reason |
| 9, 11 | A sends, B's creation is unclear, B receives the text again with `added` zero, B saves, B sends, and A receives with `added` one | a device that began empty and never records |
| 9 | B's creation is unclear before the text is in place, and B receives the text again with `added` one, the setup | a creation that was never there called done |
| 9 | A proposes, and A's file is removed. Recovery puts the file back, and A's file then has that tap once | a recovery that settles nothing |
| 13 | the older search: 3,157 states, 20,992 transitions and its eight faults | an older check made weaker by sharing |

## Rules

AGENTS.md and the code skills hold. Change only files in `test/program`, and a count or an inventory that a new file there makes wrong. No existing test is removed or made weaker. A test on the default timeout takes at most 1,250 ms alone. That holds for each search with a planted fault too. A slower one sets its own timeout, with a comment that gives its measured time and why it needs the whole search. The search is deterministic and uses no clock and no randomness. Comments name no ruling and no task. Do not change `docs/`. Tests of Program stay out of CI.

## Done when

The tests pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete. The handoff lists, for each row of the test table, the test and the assertion that meets it. It names each helper of the older search that changed, and the planted fault that shows its assertion still fails. It gives the bounds, the numbers of ruling 11 and the time of each run, and names every check that failed at any point, with its count. The coordinator then runs wider bounds and plants more faults, in Program and in the search itself, on the last version.

## Task review

Review `myck3dey-mm9k6a` (2027-01-01) had seven findings, five major and two minor, all accepted. F1: ruling 7 and its rows. F2: rulings 3 and 8 and their rows. F3: rulings 1, 3, 4, 10 and 11. F4: ruling 5 and the last planted fault. F5: ruling 12, its row and "Done when". F6: ruling 9 and its rows. F7: Rules.
