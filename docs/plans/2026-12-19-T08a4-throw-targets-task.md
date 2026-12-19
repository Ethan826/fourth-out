# T08a4: the checker reads a throw's target base

Task kind: a change to the local check in `tools/chadwick`, with no change to
`src/`. Spec: T08a3's task (`docs/plans/2026-12-18-T08a3-checker-credits-task.md`),
whose ruling 5 this task changes for one form, and the grammar reference
(`docs/references/retrosheet-grammar.md`, "Layer 2: the event field").

## Task

T08a3's credit reader refuses any play whose text names the base a throw went
to (`tools/chadwick/credit-text.ts:54` and `:62`, `throwTarget`), and the play
keeps T08a's translation with no credits. That is 6,294 rows. After T09e, those
plays decide 579 games outright (and 120 more with an unread main-part error):
their outs have no credits, so the writer refuses them (`MissingOutFielders`),
or their errors are lost, so the exported game differs in outs ("What the newly
written games show" in `docs/backlog.md`).

The owner ruled on 2026-12-19 that the checker reads the target and drops it:
the domain keeps only whether a throw was a throwing error, as it already does
for a plain `/TH` and `(TH)`, and `cwevent` has no column for the target.
Keeping the target in the model is roadmap work, next to the grammar.

## What the coordinator measured

Over the 2010 to 2019 and 2023 files, the target appears in three places:

| Place | Lines | Example | Read today without the target as |
| --- | --- | --- | --- |
| A main-part modifier after an error | 2,265 | `E1/TH1/SH.3-H(UR)(NR);1-3;B-2` | `/TH`: the error is a throwing error |
| An error group on an advance | 2,060 | `SB2.1-3(E2/TH2)`, `D7.1-H;B-3(E6/THH)` | `(E2/TH)`: a throwing error |
| A group alone on an advance | 2,251 | `S7.2-H;B-2(THH)`, `S9.1X3(936);B-2(TH3)` | `(TH)`: no credit, skipped |

`tools/chadwick/event-text.ts:33` already accepts the target in an advance's
error group for T08a2's error readings.

## Input domain

The same files and CSVs as T08a3: 2010 to 2019 and 2023, `cwevent` 0.12.0. A
target is `1`, `2`, `3` or `H`. Any other form stays unread by name, and a play
with another unread form (`main:$E$` and the rest) stays unread as today.

## Rulings

All are the coordinator's, settled, under the owner's ruling above.

1. **Read the target and drop it.** In each place of the table, `TH` followed by
   `1`, `2`, `3` or `H` reads exactly as `TH` alone does today. Remove the
   `throwTarget` refusal. Nothing else in the reading changes.
2. **Counts.** `creditsNotRead:throwTarget` falls to zero or is removed; any row
   it covered that is now unread for another reason is counted under that
   reason. Existing reading names keep their meaning; T08a3 ruling 4's counts
   stay as they are.
3. **Results may change in one way,** as in T08a3 ruling 6: replay reads errors
   only where one lets a runner go past a balk's award
   (`src/features/awards.ts`). The coordinator compares the run's report with
   `~/Desktop/fourth-out-checks/runs/T08a4/check-report-before-T08a4.md`; each
   changed game is listed in the handoff with the error that changed it, and any
   other change is a finding.
4. **Running it.** The implementer runs `bun run chadwick:check` over every
   season, and `bun run chadwick:export` if the sandbox allows it; otherwise the
   handoff says so and the coordinator runs it. The export's kept report is
   `~/Desktop/fourth-out-checks/runs/T08a4/export-report-before-T08a4.md`; it
   lists every game under "All games".

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| `E1/TH1/SH`: one error by 1, a throwing error, as `E1/TH/SH` reads | the play unread, or the target read as a fielder |
| `SB2.1-3(E2/TH2)`: the runner's group (E2) with `throwingError`, as `(E2/TH)` | the group refused |
| `D7.1-H;B-3(E6/THH)`: `H` as a target, the same group | `THH` read as an unknown form |
| `S9.2-3;1X3(936);B-2(TH3)`: the out group (9, 3, 6), and `(TH3)` gives no credit | `(TH3)` read as a group, or the play unread |
| `S7.2-H;B-2(THH)`: no credit from the throw, the play read | the play counted `throwTarget` |
| The oracle agrees with Chadwick's columns on each row above (from a real CSV row) | a dropped target that changes a credit |
| A target with another unread form in the same play (`34E1/TH1`): counted under the other form | the play read in part |
| `TH4` or `THX`: unread by name | a malformed target read |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then the
  runs of ruling 4. Give, in the handoff, the credit counts, the unread forms,
  each game whose check result changed with the error that changed it, the
  export's table, and every game that moved from `agrees` against the kept
  export report.
- Change `tools/chadwick/` and `test/chadwick/`. Raise the gates' minimums in
  `test/docs/` for any new export, property or tagged error. Change nothing in
  `src/`.
- Existing tests that may change: those asserting the `throwTarget` refusal or
  its count. List each in the handoff with the assertion before and after.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- `creditsDiffer` stays 0 and `throwTarget` is no longer counted.
- No game that agreed in the kept export report differs after the task.
- The handoff has the counts, the changed results and the export table.
