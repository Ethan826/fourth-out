# T08a: real games through the step, checked against Chadwick

Task kind: a local check against real data, with no change to `src/`. Spec:
section 11.4 of `docs/plans/2026-12-13-event-model-design.md`, sections 7 and 8
for what each event means, and the owner's approval of 2026-12-17. Where a
ruling below differs from the design, the ruling wins.

## Task

The rules have been checked against worked examples and generated games, never
against real ones. heald, the parser that will read Retrosheet text, has no parser
yet. Chadwick's `cwevent` reads Retrosheet event files and writes, for each play,
the state before it (inning, side, outs, count, score, runners, batter, pitcher,
catcher) and what the play did (its event code, each runner's destination,
fielding credits and flags).

Build a checker that turns each game's `cwevent` rows, with the file's own simple
records, into `GameEvent`s, replays them through the decide functions and the
step, and compares the state with Chadwick's before every play and at the end of
the game. It reports every game as agreeing, or by the kind of its first
difference, with counts and examples. Differences are findings for the owner and
coordinator to sort out; this task does not fix the rules.

## What changes in the approved design

The owner approved all three on 2026-12-17, with Chadwick 0.12.0 in place
of 0.11.0.

1. **Section 11.4's check runs now, from Chadwick's columns,** before fourth-out
   reads Retrosheet text. The check over exported files stays T09's.
2. **The checker infers some facts Chadwick does not give,** under named rules,
   and counts each use (ruling 5). The design never needed them, since its
   importer reads the text.

## The properties to build to

1. **The checker decides nothing about baseball.** Every rule of play is the
   step's. The checker only translates columns into events and compares states.
2. **Nothing is hidden.** Every game ends in the report as agreeing or with its
   first difference. Every inference and every row the checker cannot translate is
   counted by name.
3. **A difference points at its play.** Each example gives the game, Chadwick's
   event number, the file line, the event text, and both states.

## Input domain

Retrosheet's regular-season event files (`.EVA`, `.EVN`) for 2023 and for
2010 to 2019, as downloaded on 2026-12-16, and the CSV `cwevent` 0.12.0 writes
from them. A game the checker cannot read, or a row it cannot translate, is
reported by name and never stops the run.

## Rulings

1. **Where it lives.** Under `tools/chadwick/`, TypeScript under the same lint and
   compiler settings as `test/`, which `tsconfig.json` and the lint config must
   then include. It imports `src/` as any caller would and never changes it. A
   package script `bun run chadwick` unpacks the zip files from
   `~/Desktop/fourth-out-checks/references/` into `data/retrosheet/`, runs
   `cwevent -n -y <year> -f 0-96 -x 0-66` into `data/cwevent/`, runs the checker,
   and writes `data/cwevent/report.md`. It is not part of `verify` or CI.
2. **What it reads from the event file itself.** Only records with no Retrosheet
   grammar: `id`, `info` (the home team and the DH rule), `start`, `sub`, `com`,
   `radj`, `presadj`, `ladj`, and the order in which `play`, `sub` and the rest
   come. A `play` record's event text is never parsed; its row comes from
   `cwevent`, matched in file order. `cwevent` skips `NP` lines, so an `NP` line is
   matched to no row. A `start` or `sub` field the checker cannot place, as
   position 10 for the DH, is read by the rule section 11.2 says the live page
   gives, and the report counts each such reading.
3. **Pitches.** A row's pitch sequence is the plate appearance's whole string so
   far. The new pitches are the part after what the earlier rows of that plate
   appearance had. Letters map as section 7.2 says, and the markers of section 7.3
   as it says; `.` is skipped. A string that does not extend the earlier one is a
   named untranslatable row. A runner play's timing is `onPitch` when a pitch comes
   just before it in the string and `betweenPitches` otherwise.
4. **The play.** From the event code: a batter play (codes 2, 3 and 13 to 23) or a
   runner play (4 to 12). Its fields come from columns: fielders from the putout
   and assist columns, the batted-ball type, the marks from the flags, the
   asserted batter from the batter column, and each runner's outcome from its
   destination (1 to 3 a base, 4 to 6 home with the run marks of 5 and 6, 0 out).
   A destination of 0 for a base that was empty is no outcome. A ground-rule double
   is read from an event text that begins `DGR`, the one place text is read, and
   the report counts it.
5. **Inferences, each counted by name.** Where an out was made, when no force flag
   says: a batter at first; a runner on a force play at the next base; any other
   runner at the next base on a steal or advance, or at his own base on a pickoff.
   The `order` of a third-out play with a crossing: from which runs Chadwick
   counted. Plays that use it are a separate kind in the report, so they never
   count as agreement on the score.
6. **What is compared,** before each matched row and after the last: inning and
   half; outs; the count, when known; each team's score, the runner on
   each base, the batter due, and the pitcher and catcher in the game. The first
   difference ends that game's comparison.
7. **The kinds of result.** A game agrees, or it stops at the first of: a record it
   cannot read; a row it cannot translate; a refusal by the step, by its tag; a
   difference in a compared field, by field. The report lists each kind with its
   count, its share of games, and up to five examples, and also the counts of each
   inference of ruling 5 and each reading of ruling 2.
8. **Speed.** The 2010s files, about 24,000 games, run in under ten minutes on the
   coordinator's machine.

## Out of scope

Parsing event text, the import and export of design sections 8.11 and 11.5,
fixing the rules, scoring credit, and any season before 2010.

## Tests

Committed, synthetic, and run by `bun run test`:

- The translation of rows, one test per event code group, per destination, per
  inference of ruling 5 and per marker, each with every field of the event built.
- New pitches from a growing string, and a string that does not grow.
- The comparison: one test per compared field that differs, and a game that
  agrees.
- One synthetic game of a few innings, as event file text and the CSV `cwevent`
  would write for it, both written by hand in the test, that the checker reports
  as agreeing; and the same with one destination changed, reported as a score or
  base difference at that play.
- The report: each kind, the counts and the examples.

Before the handoff, break the checker in five ways, one at a time, and record the
test that fails: a destination of 0 on an empty base read as an out; `NP` matched
to a row; the pitch string taken whole and not its new part; the comparison of
the score left out; inferences not counted. Restore the code each time.

The coordinator runs `bun run chadwick` on both data sets and brings the report
to the owner.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. This target
  has no `tl-test`, whatever the brief says. You may run `bun run chadwick` if
  `cwevent` is on the path and the zip files are there; it is not required.
- Add files under `tools/chadwick/` and `test/chadwick/`, the `chadwick` script in
  `package.json`, `tools` in `tsconfig.json` and the lint config, and a line for
  each Node call in a `.d.ts` beside it. Change nothing in `src/`.
- Each file in `data/` stays out of git; never commit real event files or
  Chadwick's output.
- TSDoc on every export and every property. Files under 250 lines and lines under
  80 columns. No dependency, `throw`, cast, non-null assertion or lint comment.
- Never copy, translate or closely paraphrase Chadwick's code.
- No test with the five-second limit takes more than one second.
- Edit nothing under `docs/`. The coordinator writes the design and the report up.

## Done when

- The tests above pass, and the five broken versions each failed one.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`
  and `bun run chadwick`.
- The handoff lists every reading of ruling 2 and inference of ruling 5 it uses,
  and every departure from this task.
