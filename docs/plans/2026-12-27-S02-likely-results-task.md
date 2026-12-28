# S02: the table of likely results

Task kind: new code in Domain, Format and `tools/chadwick/`, a data file, and one change to the
checker. Spec: `docs/plans/2026-12-27-click-entry-design.md`, approved by the owner on
2026-12-27. Read all of it. Its sections "A click", "The list" and "The table" are the
rules here. Where this task and the design differ, stop and say so.

## Task

Build the table that says, for a play button in a situation, where the batter and runners ended
in real games, most frequent first. There are four parts: the checker reads Chadwick's bunt
flag; types for the table; a codec for its file; and a script that builds the file from the
real games. Nothing uses the table yet. The buttons and the lists are S03.

Observed on 2026-12-27: `battedBallCodes` (`tools/chadwick/columns.ts:20`) maps only `G`, `F`,
`L` and `P`, and no code reads `BUNT_FL`. So a bunt arrives as a ground ball. The CSVs
have 25,528 rows with the flag: 22,170 with `G`, 2,388 with `P`, 46 with `L`, and 924 strikeouts
with no code.

## Input domain

The checker's results (`checkFileWithReplays` in `tools/chadwick/report.ts`) for the 330 files of 2010 to 2019 and 2023 in `data/cwevent/` and
`data/retrosheet/`, both ignored by git. The builder uses only games whose result starts with
`agrees`, as the design's test did. The decoder gets any text at all, and answers a text that is
not a whole table with a named refusal.

## Rulings

All are the coordinator's, settled, applying the design.

1. **Bunts in the checker.** With `BUNT_FL` set, `G` becomes the ground bunt of `BattedBallType`, `P`
   the pop bunt and `L` the line bunt. This is for the play that `translate.ts` makes. `outReadings` in
   `event-text.ts` decides from the ball code whether a catch came first, and it must go on
   treating a popped or lined bunt as caught. `translate.ts` has 249 lines, so put the reading in
   another file.
2. **Buttons.** `PlayButton` is a new vocabulary in Domain with one member for each button that
   has rows: Single, Double, Triple, Ground, Fly, Line, Pop, Bunt, Error, Fielder's choice,
   Steal, Caught stealing, Wild pitch, Passed ball, Balk, Pickoff, Pickoff caught stealing,
   Defensive indifference and Other advance. S03 adds the rest. Its strings must not equal any
   other vocabulary's, so end each in `Button`. Register it in `eslint.config.js` and the inventory.
3. **A situation** is the button, the occupied bases, the outs (0 to 2) and the fielders in
   order, which are empty in a broad row. A runner play has broad rows only. The bases and
   outs are those of the state before the play, in the replay of the game's fold. Each place comes from
   the play's resolution there, so a runner whom the play does not mention still has his place.
4. **An entry** has a place for the batter (none for a runner play) and for each runner who was
   on: safe at a base, home, or out at a base, and whether it was on an error. It has the order
   of the outs made by the fielders clicked, empty when no runner is among them. A
   runner play's entry has the bases of its parts, and no order.
5. **From a real play to a row.** The button comes from the result. A fielded out goes by its
   batted ball, and any of the three bunts is Bunt. An event whose text starts with an error by
   an assisted throw (`5E3`) is Error. Two steals on one play count under Steal. A play with
   any other combination of parts, or a fielded out with no batted-ball type, is left out
   and counted. Only parts matter here: a steal whose runner advanced further on a wild pitch, which
   the checker writes as the advance's `cause`, counts under Steal.
6. **Fielders.** They are the digits of the main part of the event text, before the first `/` or `.`,
   with what is in parentheses removed first, and then a digit repeated in a row written once. So
   `3(B)3(1)` is 3, and `363` stays 363. A
   hit or a fielder's choice keeps only the first. A play with none counts in the broad row
   alone.
7. **On an error** is true when an error is among the credits the play states for that person. On
   the Error button the batter's own place never says so, since the button does.
