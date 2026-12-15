# Session record: T01, the core event model design

Session `mxmaxmzf-ebyy93`, tarlatan v0.3.9, opened and closed on
2026-12-13, closed unconverged under the owner's ruling R33. Written for
tarlatan's comparison of clients by role and task kind (owner,
2026-12-14).

- Task kind: docs (a design document) and domain logic (the rules it
  specifies).
- Roles: Claude implemented and corrected; Codex reviewed first and at
  each gate; Claude reviewed the rounds between, on the changes since
  the last review. No roles were varied.
- Cost: Claude $31.02 over one implementation, nine corrections and ten
  reviews; Codex five reviews, reported in tokens only. Two Codex task
  reviews came before the session.

## Reviews in order

Severity counts are major, minor, nit. "Answered" means a correction
fixed the finding; "overruled" means the coordinator recorded it in
`docs/backlog.md` under ruling R33.

| # | Client | Scope | Position | Outcome | Findings | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Codex | whole | first | changes | 10, 1, 0 | all answered | 3,933 output tokens |
| 2 | Claude | since-last | between | changes | 3, 1, 0 | all answered; N2 answered by replacing a coordinator ruling | $1.55 |
| 3 | Claude | since-last | between | changes | 0, 1, 0 | answered | $0.88 |
| 4 | Claude | since-last | between | changes | 0, 0, 1 | answered | $0.32 |
| 5 | Claude | since-last | between | clean | none | none | $0.26 |
| 6 | Codex | whole | gate | changes | 4, 2, 0 | all answered | 2,846 output tokens |
| 7 | Claude | since-last | between | changes | 1, 3, 0 | all answered | $0.80 |
| 8 | Claude | since-last | between | clean | none | none | $0.45 |
| 9 | Codex | whole | gate | changes | 4, 1, 0 | all answered | 4,172 output tokens |
| 10 | Claude | since-last | between | changes | 1, 1, 0 | answered; the minor recorded as Later work | $0.83 |
| 11 | Claude | since-last | between | clean | none | none | $0.31 |
| 12 | Codex | whole | gate | changes | 3, 0, 0 | all answered | 3,221 output tokens |
| 13 | Claude | since-last | between | changes | 0, 4, 0 | all overruled (R33) | $0.88 |
| 14 | Codex | whole | gate | changes | 1, 0, 0 | session closed unconverged | 2,811 output tokens |

## What the record shows, and what it cannot

- Each of the four gates followed a clean or nearly clean Claude review
  and found majors: 4, 4, 3 and 1. Every Codex gate read the whole
  tree, and every Claude review read only the changes since the last
  review, so client and scope changed together, as tarlatan's ask
  warns.
- The gate findings were not traced to the step that introduced the
  faulty text, so whether a Claude since-last review had that text in
  front of it is not determined. This session never ran a whole-tree
  Claude review.
- Several gate majors were new cases of the domain rather than defects
  in a correction: the overslide, the no-pitch intentional walk, the
  batter tagged after rounding first. That pattern led to ruling R33 and
  to the bounded domain in T01b.
- Not recorded per finding: which later review would have caught a
  finding an earlier one missed. Reconstructing it needs the design at
  each step, which the session's kept trees hold
  (`refs/tarlatan/mxmaxmzf-ebyy93/...`).

Raw outputs are in `~/Desktop/fourth-out-checks/runs/T01/`.
