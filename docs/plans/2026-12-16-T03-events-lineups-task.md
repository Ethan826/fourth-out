# T03: the game's events and the starting lineups

Task kind: domain logic; input boundaries (the schemas). Spec: sections
7.1 to 7.6, 7.8, 7.9 and 9 of
`docs/plans/2026-12-13-event-model-design.md`, with claims L1, V1, V2 and
the lineup-card part of R10 in section 14. Build plan:
`docs/plans/2026-12-15-core-build-plan.md`.

## Task

Write the types and schemas for everything a scorer can record, and for
the setup of a game. Write the check of a starting lineup. Then give the
ledger of T02 its real content: a game's entries are
`Entry(GameSetup, GameEvent)`.

## The properties to build to

1. **One typed form.** Every value of `GameEvent` and `GameSetup` that
   the schemas decode has the form that section 7 describes, and a value
   that section 7 rules out by its shape alone has no typed form. Decoding
   an unknown value gives that form or a schema error. It never fills in,
   trims or drops anything; an unknown field is an error.
2. **Round trip.** For every value of either schema, encoding and then
   decoding gives an equal value.
3. **The card check.** For every `GameSetup`, `checkLineupCards` succeeds
   exactly when both cards meet the relations of section 7.8, and
   otherwise reports one broken relation, chosen by a fixed order.

Whether an event is legal at its place in a game is the step's question,
and T04 to T06 answer it. This tranche asks only about one event, or one
card, by itself.

## Rulings (coordinator, 2026-12-16)

1. **Modules.** Those of the design's section 10: `players.ts`,
   `bases.ts`, `positions.ts`, `pitch.ts`, `plays.ts`, `game.ts` and
   `events.ts` in `src/domain`. The card check goes in
   `src/features/lineup-card.ts`. `src/domain/game-ledger.ts` applies T02's
   `Entry` and `EffectiveGame` to the real setup and event.
2. **Vocabularies of this tranche:** `GameEventKinds`, `Teams`, `Bases`,
   `PlateBases`, `RunnerOrigins`, `DestinationKinds`, `FieldingPositions`,
   `SubstitutionRoles`, `IllegalLineupReasons`, `PitchOutcomes`,
   `RunnerPlayKinds`, `RunnerPlayTimings`, `BatterResults`,
   `BattedBallTypes`, `PlayMarks`, `RunMarks`, `RbiMarks`, `RulesProfiles`
   and `CallReasons`. The others in section 9 describe what replay or a
   codec works out. They land with the tranche that does so.
3. **Shape rules the types hold.** A batting slot is 1 to 9. A card has
   exactly nine slots, and a player at each of the nine positions, so
   `positionUnfilled` cannot happen and leaves `IllegalLineupReasons`; the
   coordinator corrects the design. `forceRemovedAtOut` exists only on an
   `out` destination. `order` is a positive integer. An observed count is
   0 to 3 balls and 0 to 2 strikes. A runner play's part has a base
   exactly when its kind has one in Retrosheet: second, third or home for
   a stolen base, a caught stealing and a pickoff caught stealing; first,
   second or third for a pickoff; none for the other five. The outcomes
   of a play hold at most one per runner. `marks` is a set.
4. **Absent facts** use `Option` in the decoded type and a missing key in
   the encoded one. "None" is never a string.
5. **The order of reasons.** Visitors before home, then the order of
   `IllegalLineupReasons` in section 9. The result gives the team and the
   reason. T06 adds the entry identifiers of `IllegalLineup`.
6. **Players** are compared by `PlayerId` alone (claim V2). Two entries on
   a card with one identifier and different names are one player.
7. **One more test for T02.** Add the case that `docs/backlog.md` records
   under "Overruled in T02" to `test/features/tamper.test.ts`.

## Out of scope

The state, the step, the count effects of pitches, default outcomes,
substitutions during a game, codecs for Retrosheet or the handoff, and
scoring credit. A finding about one of these is Later work for its
tranche. A defect in the listed sections that the code exposes is in
scope: follow the rule that the worked examples support, and say so in
the handoff.

## Tests

Write each test before the code it tests.

Must be refused by the schemas, each as its own case that asserts where
in the value the error is:

| Layer | Cases |
| --- | --- |
| Vocabulary | an unknown value in a field of each vocabulary above; a Retrosheet letter in place of a word; a value in the wrong case; a value with a space after it |
| Shape | a missing field and an unknown field for each event kind; a number written as text; an empty list where one item is required; an empty `PlayerId` |
| Range | slot 0, 10 and 1.5; order 0; 4 balls; 3 strikes; eight and ten batting slots; a missing position |
| Combination | `forceRemovedAtOut` on a runner who is safe; a stolen base of first; a pickoff at home; a wild pitch with a base; a stolen base with none; two outcomes for one runner; a repeated mark |

Near misses that must decode: a play that states no runner outcomes; every
runner outcome at once; a substitution with no slot; a comment with an
empty text and one with several lines; a name that is not ASCII; the two
kinds of intentional walk, which stay distinct.

The card check:

| Case | Expected |
| --- | --- |
| No DH; a separate DH; the starting pitcher as DH | accepted, for each team |
| One failing card for each reason, for each team | that team and that reason |
| Both cards wrong | the visitors' |
| Two reasons on one card | the first in the order |
| One player at two positions, under each kind of lineup | the reason the relations give, written out in the test |
| One identifier under two names | one player |
| A property: a generated legal card with one player replaced, or two swapped between the order and the field | agrees with a second check in `test/features`, written from the set relations of section 7.8 |

Also:

- Every event of the worked examples in sections 13.1 to 13.11 written as
  a value, in one fixture module per section, decoded from its encoded
  form. Later tranches replay these fixtures, so each one follows the
  section's table exactly.
- `foldLedger` over section 13.1's ledger with its real content.
- Claim V1: no string in two vocabularies apart from the values spread
  from `Bases`, and the live lint registrations equal the objects' values.
- Claim V2 and claim L1 as schema inspections over `GameEvent`,
  `GameSetup` and the entry schema.
- The round trip as a property over arbitraries made from the schemas.

Before the handoff, break the code in four ways, one at a time, and
record which test fails for each: allow unknown fields; compare players by
name; accept a pitcher in the batting order beside a DH; let a base be
optional on every runner play. Restore the code each time.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`,
  `readable-functional-code` and `decision-core-architecture` first.
- Add or change files under `src/domain`, `src/features`, `test/domain`,
  `test/features` and `test/support`. In `eslint.config.js` change only
  `vocabularies`. In `test/docs/tsdoc.test.ts` change only the minimum.
  T02's modules change only where ruling 1 needs it.
- No dependency, `throw`, cast, non-null assertion or lint comment.
- TSDoc on every export, with the rule of the design it implements.

## Done when

- Every row above is a passing test, and the four broken versions each
  failed one.
- `bun run check` and `bun run test` pass, exactly as written. The
  coordinator also runs `bun run engine`.
- The handoff lists every departure from the design and why, and any
  defect found in it.
