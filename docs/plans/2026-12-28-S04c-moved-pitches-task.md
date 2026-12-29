# S04c: warn before pitches move to another batter

Task kind: new code in Domain and Features. Spec: `docs/plans/2026-12-27-click-entry-design.md`, the last three paragraphs of "Backing out" and claim C11. Read all of the design, and sections 5.4, 6.4 to 6.8, 8.7 and 8.10 of the event model.
If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

A pitch does not say who was batting. Replay works it out, so an act on an older at-bat can give one batter's pitches to another. Two functions guard against that:

- `movedBy` lists the later pitches that an act would give to another batter, so that the scorer sees them before the act is written.
- `replaceAtBatEnd` replaces an older act and refuses a replacement that does not finish the at-bat.

Nothing calls them yet. S04d adds the menu, the question "On that pitch" and the search for the result just recorded. The owner's split of S04 had one task here; the coordinator splits it again, since these two parts can be tested alone.

## What the trial found

The design compares the replay before an act with the one after it. That misses pitches whenever the replay before had no batter for them. On 60 real games of 2023 the coordinator cut each of the 1,485 older automatic results to its pitch, and the step then refused a later event every time. In 1,289
of them that event was a pitch, and in 196 it was something else. A second act gave the refused pitch an umpire's count that the script made up:

| Made-up count | Second acts tried | Refused | Accepted |
| --- | --- | --- | --- |
| 0-2, after strike three | 869 | 2 | 867 |
| 3-0, after ball four or a hit batter | 420 | 44 | 376 |
| Both | 1,289 | 46 | 1,243 |

Of the 1,243 accepted acts, 612 moved later events: 1,169 pitches, 29 throws and 6 runner plays. For all 612, the comparison of the two replays was empty. The other 631 moved nothing by either rule. A pitch that is taken out, and brought back after the batter changed, is missed too. The scripts are outside the project, and the coordinator runs them.

## Input domain

For `movedBy`: a finite collection of entries whose iterator does not throw, and a decision that a decide function made from those same entries. A decision from another ledger is outside the domain. It can even fold here when identifiers match, so a successful answer for one means nothing. The setup may be refused, and replay may stop at any event.
One writer has the ledger at a time, on two devices or one.

For `replaceAtBatEnd`: a finite collection of entries whose iterator does not throw, whether or not it folds, any identifier and a nonempty list of events, as the type says. The caller chooses the act, one that ended an at-bat. Within these limits no function throws.

## Rulings

Those marked OWNER change the design, and the owner approved both on 2026-12-29; the design has them as dated additions. The others are the coordinator's, and they apply it.

1. **`movedBy(entries, decided)`** takes the ledger from before the act, as an `Iterable` that it reads once, and the `Decided` that the act gave. It succeeds with the moved events in the game order after the act, or fails with `LedgerDoesNotFold` when the entries, or the entries with the new one, do not fold.
2. OWNER: **what has moved.** The design compares only the replays just before and just after the act. A tracked event has moved when it has a batter in the replay after the act and its last known batter was another player. The last known batter is the one in the newest earlier ledger whose replay applied that event. An earlier ledger is the first `n` entries in write order, for each `n` up to the whole
   ledger before the act. An event is the same one when its whole `EventRef` is equal. So the events that the act writes are never listed, and an old version that an undo brings back can be.
3. **The batter of an event** is `before.plateAppearance.batter` in its `applied` row. A refused event, an event after the refusal and every event of a refused setup have none.
4. OWNER: **tracked events** are the pitch, the pickoff throw, the runner play and the observed count, which the design did not list. A batter play states its own batter, and the step refuses it for another.
5. **Each moved event** has its `EventRef`, its kind (one of the four), and the players it moved from and to, as `PlayerId`s. A new batter is a new player, whatever the reason: a taken-out result, an inserted at-bat, a pinch hitter put in earlier, or a corrected batting order. The same player in another at-bat is not listed.
6. **Cost.** An entry that adds events at the end of the game leaves every earlier event's batter as it was, so the search can skip the ledger just before it. A record is such an entry when no entry with a smaller counter comes after it in the game order of the whole ledger. Any other entry may be treated as one that changes something. Retracted entries may be left out of that order or kept: an insert changes only events after it, and an event to list is in force, so it shows the insert either way. For an ordinary append the search needs only the ledger before it. The search goes back only while a tracked event still has no known batter, and no further than the entry that wrote that event's version.
7. **`replaceAtBatEnd(entries, device, named, events)`** replaces an act with a list that still ends its at-bat. First, before the ledger is read, exactly one of the events must complete an at-bat, and it must be the last. Then `decideCorrect` runs, and its refusals come back unchanged. Last, no event of the list before its final one may have ended the half: in the
   replay after the act, the first and the last event of the list start in the same inning and half. A runner who makes the third out on a dropped foul fly or a steal ends the at-bat there, and the result after him would be another batter's. The first and last checks fail with `AtBatLeftUnfinished`, which holds `named` as given. The stored entry is exactly `decideCorrect`'s, so it targets the version in force.
