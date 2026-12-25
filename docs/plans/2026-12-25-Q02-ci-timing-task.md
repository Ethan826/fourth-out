# Q02: time the core tests on GitHub's runners

Task kind: a new check in CI, with no change to `src/`. Source: "Q02: timing in
CI" in `docs/backlog.md`.

## Task

AGENTS.md says that a test on the default timeout takes at most 1,250 ms alone.
`bun run test:slow` measures that on the owner's Mac, and it only marks slow tests
in its output: nothing fails. The Mac now runs several agent sessions at once (its
load average reached 134 on ten cores on 2026-12-25), so a time taken there means
little.

Add a script that runs the core tests one file at a time and fails when a test
takes longer than the limit, and a workflow that runs it on a GitHub runner.

Calibration run 51837683357 timed the code of `f3dae57` on three runner machines.
With one file at a time, the slowest core test took 733, 880 and 912 ms. With files
in parallel it took 1,461 to 2,259 ms, which is why this check runs them one at a
time. All 1,793 tests passed in every run.

## Input domain

The JSON report that the pinned Vitest writes for `test/domain`, `test/features`,
`test/format` and `test/lint`. A report that is missing, is not JSON or lacks a
field the check reads fails the check. Tests outside the core, comparing two
versions of the code, and `bun run test:slow` are out of scope.

## Rulings

All are the coordinator's, except where one names the owner.

1. **The script.** `bun run timing` runs `tools/timing/run.sh`, a POSIX `sh` script.
   It runs `bun --bun vitest run` over the four directories, each written with a
   final `/`, with `--no-file-parallelism` and the JSON reporter. The report goes in
   a new temporary directory, which the script removes on exit.
   - Vitest exits nonzero when a test fails, and still writes its report. So the
     script keeps Vitest's status, always runs the judge, and fails if either
     failed.
   - When Vitest leaves no report, or one the judge cannot read, the judge says so
     and fails, and the script also prints what Vitest printed.
2. **The judge.** `tools/timing/judge.ts` exports a pure function from the decoded
   report and the expected file names to the problems found. `tools/timing/main.ts`
   reads the report, lists the `*.test.ts` files under the four directories, prints
   and exits. It exits through `exit` from `node:process`, declared in a `.d.ts`
   beside it: the lint refuses an assignment to `process.exitCode`. The report is
   decoded with a `Schema`. The problems are:
   - a test that ran longer than 1,250 ms, with its file, full name and time;
   - a test whose status is not `passed`, with its file, full name, status and
     failure messages;
   - a file whose own status is not `passed`, with its message. A file that fails to
     load has no tests in the report, so no test shows the failure;
   - a passed test with no duration (`null` or absent);
   - an expected file that is not in the report, and a reported file that is not
     expected. Vitest matches its path arguments as substrings, so `test/domain`
     also takes `test/domainx/`;
   - fewer than 1,822 tests, the present count, counted from the tests themselves
     and never read from the report's totals.
   A time of exactly 1,250 ms passes. Times are compared before rounding. A negative
   duration, or one that is not a number, fails decoding. The time is Vitest's own
   for the test and leaves out the hooks of its file and suite; the module comment
   says so.
3. **No exemptions.** AGENTS.md lets a slow test set its own timeout. Here the limit
   covers those tests too, as the owner approved on 2026-12-25: the report does not
   say which tests set one, and all of them are within the limit today. Adding an
   exception is the owner's decision.
4. **Output.** A pass prints the number of tests and the five slowest with their
   times. A failure prints every problem.
5. **The workflow.** `.github/workflows/timing.yml` runs on a push to `perf/**` and
   on `workflow_dispatch`, with `contents: read`, `ubuntu-latest`, a 15-minute limit
   and the same pinned actions and Bun version as `engine.yml`. A newer push to a
   branch cancels the older run. It runs `bun install --frozen-lockfile`, then the
   judge's own tests (`test/timing/`), and then `bun run timing`. The judge's tests
   run there for the reason the lint fixtures run in `engine`: they prove the check
   still fails when it should. They are never timed. The timed tests are the core's
   only (owner, 2026-12-03). A run by hand may use any branch (owner, 2026-12-25).
