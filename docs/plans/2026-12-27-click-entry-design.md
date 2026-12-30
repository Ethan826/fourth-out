# Design: entering a play by clicking

Status: approved by the owner on 2026-12-27, with the Bunt button, the marks filled in, the
added `X`, the warning about moved pitches and the rule for old at-bats, which were asked
about by name. It is step 4 of the first release's order (`docs/backlog.md`, "First release").

## Intent

The first release is a web app, served locally, for scoring a game on a linear
scorecard. The scorer types pitches and clicks plays. This step is the logic behind the
clicks: which plays fit now, where the runners probably went, and the exact play that
goes in the history. The screens come in step 6 and decide nothing about baseball.

The test is speed: `vision.md` asks for "as quick as a good paper scorecard". The common
play should need no thought about runners, and the rare one must still be possible.

Goals:

- One click for the play, one for each fielder, and one for the runners when there are any.
- The result the scorer wants is first in the list most of the time, and nearly always in
  the first three.
- A click makes a complete play: outs, bases, credits and marks as the export needs them.
- An automatic walk or strikeout is easy to take back, for a typing slip or an umpire's error.

Not in this step: any screen, wording of labels, typed plays, substitutions, earned
runs and RBI exceptions, hit locations, situation statistics.

What would make it a failure: a list whose order changes for the same situation, a play the
scorer saw and cannot enter, or a click that records more than it showed.

## What the owner decided, 2026-12-27

1. After the first click, "a context menu or popover or whatever ordered by probability".
2. The play buttons stay in fixed places, and the popover holds only the runners'
   results ("A.").
3. The order comes from the real games, by play, bases, outs and field (the owner's
   suggestion).
4. The app asks where the ball went on every play, before the popover. It can be skipped
   on hits.
5. Walks and strikeouts record themselves, with "some way to back out if there's an ump
   error or something".
6. The fielders clicked shape the list, after measuring.
7. The table proposes and the rules check (approach 1 below).
8. The table is small, packed and fixed. No yearly job rebuilds it.
9. When the typed pitches fall short of a walk or strikeout, the app first offers "I missed a
   pitch", and then the umpire's miscount.
10. A runner play right after a strikeout or walk asks whether it was on that pitch, which is
    listed first, or during the next at-bat.
11. With nobody on base, only an error shows a list. Everything else goes straight onto the card.

The owner was shown these proposals and was "very pleased": a play the rules refuse is dimmed in
place with the reason; "Other..." sets each runner by hand; the play goes on the card with no
separate confirmation; an out with no known fielders asks who made it; runner plays between
pitches get lists of their own; a situation with under 30 plays behind it falls back to a
broader one.

## What it looks like

Whitaker is up with one out and Lemon on first. The scorer types `BCX`, clicks Ground, then
short, second and first:

```
Lemon out at second, Whitaker out at first      <- 6-4-3 double play
Whitaker out at first, Lemon to second
Lemon out at second, Whitaker safe at first
Other...
```

The first entry records `64(1)3/G/GDP`. After Single and right field, the list is Lemon
to second, to third, scores, out at third.

## Approaches

1. **The table proposes and the rules check (chosen).** Look up the situation, and drop what
   the step refuses. "Other..." covers the rest.
2. The rules generate every legal combination and the table sorts them. Nothing is
   missing, but the list is very long with runners on, and most of it never happens.
3. Hand-written defaults, such as "everyone moves up one base on a single". No table to ship.
   The counts below show that they would often be wrong.

## The parts

### The buttons

| Group | Buttons |
| --- | --- |
| Ball in play | Single, Double, Triple, Home run, Ground, Fly, Line, Pop, Bunt, Error, Fielder's choice |
| Runners | Steal, Caught stealing, Wild pitch, Passed ball, Balk, Pickoff |
| Other | Walk, Strikeout, Hit by pitch, Signaled intentional walk, Ground-rule double, Inside-the-park home run, Catcher's interference, Dropped foul fly, Pickoff caught stealing, Defensive indifference, Other advance |

