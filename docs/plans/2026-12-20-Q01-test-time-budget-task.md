# Q01: slow tests keep their margin under load

Task kind: a change to tests and their support files, with no change to `src/`.
Source: "Found by T09f", item 1, in `docs/backlog.md`.

## Task

Tests on Vitest's default timeout of 5,000 ms fail when the machine is busy.
Three sessions reported a property test timing out while a corpus command ran
beside `bun run test` (T09f, T08a5, T08a6); each passed on a rerun. A check
that fails and then passes has failed.

Load causes it, on Bun 1.5.0 as on 1.4.5. The coordinator ran the suite three
times alone and three times as three concurrent runs (2026-12-20, 10 cores, Bun 1.5.0):

- Alone, every run passed. The slowest of the three runs gave each test below
  its time; every other test on the default timeout took under 1,125 ms.
- Three at once, every run failed with exactly one timeout: P16 in
  `test/features/export-properties.test.ts`, at 5,739, 5,494 and 6,609 ms.
  Under that load P16's other two tests took 3.6 to 4.3 s, and
  `test/docs/tsdoc.test.ts` 3.2 to 3.8 s.

| Test | File | Alone, slowest of three |
| --- | --- | --- |
| P16 (1 of 3) | `test/features/export-properties.test.ts:117` | 2,719 ms |
| P16 (3 of 3) | `test/features/export-properties.test.ts:123` | 2,066 ms |
| P16 (2 of 3) | `test/features/export-properties.test.ts:120` | 2,033 ms |
| P10 and both oracle checks through generated endings | `test/features/step-ending-properties.test.ts:53` | 1,766 ms |
| two crossings stated out of order, refused | `test/features/step-coverage-orders.test.ts:94` | 1,472 ms |
| finds every export documented, and scans at least T02's exports | `test/docs/tsdoc.test.ts` | 1,439 ms |
| each kind, the open one, an uncounted crossing, a foul-fly error | `test/features/step-coverage.test.ts` | 1,415 ms |

The deep-ledger tests (`test/features/deep.test.ts`, up to 2,442 ms) set their
own timeout of 120,000 ms and are outside this task.

Where P16's time goes: over 12 runs in one test, alone, generating the games
cost 524 ms, `projectForExport` 360 ms, and the three checks 286 ms. Each run
builds all eight games of `exportGames` (`test/support/export-games.ts:81-91`)
because each of P16's three tests asserts the whole coverage set
(`export-properties.test.ts:106-109`). `decisionGame` (`:42-57`) refolds and
remodels the whole ledger for every one of its 12 draws, so its cost grows
with the square of the script. The T09c landing split P16 into three tests of
four runs so each would fit "inside the default timeout under a full parallel
run" (`:113-114`); it fit alone, with no margin for load.

## Input domain

The seven tests in the table, the support files they call, and the machine
states the coordinator measured: the suite alone, and up to three concurrent
`bun run test` runs. Any other test, including one that crosses the budget in
the implementer's own measurement, is out of scope: list it in the handoff
with its time and leave it unchanged.

## Rulings

All are the coordinator's, settled.

1. **The budget.** Each test in the table, and each test that replaces one,
   takes at most 1,250 ms alone, a quarter of the 5,000 ms timeout, so a run
   slowed three times by load still passes. The coordinator measures it on the
   final tree as the slowest of three lone `bun run test:slow` runs.
2. **No weaker test.** No timeout is set or raised, here or in configuration.
   Each property keeps its arbitraries, its input sizes (28 commands, the
   script slices in `exportGames`, the seed range), and at least its present
   total of runs: P16 12, P10 18. Each fixed sweep keeps its scripts: the same
   first seeds, the same number of games and the same length. Every assertion
   stays, with its strength, on every input it checks today: P16's coverage set
   on each test's own runs, never pooled across tests; `checkRows` and
   `checkOracle` on every game of a sweep, so a search never stops early; each
   count or set a test compares. An assertion may move with the code it checks,
   and the handoff lists each move.
