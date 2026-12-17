# T06a: substitutions and the lineups during a game

Task kind: domain logic. Spec: sections 7.8, 8.1, 8.4 and 8.6 of
`docs/plans/2026-12-13-event-model-design.md`, and claim R10 of section
14. Where a ruling below differs from the design, the ruling wins.

T06 of the build plan is split in three, because T05 needed three rounds at
about half its size. T06a is this task. T06b is extra innings, the placed
runner, the end of the game and `gameCalled`. T06c is replay, the state at
a point and the decide functions.

## Task

Make `step` apply every `substitution`, keep each team's lineup through the
game, and check the fielding team's lineup at its pitches and plays. Also
fix two leftovers of T05 (ruling 12).

## The properties to build to

1. **Total, whole or nothing, derived.** As in T04 and T05.
2. **The rules decide who is where.** Who leaves, which position is vacant
   and whether the designated hitter (DH) is still in use follow from the
   state and the substitution. No event states them.
3. **A team may be incomplete between its substitutions.** Only the team
   in the field is checked, and only at a pitch or a play.
4. **The order within a run does not matter when nothing is given twice.**
   Take a run that names each player once, gives each batting slot once and
   gives each position once. If two of its orders are both accepted, and so
   is the next pitch or play, the state after that event is the same, apart
   from event references and the order of any list. When a run gives
   something twice, the later substitution stands.

## Input domain

The typed events of T03, as its decoders and checked constructors make
them, on any state that `start` and `step` can produce. A spread copy that
dropped its slot is outside it.
Every event after the top of the ninth is still refused as T06's, and so is
`gameCalled`. A pinch runner for the placed runner is T06b's.

## Evidence

The coordinator ran a model of these rules over 26,727 real games
(Retrosheet, the 2010s and 2023) with 301,452 substitutions. The script is
`~/Desktop/fourth-out-checks/references/count-substitutions.py`.

- The lineup check refuses no pitch or play in any of them.
- All 59,076 pinch hitters and 9,102 pinch runners were for the team at
  bat, and every other substitution was for the team in the field.
- Every pinch hitter took the slot of the batter due, and 124 of them
  entered in the middle of a count. Every pinch runner took the slot of a
  player who had reached or batted in that half. The count does not show
  that he was still on base.
- Four times a pitcher replaced on the mound took a fielding position and
  a batting slot in the same run of substitutions.
- One player came back after he had left the game (Boston, August 25,
  2017). The file notes that he should not have batted.
- No substitution came between a ball in play and its play.

## Rulings

Owner rulings take effect with the owner's approval of this task. The rest
are the coordinator's. Rule numbers are those of the 2026 Official Baseball
Rules (OBR).

All new refusals also have the `event` reference, as section 8.6 says.

1. **Owner: a player who has left may not come back**, so the step refuses
   him with `ReentryNotAllowed`. Under the comment on OBR rule 5.10(d) a
   play counts even when such a player took part, so a game like Boston's
   cannot be recorded as it happened. The refusal protects the scorer from
   a wrong name, which is far more common.
2. **Owner: limits on when a manager may make a change are not checked.**
   They are the minimum of three batters (rule 5.10(g)), the starting
   pitcher's first batter (5.10(f)), one turn at bat for the starting DH
   (5.11(a)(2)), and one move of a pitcher to another position in an inning
   (comment on 5.10(d)). The umpire enforces them, some have exceptions for
   injury that no event records, and none changes who bats or fields.
3. **When the DH role ends.** It ends for the rest of the game as soon as,
   after a substitution is applied, one of these is true. The rule 5.11(b)
   starter is exempt from the first two while he is both pitcher and DH.
   - The pitcher holds a batting slot (rules 5.11(a)(5), (9), (10), (14)).
   - The DH holds a fielding position (5.11(a)(12)).
   - A player who has been the pitcher at any time since the run began
     holds another position (5.11(a)(8) and 5.11(b)). So it ends in both
     orders: the pitcher moves to left field and a reliever comes in, or the
     reliever comes in first.

   Rule 5.11(a)(14), a fielder who goes to the mound, is missing from the
   design's table. A pinch runner who later pitches is covered by the first
   case.
