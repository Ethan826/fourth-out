# Session record: T09f, an error in the main part, read and written

Session `mxunogkl-gso6n5`, tarlatan v0.3.13, opened on 2026-12-19 from
`36bf535`, closed finished on 2026-12-19 and landed as `496b278`, whose tree is the
session's final tree (`a86f55a`, `tl account`).

- Task: `docs/plans/2026-12-19-T09f-main-errors-task.md`, task ID (its SHA-256)
  `1762610b…`. It also fixes "Found by T09e", item 3.
- Roles by live draw (wave w1, period 2, Codex share 1/2), receipts in
  `docs/plans/2026-12-19-T09f-main-errors-task.md.live-draw.json`: Codex
  (`gpt-6.2-sol`) implemented (receipt `9dac1ada…`); Claude ran every review;
  the corrector draw (receipt `1142a3c4…`) gave Claude, so reviews 2 and 3
  judged Claude's own corrections (`self_review` true).
- Rounds: two corrections of two, both by Claude.
- Cost: Claude $2.82, three reviews ($1.97) and two corrections ($0.86).
  Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 4, 0 | F1 to F4 answered: a ruling for F1 (R9, stored order), fixes for F2 and F4, and F3's six games filed by the coordinator | $0.69 |
| 2 | Claude | whole | 0, 2, 0 | fixed: a test that reaches the placement guard, and exact ruling citations | $0.64 |
| 3 | Claude | whole | 0, 0, 0 | none | $0.64 |

The task review, `mxunfd1w-oa54j9`, had eight findings, six major, all
answered in the task; the task's "Task review" section gives where each went.

## The draw study

- Implementer outcome: success (hash `1395cf5a…`). Required, in the order of
  the task's "Done when": the checks (`runs/T09f/verify-1.log`), credits and
  unread forms (the worktree's `data/cwevent/report.md`), checker results and
  export regressions (per-game comparisons with
  `data/cwevent/check-report-before-T09f.md` and
  `data/cwevent/export-report-before-T09f.md`), the handoff; regression,
  `runs/T09f/engine-1.log`. "Committed" is read as tarlatan keeping the
  attempt's tree (the Tarlatan coordinator, 2026-12-19, as for V01). The list
  is in `runs/T09f/outcome-implementer.md`.
- Corrector outcome: failure (hash `bb5bda8f…`), recorded literally. Five of
  six witnesses passed; the sixth failed on the coordinator's parsing error,
  and the correction met its packet (`runs/T09f/witness-note.md`). Each witness is now run on a
  passing example before the freeze.

## What the run found

The coordinator compared every game with the baselines. No checker result
changed, and none of the 1,032 export games that changed result moved from
`agrees`.

| Count | Before | After |
| --- | --- | --- |
| `creditsNotRead` | 765 | 8 |
| `creditsDiffer` | 0 | 0 |
| export `agrees` | 23,146 | 24,172 |
| `encodeRefused:MissingBatterFielder` | 393 | 35 |
| `differsFromReplay:after:outs` | 680 | 9 |

The 35 refusals left and six games newly exposed are filed as "Found by T09f",
with the property-test timeouts the implementer saw under load. At landing,
`bun run verify` passed (1,901 tests) and `bun run engine` passed (1,562).
Run files are in `~/Desktop/fourth-out-checks/runs/T09f/`.
