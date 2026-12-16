# T05: batter plays, awards and third outs

Task kind: domain logic. Spec: sections 7.5 to 7.7, 8.4 and 8.6 of
`docs/plans/2026-12-13-event-model-design.md`, and claims R6, R7 and R9
and property P14 of section 14. Build plan:
`docs/plans/2026-12-15-core-build-plan.md`. T04's code is the start:
`src/features/step.ts` and the modules it imports.

## Task

Make `step` score every batter result, and every play that makes the third
out while a runner crosses the plate. Remove T04's `NotYetSupported`
cases for T05, so that only T06's are left.

## The properties to build to

1. **Total, whole or nothing, derived.** T04's three properties hold for
   every event this tranche adds.
2. **A run counts by rule.** On a third-out play, whether a crossing
   counts follows from the order of the outs and crossings and from the
   third out's kind (OBR rule 5.08(a)).
3. **Open when the facts leave it open.** With no crossing and no order,
   the third out's kind is reported only if every order of the outs gives
   the same one.
4. **An award is the rules' and a default is a reading.** A stated outcome
   can replace a default, and can differ from an award only as ruling 3
   says.

## Input domain

The typed events of T03, as its decoders and checked constructors make
them, on any state that `start` and `step` can produce. Undeclared keys
are ignored. Innings end where T04's do: every event after the top of the
ninth is still T06's.

## Rulings

Owner rulings take effect with the owner's approval of this task. The
counts are from 26,727 real games (Retrosheet, the 2010s and 2023).

1. **Owner: a foul-fly error does not end the plate appearance.** A
   dropped foul fly leaves the batter at the plate with his count. In the
   real files the next line has the same batter, and repeats the earlier
   pitches before any new ones, 457 times out of 457. So `foulFlyError` keeps the batter, the count
   and the due slot; the batter has no resolved outcome; runners stay
   unless stated; and play goes on from there. After it the pending result
   is `open`, and no pitch is just before the next event.
2. **Owner: a mark of interference or obstruction frees a dead-ball
   award.** With `interference` or `obstruction` among the play's marks,
   the umpire placed the runners (OBR rules 6.01(e) and 6.01(h)), so any
   stated outcome stands and the award is only the default. Without one
   the award stays exact. Of 5,229 ground-rule doubles, 18 sent a runner
   beyond the award, and all 18 are marked as fan interference, such as
   `DGR/7/FINT.1-H`. This covers the hit by pitch and the signaled walk
   that T04 built.
3. **Awards and defaults** are the table of section 7.7. Catcher's
   interference is a dead-ball award that T04 left out. An inside-the-park
   home run is not an award.
4. **The order of checks** is T04's (task ruling T1, item 2), without the
   T05 cases. After "too many outs" come, in this order:
   `ForceRemovedInvalid`, `PlayOrderMissing`, `PlayOrderInvalid`,
   `MarkInconsistentWithOuts`. The order stays written in `step.ts` alone.
5. **When the batter becomes a runner.** On every result but two: a
   strikeout whose batter is out, and a foul-fly error. Only then can a
   runner be forced (section 7.6).
6. **The marks checked against outs.** `doublePlay`,
   `groundedIntoDoublePlay` and `linedIntoDoublePlay` need two outs on the
   play; `triplePlay` needs three; `forceOut` needs an out derived as a
   force. In real files all 46,703 plays with a double-play mark have two
   outs. No other mark is checked.
7. **Two refusals the design lacks.** `BatterStillAtBat` is a stated
   outcome for the batter on a foul-fly error. `BalkAlongsideBatterPlay`
   replaces T04's deferral of a balk in `alongside`: under OBR rule 6.02(a)
   either the balk is enforced and there is no batter play, or play goes on
   without regard to the balk. No real play has both. In the order of
   checks, both come where the T05 deferral was.
8. **`Resolution`** gets the third out's `kind`, and `origin` follows the
   order when one is stated. A crossing that does not count stays in the
   resolved play, marked not counted. `ThirdOutKinds` lands in
   `src/domain/plays.ts` and is registered.