8. **The order of the outs** is read from the parentheses of the main part: `64(1)3` is first, then
   batter. A batter who is out at first with no `(B)` comes last. With no runner in parentheses the
   order is empty, as it always is for a hit, an error or a fielder's choice.
9. **Rows.** Each situation without fielders has a row. A situation with fielders has one when at
   least 30 plays have it. A row lists its entries by count, highest first. Equal
   counts go by the entry's text, compared by code unit.
10. **An entry's text** is what the file's list of entries writes. It has the batter's place and then
    each runner's from first to third, joined by commas; then `/` and the order of the outs
    if there is one; or, for a runner play, `|` and then the bases of its parts, if any, joined by `+`. A place
    is `1`, `2`, `3` or `H`, with `X` before it for an out and `e` after it for an error. `-` stands
    for no batter. In the order, `B` is the batter. Examples: `X1,X2/1B`; `1,3e`;
    `-,2,3|second+third`; `-,2|` for a balk. The base of a part
    toward home is `homePlate`, and parts keep the order of the play's `parts`. The meaning of the
    runners' places depends on the row's bases.
11. **The file** is `assets/likely-results.txt`, in UTF-8 with LF line ends. Line 1 is `# ` and
    then Retrosheet's notice, word for word from "Retrosheet's notice, worded as it requires" in
    `docs/backlog.md`. Line 2 gives the format, its version (1), and the numbers of entries and rows.
    Then comes the list of entries, then the rows, each entry in them a code of one or two
    characters. The rest of the layout is yours. The shipped file is
    at most 40,000 bytes; the codec has no such limit.
12. **The codec** is in `src/format/likely-results/`: `decodeLikelyResults(text)` and
    `encodeLikelyResults(table)`, both giving a `Result`. The decoder refuses by name: a missing
    or changed notice, another format, a newer version, a line it cannot read, a count that does not
    match, a code with no entry, an entry listed twice, a row given twice, an entry twice in one row, a
    row with no entries, a broad row missing for a row with fielders, and an entry that does not fit
    its row. An entry fits when it has a place for each occupied base and no other; a batter's
    place on a ball in play and `-` on a runner play; the `|` part on a runner play only; the `/`
    part on Ground, Fly, Line, Pop or Bunt only; and in that part each person once, all of them out,
    at least one of them a runner. Whether the rules allow the play is not checked here. A refusal
    about a line has it as `lineNumber`.
13. **The script** is `tools/chadwick/likely-main.ts`, with its logic in other files there, run by
    `bun run chadwick:likely`. It prints the numbers of games used and skipped, plays by button,
    plays left out by reason, and rows. It makes the same bytes on every run.
14. **Domain** holds the types, `PlayButton`, and one function that reads a row from the table, or
    none. Only the decoder checks a table; building one does not.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| Checker: `14/SH/BG.1-2`, `3/BP` and a lined bunt give the three bunt types in the translated play; the same rows with the flag `F`, and with no flag, give the types they give now; a bunted third strike gives none | the flag ignored, or any text taken as set |
