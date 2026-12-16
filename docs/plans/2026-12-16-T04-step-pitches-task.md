# T04: the step for pitches, runner plays and plate appearances

Task kind: domain logic. Spec: sections 8.1 to 8.6 of
`docs/plans/2026-12-13-event-model-design.md`, the parts of 7.6 and 7.7
that ruling 2 lists, and claims R4, R5, C1 and C5 of section 14. Build
plan: `docs/plans/2026-12-15-core-build-plan.md`.

## Task

Write the state of a game and the pure function that takes a state and
one event to the next state or to one named refusal. This tranche scores
everything that happens without a batted ball: pitches and the count,
pickoff throws, runner plays, walks, hit batters and strikeouts. It
opens and closes plate appearances and half-innings.

## The properties to build to

1. **Total.** For every state that `start` and `step` can produce and
   every typed event, `step` returns the next state or exactly one
   refusal with the event's `EventRef`. It never throws.
2. **Whole or nothing.** A refused event changes nothing, whichever of its
   parts is wrong.
3. **Derived.** The state is a function of the setup and the events so
   far. Nothing in an event states it.
4. **Honest about its limits.** An event whose rules belong to a later
   tranche gives the refusal `NotYetSupported` with the tranche that will
   handle it. It never gives a wrong or partial state.

## Rulings (coordinator, 2026-12-16)

1. **Modules.** `src/domain/state.ts` and `src/domain/resolution.ts` (the
   types of section 8.2); `src/features/count.ts`; `src/features/step.ts`
   as the one entry point, with its parts split by responsibility. `start`
   uses `checkLineupCards` from T03 and gives `IllegalLineup` with the
   entry identifiers.
2. **What T04 scores.** Every event kind except `substitution` and
   `gameCalled`. Among batter results: walk, intentional walk, signaled
   intentional walk, hit by pitch, strikeout. For these and for runner
   plays, T04 fills defaults and awards as section 7.7 says, and checks
   where every runner ends.
3. **What gives `NotYetSupported`.** For T05: the other batter results; a
   play that makes the third out while a runner crosses the plate; a play
   that states `order`, `forceRemovedAtOut` or a mark. For T06:
   `substitution`; `gameCalled`; every event once the top of the ninth is
   complete, since endings and the placed runner start there. T05 and T06
   remove their cases, and the refusal itself goes with the last one.
4. **The balk.** The design calls its award exact. OBR rule 6.02(a), read
   by the coordinator in the 2026 edition, gives each runner one base and
   adds that after a balk with a wild throw a runner "may advance beyond
   the base to which he is entitled at his own risk". So the award is a
   minimum. The extra bases are scored as a balk and then an advance on an
   error (owner, 2026-12-16): OBR rule 9.12(a) charges the wild throw as
   an error, and a wild pitch cannot be the reason, because rule 9.13(a)
   asks for a legally delivered ball. So a runner who is safe, or scores,
   beyond the award needs an error among his stated credits. Without one,
   and for a stated stop short of the award, the play is refused with
   `OutcomeConflictsWithAward`. An out beyond the award stands and needs
   no error.
5. **Who leads off** follows OBR rule 5.04(a)(3), where the design cites
   5.04(a)(2). The behavior of section 8.4 is right: a batter at the plate
   when the third out is made on the bases leads off the next inning.
6. **A strikeout's batter** is out by default. A stated `reached(first)`
   stands, which is the uncaught third strike. Whether rule 5.05(a)(2)
   allowed him to run is not checked here; it goes to `docs/backlog.md`.
7. **The order of checks.** When one event breaks several rules, the
   refusal is the first in this order: the end of the event's support
   (ruling 3); the asserted batter; the pending result; the count; the
   runners' origins; awards; two runners on one base; a runner passed; too
   many outs. The code has this order in one place.
8. **Vocabularies that land:** `Halves`, `PendingResults`, `CountEffects`.
   `GameEndReasons` and `DesignatedHitterStatuses` wait for T06, and
   `ThirdOutKinds` for T05.
