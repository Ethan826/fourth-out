# U01: undo goes on after a restart

Task kind: a change to one rule of the core. Step 2 of `docs/plans/2026-12-29-keeping-games-design.md`, "Identifiers". Read that section, and sections 5.1, 6.4, 6.5, 8.10 and 13.7 of the event model with their dated additions. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

Each time a game is opened, the computer will write under a new identifier, such as `k7f3/9c2e41`. The part before the slash stays the same. Undo must go on through what the computer wrote in earlier openings, and still never take back an act of another computer or phone. Nothing makes such identifiers yet; R01 will.

## Input domain

Any text is a device identifier, the empty one too. The ledger is any that the fold accepts or refuses today. No function throws.

## Rulings

Those marked OWNER settle what the design leaves open. The owner approved them on 2026-12-29, and the event model has them as dated additions.

1. **The computer's part.** `computerOf(device)` in `src/domain/ledger.ts`, beside `DeviceId`, gives the text before the first slash. OWNER: with no slash it gives the whole identifier, so `mac` and `mac/1` are the same computer. With several slashes the first one counts. `/1` gives the empty text. The slash is a named constant there and is written nowhere else in `src`.
2. **Undo.** The undoable acts of a device are the `record`, `correct` and scorer's `retract` entries written by any device with the same computer's part. Undo takes back the newest of them in force. The rest of section 6.5 stays: an undo is never undone, nor is the setup.
3. **One place.** The rule is applied in `src/features/ledger-index.ts`, both where the acts are grouped and where a group is looked up. `undoableOf` takes a `DeviceId`. `decideUndo`, `undoCandidate` and the fold's check then follow it with no change to their code.
4. **What keeps the whole identifier.** The new entry's own identifier, the order of entries, equality, the lookup keys, `NothingToUndo.device` and the references in `UndoNotLatest`.
5. **Older files.** An identifier with no slash means what it meant. The format and its version do not change.
6. **The tests' own models.** `undoAct` in `test/support/generated-decisions.ts` and `removeEntry` in `test/features/result-menu-generated.test.ts` compare devices themselves. Both take the new rule, written there in plain code and not imported from `src`. `test/features/oracle.ts` only reads the targets that entries store, so it stays.
7. **Comments.** Every comment that states the old rule is corrected: in `ledger.ts` (`DeviceId`, `EntryId.device`), `ledger-index.ts`, `standing.ts`, `force.ts`, `acts.ts`, `refusals.ts`, `fields.ts`, `decisions.ts` and `decide.ts`.
8. **Not here.** Making or storing identifiers, a type for the two parts, screens, and undo across branches.

## Tests

Each test writes out its expected values, and never copies one from the code under test. `m1`, `m2`, `m3` stand for `mac/1`, `mac/2`, `mac/3`, and `p1` for `phone/1`.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | `mac/1`, `mac`, `mac/` and `mac/1/2` give `mac`; `/1` and the empty text give the empty text | the last slash used; the whole text used |
| 2 | records `2@m1`, `3@m1`, `4@p1`, `5@m2`. Undo on `m3` takes back 5, then 3, then 2 on a fourth opening, and `4@p1` stays. The next undo is `NothingToUndo` with that opening's whole identifier. Undo on `phone/2` then takes back 4 | whole identifiers compared; every device treated as one |
| 2 | `2@m1` is a ball and `3@m2` corrects it to a strike. Undo on `m3` gives the ball back, and the next undo takes the ball out | only records grouped by computer |
| 2 | `2@m1` is retracted by `3@m1` as the scorer. Undo on `m2` brings it back. The next undo on `m3` takes back `2@m1`, and never the undo | an undo of another opening taken for an act |
| 2 | the setup by `m1` and nothing else: undo on `m2` is `NothingToUndo` | the setup undone from another opening |
| 2 | `mac2/1` wrote the last act: undo on `mac/1` is `NothingToUndo`. The same for `a/x` and `b/x` | a match by the start of the text; the second part compared |
| 3 | the fold accepts an undo by `m2` of the newest act, written by `m1`. It refuses one by `m2` that skips a newer act of `m1`, and one of an act of `p1`: the exact `UndoNotLatest`, with the act that was expected | the rule in `decideUndo` alone |
| 5 | `mac` and `phone` wrote one act each: undo on `mac/1` takes back the act of `mac`. Section 13.7 and every other existing test pass with their expected values as they are | an identifier with no slash left out |
| 5 | a ledger of `m1` and `p1` is encoded, decoded and undone on `m2`: the same decision as without the file | the parts lost in a file |
| all | random histories written by `m1`, `m2`, `p1` and `old`, with records, inserts, corrections, retractions and undos, checked against the model of ruling 6 after each act. Property P5 on them: an act by one opening and an undo by another of the same computer give back the events and the setup from before. A fixed list of draws pins a minimum, counted by the model, for: an undo of another opening's act, an undo that passes over a newer act of another computer, and `NothingToUndo` while another computer has an act in force | code and model that agree because no history mixes openings |

## Rules

AGENTS.md and the three code skills hold. No change to `docs/`, `src/format/`, `tools/` or `assets/`. No existing expected value changes. Set the TSDoc minimum for exports to the exact count. A new core test takes at most 500 ms alone on this machine; split the generated one by draws. The handoff names, for each new test, the fault that it catches.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete.
- The coordinator alone runs these on the version that lands: the planted faults (the last slash, the whole text, either half of ruling 3 undone, every device as one, a match by the start of the text), and the times on GitHub.
