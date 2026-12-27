# Design: the rows of the linear scorecard

Status: approved by the owner on 2026-12-27 ("Excellent."). It is step 3 of the first
release's order (`docs/backlog.md`, "First release").

## Intent

The first release is a web app, served locally, for scoring a game on a linear
scorecard and reading it back later. This step is the logic under that screen: a pure
function from a game and its replay to the rows of the card. The screens come later,
and decide nothing about baseball.

Goals:

- Read like the paper card that `vision.md` cites: plays in order, one row for each
  trip to the plate, breaks at the half-innings.
- Show every event once, at the place where it happened, the at-bat in progress
  included.
- After a correction that breaks a later play, keep every event on the card and mark
  what is no longer known.

Not in this step: screens, wording and notation, entry by click or key, box-score
totals, the Reisner grid. The failure to avoid is a card that hides or misplaces
something the scorer entered.

## What the owner decided, 2026-12-27

1. One row for each trip to the plate, with a line inside it for each thing that
   happened ("A is closer"). For box 4:

   ```
        Murray   I      PB.2-3;1-2
                 III    IW
   ```
2. After a play that no longer fits, everything stays on the card, with the problem
   at its place and the outs and score after it unknown ("A").
3. A new function in the core builds the rows (option 1 of Approaches).
4. A substitution says who goes out as well as who comes in (the owner's suggestion on
   reading the first examples).

The owner was shown these proposals and did not object:

- The row has the paper card's facts: inning, batter, pitches, outs made, play, and the
  score when it changes.
- The at-bat in progress is the last row.
- A substitution or comment has its own line where it happened.
- Corrected and removed plays do not appear.
- Rows hold facts, and the screen chooses the words.
- When a runner makes the third out, the row ends without a result, and the same
  batter gets a new row in his team's next half.

## Examples

The coordinator ran each of these through the test script on 2026-12-27, so the rows,
outs, scores, substitutions and problems are what the rules below give. The names are
from Detroit and Baltimore in 1982, and the plays are made up. So is the look: the
screen will choose the words and the layout. The columns are batter, pitches, out
number, play and score. In the pitches, `B` is a ball, `C` a called strike, `S` a
swinging strike, `F` a foul, `X` a ball in play and `I` an intentional ball.

**1. An ordinary half-inning, still going.** The score shows only on the play that
changed it. Brookens is up at 1-1, so his row is last.

```
--- top 1
  Lemon       BCX         S7/L78S
  Whitaker    BBFX        HR/F78D.1-H                2-0
  Trammell    CX      1   43/G4
  Cabell      BFBSFC  2   K
  Herndon     BX          D9/L9L
  Brookens    BC                                           (at bat)
```

**2. A double play.** Both outs are on the play that made them.

```
  Lemon       BBBB        W
  Whitaker    CX      1,2 64(1)3/G6/GDP
  Trammell    BX          E6/G56
```

**3. Something happens during an at-bat: box 4.** Each line has the pitches since the line
before it. The passed ball came on the first pitch, and the walk three pitches later.

```
--- bottom 1
  Bumbry      SFS     1   K
  Dwyer       BX          S4/G34
  Lowenstein  CBX         S7/L7.1-2
  Murray      I           PB.2-3;1-2
              III         IW
  Ripken      B                                            (at bat)
```

**4. Substitutions: who is in, who is out, who moved.** Smith bats for Lemon at 1-1, inside
the at-bat, so he is a line in the row. The dropped foul (`FLE3`) does not end it. Jones
relieves Palmer between batters, so he stands alone. When Smith stays in to play center,
nobody goes out.

```
--- top 1
  Lemon       BC          Smith in, PH; Lemon out
              SF          FLE3
              S       1   K
                          Jones in, P; Palmer out
  Whitaker    BX      2   8/F89
  Trammell    X       3   63/G6
--- bottom 1
                          Smith stays in, CF
  Bumbry      X       1   6/P6
```

A player who changes position is shown moving, and the player who takes his place in
the field may bat in someone else's slot:

```
                          Dwyer moves RF to LF
                          Adams in, RF; Lowenstein out
```

**5. The third out is made on the bases.** Cabell is still up when the runner is caught, so
his row is cut short, and he gets a new one when his team bats again. The comment stays
above the break.

