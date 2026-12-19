# Session record: T08a5, a runner left on base by the third out

Session `mxut5op9-6hxe2n`, tarlatan v0.3.13, Bun 1.5.0 for the coordinator's
checks, opened on 2026-12-19 from `c85a87e`, closed finished on 2026-12-19 and
landed as `3dd9920`, whose tree is the session's final tree (`89bc854`).

- Task: `docs/plans/2026-12-19-T08a5-third-out-force-task.md`, task ID
  `cf3b60d4…`. The owner chose option B, a change to the step, after the first
  task review found the draft's premise false, and settled two cases after the
  second (design section 7.7).
- Roles by live draw (wave w1, period 2, Codex share 1/2), receipts in
  `docs/plans/2026-12-19-T08a5-third-out-force-task.md.live-draw.json`: Claude
  implemented (receipt `9282e9db…`); Codex ran every review; the corrector
  draw (receipt `ea8a3f18…`) gave Codex, so reviews 2 and 3 judged Codex's own
  corrections (`self_review` true).
- Rounds: two corrections of two, both by Codex.
- Cost: Claude $4.66 for the implementation. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- |
| 1 | Codex | whole | 0, 3, 0 | fixed: report wording, bare identity values named in the packet, line widths | tokens |
| 2 | Codex | whole | 0, 2, 0 | fixed: the remaining bare identity values in the new files | tokens |
| 3 | Codex | whole | 0, 0, 0 | none | tokens |

Review 2's findings were left by the coordinator's first packet, which named
the instances review 1 cited instead of every instance in those files.

## The draw study

- Implementer outcome: success (hash `938697f0…`); evidence in
  `runs/T08a5/outcome-implementer.md`. The sandbox refused the implementer's
  corpus runs, so the coordinator ran them, as ruling 6 provides.
- Corrector outcome: success (hash `da589b35…`): all ten frozen witnesses
  passed (`runs/T08a5/witnesses-after.log`). Each witness had been shown to
  fail on the incoming tree and to pass on a minimal fix in a scratch copy
  before the freeze.

## What the run found

The coordinator ran `bun run chadwick:check` (288 s) and
`bun run chadwick:export` (808 s) and compared every game with the baselines:
no checker result changed, `forcedRunnerLeft` counts 222 runners as the old
count did, none moved from `agrees`, and all 199 games that differed in
`RUN1_DEST_ID` now agree. The export agrees on 24,371 games of 26,727 (was
24,172). The implementer saw one timeout of `export-properties` P16 that
passed on five reruns, filed with the earlier timeouts in "Found by T09f". At
landing, `bun run verify` passed (1,921 tests) and `bun run engine` passed
(1,574). Run files are in `~/Desktop/fourth-out-checks/runs/T08a5/`.
