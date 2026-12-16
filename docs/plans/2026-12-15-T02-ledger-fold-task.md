# T02: the ledger and its fold

Task kind: domain logic. Spec: sections 5 and 6 of
`docs/plans/2026-12-13-event-model-design.md`, with the worked examples of
sections 13.7 and 13.10 and claims L1 to L11 of section 14. Build plan:
`docs/plans/2026-12-15-core-build-plan.md`.

## Task

Write the first code in `src/`: the ledger's types, and the pure function
that turns a set of entries into the game's effective events, or into
every reason it cannot. The fold orders entries and decides which version
of each one counts. It never looks inside an event, so this tranche has
no baseball in it.

## The property to build to

For every finite collection of well-typed entries, in any order and with
any repeats, `foldLedger` returns exactly one of two results, and the
result depends only on the set of entries:

- the effective game, when the set is a ledger that the rules of section
  6 allow;
- otherwise every refusal that phases 1 and 2 find, or, when they find
  none, every refusal that phase 3 finds, in the order of section 6.9.

It never throws, never loops without end, and never drops or repairs an
entry. There is one entry point. No other exported function accepts an
unchecked collection of entries.

## Rulings (coordinator, 2026-12-15)

1. **Generic content.** The types take the setup and the event as type
   parameters, and the schemas take them as schema arguments. Section 5.7
   is a sketch with `GameSetup` and `GameEvent` written in; T03 supplies
   those two. The fold compares contents with Effect's structural
   `Equal` and asks nothing else of them.
2. **Modules.** As the design's section 10, with these exports:

   | Module | Exports |
   | --- | --- |
   | `src/domain/ledger.ts` | `EntryKinds`, `RetractionCauses`, `DeviceId`, `Counter`, `EntryId`, the order on `EntryId`, `Act`, `Entry`, and the schema functions for the last two |
   | `src/domain/effective.ts` | `EventRef`, `EffectiveEvent`, `EffectiveSetup`, `EffectiveGame` |
   | `src/features/order.ts` | `gameOrder` (the walk, retracted entries included) and `entryBefore` (the W of section 6.7) |
   | `src/features/force.ts` | `inForce`, `versionInForce`, `undoCandidate` |
   | `src/features/fold.ts` | `foldLedger`, `LedgerRefusal` and its sixteen members, `ReferenceRoles` |

   `EventRef` moves here from `src/domain/events.ts`, because the fold
   makes it. The functions of `order.ts` and `force.ts` take a value that
   only the fold's checks can produce, so that they need no refusals of
   their own. A module that passes the file-length budget is split by
   responsibility, and the handoff says how.
3. **Closed vocabularies.** `EntryKinds`, `RetractionCauses` and
   `ReferenceRoles` (parent, anchor, target) are each one `as const`
   object, registered under `vocabularies` in `eslint.config.js`. That
   registration is the only change allowed in that file.
4. **The TSDoc gate** lands with this first module (AGENTS.md,
   "Documentation"). Port `tsdoc-gate.ts` from the vendored
   `readable-functional-code` skill as `test/docs/tsdoc.test.ts` with its
   helper, declare the Node calls it needs in `test/support/node.d.ts`,
   and give it must-fail cases (a missing comment, an empty comment, an
   empty scan) and a scan minimum equal to the number of exports this
   tranche adds.
5. **Tests.** Property tests use `it.prop` from `@effect/vitest` with
   `effect/Arbitrary`, both already installed. No dependency is added.
6. **Deep ledgers.** A game has at most a few thousand entries in one
   chain. A chain of 10,000 entries, and one of 10,000 nested
   retractions, must fold without exhausting the stack.
7. **Size of the work.** Phase 3 may be quadratic in the number of
   entries. Any simpler correct code is better than faster code here.

## Out of scope

The decide functions, replay, `GameSetup`, `GameEvent`, any codec, and
merging. A finding about one of these is Later work for its tranche in
the build plan. A defect in sections 5 or 6 of the design that the code
exposes is in scope: follow the rule the worked examples and claims
support, and say so in the handoff.

## Tests

Write each test before the code it tests. Events in tests are short
strings. A test-side writer builds valid ledgers by appending acts; it
takes anchors for inserts from `entryBefore`.

Must be refused. Each case asserts the whole diagnostic, every field
included, and gets it again for every permutation of a small ledger:

| Layer | Cases |
| --- | --- |
| Identity | one identifier with two contents, once for each field that can differ: parents, act kind, anchor, target, cause, events |
| References | a missing parent; a missing anchor; a missing target; a self-reference; a two-entry cycle; a longer cycle; a reference to an equal counter and to a larger one outside a cycle |
| Shape | no setup; two roots; a setup with a parent; a record without a parent; two parents; a fork with branches of equal and of different lengths (two entries that share a counter and differ in device are a fork and never a conflict); an anchor on a correction and on a retraction; a retraction that targets the setup; a correction that targets a retraction |
| Acts | a correction of a retracted entry; events offered for a setup, and a setup for events; a retraction of a retracted entry; an undo that skips a newer act, that targets another device's act, and that targets an undo |
| Several at once | the design's D1 and D2, and the empty collection |

Near misses that must fold:

| Case | Why it is close |
| --- | --- |
| An exact copy of an entry, and of every entry | a duplicate is neither a conflict nor a fork |
| A correction of a correction, and of the setup | both are legal targets |
| A correction written while its target was in force and the target retracted afterwards | the act was legal as of its writing |
| A retraction of a retraction, and one level more | each flips what is in force |
| An insert anchored on a retracted entry | it keeps its place |
| An undo across a handoff that passes over the other device's act | section 13.7 |

Worked examples as tests, with the effective sequence asserted after
every entry: section 13.7, and both tables of section 13.10.

Properties, over ledgers from the writer with two devices, inserts,
corrections, retractions and undos:

| Claim | Property |
| --- | --- |
| L2, L3 | a permutation changes neither the game nor the diagnostic |
| L4 | a duplicate changes nothing |
| L6 | two acts after one head give `Fork` with both children |
| L8 | an act and then its undo give back the events from before the act |
| L10 | P6 of the design, parts (a) and (b) |
| Oracle | a second, plain implementation in `test/features`, written straight from the definitions in sections 6.5 to 6.8 for small ledgers, gives the same events |

Before the handoff, break the code in four ways, one at a time, and
record which test fails for each: order siblings oldest first; choose the
last-written correction without asking whether it is in force; skip
retracted entries in `entryBefore`; stop at the first refusal. Restore
the code each time.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`,
  `readable-functional-code` and `decision-core-architecture` first.
- Add files under `src/domain`, `src/features`, `test/domain`,
  `test/features`, `test/docs` and `test/support`. Change
  `eslint.config.js` as ruling 3 says and `test/support/node.d.ts` as
  ruling 4 says. Change nothing else.
- No `throw`, cast, non-null assertion or lint comment.
- TSDoc on every export, with the rule of the design it implements.

## Done when

- Every row of the tests above is a passing test, and the four broken
  versions each failed one.
- `bun run check` and `bun run test` pass, exactly as written. The
  coordinator also runs `bun run engine`.
- The handoff lists every place where the code departs from sections 5
  and 6 and why, and any defect found in them.
