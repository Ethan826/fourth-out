# T09f: an error in the main part, read and written

Task kind: a change to the local check in `tools/chadwick/` and to the
Retrosheet writer in `src/format/retrosheet/`, with their tests. Spec: T08a3's
task (`docs/plans/2026-12-18-T08a3-checker-credits-task.md`), whose ruling 2
already places an error that cancels a runner's out; T09e's task
(`docs/plans/2026-12-18-T09e-writer-outs-task.md`), whose rulings 1 and 4 this
task extends to the batter; and the grammar reference
(`docs/references/retrosheet-grammar.md`, "Layer 2: the event field").

## Task

`3E1/G34` is a fielded out the batter would have made, which an error turned
into his reaching base: 3 fields and throws, 1 drops it. The checker does not
read it (`creditsNotRead:main:$E$`, 761 rows after T08a4), so the play keeps T08a's
translation, a fielded out by 3 with the batter safe at first, and the error is
lost. The export then writes `3/G.B-1`. After T09e, 563 games differ or are
refused because of this form alone, and 120 more along with a throw target
("What the newly written games show" in `docs/backlog.md`).

## What the coordinator measured

`cwevent` reads the form as a generic out (`EVENT_CD` 2) with no out
(`EVENT_OUTS_CT` 0), an assist to each fielder before the error and an error on
the last: `3E1/G34` has assist 3 and error 1. By shape, over the 2010 to 2019
and 2023 files (777 lines):

| Shape | Lines | Example |
| --- | --- | --- |
| no batter advance written | 593 | `3E1/G34`, `5E3/G56-` |
| `B-1` written | 111 | `3E1/G34.B-1` |
| the batter past first | 69 | `1E3/G13.B-2`, `3E1/G34.3-H(NR)(UR);B-2` |
| a `/TH` modifier | 4 | `3E4/TH/G34S.1-3`, `1E6/TH/G6S.B-2` |

Three lines also put a runner out (`3E1/G34S.2XH(152);1-2`). Three more are a
runner part with an extra `(UR)` group (`CSH(2E4)(UR).1-2`,
`POCSH(13E6)(UR).1-3`), which T08a3 counts as `main:CSH($E$)(UR)` and
`main:POCSH($E$)(UR)`; T08a3 already reads `CS2(2E4)` and the other
error-canceled parts.

## Input domain

The checker: the same files and CSVs as T08a3. The writer: any `PlayRecord` the
projection makes (T09c). A play outside the rulings stays unread or is refused
by name, as today.

## Rulings

All are the coordinator's, settled. They follow T08a3 ruling 2, which already
holds a runner's out canceled by an error, and the owner's ruling that every
out is written with its fielders.

1. **The reading.** A main part of one or more fielder digits, then `E` and one
   fielder (`3E1`, `34E1`), with any modifiers but a `/TH` or `/TH%` one, is a
   `FieldedOut` with empty `fielders`. The batter's stated outcome is `reached`
   or `home`, from the `BAT_DEST_ID` the checker already reads, and its first
   group holds every handler in order, the last with `madeError`, with no
   `throwingError` (`34E1`: 3, 4, then E1). Any other groups on the batter's
   advance follow in their order (`B-3(E1/TH)` keeps its throwing flag).
   Everything else in the play reads as today, and the existing refusals stay:
   `modifierError`, `throwTargetForm`, and any other unread form, which keeps
   the play's legacy translation in full.
2. **Not read here.** A main part `$E$` with a `/TH` or `/TH%` modifier stays
   unread as `main:$E$/TH`; `main:CSH($E$)(UR)` and `main:POCSH($E$)(UR)` stay
   unread as today.
3. **Replay.** The step already accepts a fielded out with the batter safe
   (`36(1)/FO.B-1`). Results may change only as in T08a3 ruling 6, where a newly
   read error lets a runner pass a balk's award; each changed game is listed.
4. **The writer.** A `FieldedOut` with empty `fielders`, no chain (ruling 5),
   and no `Throw` mark is written with a main-part error when the batter's
   stated outcome is `reached` or `home` and its groups, in their stored order
   (before T09a's `creditOrder` moves anything), are: a first group of one or
   more handlers who did not err, then exactly one who did, last, with no
   `throwingError`; then any groups each holding an error. The main part is the
   first group's digits with `E` before the last (`34E1`). The batter's advance
   holds the rest of his groups, its cause and its marks. It is left out when
   it goes to first and nothing is left on it, as 593 of the 704 lines that
   leave the batter at first write it (`3E1/G34`); otherwise it is written
   (`1E3/G13.B-2`, `3E1/G.B-3(E1/TH)`, `3E1/G.B-H(UR)`). Any other `FieldedOut`
   with empty `fielders` and no chain stays `MissingBatterFielder`, the shapes
   of the first group that the main part cannot hold included (two erring
   handlers, an error before a clean handler, a throwing flag, a `Throw` mark),
   and a batter outcome with a second group that holds no error, which the
   checker's placement refuses today.
5. **The chain with a batter's error** (corrects T09e ruling 1). T09e turns the
   chain off when the batter's stated outcome holds any credit group, to keep a
   scorer's putout credits on that outcome (section 13.9's M2). A group in which
   someone erred is not a putout credit: on `36(1)/FO/G34S.B-2(E6/TH1)` the
   batter reached first on the force and took second on a throwing error. So
   the chain is turned off when any group on the batter's outcome has no error
   in it, and stays on when every group has one. A chained play's batter
   advance is written as today, with its groups (`36(1)/FO.B-2(E6/TH)`). After
   T08a4, 303 of the export's 393 `MissingBatterFielder` refusals are this
   form; the handoff lists the rest by form.
