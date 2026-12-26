# V04: lint the checker's tools as production code, part 2

Task kind: a refactor with no change in behavior. Source: "Follow-up: bare identity
values" and the checkpoint in `docs/backlog.md`. Part 1 was V03 (`a5ca54e`). Its
record gave all twelve files to V04; the owner approved this split on 2026-12-25.

## Task

`eslint.config.js` still names twelve files of `tools/chadwick/` in `testFiles`, so
most rules skip them. With the names gone, ESLint has 276 reports there. The files
are of two kinds, so the work is two tasks:

| Task | Files | Reports | What they change in place |
| --- | --- | --- | --- |
| V04, this one | `credit-text`, `export-pair`, `export-report`, `input`, `report` | 140 | values of their own: a list being built, a position in a string, a report being added to |
| V05, next | `credit-check`, `game`, `outcomes`, `pitches`, `play`, `problem`, `replay` | 136 | one tally, one pitch cursor and one replay, passed through many functions and read back by the tests |

## Input domain

The Retrosheet event files, `cwevent` output and worked examples that these programs
read today. A malformed file keeps the result it has today, with the same named
failure. Arrays with holes are not inputs.

## Rulings

All are the coordinator's, settled.

1. **The configuration.** `testFiles` in `eslint.config.js` loses the five names of
   this task and keeps the seven of the next. Nothing else in the file changes.
2. **No change in behavior.** Every function gives equal results for the inputs
   above, in the same order. Both reports and the exported files keep their bytes,
   apart from the elapsed time.
3. **Pure code, and no renamed mutation.** A loop that changes a value becomes a
   function that returns the next value. Do not move the change into a
   `MutableHashMap`, a `MutableList`, a `Ref`, a class field or a callback.
4. **The tally.** A new `tools/chadwick/tally.ts` has a read-only record of counts and
   the pure functions this task needs: the empty tally, one more of a name, and the
   sum of two tallies as a `Reducer`. `Counts`, `count` and `addCounts` in
   `problem.ts` stay as they are, for the next task to replace.
5. **The export report.** `ExportReport` becomes read-only data with functions beside
   it: the empty report, a report with one file added, and the rendered text.
   `runExport` passes the report from one file to the next, and keeps today's order
   of side effects: a season's TEAM copy, its files, its progress. A run must not
   keep every file's results until the end: the report holds today's bounded
   examples, the totals, and one line for each game. Appending those lines may copy
   the list once for each file, but not once for each game.
6. **CSV fields.** `csvFields` runs on every row of a corpus of about two million, so
   it must stay fast. The coordinator timed it on 76,642 rows: the present loop took
   about 0.2 s, and a regular expression for each field took about 1.5 s with equal
   results. A fold over single characters that copies the list of fields is ruled
   out too. Splitting on the quotation mark first is one way that avoids both. The
   handoff gives the time of the old and the new function on the same rows: every
   line of the twelve `.csv` files in the worktree's `data/cwevent/` that come first
   by name, read beforehand, with the two functions timed in turn twice.
7. **Order of names in the reports.** `Object.entries(counts).sort()` compares the
   text `name,amount`, and not the name alone. A name that starts with another, such
   as `a` and `a+b`, can then sort differently. Keep today's order.
8. **Order of groups.** Each section keeps the order it has today. In `report.ts`,
   the kinds of result come in the order they first appear, and so do the credit
   examples. In `export-report.ts`, the kinds of result follow the sorted tally, and
   the groups of unnamed differences come in the order they first appear. A kind of
   result has its first five examples, and an unnamed difference its first three.
9. **JSON in the reports.** `JSON.stringify` becomes an encoding through
   `Schema.fromJsonString(Schema.Unknown)`, with the same bytes for every value the
   reports print. If an encoding fails, the report prints `not written as JSON: ` and
   the reason, and goes on. The one value printed today that is not JSON is absent
   evidence: a worked game with a setup and no plays prints `undefined`. It still
   does.
10. **First refusal wins.** `readMain`, `readOuts`, `readAdvances` and `collectPlays`
    stop at the first refusal, in today's order.
