# Retrosheet event files as they are written

What the real files hold, for heald's grammars, for fourth-out's import (T08b)
and for its writer (T09a). It complements `retrosheet-notes.md`, which records
what Retrosheet's pages say; this file records what the files do. Where the two
differ, the files are what a reader must accept.

Source: the regular-season event files for 2010 to 2019 and 2023, downloaded on
2026-12-16 and unchanged on 2026-12-18: 26,727 games and 2,402,116 `play`
lines. Counts below are over those files unless a line says otherwise, made by
the coordinator on 2026-12-18. "T08a" and the like name the tranche whose run
found the fact.

The information used here was obtained free of charge from and is copyrighted by
Retrosheet. Interested parties may contact Retrosheet at 20 Sunset Rd., Newark,
DE 19711.

## Layer 1: raw text

- Lines end in CRLF. Fields are separated by commas.
- Names in `start` and `sub`, and the text of `com`, are in double quotes. A
  comma can appear inside the quotes (`com,"$Orioles challenged (play at 1st),
  call on the field was overturned."`). No field holds a double quote, so the
  files show no escaping convention.
- A long comment is split over several `com` records, each quoted.
- Every comment that documents an umpire's or player's mistake in the 28 cases
  sorted after T08a2 starts with `$`. What `$` means in general, the files do not
  say.

## Layer 2: records

| Record | Lines | Fields after the record name |
| --- | --- | --- |
| `play` | 2,402,116 | inning, team at bat (0 or 1), batter id, count, pitches, event |
| `info` | 709,504 | key, value |
| `start` | 509,755 | player id, quoted name, team, batting slot (0 to 9), position (1 to 10) |
| `sub` | 301,452 | as `start`; position 11 is a pinch hitter, 12 a pinch runner |
| `data` | 219,350 | `er`, pitcher id, earned runs |
| `com` | 72,704 | quoted text |
| `id` | 26,727 | game id: home team, date `YYYYMMDD`, game number |
| `version` | 26,727 | always `2` |
| `badj` | 838 | batter id, hand |
| `radj` | 554 | runner id, base |
| `padj` | 299 | pitcher id, hand |
| `ladj` | 3 | batting out of turn |
| `presadj` | 2 | pitcher id, base (`presadj,milla002,1`) |

`info` keys in every game: `visteam`, `hometeam`, `site`, `date`, `number`,
`starttime`, `daynight`, `usedh`, umpires, `howscored`, `pitches`, `oscorer`,
weather, `timeofgame`, `attendance`, `wp`, `lp`, `save`. In 2023 only:
`gametype`, `umplf`, `umprf`, `innings`, `tiebreaker`, `inputtime`. In 13 games:
`htbf` (the home team batted first). `cwevent` 0.12.0 drops a game with no
`info,date` and warns when `info,number` is missing (T09a).

## Layer 2: the `play` line's count field

Two digits, balls then strikes, or `??`. All but 10 lines are `0` to `3` balls
and `0` to `2` strikes. Ten lines record four balls (`42`, `41`), each a plate
appearance that went on after ball four, which Retrosheet's comments document.
Other such plate appearances record the umpire's count instead (`32`). A reader
must accept both.

On a runner play the count is written both ways: in 2023, of 6,284 runner-play
lines, the count before the last pitch in 5,464, after it in 401, both in 404,
neither in 15 (T08a).

## Layer 2: the pitches field

Characters and how often they appear:

| Character | Count | Meaning |
| --- | --- | --- |
| `B` | 2,895,489 | ball |
| `X` | 1,425,887 | ball put into play, also the last pitch of every catcher's interference (T06f) |
| `C` | 1,375,134 | called strike |
| `F` | 1,372,629 | foul |
| `S` | 795,272 | swinging strike |
| `.` | 417,114 | a play not involving the batter |
| `1` | 215,847 | pickoff throw to first |
| `*` | 179,648 | the catcher blocked the next pitch |
| `>` | 141,419 | a runner going |
| `T` | 64,283 | foul tip |
| `I` | 25,742 | intentional ball |
| `L` | 24,807 | foul bunt |
| `H` | 18,819 | hit batter |
| `V` | 11,782 | automatic ball, and the awards of a signaled walk |
| `+` | 7,983 | the next pickoff throw is the catcher's |
| `2` | 7,387 | pickoff throw to second |
| `M` | 5,232 | missed bunt |
| `N` | 4,475 | no pitch |
| `P` | 3,925 | pitchout |
| `3` | 1,031 | pickoff throw to third |
| `O` | 471 | foul tip on a bunt |
| `A` | 318 | automatic strike |
| `Q` | 46 | swinging on a pitchout |
| `R` | 2 | foul on a pitchout |

