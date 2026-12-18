# Session record: T09b, normalizing a stated play

Session `mxtcqzm7-uwb3g8`, tarlatan v0.3.12, opened on 2026-12-18 from
`58782c7`, closed finished on 2026-12-18 and landed as `0b512d9`, whose tree is the
session's final tree.

- Task kind: a Domain type and one Features function from the approved design,
  built before import because export needs them.
- Roles: the owner's choice of 2026-12-16, with live draws paused. Codex
  (`gpt-6.2-sol`) implemented and corrected. Claude ran the two reviews.
- Rounds: one correction of the two allowed.
- Cost: Claude $1.54 for two reviews. Codex ran the task review, the
  implementation and the correction, reported in tokens.

| # | Client | Scope | Position | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | first | 0, 2, 0 | answered: credits kept on written-out outs, one rule table in Domain | $0.87 |
| 2 | Claude | whole | last | 0, 2, 0 | both overruled as minor, kept in `docs/backlog.md` | $0.67 |

The task review, `mxtaasyv-bopl8y`, had seven findings, all accepted. Its first
replaced the test oracle: claim F4 says what each line imports as, while section
13.9's ledger records hold crossings that a line cannot state. The refusal's
field is `rawLine`, since the tagged-error gate refuses `line`; the design now
says so.

The implementer replaced one test the task asked for, a double play with two
crossings and a safe advance, which needs five runners where only four origins
exist, with one out, two crossings and a safe advance. Codex broke the function
three ways and the coordinator two more; each failed a test. The correction
moved a rule table out of the step's own code into Domain, so the coordinator
reran all 26,727 real games: every game ends as it did at T06f's landing. Raw
outputs are in `~/Desktop/fourth-out-checks/runs/T09b/`.

At landing, `bun run verify` passed (1,642 tests) and `bun run engine` passed
(1,428 tests).
