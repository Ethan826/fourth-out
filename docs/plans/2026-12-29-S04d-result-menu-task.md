# S04d: the menu on a strikeout, a walk or a hit batter

Task kind: new code in Domain and Features, on top of S04a, S04b and S04c. Spec: `docs/plans/2026-12-27-click-entry-design.md`, "The play" from "Right after a strikeout or a walk", "Backing out" in full, claims C10 and C11, and the dated additions. Read all of the design, and sections 5.4,
6.5 to 6.8, 8.7 and 8.10 of the event model. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

A strikeout, a walk or a hit batter can be a typing slip, an umpire's error or only half of what happened. Find the result, say what the scorer can do with it, and give the act for each choice. This ends step 4 of the first release. Nothing calls it until the screens come.

## Input domain

A ledger that folds, with its entries in a finite collection whose iterator does not throw, and its replay. Replay may stop at any event, and the setup may be refused. The acts may come from clicks, typed pitches or a raw line, so one act can hold a whole at-bat. No function throws.

## Rulings

Those marked OWNER change the design or settle what it leaves open. The owner approved them on 2026-12-29, and the design has them as dated additions. The others are the coordinator's, applying it.

1. **The result in an act.** `resultIn(game, played, entry)` finds the strikeout, walk, pitched intentional walk or hit batter in an act, or none. It must be the act's only play that completes an at-bat, applied, with nothing but comments after it in the act. It gives the play, its reference, the states before and after it, the act's events before
   it with the state before each, and the act's comments after it. A signaled intentional walk has no pitch to take back, so it is none.
2. **The latest result.** `latestResult(game, played)` is ruling 1 for the act that holds the last event of the game that is not a comment, when that event is the result. An event of any other kind, from either device, ends it. Nothing is stored about it.
3. **The question.** `asksOnPitch(result)` is true for a strikeout, a walk or a pitched intentional walk with nothing alongside and no out mark. So the question goes away when an event follows, when a runner play joins the result, and never by a flag. `runnerButtonsAfter` gives the buttons.
4. **Every choice is one act.** Each function below gives a decide function's own `Decided` or refusal for one correction of the act, or for a retraction of it when no event would be left. The act's comments stay. The caller shows `movedBy` before it writes.
5. **I mistyped the last pitch.** The act loses its last pitch and everything after that pitch. OWNER: when the act holds earlier events, they stay. With no pitch in the act, only the result goes.
6. **The at-bat went on.** The act loses its result. OWNER: a runner play that was alongside stays, as a runner play without the batter, unless the state after it would be the same situation as before it (`sameSituation`). By the design's rule it is on the pitch when a pitch comes just before it, and between pitches otherwise; a pickoff is always between pitches. An order stated for the
   runners keeps its sequence without the batter. The next pitch asks for the umpire's count already (S04a).
7. **The umpire kept him at the plate.** For a hit batter, with a ball or a called strike as the scorer says. The act's last pitch and what follows it are replaced by what `pitchActFor` gives for that pitch, so ball four or strike three brings its result. With no pitch in the act, the pitch is added after its events. OWNER: when the at-bat has no recorded pitch at all, only the
   result goes, since one pitch alone would start a false count.
8. **Something else happened on the pitch.** `changeResult` replaces the result with the play that `playOnPitch` gives, for any of the nine buttons or none, and passes back its misfits, refusals and questions with nothing written. "On that pitch" is the same function on the recorded result, for a result that ruling 3 asks about. OWNER: from the menu, a result that was changed before starts
   over from the plain one, which `plainResult` gives: nothing alongside, no out marks, no stated outcomes, and no fielders, with its missed-count mark and any other mark kept. A result was changed before when the act's version in force is a correction, or when the result has something alongside or an out mark. Any other result is its own plain one, so `K23` keeps its fielders. The lists and the starting
   entry take the same play as the function they lead to.
9. **The choices.** `choicesOn(result)` lists them in the design's order: mistyped, went on, something else. OWNER: a hit batter has two, mistyped and kept at the plate, since the ball is dead when it hits him.
10. **An older act.** When something but a comment follows the result, rulings 5 to 8 refuse with `ResultNotLatest`, which holds the act. The editor opens the act's own events, and `replaceAtBatEnd` writes them.
11. OWNER: **an older at-bat may end with a runner's out.** `replaceAtBatEnd` also accepts a list whose last event ends the half or the game, with no completing play before it. So a caught stealing for the third out can replace a strikeout. The two checks stay in their places: a completing play before the last event is refused before the ledger is read, and the half after.
12. **Not here.** Screens and wording; two kinds of runner play on one pitch; `decideCorrect`, `decideRetract` and `decideUndo`, which stay as they are.

