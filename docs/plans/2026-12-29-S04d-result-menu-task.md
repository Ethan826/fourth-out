# S04d: the menu on a strikeout, a walk or a hit batter

Task kind: new code in Domain and Features, on top of S04a, S04b and S04c. Spec: `docs/plans/2026-12-27-click-entry-design.md`, "The play" from "Right after a strikeout or a walk", "Backing out" in full, claims C10 and C11, and the dated additions. Read all of the design, and sections 5.4,
6.5 to 6.8, 8.7 and 8.10 of the event model. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

A strikeout, a walk or a hit batter can be a typing slip, an umpire's error or only half of what happened. Find the result, say what the scorer can do with it, and give the act for each choice. This ends step 4 of the first release. Nothing calls it until the screens come.

## Input domain

A finite collection of entries whose iterator does not throw and may be read only once. It may fail to fold, replay may stop at any event, and the setup may be refused. Acts may come from clicks, typed pitches or a raw line, so one act can hold a whole at-bat, a no-pitch marker, or several kinds of runner play beside a result. Any entry identifier may be given. Within these limits no function throws.

## Rulings

Those marked OWNER change the design or settle what it leaves open. The owner approved them on 2026-12-29, and the design has them as dated additions. The others are the coordinator's, and they apply it.

1. **The result in an act.** Here and in ruling 2, `played` must be `replay(game)` for the same `game`; another replay is outside the domain, since an earlier insert can change the states and leave the references alone. `resultIn(game, played, named)` finds the strikeout, walk, pitched intentional walk or hit batter in an act, or none. `named` is the record or any correction of it. The result is the act's only play that completes an at-bat, it is applied, and only comments follow it in the act. The answer has the record's identifier, the play with its reference and versions, the states before
   and after it, the act's events before it with the state before each, and the comments after it. A signaled intentional walk has no pitch to take back, so it is none.
2. **The latest result.** `latestResult(game, played)` is ruling 1 for the act that holds the last event of the game that is not a comment, when that event is the result. Any other event after it ends that, a refused one too, from either device. Nothing is stored about it.
3. **The question.** It is only for the answer of `latestResult`, and `onPitchOffer` too: an older answer of `resultIn` is outside their domain. `asksOnPitch(result)` is true for a strikeout, a walk or a pitched intentional walk with nothing alongside and none of the five out marks. So the question ends when an event follows or a runner play joins the result, and never by a flag. `runnerButtonsAfter` gives the buttons. `onPitchOffer(table, result, button)` tells the editor what a button opens on that pitch. It is none when `runnerButtonsAfter`
   does not say `onPitch` for the button, or when the question is not asked. Otherwise it is the list from `onPitchChoices` when it has anything, and otherwise "Something else" set by hand, with the entry from `startingEntry`. So the screen decides nothing. A batter who is safe already stays safe in either, as S04b has it.
4. **Every choice is one act.** Each function of rulings 5 to 8 takes the entries, the device and `named`, and works out the result itself, so no caller can pass an old one. It reads the entries once. `named` only finds the act: the choice then works on the record and its version in force, even when `named` is a correction that was retracted. It gives a `Decided` for one correction of the act with its new events and then its comments. When neither is left, it retracts the record itself and never a correction, or an earlier version would come back. The refusals come in this
   order, which follows section 8.10: `LedgerDoesNotFold`; `CounterExhausted`; `ResultNotLatest` when `named` does not hold the latest result; `ChoiceNotOffered` when the result does not have the choice, by ruling 9 for the menu's four choices and by ruling 3 for `joinOnPitch`, which has a choice of its own, "on that pitch"; then the answer of `playOnPitch` or `pitchActFor` when it is not ready, or the step's refusal of the runner play that ruling 6 keeps; and then the decide function's own. The step and `playOnPitch` get the recorded reference and versions of the event that the act would replace. A refusal comes back as it is, and the ones that hold an `EventRef` hold that recorded reference. No version history is added to it. By the time the decide function runs, the act's events have passed the step, so the caller should expect no refusal from it. `ResultNotLatest` and `ChoiceNotOffered` hold `named` as given, and the second also holds the choice. The caller shows `movedBy` before it writes.
