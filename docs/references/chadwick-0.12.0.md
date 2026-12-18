# Chadwick 0.12.0: what `cwevent` writes

Observed by the coordinator on 2026-12-17 by running `cwevent 0.12.0` with
`-n -y 2023 -f 0-96 -x 0-66` over the 63 Retrosheet event files of 2023 (2,430
games, 190,414 rows), and by reading those files. Every statement below is what
that run showed, and nothing is taken from Chadwick's source. Field numbers and
names are those `cwevent -d` prints.

## Rows

- One row for each `play` record, in file order, except `NP` lines, which get no
  row. 217,860 `play` records gave 190,414 rows.
- `GAME_ID` matches the file's `id` record. `EVENT_ID` counts the rows of a game
  from 1. `GAME_NEW_FL` and `GAME_END_FL` are `T` on a game's first and last row.
- The state columns are the state before the play: `INN_CT`, `BAT_HOME_ID` (0 the
  visitors, 1 the home team), `OUTS_CT`, `BALLS_CT`, `STRIKES_CT`,
  `AWAY_SCORE_CT`, `HOME_SCORE_CT`, `BASE1_RUN_ID` to `BASE3_RUN_ID` (empty when
  the base is empty), `BAT_ID`, `PIT_ID`, `POS2_FLD_ID` (the catcher) and the other
  fielders. `COUNT_TX` is the count field as the file writes it, such as `32` or
  `??`.
- `PITCH_SEQ_TX` is the plate appearance's pitches field as the line writes it,
  markers included. Characters seen: `B F X C S . * > 1 T V H L 2 + N A M 3 P O`.

## Event codes (`EVENT_CD`), with the leading token of the event text

| Code | Text | Count |
| --- | --- | --- |
| 2 | a fielded out: `8`, `63`, `43` and so on | 81,672 |
| 3 | `K` | 41,843 |
| 4 | `SB`, `SBH` | 3,027 |
| 5 | `DI` | 221 |
| 6 | `CS`, `CSH` | 615 |
| 8 | `PO`, `POCS`, `POCSH` | 450 |
| 9 | `WP` | 1,498 |
| 10 | `PB` | 203 |
| 11 | `BK` | 208 |
| 12 | `OA` | 62 |
| 13 | `FLE`, a foul-fly error; the batter's destination is always 0 | 26 |
| 14 | `W` | 15,345 |
| 15 | `IW` | 474 |
| 16 | `HP` | 2,112 |
| 17 | `C`, catcher's interference | 96 |
| 18 | `E` | 1,020 |
| 19 | `FC` | 703 |
| 20 | `S` | 26,031 |
| 21 | `D`, `DGR` | 8,228 |
| 22 | `T` | 712 |
| 23 | `HR` | 5,868 |

Codes 0, 1 and 7 did not occur.

## Destinations and flags

- `BAT_DEST_ID` and `RUN1_DEST_ID` to `RUN3_DEST_ID`: 0, 1, 2, 3, 4, and 5 or 6 for
  a run scored unearned or team unearned. 0 is written both for an out and for a
  base with no runner: of 137,196 zeros for first, 129,179 had no runner there.
- No column says at which base an out was made. `BASE2_FORCE_FL`,
  `BASE3_FORCE_FL` and `BASE4_FORCE_FL` say a force out was made at that base.
- `RUN1_AUTO_FL` to `RUN3_AUTO_FL`: `T` for the automatic runner of an extra
  inning (1,080 rows on second).
- `BATTEDBALL_CD`: `G`, `F`, `L`, `P` or empty. `EVENT_RUNS_CT`: runs on the play.
- `UNKNOWN_OUT_EXC_FL` and `UNCERTAIN_PLAY_EXC_FL` were `F` on every row.

## Records of the event file

Counts in 2023: `id` 2,430, `version` 2,430, `info` 77,760, `start` 48,600, `play`
217,860, `sub` 27,444, `data` 20,630 (all `er`), `com` 2,601, `radj` 554, `badj`
87. No `presadj`, `ladj` or `padj`.

- `info` keys include `visteam`, `hometeam` and `usedh`. Team names are not given.
- `start` and `sub` hold five fields: player, quoted name, side (0 the visitors),
  slot in the order, position. Positions 1 to 9 are the fielding positions, 10 the DH, 11 a pinch
  hitter and 12 a pinch runner.
- `radj`: player and base, such as `radj,greer003,2`.
- `badj`: player and the side he bats from. The step keeps nothing it changes.
- Every `NP` line in 2023 had an empty pitches field.

## The 2010s files

Read the same day, from the archive of 2010 to 2019 (30 teams a season): lines
end in CRLF; 274,449 `NP` lines, 816 of them with pitches; 2 `presadj` and 3
`ladj` records.
