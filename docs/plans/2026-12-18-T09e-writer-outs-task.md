# T09e: the writer spells outs as the files do

Task kind: a change to the Retrosheet writer in `src/format/retrosheet/`, with
its tests under `test/format/`, and a rerun of the local export check. Spec:
T09a's task (`docs/plans/2026-12-18-T09a-retrosheet-writer-task.md`), whose
rulings 4 to 6 this task changes, T08a3's task
(`docs/plans/2026-12-18-T08a3-checker-credits-task.md`), whose rulings 1 and 2
say where each credit sits, and the grammar reference
(`docs/references/retrosheet-grammar.md`, "Layer 2: the event field").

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
   runner's out as an advance: `64(1)3/GDP` becomes `43/GDP.1X2(64)`, a form the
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
`POCS2(13E4).3-H(UR);1-2` (1,632 lines).

## Input domain

Any `PlayRecord` the projection makes (T09c), from a real game or the
synthetic season. A play the rules below cannot spell is refused by name with
its record index and field path; nothing is written for it in a form the files
never use.

## Rulings

All settled. Ruling 3 is the owner's (2026-12-18); the rest are the
coordinator's.

1. **The main-part chain** (a fielded out only, `BatterResult.FieldedOut`).
   Take the runners whose stated outcome is `out` at the next base (first to
   second, second to third, third to home) and whose credit group has no error,
   lead runner first. A runner joins the chain when it is empty or his group
   starts with the previous putout fielder. If the batter is out (his
   `fielders` not empty), his group must start with the last chained putout
   fielder; if it does not, every runner goes back to the advances. The chain
   is written as each group's handlers then `(1)`, `(2)` or `(3)`, and the
   batter's group last with no origin. A group after the first is written
   without its first fielder, which the reader takes from the previous putout
   (T08a3 ruling 1), unless the group has one fielder: `64(1)3`, `36(1)3`,
   `5(2)4(1)3`, `36(1)` with the batter safe. A runner in the chain has no
   advance for his out.
2. **Every other runner out** is an advance, as T09a ruling 5 writes it:
   `7/FDP.1X2(74)`, `3/GDP.1X2(36)`, `S9.1X3(95)`, `K.BX1(23)`.
3. **An out with no fielders is refused** (owner). A runner's or the batter's
   `out` outcome with no credit group, where no runner part holds the out, is a
   new tagged error, `MissingOutFielders`, with the path
   `play.runners.<origin>.credits`. A fielded out with empty `fielders` and no
   runner in the chain stays `MissingBatterFielder`.
4. **An error that cancels a part's out.** A `CS`, `PO` or `POCS` part with no
   `fielders`, whose runner's stated outcome is `reached` or `home` with a group
   holding an error, is written with that group in the part's parentheses
   (`CS2(2E4)`, `PO1(E1)`, `POCS2(13E4)`), and the runner's advance is then
   written with no group (`.1-3`). With no such group, the part stays
   `MissingRunnerFielders`.
5. **Out of scope.** The two games refused `OutAdvanceWithMixedCredit`
   (`BAL201306270`, `BAL202308280`) stay refused; writing every runner who
   moves is the next task (item 3).

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| Batter (4, 3), runner from first out at second (6, 4): `64(1)3/GDP` | `43/GDP.1X2(64)`, or `64(1)43` |
| Batter (6, 3), runner (3, 6): `36(1)3/GDP` | the batter's group written whole, or the runner left as an advance |
| Batter safe, runner (3, 6): `36(1)/FO`, no batter advance written | `MissingBatterFielder` |
| Triple play, runners from second (5) and first (5, 4), batter (4, 3): `5(2)4(1)3/GTP` | groups not chained, or runners in the wrong order |
| Batter (3), runner from first (3, 6): `3/GDP.1X2(36)` | `36(1)3`, which reads back as the batter (6, 3) |
| Batter (7), runner from first out at second (7, 4): `7/FDP.1X2(74)` | the runner chained after a catch |
| Runner from second out at second (5, 4): `5/LDP.2X2(54)` | a runner out at his own base chained |
| A runner out with no group: `MissingOutFielders` at `play.runners.first.credits` | `1X2` written |
| `CS2` part with no fielders, runner reached third with (2, E4): `CS2(2E4).1-3` | `MissingRunnerFielders`, or `CS2.1X3(2E4)` |
| `PO1` part with no fielders, runner reached second with (E1): `PO1(E1).1-2` | the group written on the advance |
| `CS2` part with no fielders and no error group: `MissingRunnerFielders` | a bare `CS2` |
| Every chained play, read back by the checker's credit reader, has the credits it was written from | a chain that reads back with an extra assist |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code`
  and `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. Then
  run `bun run chadwick:export` over every season and give, in the handoff,
  its table of results, the time, and every game whose result moved from
  `agrees` to anything else, with the play.
- Change `src/format/retrosheet/` and its tests under `test/format/`; a test
  that reads written text back may use `tools/chadwick/`'s credit reader.
  Register the new error where T09a's errors are listed, and raise the gates'
  minimums in `test/docs/` for new exports, properties and tagged errors.
  Change nothing else in `src/`.
- Existing writer tests that assert today's advance spelling of a runner's out
  on a fielded out may change to the chain; list each in the handoff with the
  text before and after.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- `bun run chadwick:export` refuses no game with `MissingBatterFielder` or
  `MissingRunnerFielders` that ruling 1 or 4 can spell, and no game that agreed
  before this task differs after it. A game whose score or outs now differ
  because of the order the chain writes is a finding: `cwevent` can decide a
  run on an inning-ending play by the text order of the outs
  (`docs/references/retrosheet-grammar.md`, on `36(1)3/GDP/G3S.3-H(NR)`).
- The handoff has the export table and the changed tests.
