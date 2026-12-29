# S04a: automatic results, and the pitch after a missed count

Task kind: new code in Domain and Features, on top of S03a, S03b and S03c. Spec:
`docs/plans/2026-12-27-click-entry-design.md`, section "Automatic results", and in "Backing out" the row "The at-bat went on"
with the paragraph after the table. Read all of the design, and sections 7.10 and 8.3 of the event model. If you find a contradiction, follow
the design, say in the handoff what you did, and finish.

S04 is three tasks. This one has no ledger edits. S04b is the runner play on the pitch of a strikeout or a walk. S04c is the menu that takes
a result back, the edit of an older at-bat, and `movedBy`.

## Task

Add `resultOf`, the batter play that a pitch settles, and `pitchActFor`, the events of one typed pitch: the pitch, and its result
when it has one. When the at-bat went on after ball four or strike three, both the typed pitch and an `X` added by a click need the umpire's count and its mark. Nothing calls
the new functions yet.

## Input domain

Any live state that replay can reach, any pitch outcome, and any umpire's count that the schema allows. The typed pitch has no mark of its own. Neither function throws.

## Rulings

Those marked OWNER add to the design or change it. The others are the coordinator's, applying the design.

1. **`resultOf(state, pitch)`** takes the state before the pitch and gives the batter play that the pitch settles, or none. It reads the pending result that the step gives after the pitch, and never
   counts balls or strikes itself. It takes a marked pitch too, so that `pitchActFor` can use it after ruling 4. Ball four gives a walk, or a pitched intentional walk when that pitch is an intentional ball. Strike three gives a strikeout. A hit batter gives a hit by pitch, at an unknown
   count too. Anything else gives none, and so does a pitch that the step refuses.
2. **The play** names the expected batter and states nothing else: no fielders, runners, marks or divergence. The step's defaults and awards move everyone.
3. **`pitchActFor(state, pitch, umpireCount, identity)`** takes the unmarked pitch as typed, and gives one of three results: the step's refusal, the question of ruling 4, or the events. The events are the pitch alone, or the pitch
   and its result, the second with `item` one higher, as in `actFor`. The step takes every event before it is returned.
4. **The umpire's count.** When the step refuses the unmarked pitch with `PitchAfterPlateAppearanceEnded`, and ball four or strike three is pending, the result is a question that has the count to offer: three balls after ball four, or two
   strikes after strike three, with the other number unchanged. With a count given, the pitch gets the `missedCountContinued` mark with that count, and ruling 1 applies to the marked pitch. So a ball on the umpire's
   3-1 is a walk. A count given when the step does not need one is ignored.
5. **An added `X`.** OWNER: with ball four or strike three pending, a click on a button that needs a ball in play adds an `X` with the mark. `ClickAnswers` gets an optional umpire's count. Without it,
   `actFor` asks, with the same offered count, and only when the play is otherwise ready: a misfit, a refusal, missing fielders and the force question come first. The question also has the uncounted runs.
6. **Buttons and lists.** OWNER: in that state those buttons are ready when the step takes one of their entries after the marked `X`. `choicesFor` keeps an entry whose act asks for the count, and an uncounted
   run on it counts as it does now: a table entry is dropped, and the usual entry of a Ground-rule double stays. `NobodyOnBase`, the first refusal when every entry is refused, and a
   missing row do what they do now. So do the other buttons.
7. **Rule 4 of the list** needs two or more fielders, counted after a fielder repeated in a row is taken once. The owner approved this on 2026-12-28.
8. **Comments.** Item 1 under "Left by S03c" in `docs/backlog.md`: the comments of `choicesFor` and `buttonsAt` say when the list is empty, when it is cut to one, that the nine buttons keep their usual result, and
   when `NobodyOnBase` is given.
9. **Not here.** Runner plays on the pitch of a result, the menu, any correction or retraction, and `movedBy`.

## Tests

