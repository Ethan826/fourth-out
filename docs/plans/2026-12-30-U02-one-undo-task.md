# U02: one undo for the whole file

Task kind: a change to one rule of the core, which replaces the rule of U01. Read sections 5.1, 6.4, 6.5, 6.10 and 13.7 of the event model with their dated changes of 2026-12-30. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Why

The owner passes one game between a Mac and a phone and scores on whichever is at hand. Undo skipped the other device's acts, so it could leave the last pitch and take back an older one. The owner dropped that rule on 2026-12-30. Nothing is lost by it: the ledger keeps each act that an undo takes back, and a scorer can retract an undo by name.

## Input domain

The ledger is any that the fold accepts or refuses today. Any text is a device identifier. No function throws.

## Rulings

Those marked OWNER change the design. The owner approved them on 2026-12-30, and the design has them.

1. OWNER: **Undo.** Undo takes back the newest act in force in the ledger, whoever wrote it. The acts are the `record`, `correct` and scorer's `retract` entries, as before. Undo never picks an undo or the setup. "Newest" is by `EntryIdOrder`.
2. OWNER: **The fold follows the same rule.** An undo is `UndoNotLatest` unless its target was the newest such act in force when the undo was written. Later acts do not count.
3. OWNER: **`NothingToUndo` has no fields.** It says that the game has nothing to take back, which no longer depends on the device.
4. **What goes.** `computerOf` and its separator are removed, with their tests. `undoCandidate`, `candidateAt` and `undoableOf` lose their `device` argument, and the index holds one list in place of its groups. `decideUndo` keeps `device`, which signs the new entry.
5. **What stays.** Identifiers, references, the order of entries, the format and its version. An identifier may still hold a slash, which means nothing.
6. **The tests' own models** in `generated-decisions.ts` and `result-menu-generated.test.ts` take the new rule in plain code of their own, and import nothing for it from `src`.
7. **Comments** that state the old rule are corrected, in every file of `src`. For each, the handoff sets the old comment's rules beside the new comment's, so that no other rule is lost.

## Existing tests that change

The coordinator tried the rule on a copy. With the two models updated, 33 tests failed and two files did not load. No other existing expected value may change.

| Tests | Change |
| --- | --- |
| Section 13.7 in `decide-worked`, `step-worked-later`, `worked-examples`, `worked-fixtures`, `effective-game` | the example's new ledger, from the design |
| `refusals-acts`: an undo of another device's act | accepted when it is the newest act, and refused when it is not |
| `refusals-acts`: an undo with no candidate | the case becomes a ledger whose one act was undone, and a second undo that names the first: `UndoNotLatest` with none expected. An undo that names the setup does not serve, since phase 2 refuses it as `TargetKindMismatch` |
| `replay-decide`: undo takes only the device's own newest act | undo takes the other device's comment first |
| `decide-refusals`: `NothingToUndo` | a game with nothing to take back |
| `moved-by-history`, `moved-by-generated`, `result-menu-coverage`, and the insert before a retracted entry in `decide-properties` | each keeps its fact. Where an undo came after another device's act, the history is changed so that the undo still reaches the act that the fact is about |
| `phase-three-work` | the large ledger's undos take both devices' acts, newest first. The work limits stay |
| Ten groups of `result-menu-generated` | a minimum that the new rule cannot reach with the same draws gets more draws. No minimum goes down |
| `undo-openings`, the mixed writers in `decide-properties`, and the handoff test of U01 | rewritten for the new rule, below |

## Tests

Each test writes out its expected values. `a`, `b` and `c` are three devices with unrelated names.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | `2@a`, `3@b`, `4@a`. Undo on `c` takes back 4, 3 and 2 in turn, each entry whole. The next undo is `NothingToUndo` | the rule by device |
| 1 | `2@a` is corrected by `3@b`. Undo on `a` brings the first version back | only the writer's own acts |
| 1 | `2@a` is retracted by `3@b`. Undo on `a` brings it back. The next undo takes back `2@a`, and never the undo | an undo taken for an act |
| 1 | the setup alone: `NothingToUndo` | the setup undone |
| 1 | an undo by `b` retracted by name on `a`: the act is in force again, and the next undo takes back that retraction | an undo that is final |
| 2 | the fold accepts an undo by `a` of the newest act, by `b`. It refuses one by `a` of its own older act: the whole `UndoNotLatest`, with the act by `b` expected | the old rule left in the fold |
| 2 | an undo, and then a later act: accepted, with the exact events | an undo checked against the final ledger |
| 5 | `mac/1` and `mac/2` in one game: undo takes back the newest act, and the entries keep their whole identifiers through a file | a slash that still means something |
| all | random histories by three devices, with every kind of act, checked against the model. An act by any device and an undo by any other give back the events and the setup from before (P5). A fixed list of draws pins 10 undos of another device's act and 3 of `NothingToUndo`, counted by the model. The histories in the list differ in shape | code and model that agree because one device writes |

## Rules

AGENTS.md and the three code skills hold. No change to `docs/`, `src/format/`, `tools/` or `assets/`. Set the TSDoc minimums to the exact counts; the export minimum goes from 818 to 817, since `computerOf` goes, and the property minimum drops by one with the field of `NothingToUndo`. Lines of `src` that you touch stay within 80 columns. A new core test takes at most 500 ms alone on this machine. The handoff names, for each new or changed test, the fault that it catches.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete.
- The coordinator alone runs the planted faults and the times on GitHub. The faults are: the old rule in the decision, in the fold and in each model; an undo or the setup picked; only records picked; the oldest act picked; the check against the final ledger.
