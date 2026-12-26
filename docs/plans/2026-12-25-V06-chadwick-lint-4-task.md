# V06: lint the checker's tools as production code, part 4

Task kind: a refactor with no change in behavior, and one addition to
`bun run check`. Source: the checkpoint in `docs/backlog.md` and "Left by V05" there.
Parts 1 to 3 were V03 (`a5ca54e`), V04 (`58527a4`) and V05 (`7afb8ec`). This is the
last part. The owner approved the addition to `bun run check` on 2026-12-25.

## Task

`eslint.config.js` still names four files of `tools/chadwick/` in `testFiles`: `game`,
`play`, `problem` and `replay`. With the names gone, ESLint has 86 reports there. The
files change three values in place while a game is checked:

- the replay, a class whose events, state and original plays grow with each record;
- the pitch cursor, which remembers the open plate appearance's pitches;
- the game's tally, a `Counts` record that every function adds to.

After this task each step takes the replay and the cursor and returns the next ones
with what it counted.

`bun run check` can pass on a tree that CI refuses, because only `bun run engine`
type-checks with `tsconfig.engine.json`. V05's first tree did that. This task adds that
type check, which takes about three seconds, to `bun run check`.

## Input domain

The Retrosheet event files, `cwevent` output and worked examples that these programs
read today. A malformed file keeps the result it has today, with the same named
failure and the same counts. Arrays with holes are not inputs, and neither is a column
that holds the name of an inherited JavaScript property.

## Rulings

Ruling 1's second part is the owner's. The rest are the coordinator's. All are settled.

1. **The configuration.** `testFiles` in `eslint.config.js` keeps only
   `test/**/*.ts`. In `package.json`, `check` runs
   `tsc --noEmit -p tsconfig.engine.json` right after its present `tsc --noEmit`.
   Nothing else in either file changes, and no tsconfig does.
2. **No change in behavior.** Every function gives equal values, refusals and counts
   for the inputs above. Both reports and the exported files keep their bytes, apart
   from the elapsed time.
3. **Pure code, and no renamed mutation.** Do not move a change into a
   `MutableHashMap`, a `MutableList`, a `Ref`, a class field or a callback.
4. **The replay.** `Replay` becomes read-only data with functions beside it: apply an
   event, preview an event, fold, and list the ledger. Applying an event gives the next
   replay or a refusal, and leaves the replay it was given as it was. Applying clears
   the folded game, and a fold that is refused leaves it absent. The original plays are
   still found by the event's index.
5. **What a step returns.** `applyPitches` and `applyPlay` return the replay, the
   cursor, the tally and the problem, if there is one. The problem stands beside the
   other three, since a refused step still has events applied, counts made and
   sometimes a state to report. `checkRecord` in `game.ts` works the same way.
6. **Partway through.** When a pitch is refused, the pitches before it stay in the
   replay, and the result's state and the fold see them. The same goes for a record that
   gives several events. The counts of the whole new pitch text are made before any of
   its pitches is applied.
7. **The state reported.** When the count differs, the result reports the state whose
   count was compared. That can be the state before the last pitch of an earlier line,
   and not the replay's. For any other problem it reports the replay's state.
8. **The cursor.** After a plate appearance or a half inning ends, the pitch text and
   both pitch states are cleared and the credit examples are kept. A foul-fly error
   clears nothing: the text and both states are those after its own pitches. A row with
   no pitch text leaves the cursor's text as it was, and so does a problem with the
   pitches. When the pitches are applied and the play is then refused, the cursor
   returned has the new text and states.
9. **The preview.** `translate` previews events on the replay as it is after the row's
   pitches and before its play.
10. **One game.** Before anything else, the `info`, `version`, `data`, `badj` and `padj`
    records of the whole game are counted, and those counts stand whatever the result
    is. Then records are checked in order up to the first problem, and this second pass
    counts and applies nothing after it. A record's counts join the game's tally even when that
    record stops the game, and a play's line of readings is written too. The kind of the
    problem is counted next, and a refused fold after it. The tally that decides
    `agreesWithInferredOrder` is the whole game's.
