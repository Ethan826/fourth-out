# S01: the rows of the linear scorecard

Task kind: new code in Domain and Features. Spec:
`docs/plans/2026-12-27-scorecard-rows-design.md`, approved by the owner on
2026-12-27. Read all of it first. Its sections "The card" and "The grouping" are the
rules, and "Examples" shows what they give. Where this task and the design differ,
stop and say so.

## Task

Write `scorecard(game)`: a pure function from an effective game to the card's
elements. It replays the game itself and groups the events in one pass by rules 1 to 9.
The outs, the scores and any refusal come from the replay, so no baseball rule is
written here.

## Input domain

Every `Game` (`src/domain/game-ledger.ts`) that `foldLedger` returns (`src/features/fold.ts`): an empty one, one
with a refused setup, one replay refuses partway, one that has ended, and one with
marked plays, corrections or undo in its history. The function never fails.

## Rulings

All are the coordinator's, settled, applying the design.

1. **Files.** `src/domain/scorecard.ts` has the types and vocabularies, with the
   refusals as type parameters, as `ReplayOf` has them (`src/domain/replay.ts`).
   `src/features/scorecard.ts` exports `scorecard(game: Game): Scorecard` and the
   `Scorecard` type with the refusals filled in. Split either into more files of the
   same layer if it would pass 250 lines. Nothing goes in `src/format/`.
2. **Vocabularies.** One `Schema.Enum` each for: the kinds of element (half, row,
   note), how a row ended (completed, cut short, open, unknown), an event's standing
   (applied, refused, unchecked) and what a substitution did (entered, moved). Their
   strings must not equal any string of another vocabulary, so prefix them, as
   `rowCompleted`. Register each in `eslint.config.js` and the inventory.
3. **An event on the card** keeps its `EventRef` and the recorded `GameEvent`. An
   applied play keeps its `Resolution`. Outs are the numbers in the half, counted from
   the outs before the play and the outs in the resolution, never from the state
   after, which starts at 0 again when the half ends.
4. **Unchecked** says what stopped replay as a tagged choice: the refused event's
   reference, or the refused setup. The card has the setup's refusal as an option.
5. **A substitution** is worked out from `before.lineups` alone (design, "The card").
   When the substitution names no slot and there is no pitcher, `entered` has nobody
   going out.
6. **Names.** A `HashMap` from `PlayerId` to `PlayerName`, from the setup's cards and
   then every substitution in game order, whatever its standing. A later name for the
   same identifier wins. When a setup's card gives one identifier two names, the batting
   order's wins over the fielders' (owner, 2026-12-27).
7. **Reuse.** The state before an event, the outs of a resolution and the batter in a
   slot come from the replay's rows, `outsOf` in `src/features/resolve.ts` and `batterIn` in
   `src/features/sides.ts`. Do not write them again.
8. **Cost.** One pass, with the open row held apart from the finished elements. A
   game of 10,000 comments gives its card within the test limit below.
9. **The state before an event.** For an applied event it is the row's `before`. A refused
   row has none, so for the refused event it is the last applied row's `after`, or the
   replay's `initial` when nothing was applied.
10. **A refused setup.** The design sends this case to rule 7, which needs a known state.
   Read it so: the state is unknown from the start, there is no refused event, rules 1 to
   3 place each event by its kind, and rules 8 and 9 do the rest.
11. **A comment inside a row** makes a line, by rule 2, and that line takes the pitches
   held so far. So C7's "changes nothing else" means: take the comment out, put its
   pitches at the front of the next line's (or keep them as the last line when none
   follows), and the card is the one without the comment.
12. **At landing**, the coordinator adds a section on the card to the event model,
   corrects section 8.4's sentence on how the scorecard groups, and adds the module
   map's rows.

## Tests

Whole cards are compared. Write a renderer in `test/support/` that prints a card as
text in the shape of the design's examples: one line per element or line of a row, with
the batter, pitches, outs, play, score, problem and how the row ended. The play's text
comes from `encodeEventField` and the pitches from `encodePitches`. A problem is the
refusal's `_tag`, names are the fixture's, and an ending prints as `(at bat)`,
`(cut short)` or `(unknown)`, with nothing for a completed row. The wording of
the design's examples is only an illustration. Assert the structure itself, without the
renderer, in the tests marked S.

