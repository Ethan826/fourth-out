# Retrosheet notes for the design

The coordinator read these pages on 2026-12-13 so that a session with no
network can cite them. Codes are as printed on the page. Their meanings
are short paraphrases unless quoted. A builder should check anything
this note leaves out against the live page before relying on it.

The information used here was obtained free of charge from and is
copyrighted by Retrosheet. Interested parties may contact Retrosheet at
20 Sunset Rd., Newark, DE 19711.

## The event file page

Source: <https://www.retrosheet.org/eventfile.htm>, last updated
December 10, 2026 according to the page. Section names below are the
page's headings.

### `play`

"Each play record has 6 fields after 'play'": inning (from 1), team at
bat (0 visitor, 1 home), the batter's Retrosheet ID, the count, the
pitches, and the event. Example: `play,5,1,ramir001,00,,S8.3-H;1-2`.

The count is the count on the batter "when this particular event (play)
occurred." Where it is unknown the field holds `??`. The page does not
spell out which digit is balls and which is strikes.

### The pitches field of the play record

| Code | Meaning |
| --- | --- |
| `+` | the next pickoff throw is by the catcher |
| `*` | the catcher blocked the next pitch |
| `.` | marks a play that did not involve the batter |
| `1` `2` `3` | pickoff throw to first, second, third |
| `>` | a runner going on the pitch |
| `A` | automatic strike (pitch timer) |
| `B` | ball |
| `C` | called strike |
| `F` | foul |
| `H` | hit batter |
| `I` | intentional ball |
| `K` | strike of unknown type |
| `L` | foul bunt |
| `M` | missed bunt attempt |
| `N` | no pitch (balks, interference) |
| `O` | foul tip on a bunt |
| `P` | pitchout |
| `Q` | swinging on a pitchout |
| `R` | foul on a pitchout |
| `S` | swinging strike |
| `T` | foul tip |
| `U` | unknown or missed pitch |
| `V` | ball called for a mound visit, or an automatic ball on an intentional walk or a pitch timer violation |
| `X` | ball put into play by the batter |
| `Y` | ball put into play on a pitchout |

The page says `!`, `?`, `#`, and `+` and `-` as hard and soft hit marks,
"can be safely ignored."

### The event field of the play record

Batter events ("Events made by the batter at the plate"):

| Code | Meaning |
| --- | --- |
| `3`, `63` | an out; the last fielder in a string gets the putout |
| `$(%)$`, `$$(%)$` | grounded into a double play |
| `S$` `D$` `T$` | single, double, triple, fielder optional |
| `HR` (or `H`) | home run; `HR$` with `/IPHR` inside the park |
| `DGR` | ground-rule double |
| `K` | strikeout; `K23` a dropped third strike; `K+event` with base running |
| `W` | walk; `W+event` with base running |
| `IW` (or `I`) | intentional walk; `IW+event` with base running |
| `HP` | hit by pitch |
| `E$`, `$E$` | error by fielder `$`; `FLE$` on a foul fly |
| `FC$` | fielder's choice |
| `C/E2` | catcher's interference; `/OBS` obstruction, `/SHIFT` shift violation |
| `NP` | "no play"; "used as a marker when substitutions are made" |

Base-running events ("Base-running events not involving the batter"):
`BK` balk, `CS%($$)` caught stealing, `DI` defensive indifference, `OA`
other advance, `PB` passed ball, `WP` wild pitch, `PO%($$)` pickoff,
`POCS%($$)` caught stealing after a pickoff attempt, `SB%` stolen base.

### Play modifiers and explanations

Each follows a `/`. Those the design is likely to need: `G` ground ball,
`L` line drive, `P` pop fly, `F` fly, `BG` `BP` `BL` bunts, `FO` force
out, `DP` `GDP` `LDP` double plays, `TP` triple play, `SF` sacrifice
fly, `SH` sacrifice hit, `E$` error, `TH` throw, `INT` interference,
`OBS` obstruction, `IPHR` inside-the-park home run. Hit locations are on
a separate page that this note does not cover; the page's example is
`D8/78`.

### Event advances

- Advances follow a `.` and are separated by `;`. `2-3` is a safe
  advance, `1X2` an out on the way, and `H` is home. `B` is the batter,
  used "when a batter advance must be explicitly given." Examples:
  `S8.3-H;1-2`, `E3.1-2;B-1`, `FC5/G5.3XH(52)`.
- On an out, a parenthesized fielder string gives the credits: "The last
  fielder gets credit for the put out and the others get assists."
  Example: `K/DP.1X2(26)`.
- An `E` inside the parentheses charges an error: `S5/G5.1-3(E5/TH)`.
  An error in the same parentheses as the out "negates the out," and the
  runner reaches the base after the `X`: `BX2(7E4)`. In separate
  parentheses it does not: `BX3(865)(E8)`.
- Parameters: `(UR)` unearned run, `(RBI)` and `(NR)` to give or deny an
  RBI ("When these parameters are not present, normal rules are
  followed"), `(TUR)` team unearned run.
- A batter credited with a hit and then put out "is considered to have
  been put out attempting to reach second base (X2)."
- Advance parameters can also record `(WP)`, `(PB)`, `(SB2)` and
  `(CS3(15))`.

### Other records

| Record | Use |
| --- | --- |
| `start`, `sub` | five fields each; "A sub record is always preceded by a play NP"; position 11 is a pinch hitter, 12 a pinch runner |
| `badj` | a batter bats from the unexpected side |
| `padj` | a pitcher throws with the unexpected hand |
| `ladj` | "used when a team bats out of order": `ladj,0,4` |
| `radj` | from 2020, the runner placed on second to start an extra inning: `radj,turnj001,2` |
| `presadj` | changes which pitcher is responsible for a runner on a given base |

Example of `NP` before a substitution:
`play,8,0,puckk001,00,,NP` then `sub,kutcr001,"Randy Kutcher",1,5,8`.

## Box 4 of the example scorecard

Source: <https://www.retrosheet.org/ex-sheet.htm> says only that box 4
shows a passed ball, with the runners' advances in parentheses. The
scorecard is an image. The game is linked from that page: Detroit at
Baltimore, June 27, 1982
(<https://www.retrosheet.org/boxesetc/1982/B06270BAL1982.htm>).

Its play-by-play for the Orioles' first inning reads: "Bumbry struck
out; Dwyer singled to second; Lowenstein singled to left [Dwyer to
second]; Fahey allowed a passed ball [Dwyer to third, Lowenstein to
second]; Murray was walked intentionally; Ripken doubled to left [Dwyer
scored, Lowenstein scored, Murray to third]; Crowley grounded out (third
to first); Nolan doubled to right [Murray scored, Ripken scored]; Sakata
made an out to third". Jack Morris pitched and Fahey caught.

So, before the passed ball: bottom of the first, one out, Dwyer on
second, Lowenstein on first, Murray at bat. After it: Dwyer on third,
Lowenstein on second. Murray's intentional walk then loads the bases.
The batting order is Bumbry, Dwyer, Lowenstein, Murray, Ripken, Crowley,
Nolan, Sakata, then the ninth batter.
