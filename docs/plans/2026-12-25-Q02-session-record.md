# Session record: Q02, core tests timed on GitHub's runners

Session `my3hm6e1-2ifs9f`, tarlatan v0.3.16, Bun 1.5.0, opened on 2026-12-25 and
closed finished the same day. It landed through the pull request from
`perf/q02-timing`; the code commit has the session's final tree (`b607d82`).

- Task: `docs/plans/2026-12-25-Q02-ci-timing-task.md`.
- Roles: the owner's choice of 2026-12-25. Codex (`gpt-6.2-sol`) implemented;
  Claude reviewed.
- Rounds: no corrections. The one review, of the whole tree, had no findings.
- Cost: Claude $0.36 for the review. Codex reported tokens only.

The task review had eight findings, all answered in the task.

## What the runs showed

| Where | What ran | Result |
| --- | --- | --- |
| GitHub, run 51851070847 | the session's tree | passed: 1,822 tests, the slowest 852 ms, in about a minute |
| GitHub, run 51851072763 | the same with a test that waits 1,300 ms and a file that cannot load | failed, and named both |
| The Mac, while busy | the session's tree | passed: the slowest 604 ms |

The planted branch, `perf/q02-planted-faults`, and the calibration branch,
`perf/calibrate-timing`, stay unmerged. The planted commit fails `verify` on
purpose. The implementer's six mutations each failed as the task asks; their output
is in its handoff.

## What the run found

- A test file that cannot load is in Vitest's report as failed, with no tests in it.
  A check that looks only at tests would miss it, so the judge reads each file's
  status too.
- Vitest matches its path arguments as substrings: `test/domain` also ran a planted
  `test/domainx/`. The timing check compares the files that ran with the files that
  should have. `bun run engine` still passes its paths without a final `/`; no
  directory in `test/` shares such a prefix today.
