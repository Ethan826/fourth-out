# S03b: the other buttons, and a pitch the scorer missed

Task kind: new code in Domain and Features, on top of S03a. Spec:
`docs/plans/2026-12-27-click-entry-design.md`, approved by the owner on 2026-12-27; its sections "The
buttons", "A click" and "The play" are the rules here. Read all of it, and S03a's task
(`docs/plans/2026-12-28-S03a-play-from-click-task.md`) with its rulings. If you find a contradiction, follow the
design, say in the handoff what you did, and finish.

## Task

S03a makes the play for the 19 buttons that have rows in the table. Add the nine that have none: Walk,
Strikeout, Hit by pitch, Signaled intentional walk, Home run, Inside-the-park home run, Ground-rule
double, Catcher's interference and Dropped foul fly. Then make the act, which can be a pitch and
the play: a scorer who missed pitches can still click the result. Nothing calls this yet. S03c adds the lists and the
state of each button, which need every button to work first.

## Input domain

As in S03a, with 28 buttons. The function never throws, and a play that the rules refuse gets the step's refusal,
except where ruling 6 offers a fix.

## Rulings

All are the coordinator's, applying the design.

1. **Buttons.** `ClickButton` is a new vocabulary that spreads `PlayButton` and adds the nine, each string ending in
   `Button`. `PlayButton` stays as it is, because the table's file has a letter for each of its members.
   A click has a `ClickButton`.
2. **The usual entry.** `usualEntry(state, button)` gives the places that the step fills in when nothing is
   stated, as a table entry with no order of outs. It takes them from the step's own defaults and awards. It is
   defined for the nine buttons and for none of the 19.
3. **What each makes.** Walk, Strikeout, Hit by pitch, Signaled intentional walk, Ground-rule double, Catcher's
   interference and Dropped foul fly are the batter result of that name; the exact members are
   `IntentionalWalkSignaled` and `FoulFlyError` for the two whose names differ. Both home runs are `homeRun`, and
   the one inside the park has its mark. None records a batted ball.
4. **Fielders.** These meanings go before S03a's rule that a hand-set entry's clicks cover the batter's only out.
   - Both home runs and the Ground-rule double: only the first fielder counts, as where the ball went, and none is
     needed. They never make an out, so every out is asked.
   - Catcher's interference and Dropped foul fly: the last one erred, and he alone goes in `fielders`. With none clicked,
     the main error is a missing fact, and its answer is read the same way. Every out is asked.
   - Strikeout: they are the fielders of the batter's out at first, as in `K23`, table or hand-set. With none the
     catcher has the putout, and nothing is asked or stored. Any other out is asked.
   - Walk, Hit by pitch and Signaled intentional walk: ignored, and `fielders` is empty. Every out is asked.
5. **Entries for the nine.** A Dropped foul fly has no place for the batter, who stays at bat. The other eight have one. A
   hand-set entry works as in S03a, with ruling 4 for who made each out. No mark of the design's table is filled in for the nine, apart from the double and triple play,
   since their outs are not batted-ball outs of the listed kinds.
6. **A short count.** When the step refuses a Walk with `WalkWithoutFourBalls`, or a Strikeout with
   `StrikeoutWithoutThreeStrikes`, the result is a new kind that offers two fixes in this order: the scorer missed a pitch, or
   the umpire lost count. The answer picks one. A missed pitch puts one `unknown` pitch before the play. A lost
   count gives the play its mark, `missedCountWalk` or `missedCountStrikeout`. The offer comes where the step's
   refusal would, after an entry that does not fit, and holds that refusal. After either fix the play goes
   through every check again, so a later refusal, a missing fact or the force question can still come. An answer to an offer
   that is not made changes nothing.
7. **The added pitch in play.** When the at-bat has a recorded pitch and its pending result is `open`, an `inPlay`
   pitch goes before every result that needs a ball in play: the ten ball-in-play buttons of S03a, both home runs,
   the Ground-rule double and Catcher's interference. A Dropped foul fly gets none, since the step takes it
   only while the result is open. With no recorded pitch nothing is added.
8. **The act.** `actFor` has the inputs of `playFor`, and its last result has a nonempty list of events with their
   references: the added pitch if there is one, then the play. The first event has the caller's reference and versions.
   The second has the same ones, with `item` one higher. An entry that does not fit comes first, before any pitch is tried.
   The play is made and checked on the state after the added pitch. An added pitch that the step refuses
   gives that refusal, with the first reference. An added pitch has the marker fields false and no divergence.
9. **Not here.** The question about a runner play right after a strikeout or walk, automatic results and `missedCountContinued`
   are S04's.
10. **The generator.** In `test/features/click-generator.ts`, no safe runner may end at or behind the base where the
    batter was put out (`docs/backlog.md`, "Left by S03a", item 1), and a test asserts it of every generated entry. It covers the nine buttons
    too, and at-bats with recorded pitches, so that some acts have two events. The properties allow for a walk-off home run, on
    which every run counts. The collision property uses only results with no exact award. No share or count that the
    properties assert today goes down.