```
--- top 1
  Lemon       SFC     1   K
  Whitaker    BX      2   8/F8
  Trammell    BX          S7/L7
  Cabell      BCB     3   CS2(24)                          (cut short)
                          "Great throw by Nolan"
--- bottom 1
  Bumbry      CX      1   63/G6
  Dwyer       X       2   9/L9
  Lowenstein  BBX     3   53/G5
--- top 2
  Cabell      C                                            (at bat)
```

**6. A correction breaks a later play.** This is box 4 again, but the scorer changes
Lowenstein's single to a fly out. Dwyer never reached second, so the passed ball cannot
move a runner from there. Everything after it stays, with `?` for what is not known, and
the batter after Murray has no name. Correct the passed ball and it all fills back in.

```
--- bottom 1
  Bumbry      SFS     1   K
  Dwyer       BX          S4/G34
  Lowenstein  CBX     2   7/F7
  Murray      I       ?   PB.2-3;1-2                 ?     ! nobody on second
              III     ?   IW                         ?
  ?           B
```

**7. A batter's play is taken out.** The scorer removes Lemon's at-bat and leaves the rest.
The game says Lemon is up, so Whitaker's pitches show in Lemon's row until Whitaker's
play, which says who was really batting.

```
--- top 1
  Lemon       BCX     ?   8/F8                       ?     ! Whitaker's play, but Lemon is up
  ?           BX      ?   63/G6                      ?
```

**8. The worst case: two at-bats in one row.** Murray is up with a runner on first, and
the scorer enters a steal of third by mistake. The outs are unknown from there, so
the card cannot tell that the caught stealing ended the half. The visitors' next batter
lands in Murray's row until the steal is fixed.

```
--- bottom 1
  Bumbry      BX          S8/L8
  Dwyer       SFS     1   K
  Lowenstein  X       2   9/F9
  Murray      B       ?   SB3                        ?     ! nobody on second
              C       ?   CS2(24)                    ?
              BX      ?   53/G56                     ?     (Cabell's ground out)
```

**9. The end of a game.** In the tenth, a runner starts on second. PR runs for him, and
Bumbry's home run wins it. No row follows, because nobody is due.

```
--- top 10
  Lemon                   S8.2-H                     1-0
  Whitaker            1   K
  Trammell            2   K
  Cabell              3   K
--- bottom 10
                          PR in, pinch runner; B9 out
  Bumbry                  HR                         1-2
```

A game called for rain after the bottom of the fifth ends the same way. The call stands
alone under the last out, with no heading for the sixth.

## Approaches

1. **A function in Features over the replay (chosen).** It groups the events in one
   pass and copies outs, score and refusals from the replay. The grouping is new code
   with its own tests.
2. Reuse the export's records. There is less new code, but the export refuses a game
   with a broken play and leaves out the at-bat in progress, against decisions 1 and 2.
3. Group in each screen. It is quickest to show, but each screen would repeat the
   grouping, and AGENTS.md says a facade decides nothing.

## The card

`scorecard(game)` takes the effective game, replays it, and always returns a card: a
list of elements in game order. It takes no replay from the caller, so a game cannot
be paired with another game's replay.

| Element | Holds |
| --- | --- |
| Half | The inning and the half. |
| Row | The batter when the row opened, or none when unknown. Its lines. How it ended. The inning and half, or none when unknown. |
| Note | One event that belongs to no at-bat. |

A **line** has the pitches and pickoff throws since the line before it, and then the
event that followed them, or none on the last line of an at-bat with nothing yet
after its pitches.

Every **event** on the card has its reference (`EventRef`, so that a tap can
correct it), the recorded event itself, and its standing:

| Standing | Holds |
| --- | --- |
| Applied | The outs it made, as numbers in the half (1, 2, 3), empty for none. The score after it, if it changed the score. The play's resolution, if it is a play. What a substitution did, if it is one (below). |
| Refused | The step's refusal. |
| Unchecked | What stopped replay: the reference of the refused event, or the refused setup. |

What a **substitution** did is one of two things, from the lineup just before it:

- `entered`: the player took another's place. It holds the player who went out: the one in
  the batting slot the substitution names, or the pitcher when it names none.
- `moved`: that player is the same man, so nobody went out. It holds the position he
  leaves, or none when he had none, as when a pinch hitter stays in to field.

After a refusal the lineup is unknown, so a substitution there says only who came in.

When the setup itself is refused, the card holds that refusal. Every event is
unchecked, and rule 7 groups them from the first.