5. **I mistyped the last pitch.** The act loses its last pitch and everything after that pitch but comments after the result. The last pitch is the last one in the act that was thrown in the result's inning and half, and a no-pitch marker is not a pitch. OWNER: what comes before it in the act stays. With no such pitch, only the result goes.
6. **The at-bat went on.** The act loses its result. OWNER: a runner play that was alongside stays, as a runner play without the batter, unless the state after it would be the same situation as before it (`sameSituation`). It keeps all its parts. `timingFor` decides its timing for each part from the state before the result, and it is between pitches when any part is. Its runners keep what was stated,
   with two changes: the orders that are left are numbered again from 1 in the same sequence, and `forceRemovedAtOut` goes, since nobody is forced without the batter. The step tries this play in the state before the result, with the result's own reference. If it refuses, that refusal comes back and nothing is written. The next pitch asks for the umpire's count already (S04a).
7. **The umpire kept him at the plate.** For a hit batter, with a ball or a called strike as the scorer says and the umpire's count if he gave one. The act's last pitch, by ruling 5, and what follows it are replaced by what `pitchActFor` gives in the state before that pitch, so ball four or strike three brings its result. Its question about the count and its refusal are passed back. The new pitch keeps what was recorded about the old one: whether the catcher blocked it and whether a runner was going. With no such pitch in
   the act, both are false, and the new pitch goes where the result was. If the hit pitch is in another act, the step refuses the new one, and that refusal comes back: the scorer corrects that act. OWNER: when no pitch is recorded in the at-bat (`pitchRecorded` is false), only the result goes, since one pitch alone would start a false count.
8. **Something else happened on the pitch.** `changeResult` replaces the result with the play that `playOnPitch` gives, for any of the nine buttons or none, and passes back its misfits and refusals, and each question, with nothing written. A written answer has the `Decided` and the `uncounted` crossings that `playOnPitch` reports, for the scorer to see first. `joinOnPitch` does the same from the
   recorded play, for "On that pitch", and only when `asksOnPitch` is true. It does not look at whether the button has an offer: the step decides, so that a play that the scorer saw can be entered. OWNER: `changeResult` starts over from the plain result when it was changed before. That is so when the act's version in force is a correction, or the result has something alongside, or it has an out mark: any one of the three. The plain result has nothing alongside, no out marks, no stated outcomes and no fielders, with its missed-count mark
   and any other mark kept. Any other result is its own plain one, so `K23` keeps its fielders. `plainResult(result)` gives it, for the caller to pass to `onPitchChoices` and `startingEntry`.
9. **The choices.** `choicesOn(result)` lists them in the design's order: mistyped, went on, something else. OWNER: a hit batter has mistyped and kept at the plate only, since the ball is dead when it hits him.
10. **An older act.** When something but a comment follows the result, rulings 5 to 8 give `ResultNotLatest`. The editor opens the act's own events, and `replaceAtBatEnd` writes them.
11. OWNER: **an older at-bat may end with a runner's out.** `replaceAtBatEnd` also accepts a list with no completing play, whose last event is a runner play or a dropped foul fly on which a runner makes the third out. A completing play is accepted as S04c has it, a walk-off single too. Of the plays that complete nothing, one that ends the game because the winning run scores does not qualify, whatever outs are on it, a third out included, and a game call does not either. OWNER: comments may follow the last event, as they do in every other rule here, and they stay in the act; "the last event" below leaves them out. There are three checks, in this order:
   - Before the ledger is read, no event but the last may complete an at-bat. The last must be a completing play, a runner play or a dropped foul fly.
   - `decideCorrect` runs, with its refusals unchanged.
   - In the replay after the act, the first and the last event start in the same half. A last event that completes nothing must have the half's third out, and the state right after it must not be a walk-off. What happens later in the game does not matter.

   The first and last checks give `AtBatLeftUnfinished`.
12. **Not here.** Screens and wording; new plays with two kinds of runner play on one pitch; `decideCorrect`, `decideRetract` and `decideUndo`, which stay as they are.

## Tests

