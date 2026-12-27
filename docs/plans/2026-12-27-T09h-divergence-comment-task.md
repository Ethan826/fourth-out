# T09h: write a marked play to Retrosheet, with a comment that names it

Task kind: a change to Domain, Features and Format. Spec: item 5 of the owner's
design change of 2026-12-18, `docs/plans/2026-12-18-rule-divergences-design.md`.
T06g built items 1 to 4.

## Task

A divergence mark records a play the step would refuse but the rules let stand.
Until now the export stops at the first marked event, lists it in `leftOut` with
`notInSubset`, and is incomplete (`scanMarked` in `src/features/export.ts`).
Write the event instead, as Retrosheet's files do, and follow its line with a
`com` record that names the divergence.

## What the real files do

Counted by the coordinator on 2026-12-27 in the 2010 to 2019 and 2023 files:

- All 12 walks on three balls and the strikeout on two strikes keep the true
  count in the count field, the count before the last pitch:
  `play,2,0,paulx001,22,BCFF1BFF1B,W.1-2`.
- Of the 15 plate appearances that went on after ball four, 5 hold the umpire's
  3-2 (`play,6,1,beckg001,32,CBFFBFBBFFX,7/F78D`) and 10 hold four balls, which
  no count in the model can hold.
- Where the scorer explained the play, the `com` record follows its line, as in
  `com,"$walk awarded on only three balls"`. The one re-entry is explained after
  the player's next `play` line.
- 14,923 of the 72,704 `com` records start with `$`, which these explanations use.

## Input domain

Every game `projectForExport` takes today, with any number of marked events of
the four kinds. A game with no marks exports exactly as today, byte for byte.
As in T09c, a game holding text the writer refuses, such as a player name with a
double quote, is outside this task ("Follow-up for export: writer refusals").

## Rulings

All are settled. The owner approved rulings 2, 3, 4 and 6 on 2026-12-27; the
others are the coordinator's.

1. **The note record.** `ExportRecordKind` gains `Divergence`, a record with
   the kind of divergence, its rule from `ruleOf`, and what its sentence needs:
   the known count for a walk or strikeout; the umpire's count and which pending
   result was passed over (`fourthBall` or `thirdStrike`) for a continued plate
   appearance; nothing more for a re-entry. It is a union with one member for
   each kind, so a count cannot be missing. Its `sources` are empty: the event is
   already in the `sources` of the line before it (section 11.5, promise 3).
2. **The text.** Format writes the record as one `com` line:

   | Kind | Line |
   | --- | --- |
   | `missedCountWalk` | `com,"$walk awarded with the count 3-2 (OBR rule 8.02(c))"` |
   | `missedCountStrikeout` | `com,"$strikeout recorded with the count 1-2 (OBR rule 8.02(c))"` |
   | `missedCountContinued` | `com,"$plate appearance went on after ball four, umpire's count 3-2 (OBR rule 8.02(c))"`, or `after strike three` |
   | `improperReentry` | `com,"$player came back in after leaving the game (OBR rule 5.10(d))"` |

   The count of a walk or strikeout is the count when it was awarded, after the
   last pitch.
3. **Where the note goes.** Directly after the record that holds the marked
   event: the `play` line for a batter play, the `sub` line for a substitution,
   and for a pitch the line whose `sources` hold it, an `NP` line included. Two
   marked pitches on one line give two notes, in game order. A marked event that
   ends in `leftOut` gives no note.
4. **The count field.** T09c's ruling 8 stands: a batter line has the count
   before its last pitch, written earlier or held; a runner play's line has the
   count before its last held pitch; an `NP` line has the count after its last
   pitch. The one change is what "before" means for a marked pitch: its
   checkpoint is the umpire's count, never the four balls or three strikes
   that replay held. So a ball marked with 2-1 gives `31` on an `NP` line that
   ends with it, and `21` on a steal's line that ends with it and on a later
   batter line that adds no pitch. A marked walk or strikeout is written as an
   unmarked one is, never with a guess at the umpire's count.
5. **The re-import check.** `checkPlay` stays a structural check in Features: it
   builds and decodes the line's Domain value and normalizes the play from the
   state just before it. New: it then puts a batter play's own mark back on the
   normalized event before stepping it. The state must equal the original in
   every field but the event references, as today. A refusal is still
   `reimportRefused` and another state `reimportStateDiffers`. An unmarked play
   is checked as today. Pitches and substitutions have no such check, as today.
6. **Completeness.** A written marked event is not in `leftOut`, so a game whose
   events are all written is `exportComplete`.
7. **Unmarked by type.** "Found by T06g", item 3: the decoded types of
   `ExportPlay` and `PitchSequenceItem` have no `divergence` key on any member.
   Under `strictParsing` (`src/domain/strict.ts`), a plain value with that key
   fails to decode, as any undeclared key does. The type replaces the runtime
   refusal on encoding, so no encoding guarantee remains. The projection removes
   the field from a recorded event. Helpers in `src/domain/out-chain.ts` and
   `src/format/` take the narrower type. `noMark` stays for the raw line. Remove
   `UnmarkedPitch` and `UnmarkedBatterPlay`, but keep their file for `noMark`.
8. **Not changed.** Import still refuses such a line, and the scorer adds the
   mark. A comment between a pending ball four and the continuing pitch is still
   left out with `notInSubset`. Replay refuses a substitution there, so the
   export is `ExportOfInconsistentGame`. Every written substitution has an `NP`
   line before it, held pitches or not.
