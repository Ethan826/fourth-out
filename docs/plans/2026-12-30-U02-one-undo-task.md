# U02: one undo for the whole file

Task kind: a change to one rule of the core, which replaces the rule of U01. Read sections 5.1, 6.4, 6.5, 6.10 and 13.7 of the event model with their dated changes of 2026-12-30. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Why

The owner passes one game between a Mac and a phone and scores on whichever is at hand. Undo skipped the other device's acts, so it could leave the last pitch and take back an older one. The owner dropped that rule on 2026-12-30. Nothing is lost by it: the ledger keeps each act that an undo takes back, and a scorer can retract an undo by name.

## Input domain

The ledger is any that the fold accepts or refuses today. Any text is a device identifier. No function throws.

## Rulings

Those marked OWNER change the design. The owner approved them on 2026-12-30, and the design has them.

1. OWNER: **Undo.** Undo takes back the newest act in force in the ledger, whoever wrote it. The acts are the `record`, `correct` and scorer's `retract` entries, as before. Undo never picks an undo or the setup. "Newest" is by `EntryIdOrder`.
2. OWNER: **The fold follows the same rule.** An undo is `UndoNotLatest` unless its target was the newest such act in force when the undo was written. Later acts do not count. When the target was also out of force, both refusals come, in the order that they have today.
3. OWNER: **`NothingToUndo` has no fields.** It says that the game has nothing to take back, which no longer depends on the device.
4. **What goes.** `computerOf` and its separator are removed, with their tests. `undoCandidate`, `candidateAt` and `undoableOf` lose their `device` argument, and the index holds one list in place of its groups. `decideUndo` keeps `device`, which signs the new entry.
5. **What stays.** Identifiers, references, the order of entries, the format and its version. An identifier may still hold a slash, which means nothing. A file with an undo that U01 made could be refused now. None exists: U01 was never released, and the app has not saved a game. No rule or test for one is needed.
6. **The tests' own models** in `generated-decisions.ts` and `result-menu-generated.test.ts` take the new rule in plain code of their own, and import nothing for it from `src`.
7. **Comments** that state the old rule are corrected, in every file of `src`. For each, the handoff sets the old comment's rules beside the new comment's, so that no other rule is lost.

## Existing tests that change

The coordinator tried the rule on a copy. With the two models updated, 33 tests failed and two files did not load. No other existing expected value may change.

| Tests | Change |
| --- | --- |
| Section 13.7 in `decide-worked`, `step-worked-later`, `worked-examples`, `worked-fixtures` | the example's new ledger, from the design |
| `effective-game`, which has a ledger of its own | its last entry becomes a scorer's retraction of `5@A`. Its other checks stay as they are. The candidate is `8@A`, and none in a ledger with the setup alone |
| `tamper` and `test/support/writer.ts` | they stop passing a device. `tamper` still changes the list that `undoableOf` returned and finds the index as it was |
| `refusals-acts`: an undo of another device's act | accepted when it is the newest act, and refused when it is not |
| `refusals-acts`: an undo with no candidate | the case becomes a ledger whose one act was undone, and a second undo whose target is the first: `UndoNotLatest` with none expected. An undo whose target is the setup does not serve, since phase 2 refuses it as `TargetKindMismatch` |
| `replay-decide`: undo takes only the device's own newest act | undo takes the other device's comment first |
| `decide-refusals`: `NothingToUndo` | a game with nothing to take back |
| The insert before a retracted entry in `decide-properties` | the inserts still come while the entry is retracted. The entry comes back by a scorer's retraction of its retraction, by name, since undo would reach the inserts first |
| `moved-by-history`, `moved-by-generated`, `result-menu-coverage` | each keeps its fact. Where an undo came after another device's act, the history is changed so that the undo still reaches the act that the fact is about |
| `phase-three-work` | the setup, `size + 1` records by A and the chain of `2 * size + 1` nested retractions stay. Then `2 * size + 1` undos, by A and B in turn, take back the chain from its newest retraction down. The limit of 4.5 stays. The coordinator measured 2,582 and 9,962 lookups at sizes 20 and 40, a growth of 3.86, and of 7.22 when the scan does not share what it learned. At size 200 the game has its 201 records in force and its head is `1004@A` |
| Groups 1, 4, 6, 8, 9, 15, 27, 29, 31 and 32 of `result-menu-generated` | each keeps its draws. A minimum that the new rule cannot reach with them gets more draws after them. No minimum goes down |
| `undo-openings`, the mixed writers in `decide-properties`, and the handoff test of U01 | rewritten for the new rule, below |