9. **State fields that wait for T06:** the DH status, players displaced or
   gone, slots held, and who pitched or batted in part of a plate
   appearance. `inningStartScore` is kept from the start.

## Out of scope

Replay as a scan, `stateAt`, the decide functions, raw lines, and the
cases of ruling 3. A finding about one of these is Later work for its
tranche. A defect in the listed sections that the code exposes is in
scope: follow the 2026 rules as this task quotes them and the worked
examples, and say so in the handoff.

## Tests

Write each test before the code it tests.

**The count.** Every `PitchOutcomes` value at 0-0, at 3-2 and at an unknown
count, against a table written out by hand in the test. Property P11.

**Refusals.** One test for each row of section 8.6 that T04 can reach,
with every field, and the state shown unchanged. One test for each case
of ruling 3. One test for each neighboring pair in ruling 7's order, with
an event that breaks both rules.

Near misses that must be accepted:

| Case | Why it is close |
| --- | --- |
| A foul at two strikes; a foul bunt at two strikes | one leaves the count, and the other is strike three |
| A walk after an unknown pitch, and after no pitch at all | the count was not seen |
| A passed ball, then the batter play, after strike three | a runner play may come between |
| A signaled walk at 1-1, at 3-2, and at an unknown count | claim C5 |
| A walk with a runner on second only; with first and third; loaded | only forced runners move, and one run scores |
| A runner who goes beyond his base on a walk | the award is a minimum |
| A runner from first who reaches third on a balk and the pitcher's throwing error | accepted; the same play with no error is refused, and so is one with a wild pitch as its cause |
| A double steal in which the lead runner is out | the trailing runner is safe at the base the other left |
| A strikeout with a runner caught stealing for the second out of the play | two outs on one play |
| A caught stealing for the third out, with the batter at the plate | section 13.2 |
| A runner play that states nothing for a runner on base | he stays |

**Worked examples.** From T03's fixtures, every row of the tables in
sections 13.1, 13.2, 13.3, 13.7 and 13.10, with each state field that the
table shows. Where a section's prefix needs a batted ball, the test starts
from a state built by a test helper, and the handoff lists those rows.
T05 runs the same rows from the first pitch.

**Properties,** over generated games of the events T04 supports:

| Claim | Property |
| --- | --- |
| P9 | `step` gives a state or a refusal and never throws; a play whose last outcome alone is impossible changes nothing |
| Runners | no player is on two bases, and every runner is in the batting team's order |
| Conservation | in each finished half-inning, the batters who completed a plate appearance equal runs, outs and runners left, with a batter left at the plate counted in none of them |
| Batting order | the batters who complete plate appearances follow the order with none skipped |
| Oracle | a second, plain scorer in `test/features`, written from the rules and not from `step.ts`, gives the same outs, bases, score and count |

Before the handoff, break the code in five ways, one at a time, and record
which test fails for each: a foul at two strikes is strike three; a walk
moves every runner; the batter at the plate loses his turn after a third
out on the bases; a refused play keeps its first runner's move; the
pending result is forgotten after a runner play. Restore the code each
time.

No test with the five-second limit may take more than one second when the
suite runs alone on the coordinator's machine.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`,
  `readable-functional-code` and `decision-core-architecture` first.
- Add or change files under `src/domain`, `src/features`, `test/domain`,
  `test/features` and `test/support`. In `eslint.config.js` change only
  `vocabularies`. In `test/docs/tsdoc.test.ts` change only the minimum.
- No dependency, `throw`, cast, non-null assertion or lint comment.
- TSDoc on every export, with the rule of the design or the OBR rule it
  implements.

## Done when

- Every row above is a passing test, and the five broken versions each
  failed one.
- `bun run check` and `bun run test` pass, exactly as written. The
  coordinator also runs `bun run engine`.
- The handoff lists every departure from the design and why, and any
  defect found in it.