Each part of a ruling has a row. An expected value is written out or comes from the test's own step. "Exact" means the whole entry, the effective events and the state after it.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | the four results, each alone, after a pitch, after a whole at-bat, and before a comment in one act: the whole answer, with the version, the item and each state. Named by the record, by an older correction and by a retracted one | the last event taken for the result; the original version given |
| 1 | none: a signaled walk, a single, a refused result, one after a refusal, a refused setup, a pitch, two completing plays in one act, a pitch after the result in its own act, both with every event applied | a search for any result |
| 1, 2 | a strikeout, then another act whose event is refused: `resultIn` gives the strikeout and `latestResult` gives none. With another result the latest: none for an identifier that the ledger lacks, for the setup, for a retraction and for a retracted record | one function for both |
| 2 | still the latest after a comment by the other device. Not after a pitch, a throw, a runner play, a substitution, an observed count, a game call or a refused event. An insert earlier in the game, written later, does not end it | write order used; only applied events searched |
| 3 | what a button opens on the pitch, exact: none for a steal after a walk with nobody on, though it is ready in the next at-bat, none for a hit batter, and none for a steal on strike three with two outs, whose only entry changes nothing; a steal with a runner on first, the list; a wild pitch on strike three with nobody on, the list with the batter at first; a button on the pitch with no row in the table, the hand-set start; a steal after a dropped third strike, the list with the batter safe | the screen left to choose |
| 3 | the offer goes from the list to none when a pitch follows, since `latestResult` gives none, and stays when a comment does | an older result used |
| 3 | asked after each of the three results, and with a mark that is not an out mark. Not after a hit batter, a result with a steal alongside, or each of the five out marks. Asked again when an undo takes the steal away | a flag; one mark tested |
| 4 | an act corrected twice, exact: a choice with events left corrects the version in force. A choice with none left retracts the record, and one undo then brings the version in force back | the last correction retracted, and the first version back |
| 4 | an act named by a retracted correction, while the record and a newer correction are in force, exact: a choice with events left corrects the version in force, and one with none left retracts the record | the retracted correction made the target |
| 4 | a successful choice from a generator that gives the entries once: the same decision as from an array | the entries read twice |
| 4 | the refusals in order, each exact, with a call that breaks two rules at once. A steal by hand that lacks a fielder, on the latest result in a ledger with the highest counter used: `CounterExhausted` and no question. A refusal of `playOnPitch` on an act that was corrected has the exact reference, with the version in force. Went on for a hit batter, kept at the plate for a strikeout, and something else for a hit batter: `ChoiceNotOffered`. A correction by the other device since the scorer looked is used | a stale result; another order |
| 5 | exact: each of the four automatic results: a retraction. A whole at-bat in one act: the pitches before the last stay. A comment after the result: a correction to the comment alone. A runner play between the last pitch and the result goes. A clicked result: a retraction, and the pitches of other acts stay | the whole act taken out; the comment lost |
| 5 | an act with a no-pitch marker and a clicked result, and no pitch: only the result goes | the marker used when there is no pitch |
| 5 | an act with a typed pitch and then a no-pitch marker before a clicked result: both go. An act with a pitch, a runner's third out and then a clicked result in the next half: only the result goes | the marker taken for the pitch; another at-bat's pitch taken |
| 6, 7, 8 | one act holds a typed ball, then the last pitch with its result, then a comment. Exact, for went on, for kept at the plate, for something else, and for `joinOnPitch`: the ball stays, as does the comment | an act rebuilt from the result alone |
| 6 | exact: the pitch stays at 1-3 or 4-1, and the next pitch asks for 1-2 or 3-1. A clicked result: a retraction. An added unknown pitch stays. A strikeout for the third out: the half goes on | the pitch lost; one fixed count |
| 6 | exact: a strikeout with a steal keeps it on the pitch, and the pitch may be in an earlier act. A runner caught stealing, for two outs: his out alone stays, with no double play. With no pitch recorded, and for a pickoff after a typed strike three: between pitches | the steal lost, or refused for want of a pitch |
| 6 | exact: a raw strikeout with a steal of third and then a pickoff at first, after a typed pitch: both parts in order, both runners' outcomes, and between pitches | the first part alone; its timing used |
| 6 | exact: a wild pitch on which only the batter moved leaves no runner play. One that also moved a runner keeps his advance | a wild pitch that moves nobody |
| 6 | exact: strike three stated first, a run second and a runner's out third: the run is 1 and the out 2. A walk with a runner's out and `forceRemovedAtOut`: accepted without the flag. A play that the step refuses without the batter: the refusal with the recorded reference, and nothing written | orders with a gap; the flag copied |
| 7 | a hit pitch that the catcher blocked with no runner going, and one with a runner going that he did not block: the new pitch has the same two facts. A pitch added for a clicked hit batter has neither | the facts lost, or one copied into both |
| 7 | exact, a ball and a strike: before the hit pitch the count was 1-0; it was 3-2, so the walk and the strikeout come; a clicked hit batter after a typed ball | the result missing |
| 7 | a clicked hit batter in an at-bat with no pitches, with only a no-pitch marker, and with only an observed count: only the result goes. A hit pitch with a missed-count mark: the question about the count, and then the mark with the answer. The hit pitch in another act: the step's refusal | a count started at 1-0; the question lost |
| 8 | exact: a steal on strike three; a dropped third strike with no button. Nothing written, exact: a misfit, a refusal, a missing fielder and the force question. A run that does not count is reported beside the decision | a second play added after the result; the run not reported |
| 8 | three separate starts over: a version that is a correction with nothing alongside, whose fielders and stated batter go; a raw result with a steal alongside in its first version; one with an out mark and a mark of another kind, which stays. In each, `onPitchChoices`, `startingEntry` and `changeResult` start from the same plain play | one trigger tested for all three |
| 8 | a strikeout changed to one with a steal, then to a wild pitch: only the wild pitch is alongside. The missed-count mark stays. A clicked `K23` that was never changed keeps its fielders. A strikeout with the batter safe, in its first version, keeps him safe | parts piled up; the mark lost |
| 8 | `joinOnPitch` with a button that has no offer, on a play that the step takes: the play. On one that it refuses: the step's refusal | the button's state used as a rule |
| 8 | a dropped third strike set by hand, then a steal through `joinOnPitch`: the batter stays safe. `joinOnPitch` when ruling 3 does not ask: `ChoiceNotOffered` | one start for both ways in |
| 9 | the choices for each of the four results, written out | three for a hit batter |
| 10 | a pitch after the result: each function of rulings 5 to 8, with a choice that the result has, gives `ResultNotLatest`. After a comment, each succeeds | an older act changed |
| 11 | accepted, exact: an older act that holds a strikeout and a comment, replaced by a walk and the same comment, and by a caught stealing for the third out and the comment. A comment before the last event stays too | the comment lost, or the list refused for it |
| 11 | accepted, exact: a caught stealing and a pickoff for the third out; a dropped foul fly with the third out on the bases; a caught stealing that ends the game | only completing plays accepted |
| 11 | accepted: a walk-off single in place of an older out; a caught stealing for the third out, in a game that the home team wins later on another play | the walk-off rule used on a completing play; the final status read |
| 11 | a lone runner play in place of a real older act, for a runner on a base that is empty: the exact `RunnerNotOnBase`, with the new version in its reference | the step's refusal turned into `AtBatLeftUnfinished` |
| 11 | a lone runner play for an entry that the ledger lacks: the exact `EntryNotInLedger`, with the entries read once | every refusal turned into `AtBatLeftUnfinished` |
| 11 | refused after the replay: a runner's second out; a steal of home that wins the game; the walk-off of `step-endings.test.ts` that also has a third out; a double steal with nobody out on which the winning run scores while the other runner is out. Refused then too, in lists that start before a runner's third out: one that ends with a runner play in the next half, and one that ends with a completing play. Refused before the ledger is read: a game call, a pitch, a comment alone, and a completing play before the last event | any runner play accepted; the end of the game taken for an out |
| 11 | after the caught stealing for the third out, the other team bats and its pitches stay with it. Then the batter whose at-bat was cut short leads off: the pitches recorded for the next man are listed by `movedBy`, exact | the change kept from the scorer |
| all | random histories on two devices, with random pitches, clicks, comments, runner plays, choices of the menu, replacements of older at-bats, and undos and retractions of any act. Some acts have several events. The test's own model says which choices are legal. For each it gives the entry, with the effective events and the state after it. `latestResult` must agree with the model too, as must `movedBy` and each refusal. On a fixed list of draws the test pins a minimum for each choice on each result that has it, for acts with several events, for both devices, for each refusal of rulings 4 and 10 that a valid history can reach, and for a move, by an undo, a retraction or an older replacement, whose last batter only an older ledger knows, as counted by the model | a refusal that hides a wrong answer; the functions agree on nothing |

