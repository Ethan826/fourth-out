# V01: vocabularies as Effect schemas, with orders derived from them

Task kind: refactor with no change in behavior. It comes between T05 and
T06 (owner, 2026-12-16). Background: "How unions and orders are defined"
in `docs/backlog.md`, and github.com/Ethan826/skills/issues/13.

## Task

Every closed vocabulary registered in the lint is a plain `as const`
record, and a schema is made from it with `Schema.Literals(Rec.values(Bases))`. That gives each
vocabulary two names and loses the order of its members from the type, so
the code rebuilds orders by hand as numeric ranks. Make the Effect schema
the one definition, and derive the orders from it.

```ts
// before
export const Bases = { First: "first", Second: "second", Third: "third" } as const
export const Base = Schema.Literals(Rec.values(Bases))
export type Base = typeof Base.Type

// after
export const Base = Schema.Enum({ First: "first", Second: "second", Third: "third" })
export type Base = typeof Base.Type
```

A member is `Base.enums.First` where it was `Bases.First`. Two cases
differ: `LedgerRefusalTags` is a record with no schema today, and
`StealBase` is already a schema of part of `PlateBase`.

## The properties to build to

1. **Nothing changes outside the code.** Every input decodes, encodes,
   folds and steps to the same value or the same refusal. Every stored
   string is the same, and so is the order of every encoded list. For a
   decoder or encoder, the same refusal means the same formatted message
   and path. The issue object inside Effect's `SchemaError` changes from a
   union's to an enum's, and no code here reads it.
2. **One definition.** Each vocabulary has one exported value, the schema,
   and one type of the same name. No plain record of its members stays.
3. **No bare strings.** A member is written by name everywhere outside its
   own definition.
4. **Comparisons use an `Order`.** This covers places, roles and refusals.
   No module exports a number for a caller to compare.

## Rulings (owner's decisions are marked; the rest are the coordinator's)

1. **Owner: the form** is `Schema.Enum`, with named members and no bare
   strings. The vendored skill effect-v4 still describes the old form, and
   so does "Closed vocabularies" in AGENTS.md. For this task the rulings
   here win over both. The coordinator re-vendors the new skill and
   corrects AGENTS.md when this lands.
2. **Scope.** All 26 vocabularies registered in `eslint.config.js`, and
   `LedgerRefusalTags` in `src/features/refusals.ts`, which becomes
   `LedgerRefusalTag`. `LaterTranches` stays as it is, because T06 removes
   it.
3. **Names.** The schema keeps the singular name it has now, and the plural
   constant goes. Member names and strings do not change. One exception:
   `SubstitutionRole` already names the tagged role with its position, so
   that schema and type stay, and `SubstitutionRoles` becomes
   `SubstitutionRoleTag`. A vocabulary that has no type alias today, such
   as `GameEventKind`, gets one.
4. **Unions built from others.** `PlateBase` and `RunnerOrigin` spread
   `Base.enums`, and keep the order of their members. `StealBase`, a part
   of `PlateBase`, is a `Schema.Enum` whose members come from
   `PlateBase.enums`.
5. **The order helper.** One function in `src/domain/vocabulary.ts` gives
   the `Order` of a vocabulary's members, as its definition lists them:

   ```ts
   export const memberOrder = <Members extends Readonly<Record<string, string>>>(
     vocabulary: { readonly enums: Members },
   ): Order.Order<Members[keyof Members]> => {
     const members: ReadonlyArray<string> = Rec.values(vocabulary.enums)
     const positionOf = (value: string) =>
       Option.getOrElse(
         Arr.findFirstIndex(members, (member) => member === value),
         () => Arr.length(members),
       )
     return Order.mapInput(Order.Number, positionOf)
   }
   ```

   It is the example of the released skill (v2.4.0).
6. **Places.** `src/features/places.ts` exports an order of where a runner
   begins, from `RunnerOrigin`, and an order of where he ends, from
   `PlateBase`. The second compares distance only, so out at second and
   safe at second are equal in it, and its name says so, as in
   `byDistance`. `originRank` and `destinationRank` go, with the numeric
   constants behind them. `baseOrder` and `originOrder` are read from
   their schemas. `oneBaseAhead` stays a table, since the step after third
   is home, which is no `Base`.
7. **Refusals.** `src/features/refusal-order.ts` orders roles and tags with
   `memberOrder`. The order of every reported list of refusals stays the
   same.
8. **Nothing more.** Add no order that no code uses. Add no text form: the
   skill derives one with `Schema.toFormatter`, and nothing here needs one
   yet, so the coordinator records it in the backlog.
