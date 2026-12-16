# Session record: T03, the game's events and the starting lineups

Session `mxq5i2el-uhman8`, tarlatan v0.3.12, opened on 2026-12-16 from
`714cef2`.

- Task kind: domain logic; input boundaries (the schemas).
- Roles: Claude implemented and corrected; Codex reviewed the whole tree
  first and at the gate; Claude reviewed the changes between. No roles
  were varied.
- Rounds: the two default ones. None was granted.
- Cost: Claude $23.38, of which $21.93 for the implementation and two
  corrections and $1.45 for two reviews. Codex ran one task review and
  two session reviews, reported in tokens.

| # | Client | Scope | Position | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Codex | whole | first | 5, 3, 0 | seven answered; one answered by narrowing the decoders' promise to plain data | tokens |
| 2 | Claude | since-last | between | 0, 0, 0 | clean | $1.08 |
| 3 | Codex | whole | gate | 2, 2, 0 | both majors answered; both minors settled by a ruling | tokens |
| 4 | Claude | since-last | last | 1, 0, 0 | overruled by the owner as a known limit | $0.37 |

The gate found a test that timed out on two of three runs. It had passed
on every run of the owner's check, so only a second machine load showed
it. The coordinator then ran the suite in one to six copies at once.

The coordinator broke twelve rules in a copy of the tree after correction
1, and between 1 and 34 tests failed for each. `tl account` exits 0, and
the landing commit holds exactly the session's changes. Raw outputs are
in `~/Desktop/fourth-out-checks/runs/T03/`.
