# T08a5: a runner left on his base by the third out

Task kind: a change to the step in `src/features/`, the local check in
`tools/chadwick/`, and their tests. Spec: the design's section 7.7
(`docs/plans/2026-12-13-event-model-design.md`), as amended by the owner on
2026-12-19; T08a2's task (`docs/plans/2026-12-17-T08a2-checker-readings-task.md`),
whose ruling 4 this task changes; and T09c's ruling 8, under which the writer
writes only the outcomes a play states.

## Task

On a play whose outs end the half-inning by a force, such as `5(2)/FO/G56` with
runners on first and second, the files write the forced runner's advance
(`.1-2`) on 724 lines and leave it out on 141 (T08a2 ruling 4). Chadwick
leaves an unwritten runner on his base, beside the runner forced onto it
(`RUN1_DEST_ID` 1). The step cannot replay that: an unstated runner stays, and
two runners on one base is `RunnersOnOneBase` (`src/features/step-play.ts:41`,
`src/features/resolve.ts`). So T08a2's checker states him at the next base and
counts `forcedAdvanceOnThirdOut` (`tools/chadwick/outcomes.ts:121-142`; 222
advances on 215 rows in the current report, seven rows with two). The export
then writes every stated outcome, writes `1-2` where the original did not, and
`cwevent` reads the runner to second: 199 games differ in `RUN1_DEST_ID` after
T09f.

The owner ruled on 2026-12-19 (option B) that the step accepts such a runner:
on a play whose outs end the half-inning, an unstated runner who stays by
default is not refused for sharing a base. The design's section 7.7 now says
so. A collision the scorer states is still refused.

## Input domain

The step: any play. The change applies only where the play's outs bring the
half-inning to three outs (`outsPerHalf`) and the base is shared by a runner
whose outcome is unstated and resolves to staying. The checker: the files and
CSVs of T08a2; only rows `forcedAdvances` adjusts change.

## Rulings

1. **The step** (owner's ruling). On a play whose outs bring the half to three,
   `RunnersOnOneBase` is not raised for a base when one of the runners on it is
   unstated and stays by default. It is raised as today for any other shared
   base, including one where every runner on it is stated (`1-1` beside
   `B-1`), and on every play that does not end the half. Nothing else in the
   step changes; the bases clear at the end of the half as today.
2. **The checker.** Where `forcedAdvances` now moves a runner to the next base,
   it leaves that runner's outcome unstated instead, and counts
   `forcedRunnerLeft` once per runner (replacing `forcedAdvanceOnThirdOut`). A
   runner whose line writes the advance (`5(2)/FO/G56.1-2`) is stated from the
   text, as today. There is no fallback: a play the step now refuses is a
   finding.
3. **Results.** Every game's checker result must equal the baseline's.
4. **The report.** `tools/chadwick/report.ts`'s description of the third-out
   inference (lines 95 to 102) says the runner is left unstated and why, and
   its test asserts the new wording and the new count's name.
5. **Running it.** The coordinator has put the reports from before the task in
   the worktree under the ignored `data/cwevent/`:
   `check-report-before-T08a5.md` and `export-report-before-T08a5.md`, each
   listing every game. The implementer runs `bun run chadwick:check` and
   compares by game; if the sandbox allows it, the implementer runs
   `bun run chadwick:export` and compares by game, and otherwise the handoff
   says so and the coordinator runs it. For each of the 199 games that differed
   in `RUN1_DEST_ID`, the handoff gives its new result and, where the game
   still differs, the first difference, so that the coordinator can confirm
   that the third-out difference itself is gone.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| Step: two out, runners on first and second, `5(2)` with the batter safe at first and the runner from first unstated: accepted, three outs, no run, the half ends | `RunnersOnOneBase` |
| Step: one out, bases loaded, the runner from second out at third and the runner from third out at home, the batter safe at first and the runner from first unstated (`5(2)2(3)/GDP`): accepted, the half ends | the exception tied to two outs before the play |
| Step: one out, runners on first and second, `5(2)` with the batter safe and the runner from first unstated: `RunnersOnOneBase`, as today | the exception applied off the third out |
| Step: two out, `5(2)` with the runner from first stated `1-1` and the batter `B-1`: `RunnersOnOneBase` | a stated collision accepted |
| Step: a run stated home on that third-out force: no run counts (as today) | a run counted |
| Checker: `5(2)/FO/G56` with two out, runners on first and second, `RUN1_DEST_ID` 1: the runner from first unstated, `forcedRunnerLeft` 1, and the game replays | the runner stated at second |
| Checker: `5(2)/FO/G56.1-2` with two out and `RUN1_DEST_ID` 2: stated at second from the text, no count | the stated advance dropped |
| Checker: one out with the same colliding destinations: today's translation and refusal, no count | the rule applied off the third out |
| Checker: bases loaded, `5(3)/FO` for the third out with nothing written: each forced runner behind the out unstated, counted per runner | only the runner from first handled |
| Checker: a one-out `5(2)2(3)/GDP/G5.B-1` that ends the half (as `ATL202305250` event 25): handled the same | a test that only looks at two outs before the play |
| Export: the translated play of the first checker row is written with no advance for the runner from first, and the projection's re-import accepts it | `1-2` written, or `reimportRefused` |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then the
  runs of ruling 5. Give in the handoff what ruling 5 asks, the counts, and
  every game whose checker result changed.
- Change the step's shared-base check in `src/features/` (and nothing else in
  `src/`), `tools/chadwick/`, and tests under `test/features/`,
  `test/chadwick/` and `test/format/`. Raise the gates' minimums in
  `test/docs/` for any new export, property or tagged error.
- Existing tests that may change: those asserting the stated advance on a
  third-out force (`test/chadwick/text-outcomes.test.ts:107-128`) and the
  report's wording (`test/chadwick/game.test.ts:216-247`). No existing step
  test may change. List each changed test in the handoff with the assertion
  before and after.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`, and nothing under `data/` except what the runs
  write.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- No game changed its checker result.
- Once the export has run, no game that agreed in the baseline differs, and
  the handoff accounts for each of the 199 games as ruling 5 asks.
- The handoff has the counts and the export table, or the note that the
  coordinator runs the export.

## Task review

Codex reviewed the first draft on 2026-12-19, with six findings, all accepted.
F1 found the draft's premise false: an unstated runner stays, so leaving him
unstated is `RunnersOnOneBase` (confirmed on `HOU201905090` event 68). The owner
chose to change the step (option B), which became ruling 1 and the amendment
to section 7.7. F2 became the export test with re-import. F3, the fallback, no
longer applies, since ruling 2 has none. F4 became the one-out tests, F5 the
per-game account in ruling 5, and F6 ruling 4.