## Rules

AGENTS.md and the three code skills hold. No change to `docs/`, `src/format/`, `tools/` or `assets/`. New vocabulary is registered in `eslint.config.js` and `test/support/vocabulary-inventory.ts`, and an existing member is used where there is one. Set the two TSDoc minimums to the exact counts. Files stay under 250 lines, a function of `src` within 30 lines, 8 local names, 8 branches and depth 3, and lines of `src`
within 80 columns. Each new test takes at most 1,250 ms alone; split the generated one by draws.

Ruling 11 changes three expectations of S04c's tests, and these changes are allowed. They are in `replace-at-bat-end.test.ts` and `replace-at-bat-refusals.test.ts`:

- A lone dropped foul fly, in its two cases, is still `AtBatLeftUnfinished`, but the ledger is now read once.
- A lone runner play is the same.
- "Comment after the result" is now accepted, and its test gives the exact correction.

The cases of the dropped foul fly and the comment ask for an entry that their ledger lacks. They move to a ledger and an entry that `decideCorrect` accepts. No other existing expected value changes.

The handoff names, for each new test, the fault that it catches, with at least one for each ruling from 1 to 11 and one for each allowed change above.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words.
- The coordinator alone runs these, on the version that lands. The seasons are 2018, 2019 and 2023. Every count that differs, was refused, could not be built or was made up is given.
  - The 1,558 results that S04b tried: 1,480 with a runner play on the pitch and 78 with an advance or an error, in the 6,849 games that the checker replays to the end. The other 134 with a runner play are in games that it does not. Each is recorded as the plain result in a new ledger, changed through ruling 8, and compared with the real state.
  - The 1,182 at-bats that a runner's out cut short, less those in games that the checker does not replay. In each, a strikeout stands in for the real last event, and the game goes on until the step refuses an event or five more are recorded. Then the real last event replaces it through ruling 11, and the state right after that event is compared with the real one. What becomes of the later events is counted apart.
  - The planted faults of this task, and those of S04c for `replaceAtBatEnd`; the budgets; and the times on GitHub.

