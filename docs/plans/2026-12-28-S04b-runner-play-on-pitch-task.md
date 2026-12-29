# S04b: a runner play on the pitch of a strikeout or a walk

Task kind: new code in Domain and Features, on top of S03a to S04a. Spec: `docs/plans/2026-12-27-click-entry-design.md`: "The buttons", "The list", "The play" from "Right after a strikeout
or a walk", and in "Backing out" the row "Something else happened on the pitch" with its paragraph. Read all of the design with its dated additions, and sections 7.5 and 8.3 of the event model. If you
find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

A runner can steal or advance on the pitch that strikes a batter out or walks him. The scorer has the result already and then clicks a runner button. Give the entries to offer
for "On that pitch", the play that joins the two, and which runner buttons are ready at that moment. Nothing calls them yet.

This task has no ledger. S04c finds the result that was just recorded, decides when the question goes away, and writes the correction.

## Input domain

A live state before the result and after its pitch, and the recorded play that the step takes there: a strikeout, a walk or a pitched intentional walk, automatic or clicked, with nothing alongside. It can have
fielders (`K23`) and a missed-count mark. A hit by pitch and a signaled intentional walk are not in the domain, since the ball is dead on the first and no pitch is thrown on the second. No function throws.

## Rulings

Those marked OWNER change the design. The others are the coordinator's, applying it.

1. **`playOnPitch(state, recorded, click, entry, answers, identity)`** gives what `playFor` gives: a misfit, the step's refusal, missing facts, the force question or the play. The click is a runner button. The play is the recorded one with the
   button's parts alongside and the runners where the entry puts them. The result, the asserted batter and the missed-count mark stay.
2. **The batter.** A table entry has no batter. He then ends where the recorded play puts him, his outcome and fielders stay as recorded, and nobody is asked about his out. A hand-set entry has him. If he ends somewhere else, the recorded fielders are
   dropped, and an out of his is asked about like any other.
3. **Marks.** The recorded marks stay. Two outs on the play add the double play mark, and three the triple play mark.
4. **Order.** When the half ends and a run crosses, the batter's strikeout is the first out, and then S03a's order applies.
5. **`onPitchChoices(table, state, recorded, button, identity)`** gives choices in the order of the button's row for the state before the result. Each has its entry and what ruling 1 gives with no answers. Repeats, refused entries and uncounted runs leave as in S03c.
6. OWNER: **an entry that changes nothing leaves the list.** It does so when everyone, the score, the outs and the next batter are where the result alone puts them. On ball four with a runner on first, "wild pitch, runner to second" is only the walk.
7. OWNER: **the batter runs on a wild pitch or passed ball.** On a strikeout, these two buttons first try each entry with the batter safe at first. If the step says that he may not run (`BatterMayNotRun`), he stays out. With nobody on there is one choice, the batter at first, if
   he may run, and none otherwise. This holds only when the recorded play has the batter out at first.
8. **Something else.** `startingEntry(table, state, recorded, button)` gives the hand-set entry to begin from. The button is optional. It is the first choice of ruling 5 with the batter added, or, with no button or no choice, everyone where the recorded play puts them. The scorer changes
   it, and ruling 1 makes the play. With no button there is nothing alongside, and only the runners and the batter change.
9. **`runnerButtonsAfter(table, state, recorded, after, identity)`** gives the nine runner buttons in display order. Each says whether it is ready on the pitch, which means that ruling 5 gives a choice, and whether it is ready in the next at-bat, which is `buttonsAt` on the state after the
   result. When it is neither, it has the refusal from the state after. OWNER: so Wild pitch and Passed ball are ready with nobody on when the batter may run.
10. **Balk.** It is never ready on the pitch, since the step refuses a balk beside a batter's result. A pickoff can be on the pitch, although a pickoff alone is always between pitches.
11. **Not here.** The ledger, the question's life, two kinds of runner play on one pitch, and what moved a runner (`(WP)` on a steal).

