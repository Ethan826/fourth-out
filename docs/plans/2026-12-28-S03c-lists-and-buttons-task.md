# S03c: the ranked list and the state of each button

Task kind: new code in Domain and Features, on top of S03a and S03b. Spec:
`docs/plans/2026-12-27-click-entry-design.md`; its sections "The buttons" and "The list" are the rules here. Read all of
it, and the tasks of S02, S03a and S03b with their rulings. The design has four additions that the
owner approved on 2026-12-28; they are part of it. If you find a contradiction, follow the design, say in the handoff what you
did, and finish.

## Task

`actFor` makes the act for any button and entry. Add the two functions that a screen asks before that: `choicesFor`, the
entries to offer for a click, best first, and `buttonsAt`, every button with whether it can be used now. Nothing calls
them yet.

## Input domain

Any live state, any click, and a table with these three properties, which the shipped one has and a test asserts of it:

- each ball-in-play button has a broad row for every set of bases and every number of outs, except Fielder's choice with nobody on;
- with nobody on, the first entry of every row but Error's is the button's usual result: the batter safe at first, second or third on Single, Double and
  Triple, and out at first on the five out buttons;
- 19 runner plays with runners on have no row, such as a steal with the bases loaded and nobody out.

Neither function throws on any decoded table. With a ball-in-play row missing, they do what ruling 11 says. Which first entry a table
gives with nobody on is not checked again.

## Rulings

All are the coordinator's, applying the design. Those marked OWNER add to the design, and the owner
approved them on 2026-12-28.

1. **`choicesFor(table, state, click, identity)`** gives a list of choices in order. Each has the entry and what `actFor` gives for
   it with no answers. The clicked fielders are taken as in S03a: one repeated in a row counts once.
2. **Rows.** For the ten ball-in-play buttons with rows, the entries of the row for the exact fielders come first, if there is one, and then
   those of the broad row. On the three hits and Fielder's choice the row's fielders are the first one clicked, as S02's table has them. The act
   still gets every fielder clicked.
   For runner buttons there is the broad row alone.
3. **Repeats.** An entry that repeats an earlier one is dropped. Two are the same when everyone ends in the same place, on an error or not,
   the part bases are the same in the same order, and so is `outOrder`, where an `outOrder` with fewer than two outs counts as empty. The
   earlier one stays.
4. **Double plays.** On Ground and Bunt, when the list has two entries that differ only in the order of two outs, one of them the batter's, a click that ends with the
   first baseman puts the batter-last one first, and one that ends with the shortstop puts the batter-first one first. The two trade places if they
   need to. The shortstop's part of the rule applies even when the first baseman was not clicked.
   No other entry moves. Any other last fielder changes nothing.
5. **What leaves the list.** An entry whose act is refused or does not fit, and one with an uncounted run. A missing fact does not remove it.
6. **The nine buttons** have one choice, the usual entry and its act. OWNER: it stays when a run on it does not count, since on a walk-off the
   Ground-rule double's award allows no other entry. It stays when `actFor` offers the short-count fixes. It leaves only when refused.
7. **Nobody on.** After ruling 5, the list is cut to its first choice, except on Error. A runner button and Fielder's choice have no choices then, even if a table has a row.
8. **`buttonsAt(table, state, identity)`** gives all 28 in the order of the design's table, each with its group and either ready or its refusal, and
   the group the scorer probably wants: ball in play when the pending result is `ballInPlay`, and runners otherwise.
   `PlayButton` keeps its order, since the table's file depends on it, so the display order is written out separately.
9. **Ready.** A button is ready when the step takes at least one of its entries with no fielders, before anything is dropped for an uncounted run. OWNER: Walk and Strikeout are ready
   when `actFor` offers the two fixes, since a dimmed button could not reach them.
10. **Refused.** If the step takes none, the refusal is what the first entry gave: the step's refusal, or the reason that the entry does not fit. `NobodyOnBase` is the refusal of a runner button with nobody on. OWNER: it is
    also the refusal of Fielder's choice with nobody on, since there is no other runner to play on. It comes before any row is read.
11. **No row.** OWNER: with runners on and no row, a runner button is ready and its list is empty, so the scorer gets "Other..." alone. A row whose
    entries are all refused is ruling 10's.
12. **Speed.** `buttonsAt` stops at the first entry that the step takes. The coordinator reads the code for this and times it, and no test shows it. The table gets no index in this task.
13. **Left by S03b.** Items 1 to 3 of that section in `docs/backlog.md`: use or remove the two exports, add the missing line, tidy the two imports. The TSDoc minimums are now 737 exports in
    `test/docs/tsdoc.test.ts` and 533 properties in `test/docs/tsdoc-properties.test.ts`; set both to the new exact counts.
14. **Not here.** Automatic results, the question right after a strikeout or walk, `movedBy` and backing out are S04's.

## Tests

