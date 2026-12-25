# V03: lint the checker's tools as production code, part 1

Task kind: a refactor with no change in behavior. Source: "Follow-up: bare identity
values" in `docs/backlog.md`.

## Task

`eslint.config.js` lists `tools/chadwick/**` in `testFiles`, so the rules on
identity values, string concatenation, loops, mutation and array access skip the
programs that check this project against Chadwick. With that entry gone, ESLint has
442 reports in 30 files (measured on `6ab749c`).

The work is two tasks. This one fixes 166 reports in 18 files. Most are one-line
replacements. The next task takes the other twelve files, with 276 reports, where
values are changed in place and passed between modules.

| Here | Left for the next task |
| --- | --- |
| `advance-causes`, `columns`, `compare`, `credit-oracle`, `credit-placement`, `event-text`, `export-check`, `export-compare`, `export-file`, `export-input`, `export-io`, `export-main`, `export-run`, `export-types`, `main`, `records`, `result`, `translate` | `credit-check`, `credit-text`, `export-pair`, `export-report`, `game`, `input`, `outcomes`, `pitches`, `play`, `problem`, `replay`, `report` |

## Input domain

The Retrosheet event files, `cwevent` output and worked examples that these programs
read today. A malformed file keeps the result it has today, with the same named
failure. Arrays with holes are not inputs.

## Rulings

All are the coordinator's, settled.

1. **The configuration.** In `eslint.config.js`, `testFiles` lists `test/**/*.ts` and
   the twelve files of the right-hand column by name, and the glob for
   `tools/chadwick` goes. A new file in `tools/chadwick/` is then held to the rules.
   The next task removes the twelve names. Nothing else in the file changes. The
   owner approved the twelve names on 2026-12-25: they narrow an exemption that
   covers all thirty files today. No other exemption is allowed.
2. **No change in behavior.** Every exported function gives equal results for the
   inputs above, in the same order. The reports and the exported files keep their
   bytes, apart from the elapsed time. Existing tests stay as they are.
3. **Interfaces with the twelve files.** Those files are not edited. A function they
   call keeps its parameters and its result type. `count` and `addCounts` in
   `problem.ts` still change the tally they are given, and calling them is allowed
   here.
4. **Side effects keep their order.** In `export-run.ts`, each season copies its TEAM
   file, then checks its files in order, then reports progress, before the next
   season starts. In `export-main.ts`, a failure is printed and the program exits 1
   through `exit` from `node:process`, which `tools/timing/node.d.ts` declares. The
   report is still not written when the run itself fails.
5. **First refusal wins.** In `credit-placement.ts`, `placedRunners` and
   `placedParts` return the refusal of the first origin or part that has one, in
   today's order. Use `Result.all` or a search over the same order.
6. **The key of a reference.** `sourceKey` in `export-types.ts` still gives different
   text for different references. Its text may change, since it is only compared.
   Device names can hold any character, so joining the pieces with a separator is
   wrong.
7. **First elements.** `array[0]` becomes `Arr.head`. Where an absent element gave
   `undefined` and the code compared it with a string, the absent case keeps the
   branch it takes today. Where it reached a message, the message keeps its text:
   a record with no first field is still `recordNotRead:record:undefined`.
8. **A default the lint misses.** `checkExport` in `export-check.ts` has the default
   `offset = 0`, the start of a sum. Take it from `Number.ReducerSum.initialValue`.
   `pairPlays` in `export-pair.ts` has the same default and is left for the next
   task.
9. **Reading rules.** `readable-functional-code` applies to the lines this task adds
   or changes. Leave other code as it is, even in the same file. A file stays under
   250 lines.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| `sourceKey` gives different text for two references that differ only in entry counter, entry device, version counter, version device or item, and for the pairs (1, `a,1`, 2, `b`, 0) and (1, `a`, 1, `2,b`, 0) | a join with a separator |
| Two references built separately from the same five values give the same text | a key that depends on the object |
| `runExport` over two seasons of two files, given out of order, calls `team`, the sorted files and `progress`, one season after the other; the whole trace is asserted | all copies first, all progress last, or the order given |
| When `reset` fails, `runExport` fails with that failure and calls nothing else | the run going on |
| When one season's TEAM copy fails, its files are still checked and reported, its progress is given, and the next season runs | the run stopping, or the season skipped |
| A play whose refused runner outcome belongs to first, second, third or the batter alone is refused as `outcomePlacement` | an origin left out of the search |
| A play with only a first-base pickoff and no runner outcome gives `partPlacement` for `PO2(13)+PO1(13)` and `partOutcome` for `PO1(13)+PO2(13)` | the last refusal, or a fixed priority of reasons |
| An unterminated quoted comment in the handwritten game gives `recordNotRead:record:undefined` | an absent field read as an empty string |

Every refused origin gives the same reason, so no test can show the order of the
origins; the reviewer reads it in the code.

An existing test counts for a row if the handoff names it and shows that it fails
with the counterexample.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4` and `readable-functional-code`
  first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Do not use shell here-documents: Codex's sandbox refuses them in zsh.
- Change the eighteen files, `eslint.config.js`, `tools/chadwick/node.d.ts` where a
  declaration is no longer used, and tests in `test/chadwick/`. Raise a minimum in
  `test/docs/` if exports or properties are added. Leave everything else.
- No lint exemption, cast, non-null assertion or lint comment.

## Done when

- `bun run check` and `bun run test` pass.
- The coordinator's check, which the implementer cannot run: the old and the new code
  each run in a copy of the repository with its own `data/`, copied from the same
  Retrosheet files and `cwevent` output, side by side. `bun run chadwick:check` and
  `bun run chadwick:export` give the reports saved in
  `~/Desktop/fourth-out-checks/runs/V03/before/`, apart from the elapsed time, and
  the 343 files under `data/export/` keep the SHA-256 digests listed there. The new
  code takes at most a tenth longer than the old for each command, by elapsed time.
  With a reset that fails, `chadwick:export` prints the failure, exits 1 and writes
  no report.
- The handoff names the tests that cover each row, and any place where the old code's
  behavior was unclear.

## Task review

Review `my3izwh9-m2g242` (2026-12-25) had eight findings. F1 asked for nothing. F2:
the coordinator's check says how the runs are kept apart. F3: ruling 8. F4: ruling 1.
F5, F6, F7 and F8: "Tests", and ruling 7 for the message. The reviewer ran the parts
in both orders and the unterminated comment on the present code, and got the results
the table gives.