## Tests

Each part of a ruling has a row. The handoff names the assertion that meets each.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | the exact play for a strikeout with a steal of second, a strikeout with a runner caught at second and his fielders answered, a walk with a wild pitch that scores a runner from third, and a pitched intentional walk with a steal of third | a new result built; the parts lost |
| 1 | a strikeout marked as a missed count keeps its mark | the mark lost |
| 1 | a misfit, a refusal and a missing fielder, each exactly | one answer for all |
| 2 | recorded `K23` with a steal keeps its fielders. With the batter set safe at first by hand they are gone. Set out at second, his fielders are asked for | the fielders kept beside a safe batter |
| 3 | caught stealing on strike three: double play. With the batter safe and the runner out: none. Two runners out with nobody out before: triple play | the mark by button |
| 4 | one out, runners on first and third: strike three, the runner from first out at second and the run from third. A hand-set play asks what S03a asks, and the exact order is stated | the runner's out first |
| 5 | the order for a runner on first and ball four comes from the row for first alone | the state after the walk |
| 5 | a repeat, a refused entry and an uncounted run leave | S03c's filter not used |
| 6 | ball four with a runner on first: wild pitch to second is gone and to third stays. With runners on first and third, to second and home stays. Strike three with two outs and a steal: no choices | states compared by bases alone |
| 6 | a walk where only the score differs from the walk alone, and one where only the outs differ, stay | one field compared |
| 7 | nobody on: one choice, the batter at first. After a foul tip, and after an automatic strike: none | the rule by bases |
| 7 | first empty under two outs, and two outs with first occupied: the batter at first in every choice. First occupied under two outs: out in every choice | one of the two conditions |
| 7 | a steal, and a walk with a wild pitch: the batter as recorded. A recorded play with the batter already safe: unchanged | every button |
| 8 | the start for a wild pitch with a runner on second, for no button, and for nobody on after a foul tip. A dropped third strike with no button and the catcher's bad throw gives the exact play | no batter in the entry |
| 9 | after a strikeout and after a walk, with nobody on, a runner on first, and two outs: all nine, both answers, written out by hand | one state asked |
| 9 | neither ready: the refusal of the state after | the first state's |
| 10 | Balk and Pickoff in ruling 9's rows | timing used as the rule |
| all | over generated states, both results and every runner button, with the shipped table: each choice is what `playOnPitch` gives; no choice is refused or changes nothing; ready on the pitch exactly when there is a choice; the same call gives an equal list. The test asserts that it saw each of the outcomes that it checks | the functions agree on nothing |

## Rules

As in S04a's task: AGENTS.md, the three code skills, no change to `docs/`, `src/format/`, `tools/` or `assets/`, new vocabulary and new members registered in `eslint.config.js` and `test/support/vocabulary-inventory.ts`, the two TSDoc minimums set to the exact counts, one planted fault for each ruling from 1 to 10
named in the handoff, files under 250 lines, a function of `src` within 30 lines, 8 local names, 8 branches and depth 3, lines of `src` at most 80 columns, each new test within 1,250 ms alone. No existing expected value changes.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words.
- The coordinator alone runs these, on the version that lands:
  - the 1,480 real strikeouts and walks with a runner play on the pitch, from 2018, 2019 and 2023, with S03c's table of 2010 to 2017: the place of the real play in the list, by the state it leaves. The trial for this draft had the batter's usual result in 1,232, with the real play first in 1,150, second or third
    in 75, later in 4 and missing in 3. It had the batter safe at first in 242, with nobody on in 170 of them. He ended elsewhere in 6. Every play that is missing or set by hand is listed, and each is built through ruling 8;
  - the double play mark on the same plays. The trial had 357 with two outs and `DP`, and one with two outs and `NDP`;
  - every planted fault, the budgets by parser, and the core tests' times on GitHub.