Bunt is new since the owner saw the buttons. The runners do different things on a bunt than on
other ground balls, so it needs its own lists.

`buttonsAt(table, state)` gives every button in this order, each either ready or refused. A
button is ready when the step takes at least one of its entries for the situation, with
no fielders given. A button with no rows in the table is tried with its usual result. If the step
takes none, the refusal is the one it gives the first entry. There is one refusal of
this function's own, `NobodyOnBase`, for a runner play with the bases empty, because the step
accepts a wild pitch or a balk there. Buttons never move or disappear. The result also says
which group the scorer probably wants: ball in play when a pitch in play is waiting for
its result, and runners otherwise.

A scorer who missed the pitches can click a ball in play without an `X`. When the at-bat has
other pitches, the act adds the `X`, since real files end such a sequence with one. That is so
for every result that needs a ball in play, those under Other included.

Walk, Strikeout and Hit by pitch are for at-bats whose pitches were missed. If the step refuses
a walk or strikeout because the count falls short, the app offers two fixes. "I missed a
pitch", listed first, adds one unknown pitch before the result, in the same act. "The umpire
lost count" gives the result its mark (event model, section 7.10).

The owner approved four additions on 2026-12-28, for cases that this section and "The list" did not cover:

- Walk and Strikeout are ready when the app would offer the two fixes. A dimmed button could not reach them.
- Fielder's choice is refused with `NobodyOnBase` too, since with nobody on there is no other runner to play on.
- With runners on and no row in the table, a runner button is ready and has no entries, so the scorer gets "Other..."
  alone. The table has 19 such situations, such as a steal with the bases loaded and nobody out.
- A button with no rows keeps its usual result when a run on it does not count. On a walk-off, the award of a
  ground-rule double allows no other entry.

### A click

A **click** is the button and the fielders in the order they handled the ball. A fielder repeated
in a row counts once. What the fielders mean depends on the button:

| Button | Meaning |
| --- | --- |
| Ground, Fly, Line, Pop, Bunt | They made the outs, in order |
| Single, Double, Triple, Fielder's choice | The first fielded the ball. If the scorer clicked more and the entry has exactly one out, the whole list made that out |
| Error | The last one erred. The ones before him had an assist: `5E3` is third, then first |
| Dropped foul fly, Catcher's interference | The one who erred. The catcher is offered for interference |
| Home run, Ground-rule double, Inside-the-park home run | Where it went. Only the first is used, and it can be skipped |
| Strikeout | Not asked, and the catcher has the putout. For a dropped third strike with a throw, the fielders of the out: `K23` |

An **entry** says, for the batter and each runner, where he ended: a base, home, or out at a
base. It can say that he got there on an error. When the outs come from the fielders clicked, it
also has the order of those outs. `64(1)3` is runner, then batter; `43(B)6(1)` is
batter, then runner.

### The list

`choicesFor(table, state, click)` gives the entries in order:

1. The entries for this button, bases, outs and exact fielders, most frequent first, if at least
   30 real plays stand behind that situation.
2. Then the entries for the button, bases and outs with any fielders, most frequent first.
3. An entry that repeats an earlier one is dropped. Two entries are the same when everyone ends
   in the same place, on an error or not, and two or more outs from the fielders clicked come
   in the same order. So "runner, then batter" and "batter, then runner" both stay.
4. When both orders of a double play that includes the batter are in the list, on Ground or Bunt,
   the last fielder can settle which goes first, and the two trade places if they need to. The
   first baseman last means the batter was out last. The shortstop last means that he was out
   first, since the shortstop was at second. Any other last fielder leaves them as they are.
   (The owner approved a change on 2026-12-28, which S04a made: the rule needs two or more fielders. A first baseman who makes both
   outs alone usually steps on first before he tags the runner.)