How the markers sit, as T08a2 and T09a settled them:

- `>` comes before the pitch it marks (`>B`), or before a pickoff throw
  (`C>1` on `POCS2(134)`, 28 times), and once ends a string, with no pitch after
  it (`CB1F*B>` on `OA.1X2(23)`).
- `*` and `>` combine as `*>B`.
- `.` sits where a play not involving the batter happened. The runner play's own
  line usually has no dot, and later lines of the plate appearance have it
  (`CCF1FFN` on `BK.1-2`, then `CCF1FFN.B2`). But placement varies: 247,640
  strings start with `.`, 53,985 hold `..`, and two lines of one plate appearance can place it differently. A reader
  should ignore `.` when it matches one line's pitches against the line before.
- Each line repeats the whole plate appearance's pitches so far, with these
  departures: an `N` ending one line can be dropped or replaced on the next (7
  games), and in 27 games the letters or markers change between two lines,
  which are errors in the files (T08a2).
- A pinch hitter keeps the plate appearance's pitches; the batter id changes
  mid-count (`BCF` for one batter, `BCS.X` for the next).

## Layer 2: the event field

`<main>[/<modifier>]*[.<advance>[;<advance>]*]`.

### The main part

The forms, with `$` for a run of fielder digits, and their counts:

| Form | Count | Example |
| --- | --- | --- |
| `$` | 850,232 | `43/G4` |
| `K`, `K$` | 407,275, 9,041 | `K`, `K23` |
| `S$`, `S` | 302,465, 101 | `S7/L7S.2-H;1-2`, `S/BR/G4S.1X2(4)` |
| `NP` | 301,895 | `NP` |
| `W` | 155,378 | `W` |
| `D$`, `D` | 86,158, 34 | `D8/F8LXD+`, `D/FINT` |
| `HR`, `HR$` | 57,666, 133 | `HR/F7D+.1-H`, `HR7/IPHR/F8RXD+` |
| `$($)`, `$($)$` | 41,799, 38,647 | `36(1)/FO/BG13+`, `64(1)3/GDP/G6` |
| `SB$`, `SBH`, `SB$;SB$` | 25,816, 29, 1,006 | `SB2`, `SB3;SB2` |
| `HP` | 18,819 | `HP` |
| `WP`, `PB` | 17,171, 3,284 | `WP.1-2` |
| `E$` | 16,608 | `E6/G6.1-2`, never two fielders |
| `IW` | 10,504 | `IW` |
| `T$` | 9,263 | `T8/L8RM+` |
| `CS$($)`, `CSH($)` | 7,476, 195 | `CS2(26)`, always with fielders |
| `FC$`, `FC` | 5,544, 320 | `FC5/G5+`, `FC/G6+.2X3(65)` |
| `$!`, `$!$` and other forms with `!` | 4,808, 3,130 | `8!/L8LS`, `5!3/G6S` |
| `DGR`, `DGR$` | 4,208, 1,021 | `DGR/L9LM.3-H;1-3` |
| `DI`, `BK`, `OA` | 3,187, 1,728, 949 | `DI.1-2` |
| `PO$($)`, `PO$(E$)` | 1,966, 1,533 | `PO2(24)`, `PO1(E1).1-2`, always with fielders |
| `POCS$($)`, `POCSH($)` | 1,900, 63 | `POCS3(165).1-2`, always with fielders |
| `$(B)$($)` | 1,660 | `3(B)25(3)/GDP/G34S` |
| `$E$` | 777 | `34E1/G34.2-3`, an error that cancels the putout |
| `FLE$` | 457 | `FLE2` |
| `C/E$` | 441 | `C/E2.1-2`; `C/E1/OBS` and `C/E3/OBS` for other fielders (T06f) |
| `K+event`, `W+event`, `IW+event` | about 6,000 | `K+SB2`, `K+CS3(25)/DP`, `W+WP.2-3`, `K+POCS2(2343)/DP` |

There are 122 forms in all; those under 20 lines are variants of the ones above,
such as triple plays (`5(2)4(1)3/GTP`) and steals with a run mark in the main
part (`SBH(UR);SB2`). `!` marks an exceptional play and is ignored. A run of
fielders followed by `(B)`, `(1)`, `(2)` or `(3)` is the putout of that runner;
a run at the end with no origin is the batter's putout at first. The text order
of outs is not always the order they happened: in `36(1)3/GDP/G3S.3-H(NR)`
Retrosheet counts the run, which says the batter was out first (T08a2).

