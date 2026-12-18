# T09a: the Retrosheet writer

Task kind: a pure encoder in Format, with the record types it reads in Domain.
Spec: sections 7.2 to 7.9, 8.8, 11.2 and 11.5 of
`docs/plans/2026-12-13-event-model-design.md`, and section 15's open points (1)
and (2) for the export tranche, which the rulings below settle. The owner
approved checking export against Chadwick until import exists on 2026-12-18
(`docs/backlog.md`, "Export checked against Chadwick until import exists").

## Task

Export has three parts, each its own task. T09a, this one, turns records into
Retrosheet event file text. T09b builds the records from a game's replay
(`projectForExport`, `leftOut` and section 11.5's promises 2 to 4). T09c checks
the text over the real games with `cwevent`. The backlog first recorded two
parts; the coordinator split the first again.

Build:

- In Domain, `src/domain/export.ts`: the record types of ruling 1 and the
  `PitchSequenceItem` of ruling 3, as schemas and constructors only.
- In Format, `src/format/retrosheet/`: `encodeEventFile(records)`, the whole
  file's text; `encodeEventField(play)` for a batter play or runner play;
  `encodePitches(items)` for a pitches field. Each returns the text or a tagged
  error (ruling 7). No import of Features (section 10).

Nothing here decides what a record holds or whether an event may be written.
That is T09b's. The writer writes exactly what it is given, or refuses by name.

## What changes in the approved design

1. **`encodeEventFile` takes the projection's records.** Section 11.5's sketch
   names `encodeEventFile(projection)`. The projection's `setup` becomes `start`
   and `info` records and its `leftOut` is not text, so T09b passes
   `projection.records`, and the records hold everything the text needs.
2. **Comparison context stays out of the records.** Section 15's point (2) asks
   what a record keeps of the step's resolution for the `cwevent` comparison.
   Nothing: each record keeps its `sources`, and T09c replays those events
   itself to get the state to compare. No other field of a record is read for
   anything but text.

Neither changes what the app does. Both are recorded here for the owner.

## Input domain

Records that decode under their schemas. A schema-valid record can still hold a
fact Retrosheet has no spelling for; ruling 6 lists those, and each is a named
refusal, never an altered text (section 11.5, promise 2).

## Rulings

1. **The records.** One tagged type per kind of line. Tags are descriptive
   (`gameIdRecord`, `playRecord` and so on). Retrosheet's own words stay
   constants in the writer (AGENTS.md, "Closed vocabularies").
   - game id: a string the caller supplies, written after `id,`.
   - version: written `version,2`, as the files of 2010 to 2019 and 2023 write
     it.
   - info: a key and a value, written `info,<key>,<value>`. The caller supplies
     the keys; T09b decides which (at least `visteam`, `hometeam`, `usedh`).
   - start and sub: player id, name, team (0 visitors, 1 home), the batting
     slot (0 to 9, 0 for a pitcher who does not bat) and position (1 to 12: 10 the DH,
     11 a pinch hitter, 12 a pinch runner) [RN: Other records].
   - play: inning, team at bat, batter id, the count to write (balls and
     strikes, or unknown), the pitch items of the plate appearance so far, the
     number of `V` awards of a signaled walk (none, or 1 to 4), and either a
     batter play, a runner play or no play (`NP`).
   - comment: the text, written `com,"<text>"`.
   - runner placed: player id and base, written `radj,<id>,<base>`.
   - responsibility override: pitcher id and base, written
     `presadj,<id>,<base>`, as the real files write it (section 11.2 left the
     layout unverified; for example `presadj,milla002,1`).
   Every record also has `sources`, the `EventRef`s it writes, which never reach
   the text.
2. **Text.** Lines end with `\n`, the last one too. Names in `start` and `sub`,
   and comment text, are in double quotes; a comma inside the quotes is written
   as is, as the real files do (`com,"$Orioles challenged (play at 1st), ..."`).
   No field of those seasons contains a double quote, so one is refused (ruling
   7). An unquoted field (an id, an info key or value, a location text) holding
   a comma, a quote or a line break is refused, and so is a line break anywhere.
3. **Pitches** (sections 7.2 and 7.3, as T08a and T08a2 settled them).
   `PitchSequenceItem` has the design's three cases (section 8.8): a pitch (its
   outcome, `catcherBlocked`, `runnerGoing`), a pickoff throw (its base,
   `byCatcher`) and a runner-play marker. Writing:
   - one letter per `PitchOutcome`, the inverse of the decoder's table in
     `tools/chadwick/pitches.ts`, held as constants at the top of the writer;
     `automaticBall` is `V`, as there;
   - `*` and then `>` before a pitch that has them (`*>B`); `+` before a pickoff
     throw by the catcher; `1`, `2`, `3` for the throw;
   - `.` for a runner-play marker. T09b puts the marker in the items of every
     later line of the plate appearance, after the item the play followed, and
     not in the runner play's own line, as the real files do (`CCF1FFN` on the
     balk's line, `CCF1FFN.B2` on the next). The writer writes the items it is
     given;
   - then one `V` for each award of a signaled walk, after all the items. These
     `V`s come from the record's award count, never from items.
