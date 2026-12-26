# V05: lint the checker's tools as production code, part 3

Task kind: a refactor with no change in behavior. Source: the checkpoint in
`docs/backlog.md`. Parts 1 and 2 were V03 (`a5ca54e`) and V04 (`58527a4`). V04 left
seven files; this task takes three of them and V06 the other four, a split the owner
approved on 2026-12-25.

## Task

`eslint.config.js` still names seven files of `tools/chadwick/` in `testFiles`, so
most rules skip them. With the names gone, ESLint has 136 reports there. The files
change two kinds of shared value in place, and one kind can go before the other:

| Task | Files | Reports | What goes |
| --- | --- | --- | --- |
| V05, this one | `credit-check`, `outcomes`, `pitches` | 50 | the tally that reading and translating one play adds to, and the credit examples |
| V06, next | `game`, `play`, `problem`, `replay` | 86 | the pitch cursor, the replay, and the game's own tally |

Today a function takes a `Counts` record and adds to it. After this task, each
function that reads or translates returns what it counted, and the caller adds it.
`play.ts` and `game.ts` keep their mutable values until V06.

## Input domain

The Retrosheet event files, `cwevent` output and worked examples that these programs
read today. A malformed file keeps the result it has today, with the same named
failure and the same counts. Arrays with holes are not inputs. Neither is a column
that holds the name of an inherited JavaScript property, such as `constructor`:
`cwevent` writes codes there, so a lookup may use own keys.

## Rulings

All are the coordinator's, settled.

1. **The configuration.** `testFiles` in `eslint.config.js` loses the three names of
   this task and keeps the four of the next. Nothing else in the file changes.
2. **No change in behavior.** Every function gives equal values, refusals and counts
   for the inputs above. Both reports and the exported files keep their bytes, apart
   from the elapsed time.
3. **Pure code, and no renamed mutation.** Do not move a change into a
   `MutableHashMap`, a `MutableList`, a `Ref`, a class field or a callback. A callback
   that adds to a tally outside itself, as `omissionCounts` has today, goes too.
4. **A value with its tally.** `tally.ts` gains one read-only type for a value and
   what was counted while finding it, and the few functions this task needs to build
   and combine such values. This is the Writer pattern, with `tallySum` as its
   combining operation. Effect v4 has no Writer, so the type is ours. Where a function
   can refuse, the value is a `Result`, so the tally stands beside the `Result` and
   not inside its success.
5. **Counts before a refusal stay.** A function that refuses returns everything it
   counted before the refusal, and nothing it would have counted after. In
   `outcomesFor` the first runner refused stops the work.
6. **Order of names in a tally.** A play's line under "Plays using readings and
   inferences" prints its names in the order they were first counted. Combine tallies
   in the order the code counts today. `tallySum` keeps the left tally's names first.
7. **Which functions change.** These lose their `Counts` parameter and return the
   tally: `newPitches`, `pitchItems`, `outcomesFor`, `errorCredits`, `auditCredits`,
   `translate`, `translateLegacy` and `translateCauses`, with the private functions
   under them. `translate` and `translateCauses` also lose their examples parameter.
   `omissionCounts` keeps its signature and returns a `Tally`. `outLocation` has no
   caller outside its file, so it is no longer exported.
8. **Two readings of one play.** `translateCauses` reads some plays twice. Only the
   tally of the reading it keeps is returned. `advanceCauseKept` is counted only when
   the new reading matched the text and was then not acceptable.
9. **Credit examples.** `auditCredits` returns the examples of its one play.
   `CreditExamples` becomes read-only, and a pure function in `credit-check.ts` adds
   one play's examples to a game's. It keeps the first five of each kind, and the kinds
   in the order they first appear. `completePlay` in `play.ts` calls it and replaces
   the cursor's examples. It does so only when `creditExamples` is set, which includes
   an empty record: a game starts with one. `game.ts` then reads the examples from the
   cursor.
10. **Runners left on base.** `forcedRunnersLeft` goes through first, second and third
    in that order, and each step sees the runners the earlier steps moved on.
11. **Pitch markers.** `*` and `>` hold until the next pitch, across pickoff throws.
    `+` holds until the next throw, across pitches, and may be left over at the end.
    An unknown letter is refused before a marker that is left over. The `>` that
    stands directly before a throw is removed and counted before any letter is read.
12. **Evidence as JSON.** The two `JSON.stringify` calls in `credit-check.ts` become
    an encoding through `Schema.fromJsonString`, with the same bytes. Reuse what V04
    wrote for the reports if it can be shared without an import cycle.
13. **The two files that wait.** `play.ts` and `game.ts` change only where they call
    the functions of ruling 7 or 9. They add a returned tally with `addCounts`, before
    they act on a refusal. `Counts`, `count` and `addCounts` stay in `problem.ts` for
    these two files and the tests of V06, and nothing else in `tools/chadwick/`
    imports them. Other files use `Tally`.
14. **Reading rules.** `readable-functional-code` applies to the lines this task adds
    or changes. Imports come first in a file. A file stays under 250 lines.

## Tests

The coordinator ran the inputs of rows 1 to 5 and 9 on the present code and got the results
given here.

| | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | `outcomesFor` with the bases loaded, `RUN1_DEST_ID` `0`, `RUN2_DEST_ID` `7`, `RUN3_DEST_ID` `0`, `BAT_DEST_ID` `0` and text `8` is refused as `destination:7` with `forceRemovedAtOutFalse`, `readFallback:location` and `runnerOutAtNextBase` 1 each. A play refused this way through `applyPlay` leaves the same counts beside those of its pitches | a `Result` that drops the tally when it fails, or work that goes on to the runner from third |
| 2 | `translate` with a runner on first out, `BAT_DEST_ID` `7`, `EVENT_CD` `21` and text `DGR` is refused as `destination:7` with `read:DGR` 1, `forceRemovedAtOutFalse` 1, `readFallback:location` 1 and `runnerOutAtNextBase` 1, and no credit count or example | the tally lost one level up, or credits audited for a refused play |
| 3 | `pitchItems("C>1Z")` is refused as `pitch:Z` with `runnerGoingBeforeThrow` 1. `newPitches("B", "B>1Z")` gives the same refusal and count. `Z>+1>2` is refused as `pitch:Z` with a count of 2, and `applyPitches` leaves that count too | the count lost with the refusal, or markers counted only as far as the bad letter |
| 4 | `*1C` gives a throw and then a pitch with the catcher blocked. `+B1` gives a pitch and then a throw by the catcher. `>>1B` counts one marker and gives a throw and then a pitch with the runner going. `>>1` is refused as `danglingPitchMarker` with one marker counted, and `*Z` as `pitch:Z` | markers cleared by any item, both `>` removed, or the leftover marker reported first |
| 5 | The names of one play's tally, listed in order. For text `DGR` with `EVENT_CD` `21`, two out, the runner from first out, the runner from third to `4`, the batter to `2` and `EVENT_RUNS_CT` `0`, they are `read:DGR`, `forceRemovedAtOutFalse`, `readFallback:location`, `runnerOutAtNextBase`, `crossingOrder`, `readFallback:order`, `order`, `creditsAgree` | tallies combined in another order, which `toEqual` does not show |
| 6 | Bases loaded, two out, and nothing written for the forced runners: the runners from first and second are both left | each runner compared with the bases as they were at the start |
| 7 | A game with six plays of one differing kind keeps the examples of the first five, by `EVENT_ID`, and the kinds in the order they first appear. One example of `creditsDiffer` is written out in full, with both JSON values. A game whose play is audited and then refused by the replay keeps that play's credit count and example | the last five, kinds sorted by name, changed JSON, or examples taken only from replayed plays |
| 8 | Adding a play's examples or tally, with one kind already present and one new, leaves the earlier record and its lists as they were | a value changed in place |
| 9 | Text `SB2.3-H(WP)` with a steal of second, the runner from second out, the runner from third to `4` and a preview that refuses has the whole tally `read:advance:WP`, `forceRemovedAtOutFalse`, `readFallback:location`, `runnerOutAtNextBase`, `advanceCauseKept` and `creditsAgree`, 1 each | both tallies added |

An existing test counts for a row if the handoff names it and shows that it fails
with the counterexample. Many existing tests pass a `Counts` record in and read it
afterwards. They may change how they get the tally, including through
`expectEvent` in `fixtures.ts`, which may return it. They keep every expected value.
A test that asserts a full tally with `toEqual` still does. If a shared helper such as
`expectEvent` changes, the handoff names one fault put into the checker's code for each
kind of helper changed, and the assertion that failed through that helper. The faults
are taken out again.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4` and `readable-functional-code`
  first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Do not use shell here-documents: Codex's sandbox refuses them in zsh.
- Change the three files, `tally.ts`, `translate.ts`, `advance-causes.ts`,
  `event-text.ts`, `export-check.ts`, `export-types.ts` and `result.ts`; `play.ts` and
  `game.ts` as ruling 13 allows; the report code if ruling 12 shares its encoder;
  `eslint.config.js`; tests in `test/chadwick/`; and
  `test/format/retrosheet-main-errors.test.ts`, which calls `translate`. Raise a minimum in `test/docs/` if
  exports or properties are added. Leave everything else.
- No lint exemption, cast, non-null assertion or lint comment.
- Each new test takes at most 1,250 ms alone.

## Done when

- `bun run check` and `bun run test` pass.
- The coordinator's check, which the implementer cannot run: the old and the new code
  each run in a copy of the repository with its own `data/`, side by side.
  `bun run chadwick:check` and `bun run chadwick:export` give the reports saved in
  `~/Desktop/fourth-out-checks/runs/V03/before/`, apart from the elapsed time, and
  the 343 files under `data/export/` keep their SHA-256 digests. The new code takes
  at most a tenth longer than the old for each command, by elapsed time.
- The handoff names the tests that cover each row and lists any place where the old
  code's behavior was unclear.

## Task review

Review `my3tgjms-90igul` (2026-12-25) had eight findings. F1: "Rules" allows the Format
test. F2, F3, F4 and F5: rows 1, 3, 9 and 7 of "Tests". F6: "Input domain" leaves out
inherited names. F7: the backlog's checkpoint gives the split. F8: the paragraph after
the table asks for evidence on shared helpers. The coordinator ran the reviewer's inputs
on the present code and got the results given here.
