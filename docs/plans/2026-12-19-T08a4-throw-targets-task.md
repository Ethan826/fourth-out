# T08a4: the checker reads a throw's target base

Task kind: a change to the local check in `tools/chadwick`, with no change to
`src/`. Spec: T08a3's task (`docs/plans/2026-12-18-T08a3-checker-credits-task.md`),
whose ruling 5 this task changes for one form, and the grammar reference
(`docs/references/retrosheet-grammar.md`, "Layer 2: the event field").

## Task

T08a3's credit reader refuses any play whose text names the base a throw went
to (`tools/chadwick/credit-text.ts:54` and `:62`, `throwTarget`), and the play
keeps T08a's translation with no credits. After T09e, those plays decide 579
games outright, and 120 more along with an unread main-part error: their outs
have no credits, so the writer refuses them (`MissingOutFielders`), or their
errors are lost, so the exported game differs in outs ("What the newly written
games show" in `docs/backlog.md`).

The owner ruled on 2026-12-19 that the checker reads the target and drops it:
each form reads exactly as the same form without the target reads today, and
`cwevent` has no column for the target. Keeping the target in the model is
roadmap work, next to the grammar.

## What was measured

Over the 2010 to 2019 and 2023 CSVs, 6,464 rows name a target, in 6,576 places;
6,294 of those rows reached T08a3's credit reader and were counted
`throwTarget`, and the rest were not translated for other reasons. The places:

| Place | Places | Example | Reads today without the target as |
| --- | --- | --- | --- |
| A main-part modifier | 2,265 | `E1/TH1/SH`, `FC1/TH2/SH.1-2`, `K+E2/TH1.B-1` | `/TH` |
| An error group on an advance | 2,060 | `SB2.1-3(E2/TH2)`, `D7/L78M+.1-H;B-3(E6/THH)` | `(E2/TH)` |
| A group alone on an advance | 2,251 | `S9/G4+.2-3;1X3(936);B-2(TH3)` | `(TH)`, no credit |

`tools/chadwick/event-text.ts:33` already accepts the target in an advance's
error group for T08a2's error readings. The task review ran the reader over all
6,464 rows with the target stripped: 6,460 agree with Chadwick's credits, none
differ, and 4 are unread `main:$E$`.

## Input domain

The same files and CSVs as T08a3: 2010 to 2019 and 2023, `cwevent` 0.12.0. A
target is one of `1`, `2`, `3` or `H`, as a whole token. Anything else after
`TH` (`TH4`, `THX`, `TH12`, `TH1X`) is a malformed target.

## Rulings

All are the coordinator's, settled, under the owner's ruling above.

1. **Read the target and drop it.** In each place of the table, `TH` followed by
   one target reads exactly as `TH` alone reads today, and nothing else in the
   reading changes. So `E1/TH1/SH` is the batter's error by 1 as `E1/TH/SH` is,
   with no new flag on the batter play (it has none); `K+E2/TH1.B-1` keeps the
   throwing error on the batter's outcome as `K+E2/TH.B-1` does; `(E2/TH2)` is
   `(E2/TH)`; `(TH3)` gives no credit as `(TH)` does. Remove the `throwTarget`
   refusal.
2. **A malformed target is unread by name** in every place, the main-part
   modifier included, which today ignores it: counted
   `creditsNotRead:throwTargetForm`, the play keeping its legacy translation in
   full, as T08a3 ruling 5 keeps any unread play.
3. **Counts.** T08a3 ruling 4's procedure is unchanged; its totals change.
   `creditsNotRead:throwTarget` is no longer counted. A row it covered that is
   now unread for another reason is counted under that reason. Existing reading
   names keep their meaning, `read:advanceError` included.
4. **Results may change in one way,** as in T08a3 ruling 6: replay reads errors
   only where one lets a runner go past a balk's award
   (`src/features/awards.ts`). Each changed game is listed in the handoff with
   the error that changed it; any other change is a finding.
5. **Baselines and runs.** The coordinator has put the reports from before this
   task in the worktree, under the ignored `data/cwevent/`:
   `check-report-before-T08a4.md` and `export-report-before-T08a4.md` (each
   lists every game under "All games"). The implementer runs
   `bun run chadwick:check` over every season and compares by game with the
   first. The implementer runs `bun run chadwick:export` too if the sandbox
   allows it, and compares by game with the second; otherwise the handoff says
   so, and the coordinator runs it and makes that comparison.

## Tests

Each fact is asserted on the whole translated play: every credit group with its
origin, handlers in order, `madeError` and `throwingError`. The oracle compares
only multisets, so these assertions are what pin the flags.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `E1/TH1/SH`, and `FC1/TH2/SH.1-2`: each reads as its form with plain `/TH` | the play unread, or the target read as a fielder |
| `K+E2/TH1.B-1`: the throwing error on the batter's outcome, as `K+E2/TH.B-1` | the flag lost on the path that keeps it |
| `SB2.1-3(E2/TH2)`: the runner's group (E2) with `throwingError` | the group refused |
| `D7/L78M+.1-H;B-3(E6/THH)` (2011MIL, CSV line 4079): `H` as a target | `THH` read as an unknown form |
| `S9/G4+.2-3;1X3(936);B-2(TH3)` (2010CIN, CSV line 1739): the out group (9, 3, 6); the batter's outcome has no group | `(TH3)` read as a group |
| Each of `1`, `2`, `3` and `H` in each of the three places reads as plain `TH` | one target value missed |
| `BK.1-3(E1/TH2)` (2011DET, CSV line 1541): the error kept, replay lets the runner pass the balk's award, `read:advanceError` counted as before | a dropped error that changes replay |
| The oracle agrees with Chadwick's columns on the real rows above | a dropped target that changes a credit |
| `TH4`, `THX`, `TH12` and `TH1X` in each place: `throwTargetForm`, legacy translation | a malformed target read |
| A play with a valid targeted advance error and another unread form (`34E1` in the main part): the exact legacy event, its error groups included, and the exact unread counts | the play read in part |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then the
  runs of ruling 5. Give, in the handoff, the credit counts, the unread forms,
  each game whose check result changed with the error that changed it, and the
  export's table with every game that moved from `agrees`, or say that the
  coordinator must run the export.
- Change `tools/chadwick/` and `test/chadwick/`. The three `throwTarget` cases in
  `test/chadwick/credits.test.ts` (lines 214 to 227) become read-credit
  assertions; that file is at 249 lines, so put the new tests in a new module.
  Raise the gates' minimums in `test/docs/` for any new export, property or
  tagged error. Change nothing in `src/`.
- List each changed existing test in the handoff with the assertion before and
  after.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`, and nothing under `data/` except what the runs
  write.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- `creditsDiffer` stays 0 and `throwTarget` is no longer counted.
- No game that agreed in the export baseline differs after the task.
- The handoff has the counts, the changed results and the export table, or
  the note that the coordinator runs the export.

## Task review

Codex reviewed this task on 2026-12-19 (`mxukoxb9-m2rdjv`), with eight findings,
all accepted. F1 became ruling 5 (baselines put in the worktree). F2 became
ruling 1: `E1/TH1/SH` reads as `E1/TH/SH` does, with no new flag, so the owner's
ruling needs no model change. F3 and F5 became "What was measured". F4 became
ruling 2. F6 and F7 became the tests, and F8 the rules.
