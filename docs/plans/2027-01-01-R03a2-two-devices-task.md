# R03a2: the search of two devices

Task kind: new tests. Nothing in `src` changes. The second part of R03 in `docs/plans/2026-12-29-keeping-games-design.md`. Read that design's section "What backs the claims about saving", the task of R03a (`docs/plans/2026-12-31-R03a-receive-task.md`), `docs/proofs/Saves.lean`, and `test/program/save-search.ts` with its helpers. Load the skills `effect-v4`, `readable-functional-code` and `gate-integrity`. If the search finds a fault in `src`, leave `src` alone and give the shortest path to it in the handoff. That is a good result, and the work is then complete.

## Task

A search over the real Program tries every order of moves, within bounds, on two devices that send each other copies of one game. It checks three claims after each move. No text has a tap twice. No identifier names two acts. Receiving loses no act that either copy had.

## Input domain

Two devices, each with its own files in memory, its own open games and its own Program. They share one game. Each tap belongs to one device and is a pitch, as in the search of one device. Every act is made by Program under the rules of saving. Acts written by hand, clicks, several games and two calls at the same time are outside this search. R03a's tests cover calls that wait for each other.

## Rulings

1. **Two starts.** In the first, both devices have the started game. In the second, one device has it and the other has never had a file. Random identifiers never repeat across the devices.
2. **The file's name** is the one that `gameFileName` gives, on both devices. So a game that is created again after a removal has the name of the removed file, and an old text is put back under that name.
3. **Moves.** Those of the search of one device, each on one device: propose, commit, restart, remove the file, and put back a text that this device's file had. Two are new.
   - *Send:* `handoffFile`. When it succeeds, its text joins the sent texts. When it fails, nothing is sent.
   - *Receive:* `receiveGame` with any sent text, on either device, at any later time and any number of times.
4. **Troubles.** A receipt that writes can have each trouble that a commit can have. These are each error of its own file call and a lost answer. An unclear write and a kill each come twice, before the text is in place and after. `create` and `replace` each fail with their own errors, and for `create` that includes a taken name. A trouble is tried only where the call writes.
5. **The model.** For each device it keeps the file, the text that Program holds, every text that the file ever had, and whether there ever was a file. A text stands for its list of entries. The model keeps the sent texts and the taps once for both devices. The state's key has every part that can change a later answer.
6. **Every write is checked against the model.** A commit keeps its old rule. For a receipt that replaces a file, the file at the moment of the comparison is the text that Program held or had just read. Its entries are a beginning of the received entries, which are more, and the written text has exactly the received entries. When the file's entries are no beginning of the received ones, the message is "an act lost by receiving". For a receipt that creates a file, there was no file, and the written text has exactly the received entries. These checks run for each write, also when the answer is `SaveUnclear`, an interruption or lost.
7. **Every answer is checked,** in its channel, and so is the game that Program then holds.
   - `GameReceived`: the file has every entry that it had before the call and every entry of the received text. This is checked first, and its message is "an act lost by receiving". `added` is the number of entries in the file after the call, less the number before it. A missing file counts as zero. Without a write, the file is also the text that Program holds.
   - `LedgersDoNotJoin`: neither text is a beginning of the other. The file and the held game are as before.
   - `SaveUnclear` and a kill: the game is closed. `NotSaved` and `GameNameTaken`: the file and the held game are as before.
   - Any other answer to a receipt fails the search.
8. **The two theorems** hold over every text that either file ever had, taken together. The older assertions hold for each device.
9. **Recovery from every state.** A removed file is first put back. A device that never had a file gets no tap until it has received the game. Then nothing more goes wrong, and each waiting tap ends exactly once in the file of its own device.
10. **Bounds:** at least seven moves, two taps in all, two proposals for each tap and one trouble, the same for both starts. The two runs together take at most 30 s alone on this Mac. Use wider bounds if they fit. A comment gives each run's bounds, states, transitions and time. The test asserts the exact numbers of states and transitions.
11. **The search shows what it reached.** For each start it counts, over all transitions, the receipts that created a file, those that replaced one, those with nothing new, the forks, and the receipts that were unclear and then succeeded when sent again. The second start also counts the saved taps of the device that began empty. The test asserts each exact number. None is zero, apart from forks in the second start, which need eight moves.
12. **Planted faults.** Each fault under "Planted faults" is found by the whole search, and it fails on its short path with the same message. Each short path passes without its fault. The first two faults come in through the parameter `planReceive` of `makeGameProgram`, and the others through the files in memory. Those others act only while a game is received. In a commit or a recovery they would stop the search earlier, for another reason.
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

The fourth fault has two paths, since an old text and a missing file are different cases. The whole search stops at the first path that it meets, so both are also tried alone. The coordinator ran all five paths on the real Program on 2027-01-01. Each fault was caught, and each path passed without its fault.

## Tests

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1, 10 | both starts: the exact numbers of states and transitions | a search that stops early |
| 3, 4, 11 | each count of ruling 11, exact | a search that never receives, never creates or never forks |
| 4 | a receipt that creates and one that replaces, each with each of its troubles: the whole answer, the file and the held game | a trouble that is never tried, or one tried on the wrong call |
| 6, 7, 8, 12 | each planted fault: found by the search, with its message | an assertion that cannot fail |
| 12 | each of the five short paths: its message with the fault, and no failure without it | a path that fails for another reason |
| 9, 11 | A sends, B's creation is unclear, B receives the text again with `added` zero, B saves, B sends, and A receives with `added` one | a device that began empty and never records |
| 13 | the older search: 3,157 states, 20,992 transitions and its eight faults | an older check made weaker by sharing |

## Rules

AGENTS.md and the code skills hold. Change only files in `test/program`, and a count or an inventory that a new file there makes wrong. No existing test is removed or made weaker. The search is deterministic and uses no clock and no randomness. Comments name no ruling and no task. Do not change `docs/`. Tests of Program stay out of CI.

## Done when

The tests pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete. The handoff lists, for each row of the test table, the test and the assertion that meets it. It gives the bounds, the numbers of ruling 11 and the time of each run, and names every check that failed at any point, with its count. The coordinator then runs wider bounds and plants more faults, in Program and in the search itself, on the last version.
