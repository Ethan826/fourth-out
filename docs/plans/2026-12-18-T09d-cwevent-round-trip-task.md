# T09d: the `cwevent` round trip over the real games

Task kind: a local check against real data, extending `tools/chadwick`, with no
change to `src/`. Spec: section 11.4 of
`docs/plans/2026-12-13-event-model-design.md` (the check over exported files),
section 11.5 (the promises), T09c's task for what the export writes, and
`docs/references/chadwick-0.12.0.md` for what `cwevent` writes. Where a ruling
below differs from the design, the ruling wins.

## Task

T08a and T08a2 replay the real games of 2010 to 2019 and 2023 from `cwevent`'s
columns; at T08a2's landing, 24,454 of 26,727 games agreed with Chadwick at
every play. T09c
built `projectForExport` and T09a `encodeEventFile`, but no exported file has
been read by another program. This task exports every agreeing game, runs
`cwevent` over the exported files, and compares what `cwevent` reads with two
things: fourth-out's own replay at each play (section 11.4), and `cwevent`'s row
for the same play in the original file. The report gives every game a result,
with counts and examples. Differences are findings for the coordinator and the
owner; this task does not fix the export or the rules.

## What changes in the approved design

1. **A second comparison, against the original file.** Section 11.4 compares
   `cwevent`'s reading of the exported file with the replay. This task also
   compares it with `cwevent`'s row for the same play in the original file, which
   is what the owner's ruling of 2026-12-18 asks a round trip to keep ("We should
   not ship code that would round trip in a way that makes the corpus of
   Retrosheet files invalid").
2. **Section 15's open point 6, how records match rows:** a `play` line that is
   not `NP` gets one row, as the reference says, and nothing else does (ruling 4).
3. **The design's open question 7 is settled as (a).** The coordinator ran
   `cwevent` on a real walk-off (`ANA202309070`) edited to list a crossing after
   the winning run: it counted the run (`EVENT_RUNS_CT` 2, not 1). Across the
   1,559 walk-offs of 2010 to 2023 that are not home runs, no line lists such a
   crossing. The owner's answer was (c) only if Retrosheet's tools do not count
   the run, so the export keeps writing none, as T09c does. The coordinator
   records this in the design at landing.
4. **Incomplete exports are checked too.** Section 11.4 runs the check over a
   file written from an `exportComplete` result. Promise 1 covers every record
   an incomplete export writes as well, so this task compares those records,
   with one named rule for the end flag of a file that stops early (rulings 8
   and 9).

## The properties to build to

1. **The check decides nothing.** Export, encoding and replay are `src/`'s. The
   tool only runs them, writes files, reads `cwevent`'s rows and compares.
2. **Nothing is hidden.** Every game of the seasons ends in the report with one
   result, and every left-out event, refusal and named difference is counted.
3. **A difference points at its play.** Each example gives the game, both
   `EVENT_ID`s, both lines (the original and the exported), the record's
   `sources`, and the values compared.

## Input domain

The same files T08a reads: Retrosheet's regular-season event files for 2010 to
2019 and 2023, `cwevent` 0.12.0, and the CSVs `bun run chadwick` writes. A game
whose T08a result is not `agrees` or `agreesWithInferredOrder` is not exported:
it is counted under its T08a result and nothing more. Anything this tool cannot
read or write is a named result for that game and never stops the run.

## Rulings

All are the coordinator's, settled, unless marked.

1. **Where it lives.** New modules under `tools/chadwick/`, under the lint, type
   and doc gates that already cover it, with tests under `test/chadwick/`. A
   package script `bun run chadwick:export` reads `data/retrosheet/` and
   `data/cwevent/` as `bun run chadwick` leaves them; `tools/chadwick/run.sh` is
   unchanged. Neither is part of `verify` or CI. Add `data/export/` and
   `data/export-cwevent/` to `.gitignore`, beside `data/cwevent/`.