How a row **ended**: `completed` by the batter's play; `cutShort`, when the half or the
game ended first; `open`, the at-bat in progress; or `unknown`, after a refusal.

The card also has the name of each player by identifier, from the lineups and the
substitutions in force, since the rows hold identifiers. A responsibility override can
state an identifier that no lineup has, and then there is no name.

## The grouping

An **action** is a pitch, a pickoff throw, a runner play, a batter play or an observed
count. The pass keeps the state before the next event, which it takes from the replay,
and whether a row is open.

1. An action with no row open opens one. The batter is the one at the plate in the
   state before it.
2. While a row is open, every event goes in it: a pitch or a throw is held for the next
   line, and anything else makes a line.
3. With no row open, an event that is not an action is a note.
4. An applied event closes the row when it is a batter play other than a foul-fly error
   (`completed`), or else when the half changed or the game ended (`cutShort`).
5. A half element goes before the first event of the half that is neither a comment nor
   a call. So a comment just after the third out stays above the break, beside the play
   it follows, and a game called between halves gets no heading for a half nobody
   played. After the game ends no half element is written.
6. When every event is applied and the game is in progress, the card ends with the open
   row. If none is open, it adds the half element, if it is still due, and an empty row for
   the batter due.
7. The refused event is placed by rules 1, 2, 3 and 5, from the state before it, which
   is known. So its half element is written if due, and a row it opens has the batter
   and the half of that state. There is one exception: after the game has ended nobody
   is due, so a row opened there has neither.
8. After the refused event the state is unknown. No half element is written, and a row
   opens with no batter and no half.
9. From the refused event on, a batter play other than a foul-fly error closes its row,
   the refused play itself included. Nothing else closes one. Every row that ends or
   is still open there is `unknown`. A row that was open before keeps its batter and half.

A row's batter is the one the game says is up. When the play says otherwise, its line is
refused with both names, so the card shows the conflict where it is. Example 7
is section 13.11's case with pitches.

The rows are computed afresh after each change, as the replay is.

## Limits

| Limit | Why it is accepted | Example that shows it |
| --- | --- | --- |
| After a refusal, neither a third out on the bases nor a call closes the row. Two at-bats, even of both teams, can share it until the scorer fixes the problem | The outs are unknown there, and a guess could be wrong. Every event is still shown, in order, and each batter play has the batter the scorer stated | Example 8 |
| When a batter's play is taken out, the next batter's pitches show in the first batter's row, as pitches the rules allow, up to the play that names the next batter. If that play was the third out, they are the other team's | The events now say the first batter is still up. The next play is refused with both names, which is where the scorer looks | Example 7 |
| A comment written before the next half starts sits above the break even if it is about the next half | Comments mostly explain what just happened, and the event does not say which it is about | "Rain, 20 minutes" between halves |
| A pitching change before the first pitch is a note above the row, and one after it is a line in the row | It is where it happened | Section 13.5 |

## Provenance

| Part | Source | Fidelity |
| --- | --- | --- |
| One row for each batter, in order; the six columns; outs beside the play that made them; the score only when it changes | Baseball Bingo's linear scorecard (`baseballbingo.org/scorecard`; copies in `~/Desktop/fourth-out-checks/references/linear-scorecard/`), after Alex Reisner's plain paper scoring | Adapted: the paper card has no pitchers, no comments and no lines within a row |
| Lines within a row; pitching changes in place; the break at each half | `vision.md`, "Four ways to score" and "First prototype"; decision 1 | Owner's |
| Where an at-bat starts and ends | OBR rules 5.04(a)(3) and 5.04(c), through the step's state; checked against Chadwick's `PA_NEW_FL` and `PA_TRUNC_FL` | Faithful |
| Who goes out on a substitution | Retrosheet's `sub` record, which puts a player in a batting slot; checked against the removed player that Chadwick's `cwsub` gives | Faithful |
| Problems shown in place | `vision.md`, "Shared rules and game history"; decision 2 | Owner's |
| Grouping after a refusal (rule 7) | None. The standard alternative is to stop there, which the owner turned down | Invented |

## Claims and their checks

"Spike" is a throwaway script the coordinator ran on 2026-12-27, kept outside the project
(`~/Desktop/fourth-out-checks/runs/scorecard/spike.ts`). It covers 4,059 real games with
311,447 plays. It skipped 396 others in the same files, which the checker does not
replay to the end.

