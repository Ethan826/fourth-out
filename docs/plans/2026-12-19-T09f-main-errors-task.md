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
read it (`creditsNotRead:main:$E$`, 757 rows), so the play keeps T08a's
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

Three lines also put a runner out (`3E1/G34S.2XH(152);1-2`), and three are
inside a runner part (`CSH($E$)(UR)`, `POCSH($E$)(UR)`), which is another form.

## Input domain

The checker: the same files and CSVs as T08a3. The writer: any `PlayRecord` the
projection makes (T09c). A play outside the rulings stays unread or is refused
by name, as today.

## Rulings

All are the coordinator's, settled. They follow T08a3 ruling 2, which already
holds a runner's out canceled by an error, and the owner's ruling that every
out is written with its fielders.

1. **The reading.** A main part `$E$` (fielder digits, then `E` and one
   fielder) on its own, with any modifiers but `/TH`, is a `FieldedOut` with
   empty `fielders`. The batter's stated outcome is `reached` or `home`, from the
   `BAT_DEST_ID` the checker already reads, and its first group holds every
   handler in order, the last with `madeError` (`3E1`: 3, then E1). Any other
   groups on the batter's advance follow it in their order. Everything else in
   the play reads as today.
2. **Not read here.** `$E$` with a `/TH` modifier, and `$E$` inside a runner
   part, stay unread under their own names (`main:$E$/TH`, and today's names
   for the part forms), the play keeping its legacy translation.
3. **Replay.** The step already accepts a fielded out with the batter safe
   (`36(1)/FO.B-1`). Results may change only as in T08a3 ruling 6, where a newly
   read error lets a runner pass a balk's award; each changed game is listed.
4. **The writer.** A `FieldedOut` with empty `fielders` and no chain (T09e
   ruling 1), whose batter's stated outcome is `reached` or `home` and has a
   first group with a handler who did not err and one who did, is written with
   that group as its main part: its handlers' digits, `E` before the erring one
   (`3E1`). The batter's advance then holds the rest of its groups and marks.
   It is left out when it goes to first and nothing is left on it, as 593 of the
   704 lines that leave the batter at first write it (`3E1/G34`); otherwise it is
   written (`1E3/G13.B-2`). Any other `FieldedOut` with empty `fielders` and no
   chain stays `MissingBatterFielder`.
5. **The chain with a batter's error** (corrects T09e ruling 1). T09e turns the
   chain off when the batter's stated outcome holds any credit group, to keep a
   scorer's putout credits on that outcome (section 13.9's M2). A group in which
   someone erred is not a putout credit: on `36(1)/FO/G34S.B-2(E6/TH1)` the
   batter reached first on the force and took second on a throwing error. So
   the chain is turned off only by a group on the batter's outcome with no
   error in it. A chained play's batter advance is written as today, with its
   groups (`36(1)/FO.B-2(E6/TH)`). After T08a4, 303 of the export's 393
   `MissingBatterFielder` refusals are this form; the rest are listed in the
   handoff by form.
6. **The projection's order.** `listed` puts the batter first for a fielded out
   already (`batterDefaultsToOut`), and the main part names him first, so it
   does not change. A test pins it.
7. **Running it.** The coordinator puts the reports from before the task in the
   worktree under the ignored `data/cwevent/`, each listing every game. The
   implementer runs `bun run chadwick:check` and, if the sandbox allows it,
   `bun run chadwick:export`, and compares each by game; otherwise the handoff
   says so and the coordinator runs the export.

## Tests

Each reading is asserted on the whole translated play: every credit group with
its origin, handlers in order, `madeError` and `throwingError`.

| Fact | Counterexample that would pass without it |
| --- | --- |
| `3E1/G34`: `FieldedOut`, empty `fielders`, batter reached first with (3, E1); oracle assist 3, error 1, no putout | the legacy `3` with the error lost |
| `5E3/G56-` and `3E1/G34.B-1`: the same shape | `B-1` read as a second group |
| `1E3/G13.B-2`: batter reached second with (1, E3) | the batter left at first |
| `3E1/G34S.2XH(152);1-2`: the runner's out group (1, 5, 2) and the batter's group | the runner's out lost |
| `3E4/TH/G34S.1-3`: unread `main:$E$/TH`, legacy translation | the throw flag guessed |
| The oracle agrees with Chadwick's columns on real rows of each shape | a credit placed twice |
| Writer: batter reached first with (3, E1), nothing else: `3E1/G` | `3/G.B-1`, or `MissingBatterFielder` |
| Writer: batter reached second with (1, E3): `1E3/G.B-2` | the advance dropped |
| Writer: batter reached first with (3, E1) and a run mark or a second group: `3E1/G.B-1` with them | a mark lost |
| Writer: empty `fielders`, batter reached with a group that has no clean handler, or only a clean one: `MissingBatterFielder` | an error-only group spelled as `E1` in the main part |
| Writer: a chain and a batter error group together: T09e's chain rule, unchanged | the chain broken |
| Round trip: every written `$E$` play, read back by the checker's credit reader, has the groups it was written from | a group that reads back differently |
| `listed` for `3E1/G.2-3`: batter, then second | the runner listed first |
| Chain with the batter safe and an error-only group on his outcome: `36(1)/FO.B-2(E6/TH)` | `MissingBatterFielder` |
| Chain with a mixed group on the batter's outcome (`BX2(6E1)`): the chain written, the group on the advance | the group lost |
| A clean group on the batter's outcome (M2): no chain, as T09e | a scorer's putout credit dropped |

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
- Existing tests that may change: those asserting `main:$E$` as unread or its
  count. List each in the handoff with the assertion before and after.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`, and nothing under `data/` except what the runs
  write.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- `creditsDiffer` stays 0 and `main:$E$` is no longer counted, apart from the
  forms of ruling 2.
- No game that agreed in the export baseline differs after the task.
- The handoff has the counts, the changed results and the export table.
