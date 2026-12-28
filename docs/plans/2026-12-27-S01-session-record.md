# Session record: S01, the rows of the linear scorecard

Session `my6hgbpk-uwvt3q`, tarlatan v0.3.17, Bun 1.5.0, opened on 2026-12-27 from
`3d28e56`, closed finished the same day and landed as `b838e0f`. `tl account` finds
no path that landed from outside the session.

- Task: `docs/plans/2026-12-27-S01-scorecard-rows-task.md`, from the design
  `docs/plans/2026-12-27-scorecard-rows-design.md`. It is step 3 of the first release.
- Roles: the owner's choice of 2026-12-27. Codex (`gpt-6.2-sol`) implemented; Claude
  reviewed.
- Rounds: no correction of two.
- Cost: Claude $1.01 for one review. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 1, 0 | overruled as minor under the owner's rule of 2026-12-13, and filed in "Left by S01" |

The task review had eight findings, one of which asked for no change. The others are
answered in the task. The main ones: some examples were excerpts where the task asked
for whole cards, and the planned generator dropped every refused game.

## What the owner decided

- When a starting card gives one identifier two names, the batting order's name wins.
- For S01's commits, a passing run on GitHub counts as the core-test part of
  `bun run verify`, and the rest of it runs on the Mac.

## What the coordinator checked

- `bun run check` and the 431 tests outside the core pass on the Mac. The core tests pass on
  GitHub (run 52190839313), on the same tree that landed. The slowest takes 748 ms.
- `bun run engine` was not run as one command. Everything in it
  except its tests is part of `bun run check`, and GitHub ran the tests.
- Over 4,059 real games, rows start and are cut short where `cwevent` says, and each play's
  outs and half and each row's batter are equal to its own. The 18 exceptions are rows
  whose batter gave way to a pinch hitter inside the row, which the design accepts.
- Who goes out equals `cwsub`'s removed player on 46,620 substitutions.
- The card equals the design's test script on 51,791 cards: the games, 8,118 copies with one
  event taken out, and copies with comments added, stopped partway or with a refused
  setup.
- Nineteen mutants each fail an assertion. Eleven break one of the design's rules 2, 4, 5, 7
  or 9, and eight break the task's ruling on an event, a substitution or a name.
