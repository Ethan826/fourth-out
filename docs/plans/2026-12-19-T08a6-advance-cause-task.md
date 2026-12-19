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

1. **The cause.** For such an advance, the runner's stated outcome gets a
   `cause`: a `WildPitch` or `PassedBall` part, as the token says; no separate
   `WildPitch` or `PassedBall` part is added to the play for it. Count
   `read:advanceCause:WP` or `read:advanceCause:PB` once per advance. The
   main part's own runner parts are read as today. A play whose main part is
   itself `WP` or `PB` keeps today's translation.
2. **What this replaces.** T08a2 ruling 5's split and its counts
   (`read:advance:WP`, `read:advance:PB`) stop for these advances. A play that
   is not translated today only because of such a cause (`combinedRunnerPlay`,
   as in `SB3;SB2.1-2(WP)`) is translated under ruling 1; any other reason to
   leave it untranslated stays.
3. **Replay.** The step reads no outcome's `cause` today (the implementer shows
   where `cause` is read in `src/features/`, and that no replay rule depends on
   it), so the state each play derives must not change. If the step refuses a
   play translated under ruling 1, or derives a different state, that play
   keeps today's translation and is counted `advanceCauseKept`; the handoff
   lists each with its example.
4. **Results.** Every game's checker result must equal the baseline's, except
   the games of ruling 2 that become translated; each of those is listed with
   its new result.
5. **Running it.** The coordinator puts the reports from before the task in the
   worktree under the ignored `data/cwevent/`:
   `check-report-before-T08a6.md` and `export-report-before-T08a6.md`, each
   listing every game. The implementer runs `bun run chadwick:check` and
   compares by game; if the sandbox allows it, the implementer runs
   `bun run chadwick:export` and compares by game, and otherwise the handoff
   says so and the coordinator runs both comparisons it cannot.

## Tests

Each reading is asserted on the whole translated play: its parts in order, and
every stated outcome with its destination and `cause`.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `SB2.3-H(WP)(NR)`: one `StolenBase` part to second; the runner from third home with cause `WildPitch`; no `WildPitch` part; counted once | the separate part kept, or the cause dropped |
| `SB3.1-2(PB)`: the runner from first at second with cause `PassedBall` | the wrong kind |
| `K+SB2.B-1(WP)`: the strikeout, the alongside steal, and the batter at first with cause `WildPitch` | the batter's cause lost |
| `DI.1-3(WP)`: the indifference part and the cause on the runner from first | `DI` refused |
| `SB3;SB2.1-2(WP)`, untranslated today: two steal parts and the cause on the runner from first | still `combinedRunnerPlay` |
| `WP.2-3`: today's translation, unchanged | the rule applied to a plain wild pitch |
| `SB2.3-H` with no cause: today's translation | a cause invented |
| Replay of each translated play above derives the same state as today's translation | a cause that changes replay |
| The writer, given the translated `SB2.3-H(WP)(NR)`, writes `SB2.3-H(WP)(NR)` | `SB2;WP.3-H` |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then the
  runs of ruling 5. Give in the handoff the counts, every game whose checker
  result changed and why, and the export's table with every game that moved
  from `agrees`, or the note that the coordinator runs the export.
- Change `tools/chadwick/` and `test/chadwick/`. Raise the gates' minimums in
  `test/docs/` for any new export, property or tagged error. Change nothing in
  `src/`.
- Existing tests that may change: those asserting the split parts or
  `read:advance:WP` and `read:advance:PB` (T08a2's row for `SB2.3-H(WP)`). List
  each in the handoff with the assertion before and after.
- Bare identity values follow AGENTS.md, "Identity values", in every line this
  task adds or changes, assertions included.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`, and nothing under `data/` except what the runs
  write.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- Every game's checker result equals the baseline's, except as ruling 4 allows.
- Once the export has run, no game that agreed in the baseline differs.
- The handoff has the counts, the changed results and the export table, or the
  note that the coordinator runs the export.