11. **The last pitch across lines.** In `collectPlays`, a line that is not matched
    to a row still updates the last pitch, and the end of a plate appearance clears
    it.
12. **A default the lint misses.** `pairPlays` takes its default offset from
    `Number.ReducerSum.initialValue`.
13. **Reading rules.** `readable-functional-code` applies to the lines this task adds
    or changes. A file stays under 250 lines.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| `csvFields` equals a copy of the present loop, kept in the test as the oracle, for every string of up to six characters from a quotation mark, a comma, `a` and a space | a reader that mishandles a doubled quotation mark, one inside a field, or an unclosed one |
| `rowsForGames` gives each game exactly its rows, asserted as whole slices, for: a game with a row missing; a row of the next game followed by one of the current game; a row of the next game followed by that game's row with `EVENT_ID` 1; and rows after the last game | a split by game identifier alone or by count alone, which can leave the same refusals |
| Two counts whose names are `a` and `a+b`, with `a` added first, come in both reports with `a+b` first | a sort by name alone, or the order added |
| In `report.ts`, kinds whose first appearance is in reverse alphabetical order keep that order, and a kind with six games shows the first five, asserted within its own section | an alphabetical order, or the last five |
| In `export-report.ts`, kinds of result follow the sorted tally, and unnamed differences the order they first appear | one order used for both |
| An export report with files added one at a time equals the text the code of `fcf6188` gives, written out in full. The files include one that failed, and four different unnamed differences of one kind spread over two files. An earlier report still renders as before after another file is added | a shared list changed in place, or the limit of three applied to each file |
| `64(1)3` repeats the putout of the first run in the second | the chain dropped |
| `W+CS2()+PO3(Z)` and `S.B-1();2-3(Z)` are refused as `emptyGroup`; a pairing with two faults that `collectPlays` finds is refused with the first one's kind and record index | the last refusal |
| A play after an `NP` line whose record has the last pitch gets that pitch's count. The end of a plate appearance clears the pitch: the test fails when the clearing is removed. Test the extracted step if no whole game shows it | the update skipped for unmatched lines, or never cleared |
| A value the encoder refuses, such as a `bigint`, gives the text of ruling 9, and the next section still follows. Absent evidence prints `undefined` | a report that stops, or new text for absent evidence |

An existing test counts for a row if the handoff names it and shows that it fails
with the counterexample. The existing tests that build or render an `ExportReport`
are in `export-file.test.ts` (two), `export-compare.test.ts` and
`export-run.test.ts`. Change only how they do that, and leave what they assert.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4` and `readable-functional-code`
  first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Do not use shell here-documents: Codex's sandbox refuses them in zsh.
- Change the five files, `tally.ts`, `export-run.ts` and `export-main.ts` for ruling
  5, `eslint.config.js`, and tests in `test/chadwick/`. Raise a minimum in
  `test/docs/` if exports or properties are added. Leave everything else.
- No lint exemption, cast, non-null assertion or lint comment.
- Each new test takes at most 1,250 ms alone.

## Done when

- `bun run check` and `bun run test` pass.
- The coordinator's check, which the implementer cannot run: the old and the new code
  each run in a copy of the repository with its own `data/`, side by side.
  `bun run chadwick:check` and `bun run chadwick:export` give the reports saved in
  `~/Desktop/fourth-out-checks/runs/V03/before/`, apart from the elapsed time, and
  the 343 files under `data/export/` keep their SHA-256 digests. The new code takes
  at most a tenth longer than the old for each command, by elapsed time.
- The handoff names the tests that cover each row, gives the times of ruling 6, and
  lists any place where the old code's behavior was unclear.

## Task review

Review `my3p798i-qxks6p` (2026-12-25) had seven findings. F1: ruling 6 names the rows
to time. F2: ruling 8 goes section by section. F3: ruling 9 keeps `undefined` for
absent evidence. F4, F5, F6 and F7: "Tests". The reviewer ran the setup-only game and
the two refused texts on the present code, and got the results given here.
