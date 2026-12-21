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
   in `eslint.config.js`. A Domain table gives each kind its rule as text:
   `8.02(c)` for the three count kinds, `5.10(d)` for re-entry.
2. **The fields.** Each is optional (`Schema.OptionFromOptionalKey`), so every
   existing encoded event decodes unchanged and encodes byte for byte as
   today:
   - `BatterPlay.divergence`: `MissedCountWalk` or `MissedCountStrikeout`;
   - `Pitch.divergence`: `MissedCountContinued` with `umpireCount`, a known
     count (balls 0 to 3, strikes 0 to 2);
   - `Substitution.divergence`: `ImproperReentry`.
   A value of another kind on an event fails to decode. Each field has its
   TSDoc comment (AGENTS.md, "Documentation").
3. **The step.** A marked event is applied only where the unmarked event would
   have been refused with the matching refusal, and as follows:
   - `MissedCountWalk`: a walk or pitched intentional walk that
     `countShort` would refuse with `WalkWithoutFourBalls` is applied as a
     walk on that count;
   - `MissedCountStrikeout`: a strikeout that `countShort` would refuse with
     `StrikeoutWithoutThreeStrikes` is applied as a strikeout on that count;
   - `MissedCountContinued`: a pitch that `pitchAfterEnd` would refuse sets the
     count to `umpireCount` and the pending result to `open`, and then applies
     as a pitch on that count. On `32,.BSBBCFBB,W` the seventh pitch makes ball
     four; the eighth, marked with 3-2, makes ball four again, and the walk
     stands;
   - `ImproperReentry`: a substitution refused only with `ReentryNotAllowed`
     is applied; the player is in the game until a later substitution removes
     him. Every other substitution check still runs, and any other refusal
     stands.
   A marked event the step would have applied unmarked is refused with a new
   `DivergenceNotNeeded` (`event`, `kind`), in Features beside the other
   inconsistencies. A marked event the step would refuse unmarked with any
   refusal the mark does not match keeps that refusal, so a mark never hides
   another problem.
4. **The game-level list.** A replayed game (`ReplayResult.enums.Replayed`,
   `src/domain/replay.ts:55-68`) gains `divergences`: for each applied marked
   event, in replay order, its `EventRef`, its kind and its rule. Empty for a
   game with no marks. It is derived during replay and never stored in the
   ledger.
5. **Export, until T09h.** Nothing in `src/format/` or the projection changes.
   A marked event is written as today, and the projection's re-import check,
   which has no mark, refuses it, so it is left out with `reimportRefused` and
   the export is incomplete. This keeps the export closed until T09h writes the
   mark.
6. **The handoff file.** A marked event round-trips through the handoff format
   (T07b) with its mark.
7. **Not changed.** The count rules of section 8.3, the award rules of section
   7.7, and every other refusal. A marked plate appearance follows the same
   rules as any other once the mark has set its count.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| Every encoded event in the existing fixtures decodes and re-encodes byte for byte as before | the new field written as an explicit empty value |
| A walk on 3-2 with `MissedCountWalk`: applied, the batter at first, and one `divergences` entry with its ref, kind and `8.02(c)` | the mark ignored, or no game-level entry |
| The same walk unmarked: `WalkWithoutFourBalls`, as today | an unmarked mistake accepted |
| A walk on 4 balls with `MissedCountWalk`: `DivergenceNotNeeded` | a mark accepted where nothing diverges |
| A strikeout on 2-2 with `MissedCountStrikeout`: applied as a strikeout, entry listed; unmarked: `StrikeoutWithoutThreeStrikes` | the strikeout kind unwired |
| A strikeout on 2-2 marked `MissedCountWalk`: `StrikeoutWithoutThreeStrikes` | a mark of the wrong kind accepted, or the real refusal hidden |
| `BSBBCFB`, then `B` marked `MissedCountContinued` 3-2, then a walk: the count before the walk is ball four, and the walk is applied; unmarked, the eighth pitch is `PitchAfterPlateAppearanceEnded` | the umpire's count applied after the pitch, or the pending result kept |
| A marked pitch while the plate appearance is still open: `DivergenceNotNeeded` | a mark accepted on an ordinary pitch |
| An observed count after the plate appearance ended: still `PitchAfterPlateAppearanceEnded` | the mark's rule widened to observed counts |
| A substitution of a player who left the game, marked `ImproperReentry`: applied, the player in the lineup, entry listed; unmarked: `ReentryNotAllowed` | re-entry unwired |
| A marked substitution of a player who never left: `DivergenceNotNeeded`; a marked re-entry that also fails another substitution check: that check's refusal | the mark used to skip other checks |
| A later substitution removes the re-entered player as it removes any player | the re-entered player held in the game |
| A game with two marks lists both in replay order; a game with none lists none | a list that keeps only the last |
| The state at a point before and after a marked event (T06c) agrees with the replay's rows | a mark that changes only the final state |
| A marked event round-trips through the handoff file with its mark | the mark dropped on save |
| A game with a marked play, projected for export: the play in `leftOut` with `reimportRefused`, the result incomplete | a marked play written as complete |
| An event with a kind not allowed on it (for example `ImproperReentry` on a pitch) fails to decode | the fields typed as any kind on any event |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code`
  and `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Change `src/domain/`, `src/features/`, `eslint.config.js` (only to register
  the vocabulary), and tests under `test/domain/`, `test/features/` and
  `test/format/` (the handoff round trip). Change nothing in `src/format/`,
  `tools/` or `docs/`. Raise the gates' minimums in `test/docs/` for new
  exports and properties.
- No existing test changes, except to add a field to a fixture where a type
  now requires it; list each such change in the handoff.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
  Each new test within 1,250 ms alone (AGENTS.md, "Commands").

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- The coordinator's check: `bun run chadwick:check` gives a per-game index
  equal to the baseline's, since no checker translation sets a mark yet.
- The handoff lists each new export, the files changed, and any fixture
  changed.
