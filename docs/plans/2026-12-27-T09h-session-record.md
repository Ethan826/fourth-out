# Session record: T09h, a marked play written with a comment that names it

Session `my62i33w-k6xz35`, tarlatan v0.3.17, Bun 1.5.0, opened on 2026-12-27 from
`73cce8f`, closed finished the same day and landed as `9bbfd9f`. `tl account` finds
no path that landed from outside the session.

- Task: `docs/plans/2026-12-27-T09h-divergence-comment-task.md`. Spec: item 5 of the
  owner's design change of 2026-12-18.
- Roles: the owner's choice of 2026-12-27. Codex (`gpt-6.2-sol`) implemented; Claude
  reviewed.
- Rounds: no corrections.
- Cost: Claude $1.08 for the review. Codex reported tokens only.

| # | Client | Scope | Major, minor, nit | Disposition |
| --- | --- | --- | --- | --- |
| 1 | Claude | whole | 0, 2, 0 | overruled as minor under the owner's rule of 2026-12-13, and filed in "Left by T09h" |

The task review had nine findings, all answered in the task.

## What the owner decided

The owner approved four points on 2026-12-27, two of which change the design:

1. A short walk or strikeout keeps the true count in the count field. The design
   had put the umpire's count there for every kind. All 13 such lines in the real
   files keep the true count.
2. A game whose marked events are all written is a complete export, though import
   refuses those lines until the scorer puts the marks back.
3. The comment goes directly after the line that holds the marked event.
4. The four sentences now in section 7.10 of the event model.

## What the coordinator checked

- `bun run check`, `bun run test` (2,285 tests) and `bun run engine` (1,839 tests)
  pass.
- `chadwick:export` over the real games gives the same report as before apart from
  the elapsed time, and the 343 exported files have the same digests.
- `cwevent` 0.12.0 reads an exported game with all four kinds and gives one row for
  each play other than `NP`.
- Six mutants each fail an assertion: the notes before their line, the replay's count
  kept for a marked pitch, the mark not put back before the re-import check, marked
  plays not checked, their state not compared, and the batter's note before the
  pitches' notes.
- Speed: projecting and writing the 81 games of `2023BOS.EVA` takes 2.27 s of
  processor time against 2.25 s, an average of five runs each.
- On GitHub's runner no core test takes more than 862 ms.

## What the run found

- The export writes a walk without the forced runner's advance when the scorer did
  not state it, and `cwevent` then reads the bases wrongly. `main` did this before
  T09h. The real-game check missed it because its plays come from lines that already
  state every advance. "Left by T09h", item 1.
- Two generated-game tests timed out once in the implementer's run. "Left by T09h",
  item 4.