4. **The event field** of a play record.
   - Batter results by section 7.5's table, with `fielders` written as digits
     after the token where ruling 6 allows them; `C/E$` with the interfering
     fielder (T06f); `+` and the `alongside` parts.
   - Runner plays by section 7.4: `SB%`, `CS%($$)`, `PO%($$)`, `POCS%($$)`, `WP`,
     `PB`, `BK`, `DI`, `OA`; several parts joined by `;`. `%` is `2`, `3` or `H`
     for `SB`, `CS` and `POCS`, and `1`, `2` or `3` for `PO`.
   - Modifiers after `/`: the batted-ball type, then its location text if any,
     then the marks of section 7.5's table, in that table's order, whatever
     order the set was built in.
   - Advances after `.`, joined by `;`, from the stated outcomes only, in the
     order third, second, first, batter (ruling 5).
   - `order` and `forceRemovedAtOut` have no syntax (section 11.2). Nothing is
     written for them; whether such a play may be written is T09b's decision.
5. **An advance** for each stated outcome, from its origin:
   - out at a base: `<origin>X<base>`, then each credit group in order;
   - reached or home with a credit group that has both a fielder who did not err
     and one who did: `<origin>X<base>` with that group, the error canceling
     the out (`BX2(7E4)`); other groups follow;
   - otherwise reached or home: `<origin>-<base>`, then the groups;
   - a group is `(` its handlers' digits `)`, with `E` before a fielder who
     erred, and `/TH` inside the group when it is a throwing error (`(E5/TH)`);
   - then `(UR)` or `(TUR)`, `(RBI)` or `(NR)`, and the cause, `(WP)`, `(PB)`,
     `(SB2)` or `(CS3(15))` [RN: Event advances].
6. **What has no spelling**, each a named refusal:
   - a fielded out, a fielder's choice or an error with no fielder; catcher's
     interference with other than one fielder; an error with more than one;
   - a fielder on a part that has none in section 7.4 (`SB`, `BK`, `WP`, `PB`,
     `DI`, `OA`);
   - a reached or home outcome whose groups have a fielder who did not err and
     none who did (an out that was not an out);
   - a signaled walk with no award count, or a count of awards outside 1 to 4.
7. **Refusals** are tagged errors in Format, each with the record's index in the
   list, the field's path and a reason. No field named `line`, `message` or
   `cause` (`test/docs/tagged-error-fields.test.ts`); use `recordIndex`.
8. **Retrosheet's notice** is the shell's, where a file is given to someone. The
   writer writes only records.
9. **Gates.** New closed vocabularies go in `vocabularies` in `eslint.config.js`
   and in `test/support/vocabulary-inventory.ts`, which the vocabularies test
   compares exactly. Raise the TSDoc gates' minimums.

## Tests

Expected strings are written by hand in the tests, never built with the
writer's own tables.