5. Each entry becomes a play, as below. It leaves the list if the step refuses it, or if it shows
   a run that the step does not count. On a walk-off, only the winning run counts.

Equal counts are ordered by the entry's text, so the table is the same on every build. When one
entry is left, the play uses it and shows no list. With nobody on base, the play uses its
usual result, except after an Error, which has a list. If a button is ready and no entry is
left for these fielders, the scorer gets "Other..." alone. The screen decides how many entries to
show before "Other...", which always follows them. A play that went straight onto the card can be
changed there, and the change opens the same list with "Other...".

For a runner play the situation is the button, bases and outs, and an entry also has the
bases of the steal, the caught stealing or the pickoff. A double steal is an entry under Steal.
A pickoff list includes the runner who is safe on a bad throw, which is half of the real ones with
only first occupied.

### The play

`playFor(state, click, entry, answers)` makes the event.

An outcome is stated only where it differs from what the step would fill in (event model,
section 7.7). A runner who stays is not stated. Ground, Fly, Line and Pop also record the kind
of batted ball, and Bunt records a ground bunt. A hit records none.

The outs are taken in the entry's order. The first out gets every fielder except as many as there
are later outs, and always at least one. Each later out gets the last fielder of the out before
and the next fielder, and the last out gets all that are left. So `6-4-3` with two outs is 6-4 and 4-3,
and `6-3` is 6 alone and 6-3. There are two exceptions, both for a batter whose out comes first.
On a caught fly, line drive or pop, he gets the first fielder alone. On Ground or Bunt with two outs, his
part ends at the first baseman, so `4-3-6` is 4-3 and 3-6.

Some facts are in neither the click nor the entry: who made an out that the fielders
clicked do not cover, who made the error on an advance, and who made a caught stealing or a
pickoff. The function then answers with what is missing, and the scorer clicks those
fielders. `answers` holds them. The last fielder of an error is the one who erred.

The step needs an order when a run crosses on a play that ends the half. The outs in the entry's
order come first, and then the ones the scorer was asked about, the lead runner first and the
batter last. Runs go just before the last out, the lead runner first.

A run can cross and still not count, when the third out is a force or the batter's before first.
In a play set by hand, the function then answers with a question: was the force still on the runner
when he was put out? If the batter made the out, it asks whether he was out before he touched first. No sets
`forceRemovedAtOut`, and the run counts. Yes leaves it uncounted, and the scorer sees that before the play is
recorded. (Corrected on 2026-12-28. The question was whether he had touched the base, but a
runner who touches it and goes back is forced again, by OBR rule 5.09(b)(6).)

The marks come from the entry:

| Mark | When |
| --- | --- |
| triple play | three outs |
| grounded into double play | two outs on Ground or Bunt, both from the fielders clicked |
| lined into double play | two outs on Line |
| double play | any other two outs |
| force out | one out, a runner's, from the fielders clicked, on Ground, Fly, Line, Pop or Bunt |
| sacrifice fly | Fly or Line to an outfielder, under two outs, the runner on third scores |
| sacrifice hit | Bunt, under two outs, the batter is the only out and a runner advances |

A play gets at most one of the first five, and a sacrifice beside it where both fit. The scorer
can change any of them on the card, since a sacrifice is partly a judgment.

A runner play is on the pitch when a pitch comes just before it, and between pitches otherwise.
A pickoff and a balk are always between pitches (event model, section 7.3).

Right after a strikeout or a walk, automatic or clicked, a runner play asks "On that pitch" or
"During the next at-bat". The first corrects the act to the strikeout or walk with the runner
play alongside it. Its list comes from the state before the result, so the runners are where they
were at the pitch. If nobody was on, or the batter reached on a third strike, it opens
"Something else happened on the pitch" instead (below). At that moment a runner button is
ready if either state allows it. The question goes away when any event but a comment follows, from
either device, or when the scorer answers it.

