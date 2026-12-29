# S04b: a runner play on the pitch of a strikeout or a walk

Task kind: new code in Domain and Features, on top of S03a to S04a. Spec: `docs/plans/2026-12-27-click-entry-design.md`: "The buttons", "The list", "The play" from "Right after a strikeout
or a walk", and in "Backing out" the row "Something else happened on the pitch" with its paragraph. Read all of the design with its dated additions, and sections 7.5 and 8.3 of the event model. If you
find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

A runner can steal or advance on the pitch that strikes a batter out or walks him. The scorer has the result already and then clicks a runner button. Give the entries to offer
for "On that pitch", the play that joins the two, and which runner buttons are ready at that moment. Nothing calls them yet.

This task has no ledger. S04c finds the result that was just recorded, decides when the question goes away, and writes the correction.

## Input domain

A live state before the result and after its pitch, and the recorded play that the step takes there: a strikeout, a walk or a pitched intentional walk, automatic or clicked. It has nothing alongside and none of the five out marks (double play,
grounded or lined into one, triple play, force out). It can have fielders (`K23`), a missed-count mark, and a batter already safe. A hit by pitch and a signaled intentional walk are not in the domain, since the ball is dead on
the first and no pitch is thrown on the second. No function throws.

A result with no pitches recorded is in the domain. So is one on an automatic ball or strike: the step takes a runner play beside it, as the runner buttons do today. S04c does not screen it out.

## Rulings

Those marked OWNER change the design. The others are the coordinator's, applying it.

1. **An entry always has the batter.** Every entry here, listed or set by hand, says where he ends, and `playOnPitch` takes back exactly what `onPitchChoices` and `startingEntry` give. The table's rows have no batter, so ruling 5 adds him.
2. **`playOnPitch(state, recorded, button, entry, answers, identity)`** gives what `playFor` gives, in its order: a misfit, the step's refusal, missing facts, the force question or the play. The button is optional, and is one of the nine runner buttons. The play is the recorded one with the
   button's parts alongside and everyone where the entry puts him. The result, the asserted batter, the missed-count mark and the other recorded marks stay. With no button, nothing is alongside and the entry has no part bases.
3. **The batter unchanged.** When he ends in the recorded place and the entry puts no error on him, his recorded outcome and fielders stay and nobody is asked about his out. Otherwise the recorded fielders go, and his out or error is asked about like any other. An order can be stated on an unchanged out, and the fielders still stay.
4. **Out marks.** Two outs on the play give the double play mark and three the triple play mark, with a button or without. One out gives none.
5. **`onPitchChoices(table, state, recorded, button, identity)`** gives choices in the order of the button's row for the state before the result, with the batter added where the recorded play puts him, or by ruling 8. Each has its entry and what ruling 2 gives for it with no answers. Repeats, refused
   entries and uncounted runs leave as in S03c, and an entry with missing facts stays.
6. **Order.** S03a's rule decides when an order is stated. In a listed entry a batter who struck out and is out at first is the first out, and S03a's order follows. In a hand-set entry the scorer's order is used as given, so a batter who ran and was put out can be last. `startingEntry` puts his strikeout first.
7. OWNER: **an entry that changes nothing leaves the list.** `sameSituation(left, right)`, a function of its own, is true when two states have the same status, inning, half, outs, score, slot due for each team and player on each base. An entry leaves when the state after its play is the same situation as the state after the recorded one. On ball four with
   a runner on first, "wild pitch, runner to second" is only the walk.
8. OWNER: **the batter runs on a wild pitch or passed ball.** On these two buttons, when the recorded play is a strikeout with the batter out at first, each entry is tried with him safe at first. If the step gives `BatterMayNotRun`, he stays out. No other refusal does that. With nobody on, where the table has no row, there is one entry to try, the batter at first,
   and no choice if he may not run.
9. **Something else.** `startingEntry(table, state, recorded, button, identity)` gives a hand-set entry to begin from, with every out in its order. It is the first choice of ruling 5 made hand-set. With no button, or no choice, everyone is where the recorded play puts him, with no error on anyone. Then a button that needs bases (the
   steal, the caught stealing and the two pickoffs) has an empty list of part bases, and `playOnPitch` gives the `PartBases` misfit until the scorer picks them. The other buttons need none.
10. **`runnerButtonsAfter(table, state, recorded, after, identity)`** gives the nine runner buttons in display order. Each says whether it is ready on the pitch and whether it is ready in the next at-bat, which is what `buttonsAt` says for the state after the result. It is ready on the pitch when ruling 5 gives a choice, or when runners are on and
    the table has no row, so that the scorer gets "Other..." alone, as the owner approved for `buttonsAt`. Balk is the exception (ruling 11). A button that is ready in neither has the refusal from the state after. OWNER: so Wild pitch and Passed ball are ready with nobody on when the batter may run.
    "Something else" does not depend on these flags: S04c's menu always offers it, with any of the nine buttons or none.
11. **Balk and pickoffs.** Balk is never ready on the pitch when the table has a row, and has no choices, since the step refuses a balk beside a batter's result (`BalkAlongsideBatterPlay`). With no row it is not ready on the pitch either. A pickoff beside a result is on its pitch, although a pickoff alone is always between pitches.
12. **Not here.** The ledger, the question's life, two kinds of runner play on one pitch, what moved a runner (`(WP)` on a steal), and Retrosheet's `NDP`.

## Tests

