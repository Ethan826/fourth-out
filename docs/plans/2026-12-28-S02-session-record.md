# Session record: S02, the table of likely results

Session `my7dhn06-j5m407`, tarlatan v0.3.17, Bun 1.5.0, opened on 2026-12-28 from
`2bf70cb`, closed finished the same day and landed as `2ae018b`. `tl account` finds
no path that landed from outside the session.

- Task: `docs/plans/2026-12-27-S02-likely-results-task.md`, the first of three from the design
  `docs/plans/2026-12-27-click-entry-design.md`.
- Roles: the owner's choice of 2026-12-28. Codex (`gpt-6.2-sol`) implemented and corrected;
  Claude reviewed.

- Rounds: one correction of two.
- Cost: Claude $0.88 for two reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 3, 0, 0 | fixed: a file cut short was accepted, and two rules had no test that fails without them |
| 2 | Claude | whole | 0, 0, 0 | clean |

The task review had seven findings, all answered in the task. Most asked for a rule that only the
design's test script had.

## What the owner decided

For S02's commits, as for S01's, a passing run on GitHub counts as the core-test part of
`bun run verify`, and the rest of it runs on the Mac.

## What the coordinator checked

- `bun run check` and the 464 tests outside the core pass on the Mac. The core tests pass on
  GitHub (run 52322721216), on the same code that landed. The slowest takes 1,012 ms.
- A second run of `bun run chadwick:likely` gives the same bytes.
- Of 1,751 rows, 1,749 equal the reference made from the design's test script. The other two hold one
  play whose batter is out at first with an error in his credits. The reference broke ruling 8
  there, and the table keeps it.
- The `chadwick:check` report over the real games is the same, byte for byte, as before the
  checker read bunts. `chadwick:export` also gives the same report. In its files, 20,992 lines changed, each only by the kind of bunt, such as `BG` for `G`.
- The coordinator found that the reader accepted the file with its last characters cut off, and that
  two of 36 mutants passed every test. The first review raised all three, and the correction fixed
  them.

## Which version each check ran on

Added on 2026-12-28, after S02 landed. The first version is the code before the correction, and
the landed version is `2ae018b`. This record first left out that two checks had run only on the first version.

| Check | First version | Landed version |
| --- | --- | --- |
| `chadwick:check` and `chadwick:export` | before landing | after landing, on 2026-12-28 |
| `bun run check`, the tests, the mutants and `chadwick:likely` | before landing | before landing |

The later runs gave the same `chadwick:check` report and the same exported files, byte for byte.
The `chadwick:export` report differs only in its elapsed time. `docs/backlog.md` has the
proposed gate, under "Found by the skills v7.0.0 update".