## Tests

Each test writes out its expected values. `a`, `b` and `c` are three devices with unrelated names.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | `2@a`, `3@b` with two events, and `4@a`, which is an insert before `2@a`. The entries are given out of order. Undo on `c` takes back 4, 3 and 2 in turn, each with all its events, and the events left are written out each time. The next undo is `NothingToUndo`, compared whole | the rule by device; the last act in game order or input order taken; one event of two taken |
| 1 | `2@a` is corrected by `3@b`. Undo on `a` brings the first version back | only the writer's own acts |
| 1 | `2@a` is retracted by `3@b`. Undo on `a` brings it back. The next undo takes back `2@a`, and never the undo | an undo taken for an act |
| 1 | the setup alone: `NothingToUndo` | the setup undone |
| 1 | an undo by `b` retracted by name on `a`: the act is in force again. The next undo takes back that retraction, and the act is gone again | an undo that is final |
| 2 | the fold accepts an undo by `a` of the newest act, by `b`. It refuses one by `a` of its own older act: the whole `UndoNotLatest`, with the act by `b` expected | the old rule left in the fold |
| 2 | `3@b` retracts `2@a`, and an undo then names `2@a`: `RetractionOfRetracted` and `UndoNotLatest` in order, whole, with `3@b` expected | one refusal that hides the other |
| 2 | an undo, and then a later act: accepted, with the exact events | an undo checked against the final ledger |
| 5 | `2@mac/1`, then `3@phone/1`. Undo on `mac/2` takes back `3@phone/1`. The ledger with that undo goes through a file, and its identifiers, parents and targets are as written out | a slash that still means something |
| all | random histories by three devices, with every kind of act, checked against the model. An act by any device and an undo by any other give back the events and the setup from before (P5). That is pinned for each kind of act, a correction of the setup included. Each of the two models has a fixed history in which a newer act of another device wins over an older one of the writer's own, compared whole. A fixed list of draws pins 10 undos of another device's act and 3 of `NothingToUndo`, counted by the model. The histories in the list differ in shape | code and model that agree because one device writes |

## Rules

AGENTS.md and the three code skills hold. No change to `docs/`, `src/format/`, `tools/` or `assets/`. Set the TSDoc minimums to the exact counts; the export minimum goes from 818 to 817, since `computerOf` goes, and the property minimum drops by one with the field of `NothingToUndo`. Lines of `src` that you touch stay within 80 columns. A new core test should take at most 500 ms alone on this machine, by your own measurement. That is a guide: GitHub's limit of 1,250 ms decides, and the coordinator measures it. The handoff names, for each new or changed test, the fault that it catches.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete.
- The handoff lists each old expected value that changed, with the row above that allows it.
- The coordinator alone runs the planted faults and the times on GitHub. The faults are: the old rule in the decision, in the fold and in each model; an undo or the setup picked; only records picked; the oldest act picked; the check against the final ledger.

## Task review

Review `myafeb1x-37w5uh` (2026-12-30) had nine findings, four of them major, all accepted. F1 (ruling 5: no such file exists). F2 to F4 and F8 (Existing tests that change). F5 (ruling 2, Tests; section 6.10 has the question about two scorers). F6 and F7 (Tests). F9 (Rules).
