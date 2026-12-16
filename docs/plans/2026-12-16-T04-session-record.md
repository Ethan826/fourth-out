# Session record: T04, the step for pitches, runner plays and plate appearances

Session `mxqe97fd-h4jmgb`, tarlatan v0.3.12, opened on 2026-12-16 from
`7e99c9c`.

- Task kind: domain logic.
- Roles: Claude implemented and corrected; Codex reviewed the whole tree
  first and at the gate; Claude reviewed the changes between. No roles
  were varied.
- Rounds: the two default ones. None was granted.
- Cost: Claude $29.68, of which $28.10 for the implementation and two
  corrections and $1.58 for two reviews. Codex ran one task review and
  three session reviews, reported in tokens.

| # | Client | Scope | Position | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Codex | whole | first | 3, 5, 0 | seven answered; one left to the credit tranche by a ruling | tokens |
| 2 | Claude | since-last | between | 0, 0, 0 | clean | $1.14 |
| 3 | Codex | whole | gate | 1, 3, 0 | all answered; the major's cause swept through T03's lineup check | tokens |
| 4 | Claude | since-last | between | 0, 0, 0 | clean | $0.43 |
| 5 | Codex | whole | gate | 1, 2, 0 | the major overruled by the owner as a known limit; both minors moved to T05 | tokens |

The task review, `mxqdvppy-gircpb`, had eleven findings, and one task
ruling settled them. Checking its question about runner parts against
26,727 real games showed that the design kept a picked-off runner on
base, and the owner changed that default before the session opened.

The same cause came back in reviews 1, 3 and 5: code that met an
undeclared key on a typed record. The second correction searched for
every read of that kind.

The implementer wrote the step before most of its tests, against the
task. Its five required broken versions each failed a test. The
coordinator broke 26 more rules in a copy of the tree after correction 1;
25 failed a test, and the last one changes no behavior. Raw outputs are
in `~/Desktop/fourth-out-checks/runs/T04/`.
