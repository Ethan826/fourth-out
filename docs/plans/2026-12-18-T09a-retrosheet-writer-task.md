# T09a: the Retrosheet writer

Task kind: a pure encoder in Format, with the record types it reads in Domain.
Spec: sections 7.2 to 7.9, 11.2 and 11.5 of
`docs/plans/2026-12-13-event-model-design.md`, and section 15's open points (1)
and (2) for the export tranche, which the rulings below settle. The owner
approved splitting the export tranche on 2026-12-18 (`docs/backlog.md`, "Export
checked against Chadwick until import exists").

## Task

Export has three parts. T09a, this task, turns records into Retrosheet event file
text. T09b builds those records from a game's replay (`projectForExport`, the
`leftOut` list and section 11.5's promises 2 to 4). T09c checks the text over the
real games with `cwevent`.

Build the records and the writer:

- In Domain, `src/domain/export.ts`: the record types of ruling 1, each with
  `sources` (the `EventRef`s it writes, as section 11.5's sketch has it) and the
  fields of ruling 2. No logic beyond schemas and constructors.
- In Format, `src/format/retrosheet/`: `encodeEventFile(records)`, the whole
  file's text; `encodeEventField(play)` for a batter play or runner play;
  `encodePitches(items)` for a pitches field. Pure and total over valid records,
  with no import of Features (section 10).

Nothing here decides what a record holds or whether an event can be written. That
is T09b's. The writer writes what it is given, and refuses by name a record it
cannot write.

## What changes in the approved design

None. Section 15 leaves open points (1) and (2) to the export tranche; rulings 1
to 4 settle them for the writer. Points (3) to (7) are T09b's and T09c's.

## Input domain

Records whose fields decode under their schemas. Every value of every vocabulary
an event can hold is in the domain, including those section 11.2 says import
refuses; the writer writes them, and T09b decides whether to.

## Rulings

1. **The records.** One type for each kind of line, in file order:
   - `id`: the game's Retrosheet identifier, given as a string the caller
     supplies (a 12-character Retrosheet id for an imported game; T09b says
     where a scorer's own game gets one).
   - `version`: always `2`.
   - `info`: `visteam`, `hometeam` and `usedh` from the setup, and any other
     key and value the caller gives, written as given.
   - `start` and `sub`: player id, name, team (0 visitors, 1 home), the batting
     slot (0 for a pitcher who does not bat) and position (1 to 9, 10 the DH,
     11 a pinch hitter, 12 a pinch runner) [RN: Other records].
   - `play`: inning, team at bat, batter id, count field, pitches field and
     event field. The event field may be `NP`.
   - `com`, `radj` and `presadj`. `presadj` is `presadj,<pitcher id>,<base>`, as
     the real files write it (section 11.2 left the layout unverified). `ladj` is
     not written, since import refuses it.
2. **Fields of a `play` line.**
   - The count field is two digits, balls then strikes, or `??` when the record
     says the count is unknown. The record holds the count to write; T09b
     chooses it (section 8.8, case (a) for batter plays).
   - The pitches field is the whole plate appearance so far, as Retrosheet
     repeats it on each line, written from pitch items by ruling 3.
   - The event field is written from the play by the tables of sections 7.4 to
     7.6 and ruling 4: what the record states, and nothing it does not.
3. **Pitches** (sections 7.2 and 7.3, settled by T08a and T08a2). One letter per
   `PitchOutcome`, the inverse of the decoder's table in
   `tools/chadwick/pitches.ts`, held as constants at the top of the writer. `*`
   before a blocked pitch; `>` before the pitch on which a runner was going; `+`
   before a pickoff throw by the catcher; `1`, `2`, `3` for pickoff throws; `N`
   for a no-pitch. A `.` goes after the last item before each runner play, on
   that play's own line and every later line of the plate appearance; this is
   the form the T08a2 checker reads whatever the dots, and the T09c run checks
   it. `V` for each award of a signaled intentional walk, as section 8.8 counts
   them.
4. **The event field.**
   - Batter results by section 7.5's table, with `fielders`; `C/E$` with the
     interfering fielder (T06f); `+` and the `alongside` parts.
   - Runner plays by section 7.4: `SB%`, `CS%($$)`, `PO%($$)`, `POCS%($$)`, `WP`,
     `PB`, `BK`, `DI`, `OA`, and several parts joined by `;`.
   - Modifiers after `/`: the batted-ball type and its location text, then the
     marks of section 7.5's table, in a fixed order the writer documents.
   - Advances after `.`, separated by `;`, from the stated outcomes only:
     `B-1`, `1-2`, `2X3`, `3-H`, with credits `(52)`, an error `(E5)` or
     `(E5/TH)`, and `(UR)`, `(TUR)`, `(RBI)`, `(NR)`, `(WP)`, `(PB)`, `(SB2)`,
     `(CS3(15))` as section 7.5's outcome table gives them [RN: Event advances].
     Runners in the order third, second, first, batter.
   - `order` and `forceRemovedAtOut` have no syntax (section 11.2). The writer
     writes nothing for them. Whether such a play may be written at all is T09b's
     decision.
5. **Refusals.** A value the writer has no syntax for, such as a player id or
   name with a comma or a quote, is a tagged error that names the record and field,
   never a changed text.
6. **Retrosheet's notice.** Not the writer's: the shell adds it where a file is
   given to someone. The writer writes only records.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| Every `PitchOutcome` writes its letter; a test under `test/chadwick/` shows the checker's decoder reads each back to the same outcome | a letter table that differs from the decoder's |
| `*`, `>`, `+`, `1` `2` `3` and `N` each written in its place; `>` goes before its pitch | a marker on the wrong side of its pitch |
| A wild pitch after `BBC` writes `BBC` on its own line and `BBC.` then more on the next line of the plate appearance | no `.`, or a `.` before the pitch the play happened on |
| A signaled walk at 1-1 after `BC` writes `BCVVV` and `IW` | a fixed four `V`s |
| Every `BatterResult` writes its token from section 7.5's table, with fielders | a result left out |
| Each runner play kind, and `SB3;SB2` | a kind left out, or one part only |
| `K+SB2`, `W+WP`, `K+CS2(24)` | `alongside` dropped |
| Each modifier and mark, and a batted-ball type with its location | a mark left out or misspelled |
| Each advance form, with credits, an error in the same group (`BX2(7E4)`) and in its own group (`BX3(865)(E8)`), and each parenthetical | the groups merged |
| A default outcome the record does not state is not written | defaults written as if stated |
| A play with `order` or `forceRemovedAtOut` writes its outcomes with neither | invented syntax |
| `start`, `sub`, `info`, `com`, `radj` and `presadj` each written exactly | a field out of order |
| A whole file for section 13.1's ledger matches a hand-written expected text, line for line | any line differing |
| A comma or quote in a name or id is refused by name | the text altered |

Before the handoff, break the writer four ways, one at a time, and record the
assertion that fails: a pitch letter swapped; `>` written after its pitch; a
default outcome written; advances in the order batter first.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Add `src/domain/export.ts`, `src/format/retrosheet/` and tests under
  `test/domain/` and `test/format/`. Register any new closed vocabulary in
  `eslint.config.js`, add the round-trip test under `test/chadwick/`, and raise
  the TSDoc gates' minimums. Change nothing else in
  `src/`.
- Retrosheet tokens are constants at the top of the writer's files (AGENTS.md,
  "Closed vocabularies"). Never copy, translate or closely paraphrase Chadwick's
  code.
- TSDoc on every export and every property. No cast, non-null assertion, `throw`
  or lint comment.
- Edit nothing under `docs/`.

## Done when

- The tests above pass, and the four broken versions each failed its assertion.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`.