6. **The projection's order.** `listed` puts the batter first for a fielded out
   (`batterDefaultsToOut`) and the main part names him first, so it does not
   change. It stays private (T09e's first review), and since a play whose other
   outcomes are all safe does not depend on the order, no test is added for it.
7. **Running it.** The baselines are in the worktree under the ignored
   `data/cwevent/`: `check-report-before-T09f.md` and
   `export-report-before-T09f.md`, each listing every game. The implementer
   runs `bun run chadwick:check` and compares by game. If the sandbox allows
   it, the implementer runs `bun run chadwick:export` and compares by game;
   otherwise the handoff says so, and the coordinator runs it and compares.

## Tests

Each reading is asserted on the whole translated play: every credit group with
its origin, handlers in order, `madeError` and `throwingError`, and the exact
unread counts. Fixtures are synthetic rows with their `cwevent` columns written
out (`EVENT_CD` 2, as every real `$E$` row has), so the suite does not read
`data/`.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `3E1/G34`: `FieldedOut`, empty `fielders`, batter reached first with (3, E1); assist 3, error 1, no putout | the legacy `3` with the error lost |
| `34E1/G34.2-3`: the group (3, 4, E1), two assists | only the last clean handler kept |
| `5E3/G56-` and `3E1/G34.B-1`: the same shape | `B-1` read as a second group |
| `1E3/G13.B-2`: batter reached second with (1, E3) | the batter left at first |
| `3E1/G3+.2-H(UR)(NR);B-3(E1/TH)`: the batter's groups (3, E1), then (E1) with `throwingError`; two errors on 1 | the second error, or its flag, lost |
| `3E1/G34S.2XH(152);1-2`: all three runners' destinations, the runner's out group (1, 5, 2) and the batter's group | the runner's out lost |
| `3E4/TH/G34S.1-3` and `1E6/TH1/G15.3-H(NR)(UR)`: unread `main:$E$/TH`, the legacy event in full | the throw flag guessed |
| `3E1/G34` with an advance group in a form still unread: the legacy event in full and the exact counts | the play read in part |
| The oracle agrees with the columns on each read fixture above (not on the unread ones) | a credit placed twice |
| Writer: batter reached first with (3, E1) and nothing else: `3E1/G` | `3/G.B-1`, or `MissingBatterFielder` |
| Writer: batter reached first with (3, 4, E1): `34E1/G` | a handler dropped |
| Writer: batter reached second with (1, E3): `1E3/G.B-2` | the advance dropped |
| Writer: batter reached third with (3, E1) then a throwing error by 1: `3E1/G.B-3(E1/TH)` | the second group lost |
| Writer: batter home with (3, E1), unearned, no RBI: `3E1/G.B-H(UR)(NR)` | a mark lost |
| Writer: batter reached first with (3, E1) and a cause: the advance written with its cause | the cause lost with the advance |
| Writer refuses with `MissingBatterFielder`: an error-only first group, a clean-only one, two erring handlers, an error before a clean handler, a throwing flag on the first group, a `Throw` mark, a later group with no error | a group the main part cannot hold, spelled anyway |
| Writer: a later mixed group ahead of a clean first group is not moved forward (no `creditOrder`) | the wrong group spelled |
| Chain with the batter safe at second and an error-only group, a throwing error by 6: `36(1)/FO.B-2(E6/TH)` | `MissingBatterFielder` |
| Chain with the batter safe at second and a mixed group (6, E1): the chain written, `B-2(6E1)` | the group lost |
| A clean-only group on the batter's outcome (M2), and an outcome with a clean group and an error group: no chain | a scorer's putout credit dropped, or the chain turned on by any error |
| Round trip: every written `$E$` and chained play, read back by the checker's full translation, its placement included, has the groups it was written from | a reading that falls back to legacy credits |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written, then the
  runs of ruling 6. Give, in the handoff, the credit counts, the unread forms,
  each game whose check result changed with the error that changed it, and the
  export's table with every game that moved from `agrees`.
- Change `tools/chadwick/`, `src/format/retrosheet/`, the chain rule in
  `src/domain/out-chain.ts`, and their tests under
  `test/chadwick/`, `test/format/` and `test/domain/`. Raise the gates' minimums in
  `test/docs/` for any new export, property or tagged error. Change nothing
  else in `src/`.
- Existing tests that change: `test/chadwick/credits.test.ts` at line 212
  becomes a supported reading with `EVENT_CD` 2, assists and error 1 and a safe
  batter; `test/chadwick/throw-targets.test.ts` at line 187 keeps its purpose,
  the full legacy fallback, with a form still unread (a `$E$` with `/TH`) and
  `EVENT_CD` 2. `credits.test.ts` is at 246 lines, so put new tests in new
  modules. List each changed test in the handoff with the assertion before and
  after.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`, and nothing under `data/` except what the runs
  write.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- `creditsDiffer` stays 0, and `main:$E$` is counted only as ruling 2 keeps it.
- No game changed its checker result except as ruling 3 allows, and, once the
  export has run (by the implementer or the coordinator), no game that agreed
  in the export baseline differs.
- The handoff has the credit counts, the changed results, the refusals ruling 5
  leaves by form, and the export table or the note that the coordinator runs
  it.

## Task review

Codex reviewed this task on 2026-12-19 (`mxunfd1w-oa54j9`), with eight
findings, all accepted. F1 became ruling 7 and "Done when"; F2 ruling 4's exact
group shapes, its stored order and its refusals; F3 rulings 1 and 2; F4 ruling
4's later groups and the round-trip test through full placement; F5 the
advance tests; F6 the added rows and synthetic fixtures; F7 ruling 6, with no
test for an order that cannot be observed; F8 the existing tests named in the
rules. No finding needed the owner.