## Task review

Review `my9e5rz5-b4liul` (2026-12-29) had fourteen findings, six of them major, all accepted. F1 is information. F2 (Done when). F3 (rulings 1 and 4). F4 (ruling 6). F5 (rulings 5 and 7). F6 (rulings 3 and 8). F7 (ruling 11). F8 to F12 (Tests). F13 (Rules). F14 (Rules, Done when).

Review `my9edbyd-jjrhxw` (2026-12-29) had seven findings, two of them major. F1 (Rules). F2 (ruling 11, by the owner's words: the out must end the half). F3 (ruling 3). F4 (Tests, ruling 6). F6 (Tests, ruling 4). F7 (Tests, last row). F5 is accepted in part: the case is there, but the name only finds the act, so a retracted correction as the name is no refusal (ruling 4).

Review `my9eiujg-x0kywc` (2026-12-29) had six findings, three of them major, all accepted. F1 (ruling 3). F2 (ruling 4, by the order of the event model). F3 to F6 (Tests).

Review `my9eoq6k-p9tu9k` (2026-12-29) had seven findings, two of them major, all accepted. F1 (ruling 11). F2 (ruling 11; the owner approved that comments may follow the last event). F3 (ruling 7). F4 to F7 (Tests).

Review `my9exh7e-up2p2g` (2026-12-29) had five findings, two of them major, all accepted. F1 (ruling 4). F2 (ruling 11: completing plays stay as S04c has them). F3 (rulings 4 and 6). F4 and F5 (Tests).

Review `my9f2qnk-uez99f` (2026-12-29) had six findings, two of them major, all accepted. F1 and F3 (ruling 4: a refusal holds only the reference, and the menu expects none from the decide function). F2 (ruling 1). F4 and F5 (Tests). F6 (Rules).

Review `my9f9h3b-70qt99` (2026-12-29) had four findings, two of them major, all accepted. F1 (ruling 3). F2 (Tests, ruling 8). F3 (Done when). F4 (ruling 8, as S04b's ruling 10 has it for "Something else").
