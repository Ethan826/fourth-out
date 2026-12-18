# T09d: the `cwevent` round trip over the real games

Task kind: a local check against real data, extending `tools/chadwick`, with no
change to `src/`. Spec: section 11.4 of
`docs/plans/2026-12-13-event-model-design.md` (the check over exported files),
section 11.5 (the promises), T09c's task for what the export writes, and
`docs/references/chadwick-0.12.0.md` for what `cwevent` writes. Where a ruling
below differs from the design, the ruling wins.

## Task

T08a and T08a2 replay the real games of 2010 to 2019 and 2023 from `cwevent`'s
columns, and 24,454 of 26,727 games agree with Chadwick at every play. T09c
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
   package script `bun run chadwick:export` runs after `bun run chadwick` and
   reads its output; `tools/chadwick/run.sh` is unchanged. Neither is part of
   `verify` or CI. Add `data/export/` and `data/export-cwevent/` to
   `.gitignore`, beside `data/cwevent/`.
2. **The game to export.** For a game T08a's checker replays to `agrees` or
   `agreesWithInferredOrder`, fold its ledger (`Replay` in
   `tools/chadwick/replay.ts` already builds it) and project the effective game.
   The header comes from the original file: `id`, `info,date` (`yyyy/mm/dd`) and
   `info,number`. A game whose header does not decode as `ExportHeader` is
   `headerNotRead`. Keep, for each play event the checker applied, the original
   row it came from, so ruling 4 can pair rows.
3. **The files.** Encode each game with `encodeEventFile`; a refusal is
   `encodeRefused` with its tag and record index. Write a season's exported games
   into `data/export/<year>/` under the original file names, games in their
   original order, with a copy of that season's `TEAM<year>`, which `cwevent`
   needs: without it, `cwevent` writes an empty CSV. Run `cwevent -n -y <year> -f 0-96
   -x 0-66` there into `data/export-cwevent/`. Write nothing else, and nothing
   outside `data/`.
4. **Pairing.** In each exported game, the `play` lines that are not `NP` are
   paired in order with the exported rows; the counts must match, and each row's
   `GAME_ID` and `EVENT_ID` must follow, else `rowsDoNotMatch`. Each such line's
   last source is a play event, which ruling 2 pairs with its original row.
5. **Compared with the replay** (section 11.4), at each exported row, in this
   order: T08a's before fields (`tools/chadwick/compare.ts`, `beforeFields`) on
   the replay's state before the line's play event, then the count at T09c's
   checkpoint (its ruling 8: a batter play before the field's last pitch, a
   runner play before the line's last held pitch, a signaled walk three balls
   and the strikes at the award), only when `COUNT_TX` is not `??`. After the
   last row, `finalFields`. The first difference is `differsFromReplay` with the
   field.
6. **Compared with the original row,** for the same play, in this order:
   `INN_CT`, `BAT_HOME_ID`, `OUTS_CT`, `AWAY_SCORE_CT`, `HOME_SCORE_CT`,
   `BASE1_RUN_ID` to `BASE3_RUN_ID`, `BAT_ID`, `PIT_ID`, `POS2_FLD_ID`,
   `COUNT_TX`, `EVENT_CD`, `BAT_DEST_ID`, `RUN1_DEST_ID` to `RUN3_DEST_ID`,
   `EVENT_OUTS_CT`, `EVENT_RUNS_CT`, `GAME_END_FL`. The first difference is
   `differsFromOriginal` with the column. Fielding credits, `EVENT_TX` and
   `PITCH_SEQ_TX` are not compared; T08a's checker leaves credits empty.
7. **Named differences.** A difference is allowed only under a rule this task
   names, counted wherever it applies. There is one: `runnerPlayCountAfterPitch`,
   an original runner-play row whose `COUNT_TX` is the count after its last pitch
   where the export writes the count before it (T09c, change 4; 402 rows in 2023).
   Any other difference is a result. The implementer may not add a rule; the handoff
   lists each kind found, with counts and three examples, for the coordinator to
   rule on.
8. **Incomplete exports.** A projection that is `exportIncomplete` still has its
   written records compared under rulings 5 and 6. Its result is
   `agreesIncomplete` with the reason of its first `leftOut` entry when nothing
   differs. The report also counts every `leftOut` entry across all games by
   reason and by event kind.
9. **The result of a game,** the first that applies: its T08a result when that is
   not an agreement; `headerNotRead`; `projectionRefused` with its tag;
   `encodeRefused`; `rowsDoNotMatch`; `differsFromReplay`; `differsFromOriginal`;
   `agreesIncomplete`; `agrees`. The report gives each with its count, its share
   of games and up to five examples, as T08a's does.
10. **The report,** `data/export-cwevent/report.md`: at its head, what is
    checked and what is not (credits, event text, the T08a games not exported);
    then Chadwick's version, the seasons, and Retrosheet's notice.
11. **Speed.** `bun run chadwick:export` over every season takes under twenty
    minutes on the coordinator's machine. The handoff gives the time.

## Tests

`cwevent` is not available to the tests; they cover the pure parts with
synthetic data in the fixtures' style (`test/chadwick/fixtures.ts`).

| Fact | Counterexample that would pass without it |
| --- | --- |
| The header is read from `id`, `info,date` and `info,number`; a missing date or a number of 3 is `headerNotRead` | a header made up when the file has none |
| Pairing skips `NP` lines and checks `GAME_ID` and `EVENT_ID`; one extra row, one missing row and a row of another game are each `rowsDoNotMatch` | rows paired by position alone |
| Each play event is paired with the original row it came from, including after an `NP` line and a substitution | the original rows paired by exported line count |
| A synthetic exported row that differs from the replay in outs is `differsFromReplay` with `outs`; one that differs from the original in `RUN2_DEST_ID` only is `differsFromOriginal` with that column | one comparison standing in for the other |
| The count at T09c's checkpoints: a runner play's row compared before its last pitch, a signaled walk's at three balls | T08a's checkpoints reused |
| `runnerPlayCountAfterPitch` applies only to a runner-play row whose original count is the count after the last pitch, and is counted | the rule excusing any count difference |
| An incomplete projection's written records are compared, and its result is `agreesIncomplete` with its first reason | an incomplete export skipped |
| The result order of ruling 9 on one game that has two of them | a later result reported first |
| The report lists every result kind with counts and the notice | a kind dropped from the report |

Before the handoff, run `bun run chadwick` and then `bun run chadwick:export`
over every season, and put in the handoff: the counts of each result, the
`leftOut` counts, the time, and each unnamed difference kind with three
examples.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Add modules under `tools/chadwick/`, tests under `test/chadwick/`, the
  package script and the two `.gitignore` lines. Raise the gates' minimums for `tools/chadwick` as T08a set them.
  Change nothing in `src/`, and change T08a's existing modules only to keep the
  row of each applied play event (ruling 2) and to export what the new modules
  need.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`. Commit nothing from `data/`.

## Done when

- The tests above pass. `bun run check` and `bun run test` pass. The coordinator
  runs `bun run engine` and both scripts.
- The handoff has the run's counts and examples as ruling 11 and the Tests
  section ask.