4. **The rule 5.11(b) starter.** He was replaced as pitcher if, when the run
   ends, another player pitches and he is at no position. From then on he
   may not pitch: `PitcherMayNotReturn { team, player }`. He stays the DH.
   Replaced as DH only, he keeps pitching and may not bat again, which
   `BattingSlotChanged` covers. A pitcher, this one included, who moved from
   the mound to another position was not replaced and may pitch again.
5. **Owner: which side may use which role.** Rule 5.10(a) allows a change
   at any time the ball is dead, so this is a convention of the record, the
   one the event files follow. `pinchHitter` and `pinchRunner` are
   for the team at bat, and `fielder` and `designatedHitter` for the team in
   the field. Otherwise the refusal is `RoleNotForSide { team, role }`,
   with the role's tag.
6. **Whom a pinch hitter or runner replaces.** A pinch hitter takes the
   slot due, and a pinch runner the slot of a player on base. In both, the
   substitute is another player. Otherwise the refusal is
   `NobodyToPinchFor { team, player, slot }`. A pinch runner takes the
   runner's place and keeps his `reachedOn`, `pitcher`, `catcher` and
   `responsiblePitcher`. A pinch hitter takes over the count.
7. **The game pitcher may pinch-hit or pinch-run only for the DH** (rule
   5.11(a)(10)). With the DH in use and the slot another player's, the
   refusal is `PitcherMayPinchOnlyForDesignatedHitter { team, player,
   slot }`.
8. **The `designatedHitter` role** is for the DH slot while the DH status
   is `active` (rules 5.11(a)(3) and (7)). Otherwise the refusal is
   `DesignatedHitterRoleNotAvailable { team, player, slot, status }`. Given
   to the player who is the DH already, the role changes nothing. Given to
   the player at pitcher, it is `PitcherAsDesignatedHitterAfterStart`, even
   for the rule 5.11(b) starter.
9. **No substitution while a play is owed.** When the pending result is not
   `open`, the plate appearance has ended and its play is not recorded yet,
   or the ball is alive (rule 5.10(a) asks for a dead ball). The refusal is
   `SubstitutionBeforePlay { pending }`. After a substitution no pitch is
   just before the next event, so an `onPitch` runner play is refused.
   Every applied substitution, one that changes nothing included, does
   this, and it is the plate appearance's first event if it has none.
   Otherwise the plate appearance stands, apart from its batter and the
   records of ruling 11.
10. **The order of checks.** For a substitution, after T04's check (a):
    `SubstitutionBeforePlay`, `RoleNotForSide`, `ReentryNotAllowed`,
    `PitcherAsDesignatedHitterAfterStart`,
    `DesignatedHitterRoleNotAvailable`, `PitcherMayNotReturn`,
    `BattingSlotChanged`, `PitcherMayPinchOnlyForDesignatedHitter`,
    `NobodyToPinchFor`. For a pitch, a pickoff throw, a runner play and a
    batter play: `DefenseIncomplete`, then `LineupInconsistent`, both right
    after check (a) and before every other check. The check runs at
    every one of these events, because an unchanged lineup passes again.
11. **Who pitched and who batted.** The open plate appearance records each
    pitcher and each batter in it with the count when he entered, the first
    ones from 0-0, as in section 13.5. The count is the state's, so it can
    be unknown. A pitcher or batter is taken out of the record when he is
    replaced with no pitch or play since he entered or since the plate
    appearance opened. "Pitch or play" has one meaning in this task, section
    7.8's: a `pitch` of any outcome, `pickoffThrow`, `runnerPlay` or
    `batterPlay`.
12. **Two leftovers of T05.** A foul-fly error clears
    `mayRunOnThirdStrike` (OBR rule 5.05(a)(2); `mxqmsz3r-7hud8c:F1` in
    `docs/backlog.md` has the sequence the step refuses wrongly). And a
    test shows that the `forceOut` mark is accepted on a play that makes
    the third out with no order and leaves its kind open: one out, the
    batter out at first, an unforced runner from second out at third.
13. **`BattingSlotChanged`** reports `held`, and `named` as an option,
    since a pitcher who holds a slot may be named with none. It also covers
    a player who held a slot and lost it in the same run, even when the
    substitution gives him that slot back. A pitcher with no slot is applied whatever the DH
    status. If that leaves the lineup wrong, a later substitution of the run
    can repair it, and otherwise the lineup check refuses the next event.
