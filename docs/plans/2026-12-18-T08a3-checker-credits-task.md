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

All are the coordinator's, settled. They change T08a's ruling 5 and T08a2's
limits on reading the event text, for credits only.

1. **Who gets what, by OBR 9.09 and 9.10.** On each out, the fielder who
   completes it has the putout, and each fielder whose throw or deflection led to
   it has an assist (9.10(a)(1)). In the main part, an out after the first
   starts with the fielder who made the previous putout, unless its own run
   already starts with that fielder. In `64(1)3` the runner from first is
   (6, 4) and the batter (4, 3). In `3(B)3(1)` each out is (3), with no assist.
   Chadwick's columns agree on each form the coordinator tried:

   | Text | Putouts | Assists | Errors |
   | --- | --- | --- | --- |
   | `64(1)3` | 4, 3 | 6, 4 | none |
   | `6(1)3` | 6, 3 | 6 | none |
   | `5(2)4(1)3` | 5, 4, 3 | 5, 4 | none |
   | `3(B)25(3)` | 3, 5 | 3, 2 | none |
   | `3(B)3(1)` | 3, 3 | none | none |
   | `36(1)/FO` | 6 | 3 | none |
   | `K23` | 3 | 2 | none |
   | `K` | 2 | none | none |
   | `POCS2(1361)` | 1 | 1, 3, 6 | none |
   | `CS2(2E4)` | none | 2 | 4 |
   | `FLE5` | none | none | 5 |
2. **Where each credit goes,** in the domain's existing fields. Each credit has
   one place, so nothing is counted twice:
   - A runner's out: the group on that runner's stated `out` outcome, from the
     main part (`64(1)`) or an advance (`1X2(64)`).
   - The batter's out on a fielded out or a strikeout: the batter play's
     `fielders` (`63`, `K23`; `K` has none). An advance that puts the batter out
     (`K.BX1(23)`, or `BX2(9346)` after `S9`) is a group on his stated `out`
     outcome instead, and `fielders` then holds only the token's digits.
   - The batter reaching: on a hit, an error, a fielder's choice, interference
     or a foul-fly error, `fielders` is the token's digits (`S7`, `E6`, `FC5`,
     `C/E2`, `FLE5`). On a fielded out where the batter is not out (`36(1)/FO`,
     `BAT_DEST_ID` 1), `fielders` is empty and the run is the runner's group.
   - A runner part (`CS2(26)`, `PO1(13)`, `POCS2(1361)`): the part's `fielders`,
     the digits in its parentheses, when the runner is out and no stated outcome
     holds the out.
   - An error that cancels an out (`CS2(2E4)`, `PO1(E1)`, `2X3(5E4)`): a group on
     the runner's stated `reached` or `home` outcome holding every handler, the
     erring one with `madeError`, as T09a's writer reads such a group (its ruling
     5); the part's `fielders` stay empty. A separate error group
     (`BX3(56)(E9/TH)`) is a second group with only the error, `throwingError`
     from `/TH`.
   - `!`, `+` and `-` inside a run of digits are not fielders and are skipped.
3. **The oracle.** From the translated play: putouts are the last handler of each
   group that records an out, plus the batter's last `fielder` when he is out on
   a fielded out or strikeout, and the catcher on a strikeout with no fielders
   (design section 7.7); assists are the other handlers of those groups, each
   fielder at most once per out (the putout fielder too, if he handled the ball
   earlier in that out), plus the handlers before the error in a group whose
   error cancels the out; errors are every handler with `madeError` and the
   token's fielder on `E$` and `FLE$`. Compare these as multisets with
   `PO1_FLD_CD` to `PO3_FLD_CD`, `ASS1_FLD_CD` to `ASS10_FLD_CD` and
   `ERR1_FLD_CD` to `ERR3_FLD_CD`, a `0` in a column meaning none.
4. **Coverage and counts.** The oracle runs on every row the checker translates;
   rows after a game's result are not translated and stay counted as
   unexamined, as today. Each row is `creditsAgree`, `creditsDiffer` or
   `creditsNotRead`; a differing row counts once in `creditsDiffer` and once in
   each of `putouts`, `assists` and `errors` that differs. The report gives the
   totals and up to five examples per kind; these counts go in the report's
   totals and not in each play's list of readings.
5. **What is read, and what is not.** Read: the forms of the grammar's main-part
   table that name fielders (`$`, `$($)`, `$($)$`, `$(B)$($)`, `K$`, `S$`, `D$`,
   `T$`, `HR$`, `E$`, `FC$`, `FLE$`, `C/E$`, `DGR$`, `CS$($)`, `PO$($)`,
   `POCS$($)`, and each of these after `K+`, `W+` or `IW+`). Also read: advance
   groups and separate error groups. Counted by name as `creditsNotRead` with examples, the
   play keeping today's translation in full (its error groups included): `$E$`
   (`34E1`), a `TH` modifier with a target base, and any form not listed. Do
   not approximate one.
