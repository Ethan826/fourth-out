# Session record: T09d, the `cwevent` round trip

Session `mxtjohxu-b5t1hh`, tarlatan v0.3.12, opened on 2026-12-18 from
`236d05a`, closed finished on 2026-12-18 and landed as `5738771`, whose tree is
the session's final tree (`tl account`).

- Task kind: a local check against real data, extending `tools/chadwick`.
- Roles: the owner's choice of 2026-12-16, with live draws paused. Codex
  (`gpt-6.2-sol`) implemented and corrected. Claude ran the two reviews.
- Rounds: one correction of the two allowed.
- Cost: Claude $1.84 for two reviews. Codex ran the task review, the
  implementation and one correction, reported in tokens.

| # | Client | Scope | Position | Major, minor, nit | Disposition | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Claude | whole | first | 1, 3, 0 | answered: the end flag compared only for a finished game, named failures, after-play field names, a named identity | $0.82 |
| 2 | Claude | whole | last | 0, 2, 0 | both overruled as minor (ruling R15): two bare `0`s go to the identity sweep, and the counts below are this record's | $1.02 |

The task review, `mxtjdid4-4x3kk2`, had ten findings, all accepted. Before the
task, the coordinator settled the design's open question 7: `cwevent` counts a
crossing written after the winning run, and no real walk-off line writes one, so
the export keeps writing none.

## What the run found

`bun run chadwick:export` reads every game of 2010 to 2019 and 2023 (26,727).
The current checker replays 24,474 of them in agreement with Chadwick; those are
exported, read back with `cwevent`, and compared with the replay and with the
original file's row for each play. The coordinator's run took 11 to 19 minutes
on different loads, and its counts equal the implementer's.

| Result | Games |
| --- | --- |
| `agrees` | 331 |
| `agreesIncomplete:reimportRefused` | 2 |
| `differsFromOriginal:BAT_DEST_ID` | 2,109 |
| `differsFromReplay:after:first` | 3,438 |
| `differsFromReplay:after:second` | 2 |
| `differsFromReplay:after:battingScore` | 3 |
| `differsFromReplay:after:outs` | 8,397 |
| `encodeRefused:MissingRunnerFielders` | 10,192 |
| the checker's own results, which are never exported | 2,253 |

Occurrences, counting every differing field at every paired row (most rows
after a game's first difference differ only because that one did): outs
before the play 23,848 and after it 54,110; runner on first 27,547 before and
30,772 after; `RUN1_DEST_ID` 56,188; `EVENT_OUTS_CT` 30,740; `BAT_DEST_ID`
24,614; the scores about 400 each; `COUNT_TX` 205. Named rules:
`runnerPlayCountAfterPitch` 204, `truncatedEnd` 4.

Left out by the projection, 987 events: by reason, `reimportStateDiffers` 903,
`notInSubset` 63, `reimportRefused` 21; by kind, pitches 690, batter plays 170,
calls 63, substitutions 44, pickoff throws 11, runner plays 7, comments 2.

The synthetic season: section 13.1's game agrees; section 13.9's O is
`agreesIncomplete:reimportRefused`; section 13.6's walk-off home run in the tenth
differs in the score, since the line `play,10,1,bumba001,00,.,HR` states no
advance for the runner placed on second and `cwevent` does not score him.

Three causes account for nearly all of it, each verified against the real files
and filed as a follow-up in `docs/backlog.md`:

1. **Outs the files never spell.** `ANA201004050` event 66, a double play, is
   `64(1)3/GDP` in the original and `6/G/DP.1X2;BX1` exported. `cwevent` counts
   one out, since an out advance with no fielder group is not an out to it, and
   none of the 17,919 real out advances lacks one. `6/G.1X2;B-1`
   (`ANA201004080` event 34) is a force play the files write as `64(1)`.
2. **Moves left unstated.** The export writes only the outcomes the scorer
   stated. The files state every runner who moves, on each of the twelve most
   common event types, in every season from 2010 to 2023.
3. **No credits from the checker.** T08a's checker leaves fielding credits empty
   (its ruling 5), so a caught stealing or pickoff has no fielder, and the writer
   refuses it (10,192 games).

Raw outputs and the final report are in `~/Desktop/fourth-out-checks/runs/T09d/`.
At landing, `bun run verify` passed (1,733 tests) and `bun run engine` passed
twice (1,491 tests).
