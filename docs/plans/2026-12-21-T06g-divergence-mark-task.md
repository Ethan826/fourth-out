# T06g: a mark for a play the rules let stand

Task kind: a change to Domain and Features. Spec: the owner's design change of
2026-12-18, `docs/plans/2026-12-18-rule-divergences-design.md`, items 1 to 4.
Its item 5, the Retrosheet `com` record, is a separate later task (T09h). The
coordinator writes the change into sections 7, 7.8, 8.3 and 8.6 of
`docs/plans/2026-12-13-event-model-design.md` at landing.

## Task

The step refuses four kinds of play that the Official Baseball Rules let stand
once the game moves on (rule 8.02(c) for a missed count; rule 5.10(d) read with
rule 4.03(c) for an unnoticed re-entry). Retrosheet's comments document 28 such
plays in the 2010 to 2019 and 2023 files. The owner chose an explicit mark on
the event, kept at game level. Today the refusals are:

- `WalkWithoutFourBalls` and `StrikeoutWithoutThreeStrikes`, from `countShort`
  (`src/features/plate-appearance.ts:207-230`);
- `PitchAfterPlateAppearanceEnded`, from `pitchAfterEnd` (`:137-148`), for a
  pitch or an observed count after the plate appearance's pending result is
  set;
- `ReentryNotAllowed`, from `checkSubstitution`
  (`src/features/substitution.ts:218-220`).

## Input domain

Every event the step takes today, each with or without the new field. A mark is
allowed only on the event kinds below, by the schema: a `BatterPlay`, a
`Pitch`, a `Substitution`. Every unmarked event behaves exactly as today.

## Rulings

All are the coordinator's, settled, applying the owner's design.

1. **The vocabulary.** `RuleDivergence`, a `Schema.Enum` in a new Domain
   module, with members `MissedCountWalk`, `MissedCountStrikeout`,
   `MissedCountContinued` and `ImproperReentry`, registered in `vocabularies`
   in `eslint.config.js` and in the gate's inventory
   (`test/support/vocabulary-inventory.ts`). A Domain table gives each kind its
   rule as text: `8.02(c)` for the three count kinds, `5.10(d)` for re-entry.
2. **The fields.** Each is optional (`Schema.OptionFromOptionalKey`), so every
   existing encoded event decodes unchanged and encodes byte for byte as
   today:
   - `BatterPlay.divergence`: `MissedCountWalk` or `MissedCountStrikeout`;
   - `Pitch.divergence`: `MissedCountContinued` with `umpireCount`, whose
     `balls` and `strikes` use the bounded `Balls` and `Strikes` schemas
     (`src/domain/pitch.ts:105-117`, 0 to 3 and 0 to 2), never `KnownCount`,
     which admits a terminal count;
   - `Substitution.divergence`: `ImproperReentry`.
   Any other kind on an event, a missing `umpireCount`, or an out-of-range,
   fractional or null count fails to decode, as do excess keys under the
   schemas' existing policy. Each field has its TSDoc comment.
3. **The step.** A marked event is applied only where the unmarked event would
   be refused with the matching refusal, and as follows:
   - `MissedCountWalk`: a walk or pitched intentional walk that `countShort`
     would refuse with `WalkWithoutFourBalls` is applied as a walk on that
     count, with every later check of the play (runners, awards) as today;
   - `MissedCountStrikeout`: likewise for a strikeout that `countShort` would
     refuse with `StrikeoutWithoutThreeStrikes`;
   - `MissedCountContinued`: a pitch that `pitchAfterEnd` would refuse while
     the pending result is `fourthBall` or `thirdStrike` sets the count to
     `umpireCount` and the pending result to `open`, then applies as a pitch on
     that count, its third-strike eligibility (`src/features/third-strike.ts`)
     read from that count. With `ballInPlay` or `pitchHitBatter` pending, the
     refusal stands: no count was missed;
   - `ImproperReentry`: a substitution refused with `ReentryNotAllowed` is
     applied, and every other substitution check still runs, with one
     adjustment: `checkSlot` (`src/features/substitution.ts:113-126`) requires
     the named slot to equal the slot the player held, but not that he is that
     slot's current batter, since the player he displaces is in it. This is
     rule 5.10(a)'s one slot, and the documented case, Chris Young in
     `BOS201708250`'s ninth (`2017BOS.EVA`), returns to slot 7. Any other slot
     is `BattingSlotChanged`.
   A marked event the step would have applied unmarked is refused with a new
   `DivergenceNotNeeded` (`event`, `kind`), in Features beside the other
   inconsistencies; so is a count mark while the count is not checked (no
   pitch recorded or no known count). A marked event the step would refuse
   unmarked with any refusal the mark does not match keeps that refusal, and so
   does a matching mark on an event a later check refuses, so a mark never
   hides another problem.