11. **The vocabulary gate.** `test/domain/vocabularies.test.ts` knows only members spread from `Base`. Make it accept
    any registered spread, and keep its other checks: each string has one owner, and shared members have the same
    keys and values. It has 260 lines, so split it. The same goes for the 248-line property file.

## Tests

Each fixture asserts whole events, as in S03a.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `usualEntry` for each of the nine, bases empty and loaded, written out by hand, with an empty order; none for each of the 19 | an entry for every button |
| Each of the nine with that entry: the exact event, everyone's place and the runs. The next batter is due, except after a Dropped foul fly | a result under the wrong button |
| Ground-rule double with a runner on first: he ends at third. Home run in the third inning with two on scores three; with two on and the home team one behind in the ninth, all three count | one base each; one run on every walk-off |
| Two fielders clicked on each home run and the Ground-rule double: the first alone is stored. Fielders clicked on Walk, Hit by pitch and Signaled intentional walk: none is stored | the whole list stored |
| Strikeout alone stores no fielder and asks nothing; with 2-3 it stores both; first occupied and two out, the batter safe by hand | the catcher asked for |
| The same safe batter with one out, no pitch recorded: `BatterMayNotRun` | a refusal of another name |
| Interference and Dropped foul fly with no fielder ask for the main error, and the answer gives the same event as the click; with two, the last alone is stored | the first charged; the answer ignored |
| By hand, the runner from first at third and the batter held at second: taken on an Inside-the-park home run, with its mark, and `OutcomeConflictsWithAward` on a Home run | the award applied to both |
| By hand, the runner out at home and the batter scoring: both home runs ask who, and store his credits | the location credited with the out |
| Two outs, and three, on a new button: exactly the double-play and the triple-play mark | another mark of the table |
| Walk on 2-1 offers both fixes, in order, with the step's refusal; a missed pitch gives two events; the umpire's gives one, with its mark. The same for Strikeout | the fixes traded |
| No offer after an observed count with no pitch, with no pitch at all, or after a recorded unknown pitch; an answer to no offer changes nothing | the offer made for every refusal |
| A Strikeout on 1-2, the batter safe by hand, first occupied, one out: after either fix, `BatterMayNotRun` | the fix skipping the later checks |
| Walk with the third strike pending gives `PlayInconsistentWithPitch`, and no offer | the two refusals mixed up |
| After one ball, a pitch in play comes before each of the 14 buttons that need it, and before none of the other batter buttons. After a recorded unknown pitch it is added too. None is added after an `X`, with no pitch, or after only a `noPitch`. After strike three none is added, and the step refuses | an `X` added always, never, or for one button too few |
| Ground-rule double, one ball, then a steal of second: the added pitch is in the act and the runner scores. With the `X` recorded before the steal, he ends at third | the award taken from the wrong pitch |
| A caller's reference at item 2 of a corrected version: the two events have items 2 and 3, the same entry, version and versions. A refused play has item 3, and a refused added pitch has item 2 | both references moved; both the same |
| An entry that does not fit, where the added pitch would be refused too, is the misfit | the pitch tried first |
| `PlayButton` has its 19 members in the same order, and the committed table decodes and encodes to the same bytes | the table's letters moved |
| The vocabulary gate fails on a spread whose value differs from its owner's, and on a string with two owners | a gate that accepts any repeat |
| S03a's properties on all 28 buttons, listed from `ClickButton`, through `actFor`, its events folded through the step; some acts have two events | a new button outside the generator |

## Rules

- Follow AGENTS.md. Load `effect-v4`, `readable-functional-code` and `decision-core-architecture` first, and keep their
  budgets and their rule that absence is an `Option`.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Change S03a's files where a ruling needs it. Its fixtures keep their expected events. Change
  `eslint.config.js`, the vocabulary inventory, the vocabulary gate (ruling 11) and the TSDoc minimums as AGENTS.md says. Change nothing in `docs/`,
  `src/format/`, `tools/` or `assets/`.
- For each ruling from 3 to 8, break the code once, see an assertion fail, and put it back. List the faults in the handoff.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines. Each new test within 1,250 ms alone.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is
  reported in plain words and does not make the work incomplete.
- The handoff names the test that meets each row of the table.
- The coordinator alone runs these, on the version that lands:
  - the real plays of 2018, 2019 and 2023 through `actFor`: S03a's 347,221, and every batter play with one of the nine results
    and no runner play on the same pitch, with the usual entry or a hand-set one where they differ, to the same state. The plays left out
    are counted by reason;
  - the same balls in play again from the state before their last pitch, where that pitch is an `X` just before the play: the act has two events and
    ends in the same state;
  - planted faults for rulings 1 to 8 and 10, and the core tests' times on GitHub.

## Task review

Review `my7kvb16-1huftv` (2026-12-28) had nine findings, all accepted, and none against the design. F1 needs no change. F2, the
inside-the-park example (Tests). F3, the short count (ruling 6). F4, the fielders (ruling 4). F5, the references (ruling 8). F6, the
separating tests (Tests). F7, the vocabulary gate (ruling 11). F8, the properties (ruling 10). F9, the real plays (Done when).