9. **The coordinator's part:** the role draw, the timing, `bun run engine`,
   the re-vendoring after this lands, and every edit under `docs/` and in
   AGENTS.md, the design's old-form statements included.

## Out of scope

Any change in rules, refusals or formats; the tags of tagged errors
outside `LedgerRefusalTags`; the vendored files; everything under `docs/`.

## Tests

| What | How | What it would catch |
| --- | --- | --- |
| Strings | `test/domain/vocabularies.test.ts` compares every vocabulary with the names in `eslint.config.js`, which stay as they are. `StealBase` and `LedgerRefusalTag` are not registered there, so a test pins their members by hand | a changed or lost string |
| One definition | that test also asserts that each constant is an Effect enum, by the tag of its schema's AST, since a plain object can have an `enums` property too; and that no module under `src/` exports, or declares with `as const`, a second record of a vocabulary's strings | a record left behind, or a plain object with `enums` |
| Bare strings | a test that reads the modules the lint exempts, the ones that define a vocabulary, and finds each member's string once; and that finds no tag of `LedgerRefusalTag` as a bare string outside its definition | a bare string where the lint does not look |
| Order of members | the members of `Base`, `PlateBase`, `RunnerOrigin`, `ReferenceRole`, `PlayMark` and `LedgerRefusalTag` against lists written by hand, with named members | a reordered definition, which would change an encoded list or a report |
| `memberOrder` | every pair of members of `PlateBase` and `ReferenceRole`, by hand-written position; a vocabulary whose spelling order differs from its written order | an order by spelling |
| Places | every pair of the 8 destinations, against a table written by hand; every pair of origins | a wrong order, or out and safe told apart |
| Encoded marks | a play with all eleven marks, given in reverse, encodes them in the written order | an encoder that takes its order from elsewhere |
| First bad mark | a play with two marks its outs do not bear out gives the one written first | a check that takes its order from elsewhere |
| Reported refusals | cases where only the tag, only the identifier, and only the role decides the order, each given in reverse | a sort that ignores one of the three and passes on a stable input |
| Codec refusals | one wrong string for each vocabulary that a stored event or setup holds: the formatted message and path, written by hand from today's output | a changed refusal |
| Everything else | every existing test, with only the changes the rules below allow | a change in behavior |

Write the new tests of order before the code they test, and see them fail.
Before the handoff, break the code in three ways, one at a time, and
record the assertion that fails for each: `Throw` and
`InsideTheParkHomeRun` swapped in `PlayMark`; home ahead of third in the
order of where a runner ends; `memberOrder` sorting by spelling, seen on
parent and anchor of `ReferenceRole`. Restore the code each time. The
handoff also shows, by file and line, that `baseOrder`, `originOrder` and
both orders of places are read from their schemas, since a hand-written
order would pass these tests.

`Schema.Enum` may draw random values in a different order from
`Schema.Literals`. If a test with fixed seeds no longer meets a case it
must show, change its seeds and say so in the handoff. Never drop or
weaken the assertion.

## Rules

- Follow AGENTS.md, except where ruling 1 says otherwise. Load the skills
  `effect-v4`, `readable-functional-code` and `decision-core-architecture`
  first.
- Change files under `src/` and `test/`. In `eslint.config.js` change only
  the `constant` names in `vocabularies`. In `test/docs/tsdoc.test.ts`
  change the minimum and its comment. The handoff counts the exports
  removed and added (plural constants, ranks, orders, `memberOrder`, type
  aliases), and the minimum is 406 plus the difference.
- An existing test changes only in the names it uses, apart from the
  additions the table asks for and two changes the enums force. The schema
  walker in `test/domain/inspection.test.ts` learns to read an enum of
  strings, and still reports a numeric member and any form it does not
  know. `test/support/vocabulary-inventory.ts` lists the schemas
  themselves, and the checks on it keep what they assert: registration,
  shared base strings, disjoint vocabularies and one module each. No
  assertion is dropped or loosened.
- New files stay under 250 lines and 80 columns, and so do the files T04
  and T05 added. No other file gains a line over 80 columns, except a row of
  `vocabularies` in `eslint.config.js`.
- No dependency, `throw`, cast, non-null assertion or lint comment.

## Done when

- Every row of the test table passes, and the three broken versions each
  failed a test.
- `rg "Schema\\.Literals\\(" src` finds nothing, and no plural constant of
  ruling 2 is left in `src/` or `test/`.
- `bun run check` and `bun run test` pass, exactly as written, with at
  least 850 tests. The coordinator also runs `bun run engine`.
- The handoff lists every file changed for a reason other than a rename.
