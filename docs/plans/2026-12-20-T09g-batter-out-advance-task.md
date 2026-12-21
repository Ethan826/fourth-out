# T09g: a chained play whose batter is out on an advance

Task kind: a change to the out chain in Domain and to the Retrosheet writer,
with no change to the step. Source: "Found by T09f", item 2, in
`docs/backlog.md`. Spec: T09e ruling 1 (the chain), as T09f ruling 5 corrected
it, and T09a ruling 5 (a runner's out written as an advance).

## Task

The export refuses 35 games with `MissingBatterFielder`. Each has one play of
the same form: a fielded out whose main part holds only runners' groups, and
whose batter is then put out on a stated advance with a credit group in which
nobody erred:

- `36(1)/FO/DP.BX2(63)` (`CHN201009050`)
- `64(1)/FO/DP.BX1(43)` (`OAK201406150`)
- `32(3)/FO/DP.2-3;1-2;BX1(4)` (`WAS201004230`)
- `36(1)/FO/NDP/G3.BXH(432)(E6)` (`WAS201309172`)
- `5(2)/FO/G56/NDP.1-H(UR)(NR);BX3(E5)(325)` (`SDN201809140`)

The checker reads each as a `FieldedOut` with empty `fielders`, the runner's
out in his group, and the batter's stated outcome `out` with the groups the
text gives. The writer then refuses it. `mainOutOrigins`
(`src/domain/out-chain.ts:20-31`) returns no chain when any group on the
batter's outcome has no error in it (`hasOutCredits`, `:33-35`). T09e ruling 1
turned the chain off there to keep a scorer's putout credits on the batter's
outcome (section 13.9's M2, where `fielders` is not empty). With no chain and
no `fielders`, `writeResult` (`src/format/retrosheet/event.ts:181-184`)
refuses, since `chainSpellsResult` (`:165-168`) accepts a chain alone only with
a batter who is not out.

The files write this form as the main part's chain followed by the batter's
out as an advance, which is what the writer would emit for it with the chain
on.

## What the coordinator measured

Over the 2010 to 2019 and 2023 files, 39 plays in 39 games have this form: a
main part made only of runners' groups (`36(1)`, `5(2)`, `46(1)565(2)`), and a
batter advance `BX1`, `BX2`, `BX3` or `BXH` with at least one group in which
nobody erred. In the export after T08a6, 35 of the games are
`encodeRefused:MissingBatterFielder`, which is all of that category, and 4 end
earlier as `noPlacedRunnerBefore2020` (`CHN201909180`, `DET201109230`,
`MIA201809210`, `SDN201809280`). The batter advances: `BX2` with clean groups
only, 22 in the refused games; `BX1`, 11; a clean group beside an error group,
2 (`BXH(432)(E6)`, `BX3(E5)(325)`).

## Input domain

A `BatterPlay` whose result is `FieldedOut`, whose `fielders` is empty, and
whose batter's stated outcome is `out` at any base (first, second, third or
home) with one or more credit groups, at least one with no error in it. Every
other play keeps today's chain and today's refusals.

## Rulings

All are the coordinator's, settled.

1. **The chain** (narrows T09e ruling 1 and T09f ruling 5). In
   `mainOutOrigins`, a clean group on the batter's outcome turns the chain off
   only when the play's `fielders` is not empty or the batter's stated outcome
   is not `out`. For a play in the input domain, the chain is computed as for a
   batter with no groups: lead runner first, each joining by T09e ruling 1's
   test, so a runner whose group does not connect is left out of the chain and
   written as an advance. M2, with `fielders`, still returns no chain.
2. **The writer.** `chainSpellsResult` accepts a non-empty chain when the
   batter's stated outcome is `out` and holds a group with no error in it. The
   batter's outcome is written as an advance, as T09a ruling 5 and T09e ruling
   2 write every unchained out: `BX2(63)`, `BX1(4)`, `BXH(432)(E6)`,
   `BX3(E5)(325)`, with its groups in stored order and the other runners'
   advances in today's order. These stay refused as today:
   - a chain with no stated batter outcome, or a batter out with no group:
     `MissingBatterFielder` (`test/format/retrosheet-chain.test.ts:81-90`);
   - a batter out whose groups all hold an error: `MissingBatterFielder`;
   - a play in the input domain whose chain is empty: `MissingBatterFielder`;
   - a batter out with a clean group beside a group mixing a clean handler and
     an error: `OutAdvanceWithMixedCredit` (`src/format/retrosheet/advances.ts:89-95`).
3. **The projection's order** (applies T09e ruling 6, "`listed` follows the
   text"). The main part of a play in the input domain does not name the batter;
   the text names him first at his advance. So for such a play with a
   non-empty chain, `listed` (`src/features/export-play.ts:77-86`) puts the
   batter where the writer writes his advance, after the other unchained
   runners' advances (`5(2).1-H;BX3(E5)(325)` lists second, first, batter), and
   not after the chain, where `batterAndParts` (`:65-70`) puts a batter whose
   result defaults to an out. Every other play's order is unchanged.
4. **Replay and the checker.** The step does not read the chain, and
   `tools/chadwick/` does not change. The checker's report must equal the
   baseline's, game by game.
5. **Results.** The 35 games leave `encodeRefused:MissingBatterFielder`; each
   is listed with its new export result. Every other game's export result
   equals the baseline's: every game that agrees still agrees, and no game
   gains a refusal or an incomplete result.
6. **Running it.** The coordinator has put the reports from before the task in
   the worktree under the ignored `data/cwevent/`:
   `check-report-before-T09g.md` and `export-report-before-T09g.md`, each with
   its index of every game. The implementer runs `bun run chadwick:check` and
   then `bun run chadwick:export` if the sandbox allows them, and compares by
   game as rulings 4 and 5 say. For any run the sandbox refuses, the handoff
   says so, and the coordinator runs it, makes its comparison, and lists the 35
   games' new results.
7. **Fixtures.** The tests below use synthetic plays. The real games'
   translations come from the checker, which this task does not change; the
   run reports what each real game does.

## Tests

Each written play is asserted as the whole event field, marks included, and
each chain as the exact list of origins.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `mainOutOrigins` of `36(1)` with the batter out at second, group (6, 3), and empty `fielders`: `[First]` | the chain still off |
| The writer gives `36(1)/FO/DP.BX2(63)` for that play with the `FO` and `DP` marks | `MissingBatterFielder` |
| Batter out at first, group (4, 3), runner from first out at second (6, 4): `64(1).BX1(43)` | the rule limited to outs past first |
| Batter out at home with groups (4, 3, 2) then (E6): `36(1).BXH(432)(E6)` | the error group dropped or the groups reordered |
| Batter out at third with groups (E5) then (3, 2, 5), runner from second out at third (5), runner from first home with `UR` and `NR`, marks `FO`, a ground ball to 56 and `NDP`: `5(2)/FO/G56/NDP.1-H(UR)(NR);BX3(E5)(325)` | the clean group required first |
| Runner from third out at home (3, 2), runners from second and first advancing, batter out at first (4): `32(3).2-3;1-2;BX1(4)` | the other advances lost |
| Runners from second (5) and first (5, 4) out at the next base, connected, batter out at second (4, 3): `5(2)4(1).BX2(43)` | the chain limited to one runner |
| Runners from second (5) and first (6, 4) out at the next base, with groups that do not connect, batter out at second (4, 3): the runner from second chained and the runner from first written as an advance, as T09e ruling 1 decides | a disconnected runner chained |
| M2 (`fielders` (3), batter out at first with (6, 3), runner from first out at second with (3, 6)): no chain, as today | the chain turned on with `fielders` |
| The two cases of "refuses a chain with an uncredited batter out": still `MissingBatterFielder` | a batter out with no group accepted |
| A batter out at second whose only group is (E6), after `36(1)`: still `MissingBatterFielder` | any group accepted |
| A batter out at second with groups (6, 3) and (6, E3), after `36(1)`: `OutAdvanceWithMixedCredit` | the mixed group written as an out |
| A batter out at second with group (6, 3), empty `fielders`, and no runner's out to chain: `MissingBatterFielder` | an empty main part written |
| Each play above that is written, read back by the checker's credit reader, has the groups it was written from, by origin and in order | a written play that reads back otherwise |
| Through the public projection (`projectForExport`), one out, runners on second and first: runner from second forced at third (5), runner from first home, batter out at third (3, 2, 5), as the third out. The export is complete and its re-import scores the run, which needs the runner from first listed before the batter | the batter listed right after the chain, so the re-import puts the third out before the crossing |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code`
  and `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then the
  runs of ruling 6.
- Change `src/domain/out-chain.ts`, `src/format/retrosheet/event.ts`,
  `src/features/export-play.ts` for ruling 3, and their tests under
  `test/domain/`, `test/format/` and `test/features/`. Change nothing in
  `tools/chadwick/` and nothing under `docs/`. Raise the gates' minimums in
  `test/docs/` for any new export or property under `src/`.
- Existing tests that must pass unchanged:
  `test/domain/out-chain.test.ts` ("keeps the scorer's credits on the batter's
  stated out", `:35-43`), and every case in
  `test/format/retrosheet-chain.test.ts`. List any changed test in the handoff
  with its assertion before and after.
- Bare identity values follow AGENTS.md, "Identity values", in every line this
  task adds or changes.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
  Each new test within 1,250 ms alone (AGENTS.md, "Commands").
- Edit nothing under `data/` except what the runs write.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- The comparisons of rulings 4 and 5 hold, by the implementer or the
  coordinator.
- The handoff lists each changed test, and either each of the 35 games with its
  new export result or the note that the coordinator runs the export.

## Task review

Review `mxwpvv4v-9yoigd` (2026-12-20) had nine findings, each answered here:
F1, the checker is run and compared too (rulings 4 and 6); F2, the coordinator
lists the 35 results when it runs the export (ruling 6, "Done when"); F3, a
clean group beside a mixed one stays `OutAdvanceWithMixedCredit` (ruling 2,
tested); F4 and F8, the projection's order follows the text and is tested
through `projectForExport` on a play where the order decides a run (ruling 3);
F5, the fixtures are synthetic and the run reports the real games (ruling 7);
F6, an out with only error groups stays refused (tested); F7, connected and
disconnected two-runner chains (tested); F9, whole-field expectations with
marks, and read-back only of written plays.
