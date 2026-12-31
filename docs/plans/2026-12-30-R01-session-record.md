# Session record: R01, text files on disk and in memory

Session `myatj2y6-8d7ffd`, tarlatan v0.3.18, Bun 1.5.0, Effect 4.2.2, opened on 2026-12-30 from `e4587f1`, closed finished and landed as `c626478`. The files of that commit are the same, byte for byte,
as the tested ones. One small commit follows it, and is described under the third code review.

- Task: `docs/plans/2026-12-30-R01-text-files-task.md`. On 2026-12-30 the owner approved four changes to the design, and an exception from a formal proof for R01's claims only. On 2026-12-31, with the corrections below in front of them, they said that the exception stands.
- Roles: Codex (`gpt-6.2-sol`) implemented and corrected; Claude reviewed.
- Cost: Codex read 17.2 million tokens, 16.5 million of them cached in the implementation and the two corrections: 0.3 for the task review, 12.0 for the implementation, 3.6 and 1.3 for the corrections. Claude cost $4.07 for three
  code reviews. The estimate was 12 to 18 million and $1 to $3, with one correction.

| Review | Findings | Disposition |
| --- | --- | --- |
| Task, `myatacl3-cez4ho` | 6 major, 4 minor | all accepted, and settled in the task |
| Code 1, `myaux674-wg9do` | 5 major, 8 minor | all accepted and corrected. The major ones were gaps in the tests: the search did not compare a save's answer with the trouble that it had planted, never tried two troubles at one call, and the kill test slept where it should have written |
| Code 2, `myavup0r-e5ryy1` | 2 minor | both accepted and corrected, with one point of the coordinator's own: CI's recursion audit is limited to the core |
| Code 3, `myawbebk-4yhdun` | 2 minor | overruled in the session, by the owner's practice for minor findings. The audit of all of `src` now requires 176 files, in place of 108, in a commit of its own that nobody else reviewed. The other was a note in the backlog, which this record's commit closes |

There was no second task review after the six major findings were settled.

## Which version each check ran on

| Check | First version | After correction 1 | After correction 2, landed |
| --- | --- | --- | --- |
| `bun run check` | passed | passed | passed |
| `bun run test` | 3,047 tests | 3,049 | 3,049 |
| `bun run engine` | 2,532 tests | 2,532 | 2,532 |
| GitHub's timing | passed, slowest 856 ms | passed, slowest 734 ms | passed, slowest 1,090 ms, an older test |
| 500 kills on the real disk | none wrong, 280 inside a save | none wrong, 258 inside | none wrong, 280 inside |
| A save of 133 KB, median of 200 | 0.54 ms | 0.52 ms | 0.49 ms |
| Planted faults | 33 of 36 killed | 43 of 43 | 43 of 43 |

A planted fault counts as killed only when an assertion fails. Two of the first 36 tested a list of open folders that the first correction removed. One of the others was split in two, and eight are new.

The landed code is the tree of the last column. The commit after it changes one number in `tools/recursion/audit.sh`, and `bun run check` and `bun run test` ran again on that version with these records.

## What the kills can and cannot show

The coordinator ran its kill check on two unsafe writers that write over the file itself, after the third review.

| Unsafe writer | New files | One file replaced |
| --- | --- | --- |
| Writes the text in one call | 28 of 75 kills wrong | 0 of 150 |
| Writes it in two pieces | 47 of 75 | 79 of 150, where one broken file can also spoil the next round |

So the kills of the replacing writer do not notice an unsafe writer that writes in one call. The committed kill test has the same limit: with such a writer its replace trial failed twice, and only because no
temporary file was left. Its control stops half way through a write and waits there to be killed, so it shows that the test knows half a file, and not that a random kill finds one. The test of the order of
the file calls and the search do catch a write in place, however fast it is.

The search covers any number of saves in a row with up to two troubles in each. When the owner approved the exception from a proof, it was to cover four saves with one trouble each, or two saves with two. No real-game check was asked for or run, since this code knows
nothing about baseball.

## What the coordinator got wrong

- The step of `AGENTS.md` that matches each row of the test table with a named test, before the first code review, was skipped, and the owner was not told. Four rows were not met then: the search, the kill test,
  the waiting save and the second start in one process. The coordinator sent points on the first, the second and the last to the reviewer, from its planted faults and its reading. The reviewer found the rest. The table was made after the third review, and every row is met.
- The request for the exception from a proof said that nobody would know about "more than two problems in one save". That suggested that two had been tried. Only one trouble for each save had been tried, in runs of
  up to four saves, and no call that fails after it took effect. Both were first tried after the approval, and nothing was wrong.
- The task told the implementer to have CI's recursion audit cover Runtime. An open item of the backlog, "Left by V02" 1, said the opposite: when `src/` gets its first file outside the core, limit that audit to
  the core. The coordinator had not read the open items against the task. It found the item by luck during the second code review, while it drafted these records.
- Its planted fault for the lock switched off two checks at once. The first check caught the fault, so nobody saw that no test reached the second. The reviewer found that.
- Its first list of planted faults lacked three that the task names: writing in place, checking before the write, and a failed save called saved. All three were killed when it ran them.
- Its first control for the kill test had stopped by itself, and proved nothing. Its first small kill run called an empty folder broken. Its first merged search missed two planted faults. It corrected each
  one when it found it.

A second reader found the first two, and three errors in the first draft of this record. One was that it did not say what the control leaves open. It also asked that this record name the extra commit after the code.

## Proposals, none approved

1. The list of design rules that the coordinator makes before each task review also has a row for every open backlog item that names a file, a layer or a command that the task touches.
2. A planted fault changes one check only.
3. The coordinator compares its list of planted faults with the task's list before the first run.
4. The script that launches the first code review stops when the filled test table is missing.
5. A request for an exception lists what was tried, with its result from a log, apart from what will be tried.
