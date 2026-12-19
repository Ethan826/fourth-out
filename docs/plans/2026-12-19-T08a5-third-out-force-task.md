# T08a5: the third-out force leaves the forced runner unstated

Task kind: a change to the local check in `tools/chadwick/`, with no change to
`src/`. Spec: T08a2's task (`docs/plans/2026-12-17-T08a2-checker-readings-task.md`),
whose ruling 4 this task changes, and T09c's ruling 8, under which the writer
writes only the outcomes a play states.

## Task

On a play that makes the third out by a force, such as `5(2)/FO/G56` with
runners on first and second, the files write the forced runner's advance
(`.1-2`) on 724 lines and leave it out on 141 (T08a2 ruling 4). Chadwick
leaves an unwritten runner on first, beside the batter (`RUN1_DEST_ID` 1).
T08a2's checker states that runner at the next base and counts
`forcedAdvanceOnThirdOut` (`tools/chadwick/outcomes.ts:121-142`; 222 in the
current report), since the model cannot hold two runners on first. The export
then writes every stated outcome, so it writes `1-2` where the original did
not, and `cwevent` reads the runner to second. That accounts for 199 games
that differ in `RUN1_DEST_ID` after T09f, all in this one form ("What the newly
written games show" and "Found by T09f" in `docs/backlog.md`).

## Input domain

The same files and CSVs as T08a2: 2010 to 2019 and 2023, `cwevent` 0.12.0.
Only rows that `forcedAdvances` adjusts change.

## Rulings

All are the coordinator's, settled.

1. **Leave the runner unstated.** Where `forcedAdvances` now moves a runner to
   the next base, leave that runner's outcome unstated instead, and keep
   counting `forcedAdvanceOnThirdOut`. A runner whose line writes the advance
   (`5(2)/FO/G56.1-2`) is stated as today, from the text.
2. **The step's default.** The play's result is the state replay derives with
   the runner unstated. If the step refuses such a play, or derives a state
   that differs from today's, the row keeps today's stated translation and is
   counted under a new name, `forcedAdvanceStated`; the handoff gives how many
   and an example.
3. **Results.** Every game's checker result must equal the baseline's. A
   changed result is a finding.
4. **Running it.** The coordinator puts the reports from before the task in
   the worktree under the ignored `data/cwevent/`:
   `check-report-before-T08a5.md` and `export-report-before-T08a5.md`, each
   listing every game. The implementer runs `bun run chadwick:check` and
   compares by game; if the sandbox allows it, the implementer runs
   `bun run chadwick:export` and compares by game, and otherwise the handoff
   says so and the coordinator runs it.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| `5(2)/FO/G56` with two out, runners on first and second, `RUN1_DEST_ID` 1: the runner from first unstated, counted `forcedAdvanceOnThirdOut`, and replay puts him on second | the runner stated at second |
| `5(2)/FO/G56.1-2` with two out: the runner stated at second from the text, nothing counted | the stated advance dropped |
| `5(2)/FO/G56` with one out: unchanged from today | the rule applied off the third out |
| Bases loaded, `5(3)/FO` for the third out with no advances written: each forced runner behind the out unstated | only the runner from first handled |
| The writer, given the translated play of the first row, writes no advance for the runner from first | `1-2` written |
| A case where the step would refuse the unstated runner, if one exists: `forcedAdvanceStated` and today's translation | the play refused |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then the
  runs of ruling 4. Give, in the handoff, the counts, every game whose checker
  result changed, and the export's table with every game that moved from
  `agrees`, or say that the coordinator must run the export.
- Change `tools/chadwick/` and `test/chadwick/`. Raise the gates' minimums in
  `test/docs/` for any new export, property or tagged error. Change nothing in
  `src/`.
- Existing tests that may change: those asserting the stated advance on a
  third-out force (`test/chadwick/text-outcomes.test.ts:125` and its table).
  List each in the handoff with the assertion before and after.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`, and nothing under `data/` except what the runs
  write.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- No game changed its checker result.
- Once the export has run, no game that agreed in the baseline differs, and the
  199 games that differ in `RUN1_DEST_ID` are listed with their new results.
- The handoff has the counts and the export table, or the note that the
  coordinator runs the export.