Each example is one literal of the whole card. Examples 1, 5 and 7 are whole in the
design. The others are excerpts, and their whole cards add these elements:

| Example | Added |
| --- | --- |
| 2 | Before: the heading of the top of the first. After: Cabell's empty row, at bat |
| 3 and 6 | Before: the top of the first, with Lemon `SSC`, out 1, `K`; Whitaker `X`, out 2, `63/G6`; Trammell `X`, out 3, `8/F8` |
| 4, first card | After: Dwyer's empty row, at bat |
| 4, position change | A game of its own: Lemon `X`, out 1, `8/F8`; the two substitutions; Whitaker `BX`, out 2, `3/G3`; Trammell's empty row, at bat |
| 8 | Before: the top of the first, with Lemon `SSS`, out 1, `K`; Whitaker `X`, out 2, `8/F8`; Trammell `X`, out 3, `7/F7` |
| 9 | Before: nine innings of strikeouts (`extraInning`). The literal starts at the top of the tenth. Assert apart that 18 half elements and 54 completed rows come before it, each row one line, `K`, with outs 1, 2 and 3 in each half |

"(Cabell's ground out)" in example 8 is a remark to the reader and is not on the card.

| Fact | Counterexample that would pass without it |
| --- | --- |
| The design's examples 1 to 9, built from their own pitches and plays | any rule read differently |
| S: box 4 (`boxFour`): Murray's row has two lines. The first is one pitch, then the passed ball; the second is three pitches, then the walk. Each pitch or play has its exact reference | a line's pitches given to the line after it |
| S: a double play makes outs 1 and 2; a caught stealing for the third out, which ends the half, makes out 3 | outs read from the state after the play, where they are 0 |
| S: section 13.3 (its `onDeviceA`): a row open at `BCB`, whose one line has the three pitches and no event | held pitches dropped at the end |
| S: an observed count as the first event of an at-bat opens a row | only pitches and plays open one |
| S: a pickoff throw is held for the next line, with its reference and standing | a throw made a line, or lost |
| S: a refused pitch, and an unchecked pitch and throw after it, with nothing following: each is on the last line with its own standing | held events shown as applied |
| Section 13.4's `flyOutCorrection`: the corrected play is there once, with the correction's version in its reference. Section 13.11's `afterRetraction`: the removed play is not there | the card tested only on events built directly |
| Section 13.5: the new pitcher is a line in Ripken's row; the same change before the first pitch is a note above it | position decided by the kind of event alone |
| Section 13.6 (example 9): the pinch runner is a note, the winning score is on the home run, and no row follows | an empty row for a batter who is not due |
| Section 13.8: called between halves, no half element after the last out; called in mid-at-bat (`prefixA` with a ball before its call), the call is applied, is the row's last line, and the row is cut short | a heading for a half nobody played; a row left open |
| A foul-fly error in mid-at-bat, as the last event, and for the third out, each its own test | the row closed as completed |
| A comment after the third out is above the break; one after the next half's first pitch is below it; one after the game is a note | the break decided by the state alone |
| With no row open, a placed runner's choice is a note, and so is a responsibility override after a batter play that leaves a runner on | either opens a row |
| An empty game: the first half and an empty row for the leadoff batter | an empty card |
| A comment as the only event: the comment, then the half and the empty row | the comment lost, or below the break |
| S: a refused setup with events: the refusal on the card, every event unchecked for that reason, no batter, no half | a crash, or an invented refused event |
| S: a refused first event of a half: the half element before it, its row with the batter due | the break dropped because replay stopped there |
| S: a correction that ends the game early, with old events after it, the first of them a pitch or a play: it is refused in a row with no batter and no half | the visitors' next batter shown |
| A refused batter play closes its own row, and the next pitch opens another | two batters in one row |
| A row open before the refusal keeps its batter and half | known facts erased |
| Substitutions: a pinch hitter (out: the man he bats for); a relief pitcher with no slot (out: the pitcher), and the same with nobody on the mound (out: nobody); a relief pitcher with a slot where pitchers bat; a pinch hitter who stays in to field (moved, from no position); right field to left field (moved, from right field), where the slot's man is not the left fielder he displaces; after a refusal, only who came in | who goes out read from the fielding position; a move shown as an exit |
| Names: a substitute's name; one who comes in after a refusal; a substitution corrected to spell the same identifier's name another way; an override's identifier with no name | names from the setup only |
| Names: a setup that spells one identifier two ways shows the batting order's name; a pitcher who does not bat has the fielders' name | the fielders read last |
| Marked plays of all four kinds are on the card with their marks | the event rebuilt without its mark |
| A game of 10,000 comments, in one test on the default timeout | the finished elements copied for each event |

