# T08a: real games through the step, checked against Chadwick

Task kind: a local check against real data, with no change to `src/`. Spec:
section 11.4 of `docs/plans/2026-12-13-event-model-design.md`, sections 7 and 8
for what each event means, and the owner's approval of 2026-12-17. Where a
ruling below differs from the design, the ruling wins.

## Task

The rules have been checked against worked examples and generated games, never
against real ones. heald, the parser that will read Retrosheet text, has no parser
yet. Chadwick's `cwevent` reads Retrosheet event files and writes, for each play,
the state before it (inning, side, outs, count, score, runners, batter, pitcher,
catcher) and what the play did (its event code, each runner's destination,
fielding credits and flags).

Build a checker that turns each game's `cwevent` rows, with the file's own simple
records, into `GameEvent`s, replays them through the decide functions and the
step, and compares the state with Chadwick's before every play and at the end of
the game. It reports every game as agreeing, or by the kind of its first
difference, with counts and examples. Differences are findings for the owner and
coordinator to sort out; this task does not fix the rules.

## What changes in the approved design

The owner approved all three on 2026-12-17, with Chadwick 0.12.0 in place
of 0.11.0.

1. **Section 11.4's check runs now, from Chadwick's columns,** before fourth-out
   reads Retrosheet text. The check over exported files stays T09's.
2. **The checker infers some facts Chadwick does not give,** under named rules,
   and counts each use (ruling 5). The design never needed them, since its
   importer reads the text.

## The properties to build to

1. **The checker decides nothing about baseball.** Every rule of play is the
   step's. The checker only translates columns into events and compares states.
2. **Nothing is hidden.** Every game ends in the report as agreeing or with its
   first difference. Every inference and every row the checker cannot translate is
   counted by name.
3. **A difference points at its play.** Each example gives the game, Chadwick's
   event number, the file line, the event text, and both states.

## Input domain

Retrosheet's regular-season event files for 2023 and for 2010 to 2019, as
downloaded on 2026-12-16, and the CSV `cwevent` 0.12.0 writes from them.
`docs/references/chadwick-0.12.0.md` says what that CSV and those files hold, as
the coordinator observed them; build from it, and not from memory of Chadwick. A
game the checker cannot read, or a row it cannot translate, is reported by name
and never stops the run.

## Rulings

1. **Where it lives.** Under `tools/chadwick/`, imported from `src/` as any caller
   would, and never changing it. Narrow the lint's ignore of `tools/` so that
   `tools/chadwick/**/*.ts` is linted with the settings `test/**/*.ts` gets, and
   add `tools/chadwick` to `tsconfig.json`. Extend the TSDoc gates and the
   tagged-error gate to scan `tools/chadwick` too, each with its own minimum.
   A package script `bun run chadwick` unpacks the zip files from
   `~/Desktop/fourth-out-checks/references/` into `data/retrosheet/`, runs
   `cwevent -n -y <year> -f 0-96 -x 0-66` into `data/cwevent/`, runs the checker,
   and writes `data/cwevent/report.md`. It is not part of `verify` or CI. Only the
   coordinator needs to run it.
2. **Matching.** Read each event file's records in order, lines ending in LF or
   CRLF. A `play` that is not `NP` is matched to the next row; the row's `GAME_ID`
   must be the current `id`, and its `EVENT_ID` one more than the last. A game
   whose rows run out, are left over, or name another game is a `rowsDoNotMatch`
   result, and the next `id` starts afresh. Every game of every file is counted.
3. **What is read from the file itself.** `id`; `info` `visteam`, `hometeam` and
   `usedh`; `start`; `sub`; `com`; `radj`; `presadj`; `ladj`; and the pitches
   field of an `NP` line, a plain run of letters. A team's name is its identifier.
   Position 10 is the DH, 11 a pinch hitter and 12 a pinch runner. `version`,
   `data` and `badj` are skipped and counted. The event text of a `play` is never
   parsed, apart from ruling 5's `DGR`.
