# T06d: the count and the pending result as one state

Task kind: refactor with no change in behavior, and one test left by T06c. Spec:
section 8.3 of `docs/plans/2026-12-13-event-model-design.md`, and "The count as
one state machine, after T06c" in `docs/backlog.md`. Where a ruling below differs
from the design, the ruling wins.

## Task

A pitch changes two facts together: the count, and the pending result, which says
how the pitch may have ended the plate appearance. `src/features/count.ts` works
them out in two functions that share no result. `pendingAfter` calls `countAfter`
again and reads the pitch outcome a second time, because `CountEffect` has one
member, `EndsPlateAppearance`, for both a ball in play and a hit batter.
`CountEffect` also has two members that do the same, `AddStrike` and
`AddStrikeAlways`.

Give `CountEffect` one member for each thing a pitch can do, and write one
function from a count and an effect to the next count and pending result.

## The properties to build to

1. **Nothing changes outside the code.** Every ledger folds, replays and is
   decided exactly as before, with the same states and refusals. `CountEffect` is
   never stored, so no file changes.
2. **One transition.** One definition holds every rule for a pitch in section
   8.3's two tables. Its two callers may each call it. No other code compares a pitch outcome to find the count or the pending
   result.
3. **The compiler checks the cases.** Adding an effect without its transition
   does not compile.

## Input domain

The twenty members of `PitchOutcome`, and the counts an open plate appearance can
have: 0 to 3 balls with 0 to 2 strikes, and unknown. The step refuses a pitch
once the pending result is not `open`, so the function never sees one. Property
P11 does go past those counts, so the function keeps today's answers for any
`Count`. Balls and strikes go on adding up. After an effect that neither puts the
ball in play nor hits the batter, four or more balls give `fourthBall`, then three
or more strikes give `thirdStrike`. At 4-3, a no-pitch leaves 4-3 and
`fourthBall`.

## Rulings

Owner rulings take effect with the owner's approval of this task. The rest are
the coordinator's.

1. **Owner: the effects.** `EndsPlateAppearance` becomes `PutsBallInPlay`
   (`putsBallInPlay`) and `HitsBatter` (`hitsBatter`). `AddStrikeAlways` goes, and
   a foul bunt has the effect `AddStrike`. The other members keep their names.
   `ballInPlay` and `pitchHitBatter` belong to `PendingResult`, so they cannot be
   used here.
2. **The function** is `countStateAfter(count, effect)` in
   `src/features/count.ts`. It returns a `CountState`, the `count` and `pending`
   fields of `PlateAppearanceState`, picked from that type. The backlog says "from
   the state". It takes only the count, because the pending result before a pitch
   is always `open` and a parameter nothing reads would mislead.
3. **`countAfter` and `pendingAfter` go.** `afterPitch` in
   `src/features/plate-appearance.ts` and `mayBeThirdStrike` in
   `src/features/third-strike.ts` use the new function once each.
   `mayBeThirdStrike` keeps its rule: a known third strike, or an effect of
   `AddStrike` that leaves the count unknown. The list `addsAStrike` goes.
4. **Exhaustive.** Use `Match.exhaustive`, or a `Record` keyed by the effects. No
   `Match.orElse`.
5. **`countEffectOf`** stays the one table from an outcome to its effect.
6. **No state machine library** (owner, 2026-12-17). `Schema`, `Match`, `Option`
   and a `Record` are enough.
7. **T06c's leftover** (`mxrwkqno-yxr70x:F1`) is a test alone. It goes in
   `test/features/decide-refusals.test.ts`, since `replay-decide.test.ts` has 245
   lines. Start from one ledger that has a refused event. A record at the end is `RecordAfterError`. An insert before the refused
   event is accepted, with its stored anchor, and its replay still flags the same
   event. Both acts record the same harmless event. The entry just before the
   refused one in the walk is not the refused entry's own anchor, so the two
   anchors differ.

## Out of scope

The checks on a batter play, `observedCount`, the fields of
`PlateAppearanceState`, the places that start a plate appearance, and any other
cleanup. A finding about one of these is later work.

## Tests

| Fact | A wrong version that must fail |
| --- | --- |
| Each of the 7 effects from each of the 13 counts, 91 transitions, gives the count and pending result of section 8.3 | A foul at two strikes adds a strike; a foul at one strike does nothing |
| A no-pitch at 4-3 leaves 4-3 and `fourthBall` | `thirdStrike` is looked at first |
| A third strike on a foul bunt is pending `thirdStrike` | A foul bunt has the foul's effect |
| A hit batter is pending `pitchHitBatter`, a ball in play `ballInPlay`, also at an unknown count | The two effects swapped; both give `open` at an unknown count |
| An unknown pitch makes the count unknown, and a later ball or strike leaves it so | An unknown pitch leaves the count alone; a ball makes an unknown count 1-0 |
| After a strike at an unknown count, a strikeout is judged at that pitch; after a foul it is not | `mayBeThirdStrike` takes a foul as a third strike; it ignores a strike at an unknown count |
| Ruling 7's pair | Every record is refused while the game holds a refused event; an insert before is anchored on the refused entry's own anchor |
| Property 3 | A new member of `CountEffect` with no transition: `tsc` fails where the effects are dispatched |

Write the expected transitions by hand or from a direct count in the test, never
from `count.ts`. The three tables in `test/features/count.test.ts` and property
P11 keep every expected value; only the calls change. No other existing test
changes, apart from the export count.

Before the handoff, make each wrong version above, one at a time, and record the
test that fails, or the compiler's error for the last row. Existing tests may be
the ones that catch some. These edits may touch files outside the list below, as
`src/features/decision-checks.ts` for ruling 7. Restore the code each time.

No test with the five-second limit may take more than one second when the suite
runs alone.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. This target
  has no `tl-test`, whatever the brief says.
- Change only `src/domain/pitch.ts`, `src/features/count.ts`,
  `src/features/plate-appearance.ts`, `src/features/third-strike.ts`, the
  `CountEffect` entry in `eslint.config.js`, `test/features/count.test.ts`,
  `test/features/decide-refusals.test.ts`, and the minimum and its comment in
  `test/docs/tsdoc.test.ts`. A new test file may be added under `test/features`.
- Files stay under 250 lines if they are now, and new lines under 80 columns.
- No dependency, `throw`, cast, non-null assertion or lint comment.
- TSDoc on every export, with the design section it implements. Never cite a
  ruling of this task by number in the code.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Task review

Codex reviewed this task on 2026-12-17 (`mxrxbs3s-h2rxzt`), with four findings,
all accepted. F1 allowed the temporary edits for the wrong versions. F2 fixed the
answers past the end of a plate appearance. F3 narrowed property 2 and ruling 6.
F4 added the second wrong version in most rows and the compiler's row.

## Done when

- Every row of the table is a passing test, and each wrong version failed one.
- `bun run check` and `bun run test` pass. The coordinator also runs
  `bun run engine`, and compares whole random games before and after the change.
- The handoff lists every departure from this task and why.