The owner approved two changes on 2026-12-28:

- After a strikeout, Wild pitch and Passed ball put the batter at first whenever the rules let him run on that third strike. The two
  buttons are ready then, even with nobody on. In the real games of 2018, 2019 and 2023 he reached first 238 times and was simply out twice.
- On the pitch of a strikeout or walk, a result that changes nothing is left out of the list. A runner button with nothing left on its
  list is dimmed for that pitch. After a strikeout for the third out that is normally every runner button but Wild pitch and Passed ball.

"Other..." gives the same function an entry set by hand: any destination for each runner, on
an error or not, and the outs in the order they happened. The fielders clicked cover the
batter's out when it is the only one, and the scorer names the fielders of every other out.
No force-out or grounded-into-double-play mark is filled in, since a hand-set entry does not say
how an out was made. The step checks the play, and the scorer sees its refusal.

### Automatic results

`resultOf(state, pitch)` gives the batter play that a pitch settles, or none. Ball four gives a
walk, or an intentional walk when that pitch is an intentional ball. Strike three gives a
strikeout, and a hit batter gives first base. Awards move the runners.

The pitch and its result are one act in the history. Each pitch typed is an act of its own. So
one undo after the last pitch takes back both, with no new code in the ledger.

### Backing out

The menu on a strikeout, a walk or a hit batter has three choices. While it is the last thing
recorded, each is one act that the ledger already has:

| Choice | Act |
| --- | --- |
| I mistyped the last pitch | Retract the act. It takes out the pitch and the result |
| The at-bat went on | Correct the act to its pitches alone, or retract it if it has none. If the step refuses the next pitch without a mark, that pitch asks for the umpire's count and gets the `missedCountContinued` mark (event model, section 7.10) |
| Something else happened on the pitch | Correct the act to the pitch and another play |

The count offered for "went on" is three balls after ball four, or two strikes after strike
three, with the other number unchanged. Until that next pitch the step refuses most other
things, and `buttonsAt` dims those as usual. A steal or a pickoff throw is still accepted. An added
`X` gets the mark too, when the step needs it.

The owner changed this on 2026-12-28. The ball-in-play buttons, and the buttons under Other that need a ball in play, are ready at that
moment too. If they were dimmed, a scorer who missed the next pitches could not reach the added `X`. The app then asks for the umpire's count.

"Something else" is a strikeout or walk with a runner play on the same pitch, a runner who
advanced on it, or a dropped third strike. The runners start from the runner play's most common
entry and are set by hand.

After a hit batter, the second choice reads "The umpire kept him at the plate". It corrects the
act to a ball or a strike, as the scorer says. If that pitch is ball four or strike three, the act
gets its result.

Once something has been recorded after it, the act may not be taken out or left without a
result. A pitch does not say who was batting, so the next batter's pitches would silently become
this batter's. The menu then opens the end of that at-bat for editing: the last pitch, any more
pitches, and the result. They replace the act in one correction. The function refuses a
replacement unless exactly one play in it completes the at-bat and that play is last. A dropped
foul fly completes nothing.

An honest change can still move a later pitch. If a strikeout for the third out becomes a batter
who is safe, the half goes on, and the next pitches belong to his team's next batter. An undo
can do it too, when the other device has scored since. So `movedBy(before, after)` compares the
replay before an act with the one after it, and lists each later pitch, throw or runner play that
now has another batter. Every undo, retraction, correction and insertion is checked. If the
list is not empty, the scorer sees it before the act is written, as "This moves 2 of
Whitaker's pitches to Lemon", and can go back. The decide functions already return the replay
before anything is stored (event model, section 8.10). A later play that no longer fits stays on
the card and is marked (S01).

The owner approved two changes on 2026-12-29:

- `movedBy` compares each event with the last batter it was known to have, even if that was several acts ago. Comparing only the replays just
  before and just after an act misses moves that take two acts. The first act makes the step refuse a later pitch, so the pitches after it have no batter, and the second
  act repairs that. In a trial on 60 real games, 612 of 1,243 such pairs moved later events, and comparing the two replays listed none.
- A count that the scorer entered without its pitches is listed too, since it can move to another batter in the same way.

The owner approved seven more on 2026-12-29, for the menu:

- An older at-bat may also be replaced by one that a runner's out cut short, when that out ends the half or the game. The seasons 2018, 2019 and 2023 have 1,182 such at-bats.
- "I mistyped the last pitch" takes out the last pitch and what follows it. Earlier events in the same act stay.
- After "The at-bat went on", a runner play that was alongside the result stays as a play of its own. It goes when it moved nobody but the batter.
- After "The umpire kept him at the plate", an at-bat with no recorded pitches loses the result alone. One added pitch would start a false count.
- "Something else happened on the pitch" starts over from the plain strikeout or walk when the result was changed before.
- A hit batter has two choices, without "Something else", since the ball is dead when it hits him.
- Comments may follow the last play when an older at-bat is replaced, and they stay in the act.

### The table

A script in `tools/` builds it from the real games, through the checker that already turns
Retrosheet files into the model's plays. It is run by hand. The checker does not read Chadwick's bunt
flag today, and takes a bunt for a ground ball. It has to read the flag first.

It has two kinds of row for a ball in play. One is for a button with the bases and the outs.
The other adds the fielders, where at least 30 plays have them. Each row has its entries in
order and no counts. Runner plays have rows of the first kind only.

The file is text: a list of the distinct entries, then one line for each situation, with a
one- or two-character code for each entry. It is committed. Its first line is
Retrosheet's notice, word for word as `docs/backlog.md` has it, and the app shows the
notice too.

A decoder in Format reads it and refuses a damaged file by name. Program passes the
decoded table to Features. The core never reads a file.

## Measured

The scripts are throwaway and outside the project, in
`~/Desktop/fourth-out-checks/runs/click-entry/`. The real games are 2010 to 2019 and 2023.

How often the first entry, or one of the first three, is what happened. The table was
built from eight seasons and tried on 2018, 2019 and 2023:

| The table knows | First | First three |
| --- | --- | --- |
| Play and bases | 64% | 92% |
| Plus outs | 71% | 97% |
| Plus the first fielder | 75% | 97% |
| Plus every fielder, with errors and bunts told apart | 82% | 97% |

For a ground ball with first occupied and under two outs, knowing every fielder takes the first
entry from 44% to 88%. A table from 2010 to 2012 does as well on 2023 as one from 2017 to 2019
(81.6% and 81.8%), so age does not matter.

The packed table for all eleven seasons is about 31 KB, or 13 KB gzipped. It has 237 broad
situations, 1,344 with fielders, 170 for runner plays, and 600 distinct entries. These counts
are the ones S02's table must have: a double steal counts under Steal, and an entry for an
Error does not say that the batter himself got there on one.

## Claims and their checks

"Spike" is `spike5.ts`, which builds a play from the button, the fielders and the entry, marks
included, and runs the real step on it. Its table came from 2010 to 2017 and its plays from the
6,849 games of 2018, 2019 and 2023 that the checker replays to the end. It skipped 441 others.
The fielders clicked are read from the event text. For the extra fielders the scorer would be asked
for, it took the answer from the real play. So it tests that the right clicks give the right
play, and cannot show how often a scorer clicks right.