2. **The games, and which to export.** The inventory is every game of every
   event file of the eleven seasons in `data/retrosheet/`, whatever CSVs exist.
   `chadwick:export` runs the current checker (`checkFile`) in process on each
   original file and its CSV; the cohort is what that run gives today, since
   T06f has changed acceptance since T08a2's 24,454 (`data/cwevent/report.md` is
   older still and is not read). For a game it replays to `agrees` or
   `agreesWithInferredOrder`, fold the checker's ledger and project the
   effective game. Expose the ledger, or the folded game, from `Replay` and
   `checkGame` without changing what they return to their existing callers.
   The header comes from the original file: `id`, `info,date` (`yyyy/mm/dd`) and
   `info,number`; a game whose header does not decode as `ExportHeader` is
   `headerNotRead`. Keep, for each play event the checker applied, the original
   row and file line it came from, so ruling 4 can pair rows.
3. **The files.** At the start of a run, delete `data/export/` and
   `data/export-cwevent/`, so no earlier output is read. Encode each game with
   `encodeEventFile`; a refusal is `encodeRefused` with its tag and record
   index. Write a season's exported games into `data/export/<year>/` under the
   original file names, games in their original order, with a copy of that
   season's `TEAM<year>`, which `cwevent` needs: without it, `cwevent` writes an
   empty CSV. Run `cwevent -n -y <year> -f 0-96 -x 0-66` there into
   `data/export-cwevent/`. Write nothing outside `data/`.
4. **Pairing.** In each exported game, the `play` lines that are not `NP` are
   paired in order with the exported rows. The counts must match, each row's
   `GAME_ID` must be the game's, and its `EVENT_ID` must be one more than the
   last, from 1, else `rowsDoNotMatch`. Each such line's last source is a play
   event, which ruling 2 pairs with its original row.
5. **Compared with the replay** (section 11.4), at each exported row, in this
   order:
   - Before the play: T08a's before fields (`beforeFields` in
     `tools/chadwick/compare.ts`) on the replay's state before the line's play
     event.
   - The count, when `COUNT_TX` is not `??`, at T09c's checkpoint (its ruling
     8): a batter play before the field's last pitch, which may have been
     written in an earlier line, or before the play when the field has no pitch;
     a runner play before the line's last held pitch, or before the play when
     the line has none; a signaled walk three balls with the strikes at the
     award. A known `COUNT_TX` where the replay's count is unknown is a
     difference.
   - After the play, as section 11.4 asks: the outs (`OUTS_CT` plus
     `EVENT_OUTS_CT`), the batting team's score (before plus `EVENT_RUNS_CT`),
     and the runner on each base (from `BAT_DEST_ID` and `RUN1_DEST_ID` to
     `RUN3_DEST_ID`: 1 to 3 that base, 4 to 6 scored, 0 out), against the
     replay's state after the play event. When the play ends the half or the
     game, only the outs and the score are compared.
   - After the last row of a complete export: `finalFields`.
6. **Compared with the original row,** for the same play, in this order:
   `INN_CT`, `BAT_HOME_ID`, `OUTS_CT`, `AWAY_SCORE_CT`, `HOME_SCORE_CT`,
   `BASE1_RUN_ID` to `BASE3_RUN_ID`, `BAT_ID`, `PIT_ID`, `POS2_FLD_ID`,
   `COUNT_TX`, `EVENT_CD`, `BAT_DEST_ID`, `RUN1_DEST_ID` to `RUN3_DEST_ID`,
   `EVENT_OUTS_CT`, `EVENT_RUNS_CT`, `GAME_END_FL`. Fielding credits, `EVENT_TX`
   and `PITCH_SEQ_TX` are not compared; T08a's checker leaves credits empty.
7. **Every row, every field.** Both comparisons run over every paired row and
   every field, after a game's result is known. Each differing field at each
   row is one occurrence of its kind (`replay:<field>` or
   `original:<column>`). A game's result is its first occurrence in file
   order, the replay's before the original's at the same row. The report gives
   both: games by result, and occurrences by kind.
