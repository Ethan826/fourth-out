# T08a2: the Chadwick checker reads where outs were made

Task kind: a local check against real data, with no change to `src/`. It
corrects the checker T08a built under `tools/chadwick/`. Spec: T08a's task
(`docs/plans/2026-12-17-T08a-chadwick-check-task.md`), whose rulings stand
except where one below replaces them, and section 11.2 of
`docs/plans/2026-12-13-event-model-design.md`.

## Task

T08a's run left 1,623 of 26,727 games short of agreement. The coordinator sorted
them (`docs/backlog.md`, "T08a's differences, sorted") and found no mistake in the
step's rules. 1,062 games stop at a guess the checker made, and the rest of each
of those games is never compared:

- 762 follow a third-out play that scored. Chadwick's columns give an out no base,
  so T08a's ruling 7 puts a runner out at his next base and the batter out at
  first, and orders the batter's out last. On `S7.2-H;1X3(75)`,
  `8/SF/DP.3-H;1X2(86)`, `43(B)6(1)/GDP/G4S.3-H(NR)` and `K+CS2(243)/DP.3-H(NR)`
  that makes a tag play a force out, or the batter-runner's out before first the
  third out, and the run Chadwick counts does not count.
- 198 are third-out force plays such as `5(2)/FO/G56`, where Chadwick leaves the
  runner from first at first (`RUN1_DEST_ID` 1) while the batter reaches first.
- 82 are a steal with an advance on a wild pitch or passed ball, as in
  `SB2.3-H(WP)`.
- 20 are 18 ground-rule doubles marked `FINT` and 2 balks advanced on an error,
  `BK.1-3(E1/TH)`. The step accepts both when the play has the interference
  mark or an outcome charges the error; the checker passes neither.

A further 474 games stop where the design left a point open:

- 410 are catcher's interference with `X` as the last pitch. The step accepts
  interference only after `open`; whether it should also accept it after
  `ballInPlay` is a design change for the owner, outside this task.
- 39 pitch strings differ from the line before only in where `.` stands.
- 25 have `>` before a pickoff throw, as in `C>1` on `POCS2(134)`.

Make the checker read these from the event text so that each of these games
runs past that play, and rerun.

## What changes

No change to the approved design. These change T08a's rulings:

1. **Ruling 3 (no event text).** The checker reads the parts of the event text
   listed in ruling 1 below, and nothing else.
2. **Ruling 7 (inferences).** Where an out was made, and the order of outs, come
   from the text when it says. The inference stays only where it does not, and is
   counted as before.
3. **Ruling 8 (pitches).** `.` is ignored when a pitch string is matched against
   the one before. `>` before a pickoff throw is dropped and counted.
4. **Ruling 5 (plays).** A runner play may have parts of two kinds.
5. **Catcher's interference.** Until the owner decides the design change, an `X`
   just before `C/E2` is dropped, by a named inference that is counted, so that
   the rest of the game is compared.

## Input domain

As T08a's: Retrosheet's regular-season event files for 2023 and 2010 to 2019, as
downloaded on 2026-12-16, and `cwevent` 0.12.0's CSV of them. The event text read
is the `play` record's sixth field. Text that the readings below do not cover, or
that disagrees with Chadwick's columns, falls back to T08a's inference and is
counted by name; it never stops the run.

## Rulings

1. **What is read from the event text.** Retrosheet's event syntax
   ([RN: The event field of the play record], [RN: Event advances]):
   - In the advances after the first `.`, separated by `;`: an out written
     `<origin>X<base>`, its base `1`, `2`, `3` or `H`, with any parenthesized
     fielders after it. An `X` advance whose fielders contain `E` is not an out;
     Chadwick's destination already says so.
   - In the main field, a fielder run followed by `(<origin>)`, where the origin is
     `B`, `1`, `2` or `3`, as in `43(B)6(1)`. That runner is out at the base
     after his origin, and the batter at first.
   - The batter is out at first on a fielded out with no `(B)` that Chadwick shows
     as out, and is the first out of the play. A strikeout's batter is the first
     out of the play. On a fly ball or line drive (`BATTEDBALL_CD` `F`, `L` or
     `P`) the batter's out is a catch, made before any other out of the play.
   - A parenthesized reason on an advance: `(E<fielder>)`, with or without `/TH`,
     charges that fielder an error on that runner's outcome. `(WP)` and `(PB)`
     name the kind of an advance on a runner play.
   - The modifiers `/INT` and `/FINT` give the play the `interference` mark.
2. **The order of outs.** On a third-out play with a crossing, the outs are
   ordered as ruling 1 places them: the batter's out first where ruling 1 says so,
   then the main field's outs in the order written, then `alongside` outs, then
   the advances' outs in the order written. Crossings Chadwick counted go before
   the last out and the rest after it, as T08a's ruling 7 does now. Section 11.2
   left the order of outs in the event field unverified; this tests it.
3. **A runner left on his base by the third out.** On a play that makes the third
   out, an origin whose destination is its own base gets no stated outcome, and
   is counted by name, so the step's default applies.
4. **Two kinds on a runner play.** A row with steal, caught-stealing or pickoff
   flags and another runner whose advance is marked `(WP)` or `(PB)` gets one
   part for each flagged runner and one wild-pitch or passed-ball part. Any other
   mix stays a named row the checker cannot translate.
5. **T08a's `F1`.** A pickoff caught stealing alongside a batter play is out at the
   base ruling 1 reads. T08a put it at the next base.
6. **What the report says.** As T08a's ruling 12, and that the out's base and the
   order of outs come from the event text where it says. Each new reading and
   inference is counted, with the plays that use it.

## Out of scope

The step and anything else in `src/`; the catcher's interference design change;
games whose home team batted first (`info,htbf,true`); any further text reading;
import and export.

## Tests

Committed, synthetic, run by `bun run test`, written from Retrosheet's
documentation and the examples above:

| Fact | Counterexample that would pass without it |
| --- | --- |
| `S7.2-H;1X3(75)` with two out scores the run | the runner placed at second, forced, and the run lost |
| `8/SF/DP.3-H;1X2(86)` scores the run | the batter's out ordered last, the runner's out a force |
| `43(B)6(1)/GDP/G4S.3-H(NR)` scores the run | the batter's out last, the out at second a force |
| `K+CS2(243)/DP.3-H(NR)` scores the run | the strikeout made the third out |
| `5(2)/FO/G56` with two out and runners on first and second is accepted | the runner from first left on first beside the batter |
| `SB2.3-H(WP)` gives two parts | the row left untranslated |
| `DGR/7/FINT.1-H` is accepted with the runner home | no interference mark |
| `BK.1-3(E1/TH)` is accepted | no error charged |
| `C/E2` after `CCBB1B>FX` is accepted, counted | the `X` kept |
| `CBLBFF` then `.CBLBFFBFB` adds `BFB` | the `.` compared |
| `C>1` before `POCS2(134)` is read, `>` counted | a dangling marker |
| Text that disagrees with Chadwick falls back and is counted | the text trusted |

Keep every T08a test, changing only those that assert the inference this task
replaces, and say which in the handoff.

Before the handoff, break the checker four ways, one at a time, and record the
assertion that fails: the batter's out ordered last again; `X` advances read at
the next base; `.` compared; the third-out runner's outcome kept.

## Rules

As T08a's, and: change only files under `tools/chadwick/` and `test/chadwick/`,
and a gate minimum if the count of exports or properties rises. Edit nothing under
`docs/`.

## Done when

- The tests above pass, and the four broken versions each failed its assertion.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`
  and `bun run chadwick` and sorts the new report.