| Claim | Backed by |
| --- | --- |
| C1. For a real ball in play, the entry for what happened makes a play that gives the same bases, outs, score and next batter | Spike: all 331,031, of which 144,455 had runners on and 2,232 of those were bunts |
| C2. The entries near the top are legal, marks included | Spike: 993,486 entries, up to five for each play, none refused. 218 showed a run that does not count, all of those looked at on walk-offs; rule 5 drops them |
| C3. When two or more outs come from the fielders clicked, each gets the credits in the event file | Spike: all but 20 of 9,906 |
| C4. The scorer is asked for more fielders on few balls in play | Spike: 6,065 of 331,031 (1.8%), when only the first fielder of a hit was clicked. That is at most 4.2% of those with runners on |
| C5. What happened is in the list | Spike: all but 377 of the 144,455 with runners on, 6 of them for the order of the outs. Those need "Other..." |
| C6. Runner plays: the right parts and entry give the same state | Spike: all 16,190. The scorer is asked who erred on 865, and who made each caught stealing and pickoff |
| C7. The export can write the plays | Spike: the writer refuses 4 of 347,221, and refuses the same 4 in the original |
| C8. The marks are those in the event file | `marks.py`, all games, as the plays where rule and file agree against those where only one has the mark. Any double play 44,732 to 47; grounded into double play 39,622 to 109; force out 40,943 to 78; sacrifice fly 13,349 to 188; sacrifice hit 11,786 to 173; triple play 42 to 0; lined into double play 2,227 to 488, since the files often write a plain `DP`. That leaves bunts out of the double-play and force-out counts. The reviewer's scan of bunts on the ground: 220 of 220 double plays with the batter out are `GDP`, and all 1,101 force outs are marked |
| C9. An automatic result gives the real state unless something else happened on the pitch | `auto.ts`: 162,339 of 162,417 with no runner play. The other 78 have an advance or an error on the pitch. The 1,480 with a runner play alongside also give the real state, but took that play from the event, so they show only that the form is legal |
| C10. One undo right after an automatic result removes the pitch and the result | Argument: the ledger takes back whole acts (event model, section 6.5). A test |
| C11. No act gives one batter's pitches to another without showing the scorer first | Argument: a replay gives the batter at each event, and `movedBy` compares them all. A property test over generated histories from two devices |
| C12. The same table, state and click give the same list | The function is pure. A test |

## Limits

| Limit | Why it is accepted |
| --- | --- |
| The table leaves out the 6% of games that the checker does not replay to the end | Their common plays are like those elsewhere. Their rare ones are missing, such as a run that counts because the runner put out had touched his base; "Other..." asks about that |
| The credits can be wrong when an out took a rundown, or when one fielder made two outs | 20 of 9,906 plays with two or more outs. They include a bunt with the second baseman covering first (`16(1)4`). The scorer can correct them on the card |
| The fielders are asked before the runners, so a scorer who saw only the result must still name them for an out | The export refuses an out without fielders |
| A bunt is recorded as a ground bunt | 300 of 2,544 bunt outs with runners on were popped up. The scorer can change it on the card, and the credits and `GDP` mark of a double play on one, which 18 have in eleven seasons |
| Whether an error was a throw is not asked. Nor is a second error on one runner, or an error inside an out | The first changes no base, out or run. The others are on about 870 lines in eleven seasons |
| On `4-3-6` and its like, the batter's part ends at the first baseman even if another fielder covered first | 3 such plays in eleven seasons |
| Correcting an earlier pitch can leave an automatic result that no longer fits, or strike three with no result | The step refuses what follows, so the card shows the problem at its place. Nothing is changed silently |
| Four automatic balls (`VVVV`) give a plain walk | `V` is also the pitch-clock ball. The scorer uses Signaled intentional walk instead |
| A steal of home well after the pitch is recorded as on it | It changes no base, out or run |

## Provenance

