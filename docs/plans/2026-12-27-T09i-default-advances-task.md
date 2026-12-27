# T09i: state every runner's advance in the exported line

Task kind: a bug fix in Features, with tests. Source: "Found by T09d", item 3, and
"Left by T09h", item 1, in `docs/backlog.md`, which are one defect.

## Task

When a play moves a runner by award or by default, the scorer need not say so:
replay moves him (section 7.7 of the event model). The export writes only what the
scorer stated, so with a runner on first a walk goes out as `W`. Retrosheet writes
`W.1-2`, and `cwevent` reads the bare form wrongly. State those advances in the
exported line.

## Evidence

Measured by the coordinator on 2026-12-27.

- In the 2010 to 2019 and 2023 files, 105,992 runners were moved this way: 58,635
  on walks, 426 on pitched or signaled intentional walks, 8,542 on hit batsmen, 266
  on interference, 2,195 on balks, 3,171 on ground-rule doubles and 32,757 on home
  runs. The event text states every one, as an advance or in a part such as `SB2`.
  Another 54,278 runners were on base and not forced on a walk, a hit batsman or
  interference; the text leaves out 53,553 of them.
- With the bases loaded, `cwevent` 0.12.0 reads each of `W`, `IW`, `HP`, `C/E2`, `BK`,
  `DGR` and `HR` with the wrong bases or score. After a bare `HR` it gives one run,
  where `HR.3-H;2-H;1-H` gives four.
- In 371 real games the coordinator removed the 1,504 plain advances that
  equal the default, then exported each game. `main` writes 340 of the 371 differently
  from the file with the advances stated. A prototype of ruling 1 writes all 371 the
  same. Tool: `~/Desktop/fourth-out-checks/tools/strip-advances.ts`.
- T09d found this on 2026-12-18 and filed it, and nobody scheduled it. The export
  report has shown it since then on the synthetic game `BAL202306280`: its bare `HR`
  scores one run in `cwevent` and two in replay. The real games do not show it,
  because their plays come from lines that already state every advance.

## Input domain

Every game `projectForExport` takes. The step refuses a third-out play with a
crossing that has no stated order, so a default crossing on such a play never
reaches the export. Text the writer refuses stays outside, as in T09c.

## Rulings

The owner approved rulings 1 to 3 on 2026-12-27. The rest are the coordinator's. All
are settled. Rulings 1 and 2 replace T09c's ruling 8 for these advances.

1. **What is added.** The line states the resolved destination of each runner on
   base who has no stated outcome, whom no part of the play names, and who does not
   stay on his base. The added outcome is plain: no credits, cause, order, run mark
   or RBI mark. This covers walks, both intentional walks, hit batsmen,
   interference, ground-rule doubles and balks. It also covers home runs, in and out of the park.
2. **What is not added.** A runner who stays is not mentioned. A runner whom a part
   moves is not repeated, so `W+SB2` stays as it is. The batter's own default is not
   written. A crossing that does not count is left out, stated or not. What the
   scorer did state is written as today, even beside a part that moves the same runner.
3. **Only the export changes.** The ledger and the handoff file keep what the scorer
   stated. In a game imported again, those advances are stated outcomes, so a later
   correction there does not recompute them (ruling R7 of the design). The game
   state is the same.
4. **Where.** `writtenPlay` in `src/features/export-play.ts` adds them from the play's
   resolution, before the re-import check, so the check covers the added text. Use
   `staysUnstated` and the part implications that exist; write no second rule for
   awards. Format is unchanged and still derives nothing (T09a).
5. **One bare value.** `export-divergence-walkoff.test.ts` changes here, so replace its
   `.join("")` as AGENTS.md, "Identity values", says.
6. **At landing**, the coordinator writes the change into sections 11.2 and 11.5 of
   the event model and keeps the exception for marked plays there. T09c's task gets a
   note that its ruling 8 is replaced for these advances. Both backlog items close.

## Tests

Exact text. Each "loaded" row follows three walks with nothing stated, whose own
lines are `W`, `W.1-2` and `W.2-3;1-2`. The coordinator ran each string on the
prototype.