3. **How.** Cut the work inside the test: an incremental `decisionGame`, which
   stops refolding and remodeling the whole ledger for each draw; faster code in
   a support function or a scan. Moving work out of the measured test body (to
   module scope, a `describe` body, `beforeAll` or a shared file) is not a cut
   and is not allowed. A scan or parse may be shared only between tests of one
   file, and only inside a test body; the files under `test/docs/` stay
   separate, each with its minimum and its negative controls. Splitting runs
   across more tests is allowed only together with a cut, or where the handoff
   shows no cut is available.
4. **The reference.** A support function rewritten for speed keeps its old
   version beside it in `test/support/`, named as the reference, and a test
   asserts that both give equal results (`toEqual` on the whole value: for a
   game, its entries, head, setup and events) over fixed inputs. For
   `decisionGame` the fixed scripts must include an accepted command of each
   kind (`write`, `replace`, `remove`, `takeBack`) and one refused command, and
   the test asserts that they do. The comparison test fits the budget of
   ruling 1. Write it before the rewrite and run it against the old version.
5. **Measuring.** Add the package script `test:slow`, which runs
   `bun --bun vitest run --dir test --reporter=verbose --slowTestThreshold=1250`.
   Before changing anything, the implementer runs it alone three times and
   records each table test's slowest time; after the change, three times again,
   for each table test and each test that replaces one. The coordinator repeats
   the second measurement and runs the load check of "Done when".
6. **The rule.** Add to AGENTS.md, "Commands", after the line on `bun run
   verify`: a test on the default timeout takes at most 1,250 ms alone,
   measured with `bun run test:slow`; a slower test cuts its work or sets its
   own timeout with a comment giving its measured time and why its input must
   be that large.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| For fixed inputs covering each command kind and a refusal, the new `decisionGame` (and any rewritten support function) equals its reference | a faster generator that builds other games, or one that differs only after a `remove` or `takeBack` |
| The fixed inputs of that comparison include each command kind accepted and one refused, asserted | a comparison over inputs that never reach the changed path |
| P16's tests run 12 runs in all, and each test asserts the whole coverage set on its own runs | the runs lowered, or the set checked once over all tests together |
| P10 still runs 18 runs, with each of its assertions on each run | a run count kept while an oracle check is dropped |
| "two crossings stated out of order" and "a strikeout at an unknown count" check every game of their 25 fixed scripts with `checkRows` and `checkOracle`, and assert the case occurs | a search that stops at its first hit and skips the checks on later games |
| "each kind, the open one…" keeps its sweep and every `toEqual` and `toBeGreaterThan` | a shorter sweep that still meets the counts |
| Each table test and each replacement test, slowest of three lone `bun run test:slow` runs, is at most 1,250 ms, with no work moved out of the test body | a test made fast by moving its setup to module scope |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4` and `readable-functional-code`
  first.
- Run `bun run check` and `bun run test` directly, exactly as written, and
  `bun run test:slow` as ruling 5 says.
- Change the seven tests' files, their support files under `test/support/`,
  `package.json` for `test:slow`, and AGENTS.md for ruling 6. Change nothing in
  `src/`, no Vitest configuration, no minimum in `test/docs/`, and nothing
  under `docs/`.
- Bare identity values follow AGENTS.md, "Identity values", in every line this
  task adds or changes.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.

## Done when

- `bun run check` and `bun run test` pass.
- The handoff gives each table test's slowest time before and after, and each
  replacement test's after, from `bun run test:slow`; the comparison test of
  ruling 4; and every assertion moved, with where it went.
- The coordinator's check: each table and replacement test within 1,250 ms,
  slowest of three lone runs; then three concurrent `bun run test` runs, three
  times, with no failure.

## Task review

Review `mxw75tks-cbvsds` (2026-12-20) had seven findings, each answered here:
F1, `test-first` is not vendored here, so the rules no longer name it and
ruling 4 asks for the comparison test first; F2, the sweeps keep every check
(rulings 2 and 3); F3, the documentation scans stay in their own files (ruling
3); F4, the reference implementation and its fixed inputs (ruling 4); F5, the
new rows in "Tests"; F6, the measurement before the change, replacement tests,
and no work moved out of a test body (rulings 1, 3 and 5); F7, no minimum
changes, since the gates count only `src/`.
