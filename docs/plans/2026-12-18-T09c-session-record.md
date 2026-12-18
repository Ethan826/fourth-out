# Session record: T09c, the export projection

Session `mxth78ic-sn9hu3`, tarlatan v0.3.12, opened on 2026-12-18 from
`aed03f5`, closed finished on 2026-12-18 and landed as `b87c274`. The landed
tree is the session's final tree except for one file, below.

- Task kind: Domain types and one Features function from the approved design,
  with the export work's open points settled in the task.
- Roles: the owner's choice of 2026-12-16, with live draws paused. Codex
  (`gpt-6.2-sol`) implemented and corrected. Claude ran the three reviews.
- Rounds: both corrections.
- Cost: Claude $3.23 for three reviews. Codex ran the task review, the
  implementation and two corrections, reported in tokens.

| # | Client | Scope | Position | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | first | 0, 2, 2 | answered: `radj` before flushed pitches, `leftOut` kept whole, an explicit position table | $1.14 |
| 2 | Claude | whole | between | 1, 0, 0 | answered: a waiting placed-runner choice listed when the export stops | $1.14 |
| 3 | Claude | whole | last | 0, 1, 0 | overruled as minor; the coordinator added the two test comments at landing | $0.95 |

The owner ruled while the task was drafted that the real Retrosheet files are a
source of truth, as the rules are: "We should not ship code that would round
trip in a way that makes the corpus of Retrosheet files invalid." So the export
writes what the 2010 to 2023 files write where section 8.8's unverified readings
differed: a `.` at an earlier `NP` line's place, at a foul-fly error's from 2019
on, the signaled walk's count before the last `V`, and a runner play's count
before its last pitch. The design now says so, and T08b reconciles the import
side.

The task review, `mxtepcts-wcr7zo`, had eight findings, all accepted. The
coordinator checked its foul-fly finding over 2010 to 2023 and found the dot is
the convention from 2019 on only. The implementer reported two predictions the
task got wrong, both refused by the step before the export sees them (ruling
R11). The owner's rule on bare identity values came during the session; its
instances in the new files go to the follow-up task (ruling R13).

At landing, `bun run engine` timed out on the P16 property under the full
parallel run: about 1.5 seconds alone, 6 under load, against vitest's 5-second
default. The owner approved splitting it into three tests of four runs, the
session's twelve, with every assertion kept. That file is the one difference
from the session's tree (`tl account`).

Codex broke the projection three ways; each failed its assertion. Raw outputs
are in `~/Desktop/fourth-out-checks/runs/T09c/`. At landing, `bun run verify`
passed (1,705 tests) and `bun run engine` passed twice (1,491 tests).