| Fact | Counterexample that would pass without it |
| --- | --- |
| Every `PitchOutcome` writes its letter, listed by hand; a test under `test/chadwick/` shows the checker's decoder reads each back to the same outcome | a letter table that differs from the decoder's |
| `*>B`, `+1`, `1`, `2`, `3`, `N`, and plain pitches and throws in a row | a marker on the wrong side, or a mark leaking to the next pitch |
| Items `B B C` then a runner-play marker then `F` write `BBC.F`; two markers write two dots | a dot dropped or doubled |
| A signaled walk with 3, 2, 1 and 4 awards after pitches writes that many `V`s; an `automaticBall` item before it writes its own `V`; no award count is refused | a fixed four `V`s, or an automatic ball confused with an award |
| Every `BatterResult` writes its token from section 7.5's table, with no fielder and with fielders where allowed | a result left out |
| Each refusal of ruling 6, by name | an invented fielder, or one dropped |
| `SB2`, `SB3`, `SBH`, `CS2(24)`, `POCSH(1362)`, `PO1(13)`, `PO2(14)`, `PO3(15)`, `WP`, `PB`, `BK`, `DI`, `OA`, and `SB3;SB2` | a kind left out, or one part only |
| `K+SB2`, `W+WP`, `K+CS2(24)`, and two alongside parts | `alongside` dropped |
| Several marks given in two different orders write the same text; a type alone and a location alone | marks in insertion order |
| `3-H;2X3(65);1-2;B-1` from four stated outcomes given in any order | advances in another order |
| `BX2(7E4)` (reached), `BX3(865)(E8)` (out), `1-3(E5/TH)` (reached), and each parenthetical | `X` and `-` chosen wrongly |
| A default outcome the record does not state is not written; the same destination stated is | defaults written as if stated |
| A play with `order`, with `forceRemovedAtOut`, and with neither writes the same text | invented syntax |
| Each record kind written exactly: `id`, `version`, `info`; `start` and `sub` for both teams, covering the DH, a pinch hitter, a pinch runner and slot 0; `play` with `NP`, `??` or no pitches; `com`; `radj`; `presadj` | a field out of order |
| A comma in a name or a comment is written inside the quotes | the text altered |
| A quote in a name, a comment or an id is refused with its record index and field | the text altered, or the wrong field named |
| A comma or a line break in an id or an info value is refused with its record index and field | the same |
| Record schemas decode valid values and refuse invalid ones (a slot of 10, a position of 13, an inning of 0, an unknown tag) | schemas that accept anything |
| `sources` never appear in the text, and records are written in the order given | metadata written, or a sort |
| A whole file for section 13.1's original ledger (the `boxFour` fixture in `test/support/worked/section-13-1.ts`), built by hand as records with the synthetic game id `TST202612180`, matches a hand-written expected text line for line | any line differing |

Before the handoff, break the writer four ways, one at a time, and record the
assertion that fails: a pitch letter swapped; `>` written after its pitch; a
default outcome written; advances in the order batter first.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Add `src/domain/export.ts`, `src/format/retrosheet/`, and tests under
  `test/domain/`, `test/format/` and `test/chadwick/`. Change
  `eslint.config.js`, `test/support/vocabulary-inventory.ts` and the TSDoc gates'
  minimums as ruling 9 says. Change nothing else in `src/`.
- Never copy, translate or closely paraphrase Chadwick's code.
- TSDoc on every export and every property. No cast, non-null assertion, `throw`
  or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass, and the four broken versions each failed its assertion.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`.

## Task review

Codex reviewed this task on 2026-12-18 (`mxt3x3g3-irh42e`), with twelve findings,
all accepted. F1: the coordinator checked the syntax the notes left open in the
real files (`version,2`, quoted names and comments with commas, no quotes inside,
the `presadj` layout). F2 became ruling 3's dot rule, F3 the `PitchSequenceItem`
and award count, F4 and F5 rulings 5 and 6, F6 ruling 2, F7 the two design
changes listed above, F8 the split stated under "Task" (the backlog is corrected
at landing), F9 and F10 the tests, F11 ruling 9 and F12 ruling 7. The review left
two points to the owner; the coordinator settled both from the approved design.
A fact with no Retrosheet spelling is refused by name, since section 11.5's
promise 2 forbids writing it altered, and T09b leaves it out with its reason.
Names with commas are quoted as the real files quote them, and a quote, which
those files never hold, is refused.
