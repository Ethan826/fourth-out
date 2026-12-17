# T06e: a comment on every property

Task kind: documentation and its gate, with no change in behavior. It comes before
T07, so that new types are written under the new gate. Rule: the owner,
2026-12-17, "Documentation should be property level."

## Task

A type's comment in `src/` explains some of its fields in one block, and the
fields have no comments. `PlateAppearanceState` in `src/domain/state.ts` is the
owner's example: a long block above the type covers eight of its twelve fields, and
`pitchers`, `batters`, `pitcherParticipated` and `batterParticipated` are never
mentioned. An editor shows nothing when a reader points at a field, and nobody
notices a field left out.

On 2026-12-17 the exported declarations of `src/` had 340 properties in 35 files,
discriminants aside, and none had a comment of its own. Give each one a comment,
and make the TSDoc gate fail on a property without one.

## The properties to build to

1. **The comment is where the reader points.** Each property says what it holds.
   It also gives its unit or range, when it is none or empty, and the rule behind
   it, where those are not plain from its name and type.
2. **The type's comment says what the whole is.** Nothing said about one field
   stays there. A rule that ties several fields together may.
3. **No fact is lost.** Every fact and citation in today's comments is still
   there, on the property it is about.
4. **Every comment is true.** It says what the code does today. Read where the
   field is set and read before writing it.
5. **Only comments change in `src/`.** With comments removed, every file there is
   the same as before.

## Rulings

The rest are the coordinator's; the owner's rule takes effect as quoted.

1. **What counts as a property.** In an exported declaration of `src/`: each
   property of an interface or of an object type, at any depth, unions and the
   type argument of an error class included; each field of a `Schema.Struct`,
   `Schema.TaggedStruct` or `Schema.Class`; and each field of an exported record
   of schema fields, such as `pitchFields`.
2. **What does not.** A `_tag`, whose name says what it is. The members of a
   `Schema.Enum`, since a comment such as "a ball" on `Ball` would add nothing;
   the vocabulary's own comment explains the members that need it. The entries of
   a lookup table, such as `countEffectOf`. Function parameters, and declarations
   that are not exported.
3. **Short and specific.** One sentence does for most. A comment that only
   repeats the name and the type, such as "The event." on `event: EventRef`, is a
   defect: say which event. The same field in many refusals may have the same
   sentence when it means the same.
4. **The gate** is `test/support/tsdoc-gate.ts`, which reads the syntax tree.
   It reports each property of ruling 1 without a comment as
   `Type.property: no TSDoc`. It counts the properties it checks, and
   `test/docs/tsdoc.test.ts` sets a minimum for that count, as it does for
   exports. A comment counts by the rule the gate has now for exports.
5. **Schema fields.** Where a type comes from a schema, the comment goes on the
   schema's field. Editors show it on the decoded type too, as the coordinator
   checked with the TypeScript language service.
6. **Citations** of earlier sessions' rulings move with their facts. Never cite a
   ruling of this task.

## Out of scope

Comments in `test/`, comments on private declarations, names, and any defect found
in the code. Report a defect in the handoff and leave the code alone.

## Tests

| The gate must | A source that shows it |
| --- | --- |
| Report a property with no comment | One each: an interface; an object type alias; a member of a union; a nested object type; an error class's type argument; `Schema.Struct`; `Schema.TaggedStruct`; a struct inside another call; a record of schema fields |
| Report an empty comment, and a line comment | `/** */` above a property, and `// note` |
| Not count the type's comment as the property's | A long comment on the interface that names the field |
| Pass what ruling 2 leaves out | `_tag`, an enum's members, a lookup table, a private interface |
| Fail when it finds too few properties | A scan below the minimum |
| Find them all | The count over `src/` is at least the minimum, set to the number found |

The gate's existing tests stay as they are. Write the new ones first.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `humanized-prose-review` if it is there.
- Run `bun run check` and `bun run test` directly, exactly as written. This target
  has no `tl-test`, whatever the brief says.
- Change comments under `src/`, `test/support/tsdoc-gate.ts` and
  `test/docs/tsdoc.test.ts`. Nothing else.
- Plain American English. Say "the batter", not "he" or "his", in new text.
- New lines stay under 80 columns. A file may pass 250 lines from comments alone.
- Edit nothing under `docs/` and leave `AGENTS.md` alone. The coordinator corrects
  both.

## Done when

- The gate passes over `src/`, and each row above is a passing test.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`,
  compares `src/` with its comments removed, and checks a sample of the comments
  against the code.
- The handoff lists any comment that turned out to be wrong today, and any field
  whose meaning could not be settled from the code and the design.
