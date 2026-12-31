# Session record: U02, one undo for the whole file

Session `myafmkza-ovf4g4`, tarlatan v0.3.18, Bun 1.5.0, Effect 4.2.2, opened on 2026-12-30 from `4080764`, closed finished and landed as `55be99c`. The landed files are the same, byte for byte, as the
reviewed ones. Two commits follow it. `473a5ee` corrects one comment. `e28d5f2` shortens a test that was too slow on GitHub.

- Task: `docs/plans/2026-12-30-U02-one-undo-task.md`. The owner dropped the rule that undo never takes back another device's act, and approved five changes to the design on 2026-12-30.
- Roles: Codex (`gpt-6.2-sol`) implemented; Claude reviewed. No correction ran.
- Cost: Codex read 10.4 million tokens, 10.2 million of them cached: 1.5 for the task review and 8.9 for the implementation. Claude cost $0.79 for one code review. The estimate was 10 to 16
  million and $1 to $2, with one correction.

| Review | Findings | Disposition |
| --- | --- | --- |
| Task, `myafeb1x-37w5uh` | 4 major, 5 minor | all accepted. The first asked whether games saved with U01's rule need a way back. None exists, so the coordinator settled it |
| Code, `myagjil9-c2p8v2` | 1 minor | a wrong comment on `EntryId.device`, which the coordinator had found too. Overruled in the session, by the owner's practice for minor findings, and corrected in `473a5ee`. Nobody else reviewed that line |

There was no second task review after the four major findings were settled.

## Which version each check ran on

| Check | Reviewed code, `55be99c` | With the comment, `473a5ee` | Landed, `e28d5f2` |
| --- | --- | --- | --- |
| `bun run check` | passed | passed | passed |
| `bun run test` | 3,011 tests | 3,011 | 3,011 |
| `bun run engine` | 2,532 tests | 2,532 | 2,532 |
| GitHub's timing | failed: menu group 9 took 1,437 ms of 1,250 | not run | passed, slowest 1,219 ms, an older test |
| 19 planted faults | all killed by a failed assertion | not run | all killed by a failed assertion |

Group 9 had two extra histories of 32 commands, and its own draws lacked only two cases under the new rule. Two histories of two commands reach both, and group 4 uses one of them. No minimum
changed. The owner approved the change, and nobody else reviewed it. The run waited in GitHub's queue for about three and a half hours, as did runs of the owner's other projects, so the failure came long after the review.

No real-game check was asked for or run. The real games have no undo.

## What the coordinator got wrong

- It told the owner that no test minimum goes down. Two do, by one each: the exports that must have a comment (818 to 817) and the properties (572 to 571), since `computerOf` and the field of
  `NothingToUndo` are gone. The owner approved both on 2026-12-30, after the coordinator listed every export and property removed and found nothing added in their place.
- U01 was built on a rule that the coordinator had put to the owner without a scene of use. The owner dropped it a day later.
- The design text of this task was committed after the linter alone. It was reviewed as prose before the push, and one row of the provenance table was corrected.
- The code review waited behind GitHub's queue for no reason.
- It read the ten groups with extra draws, and did not ask what the draws cost the slowest group. GitHub's run found it.
- Its script for the timing run reported success after it lost its connection. The coordinator asked GitHub before landing, and the script now fails unless the run passed.

A second reader found the first and the third.

## Proposals, none approved

1. A request to approve a rule that a scorer would notice describes one ordinary scene of use, with what the scorer sees.
2. A request for approval lists each pinned number that falls, with its old and new value and the reason.
3. Each refusal in a test table is run on a trial copy before the task review.
4. When a task changes the input of an existing test, it says which fault the test catches and shows that the new input still catches it.
5. A script that writes a record takes each result from a log, and stops when one is missing.
