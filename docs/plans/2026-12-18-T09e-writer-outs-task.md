# T09e: the writer spells outs as the files do

Task kind: a change to the Retrosheet writer in `src/format/retrosheet/`, one
shared rule in `src/domain/`, the projection's order check in
`src/features/export-play.ts`, their tests, and a rerun of the local export
check. Spec: T09a's task (`docs/plans/2026-12-18-T09a-retrosheet-writer-task.md`),
whose rulings 4 to 6 this task changes; T09c's task
(`docs/plans/2026-12-18-T09c-export-projection-task.md`), whose ruling 9 this
task changes; T08a3's task (`docs/plans/2026-12-18-T08a3-checker-credits-task.md`),
whose rulings 1 and 2 say where the checker puts each credit; and the grammar
reference (`docs/references/retrosheet-grammar.md`, "Layer 2: the event
field").

## Task

T08a3 gave the checker's plays their fielding credits, and the export round
trip (`bun run chadwick:export`) now agrees on 4,981 games of 26,727, up from
331 (`docs/plans/2026-12-18-T08a3-session-record.md`). Most of the rest are
refused by the writer for two spellings it lacks. This is item 2 of "Found by
T09d" in `docs/backlog.md`.

1. **A runner's out in the main part.** On `36(1)/FO`, where the batter
   reaches, T08a3 leaves the batter play's `fielders` empty and puts (3, 6) on
   the runner's `out` outcome. The writer requires a fielder on every fielded
   out (`src/format/retrosheet/event.ts:100-103`) and refuses 18,311 games with
   `MissingBatterFielder`. Where it does write such a play, it writes the
   runner's out as an advance: `64(1)3/GDP` becomes `43/G/DP.1X2(64)`, a form the
   files use only for a runner put out after a catch or after the batter.
2. **An error that cancels a runner part's out.** On `CS2(2E4).1-3`, T08a3
   leaves the part's `fielders` empty and puts the group (2, E4) on the
   runner's `reached` outcome. The writer requires fielders on `CS`, `PO` and
   `POCS` (`src/format/retrosheet/parts.ts:24-26`) and refuses 948 games with
   `MissingRunnerFielders`.

The owner ruled on 2026-12-18 that an out the scorer recorded without the
fielders who made it is refused by name, never written without them: no real
file has one (0 of 17,919 out advances), and `cwevent` counts no out for it.

## What the coordinator measured

Over the 2010 to 2019 and 2023 event files (`data/retrosheet/`), on fielded
outs with no error in the main part:

| Runner's out | Main part | Advance |
| --- | --- | --- |
| forced, at the next base, the batter not out first | 81,373 | 363 (after a catch) |
| not forced | 8 | 1,095 |
| written after the batter's out (`3(B)6(1)`, `53/DP.2X3(35)`) | 1,666 | 2,868 |

The writer cannot see the bases (`PlayRecord` holds no state), so ruling 1
uses only the play's credits. Its rule agrees with the files on 85,903 of
87,373 runner outs (98.3%); the rest are spelled in the other form the files
also use, chiefly `3(B)6(1)/GDP` written as `3/GDP.1X2(36)`. Error-canceled
parts are always in the part's parentheses: `PO1(E1).1-2`, `CS2(2E4).1-3`,
`POCS2(13E4).3-H(UR);1-2` (1,632 lines). The scripts are in
`~/Desktop/fourth-out-checks/runs/T09e/`.

## Input domain

Any `PlayRecord` the projection makes (T09c), from a real game, the synthetic
season or a scorer. Two placements of the batter's out credits occur: the
checker's, with the putout fielders in the batter play's `fielders` and his
`out` outcome, if stated, holding none (T08a3 ruling 2); and a scorer's, with
groups on the `out` outcome too, which may differ from `fielders` (section
13.9's M2 in `test/support/worked/section-13-9.ts`). Every recorded credit is
written; none is dropped or reconciled. A play the rules below cannot spell is
refused by name with its record index and field path.

## Rulings

All settled. Ruling 4 is the owner's (2026-12-18); the rest are the
coordinator's.

1. **The chain, one rule in Domain.** Add a pure function beside
   `batterDefaultsToOut` in `src/domain/plays.ts` (or a new Domain module) that
   takes a batter play and returns the runner origins written in its main part,
   in order. The writer spells the chain from it, and the projection's `listed`
   (ruling 6) reads it, so the two cannot drift. It returns none unless the
   result is `FieldedOut` and the batter's stated outcome, if any, is without
   a credit group. Then, lead runner first (third, second, first), a runner
   joins when his stated outcome is `out` at the next base (first to second,
   second to third, third to home) with exactly one credit group, no error in
   it and no cause, and the chain is empty or his group starts with the
   previous putout fielder. If the batter play's `fielders` is not empty, it
   must start with the last chained putout fielder, or the function returns
   none.
2. **Spelling the chain.** Each chained runner's group, then `(1)`, `(2)` or
   `(3)`; then the batter's `fielders` with no origin. A group after the first
   is written without its first fielder, which the reader takes from the
   previous putout (T08a3 ruling 1), unless the group has one fielder or its
   second fielder equals the previous putout fielder; those are written whole
   (`(4, 4, 3)` after `64(1)` is `443`). So `64(1)3`, `36(1)3`, `5(2)4(1)3`,
   and `36(1)` with the batter safe. A chained runner has no advance; any other
   stated outcome, the batter's included (`36(1)/FO.B-1`), is written as an
   advance as today.
3. **Every other runner out** is an advance, as T09a ruling 5 writes it:
   `7/F/DP.1X2(74)`, `3/G/DP.1X2(36)`, `S9.1X3(95)`, `K.BX1(23)`.
4. **An out with no fielders is refused** (owner). A new tagged error,
   `MissingOutFielders`, path `play.runners.<origin>.credits`, for a stated
   `out` outcome with no credit group whose out nothing else credits. Credited
   elsewhere, and so not refused: the batter's out on `FieldedOut` with
   `fielders` or on `Strikeout` (`K.BX1`, `43/G.BX1`, as `ANA201004050` writes
   them today); a runner's out held by a part on the same play with fielders
   (`CS2(26).1X2`); an out whose cause is a credited part (`S.2X3(CS3(15))`).
   A cause part without fielders is `MissingRunnerFielders` first, as today. A
   `FieldedOut` with empty `fielders` and no chain stays `MissingBatterFielder`.
5. **An error that cancels a part's out.** For a `CS`, `PO` or `POCS` part with
   no `fielders`, in a runner play or in `alongside`: if the runner's stated
   outcome is `reached` or `home` and has a group holding an error, the first
   such group, in T09a's order, is written in the part's parentheses
   (`CS2(2E4)`, `PO1(E1)`, `POCS2(13E4)`). The rest of the outcome's groups
   stay on its advance in their order, with their `/TH` and every mark after them:
   `PO1(E1).1-H(E3/TH)(UR)(NR)`. With no such group, the part stays
   `MissingRunnerFielders`. A group on another runner's outcome is never moved.
6. **`listed` follows the text** (changes T09c ruling 9). The order is the
   chain's origins, then the batter when his result defaults to an out, then
   the parts' runners, then the stated outcomes in the writer's order. An
   origin is listed once, at its first mention. The re-import check therefore
   checks the order the writer emits; a play it then refuses is left out with
   its reason, as today.
7. **Running the export.** Before the first run, the coordinator has kept the
   current report as `~/Desktop/fourth-out-checks/runs/T09e/export-report-before-T09e.md`;
   every game is in it with its result. The implementer runs
   `bun run chadwick:export` over every season (it took 683 s) if the sandbox
   allows it (the run rewrites `data/` and calls `cwevent`); otherwise the
   handoff says so and the coordinator runs it, as in T09d.
8. **Out of scope.** The two games refused `OutAdvanceWithMixedCredit`
   (`BAL201306270`, `BAL202308280`) stay refused; writing every runner who
   moves is the next task (item 3). Modifiers keep T09a's spelling (`/G/DP`,
   not `/GDP`).

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| Batter `fielders` (4, 3), runner from first out at second (6, 4): `64(1)3/G/DP` | `43/G/DP.1X2(64)`, or `64(1)43` |
| Batter (6, 3), runner (3, 6): `36(1)3/G/DP` | the batter's group written whole |
| Batter safe with `B-1` stated, runner (3, 6): `36(1)/FO.B-1` | `MissingBatterFielder` |
| Runners from second (5) and first (5, 4), batter (4, 3): `5(2)4(1)3/G/TP` | groups not chained, or runners in the wrong order |
| Batter (3), runner (3, 6): `3/G/DP.1X2(36)` | `36(1)3`, which reads back as the batter (6, 3) |
| Batter (7), runner out at second (7, 4): `7/F/DP.1X2(74)` | the runner chained |
| Batter (5), runner from second out at second (5, 4): `5/L/DP.2X2(54)` | a runner out at his own base chained |
| Runners from second (6) and first (4, 3) whose groups do not connect: the second stays an advance | both chained, which reads back with an extra assist |
| Batter (4, 4, 3) after runner (6, 4): `64(1)443` | `64(1)43` |
| A runner out with one clean group and a separate error group, or with a cause: an advance | the error or cause lost |
| Scorer's placement (M2): batter `fielders` (3) and his `out` with (6, 3): no chain, every group written | a credit dropped |
| `K.BX1`, `43/G.BX1`, `CS2(26).1X2`, `S.2X3(CS3(15))`: written, no refusal | `MissingOutFielders` |
| A runner `out` with no group, at record index 3 of `encodeEventFile`, and a batter `out` after `S9` with no group: `MissingOutFielders` with that index and path | `1X2` written |
| `CS2` with no fielders, runner reached third with (2, E4): `CS2(2E4).1-3` | `MissingRunnerFielders`, or `CS2.1X3(2E4)` |
| `PO1` with no fielders, runner home with (E1) and (E3/TH), unearned, no RBI: `PO1(E1).1-H(E3/TH)(UR)(NR)` | the second group or the marks lost |
| `POCS2` and `K+CS2` (in `alongside`) with no fielders and an error group: the group in the part | only runner plays handled |
| `CS2` with no fielders whose error group is on another runner: `MissingRunnerFielders` | another runner's group moved |
| `listed` for `64(1)3`: first, then batter; for `36(1)/FO.B-1`: first, then batter | the batter listed first |
| A third-out double play with a run stated (`36(1)3/G/DP.3-H`) goes through the projection's check and is written or left out by that check | a play written whose re-import differs |
| Every chained play, read back by the checker's credit reader (`tools/chadwick/credit-text.ts`), has exactly the groups it was written from, by origin and in order | a chain that reads back with an extra or missing fielder |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code`
  and `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. Then
  run the export (ruling 7) and give, in the handoff, its table of results,
  the time, and every game whose result moved from `agrees` against the kept
  report, with the play.
- Change `src/format/retrosheet/`, the rule of ruling 1 in `src/domain/`, the
  `listed` order in `src/features/export-play.ts`, and tests under
  `test/format/`, `test/domain/` and `test/features/`; a test that reads
  written text back may import `tools/chadwick/`'s credit reader. Register the
  new error where T09a's errors are listed, and raise the gates' minimums in
  `test/docs/` for new exports, properties and tagged errors (now 592, 432 and
  76). Change nothing else in `src/`.
- Existing tests that may change: writer tests asserting the advance spelling
  of a runner's out on a fielded out (to the chain); the three `S.1X2` fixtures
  in `retrosheet-advances.test.ts`'s order and force-removal test, which gain
  the same credit group (`S.1X2(64)`) and keep asserting that `order` and
  `forceRemovedAtOut` do not change the text; and projection tests asserting
  `listed` for a chained play. List each in the handoff with the text before
  and after.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- The export refuses no game with `MissingBatterFielder` or
  `MissingRunnerFielders` that ruling 2 or 5 can spell. Every game that moved
  from `agrees` is listed with its play; each is a finding unless it is a
  `cwevent` reading of the chain's order that the coordinator accepts.
- The handoff has the export table and the changed tests.

## Task review

Codex reviewed this task on 2026-12-18 (`mxtsie8b-bk4267`), with ten findings,
all accepted. F1 and F2 became ruling 7 (the coordinator kept the report). F3
became ruling 4's list of outs credited elsewhere: `K.BX1` and `43/G.BX1`
agree today. F4 became ruling 1's single-group condition and ruling 2's whole
groups. F5 became ruling 5's first error group, with the rest kept. F6 became
rulings 1 and 6: one Domain rule read by both the writer and the projection,
since Format and Features may import only Domain. F7 became the input domain
and ruling 1's condition on the batter's outcome. F8 became T09a's modifier
spelling in the tests, F9 the added rows, and F10 the list of tests that may
change. The two points the review left to the owner are settled without a
product change: the check now follows the text it checks, and a scorer's
credits are all written.
