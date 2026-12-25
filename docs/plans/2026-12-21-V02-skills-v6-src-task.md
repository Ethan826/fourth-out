# V02: Skills v6.0.0, with every report in `src` fixed

Task kind: a refactor with no change in behavior, plus gate wiring. Source:
the checkpoint of 2026-12-21 and "Follow-up: bare identity values" in
`docs/backlog.md`. The owner approved splitting that work on 2026-12-21: this
task covers `src/`; the next one covers `tools/chadwick/`. On 2026-12-25 the
owner approved moving the target from v5.0.0 to v6.0.0.

## Task

Skills v6.0.0 (commit `f66b62796db8274745a65b2c8d8f3fb397e6dc4d`) has lint
rules for bare identity values, for string concatenation with `+` and for
recursion, and an uncached recursion audit. This project's copy, v3.0.0, has
none of these. Agents cannot edit `.claude/`, so the
coordinator applies the vendored part before the implementer starts, as a
logged change (`~/Desktop/fourth-out-checks/runs/V02/vendor.patch`, SHA-256
`cf05f3c2…`). It holds:

- the four skills already vendored, `exact-and-total` and `gate-integrity`, which
  they refer to, and `VENDORED.json`, all in `.claude/skills/`;
- the commit in `tools/prose/VENDORED.json` (the linter's files did not change);
- version 5 of the agent-baseline block in `AGENTS.md`, without which
  `bun run baseline` fails;
- `lint-fixtures/`: v6.0.0's `src/`, `test/`, `tools/`, `expected.json`,
  `tsconfig.json` and `eslint.config.js`, with only the import path changed;
- `lint-fixtures/recursion/non-tail/` and `lint-fixtures/recursion/clean/`: two
  of v6.0.0's audit projects, again with only the import path changed.

With that applied, `bun run check` and `bun run test` fail. The coordinator
measured it on 2026-12-25 in a scratch clone of `f3dae57`:

- ESLint has 74 reports in 23 files, all under `src/features` and
  `src/format`: 41 empty arrays, 19 string concatenations, 4 empty strings, 4
  joins with an empty separator, 3 conditional strings, 2 fold seeds and 1
  recursion.
- `test/lint/fixtures.test.ts` fails in two tests. It does not read the new
  `exactMustFail` table in `expected.json`, does not lint
  `lint-fixtures/tools/`, and so finds files listed that it did not lint.
- The audit of `src` exits 1. Its only diagnostic is `unapproved-scc` for
  `ordersOf`, and its `findings` list is empty.

The type check, the prose gate and the baseline check pass.

Fix every report, teach the fixture test the new table, and run the audit in
the project's checks.

## Input domain

The 74 reports, the fixture test and its support file, and the two package
scripts named in ruling 5. `tools/chadwick/` stays in `testFiles` until the
next task; its 442 reports are out of scope. Bare identities the lint
cannot see, elsewhere in `src/`, are out of scope too: list any you notice in the
handoff. Arrays with holes, such as `[, 7]`, are not inputs of any function here:
`src/` builds none, and neither JSON nor a schema decodes to one. Behavior on them
may change, and needs no test.

## Rulings

All are the coordinator's, settled.

1. **No change in behavior.** Every function returns equal values for every
   input it accepts today, in the same order, with the same refusals. Existing
   tests stay as they are, apart from the files ruling 4 names and new cases
   added to other test files. No module is split: a file already over 250 lines, as
   `src/features/ledger-index.ts` is at 342, grows only by its named constant
   and that constant's comment. New exports or properties raise the minimums in
   `test/docs/`.
2. **The replacements that are not mechanical.**
   - `src/features/ledger-index.ts:261`, `Arr.reduce(0, Math.max)`: the 0 is
     the depth of an entry with no parent, a fact of the domain, and
     `Number.ReducerMax` starts at negative infinity, so it is wrong here. Name the
     seed for what it means, such as `rootDepth`, and keep the fold.
   - `src/features/sides.ts:154`, a fold from `{}` that spreads its
     accumulator: build the record with `Rec.fromEntries` over the slots. A later
     slot still wins over an earlier one with the same player.
   - `src/format/handoff/index.ts:50`: the final `""` in the join is the file's
     last line ending. Write that ending explicitly. The bytes stay the same.
   - `src/format/retrosheet/pitches.ts:36-39`: each optional marker takes
     `Boolean.match` with `String.empty`.
   - Concatenation: use a template literal where the string has fixed text
     (`` `id,${id}` ``, `` `/${type}${location}` ``), and
     `String.ReducerConcat.combineAll` where every piece is computed.
3. **`ordersOf`** (`src/features/forces.ts:117`) loses its recursion. Take the
   same choices without it: start from one partial order holding no items and
   all of them left, and for each item extend every partial by each item it has
   left, in place order, with `Arr.reduce` and `Arr.flatMap`. This is the
   level-by-level form of the construction its comment cites, and gives the
   same orders in the same sequence. No recursion approval record or
   `@recursionBound` tag is added anywhere.
4. **The fixture test.** `test/lint/fixtures.test.ts` lints
   `lint-fixtures/tools/**/*.ts` as well, counts `exactMustFail` files as
   listed, and requires each one's messages to equal its list: every (rule,
   whole message) pair at severity 2, each matched once, with nothing extra,
   a message with no rule included. The comparison goes in
   `test/support/lint-report.ts` as a function, tested on hand-made results in
   `test/lint/lint-report.test.ts` beside the others. A path listed in more
   than one of `mustFail` with `nativeMethods`, `exactMustFail` and `clean`
   fails, as it does today between the first and last.