11. **Rows.** Only a matched play takes a row. When a record without a row stops the
    game, the result shows the next row and counts it as not examined, as today.
12. **The replay for the export.** The `observe` callbacks of `checkGame` and
    `checkFile` go. `checkGame` returns the result and, when its records were checked,
    the replay after the fold. `checkFile` still returns the results alone, for the
    report and the tests that read it, and a function beside it returns both for
    `export-file.ts`. There the replays are still found by game identifier, and of
    two games with one identifier the last replay returned wins. A later game that is
    refused before its records are checked returns none, so the earlier replay stays. A
    game whose records were checked returns its replay even when it has a problem. The mutable map there goes too. A run
    of `chadwick:check` must not keep the replays of games already checked.
13. **The tally.** `Counts`, `count` and `addCounts` are deleted from `problem.ts`, which
    keeps `Untranslated`. Code and tests use `tally.ts`.
14. **Speed.** A replay copies its list of events for each event applied, which is
    fine for a game of a few hundred. Do not copy a whole season's list for each game.
15. **Reading rules.** `readable-functional-code` applies to the lines this task adds
    or changes. Imports come first in a file. A file stays under 250 lines, and
    `game.ts` may be split if it needs it.

## Tests

The coordinator ran the inputs of rows 1 to 3, 5, 6 and 8 to 10 on `dc6560e` and got
the results given here. Rows 1 to 3 start at the game's first plate appearance. "The
handwritten game" is the one in `hand-game.ts`.

| | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | `applyPitches` with `BBBBB` is `stepRefused:PitchAfterPlateAppearanceEnded` with four events applied, a state of four balls, an unchanged pitch text, and `read:pitchExtension` 1 and `read:pitchItem:B` 5. A game stopped this way folds the pitches applied, and `derived` has four balls | a refusal that returns the replay from before the line, or counts only the pitches applied |
| 2 | `applyPitches` with `BC` and no row, then `BC` again with a row of `EVENT_CD` `2` and `COUNT_TX` `00`, is `differs:count`. The state reported has a count of 1-0. The replay's has 1-1. `checkGame` gives the first of these as `derived` for a game with an `NP` line and then such a play | the replay's state reported for every problem |
| 3 | `applyPitches` with `BCX` and a row of `EVENT_CD` `2` and `COUNT_TX` `00` is `differs:count` with two events applied. The state reported is the replay's, one ball and one strike | the count compared after the last pitch, or before the first |
| 4 | An event applied or previewed leaves the earlier replay as it was in every field. So does a fold. The replay used has a folded game and an original play, and the next replay has no folded game. A step leaves the earlier cursor as it was | a value changed in place |
| 5 | A game stopped at a play that is refused after readings are counted has that play's exact line in `uses`, its counts, and the kind counted once. A reading that only a later record would give is absent. Give the line in full: its names keep the order they were first counted | the last record's counts lost, its line lost or reordered, or the walk going on |
| 6 | In the handwritten game with `sub,nobody`, `info,afterstop,yes` and `data,er,x,1` put after the first `8`, the result is `recordNotRead:eventDecode` with event 3, line 27, text `sub,nobody` and `unexamined` 29. `skip:info:afterstop` and `skip:data` are 1 each | the row before it, a count one lower, or header records after the stop left out |
| 7 | A game with an inferred crossing order in an early play and none in its last play is `agreesWithInferredOrder` | only the last record's tally read |
| 8 | Each case starts with a credit example already on the cursor, which stays. An out on `BCX` after `BC`, and a third out on a runner play with text `B`, each leave no pitch text and neither pitch state. `FLE3` with `BCF` after `BC` leaves the text `BCF` and states of 1-1 and 1-2. A row of `EVENT_CD` `99` with `B` is `rowNotTranslated:eventCode:99` with one event applied, the text `B` and states of 0-0 and 1-0 | a new cursor made each time, one never cleared, or the row's own pitches lost |
| 9 | Through `applyPlay`, with a runner on first and no outs, `DI.1-3(WP)` with `EVENT_CD` `5`, `PITCH_SEQ_TX` `B`, `COUNT_TX` `10`, `RUN1_DEST_ID` `3` and `WP_FL` `T` counts `read:advanceCause:WP` | a preview on the replay from before the row's pitches, which counts `advanceCauseKept` |
| 10 | For the handwritten game, `checkGame` returns a replay with the folded game, 35 events, and original plays at the indexes 3 to 33 and no others, each with its own record and row | plays keyed by row number, pitches given an original, or the replay from before the fold |
| 11 | In a copy, `export-report.ts` exports `reportJson` again and `credit-check.ts` imports it from there, as in V05's first tree. `bun run check` then fails and names `export-io.ts`. The copy without that change passes. The copy is deleted afterwards | a check that runs the type check and drops its exit status |
| 12 | A refused fold adds `fold:` and its detail to the tally. It leaves an earlier problem's kind as it is and turns an agreement into `stepRefused:` and the detail. Test the extracted step if no game shows it | the fold's refusal hiding the first problem, or an agreement kept |
| 13 | Of two games in one file with one identifier, the export finds the later one's replay, and the earlier one's when the later is refused for its rows | the first replay kept, or the lookup emptied by the refused game |

