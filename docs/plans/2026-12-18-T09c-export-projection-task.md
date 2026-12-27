# T09c: the export projection

Task kind: Domain types and one Features function from the approved design,
with the open points that design left to the export work settled here. Spec:
sections 11.2, 11.5 and 15 (the export work's open points and its first three
test cases) of `docs/plans/2026-12-13-event-model-design.md`, with section 8.8
for the count and pitches fields, and claims F2 and F6 (section 14).

## Task

T09a built the writer, `encodeEventFile(records)` in
`src/format/retrosheet/index.ts`, with its record types in
`src/domain/export.ts`. T09b built `normalizePlay` in `src/features/line.ts`. No
code yet turns a game into those records. This task builds that:

- In Domain, `src/domain/export.ts`: `LeftOutReason`, `LeftOut`,
  `ExportProjection`, `ExportResultKind`, `ExportResult` and `ExportHeader`
  (rulings 1 and 2).
- In Features, `src/features/export.ts` and modules beside it:
  `projectForExport(game, header)` returning `ExportResult`, or `ExportRefusal`,
  the union of `ExportOfInconsistentGame` and `ExportOfRefusedSetup` (section
  11.5).

The projection replays the game (`replay` in `src/features/replay.ts`), walks
the rows in order, groups events into records (rulings 3 to 9), checks each play
line (ruling 10), and lists what it cannot write in `leftOut` (rulings 11 and
12). Promises 2 to 4 of section 11.5 hold for every result. Promise 1 is
checked here only by the step, as ruling 10 says. T09d runs `cwevent` over the
written files, and T08b's import adds the full re-import check. Both checks
then stand.

## What changes in the approved design

