# Session record: S04c, warn before pitches move to another batter

Session `my945reg-kwzkwx`, tarlatan v0.3.18, Bun 1.5.0, opened on 2026-12-29 from `436576e`, closed finished the same day and landed as `43038ac`. The landed files are the same,
byte for byte, as the reviewed ones.

- Task: `docs/plans/2026-12-28-S04c-moved-pitches-task.md`, from the design `docs/plans/2026-12-27-click-entry-design.md`. The owner approved two changes to the design on 2026-12-29.
- The owner's condition for the run was a clean task review. The fourth had three minor findings, and the owner agreed to start without a fifth.
- Roles: Codex (`gpt-6.2-sol`) implemented and corrected; Claude reviewed.
- Rounds: both corrections used.
- Cost: Claude $1.96 for three reviews. Codex reported tokens only.

| Task review | Findings | Major |
| --- | --- | --- |
| 1 | 10 | 6 |
| 2 | 6 | 3 |
| 3 | 5 | 1 |
| 4 | 3 | 0 |

One finding of the second was accepted in part. The rest were accepted.

| Code review | Major, minor, nit | Disposition |
| --- | --- | --- |
| 1 | 2, 2, 0 | all fixed: random histories without inserts, corrections or retractions, no test for a batter read after the play, a guard that changed nothing, and an exclusion shown by nothing. The coordinator had found all four |
| 2 | 0, 2, 0 | both fixed: comments that left out the rule, and a bare infinity |
| 3 | 0, 0, 0 | passed |

## Which version each check ran on

| Check | First | After correction 1 | Landed |
| --- | --- | --- | --- |
| `bun run check` | passed | passed | passed |
| `bun run test` | 2,831 tests | 2,834 | 2,834 |
| `bun run engine` | 2,352 tests | 2,355 | 2,355 |
| Core tests on GitHub: run, slowest | 52601948461, 1,185 ms | 52604150237, 1,033 ms | 52606280879, 1,184 ms |
| Planted faults that fail an assertion | 38 of 40 | 40 of 40 | 40 of 40 |
| 60 real games | 4,213 of 4,213 acts agree | the same | the same |

Two of the first 40 faults changed nothing and were replaced before that count. The 227 older faults were not run, since they test click code that this task did not touch.

## Real games

Ten games from each of six files of 2023 (ANA, CHA, DET, MIL, PHI and SLN) have 1,485 automatic results with something after them. For each act below, the script's own model and `movedBy` gave the same list.

| Act | Tried | Refused | Moved something | Moved nothing |
| --- | --- | --- | --- | --- |
| The result taken back | 1,485 | 0 | 1,337 | 148 |
| The result cut to its pitch | 1,485 | 0 | 14 | 1,471 |
| Then an umpire's count for the refused pitch | 1,289 | 46 | 612 | 631 |

The other 196 cuts made the step refuse something other than a pitch, so they had no second act. The script made up all 1,289 counts: 0-2 in 869 and 3-0 in 420. The games come from the checker's replays, and
the script wrote each as a new ledger with a pitch and its automatic result in one act.

All 42 faults were run on the landed code. Two of them were added after the third review, for two new tests that no fault had exercised, and one of the 42 stands for no likely mistake. No second act in the real games
needed a search of more than one earlier ledger, so only written tests cover a longer one. Random histories write one event in each act; acts with several events are in the written tests only.

Codex read 12.6 million tokens, 11.9 million of them cached, over four task reviews, one implementation and two corrections.

## What the coordinator missed

A second reader found all but the first of these, and the owner was told before landing.

- The coordinator told the owner that comparing with the last known batter only applied the design. The task review said that it changed the design, and the owner then approved it.
- After that correction the coordinator made four commits without the retrospective that AGENTS.md asks for first.
- Reports on the real games left out the refused, untried and made-up counts.
- The reviewer was told that every row of the test table but two was met, when a planted fault had just shown a third gap.
- Codex's cost was not reported after each launch.

## Proposals, none approved

1. The script for the real games prints the sentence to report, with the depth of the search and the counts that were refused or made up or never tried.
2. The test table is filled in after the planted faults, with the fault that proves each row. New tests that no fault exercises are listed under it.
3. Each report after a launch gives its cost, for both clients.
4. A row in the list of rules says kept, changed or not touched, and a changed row goes to the owner before the task review.
5. When a ruling reads a design rule in its own way, both run on the same real games before the task review.
6. Before the first code review, the coordinator checks each new file against the code rules of AGENTS.md one by one.
7. A row for a generated test says which acts and events are drawn at random, and whether one act may hold several.