4. **Replay.** `decideStart` with the setup, then each event through `step`, one at
   a time, each from the state the last one gave. Fold the ledger once at the end of each game, as a
   check that the events make a ledger. A step refusal ends the game as a result.
5. **The play, by event code,** as the reference's table gives them:
   - 2 fielded out, 3 strikeout, 13 foul-fly error with no batter outcome, 14 walk,
     15 intentional walk, signaled when its pitches end in `V`, 16 hit by pitch, 17
     catcher's interference, 18 error, 19 fielder's choice, 20 to 23 the hits, 21
     a ground-rule double when the event text begins `DGR`: a batter play.
   - 4 stolen base, 5 defensive indifference, 6 caught stealing, 8 pickoff, or
     pickoff caught stealing when its text begins `POCS`, 9 wild pitch, 10 passed
     ball, 11 balk, 12 other advance: a runner play with one part for each runner
     the steal, caught stealing or pickoff flags name, or one part for the others.
   - A wild pitch or passed ball flag on a batter play is a part `alongside` it.
   - Fielders: `FLD_CD` for the batted ball; credits on outcomes are left empty,
     and the report says so. Batted-ball type from `BATTEDBALL_CD`. Marks: the
     sacrifice, double-play and triple-play flags.
   - Any other code, or a combination this list does not give, is a named row the
     checker cannot translate.
6. **Outcomes.** For each origin that holds a runner, or the batter: 1 to 3 reached
   that base; 4 home; 5 home, unearned; 6 home, team unearned; 0 out. A 0 for an
   empty base is nothing.
7. **Inferences, each counted by name, with the plays that use them:**
   - Where an out was made: at a base a force flag names when the runner was forced
     to it; the batter at first on a play that is not a hit, and at the base after
     the hit's on a hit; a runner on a steal, caught stealing or pickoff caught
     stealing at the base he was going to; on a pickoff at his own base; any other
     runner at the next base.
   - `order` on a third-out play with a crossing: each crossing Chadwick counted
     before the outs, each it did not after them, and the outs in the order of
     their origins, batter last. `forceRemovedAtOut` is false.
8. **Pitches.** The new pitches of a row, or of an `NP` line, are what its pitches
   field adds to the plate appearance's pitches so far; a new plate appearance
   starts from none. A string equal to the last is no new pitch. One that does not
   extend it is a named row the checker cannot translate. Letters map as section
   7.2 says, markers as section 7.3 says, and `.` is skipped. A runner play's
   timing is `onPitch` when the item just before it is a pitch, `betweenPitches`
   otherwise. `COUNT_TX` of `??` with no pitches gives no pitch.
9. **The placed runner.** A row whose second-base automatic flag is set gets no
   event for it. A `radj` for the runner replay placed writes nothing; a `radj` for
   the batter before the pitcher writes a `placedRunner` event; any other `radj` is
   a named result. Before 2020 there was no placed runner and the step always
   places one, so an extra inning before 2020 is its own kind,
   `noPlacedRunnerBefore2020`, and never a difference in the rules.
10. **Compared,** in this order, before each matched row: inning and half; outs;
    the score; the runner on each base; the batter due; the pitcher and the
    catcher; and the count where section 8.8 checks it: before the last pitch of a
    batter play, after the last pitch item of a runner play, and at the award of a
    signaled intentional walk, only when `COUNT_TX` is not `??` and the step's
    count is known. After the last row: the score, the last row's plus
    `EVENT_RUNS_CT`, and that the game ended. No other final field is compared.
    A game Chadwick ends early with no call in the file gets a `gameCalled` event,
    counted by name.
11. **The result of a game** is one of these, the first that applies:
    `rowsDoNotMatch`; `recordNotRead`; `rowNotTranslated`; `stepRefused` with the
    refusal's tag; `noPlacedRunnerBefore2020`; `differs` with the field; and
    otherwise `agrees` or, when a play used ruling 7's `order`,
    `agreesWithInferredOrder`. The report gives each with its count, its share of
    games, and up to five examples, each with the game, `EVENT_ID`, file line,
    event text and both states. It also counts every inference, every reading,
    every skipped record, and the rows left unexamined after a game's result.
