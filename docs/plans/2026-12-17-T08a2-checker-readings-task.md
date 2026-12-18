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

Make the checker read these from the event text so that these games run past
that play, and rerun. A game may still stop there when the step refuses what the
text says, as `S4/INT.3-H;2X3(5);1-2` in `MIN201009050` may: a runner hit by the
batted ball for the third out, with the run forced home counted. Such a game is a
result for the coordinator to sort. It is no defect of the checker.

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
6. **Ruling 6 (outcomes).** On a third-out play, a forced runner Chadwick leaves on
   his base is stated at the next base (ruling 4 below).

## Input domain

As T08a's: Retrosheet's regular-season event files for 2023 and 2010 to 2019, as
downloaded on 2026-12-16, and `cwevent` 0.12.0's CSV of them. The event text read
is the `play` record's sixth field. Text that the readings below do not cover, or
that disagrees with Chadwick's columns, falls back to T08a's inference and is
counted by name; it never stops the run.

## Rulings

1. **What is read from the event text.** Retrosheet's event syntax
   ([RN: The event field of the play record], [RN: Event advances]), with
   `docs/references/retrosheet-notes.md`. Whether a runner was out always comes
   from Chadwick's destination, 0 for out, as in T08a. The text says only where
   and in what order.
   - In the advances after the first `.`, separated by `;`: `<origin>X<base>`,
     its base `1`, `2`, `3` or `H`, followed by parenthesized groups. When
     Chadwick's destination for that origin is 0, the runner is out at that base.
     An error inside the fielders' own group, as in `BX2(7E4)`, means he was safe,
     and Chadwick's destination says so. An error in a group of its own after the
     fielders, as in `BX3(56)(E9/TH)`, leaves the out at the base written.
   - In the main field, before the first `/` or `.`, a fielder run followed by
     `(<origin>)`, where the origin is `B`, `1`, `2` or `3`, as in `43(B)6(1)` or
     `64(1)3`. That runner is out at the base after his origin, and the batter at
     first. A fielder run at the end of the main field with no `(<origin>)` after
     it, as the `3` of `64(1)3`, is the batter's out at first.
   - `+POCS<base>(<fielders>)` alongside a batter play, as in `K+POCS2(2343)/DP`:
     a part of kind pickoff caught stealing for the runner on the base before
     `<base>` (third for `H`), out at `<base>` when Chadwick's destination is 0.
     T08a's checker read `POCS` only at the start of the text; that reading stays.
   - On an advance: a group `(E<fielder>)` or `(E<fielder>/TH)`, or with a base
     after `TH`, charges that fielder an error on that runner's outcome, a
     throwing error when `/TH` is written. `(WP)` and `(PB)` name the kind of an
     advance on a runner play (ruling 4).
   - The modifiers `/INT` and `/FINT` give the play the `interference` mark. No
     other modifier is read.
2. **The order of outs.** On a third-out play with a crossing, the outs are
   ordered as the text writes them:
   - first, the batter's out when it is a catch (`BATTEDBALL_CD` `F`, `L` or `P`)
     or a strikeout, or when the main field is a fielder run alone, as `63`;
   - then the main field's outs in the order written, so that `43(B)6(1)` puts
     the batter first and `64(1)3` the runner from first first;
   - then outs `alongside`, then the advances' outs in the order written.
   This order is used only when every out of the play has a place in it and no
   origin is read twice. Otherwise the whole order falls back to T08a's ruling 7
   and `readFallback:order` is counted. Chadwick's force flags place nothing when
   the text gives a base. Crossings stay placed as T08a's ruling 7 places them,
   from `EVENT_RUNS_CT`: Chadwick's counted crossings before the last out, the rest
   after it. Section 11.2 left the order of outs in the event field unverified;
   this tests it.
3. **Where the text and Chadwick disagree.** For each origin on its own: a base
   read for an origin whose Chadwick destination is not 0, an out with no reading,
   or an origin read twice falls back to T08a's inference for that origin and
   counts `readFallback:location`. Nothing in the text overrides a Chadwick
   destination.
4. **A runner left on his base by the third out.** On a play that makes the third
   out, a runner whose Chadwick destination is his own base while the batter or a
   runner behind him is given that base was forced, and is stated as reaching the
   next base, counted as `forcedAdvanceOnThirdOut`. In the event files of
   2010 to 2019 and 2023, on a third out written `5(2)`, `65(2)` or `15(2)` with
   runners on first and second, Retrosheet's lines write that advance, as in
   `5(2)/FO/G56.1-2`, 724 times and leave it out 141 times. The step
   refuses the unstated runner (`RunnersOnOneBase`), since its default is to stay.
5. **Two kinds on a runner play.** A row with steal, caught-stealing or pickoff
   flags and another runner whose advance is marked `(WP)` or `(PB)` gets one
   part for each flagged runner, as T08a's ruling 5 builds them, and one
   wild-pitch or passed-ball part for the others. Any other mix stays a named row
   the checker cannot translate.
6. **Catcher's interference.** An `X` that is the last pitch of a `C/E2` row is
   dropped and counted as `interferencePitchDropped`. The count is compared after
   the pitches that remain, where it would have been compared before the `X`:
   `CCBX` with count `12` compares 1-2.
