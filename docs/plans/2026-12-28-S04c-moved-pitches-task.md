# S04c: warn before pitches move to another batter

Task kind: new code in Domain and Features. Spec: `docs/plans/2026-12-27-click-entry-design.md`, the last three paragraphs of "Backing out" and claim C11. Read all of the design, and sections 5.4, 6.4 to 6.8, 8.7 and 8.10 of the event model.
If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

A pitch does not say who was batting. Replay works it out, so an act on an older at-bat can give one batter's pitches to another. Two functions guard against that:

- `movedBy` lists the later pitches that an act would give to another batter, so that the scorer sees them before the act is written.
- `replaceAtBatEnd` replaces an older act and refuses a replacement that does not finish the at-bat.

Nothing calls them yet. S04d adds the menu, the question "On that pitch" and the search for the result just recorded. The owner's split of S04 had one task here; the coordinator splits it again, since these two parts can be tested alone.

## What the trial found

The design compares the replay before an act with the one after it. That misses pitches whenever the replay before had no batter for them. On 60 real games of 2023 the coordinator cut each of the 1,485 older automatic results to its pitch, which made the step refuse a later event every time. In 1,289 that event was a pitch. A second act
gave that pitch an umpire's count that the script made up, 3-0 or 0-2. The step refused 46 of those and accepted 1,243. In 612 of the 1,243 later pitches had moved, and comparing the two replays listed none. A pitch that is taken out, and brought back after the batter changed, is missed too. So ruling 2 compares with the last batter known. The two scripts are kept outside the project.

## Input domain

Any ledger that folds, and a decision that a decide function made from that ledger. The setup may be refused, and replay may stop at any event. One writer has the ledger at a time, on two devices or one. No function throws.

## Rulings

All are the coordinator's, and they apply the design. None changes it.

1. **`movedBy(entries, decided)`** takes the ledger from before the act, as an `Iterable` that it reads once, and the `Decided` that the act gave. It succeeds with the moved events in the game order after the act, or fails with `LedgerDoesNotFold` when the entries, or the entries with the new one, do not fold.
2. **What has moved.** A tracked event has moved when it has a batter in the replay after the act and its last known batter was another player. The last known batter is the one in the newest earlier ledger whose replay applied that event. An earlier ledger is the first `n` entries in write order, for each `n` up to the whole
   ledger before the act. An event is the same one when its whole `EventRef` is equal. So the events that the act writes are never listed, and an old version that an undo brings back can be.
3. **The batter of an event** is `before.plateAppearance.batter` in its `applied` row. A refused event, an event after the refusal and every event of a refused setup have none.
4. **Tracked events** are the pitch, the pickoff throw and the runner play. A batter play states its own batter, and the step refuses it for another. An observed count is not tracked, since the design does not name it; the coordinator asks the owner about it apart from this task.
5. **Each moved event** has its `EventRef`, its kind (one of the three), and the players it moved from and to, as `PlayerId`s. A new batter is a new player, whatever the reason: a taken-out result, an inserted at-bat, a pinch hitter put in earlier, or a corrected batting order. The same player in another at-bat is not listed.
6. **Cost.** An entry that adds events at the end of the game leaves every earlier event's batter as it was, so the search can skip the ledger just before it. A record is such an entry when no entry with a smaller counter comes after it in the game order of the whole ledger. Any other entry may be treated as one that changes something. An ordinary append folds and
   replays the ledger before it at most once. The search goes back only while a tracked event still has no known batter, and no further than the entry that wrote that event's version.
7. **`replaceAtBatEnd(entries, device, named, events)`** gives what `decideCorrect` gives for a record with those events, once they pass one check: exactly one of them completes an at-bat, and it is the last. Otherwise it fails with `AtBatLeftUnfinished`, before the ledger is read. The error holds `named`. The caller gives an act that ended an at-bat; for any other
   entry the function adds nothing to `decideCorrect` and its refusals.
8. **What completes an at-bat** is a batter play of any result but a dropped foul fly. `scorecard.ts` has this rule in `completesRow`. Move it to one exported function that both use.
9. **Not here.** `decideCorrect`, `decideRetract` and `decideUndo` stay as they are, so the raw editors can still leave an at-bat open, with `movedBy` as the guard. Not here either: the menu, the question, wording, grouping by batter, and any change to `Decided`.

## Tests