| Claim | Backed by |
| --- | --- |
| C1. Every effective event is on the card once, in game order, whether or not replay refuses one or the setup | Spike: every game; 8,118 copies with one event taken out, 3,083 of which replay refuses; the same copies with the setup refused. A property test over generated games |
| C2. A new row starts where Chadwick starts a plate appearance, and is cut short where Chadwick truncates one | Spike: no difference. Closing at a foul-fly error gives 12 differences in 457 games, and not closing at the end of a half gives 84 |
| C3. A play's outs and half, and its row's batter, equal Chadwick's | Spike: no difference but 18 rows whose batter gave way to a pinch hitter inside the row |
| C4. The last score shown equals the score of the last known state, or nothing is shown at 0-0 | Spike: every game, and 20,295 games stopped partway. A property test |
| C5. When replay refuses an event, one event is refused. Nothing after it shows outs or a score, no half element follows it, and no row that opens after it has a batter or a half | Spike: the 3,083 refused copies, and 4,059 games with a pitch and a play added after the end. A property test |
| C6. The last row is the at-bat in progress exactly when every event is applied and the game is on | Spike: the games of C4. Worked examples |
| C7. A comment changes nothing else on the card | Spike: 173,549 comments put into the 4,059 games. The reviewer: 400 generated games, 341 of them refused. A property test |
| C8. The player a substitution shows going out is the one `cwsub` gives as removed, and `moved` is where `cwsub` gives the same man | A second script (`subs.ts`, beside the spike): no difference on 46,620 substitutions in the same 4,059 games, 6,225 of them moves |
| C9. The function returns a card for every game | Its type. A property test over generated edits |

The real games in these runs have no corrections or undo and no marked plays, so tests
over generated histories must cover those.

## Adversarial review, 2026-12-27

A fresh reviewer had the first draft and was asked to break it. It tried to build a card
that mislabels something, and it built legal games by hand to see what the rules did.
Its findings, each checked by the coordinator:

| Finding | Severity | Answer |
| --- | --- | --- |
| After a correction ends the game early, the first old event opened a row for a batter who was not due | major | Rule 7's exception. The spike has the case, and the first draft's rules fail it in all 76 games tried |
| With a batter's play taken out, the draft said the removed batter's pitches go to the next batter's row. It is the other way round | major | The second limit is rewritten, and the text after rule 9 says what the row shows |
| Section 8.4 of the event model groups by the plate appearance's first event, which a comment can be | minor | This design replaces that sentence. Landing corrects it |
| A call between halves got a heading for a half nobody played | minor | Rule 5 |
| Whether a refused play closes its row, and what a refused setup shows, were unstated | minor | Rules 7 to 9, and The card |
| The first limit was too narrow, and a name can be missing | minor | Limits, and The card |
| The spike did not check the batter, exactly one refusal, or a refused setup | gap | Added, and run again over all 4,059 games |

These held under the first draft's rules, and no change since affects them: an empty
game; a comment alone; a pinch hitter before the first pitch and in mid-count; a pitching
change after an observed count; foul-fly errors first, last and for the third out; a
caught stealing for the third out, then comments and substitutions; walk-offs; a call in
mid-at-bat and between batters; the placed runner; and all four marked plays.

Open: histories with real corrections and undo were not tried, since both scripts build
the effective events directly. The property tests cover them.

Decision: approve with the fixes above, which are in this text. The rule for who goes
out was added after this review and has only the check of claim C8.

## Tests to write

Worked examples, each compared as a whole card: box 4 (section 13.1); the caught stealing for
the third out with the batter up, and the same batter's new row (13.2); the at-bat
paused at 2-1 (13.3); the correction that breaks a later play (13.4); the pitching
change in mid-count (13.5); the placed runner (13.6); a called game (13.8). Then a foul-fly
error, a pinch hitter in mid-count, a comment in each place rule 5 separates, a refused
setup, an empty game, a batter's play taken out (13.11), a game that a correction ends
early, a call between halves, a pinch hitter who stays in, a change of position, and the
property tests above. A local check over the real games
compares rows with `cwevent` and substitutions with `cwsub`, as the scripts did.

## Left to the builder

Names and the split into modules, within the architecture: types and vocabularies in
Domain, the function in Features, nothing in Format. Closed vocabularies are registered
as AGENTS.md says.