14. **`PlayerNotInGame` is not built.** The design lists it without a
    case, since a player not in the game is a substitute.
15. **One definition of the lineup relations.** The check during the game
    and the check of the starting card use the same one.
    `LineupInconsistent` has the reasons of `IllegalLineupReason`. A missing
    fielder cannot reach code that needs one: the check gives the pitcher
    and the catcher to what follows, with no fallback value.
16. **The DH status** is a new vocabulary, `DesignatedHitterStatus`:
    `notUsed`, `active`, `ended`, in Domain and registered.

The rest of section 7.8 stands as written: who is displaced, when a run of
substitutions ends, who leaves at its end, and that a position given up and
not taken is vacant. Its sentence that a DH who moves to a position leaves
if another player takes his slot is wrong, as the overruled finding
`mxpdunoh-at8wpi:N2` says. He stays in the game, and the lineup check
refuses the next pitch or play.

## The DH rules, by number

The rulebook is outside the worktree, so this is what each part says, in
the coordinator's words. The numbers are those the tests use.

| Rule | What it says |
| --- | --- |
| 5.10(d), (e) | A player removed may not come back. A player in the batting order may not run for a teammate. |
| 5.11(a)(3) | A team that starts without a DH may not use one. |
| 5.11(a)(4), (6) | A pinch hitter or pinch runner for the DH becomes the DH. The DH may not pinch-run. |
| 5.11(a)(5), (12) | The DH may play in the field and keeps his slot. The role ends, and the pitcher bats in the slot of the fielder replaced, or in another one if the manager makes several changes. |
| 5.11(a)(7) | The DH's slot cannot be changed. |
| 5.11(a)(8) | The role ends when the pitcher moves to another position. |
| 5.11(a)(9) | The role ends when a pinch hitter for any player later pitches. |
| 5.11(a)(10) | The pitcher may bat or run only for the DH, and the role ends when he does. |
| 5.11(a)(14) | The role ends when a fielder goes to the mound. |
| 5.11(b) | A starter may be both pitcher and DH, as two people. Replaced as pitcher, he may go on as DH but not pitch again. Replaced as DH, he may go on pitching but not bat. Moved to another position, he ends the role. Only a starter can hold both. |

## Out of scope

Extra innings, the end of the game, replay, the decide functions,
Retrosheet text, credit, batting out of turn, and whether one player is on
both teams. A finding about one of these is later work.

## Tests

Write each test before the code it tests.

**Section 7.8.** Both DH examples, the double switch and the swap, the
pinch hitter for the left fielder with and without a replacement in the
next half, each with the state after every event. The shared fixture of
section 13 has other lineups, so each example gets a setup of its own that
matches its text. **Section 13.5** from the first pitch, every row, with the
pitchers of the plate appearance. Claim R10's placed runner is T06b's.

**Each DH rule.** One test for each row of the table above, and for each
case of 5.11(b): replaced as pitcher, as DH, as both, and moved to another
position. Each goes on to the next pitch or play in the field.

**Pairs that must differ:**

| Accepted | Refused, or a different state | What tells them apart |
| --- | --- | --- |
| The DH in use, a reliever with no slot | The same reliever in a fielder's slot, with the change that completes the lineup: the next pitch applies and the role has ended | ruling 3 |
| A reliever with no slot, and the DH stays in use | The same reliever, then the old pitcher in left field and in the left fielder's slot: the role ends, in both orders | ruling 3, third case |
| The old pitcher takes left field and the left fielder's slot in the same run, with a legal lineup at the end | The same substitution one pitch later: `ReentryNotAllowed` | when a run ends |
| A pitcher moves to first base and later pitches again | The 5.11(b) starter, still the DH, named as pitcher in the slot he holds | ruling 4 |
| The 5.11(b) starter in left field and a reliever on the mound, in both orders: he may pitch again later | The reliever alone: he may not | ruling 4, the run's end |
| The game pitcher pinch-hits for the DH, who is due: the role ends | He pinch-hits for the shortstop, who is due. The same pair for a pinch runner, with the player replaced on base | ruling 7 |
| A pinch hitter at 1-2: the count is 1-2 at once, and a swinging strike and a strikeout follow | The same with a new batter due: the count is 0-0 | a pinch hitter takes the count |
| A pinch hitter replaced with no pitch or play: not in the record | One replaced after a pitch, and one after only a pickoff throw: listed with his count. The same for a pitcher | ruling 11 |
| A pinch runner for the runner on second | The runner's slot is on no base | ruling 6 |
| The team at bat with a position vacant bats on, and the player replaced has left | The same team's first pitch in the field | property 3 |
| A substitution at a full count | One after ball four, a third strike, a ball in play and a hit batter, each with no play recorded | ruling 9 |
| An `onPitch` runner play after a pitch | The same with a substitution between | ruling 9 |