Each part of a ruling has a row. The handoff names the assertion that meets each. An expected value is written out or comes from the test's own step, never from the code under test.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | every entry of a list and every start goes back through `playOnPitch` and gives the listed act | an entry that cannot be used again |
| 2 | the whole event is exact for each of four plays: a strikeout with a steal of second; a strikeout with a runner caught at second, his fielders answered; a walk with a wild pitch that scores a runner from third; a pitched intentional walk with a steal of third | a new result built; the parts lost |
| 2 | a strikeout on two strikes with its missed-count mark, and a recorded mark that is not an out mark: both stay | the mark lost |
| 2 | an entry that is malformed and also illegal is a misfit. An illegal one that also lacks a fielder is refused. A legal one asks for the fielder | another order |
| 3 | recorded `K23` with a steal, unchanged by table and by hand, keeps its fielders. With an order stated it keeps them. Safe at first, where he may run, they are gone. Out at second, his fielders are asked for. The same place with a new error is a change | the fielders kept beside a safe batter |
| 4 | strike three with one runner out: double play, when the half goes on and when it ends. With the batter safe and the runner out: none. Two runners out with nobody out before: triple play. With no button, a runner put out by hand: double play | the mark by button |
| 5 | ball four with a runner on first uses the table's row for first alone, where that row differs from the one after the walk | the state after the walk |
| 5 | leaves: a repeat, a refused entry, and an entry that the step takes with an uncounted run, on a strikeout with two outs. Stays, in order: an entry that asks for fielders | a filter that drops every question |
| 6 | one out, runners on first and third, a listed entry: strike three is stated as 1, the run as 2, the runner from first out at second as 3. The run counts | the runner's out first |
| 6 | by hand, one out and a runner on second: the run first and the batter out at second last | the strikeout forced first |
| 2, 6 | by hand, a walk with two outs, the runner from first out at second and the run from third: the missing fielders, then the force question, then both answers with their exact outcomes | the question not asked; an answer ignored |
| 7 | `sameSituation` on pairs that differ in one field each, for all seven, and on an equal pair with other counts and pitchers | one field left out |
| 7 | ball four with a runner on first: wild pitch to second is gone and to third stays. With first and third, to second and home stays. Strike three with two outs and a steal, which the step takes: no choices | places compared |
| 8 | both buttons. Nobody on: one choice, the batter at first. After a foul tip, a foul bunt and an automatic strike: none | the rule by bases |
| 8 | both buttons, lists not empty. First empty under two outs, and first occupied with two outs: the batter at first in every choice. First occupied under two outs: out in every choice | one of the two conditions |
| 8 | an entry refused with him at first for another reason is dropped | tried again with him out |
| 8 | a steal after a strikeout, and a wild pitch after a walk: the batter as recorded. A recorded play with him safe at second: unchanged | every button |
| 9 | the whole entry: a wild pitch with a runner on second, no button, Steal with no choice (then the `PartBases` misfit, then the play once the base is picked), a first choice that needs fielders, and `K23` | no batter; bases made up |
| 9 | a dropped third strike with no button: the batter safe at first on the catcher's bad throw, exactly | nothing but a runner play |
| 10 | on the pitch only (Wild pitch, strikeout, nobody on), next at-bat only (Steal, walk, nobody on), both (Steal, strikeout, runner on first) and neither (Steal, strikeout, nobody on), then all nine written out for a strikeout with a runner on first | one state asked |
| 10 | neither ready: the refusal of the state after, with a before-state that would give another. Runners on and no row: ready on the pitch, with no choices | the first state's; a missing row refused |
| 11 | a Pickoff choice that stays. Balk with a valid row: no choices, and the exact `BalkAlongsideBatterPlay` from `playOnPitch` | timing used as the rule |
| all | over generated states, each of the three results and every runner button, with the shipped table: the test steps each ready play itself and finds everyone where the entry says; no choice is refused or the same situation as the result alone; ready on the pitch exactly by ruling 10; the same call gives an equal list. The test asserts which of the results and buttons gave a choice | the functions agree on nothing |

## Rules

As in S04a's task: AGENTS.md, the three code skills, no change to `docs/`, `src/format/`, `tools/` or `assets/`, new vocabulary and new members registered in `eslint.config.js` and `test/support/vocabulary-inventory.ts`, the two TSDoc minimums set to the exact counts, one planted fault for each ruling from 1 to 11
named in the handoff, files under 250 lines, a function of `src` within 30 lines, 8 local names, 8 branches and depth 3, lines of `src` at most 80 columns, each new test within 1,250 ms alone. No existing expected value changes.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words.
- The coordinator alone runs these, on the version that lands:
  - the 1,480 real strikeouts and walks with a runner play on the pitch, from 2018, 2019 and 2023, with S03c's table of 2010 to 2017: the place of the real play in the list, by the state it leaves. The trial for this draft had the batter's usual result in 1,232, with the real play first in 1,150, second or third
    in 75, later in 4 and missing in 3. It had the batter safe at first in 242, with nobody on in 170 of them. He ended elsewhere in 6. Every play that is missing or set by hand is listed, and each is built through ruling 9. The count of answers taken from the real play is given;
  - S04a's 78 strikeouts and walks with an advance or an error and no runner play, each built with no button through ruling 9 and compared with the real state. Any that cannot be built is listed with its reason;
  - the double play mark on the same plays. The trial had 357 with two outs and `DP`, and one with two outs and `NDP`;
  - every planted fault, the budgets by parser, and the core tests' times on GitHub.

## Task review

Review `my84xchr-f90hp6` (2026-12-28) had ten findings, all accepted, and none changes what the owner approved. F1 (rulings 1 and 5). F2 (ruling 6). F3 (ruling 10). F4 (rulings 3 and 9). F5 (Input domain). F6 (Input domain, ruling 4).
F7, F8 and F9 (Tests, ruling 7). F10 (Done when).
