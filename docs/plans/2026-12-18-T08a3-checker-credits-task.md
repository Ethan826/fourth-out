# T08a3: the checker reads fielding credits

Task kind: a change to the local check in `tools/chadwick`, with no change to
`src/`. Spec: T08a's task (`docs/plans/2026-12-17-T08a-chadwick-check-task.md`),
which this task changes at its ruling 5, the grammar reference
(`docs/references/retrosheet-grammar.md`, "Layer 2: the event field"), the
`cwevent` reference (`docs/references/chadwick-0.12.0.md`), and OBR rules 9.09
and 9.10 (putouts and assists).

## Task

T08a's checker translates each real play from `cwevent`'s columns and leaves
fielding credits empty (T08a ruling 5): a runner part (`CS`, `PO`, `POCS`) has
no fielders, a runner's out has no credit group, and a batter play has only
`FLD_CD`, the first fielder. Replay never reads credits, so T08a's results did
not depend on them. Export does. T09d's round trip
(`docs/plans/2026-12-18-T09d-session-record.md`) found that 10,192 games cannot
be written, since the writer refuses a caught stealing or pickoff with no
fielder, and that every exported out advance lacks its fielder group, which no
real file omits (0 of 17,919) and which `cwevent` does not count as an out.

This task reads the credits from the event text and checks each play's credits
against Chadwick's own putout, assist and error columns. It is the first of the
three fixes T09d found (`docs/backlog.md`, "Found by T09d"); the writer's
spelling of outs comes next and reads what this task builds.

## What changes in the approved design

None. T08a's ruling 5 said credits are left empty and the report says so; this
task replaces that part of ruling 5 and the report's sentence.

## Input domain

The same files and CSVs as T08a: 2010 to 2019 and 2023, `cwevent` 0.12.0. A
credit form this task does not read, or one the domain cannot hold, is counted
by name and the play keeps T08a's translation; it never stops the run.

## Rulings

All are the coordinator's, settled.

1. **Who gets what, by OBR 9.09 and 9.10.** On each out, the fielder who
   completes it has the putout, and each fielder whose throw or deflection led to
   it has an assist (9.10(a)(1)). In the main part, every out after the first
   starts with the fielder who made the previous putout. So in `64(1)3` the out
   of the runner from first is the group (6, 4), and the batter's out at first is
   (4, 3). Chadwick's columns agree on each form the coordinator tried:
   `64(1)3` putouts 4 and 3, assists 6 and 4; `6(1)3` putouts 6 and 3, assist 6;
   `5(2)4(1)3` putouts 5, 4 and 3, assists 5 and 4; `3(B)25(3)` putouts 3 and 5,
   assists 3 and 2; `36(1)/FO` putout 6, assist 3; `K23` putout 3, assist 2.
2. **Where each credit goes,** in the domain's existing fields:
   - A runner's out, in the main part (`64(1)`) or as an advance (`1X2(64)`):
     the group on that runner's stated `out` outcome, handlers in written
     order, the last the putout, chained as ruling 1 says.
   - The batter's out: on a fielded out or a strikeout the batter play's
     `fielders` (`63` gives (6, 3); `K23` gives (2, 3)). In the main part a
     trailing run with no origin is the batter's out at first, its group the
     previous out's last fielder followed by the run (ruling 1). An explicit
     `(B)` group is the batter's out where it stands (`3(B)25(3)`).
   - The batter reaching: on a hit, an error, a fielder's choice or
     interference, `fielders` is the token's digits (`S7`, `E6`, `FC5`,
     `C/E2`), as today. On a fielded out where the batter is not out
     (`36(1)/FO`, `BAT_DEST_ID` 1), `fielders` is the first out's group.
   - A runner part (`CS2(26)`, `PO1(13)`, `POCS2(1361)`): the part's
     `fielders`, the digits in its parentheses.
   - An error: a handler with `madeError` true in the group where it is written
     (`(E5/TH)`, `1X3(5E4)`, `PO1(E1)`), with `throwingError` from `/TH`, and on
     `E$` the batter play's `fielders` as today.
   - `!`, `+` and `-` inside a run of digits are not fielders and are skipped.
3. **The oracle.** For each row, take the putouts (the last handler of each out
   group, the batter's `fielders` when he is out), the assists (the other
   handlers of out groups, each fielder at most once per out) and the errors
   from the translated play, and compare them as multisets with `PO1_FLD_CD` to
   `PO3_FLD_CD`, `ASS1_FLD_CD` to `ASS10_FLD_CD` and `ERR1_FLD_CD` to
   `ERR3_FLD_CD`. A row that agrees is counted `creditsAgree`; one that does not
   is `creditsDiffer` with which of the three, and up to five examples per kind
   in the report. A credit difference never changes a game's result.
4. **What is not read,** each counted by name with examples, the play keeping
   T08a's translation: a form ruling 2 does not cover, and a credit the domain
   cannot hold, such as an error on a caught stealing that negates the out
   (`CS2(2E4)`), whose part has no error flag. Do not approximate one.
5. **Results stay.** Credits do not enter replay, so every game's T08a result
   and every T08a reading count must equal those of the run before this task.
   The coordinator compares the two reports; any change is a finding.
6. **The report** replaces "Credits are not checked" at its head with the
   credit counts of ruling 3 and the unread forms of ruling 4.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| `64(1)3/GDP`: runner from first out with (6, 4), batter `fielders` (4, 3); the oracle agrees with putouts 4 and 3 and assists 6 and 4 | the batter given (6, 4, 3), or (3) alone |
| `36(1)/FO`, batter to first: runner out with (3, 6), batter `fielders` (3, 6), batter not out | the batter given an out |
| `3(B)25(3)/GDP`: batter (3), runner from third (3, 2, 5) | the `(B)` group read as a runner's, or the chain dropped |
| `5(2)4(1)3/GTP`: runner from second (5), runner from first (5, 4), batter (4, 3); `6(1)3`: runner (6), batter (6, 3); the oracle agrees on each | a triple play with one group, or groups not chained |
| `1X2(64)`, `BX1(43)`, `2X3(5E4)`: groups on advances, the error handler flagged | an advance out with no group |
| `CS2(26)`, `PO1(13)`, `POCS2(1361)`: part fielders in order; `PO1(E1)` an error | parts with no fielders |
| `K23` and `K`: (2, 3) and none | a strikeout given the catcher's putout wrongly |
| `8!/L8LS`, `5!3/G6S`: `!` skipped | `!` read as a fielder |
| `CS2(2E4)`: counted as unread, translation as before | an approximated part |
| A row whose credits differ from Chadwick's columns is `creditsDiffer` with the kind, and the game's result is unchanged | a credit difference that ends the game |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. Run
  `bun run chadwick` over every season and give, in the handoff, the credit
  counts, the unread forms with examples, and the time; the coordinator reruns
  it and `bun run chadwick:export`.
- Change only `tools/chadwick/` and `test/chadwick/`, and the gates' minimums in
  `test/docs/` if new exports need them. Change nothing in `src/`.
- T08a's and T09d's existing tests pass unchanged. If one asserted empty
  credits, change that assertion only, and say so in the handoff.
- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- The handoff has the run's credit counts and unread forms.