8. **What completes an at-bat** is a batter play of any result but a dropped foul fly. Four places need this, and three have it now: `completesRow` in `scorecard.ts`, `endsAppearance` in `export-lines.ts` and `afterBatterPlay` in `half-inning.ts`. Write it once in Domain, as a function of a `BatterResult`, and use it in all four. Each caller keeps its own rule for the end of a half.
   Nothing that they do changes. `batterStillAtBat` in `batter-checks.ts` stays, since it asks about the foul fly itself.
9. **Not here.** `decideCorrect`, `decideRetract` and `decideUndo` stay as they are, so the raw editors can still leave an at-bat open, with `movedBy` as the guard. Not here either: the menu, the question, wording, grouping by batter and any change to `Decided`.

## Tests

Each part of a ruling has a row. The handoff names the assertion that meets each. An expected value is written out or comes from the test's own model, never from the code under test. "Exact" means the whole list with every field.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | entries shuffled, with a repeat, and as an iterator that counts how often it is asked for: the same nonempty list, asked for once | the caller's order used; read twice |
| 1 | entries whose newest one lacks its parent and its anchor: `LedgerDoesNotFold` with both refusals in order, though the ledger folds once the decision supplies that entry. The reverse, a decision whose entry cannot join these entries: the same error with its exact refusals. Both are defenses outside the domain | an empty list; the first refusal alone; only one of the two ledgers checked |
| 2 | exact: retract an older pitch and strikeout with two later pitches of the next batter | nothing compared |
| 2 | two devices, exact: B adds a pitch, A undoes its own pitch, which lists nothing, and then its strikeout, which lists B's pitch | only the writer's own events; a move reported one act early |
| 2 | exact: the third out taken back, and the other team's pitches move to the next batter of the side that stays up | only one half looked at |
| 2 | two acts: a result cut to its pitches lists nothing, since the next pitch is refused; the mark on that pitch then lists the pitches after it and leaves out the marked one. The test shows the rows refused and after the refusal in between | the replay before the act alone |
| 2 | two acts: the cut, then its undo: nothing | every event without a batter listed |
| 2 | D2 has two pitches. The first is taken out, then D1's result, which moves the second to D1, and then the first is brought back: exactly the first, from D2 to D1. The two were last known in different ledgers | the replay before the act alone; the search ended by the first event found; an older batter put over a newer one |
| 2 | a pitch is corrected, the result before it is taken out, and then the correction: the old version is listed with its own last batter, which differs from the newer version's | the version ignored |
| 2 | one record with a runner's third out and then a pitch in the next half: two tracked items of one version, with different batters. Both move, exact. The runner play's batter is the one before it, though the batter after it differs | `item` left out of the match; the state after the event |
| 2 | an event that has moved twice, D2 to D1 and back to D2: each act lists its own move | the first batter ever known |
| 2 | the act's own events: a record with a runner's third out and then a pitch to the other side is corrected to two pitches to the same batter. Item 1 is a pitch in both versions, with different batters: nothing is listed from the new version | own events listed; the version left out of the match |
| 2 | the restored pitch again, in a ledger whose counters have gaps, such as 7, 40, 90, 91 and 92 | a counter used as a place in the ledger |
| 3 | D1's result is cut, so D2's first pitch is refused while D1 is at the plate. D2 was the last batter of that pitch and of the ones after it: none of them is listed. A tracked event before the refusal that did move is | the refused event, or those after it, given the batter at the refusal |
| 3 | three real decisions around a refused setup: a first correction that repairs it, where no event ever had a batter, lists nothing; taking out that correction, so that the setup is refused again, lists nothing; a new correction with another batting order lists the pitches, found through the refused ledger | a batter needed in the replay just before; a made-up batter |
| 4 | one moved event of each of the four kinds, exact. A comment and a substitution are applied beside them, and their batter changed too: not listed | every event listed; one kind missing |
| 5 | an inserted at-bat, a pinch hitter inserted before the pitches, and a batting order corrected in the setup: exact | only retractions |
| 5 | nine batters later the same player has the pitches: not listed | the at-bat compared |
| 5 | game order in the list where write order differs: an older pitch inserted later | write order |
| 6 | the search is a function that takes the fold and replay to use, so a test can count its calls. All of `movedBy` makes two folds, one of the ledger before the act and one with the new entry, and one replay, of the ledger before; each older ledger searched adds one fold and one replay. So an ordinary append takes 2 and 1. A pitch unknown before the act and known one ledger earlier takes 3 and 2. A version that never had a batter stops at the ledger that ends with the entry that wrote it: a record and a later correction of it under a refused setup, which a real decision then repairs, list nothing, with the exact counts of a search that ends at the correction | a time limit alone; a search back to the original record |
| 6 | about 350 acts: an early pitch that is not the last event is taken out, 300 events are added at the end, and then the pitch is brought back: exact, in 3 folds and 2 replays, within the time limit of a test | a fold for each entry |
| 6 | D1's strikeout, one pitch to D2, then a strikeout of D1 inserted before both, which makes the old strikeout refused. The old one is then corrected to D2's: exactly the pitch, from D2 to D3. Only the ledger just before the insert knew the pitch's batter | every record skipped |
| 7 | `AtBatLeftUnfinished` with the exact `named`, and the iterator never asked for: no completing play; two; one with a pitch after it; one with a comment after it; a dropped foul fly alone | the first play found accepted; the ledger read first |
| 7 | `AtBatLeftUnfinished`, though `decideCorrect` takes it: a dropped foul fly with the third out on the bases, then the next half's strikeout; a runner caught stealing for the third out, then the same | the count of completing plays alone |
| 7 | accepted, with the exact entry: more pitches and another result; a dropped foul fly, then a strikeout; a runner caught stealing for the second out, then a strikeout; a result alone; an older correction named while a newer one is in force. The third-out strikeout becomes a batter who is safe: accepted, and `movedBy` lists the pitches | any change refused; the named version made the target |
| 7 | two outs, and an older safe result is replaced by a strikeout, so the half ends on the last event. The next pitch now belongs to the other team, and the batter play after it is refused. Accepted: the exact correction, the refused later row and the exact move | the half compared after the last event; a later refusal taken for the act's own |
| 7 | `decideCorrect`'s own refusals, with every field: a retracted entry; an entry the ledger lacks; a ledger that does not fold; the highest counter used; a retraction named; the setup named; a game whose setup is refused; an act after the first refused event; a play that the step refuses | a refusal of this function's |
| 8 | every member of `BatterResult`, from the schema's list, with the one that does not complete written out. In `replaceAtBatEnd`, an official game call alone, and one of each other kind of event alone, are `AtBatLeftUnfinished`. In the scorecard, a dropped foul fly after a refused event stays in its row until a completing play closes it. A fault in the shared function fails a scorecard test of an applied row, one of a row after a refusal, a test of the step, one of the export and one of ruling 7. A fault at the export's own call, with the step as it is, fails the export's test of the pitches before a play | another copy of the rule; a game call that completes; the export's test failing only because replay does |
| all | over generated histories on two devices: after each accepted act, `movedBy` equals the list from the test's own model. The model goes forward and keeps the last batter of each event from `modelGame` of each earlier ledger. A ledger whose setup is refused adds nothing to it and removes nothing. It shares `start` and `step` with the code, so the written cases above check the batters themselves. The test counts what it covered from the model and the accepted acts, never from `movedBy`. Accepted acts included: each tracked kind;
every `BatterResult`; an append, an insert before, an insert after, a correction, a retraction, an undo and an official game call; a move by an undo, a correction, a retraction and an insert; a move found only through an older ledger; a move of an event that the other device wrote; an act that moved nothing | the functions agree on nothing |