## Tests

Each part of a ruling has a row. An expected value is written out or comes from the test's own step. "Exact" means the whole entry, and the state after it.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | the four results found, each alone, after a pitch, after a whole at-bat and before a comment in one act. None: a signaled walk, a single, a refused result, one after a refusal, a pitch, two completing plays in one act | the last event taken for the result |
| 2 | still the latest after a comment by the other device. Not after a pitch, a throw, a runner play, a substitution, an observed count or a game call. An insert earlier in the game, written later, does not end it | write order used for game order |
| 3 | asked after each of the three results. Not after a hit batter, a result with a steal alongside, or a double play mark. Asked again when an undo takes the steal away | a flag; asked of every result |
| 4 | the act corrected twice before: the version in force is the target, and an undo brings back what was there. A comment in the act survives each choice | the first version used; the comment lost |
| 5 | exact: an automatic strikeout, walk and hit batter: a retraction. A whole at-bat in one act: a correction that keeps the pitches before the last. A clicked result: a retraction, and the pitches of other acts stay | the whole act taken out |
| 6 | exact: the pitch stays at 0-3 or 4-0, and the next pitch asks for 0-2 or 3-0. A clicked result: a retraction. An added unknown pitch stays. A strikeout for the third out: the half goes on | the pitch lost |
| 6 | a clicked strikeout with a steal, in an at-bat with no pitches: the steal stays, between pitches. A pickoff stays between pitches after a typed strike three. One with a run and a runner's out whose order was stated: the same sequence | a steal refused for want of a pitch |
| 6 | exact: a strikeout with a steal keeps the steal on the pitch. With a runner caught stealing, for two outs: his out alone stays, with no double play. A strikeout with a wild pitch on which only the batter moved keeps no runner play. One with a wild pitch that also moved a runner keeps his advance alone | the steal lost; a wild pitch that moves nobody; the batter kept on base |
| 7 | exact, for a ball and a strike: at 1-0; at 3-2, with the walk and the strikeout; a clicked hit batter after a typed ball; one with no pitches in the at-bat, a retraction | the count started at 1-0 |
| 8 | exact: a steal on strike three; a dropped third strike with no button; each question of `playOnPitch` passed back with nothing written; a refusal passed back | a second play added after the result |
| 8 | a strikeout changed to one with a steal, then changed to a wild pitch: only the wild pitch is alongside. A strikeout with fielders and one marked for a missed count: the mark stays | parts piled up; the mark lost |
| 8 | a dropped third strike set by hand with no button, then a steal through "On that pitch": the batter stays safe and the steal joins him. From the menu instead, the start has the batter out. A clicked strikeout that was never changed keeps its fielders and its safe batter | one rule for both ways in |
| 9 | the choices for each of the four results, written out | three for a hit batter |
| 10 | a pitch after the result: each function gives `ResultNotLatest` with the act, and a comment after it does not | an older act changed |
| 11 | accepted, exact: a caught stealing and a pickoff for the third out; a dropped foul fly with the third out on the bases; a runner play that ends the game. Refused: a runner's second out alone; a runner's third out and then a completing play | any runner play accepted |
| 11 | after the caught stealing, the next inning's first at-bat belongs to the batter whose at-bat was cut short: his pitches are listed by `movedBy`, exact | the change kept from the scorer |
| all | over random histories on two devices, with random pitches, clicks, comments, runner plays and choices of the menu, one act with several events among them: each accepted choice gives the state that the test's own model reaches by replaying the events it expects. `latestResult` agrees with a search of the events. The accepted acts include each choice on each result that has it. Coverage is shown on a fixed list of draws | the functions agree on nothing |

## Rules

As in S04c's task. The coordinator checks each new file against the code rules of AGENTS.md before the first review.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words.
- The coordinator alone runs these, on the version that lands: the 1,558 real strikeouts and walks of 2018, 2019 and 2023 with something else on the pitch, each recorded in a ledger as an automatic result and then changed through ruling 8, compared with the real state; the 1,182 real at-bats of those seasons that a runner's out cut short, each recorded
  as a strikeout or walk with the next event after it and then replaced through ruling 11; every planted fault; the budgets; and the times on GitHub. Every count that differs, was refused, was left out or was made up is given.
