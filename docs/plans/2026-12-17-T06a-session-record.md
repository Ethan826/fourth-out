# Session record: T06a, substitutions and the lineups during a game

Session `mxre522e-m8w7jk`, tarlatan v0.3.12, opened on 2026-12-17 from
`2465fe0`.

- Task kind: domain logic.
- Roles: the owner's choice of 2026-12-16, with live draws paused. Codex
  (`gpt-6.2-sol`) implemented and made both corrections. Claude ran every
  review.
- Rounds: the two default ones.
- Cost: Claude $4.21 for three reviews. Codex ran the task review, the
  implementation and two corrections, reported in tokens.

| # | Client | Scope | Position | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | first | 3, 7, 0 | nine answered; F7 needed no change, by a ruling | $2.15 |
| 2 | Claude | whole | between | 1, 1, 0 | both answered | $1.34 |
| 3 | Claude | whole | last | 0, 0, 0 | clean; it stands as the gate | $0.72 |

The task review, `mxr0qnkb-gh7ygk`, had ten findings, all accepted.

Before the task was written, the coordinator ran a model of the rules over
26,727 real games. The lineup check would have refused none of their 301,452
substitutions.

Review 2 found that a pitcher who had just been replaced could be named DH.
The coordinator's mutants and the independent oracle had both missed it,
because the oracle had the same gap. Ruling R10 settled it, under OBR rule
5.11(b): the DH role given to a player who is the pitcher, or who has been
the pitcher at any time since the run of substitutions began, is
`PitcherAsDesignatedHitterAfterStart`, except for the starter who still holds
the DH slot and is off the mound.

Codex ran no tests in the implementation, because the brief told it to use
`tl-test`, which this target has not set up. A ruling told it to run the two
check commands directly, and both corrections did.

The task's ruling 9 changed a sentence of the approved design, and the
coordinator did not point that out when asking for approval. The owner
confirmed the ruling on 2026-12-17.

The coordinator broke 28 rules in a copy of the final tree, and tests failed
for all 28. The substitution properties held over 4,000 longer games. Raw
outputs are in `~/Desktop/fourth-out-checks/runs/T06a/`.