| Checker: a popped bunt and a lined bunt, each with a runner doubled off, have the bunt type and the batter's out first | the caught-ball test comparing the new types |
| Each rule of ruling 5 and 6, from a play and its text: `S9/L9.1-3`; `64(1)3/GDP`; `3(B)3(1)/DP`; `43(B)6(1)/GDP`; `64(1)/FO`; `E6`; `5E3`; `FC6.1X2(64)`; a double steal; a steal with a wild pitch among its parts, left out; the same with the wild pitch as a cause, kept; `SB2` with no row for fielders; `36(1)3`; an out with no batted-ball type; a single with no fielder; a double steal of second and home | a second fielder kept on a hit; a repeat kept; the batter always last |
| A play that ends the half with a runner it does not mention: the row has the bases and outs from before it, and the entry has his place | the key taken from the state after, or a runner left out |
| `S7.1-3(E7)` and `PO1(E1).1-2` are on an error, and `S7.1-3` is not; `E6` puts the batter at first with no mention of one | the mark lost, or shown twice |
| 29 plays with the same fielders give no row of their own and 30 do; both count in the broad row, where each changes the order | the cutoff off by one |
| Equal counts go by text, with the larger text first in the input; a pair with unequal counts goes the other way | the order of the input kept; a sort by text alone |
| The builder gives the same bytes when its files come in another order, one that changes which row and entry come first; a game that does not agree adds nothing, though its first plays are good | order taken from the input; plays of a refused game kept |
| Codec: every table a generator makes comes back equal to the generated value, and encodes to the same text again. The sample has a two-character code, a part with no base, home, an error, and both orders of outs | a field dropped in both directions |
| Each refusal of ruling 12, exact, from the smallest change to a good file, with every other rule still kept | a damaged file read as a smaller table |
| Any text decodes to a table or a refusal and never throws: a property over arbitrary text. A good file with one line removed or repeated is always refused | a crash on a short line; a shorter table accepted |
| The committed file decodes, encodes to the same bytes, and has these counts: 237 broad rows for balls in play, 1,344 with fielders, 170 for runner plays, 600 entries. Its notice, line ends and size are as ruling 11 says | a file built from other games |
| The committed file, rows by hand: Ground, first, none out, 6-4-3 is `X1,X2/1B` then `X1,2`; the same with 6-3 starts `X1,X2/1B`, `X1,2`, `X1,3`; Single, first, none out, 9 starts `1,2`, `1,3`; Steal with runners on first and second and one out starts `-,2,3|second+third`, `-,1,3|third`; Bunt, first, none out, 1-3 starts `X1,2` | rows under the wrong button or bases |
| The Domain function gives none for fielders with no row, though the broad row is there | a fallback, which is S03's |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. Run
  `bun run chadwick:likely` once when the code is done, to write the file. It takes several
  minutes. The coordinator runs it again and compares the bytes.
- Change `src/domain/` and `src/format/` by adding files. `test/support/vocabulary-inventory.ts` and
  the minimums in `test/docs/tsdoc.test.ts` and `test/docs/tsdoc-properties.test.ts` change as
  AGENTS.md says. Change nothing in `src/features/` or
  `docs/`. In `tools/chadwick/` change `columns.ts`, `translate.ts` and `event-text.ts` for
  ruling 1, and `node.d.ts` only for a call the script needs. Change `eslint.config.js` only to
  register the vocabulary, and `package.json` only to add the script.
- Existing expected values in `test/chadwick/` do not change. If one must, name it in the handoff.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines, the data file
  apart. Each new test within 1,250 ms alone.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`.
- `assets/likely-results.txt` is in the worktree, written by the script. If the script cannot
  run, say so in plain words and leave the file out: the coordinator then runs it before the
  checks. The tests of the committed file are in a file of their own, and no other test needs
  it or the real games. That does not make the work incomplete.
- The handoff lists each new export and file, each existing file changed, and what the script
  printed.
- The coordinator alone runs these checks:
  - every row equals the reference built from the design's test script
    (`runs/S02/reference.tsv`: 1,227,190 balls in play and 59,503 runner plays);
  - `chadwick:check` and `chadwick:export` over the real games give the results they gave before,
    apart from the bunt types;
  - mutants of rulings 1, 5 to 9 and 12 each fail an assertion;
  - the core tests' times on GitHub.

## Task review

Review `my7dbgjh-ezpw7w` (2026-12-28) had seven findings, answered here: F1, the counts, which
are those of the design as corrected in the same commit as this task; F2, runner plays and
repeated fielders (rulings 3 and 6); F3, how the parts of a runner play
count and are spelled (rulings 5, 10); F4, the state
before the play and the runners it does not mention (ruling 3); F5, what fits a row, and the
size limit (rulings 11 and 12); F6, the test files that may change (Rules); F7, who makes the file
if the script cannot run (Done when). Its notes on the tests are in the table.