9. **A stated order** is kept and checked on every play, and on a runner
   play by the same rules as on a batter play.
10. **No scoring credit.** `fielders`, `battedBall`, credits and marks
    change the state only where this task says so.

## Out of scope

Substitutions, the end of a game and the runs after a winning run,
placed runners, replay as a scan, and the decide functions are T06's.
Retrosheet text is T08's: a force-out line such as `64(1)/FO` leaves the
batter safe at first unstated, and the importer must state it. A finding
about one of these is later work for its tranche.

## Tests

Write each test before the code it tests.

**Section 7.7.** Every row of its replay table, with the resolved play and
the runs, or the refusal with every field. Every batter result with the
bases empty and loaded, against a table written by hand in the test.

**Section 13.9.** Every row of its table from T03's fixtures, from the
first pitch, with the third out's kind. Also the six refusals R6 names.

**Sections 13.1, 13.2 and 13.3** from the first pitch, with no seeded
state. This closes two T04 follow-ups in `docs/backlog.md`: Bumbry's
strikeout at `5@A#0`, and `7@B#1` in 13.3.

**Pairs that must differ:**

| Accepted | Refused, or scored another way | What tells them apart |
| --- | --- | --- |
| `DGR.1-H` with the interference mark | `DGR.1-H` without it | ruling 2 |
| `HP.1-3` with the obstruction mark | `HP.1-3` without it | ruling 2 |
| An inside-the-park home run with the runner from first stopped at third | The same play with no `insideTheParkHomeRun` mark | an award is exact, a default is not |
| A foul-fly error at 1-2, then a strike: strikeout accepted | The same with a fielded out in place of the error: a new batter at 0-0 | ruling 1 |
| A caught fly with the runner from first out at first, batter first in order, a run crossing between | The same with the runner's out first | the batter's out removes the force |
| A strikeout and a caught stealing for the third out, a run crossing before the tag | A fielded out at first for the third out, a run crossing before it | no force and no batter-runner on the strikeout |
| A double play with no crossing and no order | The same with a runner home | only the second needs an order |
| A triple play whose kind is the same in all six orders | One whose kind is open | property 3 above |

**Refusals.** One test per new refusal, with every field, and the state
shown unchanged. One test for each neighboring pair in the new part of the
order, where one event can break both.

**Properties.** Extend T04's generator and its oracle to every batter
result, with marks and orders, and compare after every event. P14 as
section 14 states it. Property P10's balance now has the crossing that did
not count. Show that a batter left at the plate by a third out on the
bases opens his team's next half; T04's test showed only that he stays
due. Assert that the games include each third-out kind, the open one, a
crossing that did not count and a foul-fly error.

Before the handoff, break the code in six ways, one at a time, and record
which test fails for each: a crossing counts on a force; the order is
ignored; the batter's out does not remove a force; `forceRemovedAtOut` is
ignored; an award is exact despite an interference mark; a foul-fly error
brings up the next batter. Restore the code each time.

No test with the five-second limit may take more than one second when the
suite runs alone. The coordinator measures this.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`,
  `readable-functional-code` and `decision-core-architecture` first.
- Add or change files under `src/domain`, `src/features`, `test/domain`,
  `test/features` and `test/support`. In `eslint.config.js` change only
  `vocabularies`. In `test/docs/tsdoc.test.ts` change only the minimum.
- T04's tests of a T05 deferral change to the result or refusal that
  replaces it. The handoff lists each one. No other existing test is
  loosened or removed.
- Files stay under 250 lines and 80 columns, with exports before private
  helpers in modules.
- No dependency, `throw`, cast, non-null assertion or lint comment.
- TSDoc on every export, with the rule of the design or the OBR rule it
  implements.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Done when

- Every row above is a passing test, and the six broken versions each
  failed one.
- No `NotYetSupported` refusal names T05.
- `bun run check` and `bun run test` pass, exactly as written. The
  coordinator also runs `bun run engine`.
- The handoff lists every departure from the design and why, and any
  defect found in it.