12. **What the report claims.** At its head: the destinations of runners come from
    Chadwick, so the defaults of section 7.7 are checked only where the step
    refuses a stated outcome; `agreesWithInferredOrder` takes part of its score
    from Chadwick; credits are not checked. Then Chadwick's version, the seasons,
    the date of the files, and Retrosheet's notice.
13. **Speed.** `bun run chadwick` over the 2010s, everything included, takes under
    ten minutes on the coordinator's machine.

## Out of scope

Parsing event text beyond `DGR` and `POCS`, the import and export of design
sections 8.11 and 11.5, fixing the rules, scoring credit, and any season before
2010.

## Tests

Committed, synthetic, run by `bun run test`, and written from the reference:

- Every event code, one test each, and an unknown code, each with every field of
  the event asserted. A foul-fly error with no batter outcome. `POCS`, `DGR` and a
  signaled intentional walk.
- Every destination, on an occupied and on an empty base, and runs earned,
  unearned and team unearned.
- Every inference. Assert its name, that two uses count two, and that a game
  using ruling 7's `order` is `agreesWithInferredOrder`.
- Every pitch letter and marker, a marker on the right pitch, combined markers, and
  growing strings: equal, empty, one the last is no prefix of, a new plate
  appearance, an `NP` line
  with pitches before a substitution, and a third out on the bases mid-count.
- Each compared field differing alone, with the rest equal, and the count at each
  checkpoint of ruling 10.
- Matching: a missing row; a surplus row; a row of another game; the next game
  read afresh; lines in CRLF; a quoted name with a comma.
- `radj` of each kind, and an extra inning before 2020.
- One synthetic game of a few innings, as event file text and the CSV, both written
  by hand, with an `NP` line, a substitution and a real ending, reported as
  `agrees`. The same with one destination changed that the step accepts, reported
  as `differs` at that play with the field and both states. The same with the
  difference on the last play.
- The report: the totals add up to the games read, at most five examples a kind,
  and the claims and notice of ruling 12.

Before the handoff, break the checker in five ways, one at a time, and record the
assertion that fails, then that the tests pass again: a 0 on an empty base read
as an out; `NP` matched to a row; the whole pitch string taken where its new part
belongs; the score left out of the comparison; inferences not counted.

The coordinator runs `bun run chadwick` on both data sets and brings the report to
the owner.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. This target
  has no `tl-test`, whatever the brief says.
- Add files under `tools/chadwick/` and `test/chadwick/`, the script in
  `package.json`, the changes of ruling 1 to `tsconfig.json`, the lint config and
  the three gates, and a line for each Node call in a `.d.ts` beside it. Change
  nothing in `src/`.
- Files go in `data/retrosheet/` and `data/cwevent/` only, which git ignores.
- TSDoc on every export and every property. Files under 250 lines and lines under
  80 columns. No dependency, `throw`, cast, non-null assertion or lint comment. A
  field holding a line number is `lineNumber`.
- Never copy, translate or closely paraphrase Chadwick's code.
- No test with the five-second limit takes more than one second.
- Edit nothing under `docs/`. The coordinator writes the design and the report up.

## Task review

Codex reviewed this task on 2026-12-17 (`mxs9fn9i-aq9vss`), with thirteen
findings, all accepted. F1 brought in the coordinator's reference of what
`cwevent` writes. Its code 12 is "other advance" and 13 the foul-fly error, which
the run showed. F2 to F10 became rulings 2 to 13, F11 ruling 12, F12 the tests,
and F13 ruling 1. The coordinator settled the three points the review left to the
owner: an `NP` line's pitches are read (ruling 3); the final state compares only
what Chadwick gives (ruling 10); and what agreement claims is stated at the head
of the report (rulings 11 and 12). None changes how the app scores.

## Done when

- The tests above pass, and the five broken versions each failed the assertion
  meant for it.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`
  and `bun run chadwick`.
- The handoff lists every reading of ruling 2 and inference of ruling 5 it uses,
  and every departure from this task.