6. **The gates.** `tools/timing/` joins `include` in `tsconfig.json` and the linted
   files in `eslint.config.js`. It does not join `testFiles`, so the identity and
   concatenation rules apply to it. The magic-number and recursion rules and the
   recursion audit cover `src/` only; name the numbers and write no recursion
   anyway. `verify` and `engine` do not
   run `timing`, since a time taken beside other work is what this task avoids.
7. **Landing.** The coordinator updates AGENTS.md and `docs/backlog.md`, pushes a
   `perf/` branch, reads the run, opens the pull request and merges it without a
   merge commit (owner's authority of 2026-12-25).

## Tests

In `test/timing/judge.test.ts`, on hand-made reports. Each row asserts the exact
problems or the exact output.

| Fact | Counterexample that would pass without it |
| --- | --- |
| 1,250 ms passes, and 1,250.4 ms fails | a comparison after rounding, or `>=` |
| Two slow tests in one file and one in another are all reported, each with its own file, name and time | one problem for each file, or one file's name on all |
| A failed, a skipped, a todo and a pending test are each a problem | only a failure counted |
| A file with status `failed` and no tests is a problem, with its message | only tests looked at |
| A passed test with a `null` duration, and one with none, are problems; one of 0 ms passes | a missing time read as 0, or 0 read as missing |
| 1,821 tests fail and 1,822 pass, and 1,821 fail when the report's total says 1,822 | the total trusted |
| An expected file missing from a report of 1,822 tests is a problem | the count alone |
| A reported file outside the expected ones is a problem | a comparison one way only |
| No report, text that is not JSON, no `testResults`, a test without a status, a duration of -1 and one of `"5"` are each refused | a decoding failure read as no problems |
| Of seven tests in mixed order, the five slowest come longest first, with their times | file order, or all seven |

Mutation checks, each run once by hand in a disposable copy of the tree under
`$TMPDIR` and reported in the handoff with its output:

- `bun run timing` fails, and names the planted test, when a core test waits
  1,300 ms and when a core test fails.
- `bun run timing` fails, and names the file, when a core test file imports a module
  that does not exist.
- `bun run timing` fails, and prints Vitest's own output, when Vitest is given an
  option it does not know.
- The judge's tests fail when the judge counts tests from the report's total, and
  when it compares rounded times.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `gate-integrity` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Do not use shell here-documents: Codex's sandbox refuses them in zsh.
- Change `tools/timing/`, `test/timing/`, `.github/workflows/timing.yml`,
  `package.json`, `tsconfig.json` and `eslint.config.js`, the last two only as
  ruling 6 says. Leave everything else as it is.
- A Node call the script needs is declared in a `.d.ts` beside it.
- No lint exemption, cast, non-null assertion or lint comment.

## Done when

- `bun run check` and `bun run test` pass.
- The coordinator's check: `bun run timing` passes on a runner, and a branch with a
  test made to wait 1,300 ms fails there. That branch is never merged.
- The handoff gives the mutation checks and the five slowest tests.

## Task review

Review `my3hftd2-e4pua2` (2026-12-25) had eight findings. F1: the mutations run in a
disposable copy and name what they planted. F2 and F3: the owner approved both in the
draft, and rulings 3 and 5 now say so. F4, F5 and F7: rulings 1, 2 and 6. F6: "Tests".
F8: the workflow runs the judge's tests first, untimed. The coordinator tried the
pinned Vitest: a failed test leaves a report and exits 1; a file that fails to load
appears with no tests; and `test/domain` also ran a planted `test/domainx/`. The
reviewer's serial run on the Mac passed 1,822 tests in 136 files, the slowest in
447 ms.
