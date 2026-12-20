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

1. **The budget.** Each test in the table takes at most 1,250 ms alone, a
   quarter of the 5,000 ms timeout, so a run slowed three times by load still
   passes. The coordinator measures it on the final tree as the slowest of
   three lone `bun run test` runs.
2. **No weaker test.** No timeout is set or raised, here or in configuration.
   Each property keeps its arbitraries, its input sizes (28 commands, the
   script slices in `exportGames`, the seed range), and at least its present
   total of runs: P16 12, P10 18. Every assertion stays, including P16's
   coverage set for each test that checks it. A search that asserts a generator
   reaches a case keeps its seeds and its assertion.
3. **How.** Cut the work first: an incremental `decisionGame`, a search that
   stops at its first hit when the test asserts only that one exists, a parse
   shared between the documentation scans. Splitting runs across more tests is
   allowed only together with such a cut, or where the handoff shows no cut is
   available. A rewritten support function returns the same games for the same
   input: show it with a test that compares the old and new results over
   fixed seeds, then remove the old one.
4. **Measuring.** Add the package script `test:slow`, which runs
   `bun --bun vitest run --dir test --reporter=verbose --slowTestThreshold=1250`.
   The implementer runs it alone, three times, and reports each table test's
   slowest time. The coordinator repeats this and runs the load check of
   "Done when".
5. **The rule.** Add to AGENTS.md, "Commands", after the line on `bun run
   verify`: a test on the default timeout takes at most 1,250 ms alone,
   measured with `bun run test:slow`; a slower test cuts its work or sets its
   own timeout with a comment giving its measured time and why its input must
   be that large.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| For fixed seeds and scripts, the new `decisionGame` (or any rewritten support function) gives games equal to the old one's | a faster generator that builds other games |
| P16's three tests (or its new split) run 12 runs in all and each still asserts the coverage set | the runs lowered to fit the budget |
| P10 still runs 18 runs | the same |
| "two crossings stated out of order" and "a strikeout at an unknown count" assert, over the same seeds, that the case occurs | a narrower search that finds nothing and a test that no longer asserts |
| Each table test's slowest of three lone `bun run test:slow` runs is at most 1,250 ms | a test that passes alone by chance |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code`
  and `test-first` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then
  `bun run test:slow` three times.
- Change the seven tests' files, their support files under `test/support/`,
  `package.json` for `test:slow`, and AGENTS.md for ruling 5. Raise the gates'
  minimums in `test/docs/` for any new export or property. Change nothing in
  `src/`, no Vitest configuration, and nothing under `docs/`.
- Bare identity values follow AGENTS.md, "Identity values", in every line this
  task adds or changes.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.

## Done when

- `bun run check` and `bun run test` pass.
- The handoff gives each table test's time before and after, from three lone
  `bun run test:slow` runs, and the comparison test of ruling 3.
- The coordinator's check: each table test within 1,250 ms, slowest of three
  lone runs; then three concurrent `bun run test` runs, three times, with no
  failure.
