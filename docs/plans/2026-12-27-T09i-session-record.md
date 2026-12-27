# Session record: T09i, every runner's advance stated in the exported line

Session `my66ebt8-df9p24`, tarlatan v0.3.17, Bun 1.5.0, opened on 2026-12-27 from
`b569093`, closed finished the same day and landed as `508055a`. `tl account` finds
no path that landed from outside the session.

- Task: `docs/plans/2026-12-27-T09i-default-advances-task.md`. It closes "Found by
  T09d", item 3, and "Left by T09h", item 1.
- Roles: the owner's choice of 2026-12-27. Codex (`gpt-6.2-sol`) implemented and
  corrected; Claude reviewed.
- Rounds: one correction of two, tests only.
- Cost: Claude $0.48 for two reviews. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 1, 0, 0 | fixed: two rows that hold a stated advance's error and cause |
| 2 | Claude | whole | 0, 1, 0 | overruled as minor under the owner's rule of 2026-12-13, and filed in "Left by T09i" |

The task review had four findings, all answered in the task. One showed that the
defect was already in the backlog, and another that the export report had to change.

## What the owner decided

The export states each runner's advance that an award or a default gives, which
replaces T09c's ruling 8 for those advances. Runners who stay, runners a part of the
play moves and the batter's own default are not written. The ledger and the handoff
file do not change.

## What the coordinator checked

- `bun run check`, `bun run test` (2,316 tests) and `bun run engine` (1,870 tests)
  pass.
- With the 1,504 plain advances of 371 real games taken out, each game exports the
  same text as with them. Before the change, 340 of the 371 did not.
- `chadwick:export` over the real games gives the same results as before, and the
  synthetic game `BAL202306280` now agrees with `cwevent`.
- For each of the nine plays with the bases loaded, the bases and score that
  `cwevent` gives after the play equal replay's, with no warning.
- Nine mutants each fail an assertion. One of them, which wrote the plain advance over
  the scorer's own outcome, passed the whole suite at first. The task's table had
  no row for it, and the first correction added two.
- On GitHub's runner no core test takes more than 935 ms.