Row 11 needs evidence in the handoff and not a test. For the others, an existing test
counts for a row if the handoff names it and shows that it fails with the
counterexample. Many existing tests pass a replay, a cursor and a `Counts` record and
read them afterwards. They may change how they get those values, including through
`withRunners` in `text-fixtures.ts`. They keep every expected value, and a test that
asserts a full tally with `toEqual` still does. For every test whose way of
getting its values changes, directly or through a shared helper, the handoff gives a
fault put into the checker's code that makes an assertion in it fail. One fault may
serve many tests. The faults are taken out again. If a copy or a file cannot be deleted,
the handoff lists it.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4` and `readable-functional-code`
  first.
- Run `bun run check`, `bun run test` and `bun run engine` directly, exactly as
  written.
- Do not use shell here-documents: Codex's sandbox refuses them in zsh.
- Change the four files; `report.ts`, `export-file.ts`, `export-check.ts`,
  `result.ts`, `tally.ts`, `translate.ts` and `advance-causes.ts` where rulings 4 to 13
  need it; a new file split from `game.ts`; `eslint.config.js` and `package.json` as
  ruling 1 says; and tests in `test/chadwick/`. Raise the minimums of the checker's scans
  in `test/docs/` to the counts they report. If a count is now below its minimum, leave
  the minimum, stop and report both numbers. Leave everything else. The coordinator
  updates AGENTS.md and the backlog.
- No lint exemption, cast, non-null assertion or lint comment.
- Each new test takes at most 1,250 ms alone.

## Done when

- `bun run check`, `bun run test` and `bun run engine` pass.
- The coordinator's check, which the implementer cannot run: the old and the new code
  each run in a copy of the repository with its own `data/`, side by side.
  `bun run chadwick:check` and `bun run chadwick:export` give the reports saved in
  `~/Desktop/fourth-out-checks/runs/V03/before/`, apart from the elapsed time, and
  the 343 files under `data/export/` keep their SHA-256 digests. The new code takes
  at most a tenth longer than the old for each command, by elapsed time.
- The handoff names the tests that cover each row and lists any place where the old
  code's behavior was unclear.

## Task review

Review `my4k0b8w-c78fgb` (2026-12-26) had nine findings. F1 and F2: rulings 10 and 8 were
wrong about today's code and are corrected. F3: ruling 12. F4, F5 and F6: rows 8, 9 and
10. F7: rows 1, 5, 12 and 13. F8: the paragraph after the table. F9: "Rules". The
coordinator ran the reviewer's inputs on `dc6560e` and got the results given here. No
record that is not a play gives more than one event today, so ruling 6 needs no test of
that case.