Properties. `exportGames` and `decisionGame` drop every refused play, so they give the
unrefused games only. Write a new generator in `test/support/` for the rest, from two
sources: a run of `commandFrom` and `runCommand` that keeps every act the decide functions
accept, whatever replay says of the result; and the games of `exportGames`, each with one
record taken out by `decideRetract` or undone by `decideUndo`. Each property asserts
that its sample had an unrefused game, a game with a refused event, a correction in
force and a retraction. C1 also runs over games whose setup was corrected to one that is
refused.

| Property | Counterexample |
| --- | --- |
| C1: the card's events, read in order, are the game's effective events, each once and by exact reference | an event dropped at a boundary |
| C4: the last score shown is the last applied state's score, or none at 0-0 | the score of a play that changed nothing |
| C5: with a refused event, one event is refused; after it no outs, score or half element, and no batter or half on a row that opens there | facts guessed after the problem |
| C6: a row is open exactly when every event is applied and the game is on, and it is last | an open row after the game ends |
| Each event against its replay row: the same standing and reference; if applied, the row's own resolution, outs that count on from `before.outs` by as many as `outsOf` gives, and a score exactly when the play changed it, equal to the score after | an out left off the end of a half; a score shown on a play that changed nothing |
| C7, as ruling 11 states it: a comment put in at any place changes nothing else | a comment that splits a row |
| Each known half's outs, in order, are 1, 2, 3 as far as they go | an out numbered twice |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Change `src/domain/` and `src/features/` by adding files; change an existing file
  there only to export something ruling 7 names. Change `eslint.config.js` only to
  register the vocabularies. Tests go under `test/domain` and `test/features`. Change
  nothing in `src/format/`, `tools/` or `docs/`. Raise the minimums in `test/docs/` to
  the new counts.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines. Each new
  test within 1,250 ms alone.
- If a row's fixture cannot be built because an earlier refusal prevents it, say which
  and why in the handoff, test the nearest case that can, and finish the rest. That
  does not make the work incomplete.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`.
- The handoff lists each new export and file, and any existing file changed.
- The coordinator alone runs these checks, over at least 4,000 real games:
  - rows start and are cut short where Chadwick's `PA_NEW_FL` and `PA_TRUNC_FL` say
    (claim C2);
  - each play's outs and half equal `cwevent`'s, as does each row's batter (claim C3). One
    exception: a row keeps the batter who opened it, so a row with a pinch hitter inside it may
    differ there, and each such row is counted;
  - who goes out equals `cwsub`'s removed player (claim C8);
  - the card equals the throwaway script's for each game and for copies with one event
    taken out;
  - mutants each fail an assertion: one for each of rules 2, 4, 5, 7 and 9, and one
    for each of rulings 3 and 5.

  A check the implementer cannot run is reported in plain words and does not make the
  work incomplete.

## Task review

Review `my6gwb2q-nze3dn` (2026-12-27) had eight findings, answered here: F1, what C7
compares (ruling 11); F2, the whole card of each example (Tests); F3, the state before an
event, a refused setup and the path of `foldLedger` (Input domain, rulings 9 and 10);
F4, the batter of a row with a pinch hitter in it (Done when); F5, a generator that
keeps refused games (Tests); F6, seven cases and a property on each event (Tests); F7,
two names for one player in a setup (ruling 6). F8 asks for no change.