| Play | Event field | Counterexample that would pass without it |
| --- | --- | --- |
| Loaded, walk | `W.3-H;2-3;1-2` | only the lead runner stated |
| Loaded, pitched intentional walk | `IW.3-H;2-3;1-2` | only plain walks covered |
| Runner on first, signaled intentional walk at 0-0 | `VVVV,IW.1-2` | the signaled form missed |
| Loaded, hit by pitch | `HP.3-H;2-3;1-2` | walks only |
| Loaded, catcher's interference | `C/E2.3-H;2-3;1-2` | the same |
| Loaded, ground-rule double | `DGR.3-H;2-H;1-3` | one base for every award |
| Loaded, home run | `HR.3-H;2-H;1-H` | the same |
| Loaded, inside-the-park home run to left | `HR7/IPHR.3-H;2-H;1-H` | only awards covered, since this run is a default |
| Loaded, balk | `BK.3-H;2-3;1-2` | batter plays only |
| Runner on second, walk | `W` | a runner who stays written as `2-2` |
| Loaded, walk with only the run from third stated | `W.3-H;2-3;1-2` | nothing added once one outcome is stated |
| Runner on first, walk with him stated at third | `W.1-3` | the default replacing the stated outcome |
| Runner on first, walk with a steal of second alongside | `W+SB2` | the runner named twice |
| Runner on first, steal of second | `SB2` | the same on a runner play |
| Runners on first and second, walk with a steal of third alongside | `W+SB3.1-2` | every added advance dropped when the play has a part |
| Ground-rule double after the runner from first took second following the pitch (`test/features/step-ground-rule-double.test.ts`) | `DGR.2-3` | two bases counted from where he now stands |
| Bottom of the ninth, tied, loaded, inside-the-park home run to left | `HR7/IPHR.3-H` | uncounted crossings written |

Two more facts:

- Stating a default changes nothing in the exported text. Test it over every case: the nine plays of ruling 1 (walk,
  pitched and signaled intentional walk, hit by pitch, interference, ground-rule
  double, home run in and out of the park, balk); each of the seven ways to
  have runners on; and every subset of the runners the play moves, stated plainly
  with the destination they get anyway. Each text equals the one with nothing
  stated. There are 26 cases for each of the ground-rule double, both home runs and the
  balk, and 19 for each of the other five, so the test asserts that it compared 199.
  Every export must encode and be complete. It fails on `main`. Split it by play if
  one test would pass 1,250 ms.
- A marked walk gets its advance and keeps its note directly after the line.

These existing tests change only by the added advances: three in
`export-lines.test.ts` (the substitution case, the trailing awards and the
mid-count pitching change), the four-kinds game in `export-divergence.test.ts`
(`BBBBB,W.1-2`), and the opening walks in `export-divergence-walkoff.test.ts`. No other
expected text changes. If one must, name it in the handoff.

If a row cannot be built because replay refuses it, say which and why in the
handoff, test the nearest case that can, and finish the rest. That does not make
the work incomplete.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Change `src/features/export-play.ts`, a new export file in `src/features/` if the
  first would pass 250 lines, and tests and support under `test/`. Change nothing in
  `src/domain/`, `src/format/`, `tools/` or `docs/`. The minimums in `test/docs/` may
  rise and may not fall.
- No cast, non-null assertion, `throw` or lint comment. Each new test within
  1,250 ms alone.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and
  `bun run engine`.
- The handoff lists each new export, the files changed, and each existing test
  changed.
- The coordinator alone runs these checks: `strip-advances.ts` over the real games
  gives the same text for every game. `chadwick:export` gives the same results for the
  real games as on `main`, and in the synthetic games `BAL202306280` changes from
  `differsFromReplay:after:battingScore` to `agrees`, with `HR.2-H`; nothing else
  changes but the elapsed time. For each loaded row, the bases and score `cwevent`
  gives after the play equal replay's. Mutants of rulings 1 and 2 each fail an
  assertion. A check the implementer cannot run is reported in plain words and does
  not make the work incomplete.

## Task review

Review `my66404z-78bhdc` (2026-12-27) had four findings, answered here: F1, the
synthetic game and the comparison of bases and score (Done when); F2, which
outcomes the property removes, now an exhaustive table (Tests); F3, three rows
(Tests); F4, T09c's ruling 8 and the older backlog item (Task, Rulings, ruling 6).