1. **A called game exports complete** (owner, 2026-12-15, recorded in
   `docs/backlog.md`: "an export that leaves out only the call of a game is
   complete"). Section 11.5's promise 4 and its called-game case, and claims F2
   and F6, still say prefix A of section 13.8 is incomplete. Here `gameCalled`
   is in `leftOut` with `notInSubset` and never makes the export incomplete
   (ruling 12). The coordinator corrects section 11.5 and claims F2 and F6 at
   landing.
2. **Section 15's third test case is written whole.** The design allowed the
   recorded ball to be left out. Under ruling 6 the ball goes on an `NP` line
   before the observed count, and the export is complete.
3. **Claim F6's list gains R**, as finding `mxpdunoh-at8wpi:N1` in
   `docs/backlog.md` asks: section 11.5 already lists R as written.
4. **The real files decide how a line is written** (owner, 2026-12-18: "We
   should not ship code that would round trip in a way that makes the corpus of
   Retrosheet files invalid. We are to treat those as a source of truth, just
   like the rules."). Where section 8.8's readings, which it marked unverified,
   differ from the 2010 to 2023 event files, export writes what the files write
   and section 8.8 is corrected to read them. The coordinator counted each case:
   - An `NP` line's place is marked with `.` in the later lines of the plate
     appearance, as a runner play's is: 182,234 of 183,351 lines after an `NP`
     for the same batter. Section 8.8 refuses such a `.` as
     `RunnerPlayNotRecorded`. It is corrected to accept a `.` at an earlier `NP`
     line's place, which adds nothing; how prefix matching aligns these marks
     is T08b's to settle.
   - A signaled intentional walk's `V`s are the trailing run of `V`s in the
     field, and they fill the balls to four. The count field holds three balls
     and the strikes at the award, the count before the last `V`. All 3,126
     such lines fit this (`30,VVVV,IW`, `30,.BBBV,IW`, `31,...`). Section 8.8
     read the count at the award and took 4 minus its balls as the award, which
     would read `30,VVVV,IW` as three thrown automatic balls and a walk at 3-0.
   - A runner play's count field is the count before its line's last pitch,
     as on 5,466 of the 6,183 runner-play lines with pitches in 2023 (402 give
     the count after it, 304 fit both). Section 8.8 put it after; section 11.2
     already says import does not check it.
   - A foul-fly error's place is marked with `.` in the next line for the
     batter, from 2019 on: all 79 such lines in 2019 and 2023 (`CF,FLE3`, then
     `CF.B>FBB1>X`). From 2010 to 2018, 375 of 377 lines repeat the field with
     no dot. Export writes the current convention; T08b's import must read
     both.
   The coordinator corrects section 8.8 and the rows of section 11.2 that cite
   these readings at landing.
5. **A crossing after the winning run** stays as section 11.2 writes it: no
   `-H`, so a walk-off whose scorer stated such a crossing is checked under
   ruling 10 and usually left out (`reimportStateDiffers`, incomplete). This is
   option (a) of the design's open question 7. The owner chose (c) if Retrosheet's
   tools do not count such a run, and (a) otherwise; T09d finds out, and T09c
   follows (a) until then.

None of these changes what the app does beyond what the owner already ruled.

## Input domain

Any `Game` (`src/domain/game-ledger.ts`) and any `ExportHeader` that decodes.

- A replay with a refused row: `ExportOfInconsistentGame { refused }`, the
  refused row's `EventRef`. A `setupRefused` replay: `ExportOfRefusedSetup
  { setup, version }`, the identifiers of its `IllegalLineup`.
- Outside the domain: a record that `encodeEventFile` refuses by name, such as a
  comment holding a line break or a double quote, a player name holding a double
  quote, or a play T09a's ruling 6 cannot spell. The projection does not
  anticipate the writer's refusals here, so until the follow-up such a game
  fails at encoding instead of listing the event in `leftOut`. The coordinator files the follow-up
  (writer refusals become `notInSubset`) in `docs/backlog.md`. The tests'
  fixtures stay inside the domain, and the encoding test (Tests, last rows)
  runs on fixtures only.

## Rulings

All are the coordinator's, settled, from the design unless marked.

1. **Domain types.** `LeftOutReason` and `ExportResultKind` are the
   `Schema.Enum`s of section 9 (`reimportRefused`, `reimportStateDiffers`,
   `notInSubset`; `exportComplete`, `exportIncomplete`). `LeftOut` is
   `{ event: EventRef, reason }`. `ExportProjection` is `{ setup, records,
   leftOut }`, `setup` the `GameSetup` in force and `records` in file order.
   `ExportResult` is tagged by `ExportResultKind` and holds the projection.
2. **The header** (section 15's open point 7). `GameSetup` has neither a date
   nor a game number, and `cwevent` drops a game with no `info,date` and warns with
   no `info,number` (T09a session record). So the caller supplies
   `ExportHeader`: `id`, the text of the `id` record, a nonempty string;
   `date`, a calendar date (year from 1000 to 9999, month, day) that decodes
   only if the day exists; `number`, an integer from 0 to 2, as the real files write it (26,129
   zeros, 299 ones, 299 twos in 2010 to 2023). Program fills it later.
3. **Opening records,** each with empty `sources`, in this order: `id`;
   `version`; `info` with `visteam` and `hometeam` (each team's `TeamInfo.id`),
   `date` (`yyyy/mm/dd`, zero-padded), `number`, and `usedh` (`true` when either
   lineup has a `designatedHitterSlot`, else `false`); then `start` records,
   visitors then home. A team without a DH: slots 1 to 9, each with the number
   of the position it fields. A team with one: slots 1 to 9, the DH slot with
   position 10, then its pitcher with slot 0 and position 1, even when he also
   bats, as the real files write a two-way starter.
4. **Held events.** Walking the rows: a `pitch` or `pickoffThrow` is held. A
   `batterPlay` or `runnerPlay` writes one `play` line whose `sources` are the
   held events and the play. Every other record that comes while events are
   held is preceded by an `NP` line that writes them (ruling 6). Nothing is
   held across a record, with one exception. While a pitch has ended the count
   and the play is still to come (the plate appearance's `pending` result is
   not open: a fourth ball, a third strike, a hit batter, a ball in play), no
   `NP` line can be written: its count would be 4-0 or 0-3, which `PlayRecord`
   refuses, or it would part an in-play pitch from its play, which no real file
   does. Then a `comment` is left out with `notInSubset`, which keeps the export
   complete; any other event is left out with `notInSubset` and the export stops
   (ruling 11).
5. **Substitutions.** Each substitution is one `NP` line and then one `sub`
   record, as the real files write every one (301,452 `sub` records, each right
   after an `NP` line). The `NP` line's `sources` are the held events, possibly
   none. `sub`: the player, the team, the slot (0 when none), the position by
   role: a fielder's position number, 10 for the DH, 11 for a pinch hitter, 12
   for a pinch runner.
6. **Observed counts.** An `observedCount` is its own `NP` line, after the
   flushing `NP` line of ruling 4 when events are held: an empty pitches field
   and the observed count as its count field (section 8.8, the absent class,
   case (b)). Its `sources` are the `observedCount`.
   - The count must be reachable from the count before it (no fewer balls, no
     fewer strikes; any count when that one is unknown), as case (b) requires.
     Otherwise the import refuses the line: `reimportRefused`, and the export
     stops.
   - Where the observed count equals the count before it, section 8.8 imports
     the line as no event. The line is written only if the row's state after
     equals its state before in every field but the `EventRef`s; otherwise
     `reimportStateDiffers`, and the export stops.
7. **Other records.** A `comment` is a `com`
   record in place, a `responsibilityOverride` a `presadj` record in place,
   each after a flushing `NP` line when events are held. Comments after the end
   of the game are written too. In an extra half with a placed runner, one
   `radj` record comes just before the half's first record other than an `NP`
   line with its `sub` or a `com`, or at the end of the rows when the half has
   no such record. It names the runner on second in the state at that point
   (after any pinch runner for him), base 2. Its `sources` are the half's
   `placedRunner` event when that came before it, else empty. A `placedRunner`
   event after the `radj` is written (one that follows a `presadj`, say) has no
   line: `notInSubset`, and the export stops.
8. **A `play` line's fields.** From the play row's state before (or, for an
   `NP` line, the state at its point): the inning, the team at bat, and the
   batter of the open plate appearance.
   - Pitches: always whole (section 8.8): every item (pitch, throw, runner-play
     marker) of the plate appearance already written in an earlier line, then
     the held ones. A runner-play marker follows the place of each earlier
     runner play, `NP` line and foul-fly error of the plate appearance, in
     every later line and not in its own (T09a ruling 3; change 4). The marker is the
     existing `runnerPlayMarker` item; its comment in `src/domain/export.ts`
     says it marks either. An `NP` line written for an observed count (ruling
     6) still has an empty field.
   - Count, from the replay's states, none when unknown (`??`): for a batter
     play, the count before the field's last pitch, written earlier or held
     (section 8.8's checkpoint), or before the play when the field has no
     pitch; for a runner play, the count before the line's last held pitch, or
     before the play when the line has no pitch of its own (change 4); for an
     `NP` line,
     the count at its point, after its last pitch item, which all 112 real `NP`
     lines of 2023 with pitches and a known count fit (97 of them only that
     way).
   - A signaled intentional walk at a known count: `awards` = 4 minus the balls
     at the award, and the count field three balls with the strikes at the
     award (change 4). When the held items end in a thrown `automaticBall`, they
     go first on a flushing `NP` line (ruling 4), so that its marker ends the
     run and every `V` of the trailing run is an award. At an unknown count the
     walk cannot be written (ruling 11).
   - The play: the recorded play less every `home` outcome whose crossing does
     not count in the play row's resolution (section 11.2). (Replaced in part by
     T09i on 2026-12-27: the line also states the advance of each runner moved by
     an award or a default.) The writer ignores `order`, `forceRemovedAtOut` and `assertedBatter`.
9. **`listed`** for the check (ruling 10) is the order in which each origin
   first appears in the writer's text: the batter when his result defaults to an out
   (`batterDefaultsToOut`, `src/domain/plays.ts`); then the runners of the
   runner play's parts or the batter play's `alongside` parts, in part order;
   then the stated outcomes in the writer's order, third, second, first,
   batter (T09a ruling 4). An origin is listed once, at its first mention.
10. **The check of a `play` line.** Build the `StatedPlay`: the line's play
    without `order` or `forceRemovedAtOut`, with `listed`. Build the
    `RawPlayLine` from the line's fields. Then decode both with
    `decodeStatedPlay` and `decodeRawPlayLine`, run `normalizePlay` with the
    play row's state before, and step the result with the play's own
    `EventRef`. The line is written when the step applies and its state equals
    the play row's state after in every field of `GameState` but the
    `EventRef`s. Compare values structurally, never as text.
11. **What is left out, and where the export stops.**
    - A play line whose decode, `normalizePlay` or step refuses:
      `reimportRefused`. One whose state differs: `reimportStateDiffers`. A
      signaled walk at an unknown count: `reimportRefused`, as section 8.8
      refuses that line (`IntentionalWalkSignalUnreadable`). An observed count
      under ruling 6 that cannot be written: `reimportStateDiffers`. Each
      event of the failing line's `sources` gets that reason.
    - The export stops there: no later record is written, and every later
      event is in `leftOut` with `reimportStateDiffers`, since its line would
      read to a different state (section 15's open point 4).
    - `gameCalled`: `notInSubset`, and the export does not stop. Events held
      when the call comes are left out with `notInSubset` then, and are never
      flushed by a later comment.
    - Events held when the rows end (an open plate appearance): `notInSubset`.
    - Once the export has stopped, every later event takes
      `reimportStateDiffers`, the call included.
12. **Complete or incomplete** (promise 4, with the change above). The result
    is `exportIncomplete` exactly when `leftOut` holds an event other than
    `gameCalled` whose row's state after differs from its state before in some
    field other than an `EventRef`. A left-out comment, which changes only the
    plate appearance's `firstEvent`, keeps the export complete.
13. **Reuse.** Count checkpoints, the resolution and the state come from the
    replay rows; the rules for forces and order, and the defaults, come
    from `normalizePlay` and the step. Do not write a second rule set.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| Section 15 case 1 (section 13.1's `1@A` to `9@A`, then R1 for Morris, then Ripken's four balls and the walk): complete; an `NP` line with no sources (inning 1, home batting, Ripken, 0-0, no pitches), the `sub` (slot 0, position 1), then the walk with count 3-0 and pitches `.BBBB`; each event in exactly one record | an `NP` line given the walk's pitches, the `NP` place unmarked, or the substitution's sources dropped |
| Section 15 case 2 (a ball, a comment, three balls and the walk): an `NP` line holding the first ball (1-0), the `com` record, then the walk line `B.BBB` at 3-0; complete; `2@A#0` in the `NP` line | the first ball in neither place, the defect review `mxpck4b6-uc2nan` found |
| Section 15 case 3 (a ball, observed 2-1, the signaled walk): `NP` with the ball at 1-0, `NP` with an empty field at 2-1, the walk with pitches `B..`, count 3-1 and two awards, written `31,B..VV,IW`; complete | the ball left out, the count at the award written, or the awards counted from 0-0 |
| Section 13.1's signaled walk (a ball, a strike, the signal): `31,BCVVV,IW`; a thrown automatic ball before a signal at 0-0: an `NP` line `10,V,NP`, then `30,V.VVV,IW` | the count at the award (`11`), or a thrown `V` read as an award |
| Claim F6's section 13.9 plays, each on its prefix: P, Q, F, F2, F0, R, M1, M2, M1c, M2c, Mc, McF and T0 written; O and T1 in `leftOut` with `reimportRefused`, the export incomplete | O written with the run, or written without it |
| M2 and R: the uncounted crossing is not in the written play | an uncounted `-H` written |
| The bases-loaded walk-off single of `test/features/step-endings.test.ts` with all three crossings stated: the play normalizes and the step applies it. The runners from first and second stay on base, so the result is `reimportStateDiffers`, incomplete (change 5) | a check that passes any play the step applies |
| A play that fails, with a held pitch before it and a state-changing event after it: records end before it; the pitch and the play get its reason; every later event `reimportStateDiffers` | export going on past a missing play, or the held pitch lost |
| Claim C5's signaled walk at an unknown count: the walk and its held pitches `reimportRefused`, incomplete | a `??` line with `V`s written |
| Section 13.8's prefix A: `gameCalled` in `leftOut` with `notInSubset`, complete | the owner's 2026-12-15 ruling ignored |
| A call with a pitch held, then a comment: the pitch and the call `notInSubset`, the comment written; a call after a failed play: `reimportStateDiffers` | the pitch flushed by the comment, or the call's reason taken from the wrong rule |
| Four balls, a comment, then the walk: the comment `notInSubset`, `30,BBBB,W`, complete; three strikes, a comment, the strikeout: the same; a ball in play, a substitution, the play: the substitution `notInSubset`, the export stops | an `NP` line at 4-0 or 0-3, or a pitch parted from its play |
| Observed counts: a ball then observed 0-0, `reimportRefused` and stop; observed 0-0 as a plate appearance's first event, written, complete; a ball then observed 1-0, written as an `NP` line that imports as nothing, complete. The handoff says whether any reachable equal observed count changes a field other than an `EventRef`; if none does, the test calls ruling 6's predicate directly | a decreasing count written, or the `EventRef` of `firstEvent` compared |
| An open plate appearance at the end: its pitches `notInSubset`, incomplete | trailing pitches dropped silently |
| A comment with nothing held: one `com` in place; a comment after the game's end: written | a comment flushed into an `NP` line it does not need |
| A left-out comment keeps the export complete (build one after a failing play's stop, in a game whose other left-out events change nothing; or test ruling 12's predicate directly on a comment row) | every left-out event counted as incomplete |
| Section 13.5's pitching change mid plate appearance: `NP` with the held pitches, the `sub`, and the next line repeating them whole | the continuation written alone |
| Section 13.6's extra half: `radj` with the placed runner before the half's first pitch, after any `NP` and `sub` at the half's start; with a `placedRunner` event, it is the record's only source | `radj` with no runner or in the wrong place |
| A pinch runner for the placed runner at the half's start: `NP`, `sub`, then `radj` for the pinch runner; a `presadj` then a `placedRunner` choice: the `radj` before the `presadj`, the choice `notInSubset` and stop; a game whose rows end just after a `placedRunner` choice: `radj` written with it as its source | the ordering conflict the task review found, or the choice in no place |
| A foul-fly error, then the batter's next pitches: `CF,FLE3` then `CF.B` | the 2019 marker missing |
| A runner play making the third out, then the next half's batter: no marker or pitch from the earlier plate appearance | a field that runs on into the next plate appearance |
| A pinch hitter mid-count: `NP`, `sub` (position 11), then the next line repeating the plate appearance's pitches whole under the new batter | the earlier pitches dropped or the old batter named |
| A runner play then the batter play in one plate appearance, each on a new pitch: both count fields before the line's last pitch (`22,FBBFFB,WP.1-2`, then `32,FBBFFB.B,W`), the marker in the later line only; a runner play with no new pitch: the count before the play | the marker in its own line, or the count after the pitch |
| A `responsibilityOverride`: a `presadj` record with the pitcher and base | the override dropped |
| Opening records for section 13.1's setup (with a DH), for one without, for a two-way starter (his slot with position 10, then slot 0 with position 1). Also for a setup where only one team has a DH (`usedh,true`) | `usedh` or the slot-0 pitcher missing |
| `ExportHeader`: 2023-02-29 refused, 2024-02-29 accepted, year 999 and 10000 refused, number -1, 3 and 1.5 refused | a date or number out of range accepted |
| Identity: a corrected event appears in `sources` with its original entry and its active version, which differ; a retracted event appears nowhere | the original version cited, or a retracted event listed |
| Refusals: a refused row gives `ExportOfInconsistentGame` with its ref; claim R13's three ledgers give `ExportOfRefusedSetup` with the setup and version it names | a projection of a game with no state |
| Property P16 on generated games: every effective event is in exactly one record's `sources` or in `leftOut` | an event counted twice or never |
| The same generated games: incomplete exactly by ruling 12's predicate, computed in the test from the replay rows | the predicate inverted or ignored |
| Every fixture above that projects: `encodeEventFile` accepts the records, and the text of cases 1 to 3 equals a literal in the test. A refusal has no records to encode | a projection the writer refuses |

Generated games. `playScript` (`test/support/games.ts`) gives step attempts,
refused ones included, and `generated-decisions.ts` mostly comments,
strikeouts and calls; neither gives a `Game`. Build valid games for the two
properties by keeping the applied attempts and folding them into a ledger, from
those generators and the late-game one (`test/support/late-games.ts`), and
extend the support generators where a class is missing. Over each run, assert
that the sample holds at least one of each: a signaled walk at a known count and
one at an unknown count, a comment between pitches, a substitution, an extra
half with a placed runner, a called game, and both result kinds.

Before the handoff, break the projection three ways and record the assertion
that fails: drop the held events of a failing line from `leftOut` (case 2's
shape on a failing play); count `gameCalled` as incomplete (prefix A); write the
recorded play's uncounted crossings (M2).

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- In `src/domain/export.ts`, add the types of rulings 1 and 2 and change the
  comment of `PitchMarker` (ruling 8). Add `src/features/export.ts` and the
  modules it needs beside it, with tests under `test/domain/` and
  `test/features/`. Tests may import `src/format/retrosheet/` for the encoding rows. Build games
  from the fixtures of `test/support/worked/`. Register `LeftOutReason` and
  `ExportResultKind` in `eslint.config.js` and `test/support/vocabulary-inventory.ts`,
  and raise the TSDoc gates' minimums. Change nothing else in `src/`.
- Raise the minimum of `test/docs/tagged-error-fields.test.ts` for the two new
  refusals.
- The refusals are tagged errors with no field named `line`, `message` or
  `cause` (`test/docs/tagged-error-fields.test.ts`).
- TSDoc on every export and every property. No cast, non-null assertion, `throw`
  or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass, and the three broken versions each failed its assertion.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`.
- The handoff lists any design point the code had to read a second way.

## Task review

Codex reviewed this task on 2026-12-18 (`mxtepcts-wcr7zo`), with eight findings,
all accepted. F1 became ruling 4's exception for a pitch that ended the count,
and the batter play's count from the field's last pitch (ruling 8). F2 became
ruling 6's two branches, F3 ruling 7's `radj` placement, F4 the foul-fly error
marker (change 4), and F5 the walk-off row and change 5. F6 became ruling 11's
call rules, F7 the paragraph on generated games, and F8 the further rows. The
coordinator checked F4 over 2010 to 2023 as well: the dot is the convention from
2019 on only. The review left two points to the owner: the walk-off
crossing, which the owner already answered as the design's open question 7
(change 5), and the writer refusals left outside the input domain.