8. **Named differences.** An occurrence is allowed only under a rule this task
   names, and each use is counted. There are two:
   - `runnerPlayCountAfterPitch`: an original runner-play row whose
     `COUNT_TX` is the count after its last pitch, where the export writes the
     count before it (T09c, change 4; 402 rows in 2023).
   - `truncatedEnd`: in an incomplete export, `GAME_END_FL` on its last written
     row, which `cwevent` sets because the file ends there.
   Any other occurrence counts against the game. The implementer may not add a
   rule; the handoff lists each kind found, with counts and three examples, for
   the coordinator to rule on.
9. **Incomplete exports.** A projection that is `exportIncomplete` has its
   written records compared under rulings 5 to 8, except `finalFields`, which
   a file that stops early cannot meet. Its result is `agreesIncomplete` with
   the reason of its first `leftOut` entry when nothing counts against it, or
   `incompleteNothingWritten` when it has no paired row. The report counts every
   `leftOut` entry across all games, complete exports included, by reason and
   by event kind.
10. **Failures outside a game.** An original file that cannot be read, a
    missing or unreadable original CSV, a season whose `TEAM<year>` cannot be
    copied, an exported file that cannot be written, and a `cwevent` run that
    exits other than 0 or leaves its CSV missing are each a file-level result, named by
    kind, that lists the file. The games of that file then take that result.
    A file-level failure never stops the run.
11. **The result of a game,** the first that applies: a file-level result; its
    checker result when that is not an agreement; `headerNotRead`;
    `projectionRefused` with its tag; `encodeRefused`; `rowsDoNotMatch`; the
    first occurrence under ruling 7 that no rule allows (`differsFromReplay` or
    `differsFromOriginal`, with its field); `incompleteNothingWritten`;
    `agreesIncomplete`; `agrees`. The report gives each with its count, its share
    of all games in the inventory and up to five examples, as T08a's does. Each
    example gives the game, both `EVENT_ID`s, both lines, the record's
    `sources`, and the values compared.
12. **Synthetic files** (section 11.4 asks for both). `chadwick:export` also
    exports, as a season of its own under `data/export/synthetic/` with a
    `TEAM` file it writes, section 13.1's game, section 13.6's extra innings,
    and section 13.9's O on its prefix (an incomplete export), built from the
    fixtures in `test/support/worked/`. These are compared with the replay
    (ruling 5) only, since they have no original, and reported in their own
    section.
13. **The report,** `data/export-cwevent/report.md`: at its head, what is
    checked and what is not (credits, event text, the games not exported);
    then Chadwick's version, the seasons, and Retrosheet's notice.
14. **Who runs the corpus.** The implementer runs `bun run chadwick:export`
    over the data already in the worktree. If the sandbox refuses `cwevent` or
    the writes under `data/`, say so in the handoff and leave the run to the
    coordinator; do not work around it. The coordinator runs `bun run chadwick`
    and then `bun run chadwick:export` over every season at each check.
15. **Speed.** `bun run chadwick:export` over every season takes under twenty
    minutes on the coordinator's machine.

## Tests

`cwevent` is not available to the tests; they cover the pure parts with
synthetic data in the fixtures' style (`test/chadwick/fixtures.ts`), and
ruling 12 covers the run itself.