## Rules

AGENTS.md and the three code skills hold. The generated histories come from a new generator in `test/support/`; the existing one stays as it is, with its counts. The kinds in ruling 5 are `GameEventKind`'s own members, and no new enum repeats them. No change to `docs/`, `src/format/`, `tools/` or `assets/`. New vocabulary is registered in `eslint.config.js` and `test/support/vocabulary-inventory.ts`. Set the two TSDoc minimums to the exact counts. The handoff names, for each new test, the fault in the code under test that it catches, with at least one for each ruling from 1 to 8 and one in the function of ruling 8 for the scorecard. The coordinator plants them and reports each result. Files stay under 250 lines, a function of `src` within 30 lines, 8 local names,
8 branches and depth 3, and lines of `src` within 80 columns. Each new test takes at most 1,250 ms alone, the generated one split if it must be. No existing expected value changes.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words.
- The coordinator alone runs these, on the version that lands:
  - the trial above through `movedBy`, on the same 60 games, compared with the trial's own model: each older result taken back or cut, and the second act after a cut. Every count that differs, was refused or was left out is given;
  - every planted fault, the budgets by parser, and the core tests' times on GitHub.

## Task review

Review `my880cge-64wrl4` (2026-12-28) had ten findings, all accepted. F1 (ruling 2, now the owner's). F2 (ruling 7, the check of the half). F3 (Input domain). F4 and F5 (Tests, rulings 2 and 3). F6 (Tests, ruling 6). F7 (Tests, ruling 7). F8 (Tests, last row). F9 (Rules). F10 (What the trial found).

Review `my92zhs7-6p3haa` (2026-12-29) had six findings, all about the tests. F1, F2, F3, F5 and F6 are accepted (Tests, rulings 2, 3, 6, 7 and 8). F4 is accepted in part: the act that follows the insert is written out, but no result can depend on whether the order has the retracted entries, so ruling 6 allows both.

Review `my93b542-s97bso` (2026-12-29) had five findings, one of them major, all accepted. F1 (Input domain). F2 (ruling 8, now one definition for four places). F3 (Tests, ruling 1). F4 (Tests, ruling 2). F5 (Tests, ruling 8).

Review `my93i4x5-oayrjb` (2026-12-29) had three findings, all minor and all accepted. F1 (Tests, ruling 7). F2 (Tests, ruling 6). F3 (Tests, ruling 8).