9. **The module.** `src/domain/export.ts` has 250 lines, so move the records to
   a Domain module of their own. Point the `ExportRecordKind` entry in
   `eslint.config.js` and the inventory at the module that defines it, and add the
   new member's name to that entry.
10. **At landing**, the coordinator writes the change into sections 7.10, 11.4 and
    11.5 of the event model design and into item 5 of the design change. Section
    11.5's first promise gets one exception: a marked event's line re-imports to
    the same state once the scorer restores its mark. "Found by T06g", item 3 is
    closed.

## Tests

Exact text for every written line.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `BCBBC` then a marked walk: count field `31`, then the note with 3-2; complete | the umpire's count guessed for a walk; the note missing |
| `BBB` then a marked pitched intentional walk: `20`, `IW`, the note with 3-0 | only plain walks wired; a fixed 3-2 in the note |
| `BFS` then a marked strikeout: `11`, the note with 1-2; a second one at 0-1 | the strikeout kind unwired; a fixed count |
| `BSBBCFB`, `B` marked with 3-2, walk: `32,BSBBCFBB,W`, then the note | `??` or `42` in the count field; the pitch dropped |
| `BSBBCFB`, `F` marked with 3-2, `X`, a fielded out: `32`, the whole pitch string, one note after the play line | the note at the pitch's place, before the line |
| `BSBBCFB`, `B` marked with 2-1, `X`, a fielded out: `31` | the marked checkpoint reused for a later pitch |
| `BBCSS`, a pitch marked with 2-2: `after strike three`, 2-2 | the text fixed to ball four, or to 3-2 |
| Two marked pitches on one line with different umpire's counts: two notes, in game order | one note for each line; the order reversed |
| Ball four, a pitch marked with 2-2 that is a ball, then a marked walk: the pitch's note, then the walk's with 3-2 | notes of one kind dropped, or the walk's first |
| A ball marked with 2-1, a comment, then a walk with a mark: the `NP` line with `31`, the pitch's note, the comment, then the batter line repeating the pitches without repeating that note | the note after the wrong line, or repeated; the umpire's count on the `NP` line |
| A ball marked with 2-1, a steal, then a marked walk with no new pitch: the steal's line has `21`, its `sources` hold the pitch, the note follows it once; the batter line has `21` | the checkpoint lost after a continuing line |
| Ball four, a comment, then a marked pitch and a walk: the comment in `leftOut` with `notInSubset`, the pitch and its note written | the note written at ball four |
| A marked pitch still held when the game's events end: the pitch in `leftOut`, no note | a note for an event the file does not hold |
| A marked re-entry, the plate appearance then finished: the `NP` line, the `sub` line, the note; complete | the substitution kind unwired |
| The walk-off of `export-plays.test.ts` as a marked walk on three balls, once so that the written line is refused and once so that it applies with another state: `reimportRefused` and `reimportStateDiffers`, a marked pitch held on that line also in `leftOut`, no note, incomplete | the check skipped for a marked play; the state comparison dropped |
| A game with all four kinds: every effective reference in exactly one `sources`, `leftOut` empty, notes with empty `sources`, complete | an event counted twice or lost |
| Types: a compiler-checked assertion that no member of `ExportPlay` or `PitchSequenceItem` has a `divergence` key | the field kept as an always-empty option |
| Strict decoding refuses a `divergence` key on every member of both unions, with a mark and with `undefined` as its value | the key dropped in silence |

Every existing test keeps its expected text and its baseball assertions. These
change, and the handoff lists each:

- the three marked cases of `test/features/export-divergence.test.ts`, which now
  expect the written lines; their unmarked refusals stay;
- `test/domain/export-unmarked.test.ts`, whose encoding cases become the type and
  strict decoding rows above;
- inputs only, where a test hands a recorded play to a narrowed helper, such as
  in `export-plays.test.ts` and `out-chain.test.ts`.

If a row's fixture cannot be built because replay refuses it, say which and why
in the handoff, test the nearest case that can, and finish the rest. That does
not make the work incomplete.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Change `src/domain/`, the export files of `src/features/`,
  `src/format/retrosheet/`, and tests and support under `test/`. Change
  `tools/chadwick/` only where the new record kind or type stops it compiling.
  Register any new vocabulary in `eslint.config.js` and the inventory. Change
  nothing in `docs/`. Raise the minimums in `test/docs/` to the new
  counts of exports and properties. Neither may fall.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
  Each new test within 1,250 ms alone.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and
  `bun run engine`.
- The handoff lists each new export, the files changed, and each existing test or
  fixture changed.
- The handoff says which test builds the game with all four kinds. Its expected
  text is one literal, so the coordinator can copy it to a file.
- The coordinator alone runs these checks: `chadwick:export` gives the
  same report over the real games as on `main` apart from the elapsed time, since
  no checker translation sets a mark; `cwevent` reads that file and gives a row
  for each play other than `NP`; and mutants of rulings 3, 4 and 5 each fail an
  assertion. A check the implementer cannot run is reported in plain words and
  does not make the work incomplete.

## Task review

Review `my628tiu-b5845m` (2026-12-27) had nine findings, answered here: F1, the
count on each kind of line (ruling 4); F2, what the re-import check does and the
exception to section 11.5 (rulings 5 and 10); F3, the `NP` before a substitution
and the refusal during a pending result (ruling 8); F4, writer refusals stay out
(Input domain); F5, the types and strict decoding (ruling 7, Tests); F6, the added
rows (Tests); F7, the existing tests that change (Tests); F8, the coordinator's
checks (Done when); F9, the module split, the registration and the minimums
(ruling 9, Rules).