In the pinch runner's test, give the runner a responsibility override that
differs from his pitcher, change the pitcher and catcher first, and check
all four kept fields while the new runner is still on base.

**The lineup check.** Several vacant positions, in order; nine positions
filled and the relation broken; each at a pitch, a pickoff throw, a runner
play and a batter play. A refused pitch or play leaves both teams' open runs
as they were.

**Refusals.** One test for each refusal, with every field, and the state
shown unchanged. One test for each neighboring pair in ruling 10 where one
event can break both; the handoff lists the pairs where none can. The
reasons of `IllegalLineupReason` that no accepted substitution can reach
keep their tests on the starting card.

**Properties.** Extend the generator with substitutions, legal and not, for
both teams, from all three kinds of starting card. Write the oracle for them
on its own, without the code under `src/features`, and give it the event
references, so that the whole state is compared after every event, runners'
records and lineups included. Test property 4 over generated runs. After
every accepted pitch or play, assert nine distinct batters for each team,
nine distinct fielders for the team that was in the field for it, and
nobody in a lineup who has left. Show that the generated games include
each way the DH role ends, a pinch hitter in mid-count, a pinch runner, a
double switch and a 5.11(b) starter replaced in each role.

Before the handoff, break the code in seven ways, one at a time, and record
which test fails for each: a fielder who goes to the mound leaves the DH
role active; the run of the team at bat stays open until that team
is in the field; a pinch
hitter for a fielder leaves the position filled; a pinch runner loses the
runner's pitcher; a displaced player leaves at once; the 5.11(b) starter may
pitch again; a pinch hitter starts at 0-0. Restore the code each time.

No test with the five-second limit may take more than one second when the
suite runs alone. The coordinator measures this.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`,
  `readable-functional-code` and `decision-core-architecture` first.
- Add or change files under `src/domain`, `src/features`, `test/domain`,
  `test/features` and `test/support`. In `eslint.config.js` change only
  `vocabularies`. In `test/docs/tsdoc.test.ts` change only the minimum and
  its comment.
- Files stay under 250 lines and 80 columns. `src/features/step.ts` has 249
  lines, so move what it needs into modules of its own. The order of the
  checks stays written in one place.
- The test that expects a leadoff pinch hitter to be refused as T06's
  changes to an accepted case, and a substitution after the top of the ninth
  becomes the new control for check (a). The test vocabulary inventory
  gains `DesignatedHitterStatus`.
- `checkBattingOrder` in `test/support/game-checks.ts` compares fixed names.
  It must still check that the slots come up in order, now against the
  oracle's player in each slot. The seed helper in `test/support/step.ts`
  changes as the new state needs. The oracle clears `strikeUnseen` on a
  foul-fly error. No other existing test is loosened or removed, and the
  handoff lists every one that changed.
- No dependency, `throw`, cast, non-null assertion or lint comment.
- TSDoc on every export, with the design section or OBR rule it implements.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Task review

Codex reviewed this task on 2026-12-16 (`mxr0qnkb-gh7ygk`), with ten
findings, all accepted. F1 and F2 changed property 4 and rulings 3 and 4;
F3 the property on fielders; F4 the input domain and ruling 13; F5 rulings 9
and 11; F6 to F9 the tests and rules; F10 added the table of DH rules and
made ruling 5 the owner's.

## Done when

- Every row above is a passing test, and the seven broken versions each
  failed one.
- Only `gameCalled` and an event after the top of the ninth still give
  `NotYetSupported`.
- `bun run check` and `bun run test` pass, exactly as written. The
  coordinator also runs `bun run engine`.
- The handoff lists every departure from the design and why, and any defect
  found in it.