### Modifiers

The most common: batted-ball types with location (`F$…`, `G$…`, `L$…`, `P$…`,
`BG$…`, `BP$…`, and bare `G`, `P`, `BG`), `FO`, `GDP`, `SF`, `SH`, `DP`, `LDP`,
`FDP`, `NDP`, `TP`, `GTP`, `LTP`, `MREV` and `UREV` (replay review), `FL`
(foul), `TH` and `TH$` (a throw), `IF` (infield fly), `BF`, `E$`, `FINT`,
`BINT`, `RINT`, `INT`, `OBS`, `IPHR`, `BR` (a runner hit by the batted ball),
`AP` (appeal), `C`.

A location is digits and the capital letters `D`, `F`, `L`, `M`, `R`, `S`, `W`
and `X`, optionally ending in `+` or `-` (`L7LD+`, `G56-`). Chadwick's location
column holds only those letters and digits.

A location always starts with a digit. After a batted-ball type the next
character is, over all 2,402,116 lines:

| Type | A digit (a location) | End of modifier | `+`, `-` or `!` | Another modifier |
| --- | --- | --- | --- | --- |
| `G` | 604,799 | 5,289 | 4,884 | `GDP` 39,846, `GTP` 24 |
| `F` | 467,008 | 3 | 3 | `FO` 43,792, `FL` 3,385, `FDP` 549, `FINT` 403 |
| `L` | 281,681 | 4 | 9 | `LDP` 2,227, `LTP` 5 |
| `P` | 16,579 | 3,891 | 103 | `PASS` 12 |
| `BG` | 14,689 | 1,977 | 43 | none |
| `BP` | 2,061 | 308 | 21 | `BPDP` 1 |
| `BL` | 15 | 23 | 8 | none |

So `/FL` is always the foul modifier and `/FDP` always the double play, never a
fly ball with a location. A type with no location can still end in `+` or `-`
(`G-`, `P-`, `BG-`). One line has `P!5F`.

### Advances

`<origin><-|X><base>` then parenthesized groups. Origins `B`, `1`, `2`, `3`;
bases `1`, `2`, `3`, `H`.

| Form | Count |
| --- | --- |
| `1-%` | 253,685 |
| `2-%` | 159,974 |
| `3-%` | 80,186 |
| `B-%` | 23,539 |
| `1X%` | 5,638 |
| `2X%` | 4,644 |
| `BX%` | 4,417 |
| `3X%` | 3,220 |

Parenthesized groups on advances: `(UR)` 17,970; fielders `($)` 17,175; `(NR)`
8,178; `(E$/TH)` 4,341; `(E$)` 4,126; `(E$/TH$)` 1,865; `(THH)` 1,864; `(TH)`
1,795; `($E$)` 729 (an error that cancels the out: the runner is safe); `(TH$)`
387; `(TUR)` 364; `(E$/THH)` 195; `(WP)` 82; `(RBI)` 29; `(PB)` 16; `($/TH)` 9;
`(SB$)` 3. A cause such as `(CS3(15))` is rarer still.

## Layer 3: meaning against the game state

Lines that read but say something the state cannot hold. A reader names each
and does not guess:

- A walk with three balls, play after ball four, a strikeout on two strikes and
  an improper re-entry. 28 are documented by Retrosheet's own `$` comments as
  real umpire or player mistakes; the owner decided on 2026-12-18 that fourth-out
  records them with an explicit mark (`docs/backlog.md`, roadmap item 3).
- 30 more are inconsistencies with no comment, reported to Retrosheet
  (github.com/Ethan826/issue-repros, `retrosheet-event-file-errors/`).
- A forced runner left on his base on a third-out force (`5(2)/FO/G56` with no
  `1-2`, 141 of 865 such plays), which Chadwick leaves on first (T08a2).
- A run counted after an out at the base the runner was forced to
  (`S7.2-H;1X2(74)`), which only a removed force explains; design section 11.2
  has import refuse it as `PlayOrderNotDerivable`.
- One runner who steals and goes on to the next base on the wild pitch
  (`SB2.1-3(WP)`, 38 games).
- Rules of other seasons: no runner placed in extra innings before 2020 (2,122
  games), and a game called tied in 2016.