4. **The lineup after a re-entry.** On a marked re-entry the player leaves
   `lineup.left` (`src/features/substitution-lineup.ts:117-165`) and is in the
   game; a later substitution removes or moves him as it would any player, and
   adds him to `left` again when he leaves. A later unmarked re-entry of him is
   then `ReentryNotAllowed`.
5. **The game-level list.** A replayed game (`ReplayResult.enums.Replayed`,
   `src/domain/replay.ts:55-68`) gains `divergences`: for each applied marked
   event among the effective events, in replay order, its effective `EventRef`,
   its kind and its rule. Refused events and events after an error add nothing.
   A correction, retraction or undo changes the list exactly as it changes the
   effective events. Empty for a game with no marks; never stored in the
   ledger. Existing exact expectations of a replay
   (`test/support/decision-model.ts`, `test/support/worked-decisions.ts:65`,
   `test/features/decide-setup-refusals.test.ts:85-98`) gain the empty list.
6. **Export, until T09h.** The projection (`src/features/export.ts`) leaves
   every applied event with a divergence out, with reason `notInSubset`,
   whatever its kind: batter play, pitch or substitution. The export is then
   incomplete. Unmarked events are written exactly as today.
7. **Mechanical updates.** The checker's direct event constructors and its
   exact expectations (`tools/chadwick/pitches.ts:63-64`,
   `test/chadwick/pitches.test.ts`) gain `divergence: Option.none()`; the
   checker never sets a mark in this task. The numeric-path gate
   (`test/domain/inspection.test.ts:209-240`) gains the two `umpireCount`
   paths.
8. **The handoff file.** Every mark kind round-trips through the event codec
   and the handoff format (T07b).
9. **Not changed.** The count rules of section 8.3, the award rules of section
   7.7, and every other refusal. A marked plate appearance follows the same
   rules as any other once the mark has set its count.
10. **Design text at landing.** The coordinator writes the change into sections
    7, 7.8, 8.3, 8.6, 8.7 (the replay result) and 9 (the vocabulary), and
    corrects `docs/backlog.md:635-638` to the approved design's manual marking
    of imported divergences.

## Tests

Refusals are asserted as whole payloads.