7. **Pitches.** `.` is ignored when a pitch string is matched against the one
   before. A `>` followed by a pickoff throw (`1`, `2`, `3`, or `+` and a digit)
   is dropped and counted as `runnerGoingBeforeThrow`; the throw is read as T08a
   reads it, and no mark reaches a later pitch.
8. **What the report says.** As T08a's ruling 12, and that the out's base and the
   order of outs come from the event text where it says. A game in which any
   crossing was placed from `EVENT_RUNS_CT` is still `agreesWithInferredOrder`.
   Each reading is counted under a name of its own, with the prefix `read:`, and
   the per-play list shows readings as well as inferences.

## Out of scope

The step and anything else in `src/`; the catcher's interference design change;
games whose home team batted first (`info,htbf,true`); any text reading not listed
in ruling 1; import and export.

## Tests

Committed, synthetic, run by `bun run test`, written from Retrosheet's
documentation and the examples above. Each asserts the event's exact fields and
the named counts, and replays through the step where the fact is a state.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `S7.2-H;1X3(75)` with two out: runner from first out at third, the run scores | the runner forced out at second and the run lost |
| `8/SF/DP.3-H;1X2(86)` with one out and runners on first and third scores the run | the batter's out ordered last, the runner's out a force |
| `43(B)6(1)/GDP/G4S.3-H(NR)` scores the run | the batter's out last, the out at second a force |
| `64(1)3/GDP/G6.3-H` with one out: runner first, batter last, the run does not count | the batter's out put first, the run counted |
| `K+CS2(243)/DP.3-H(NR)` scores the run, with a caught-stealing part to second | the strikeout made the third out |
| `BX3(56)(E9/TH)` with destination 0 is out at third | the separate error read as safe |
| `BX2(7E4)` with destination 2 is safe at second, and nothing is counted | the `X` read as an out |
| `K+POCS2(2343)/DP` gives a pickoff caught-stealing part, out at second; `+POCSH` out at home | a plain pickoff part, or out at the next base |
| `5(2)/FO/G56` with two out and runners on first and second: runner from first stated at second, counted | the runner left on first beside the batter |
| On `5(2)/FO/G56.1-2` with one out, the stated advance is kept and nothing is counted | the third-out rule applied to every play |
| `SB2.3-H(WP)` gives a steal part to second and a wild-pitch part, with both outcomes; `SB2.3-H(PB)` a passed-ball part; `SB3;SB2.1-2(WP)` an untranslated row | the row left untranslated, or the kind ignored |
| `DGR/7/FINT.1-H` and `S8/INT` have the interference mark; `S8/BR` does not | no mark, or any modifier read as one |
| `BK.1-3(E1/TH)` charges the pitcher a throwing error on the runner and is accepted | no error charged |
| `C/E2` after `CCBX` with count `12` compares 1-2 and is accepted, counted | the `X` kept, or 0-2 compared |
| `CBLBFF` then `.CBLBFFBFB` adds `B`, `F`, `B` and nothing else | the `.` compared |
| `C>1` before `POCS2(134)` reads the throw, counts the `>`, and the next pitch has no mark | a dangling marker, or the mark leaking |
| A read base for an origin Chadwick shows safe, and an origin read twice, fall back and count | the text trusted |
| A third-out play with one out the text does not place orders every out by T08a's rule | a partial order |
| A game whose crossing came from `EVENT_RUNS_CT` with every out read is `agreesWithInferredOrder`; one with no crossing placed is `agrees` | the classification by the old counter |
| The per-play list shows a `read:` name | readings left out of the report |

Keep every T08a test. Those that assert out locations or order use empty event
text; keep them as tests of the fallback, with their counts. Change only tests
that this task's rulings contradict, and say which in the handoff.

Before the handoff, break the checker five ways, one at a time, and record the
assertion that fails: the batter's out ordered first always; `X` advances read at
the next base; `.` compared; the third-out runner left on his base; the count
compared before the remaining last pitch on catcher's interference.

## Rules

As T08a's, and: change only files under `tools/chadwick/` and `test/chadwick/`,
and a gate minimum if the count of exports or properties rises. Edit nothing under
`docs/`.

## Done when

- The tests above pass, and the five broken versions each failed its assertion.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`
  and `bun run chadwick` and sorts the new report.

## Task review

Codex reviewed this task on 2026-12-17 (`mxsc2cg7-is90g`), with nine findings,
all accepted. F1: leaving the third-out runner unstated still collides, which the
coordinator confirmed in the data; ruling 4 now states his forced advance, as most
of Retrosheet's own lines do. F2, F3 and F4 became ruling 1's main-field order,
error groups and alongside `POCS`. F5 became ruling 6, F6 ruling 3 and the
fallback in ruling 2, F7 ruling 8, and F8 the tests. F9: the coordinator settled
`MIN201009050` as a possible result for sorting, stated under "Task". F1 and F9
were left to the owner; the coordinator settled both, since they change how the
checker reads Retrosheet and not how the app scores.