5. **The audit.** Add `tools/recursion/audit.sh`, a POSIX `sh` script, and the
   package script `recursion` that runs it. `check` runs it after `lint`, and
   `engine` after ESLint.
   - It writes an empty approvals manifest,
     `{"schemaVersion":1,"boundedRecursions":[]}`, to a new temporary directory,
     since the audit refuses one inside the project, and removes the directory
     on exit. An empty manifest approves nothing, so no owner file is needed. An
     approval, if one is ever wanted, is the owner's decision and a new task.
   - Before the real run it proves the audit still bites, as
     `tools/prose/check.sh` does: `lint-fixtures/recursion/non-tail` must exit
     1 with `unapproved-scc` in its report, and `lint-fixtures/recursion/clean`
     must exit 0. Anything else fails the script. Exit 2 from the first is a
     failure: the audit did not run.
   - Each run is `bun .claude/skills/effect-v4/lint/recursion.audit.js` with
     `--root`, `--source-root src`, `--approvals`, `--min-files` and
     `--expect-file`. The two fixtures use `--root lint-fixtures/recursion/non-tail`
     or `.../clean`, `--min-files 1` and `--expect-file src/domain/known.ts`.
     `unapproved-scc` is read from the `category` of a diagnostic in `files`; in
     a report of this kind, `findings` can be empty.
   - The real run uses `--root .` and covers `src` with `--min-files 108`, the present count, and
     `--expect-file` for `src/domain/state.ts`, `src/features/forces.ts` and
     `src/format/retrosheet/index.ts`.
   - The report is about 730 KB, so a pass prints one line. A failure prints
     the report's `findings` and each file's `diagnostics`, and exits nonzero.
6. **Landing.** The coordinator updates `docs/dependency-intake.md`,
   `docs/backlog.md` and AGENTS.md ("Commands", for `bun run recursion`, and
   "Vendored code", for the two added skills), and reviews the audit's limit
   sites, at landing.
   All of `src` is core today, so scanning it keeps CI to the core. The backlog
   gets an entry to narrow the `engine` run when `src` gains its first file
   outside the core.
7. **The new reading rules.** Since v5.1.0, `readable-functional-code` has rules
   on reducing before naming, on `pipe` and on comments. They apply to the lines
   this task adds or changes. Leave other code as it is, even in the same file.
   Where a rule and a replacement in ruling 2 or 3 differ, the ruling wins.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| `ordersOf` of no items, one, two and three distinct items gives exactly the orders it gives today, in the same sequence: `[[]]`, `[[1]]`, `[[1,2],[2,1]]` and the six of `[1,2,3]` in lexicographic order | the right set in another sequence, or no order for no items |