6. **Results may change in one way.** Replay reads credits only where an error
   lets a runner go past a balk's award (`src/features/awards.ts`). So a game's
   result may change only where a newly read error now allows, or a dropped one
   no longer allows, such an advance. The coordinator compares this run's report
   with the one before; each changed game is listed in the handoff with the
   error that changed it, and any other change is a finding. Existing reading
   names keep their meaning and counts; new readings get new names.
7. **The report** replaces "Credits are not checked" with ruling 4's counts and
   ruling 5's unread forms, and its Retrosheet notice with the wording
   Retrosheet requires (`docs/backlog.md`, "Retrosheet's notice, worded as it
   requires").
8. **Running it.** A new package script `bun run chadwick:check` runs the
   checker alone (`bun tools/chadwick/main.ts`) over the CSVs already in
   `data/cwevent/`. Before the first run, copy `data/cwevent/report.md` to
   `data/cwevent/report-before-T08a3.md`. The implementer runs
   `chadwick:check` over every season; the coordinator reruns it, and then
   `bun run chadwick:export`.

## Tests

| Fact | Counterexample that would pass without it |
| --- | --- |
| `64(1)3/GDP`: runner from first (6, 4), batter `fielders` (4, 3); oracle putouts 4 and 3, assists 6 and 4 | the batter given (6, 4, 3), or (3) alone |
| `3(B)3(1)`: (3) and (3), oracle two putouts by 3 and no assist; `3(B)25(3)`: batter (3), runner from third (3, 2, 5) | chaining that adds a false assist, or a dropped chain |
| `5(2)4(1)3/GTP` and `6(1)3`: groups as ruling 1 gives them, the oracle agrees | groups not chained |
| `36(1)/FO`, batter to first: runner (3, 6), batter `fielders` empty, exactly one putout and one assist | the run counted twice |
| `K`, `K23`, `K.BX1(23)`: catcher's putout; (2, 3); the batter's group on his outcome | the default putout missing, or the advance's credits lost |
| `S9.BX2(9346)`: the hit's fielder in `fielders`, the batter's out group on his outcome. `FLE5`: one error, no putout | the hit's fielder counted as a putout |
| `1X2(64)`, `BX1(43)`, `BX3(56)(E9/TH)`: groups on advances; the separate error group gives one error and no putout | an error group read as an out |
| `2X3(5E4)`, `CS2(2E4).1-3`, `PO1(E1).1-2`: the runner safe, the group on his outcome with the error flagged, assist 5 or 2 and no putout | an error-canceled out counted as an out |
| `CS2(26)`, `PO1(13)`, `POCS2(1361)`, `K+CS2(24)`: part fielders in order; `POCS2(1361)` putout 1 and assists 1, 3 and 6 | parts with no fielders, or a repeated fielder dropped |
| `E6`, `C/E2`, `8!/L8LS`, `5!3/G6S`, `6+3`: token digits; `!` and `+` skipped | a marker read as a fielder |
| `34E1/G34.2-3` and a `TH` with a target: `creditsNotRead`, the play's translation and its error groups as before | an approximated credit |
| The oracle: columns in any order, a missing or an extra credit, a repeated putout and repeated assist handlers; a row differing in two kinds counts once in `creditsDiffer` and once in each kind; more than five differences in one game | a set compared where a multiset is needed |
| A row whose credits differ leaves the game's result unchanged | a credit difference that ends the game |

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. Run
  `bun run chadwick:check` over every season (ruling 8) and give, in the
  handoff, the credit counts, the unread forms with examples, the games whose
  result changed with the error that changed each, and the time.
- Change `tools/chadwick/`, `test/chadwick/` and `package.json` (the script).
  Raise the gates' minimums in `test/docs/` for new exports, properties and
  tagged errors. Change nothing in `src/`.
- Existing tests that assert today's credits may change: `game.test.ts`'s
  "Credits are not checked" and its empty per-play detail, the credit arrays in
  `text-outcomes.test.ts`, `pitches.test.ts`, `alongside.test.ts` and
  `out-order.test.ts`, and the fixtures in `fixtures.ts` and `export-fixtures.ts`,
  which gain the oracle's columns. Change only the credit parts; every reading
  count they assert stays. List each change in the handoff.

- Bare identity values follow AGENTS.md, "Identity values".
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass; `bun run check` and `bun run test` pass.
- The handoff has the run's credit counts and unread forms.

## Task review

Codex reviewed this task on 2026-12-18 (`mxtolaeb-tuzdv1`), with ten findings,
all accepted. F1 became ruling 8, F2 ruling 6 (replay reads credits on a balk
award), F3 rulings 1 and 3 (checked against Chadwick's columns), F4 and F5
ruling 2, F6 ruling 5, F7 ruling 4, F8 the tests, F9 the list of tests that
may change, and F10 ruling 7. The review left two points that might be the
owner's; the coordinator settled both. A changed result can only come from the
one rule that reads errors, so ruling 6 allows exactly that and lists each game.
And the domain already holds an error that cancels an out, on the runner's
outcome, so no model change is needed.