Each part of a ruling has a row. The handoff names the assertion that meets each. An expected value is written out or comes from the test's own model, never from the code under test. "Exact" means the whole list with every field.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | entries given shuffled, with a repeat, and as an iterator that can be read once: the same list | the caller's order used; read twice |
| 1 | entries that do not fold: `LedgerDoesNotFold` with the fold's refusals. A decision made from another ledger, whose entry does not fold here: the same error | an empty list |
| 2 | exact: retract an older pitch and strikeout with two later pitches of the next batter | nothing compared |
| 2 | two devices, exact: B adds a pitch, A undoes its own pitch and then its strikeout, and B's pitch moves | only the writer's own events |
| 2 | exact: the third out taken back, and the other team's pitches move to the next batter of the side that stays up | only one half looked at |
| 2 | two acts: a result cut to its pitches lists nothing, since the next pitch is refused; the mark on that pitch then lists the pitches after it and leaves out the marked one | the replay before the act alone |
| 2 | two acts: the cut, then its undo: nothing | every event without a batter listed |
| 2 | a pitch taken out, then the result before it, then the pitch brought back: the pitch is listed | the replay before the act alone |
| 2 | a corrected pitch, then the result before it taken out, then the correction taken out: the old version is listed | the version ignored |
| 2 | an event that has moved twice, D2 to D1 and back to D2: each act lists its own move | the first batter ever known |
| 2 | the act's own events: a correction that puts other pitches in an older act does not list them | own events listed |
| 3 | an act that makes a later event refused: the tracked events before it are listed, and it and those after it are not | the refused event given the state before it |
| 3 | a setup correction that is accepted after a refused setup, and a decision whose replay refuses the setup, built by hand: no list entry without a batter on both sides | a made-up batter |
| 4 | one moved event of each of the three kinds, exact. A batter play, a substitution, a comment and an observed count in the same place are not listed | every event listed; one kind missing |
| 5 | an inserted at-bat, a pinch hitter inserted before the pitches, and a batting order corrected in the setup: exact | only retractions |
| 5 | nine batters later the same player has the pitches: not listed | the at-bat compared |
| 5 | game order in the list where write order differs: an older pitch inserted later | write order |
| 6 | a ledger of 350 acts with an early retraction, then 300 appends, then the retraction taken out: exact, within the time limit of a test | a fold for each entry |
| 6 | a record with an older entry after it in the walk, an insert, is not skipped: an insert that makes pitches unknown, then a retraction that brings them back under another batter | every record skipped |
| 7 | refused: no completing play; two; one with a pitch after it; one with a comment after it; a dropped foul fly alone. Refused too when the ledger does not fold | the first play found accepted; the ledger's refusal first |
| 7 | accepted, with the exact entry: more pitches and another result; a dropped foul fly, then a strikeout; a result alone. The third-out strikeout becomes a batter who is safe: accepted, and `movedBy` lists the pitches | any change refused |
| 7 | a retracted entry, an entry the ledger lacks and a play that the step refuses: `decideCorrect`'s own refusals | a refusal of this function's |
| 8 | every member of `BatterResult`, from the schema's list, with the one that does not complete written out, and one event of another kind | a second list |
| all | over generated histories on two devices, with every tracked kind and result, and every act of section 5.4 but a handoff: after each accepted act, `movedBy` equals the list from the test's own model. The model goes forward: it keeps the last batter of each event from `modelGame` of each earlier ledger. The test asserts that the histories had a move by an undo, a correction, a retraction and an insert, one found only through an older ledger, one by a device other than the event's writer, and an act that moved nothing | the functions agree on nothing |

## Rules

AGENTS.md and the three code skills hold. No change to `docs/`, `src/format/`, `tools/` or `assets/`. New vocabulary is registered in `eslint.config.js` and `test/support/vocabulary-inventory.ts`. Set the two TSDoc minimums to the exact counts. The handoff names one planted fault for each ruling from 1 to 8. Files stay under 250 lines, a function of `src` within 30 lines, 8 local names,
8 branches and depth 3, and lines of `src` within 80 columns. Each new test takes at most 1,250 ms alone, the generated one split if it must be. No existing expected value changes.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words.
- The coordinator alone runs these, on the version that lands:
  - the trial above through `movedBy`, on the same 60 games, compared with the trial's own model: each older result taken back or cut, and the second act after a cut. Every count that differs, was refused or was left out is given;
  - every planted fault, the budgets by parser, and the core tests' times on GitHub.