| Part | Source | Fidelity |
| --- | --- | --- |
| Which order of a double play goes first | Where fielders stand: the first baseman takes the throw at first, and the shortstop at second. Chosen after a look at the test seasons | Invented |
| Buttons in fixed places, runners confirmed after | `vision.md`, "Guided scoring", after K-ForCE. Its readable pages do not say how it treats runners | Owner's |
| List ordered by frequency | Owner's decision 1 | Owner's |
| Falling back to a broader situation when counts are small | Back-off in n-gram language models (S. M. Katz, 1987), with a fixed cutoff and no smoothing | Adapted |
| The cutoff of 30 | Measured from 5 to 300. Before errors were told apart, the first entry was right 82.9% of the time at 5, 82.5% at 30 and 79.3% at 300 | Invented |
| Credits from the order of the fielders | Retrosheet's event notation, `64(1)3` | Adapted: the clicks do not mark which fielder made which out |
| Marks | OBR rules 9.08(a) and 9.08(d) for sacrifices; Retrosheet's modifiers | Adapted: rule 9.08's judgments are left to the scorer |
| A counted run just before the last out | OBR rule 5.08(a), through the step's order | Adapted |

## Adversarial review, 2026-12-27

A fresh reviewer tried to break the second draft and rejected it. The approach held, and these
rules did not. The coordinator checked the findings before acting on them.

| Finding | Severity | Answer |
| --- | --- | --- |
| The checker never reads the bunt flag, so the table had no bunts and counted them as ground balls | major | The table; the spike has them now |
| "The whole list made the out" gave a right fielder alone the out at third on a single. The spike had a guard that the text did not | major | A click: only when more than one was clicked, and otherwise the app asks |
| A run that crosses may not count, on a third-out force | major | The play, and rule 5 of the list |
| Retracting an older automatic walk gave the next batter's pitches to the wrong man, with nothing marked | major | Backing out: an older at-bat must stay finished, and `movedBy` |
| A missed pitch became an umpire's error | major | Decision 9 |
| No way to put a runner play on a strikeout clicked by hand, and a silent mistake after an automatic one | major | Decision 10 |
| Bases empty: straight to the card, yet "Other..." only follows a list | major | Decision 11, and changing a play on the card |
| The meaning of the fielders was missing for six buttons | major | A click |
| Dropping an entry with the same destinations lost `43(B)6(1)` and gave wrong putouts | major | Rule 3 keeps both orders. Mistakes went from 101 to 20 |
| Fewer fielders than outs; the force-out mark on hits; the order of several runs; what the next event may be after "went on" | minor | The play, and Backing out |
| Bunts popped up, two errors on a runner, an earlier pitch corrected, `VVVV` | minor | Limits |
| The evidence was circular in places, and claims said more than it shows | gap | Claims, reworded and measured again |

The same reviewer then checked the changes and approved them with these fixes, all made:

| Finding | Severity | Answer |
| --- | --- | --- |
| Undo on one device can take back a walk after the other device has scored, and move its pitches | major | `movedBy` |
| "Finished" was not defined, and an honest correction can move later pitches too | major | Backing out |
| "The at-bat went on" failed on a result clicked by hand | major | Backing out |
| Both orders were listed, often with the wrong one first | major | Rule 4. The reviewer's own rule, batter first whenever the first baseman is not last, made the list worse, because the pitcher or second baseman may cover first. Rule 4 puts the right double play first 8,905 times of 9,622, against 8,884 without it |
| "On that pitch" did not say which state it starts from | medium | The play |
| Other buttons after "went on"; popped bunts; who covers first; five claims worded too strongly | minor | Backing out, Limits, Claims |

These held when run: backing out of the last act, nothing recorded automatically once the history
has a refused event, the force-out mark on ground balls, and double steals. The placed runner, the
balk with an error and strikeouts with no pitches typed held by reading the code only.

## Size

A project of three tasks, each about the size of S01: the table, with its script, its decoder and the
checker's bunts; the buttons, lists and plays; automatic results and backing out. The owner approved splitting the last
one on 2026-12-28: automatic results, a runner play on the pitch of a result, and backing out.

## Left to the builder

Names, modules and types, within the architecture: vocabularies and types in Domain, the
functions in Features, the decoder in Format, and the script in `tools/`. Closed vocabularies
are registered as AGENTS.md says.
