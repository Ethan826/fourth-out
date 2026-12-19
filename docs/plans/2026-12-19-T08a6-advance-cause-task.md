# T08a6: an advance's wild pitch or passed ball is its cause

Task kind: a change to the local check in `tools/chadwick/`, with no change to
`src/`. Spec: T08a2's task (`docs/plans/2026-12-17-T08a2-checker-readings-task.md`),
whose ruling 5 this task changes; the design's outcome field `cause`
(`src/domain/outcomes.ts:61-64`, a runner part, and section 7.5); and T09a's
ruling 5, under which the writer spells a stated cause after the advance
(`.3-H(WP)`).

## Task

The files write a runner's advance on a wild pitch or passed ball during
another runner play as a cause on that advance: `SB2.3-H(WP)(NR)`,
`SB3.1-2(PB)`, `K+SB2.B-1(WP)`, `DI.1-3(WP)`. T08a2's checker translates the
cause as a separate part beside the steal (`tools/chadwick/translate.ts:74-78`,
from Chadwick's `WP_FL` and `PB_FL`, with `mixedPart` at `:185-212` checking
that the marked advance is another runner's). The writer then writes two
parts, `SB2;WP.3-H`, which `cwevent` reads as a different event, and the run
is counted otherwise. Plays it cannot split this way are not translated
(`combinedRunnerPlay`).

## What the coordinator measured

Over the 2010 to 2019 and 2023 files, 98 advances in 97 games have a `(WP)` or
`(PB)` cause:

| Main part | `(WP)` | `(PB)` |
| --- | --- | --- |
| `SB%` | 70 | 12 |
| `K+SB%` | 7 | 3 |
| `DI` | 4 | 1 |
| `WP` | 1 | none |

In the export after T08a5, those 97 games are: 38
`rowNotTranslated:combinedRunnerPlay`, 46 differing (27 in the batting side's
score, 13 in the runner on first, 6 in outs), 6 agreeing, and 7 others. The
coordinator's first-difference check on three of them (`ARI201510040`,
`NYA201608070`, `COL201808240`) found the split each time ("Found by T09f",
item 3).

## Input domain

The files and CSVs of T08a2. An advance whose own parenthesized groups include
exactly one of `(WP)` and `(PB)`, on a play whose main part is a runner play
(`SB%`, `CS%`, `PO%`, `POCS%`, `DI`, `OA`, `BK`) or a strikeout or walk with
one (`K+SB2`).

## Rulings

All are the coordinator's, settled.

1. **The cause.** For each such advance, the runner's stated outcome gets a
   `cause`: a `WildPitch` or `PassedBall` part, as the token says. Count
   `read:advanceCause:WP` or `read:advanceCause:PB` once per advance
   (`SB2.3-H(WP)(NR);1-3(WP)` counts two). The play's other parts and outcomes,
   credits included, are read as today.
2. **The flags.** Chadwick's `WP_FL` and `PB_FL` tell that a wild pitch or
   passed ball happened on the play; the text's cause says which advance it
   moved. When every `(WP)` or `(PB)` the flag stands for is an advance's
   cause under ruling 1, the flag adds a separate part no longer (`translate.ts:76-77`).
   Unchanged: a main or alongside part that is itself `WP` or `PB` (`WP.2-3`,
   `WP.1-2(WP)`, `K+PB`), which keeps today's translation, its `(WP)` group
   included; a flag with no cause in the text, which adds its part as today;
   both flags set, which stays `wildPitchAndPassedBall`; and any disagreement
   between text and columns, which keeps T08a2's column reading and its counts.
3. **What becomes translated.** T08a2 ruling 5's split and its counts
   (`read:advance:WP`, `read:advance:PB`) stop for these advances. A play left
   untranslated today only because of such a cause (`combinedRunnerPlay`, as in
   `SB3;SB2.1-2(WP)`) is translated under ruling 1; any other reason stays.
4. **Replay.** The step never reads an outcome's `cause` (only ledger retractions read
   a field named `cause`: `src/features/copies.ts:73-76`, `fields.ts:67`), and
   `WildPitch` and `PassedBall` imply no destination
   (`src/domain/runner-parts.ts:106-132`). So for a play translated today, the
   new translation and today's, each fully credited, applied to the same state
   with the same event reference, derive the same state. For a play newly
   translated under ruling 3, its expected state is written out in its test. If
   the step refuses a play translated under ruling 1 or derives another state,
   that play keeps today's translation or refusal, with only today's counts
   and one committed event, and is counted `advanceCauseKept`; the handoff lists
   each with its example.
5. **Results.** The game inventories are identical. Every game's checker result
   (its category, its event and its file line) equals the baseline's, except the games
   ruling 3 newly translates, each listed with its new result. Every game that
   agrees in the export baseline still agrees; a refusal or an incomplete
   result there is a regression.