| Fact | Counterexample that would pass without it |
| --- | --- |
| The header is read from `id`, `info,date` and `info,number`; a missing date, a date that does not exist, a missing number and a number of 3 are each `headerNotRead` | a header made up when the file has none |
| Pairing skips `NP` lines. These are each `rowsDoNotMatch`: an extra row, a missing row, a row of another game, a repeated `EVENT_ID`, a skipped one, a reordered one | rows paired by position alone |
| Each play event is paired with its original row and file line, asserted exactly, after an `NP` line and a substitution | the original rows paired by exported line count |
| A row that differs from the replay in outs is `differsFromReplay` with `outs`; one that differs from the original in `RUN2_DEST_ID` only is `differsFromOriginal` with that column; one table-driven case for each column of ruling 6 | one comparison standing in for the other, or a column left out |
| After the play: a row whose destinations leave a runner on second where the replay has him on third differs; a third-out play compares only outs and score; a final-score difference is caught by `finalFields` | the after-play state unchecked |
| Counts: a runner play compared before a pitch that changed the count; a signaled walk awarded at 1-1 compared at 3-1; a batter play whose last pitch was written on an earlier `NP` line; a known `COUNT_TX` with an unknown replay count, a difference | T08a's checkpoints reused, or an unknown count skipped |
| `runnerPlayCountAfterPitch` allows an original runner-play count after its last pitch, counted; it does not allow an unrelated count difference, a batter play, a runner play with no new pitch, or an unknown count | the rule excusing any count difference |
| An incomplete export with a written row mutated to differ is `differsFrom...`, not `agreesIncomplete`; with nothing differing it is `agreesIncomplete` with its first reason, its last row's `GAME_END_FL` counted under `truncatedEnd`; with no paired row it is `incompleteNothingWritten` | an incomplete export skipped, or its end flag counted against it |
| One game with an original difference at an earlier row and a replay difference at a later one gives the original's result; both occurrences are counted, and so are two named-rule uses after the first difference | results or counts taken from the first difference only |
| A game refused by the checker never reaches projection; a projection or encoding refusal is reported with its tag and the encoder's record index | a refused game exported anyway |
| File-level failures: a missing CSV, a malformed CSV row, and a failed `cwevent` run, each followed by a file that checks normally; a run started after a failed one never reads the failed run's CSV | one failure hiding the rest, or a stale CSV read |
| `leftOut` counts by reason and event kind, with two reasons in one game and an omission in a complete export | omissions counted only for incomplete exports |
| The report: every game of the inventory appears in exactly one result, shares are of the whole inventory, the `leftOut` counts add up to the entries, and each example has ruling 11's evidence | a game dropped from the report |

Before the handoff, run `bun run chadwick:export` as ruling 14 says, and put in
the handoff: the counts of each result, the occurrence counts, the `leftOut`
counts, the synthetic section, the time, and each unnamed occurrence kind with
three examples.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Add modules under `tools/chadwick/`, tests under `test/chadwick/`, the
  package script and the two `.gitignore` lines.
  Change nothing in `src/`. Change T08a's existing modules only to keep the row
  of each applied play event and expose the ledger (ruling 2), and to export
  what the new modules need; `checkGame`, `checkFile`, `applyPlay` and
  `finalFields` keep their contracts, and T08a's tests pass unchanged. Raise
  the minimums for `tools/chadwick` in `test/docs/tsdoc.test.ts`,
  `test/docs/tsdoc-properties.test.ts` and `test/docs/tagged-error-fields.test.ts`.
  Add any Node call the tool needs to `tools/chadwick/node.d.ts` (or
  `test/support/node.d.ts` for a test), one reviewed line at a time.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`. Commit nothing from `data/`.

## Done when

- The tests above pass. `bun run check` and `bun run test` pass. The coordinator
  runs `bun run engine` and both scripts.
- The handoff has the run's counts and examples as ruling 11 and the Tests
  section ask.

## Task review

Codex reviewed this task on 2026-12-18 (`mxtjdid4-4x3kk2`), with ten findings,
all accepted. F1 became ruling 14, F2 ruling 2's cohort, F3 rulings 8 and 9,
F4 ruling 5's after-play fields, F5 its count rules, F6 ruling 10, F7 ruling 7,
F8 ruling 12, F9 the tests, and F10 the gates and contracts under "Rules". The
review left two points to the owner, the incomplete exports (F3) and the
after-play comparison (F4). The coordinator settled both from the design:
section 11.4 already asks for the state "before the play and after it", and
comparing the records an incomplete export wrote is the stricter option, with
the one end flag a file that stops early must have named as a rule.
