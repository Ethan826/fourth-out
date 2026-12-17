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

On 2026-12-17 the coordinator counted 343 properties in 35 files under ruling 1,
with a script kept apart from the gate, and none had a comment of its own. Give each one a comment,
and make the TSDoc gate fail on a property without one.

## The properties to build to

1. **The comment is where the reader points.** Each property says what it holds.
   It also gives its unit or range, when it is none or empty, and the rule behind
   it, where those are not plain from its name and type.
2. **The type's comment says what the whole is.** Nothing said about one field
   stays there. A rule that ties several fields together may.
3. **Every comment is true.** It says what the code does today. Read where the
   field is set and read before writing it.
4. **No true fact is lost.** Every true fact and its citation in today's comments
   is still there, on the property it is about. Correct a wrong or loose one and
   list it in the handoff. The comment on `firstEvent` is one: a game call and a
   comment after the game leave it as it was.
5. **Only comments change in `src/`.** The tokens of every file, comments aside,
   are the same as before and in the same order. Line breaks and indentation may
   change where a comment needs its own line.

## Rulings

The rest are the coordinator's; the owner's rule takes effect as quoted.

1. **What counts as a property.**
   - Each property of an exported interface or object type in `src/`, at any
     depth, unions and the type argument of an exported error class included. A
     declaration exported through an export list counts.
   - Each field written out in a call to `Schema.Struct`, `Schema.TaggedStruct`,
     `Schema.Class` or `Schema.TaggedClass`, exported or not, shorthand fields
     included. `toward` and `baseless` in `src/domain/runner-parts.ts` are private
     and give an exported type its fields.
   - Each field of an exported record of schema fields, such as `pitchFields`. It
     counts once, there, and not again where a schema takes the record.
2. **What does not.** A `_tag`, whose name says what it is. The members of a
   `Schema.Enum`, since a comment such as "a ball" on `Ball` would add nothing;
   the vocabulary's own comment explains the members that need it. The entries of
   a lookup table, such as `countEffectOf`. An object type written in the
   annotation of a parameter, a constant or a result. Types that are not exported.
3. **Short and specific.** One sentence does for most. A comment that only
   repeats the name and the type, such as "The event." on `event: EventRef`, is a
   defect: say which event. The same field in many refusals may have the same
   sentence when it means the same.
4. **The gate** is `test/support/tsdoc-gate.ts`, which reads the syntax tree.
   It reports each property of ruling 1 without a comment as
   `Type.property: no TSDoc`. It counts the properties it checks, and
   `test/docs/tsdoc.test.ts` sets a minimum for that count, as it does for
   exports. That minimum is 343, the coordinator's count. If the gate finds
   another number, settle each difference by ruling 1 and report it. A comment
   counts by the rule the gate has now for exports: the last comment directly above
   is a TSDoc comment with text. `checkSources(sources, minimum)` keeps working as
   it does, with the same messages, so the new minimum is optional.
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
| Report a property with no comment | One each: an interface; an object type alias; a member of a union; a nested object type; an error class's type argument; a type exported through a list; `Schema.Struct`; `Schema.TaggedStruct`; `Schema.Class<Self>("Name")({ ... })`; a struct inside another call; a private helper with shorthand fields; a record of schema fields |
| Report an empty comment, and a line comment | `/** */` above a property; `// note` above one; a good TSDoc comment with `// note` after it |
| Pass a good comment | Each shape above with a TSDoc comment on every property |
| Not count the type's comment as the property's | A long comment on the interface that names the field |
| Leave out what ruling 2 does | `_tag`, an enum's members, a lookup table, a private interface, a parameter's object type: no message, and a count of 0 |
| Count each property once | A mixed source with a known total, and a record used by two schemas |
| Fail when it finds too few properties | Sources that pass everything else, with only the property minimum unmet |
| Find them all | The count over `src/` is at least 343 |

Each case asserts the exact messages, so that a message about the export cannot
pass for one about the property.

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

## Task review

Codex reviewed this task on 2026-12-17 (`mxs24mml-6lylkl`), with seven findings,
all accepted. F1 settled what counts. F2 put truth before keeping a comment as it
was. F3 defined the comparison. F5 to F7 changed the tests, the minimum and the
gate's old calls. F4, on the build plan and the backlog, is the coordinator's when
this lands.

## Done when

- The gate passes over `src/`, and each row above is a passing test.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`,
  compares the tokens of `src/`, counts again with its own script, and checks a
  sample of the comments against the code.
- The handoff lists any comment that turned out to be wrong today, and any field
  whose meaning could not be settled from the code and the design.