6. **The report.** The new reading names join `textReadings`
   (`tools/chadwick/game.ts:18-22`) so each play's evidence shows them; the old
   names stay for the plays that keep them.
7. **Running it.** The coordinator has put the reports from before the task in
   the worktree under the ignored `data/cwevent/`:
   `check-report-before-T08a6.md` and `export-report-before-T08a6.md`, each
   listing every game. The implementer runs `bun run chadwick:check` and
   `bun run chadwick:export` if the sandbox allows them and compares as ruling
   5 says; for either run the sandbox refuses, the handoff says so, and the
   coordinator runs it and makes its comparison.

## Tests

Each reading is asserted on the whole translated play: its parts in order,
every stated outcome with its destination, credits and `cause`, and the exact
counts.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `SB2.3-H(WP)(NR)`: one `StolenBase` part to second; the runner from third home with cause `WildPitch`; the stealing runner at second, no cause; no `WildPitch` part; `read:advanceCause:WP` 1 and no `read:advance:WP` | the separate part kept, or the cause dropped |
| `SB2.3-H(WP)(NR);1-3(WP)`: two causes, counted two | one cause per play |
| `SB3.1-2(PB)`: the runner from first at second with cause `PassedBall` | the wrong kind |
| `K+SB2.B-1(WP)` with two out and first occupied, after a legal third strike: the strikeout, the alongside steal, and the batter at first with cause `WildPitch` | the batter's cause lost |
| `W+SB2.3-H(WP)`, `CS2(26).3-H(PB)`, `PO1(13).2-3(WP)`, `OA.1-2(WP)` and `BK.1-2;2-3(WP)` if the step allows it: the cause on the marked advance, the main part as today | the rule limited to `SB` |
| `DI.1-3(WP)`, untranslated or translated today: the indifference part and the cause on the runner from first; its expected state written out | `DI` refused |
| `SB3;SB2.1-2(WP)`, untranslated today: steal parts to second then third, the cause on the runner from first; its expected state written out | still `combinedRunnerPlay` |
| `WP.2-3` and `WP.1-2(WP)`: today's translation, unchanged | the rule applied to a main `WP` |
| `SB2.3-H` with no cause: today's translation and counts | a cause invented |
| The existing code-9 steal and unset-`PB_FL` fixtures (`test/chadwick/text-outcomes.test.ts:132-153`): their translation by ruling 2 | a flag ignored, or a part doubled |
| `SB2.3-H(WP)(E2)`: the cause and the credit group both on the runner's outcome | a credit lost |
| Both flags set: still `wildPitchAndPassedBall` | the refusal dropped |
| A play the step refuses with the cause (if none exists in the corpus, a synthetic one): today's event or refusal, today's counts, and `advanceCauseKept` 1 | a half-applied play |
| For each previously translated play above, the new and the old fully credited events give the same state from the same state | a cause that changes replay |
| The writer, given the translated `SB2.3-H(WP)(NR)`, writes `SB2.3-H(WP);1-2` (T09a ruling 5's spelling; the checker does not read `(NR)`) | `SB2;WP.3-H` |
| The report: a play's evidence names `read:advanceCause:WP` with its event and file line | the new name missing from the per-play list |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then the
  runs of ruling 7. Give in the handoff the counts, every game whose checker
  result changed and why, and the export's table with every game that moved
  from `agrees`, or the note that the coordinator runs the export.
- Change `tools/chadwick/` and `test/chadwick/`. Raise the gates' minimums in
  `test/docs/` for any new export, property or tagged error. Change nothing in
  `src/`.
- Existing tests that may change: the three cases at
  `test/chadwick/text-outcomes.test.ts:132-153`, and the double-steal refusal at
  `:155-163`, which ruling 3 reverses. `test/chadwick/translate.test.ts:102-114`,
  `:121-124` and `:143-149` (flag-only translation, both flags, `K+PB`) must
  pass unchanged. List each changed test in the handoff with the assertion
  before and after.
- Bare identity values follow AGENTS.md, "Identity values", in every line this
  task adds or changes, assertions included.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`, and nothing under `data/` except what the runs
  write.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- The comparisons of ruling 5 hold, by the implementer or the coordinator.
- The handoff has the counts, the changed results and the export table, or the
  note that the coordinator runs the export.

## Task review

Codex reviewed this task on 2026-12-19, with seven findings, all accepted,
none needing the owner. F1 became ruling 7. F2 corrected the writer test to
T09a's spelling, since the checker reads no `(NR)`. F3 became ruling 4's
comparison and written-out states. F4 became ruling 2. F5 and F6 became the
added tests and ruling 6, and F7 ruling 5.