| Fact | Counterexample that would pass without it |
| --- | --- |
| Every encoded event in the existing fixtures decodes and re-encodes byte for byte as before | the new field written as an explicit empty value |
| Each mark kind round-trips through the event codec and the handoff file | a kind dropped on save |
| Decoding refuses: a kind not allowed on the event, `umpireCount` missing, 4 balls, 3 strikes, 1.5, null, an unknown kind | the fields typed as any value |
| A walk on 3-2 marked `MissedCountWalk`: applied, the batter at first, one `divergences` entry with its ref, kind and `8.02(c)`; unmarked: `WalkWithoutFourBalls` | the mark ignored, or no entry |
| A pitched intentional walk on 3-1 marked `MissedCountWalk`: applied | the rule limited to plain walks |
| A walk on four balls marked: `DivergenceNotNeeded`; a marked walk with no pitch recorded: `DivergenceNotNeeded` | a mark accepted where nothing diverges |
| A marked walk whose runner outcome another check refuses: that refusal | the mark skipping later checks |
| A strikeout on 2-2 marked `MissedCountStrikeout`: applied, entry listed; unmarked: `StrikeoutWithoutThreeStrikes` | the strikeout kind unwired |
| A strikeout on 2-2 marked `MissedCountWalk`: `StrikeoutWithoutThreeStrikes` | the real refusal hidden |
| `BSBBCFB` then `B` marked with 3-2 then a walk: the walk applied; unmarked, the eighth pitch is `PitchAfterPlateAppearanceEnded` | the mark unwired |
| `BSBBCFB` then `F` marked with 3-2: the plate appearance open at 3-2, and a further `B` and a walk are applied | the umpire's count applied after the pitch, or the pending result kept |
| A marked pitch after a third strike with 2 strikes held by the umpire, then a swinging strike with first base open: the third-strike eligibility read from the umpire's count | eligibility read from the true count |
| A marked pitch with `ballInPlay` or `pitchHitBatter` pending: `PitchAfterPlateAppearanceEnded`; a marked pitch while open: `DivergenceNotNeeded` | the mark accepted where no count was missed |
| An observed count after the plate appearance ended: `PitchAfterPlateAppearanceEnded` | the mark's rule widened |
| A departed player's substitution into the slot he held, marked: applied, the player in the lineup, entry listed with `5.10(d)`; unmarked: `ReentryNotAllowed` | re-entry unwired |
| The same into another slot, marked: `BattingSlotChanged` | the slot rule dropped |
| A marked substitution of a player who never left: `DivergenceNotNeeded`; a marked re-entry failing another check (pitcher return): that check's refusal | the mark skipping other checks |
| After a marked re-entry: a later substitution removes him, he is in `left` again, and a second unmarked re-entry is `ReentryNotAllowed`; a later position change for him is applied | his departure status wrong |
| A game with two marks lists both in replay order; a refused marked event and one after an error are not listed | marks collected from the ledger |
| A retraction or correction of a marked event, and an undo, change the list to match the effective events, with their exact references | a list that ignores the ledger's edits |
| The state at a point before and after a marked event (T06c) agrees with the replay's rows | a mark that changes only the final state |
| A game with a marked batter play, with a marked pitch, and with a marked substitution, each projected for export: the event in `leftOut` with `notInSubset`, the result incomplete; the same games unmarked export as today | a marked event written as complete |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code`
  and `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Change `src/domain/`, `src/features/` (the export projection only as ruling
  6 says), `eslint.config.js` (only to register the vocabulary),
  `tools/chadwick/` only as ruling 7 says, and tests and support under
  `test/`. Change nothing in `src/format/` or `docs/`. Raise the gates'
  minimums in `test/docs/` for new exports and properties.
- Existing tests change only as rulings 1, 5 and 7 say: an added empty field
  or inventory entry, with exact equality kept. List each in the handoff.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
  Each new test within 1,250 ms alone (AGENTS.md, "Commands").

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- The coordinator's check: `bun run chadwick:check` gives a per-game index
  equal to `data/cwevent/check-report-before-T06g.md`'s, since no checker
  translation sets a mark yet.
- The handoff lists each new export, the files changed, and each existing test
  or fixture changed.

## Task review

Review `mxxtgggv-qqgvnp` (2026-12-21) had twelve findings, answered here: F1,
a marked re-entry keeps its own slot without being its current batter (ruling
3); F2, the departure status (ruling 4); F3, only `fourthBall` and
`thirdStrike` (ruling 3); F4, the projection leaves marked events out (ruling
6); F5 to F7, mechanical updates (rulings 1, 5 and 7); F8, a reset that
continues and third-strike eligibility (Tests); F9, the other checks around a
mark (ruling 3, Tests); F10, the list from effective applied events (ruling 5);
F11, bounded counts and decoding refusals (ruling 2); F12, sections 8.7 and 9
and the backlog at landing (ruling 10).