Each part of a ruling has a row.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| domain | the three properties of the shipped table | a table that lost a row |
| 1 | the design's example, 6-4-3 with one out and Lemon on first after `BCX`: the shipped table's list begins with its three entries in its order, and the first has the exact event of `64(1)3/G/GDP` | entries with no act |
| 1 | 6-6-4-3 gives the whole list of 6-4-3, and 3-6-3 looks up 3-6-3 | a miss on the exact row; every repeat dropped |
| 2 | exact row first, then the broad row, with different entries and one in both; no exact row gives the broad row alone | broad first |
| 2 | Single, Double, Triple and Fielder's choice clicked 9-5 use the row for 9, and the act of an entry with one out has 9-5 on that out | the whole click looked up; one fielder passed on |
| 2 | a runner button with fielders clicked uses its broad row | an empty list |
| 3 | same places, one out, recorded in one and not in the other: the earlier stays. Changing one thing keeps both: a base, safe or out, the error, the part bases or their order, the order of two outs | places compared alone |
| 4 | a trade is needed for a click ending in 3 and for one ending in 6, with no 3 in it. Nothing moves when it ends in 4, when the pair is in the right order, or when only one order is listed | a trade every time |
| 4 | nothing moves for a double play without the batter, for Fly, or for reversed orders whose places or errors differ. Bunt trades. An entry between the two stays put | a rule for every button; a sort |
| 5 | leaves: a refused entry, one that does not fit, an uncounted run on a walk-off, an uncounted run on a third-out force, and an uncounted run on an entry that also asks for fielders. Stays: an entry that only asks for fielders, with its facts | missing facts dropped; the uncounted run read only when ready |
| 6 | each of the nine, its usual entry and exact act. Ground-rule double on a walk-off, two crossing and one counted. Walk and Strikeout on 2-1 have the whole offer. Walk with strike three pending gives none | any one entry; the uncounted run dropped |
| 7 | nobody on, rows with several entries that the step takes: one for Single and for Ground, all for Error. With the first refused, the second is the one | Error cut; the cut before the refusals |
| 8 | all 28 in order with groups, written out by hand, once with nobody on and once with the bases loaded; the wanted group for each of the five pending results | the vocabulary's order |
| 9 | ready: the first entry refused and a later one taken; only entries with an uncounted run; only an entry that asks for fielders; after one ball with no `X`, a Single | the first entry decides; `choicesFor` asked |
| 9 | Walk and Strikeout on 2-1 ready; Single after strike three refused | the offer read as a refusal |
| 10 | two entries refused for different reasons: the first one's whole refusal. A first entry that does not fit, and no other taken: its reason | the last entry's refusal |
| 10 | each of the nine runner buttons and Fielder's choice with nobody on, with a table that has rows for Balk and Fielder's choice there; both functions | the row read first |
| 11 | a steal with the bases loaded and nobody out: ready, no choices. The same with nobody on: refused | refused; ready |
| all | over generated states and every button, with the shipped table: no choices with no fielders when `buttonsAt` refuses; each choice is what `actFor` gives; no choice is refused; no two are the same by a comparison written in the test; the same call gives an equal list (design, C12). The test asserts that it saw a refused button, an exact row, a missing row, a missing fact, an entry dropped for an uncounted run and a short-count offer | the two functions agree on nothing |

## Rules

As in S03b's task: AGENTS.md, the three code skills, S03a's and S03b's expected events unchanged, no change to `docs/`, `src/format/`, `tools/` or `assets/`,
one planted fault for each ruling from 1 to 11, any new vocabulary registered in `eslint.config.js` and `test/support/vocabulary-inventory.ts`, files under 250 lines, each new test within 1,250 ms alone.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words.
- The coordinator alone runs these, on the version that lands:
  - the real balls in play of 2018, 2019 and 2023 against a table that S02's builder makes from 2010 to 2017 alone, written outside the repository. The real result's place in the list is
    counted as the design's test script did: by places and the order of outs, or by places alone when that order is not listed. The script put it first for 118,857
    of the 144,455 plays with runners on, and second or third for 21,250. Every difference is listed before a cause is given. No number is a pass mark: a worse one goes to the owner;
  - every choice in those lists taken by the step, one with missing facts counted as such and not answered; and every real play's button ready. The report counts each of the 28 buttons,
    zeros included, with inside-the-park home runs read from the event text, and every play and game left out;
  - the time of `buttonsAt` on every set of bases and outs, planted faults for rulings 1 to 11, and the core tests' times on GitHub.

## Task review

Review `my7owl1x-5der82` (2026-12-28) had nine findings, all accepted. F1 and F4 are settled by the input domain: the shipped table has every row that they need, and its first entry with
nobody on is always the usual one. F2 (ruling 10). F3, F5 and F6 (Tests, ruling 12). F7 (Done when). F8 (ruling 13). F9 (ruling 8, Rules).