Each part of a ruling has a row.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | ball four by each of the four outcomes that add a ball: a walk for three and an intentional walk for the intentional ball. Three intentional balls and then a ball give a walk | every ball a walk; an earlier pitch read |
| 1 | strike three by each outcome that can be one, a foul bunt included. A foul and a foul on a pitchout give none on two strikes | a foul counted |
| 1 | a hit batter on 0-0 and after an unknown pitch | the count required |
| 1 | none: a ball on 2-1, `X`, an unknown pitch, `noPitch`, an unknown pitch and then four balls, any pitch in a finished game, and ball four that the step refuses in a live game because the defense is incomplete | a result from the letters alone; the step not asked |
| 2 | the exact event for each of the four results. For a walk, a strikeout and a hit batter it equals the event of a click on that button | a runner stated |
| 2 | a walk with the bases loaded scores one, a walk-off included. A strikeout with two outs ends the half | the runners left out |
| 3 | one event for a ball on 0-0, and two for ball four, with the exact references, from an identity with a nonzero `item` and a corrected version | the same `item` twice; the versions lost |
| 3 | the typed pitch keeps `catcherBlocked` and `runnerGoing` | a new pitch built |
| 3 | after `X`, and after a hit batter, a pitch has the step's whole refusal and no question, with a count given and without | a question for any pending result |
| 4 | the count offered after ball four on 4-0, 4-1 and 4-2, and after strike three on 0-3 and 3-3 | the wrong number changed |
| 4 | on the umpire's 3-1: a ball is a walk, a called strike and a foul go to 3-2, a hit batter gets first, `noPitch` leaves 3-1, and an unknown pitch leaves the count unknown. On his 1-2 a called strike is a strikeout | the mark without the result; the old count kept |
| 4 | a count other than the one offered is used. A count given on 2-1 leaves the whole result equal | the offered count forced |
| 5 | Single after ball four and after strike three: the question, then with a count, the offered one and another, the marked `X` and the single, exactly | an `X` without its mark |
| 5 | each of the 14 buttons that need a ball in play, after strike three. Walk, Hit by pitch and Dropped foul fly keep the step's refusal | a rule for every button |
| 5 | a misfit, a refused entry and an out with no fielder each come before the question. So does the force question on a play set by hand; once it is answered, the count question has the exact uncounted runs | the question first; the uncounted runs lost |
| 6 | after ball four with a runner on first: the ready buttons are the ones ready before it that need a ball in play, the nine runner buttons and Walk. After strike three, Strikeout in place of Walk | the buttons dimmed |
| 6 | after strike three, with a table made for the test: the first entry refused and a later one taken is ready; every entry refused gives the first refusal; a missing row does what it does now. Fielder's choice with nobody on is `NobodyOnBase` | every button made ready without a trial |
| 6 | after strike three, the ordered entries of a list equal those after an `X`, and each act asks for the count or for fielders. On a walk-off a Single keeps one entry and drops one with an uncounted run, and the Ground-rule double keeps its usual entry | the uncounted run kept; the usual entry dropped |
| 7 | with a pair that the old rule would swap: 3 alone, 3-3 through `choicesFor`, and 6 alone move nothing. 4-3 and 4-6 still trade | no minimum; raw clicks counted |
| all | over generated states and pitches: what is returned replays with no refusal; there are two events exactly when the test's own step of the pitch, marked where a count was given, leaves ball four, strike three or a hit batter pending; a refusal and an offered count are the step's own; the same call gives an equal result. The test asserts that it saw each of the four results, the question and a refusal | the functions agree on nothing |
| design, C10 | in a real ledger, four balls are recorded as four acts, each with the events that `pitchActFor` gave. One undo leaves three balls and the same batter, and a second leaves two | the result recorded as an act of its own |

## Rules

As in S03c's task: AGENTS.md, the three code skills, no change to `docs/`, `src/format/`, `tools/` or `assets/`, any new vocabulary, and any new member of an old one, registered in `eslint.config.js` and `test/support/vocabulary-inventory.ts`,
one planted fault for each ruling from 1 to 7 (the handoff names the line, the change and the test that fails for each; the coordinator runs them), files under 250 lines, at most 8 local names and 30 lines in a function of `src`, lines of `src` at most 80 columns, each new test within 1,250 ms alone.
Set the two TSDoc minimums to the new exact counts.

Two existing tests change, because of rulings 5 and 6: `click-buttons.test.ts` ("refuses a Single after strike three") and the strike-three part of `click-added-pitch.test.ts` ("adds an in-play pitch after unknown"). Places that build a `ClickAnswers` gain the new field. No other expected value changes.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words.
- The coordinator alone runs these, on the version that lands:
  - every real pitch of 2018, 2019 and 2023, in the 6,849 games that the checker replays to the end, through `pitchActFor`. A pitch with no result must give itself alone, and one that ends the at-bat must
    give the pitch and a result. The real mark's count is given where the record has one, and every question and refusal is counted. The design's script had 162,339 of 162,417 automatic results
    with no runner play give the real state. The 78 others are listed. The 1,480 with a runner play are counted apart and are
    outside that total;
  - S03c's lists over the same games again, with its table from 2010 to 2017 and its way of matching, and every change from S03c's counts listed. Nine double plays by the first baseman alone should move;
  - planted faults for rulings 1 to 7 with the 151 of S03a to S03c, and the core tests' times on GitHub.

## Task review

Review `my81dlgg-elo2dd` (2026-12-28) had ten findings. Nine were accepted, and none changes what the owner approved. F1 (ruling 6: the walk-off ground-rule double stays). F2, F6 and F7 (Tests).
F3: the owner's change to the design is committed with this task. F4 (rulings 1 and 3). F5 (ruling 6, Tests). F8 (Done when). F9 (Rules). F10 needed no change.
