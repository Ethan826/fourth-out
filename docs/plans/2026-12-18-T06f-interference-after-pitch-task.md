# T06f: catcher's interference after an in-play pitch

Task kind: a change to one rule of the step, with the checker's workaround
removed. Spec: section 8.3 of `docs/plans/2026-12-13-event-model-design.md`,
changed as below with the owner's approval of 2026-12-18.

## Task

The step accepts catcher's interference only while the pending result is
`open` (`src/features/plate-appearance.ts`, the `admitted` table). Section 8.3
left open which pitch letter Retrosheet writes before `C/E2`. The real games
settle it: in the event files of 2010 to 2019 and 2023, every one of the 434
`C/E2` lines, and every one of the 7 lines with another fielder (`C/E1/OBS`,
`C/E3/OBS`), has `X` as its last pitch, an in-play pitch whose pending result is
`ballInPlay`. So the step refuses every real catcher's interference with
`PlayInconsistentWithPitch`.

T08a2 worked around it in the checker by dropping that `X`
(`tools/chadwick/play.ts`, `interferenceDropped`), which left 19 games stuck on a
`>` before the dropped `X` and needed a boolean parameter that T08a2's review
flagged (`docs/backlog.md`, "Left by T08a2", `F3`).

Make the step accept catcher's interference after an in-play pitch, and make the
checker keep the `X`.

## What changes in the approved design

The owner approved this on 2026-12-18. The coordinator writes it into the design
at landing.

1. **Section 8.3, the table of pending results.** `ballInPlay` admits catcher's
   interference as well as the results it lists. `open` still admits it.
   `fourthBall`, `thirdStrike` and `pitchHitBatter` still refuse it.
2. **Section 8.8, the count field, case (a).** Catcher's interference after an
   in-play pitch takes case (a), as a ball put in play does: the line's count is
   the count before the `X`, and no `observedCount` is written. This is for the
   import, T08b; nothing in `src/` reads the count field yet.
3. **Section 7.5, the play's result.** `C/E<fielder>` for any fielder is catcher's
   interference, with that fielder in the play's `fielders`. OBR rule 5.05(b)(3)
   awards first base when "The catcher or any fielder interferes with him." For
   the import, T08b; the checker already maps Chadwick's code 17 to it.

## Input domain

A batter play whose result is catcher's interference, after any pending result,
with any runners on base. The step's award for it (design section 7.7) does not
change.

## Rulings

1. **The step.** Add catcher's interference to the results `ballInPlay` admits in
   the `admitted` table, and nothing else in `src/`. The count is left as the
   pitches before the `X` made it, since an in-play pitch adds no ball or strike.
2. **The oracle.** `test/features/step-oracle.ts` keeps its own table of what each
   ending admits (`admits`). Change it the same way, so that the oracle and the
   step agree.
3. **The checker.** Remove the dropping of `X` before `C/E2`, its counter
   `interferencePitchDropped` and the `interferenceDropped` parameter of
   `applyPitches`. The count of a catcher's interference row is then compared
   before its last pitch, as for any batter play.
4. **The interfering fielder.** On every interference row (Chadwick's event code
   17) `FLD_CD` is 0 and the fielder is in `ERR1_FLD_CD`: 2 on all 434 `C/E2`
   rows, 1 on the 6 `C/E1`, 3 on the 1 `C/E3`. For code 17 only, the checker takes
   `fielders` from `ERR1_FLD_CD`.
5. **The count's checkpoints.** 1-2 in the tests below is the count just before
   the interference batter play. After it the plate appearance is closed and the
   next batter is due at 0-0.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| After `C`, `C`, `B`, in play, catcher's interference is applied with the count 1-2 just before it; the batter is on first and the next batter is due at 0-0 | refused with `PlayInconsistentWithPitch { pending: ballInPlay }` |
| After an in-play pitchout, the same | only in play admitting it |
| After an in-play pitch at an unknown count, the same | the change tied to a known count |
| With a runner on first and his outcome unstated, the award forces him to second | the award not applied after a pitch |
| With the bases loaded and outcomes unstated, every runner is forced one base and one run scores | the forced chain not applied after a pitch |
| With a runner on second only and his outcome unstated, he stays | an unforced runner moved |
| Catcher's interference with no pitch is still applied | `open` no longer admitting it |
| After four balls, after three strikes and after a hit batter, each separately: `PlayInconsistentWithPitch` with that pending result and `catchersInterference` | every pending result admitting it |
| After an in-play pitch, a signaled intentional walk and a foul-fly error are still refused | the change made to every result `open` alone admits |
| A deterministic generated game with catcher's interference applied after an in-play pitch, checked against the oracle; generator scripts `[144, 71]` give one with no change to `test/support/` | the oracle's table left as it was, unseen by the random sweep |
| Checker: `C/E2` after `CCBX` with count `12` keeps the `X`, compares 1-2, and counts no `interferencePitchDropped` | the `X` still dropped |
| Checker: the same row with count `02` is `differs:count` before the `X` is applied | the count compared after the `X`, or not at all |
| Checker: `C/E2.1-2` after `1BB>X` replays with `runnerGoing` on the `X` and the runner on second | a dangling marker |
| Checker: rows written as Chadwick writes them, `FLD_CD` 0, for `C/E2` (`ERR1_FLD_CD` 2), `C/E1/OBS/G34S` (1) and `C/E3/OBS/G3S-` (3) replay with that fielder in `fielders` | the fielder read from `FLD_CD` and lost |

Change the existing test `compares the count after dropping the interference
pitch` in `test/chadwick/pitches.test.ts`, and any other that asserts the refusal
or the dropped `X`, and say which in the handoff. Put new checker tests in a new
file, since `pitches.test.ts` is near the 250-line limit. Keep every other test.

Before the handoff, break the code three ways, one at a time, and record the
assertion that fails: `CatchersInterference` left out of the `ballInPlay` list in
the step's table (the entry stays); the oracle's table left as it was; catcher's
interference added to every pending result.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Change in `src/` only `src/features/plate-appearance.ts`. Change tests under
  `test/features/` and `test/chadwick/`, and `tools/chadwick/`. Edit nothing under
  `docs/`.
- TSDoc on every export and every property. No cast, non-null assertion, `throw`
  or lint comment.

## Done when

- The tests above pass, and the three broken versions each failed its assertion.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`
  and `bun run chadwick`, and the 19 games stuck on a `>` and the 6 with another
  fielder run past that play.

## Task review

Codex reviewed this task on 2026-12-18 (`mxt1vfbv-je7g30`), with seven findings,
all accepted. F1 became ruling 4, which the coordinator confirmed in the CSV. F2
became ruling 5. F3 is the coordinator's at landing: sections 7.5, 8.3's prose
and 15 change too. F4 to F7 became the tests and the mutants.