| The same for `[3,1,2]`, in order of input position, and for four items, all 24 orders written out or built in the test by nested position loops. Import `ordersOf` from `src/features/forces.ts`; `test/support/orders.ts` has another function of that name | items sorted first, or a construction right only up to three |
| `ordersOf([1,1])` is `[[1,1],[1,1]]` | duplicates merged, or items told apart by value |
| `initialState` over a decoded card that repeats a player's identifier gives the whole `slotsHeld` record, with the later slot, numbered from one | the first slot kept, or slots numbered from zero |
| `encodeEventFile([])` and `encodePitches([])` succeed with exactly the empty string | an unconditional line ending or another fallback |
| An entry with no parent has depth 0 (an existing test counts if the handoff names it and shows it fails with `Number.ReducerMax`) | the fold started at negative infinity |
| A handoff file ends in exactly one line ending, and its bytes match an existing fixture (an existing test counts, on the same terms) | the ending dropped or doubled |
| Each of the three pitch markers is written when its flag is set and absent when it is not, with a pitch only blocked and a pitch with only the runner going as separate cases (the existing test sets both flags together) | the arms of `Boolean.match` swapped, or the two flags swapped |
| The exact comparison passes on equal lists, and fails on: a missing pair; an extra report; a message that only contains the text; a warning; a duplicate reported once; expected `[A, A, B]` against reported `[A, B, B]`; an extra message with no rule; the same message under another rule. It also passes on equal pairs in another order, and on two identical expected pairs reported exactly twice | containment, position or text alone used where equality of the whole collection is asked |
| A file listed in two tables fails as a classification error, including one in both `mustFail` and `exactMustFail` whose reports satisfy both | a file in both must-fail tables, which passes every check of its reports |
| `bun run recursion` fails when a self-recursive function is added to `src/` | the audit's exit status ignored |
| It fails when the clean fixture's function is made recursive | the clean control skipped, or its result ignored |
| It fails when the non-tail fixture's function is made non-recursive, and when its configuration is broken so that the audit exits 2 | a self-check that accepts any nonzero exit |
| It fails when the non-tail fixture exits 1 for another reason, with no `unapproved-scc` in its report (a `@recursionBound` tag with a malformed depth on a function that does not recurse, for example) | a self-check that reads only the exit status |

The last four rows are mutation checks, run once by hand. The implementer runs the
first, in `src/`, reports its output in the handoff and puts the file back. The
coordinator runs the other three in a copy of the tree, since they change
`lint-fixtures/`, and records the results as a ruling.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4` and `readable-functional-code`
  first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Do not use shell here-documents: Codex's sandbox refuses them in zsh. Write
  files with the editing tools.
- Change `src/features/`, `src/format/`, the files that rulings 4 and 5 name,
  `package.json` for ruling 5, and tests. Leave the vendored files, everything in
  `lint-fixtures/`, `eslint.config.js`, `tools/chadwick/`, `docs/` and
  AGENTS.md as they are.
- No lint exemption of any kind. No cast, non-null assertion, `throw` or lint
  comment. New files under 250 lines (ruling 1 covers the old ones). Each new test within 1,250 ms alone.

## Done when

- `bun run check` and `bun run test` pass, with the audit part of `check`.
- The coordinator's check: `bun run engine` passes; the vendored files equal the
  patch; and `bun run chadwick:check` and `bun run chadwick:export` give the
  same reports over the real games as they do on `f3dae57`, apart from times.
- The handoff lists the implementer's mutation check with its output, the existing tests
  that cover a row above, and any bare identity noticed outside the reports.

## Task review

Review `mxy27dtb-z9azt2` (2026-12-21) had seven findings, answered here: F1, no
module is split and the documentation minimums may rise (ruling 1); F2, unsorted
input, four items and both orders of equal items; F3, each pitch flag alone; F4,
the wrong rule, another order and a true duplicate in the exact comparison; F5,
an exit of 1 for another reason; F6, the later slot's precedence; F7, the empty
inputs (all in "Tests"). The review could not check the vendored part. The
coordinator had: in the scratch clone the fixtures gave exactly what v5.0.0's
`expected.json` lists, and the audit ran on TypeScript 6.0.3 and passed once
`ordersOf` had no recursion. The lint rules, the audit, the fixtures and
`expected.json` are the same in v6.0.0.

That review read the task as written for v5.0.0. Review `my3dem01-o5fmj3`
(2026-12-25) read this version and had seven findings. F1: ruling 5 now gives the
audit's exact command, and the coordinator confirms the patch before the
implementer starts. F2: the coordinator runs the mutations of the fixtures. F3:
arrays with holes are outside the input domain; the coordinator ran ruling 3's
construction against the present `ordersOf`, and they agree on `[]`, `[1]`,
`[1,2]`, `[3,1,2]`, `[1,1]` and `[1,2,3,4]`. F4, F5 and F6: the cases are in
"Tests". F7: the owner's rule already limits CI to the core, so ruling 6 records
when to narrow the audit. These answers have not been reviewed again.
