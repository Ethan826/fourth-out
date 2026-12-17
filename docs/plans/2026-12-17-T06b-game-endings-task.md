# T06b: extra innings, the placed runner and the end of a game

Task kind: domain logic. Spec: sections 8.1, 8.5 and 8.6 of
`docs/plans/2026-12-13-event-model-design.md`, sections 13.6 and 13.8, and
claims R8 and R11 of section 14. Where a ruling below differs from the
design, the ruling wins.

## Task

Make `step` play a game to its end. It scores every inning, places the runner
who starts an extra half-inning on second, ends the game when the rules end
it, and applies or refuses `gameCalled`. After this task nothing gives
`NotYetSupported`, so that refusal, `LaterTranches` and
`beyondSupport` go. `isBalk`, in the same file as `beyondSupport`, stays.

## What changes in the approved design

The owner agreed to these five on 2026-12-17.

1. The pitcher need not be the placed runner (ruling 3), which needs a new
   kind of event.
2. The placed runner's pitcher and catcher are those at the first pitch or
   play of the half. The design takes them when the half begins (ruling 2).
3. A comment is accepted after the game has ended (ruling 8).
4. A game cannot be called while a play is owed (ruling 9).
5. What the state holds once the game has ended, which the design leaves open
   (ruling 7).

## The properties to build to

1. **Total, whole or nothing, derived.** As in T04 to T06a.
2. **The rules end the game.** Whether it has ended, why, and which runs
   count follow from the state and the play. No event states them, except
   that a call states its own reason.
3. **Once ended, the game stays ended.** Only a comment is accepted, and it
   changes nothing.

## Input domain

The typed events of T03, with ruling 3's new kind, as the decoders and checked
constructors make them, on any state that `start` and `step` can produce. The
rules profile is the one there is, the regular season of 2026.

## Evidence

The coordinator counted 26,727 real games (Retrosheet, the 2010s and 2023).
The script is `~/Desktop/fourth-out-checks/references/count-game-endings.py`.

- 2,341 games ended on the home side's last play. No file has a play after
  the point where the rules end the game. Eight games moved to the other
  club's park are set aside, because their home club batted first.
- On no play but a home run does a file write a run after the winning one.
- 782 of those games ended on a home run, two of them inside the park, and 62
  on a balk, a wild pitch, a passed ball, a steal or another runner play.
- 2023 has 1,108 placed runners. 1,104 are the player in the order just
  before the leadoff batter. In the other four that player was the pitcher,
  and the runner was the one before him.
- 64 games were called early. None was called before it was official. One was
  tied (Pittsburgh, September 29, 2016).
- 200 games or more have comments after the last play.

## Rulings

The owner agreed to the owner rulings on 2026-12-17. The rest are the
coordinator's. Rule numbers are those of the 2026 Official Baseball
Rules (OBR). Every refusal has the `event` reference (section 8.6).

**The placed runner**

1. **Each half-inning from the tenth on** begins with the player in the order
   just before the leadoff batter on second (OBR rule 7.01(b)(2)). He is there
   as soon as the half before it ends, read from the batting slots at that
   moment. `reachedOn` says that he was placed and gives no event. A pinch
   runner for him is T06a's substitution, and keeps that.
2. **Owner: his pitcher and catcher** are those in the game at the first pitch
   or play of the half. Teams change pitchers between innings, and the mound
   can be vacant when the half begins. Until then the runner has neither, and
   the type says so, with no fallback value. "Pitch or play" means what it
   does in T06a. A refused event sets nothing.
3. **Owner: the pitcher need not run.** Under rule 7.01(b)(2)(B), when the
   player just before the leadoff batter is the pitcher, the runner may be the
   player before the pitcher. The team chooses, so the record has to say it: a
   new event kind, `placedRunner`, with the `player`. The step puts him on
   second in the pitcher's place, still as placed. The pitcher stays in the
   game. The event is accepted only in a half from the tenth on, before its
   first pitch or play, while the player on second is the batting team's
   pitcher, and only for the player one slot before the pitcher's, the ninth
   slot coming before the first. Otherwise it is
   `PlacedRunnerNotAllowed { player }`. It counts as an event of the plate
   appearance, like a comment. He is a new runner, so a responsibility
   override on the pitcher is not carried over to him.

**The end of the game**

4. **When it ends** (rule 7.01(b)(1), (d) and (e)):
   - after the top of the ninth or a later inning, if the home team is ahead;
   - after the bottom of the ninth or a later inning, if either team is ahead;
   - in the bottom of the ninth or a later inning, as soon as the home team
     takes the lead.

   The first two give the reason `regulation`, and the third `walkOff`. "Home
   team" is the one that bats in the bottom half.
5. **Which runs count on the last play.** Take the crossings that count under
   section 7.6, in the stated order where there is one, and otherwise the
   runner farthest along first. If they give the home team the lead, the game
   ends. Only the crossings up to the winning run count, and the others stay in
   the resolved play, marked not counted. One exception, in rule 7.01(e)(3):
   on a home run without the `insideTheParkHomeRun` mark whose batter comes
   home, every crossing counts. If that batter is out, as for passing a
   runner, only the crossings up to the winning run do.
6. **A third out on the same play.** If the third out takes away the winning
   run (rule 5.08(a)), the game has not ended, and the half is over. If the
   winning run counts, the game has ended, and no new half begins. This also
   settles a walk or hit batter with the bases loaded whose batter is out
   before first. Under rule 5.08(b) the run does not count with two out, where
   he makes the third out before first base, and counts with fewer out.
7. **Owner: the state of a game that has ended.** `status` is `inProgress`, or
   ended with a `GameEndReason` (`regulation`, `walkOff`, `called`), and a
   called game also has its `CallReason`. A call changes `status` and nothing
   else. On a play that ends the game, the play does all it would do, the next
   batter due and his fresh plate appearance included, but the half does not
   change over. So the inning and the half are the play's, `outs` can be 3, and
   `bases` holds the runners left on.
8. **Owner: after the end**, every event but a comment is
   `EventAfterGameEnded`. A comment is accepted and leaves the state exactly as
   it was. Event files often have them there.

**A called game**

9. **Owner: not while a play is owed.** When the pending result is not `open`,
   the refusal is `CallBeforePlay { pending }`, as the owner ruled for a
   substitution on 2026-12-17.
10. **When a game is official** (rule 7.01(d)). One of these is true:
    - five innings are complete;
    - it is the bottom of the fifth and the home team is ahead;
    - it is the bottom of the fifth, the score is tied, and the home team has
      scored in this half.

    Otherwise the call is `GameNotYetOfficial { inning, half, outs }`. The
    middle of the fifth, with the top complete, is the bottom of the fifth.
    The third case is official and tied, so ruling 11 refuses it as tied.
    The cause makes no difference: rules 7.01(d) and 7.02(a) apply to any
    called game, and 7.01(c) lists all causes together.
11. **The order** for a call that is official: `CalledGameTied { score }`, then
    `CalledWithVisitorsLeadUnanswered { inning, half, inningStartScore,
    score }`, when the visitors are ahead and were not ahead as the inning
    began (rule 7.02(a)(3)). Section 13.8 has the cases.

**Where the checks go**

12. Check (a) becomes the end of the game, before every other check of every
    kind of event but a comment. For a call the order is `CallBeforePlay`,
    `GameNotYetOfficial`, `CalledGameTied`,
    `CalledWithVisitorsLeadUnanswered`. The header of `src/features/step.ts`
    stays the one statement of the order.
13. **Vocabularies.** `GameEndReason` and the tags of `status` and of
    `reachedOn` are `Schema.Enum`s in Domain, registered in the lint and in the
    test inventory. No two vocabularies share a string, and `ended` and
    `reached` are taken, so use others, such as `gameEnded` and `placedOnBase`.
    `placedRunner` joins `GameEventKind`, with a strict schema,
    and is encoded and decoded like the others.

## Out of scope

Replay as a scan, the state at a point and the decide functions are T06c's.
Suspended and forfeited games, seasons with other rules, the postseason (no
placed runner, rule 7.01(g)), Retrosheet text, and credit. A finding about one
of these is later work.

## Tests

Write each test before the code it tests.

**Sections 13.6 and 13.8**, every row, from the setup through every recorded
event: the extra inning with its pinch runner, and the four calls, with every
field. In 13.6, add the pitcher and catcher of each placed runner, and the
plate appearance after the last play. The calls of prefixes B, C and D are not
in their ledgers, so step them on their own.

In every row below about runs, check each runner's counted flag as well as the
score. In every row about an ending, check the reason, the inning, the half and
the outs.

**Pairs that must differ:**

| Accepted, or one result | Refused, or another result | What tells them apart |
| --- | --- | --- |
| Home ahead after the top of the ninth: ended | Home ahead after the top of the eighth: the bottom begins | ruling 4 |
| Tied after nine: the tenth begins with a runner on second | Visitors ahead after nine: ended | ruling 4 |
| Visitors score in the top of the tenth: the bottom is played | Visitors still ahead after it: ended | ruling 4 |
| Tied in the ninth, bases loaded, a single with all three stated home: one run | The same with a home run: four runs | ruling 5 |
| A home run out of the park, tied, a runner on first: two runs | The same with the inside-the-park mark: one run, the batter not counted | ruling 5 |
| A home run, tied, runners on first and second, the batter home: three runs | The batter out beyond first: one run, the runner from first not counted, and the game has ended | ruling 5 |
| Home down one in the ninth, runners on second and third, a double: two runs, ended | The same down two: two runs, tied, play goes on | ruling 5 |
| Tied, two out: the run crosses before an unforced third out: ended, with 3 outs | The run crosses after that out; and the third out is a force: no run, and the tenth begins | ruling 6 |
| Tied, bases loaded, one out, a walk, the batter out before first: the run counts, ended | The same with two out: no run, and the tenth begins | ruling 6 |
| A walk-off on a wild pitch, a balk and a steal of home | The same plays in the eighth: play goes on | ruling 4 |
| A relief pitcher enters before the first pitch of the tenth: the placed runner is his | He enters after one pitch: the runner is the first pitcher's. The same for the catcher, and with a no-pitch, a pickoff throw, a runner play and a batter play as the first action | ruling 2 |
| A first pitch refused for a vacant position sets no pitcher | The same pitch once the position is filled | ruling 2 |
| `placedRunner` for the player before the pitcher, once with the pitcher batting first; and the pitcher left on second with no such event | The same when the player on second is no pitcher; after a pitch; in the ninth; for another player | ruling 3 |
| A call in the bottom of the fifth, home ahead | The same, visitors ahead: not yet official | ruling 10 |
| Bottom of the fifth, home ties it in this half: `CalledGameTied` | Tied since the fourth: `GameNotYetOfficial` | ruling 10 |
| Visitors take the lead in the sixth and the home team retakes it: the call applies | It only ties: `CalledGameTied`. It scores and still trails: `CalledWithVisitorsLeadUnanswered`, in the bottom half | ruling 11 |
| Visitors ahead since the fifth, called in the top of the seventh | Visitors took the lead in the seventh | ruling 11 |
| A comment after the end: the same state, the first event of the new plate appearance included | Every other kind of event after it | ruling 8 |

**The new event's codec.** `placedRunner` round-trips, and is refused with a
missing player, an invalid one, or an undeclared field beside him.

**Refusals.** One test for each new refusal, with every field and the state
unchanged, and one for each neighboring pair of ruling 12 where one event can
break both.

**Properties.** Extend the generator so that games begin in the late innings,
through a played prefix and not a made-up state, with close scores, and go on
to the end and past it. Extend both oracles on their own, without the code under
`src/features`: `step-oracle.ts`, which also checks the resolved plays, and
`step-oracle-game.ts`, which checks the whole state. Keep both kinds of check.
Write P10 as section 14 states it, with the placed runner, a walk-off, a
walk-off home run and a call with runners left on base. Assert that:

- no game that has ended changes;
- an ended game has a winner, and a walk-off other than a home run is won by
  one run;
- a half from the tenth on begins with a placed runner, and no other does.

Show that the generated games include each reason for ending, a walk-off home
run apart from the others, a tenth and an
eleventh inning, each refusal of a call, a crossing after the winning run, and
`placedRunner` both accepted and refused.

Before the handoff, break the code in eight ways, one at a time, and record
which test fails for each: every crossing counts on a walk-off; only the
winning run counts on a walk-off home run; an inside-the-park home run counts
as one out of the park; the placed runner keeps the pitcher of the half before;
the runner is placed in the ninth; the game goes on after the top of the ninth
with the home team ahead; a tie in the bottom of the fifth is always official;
the visitors' lead is compared with the last half and not with the start of the
inning. Restore the code each time.

No test with the five-second limit may take more than one second when the
suite runs alone. The coordinator measures this.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`,
  `readable-functional-code` and `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. This
  target has no `tl-test`, whatever the brief says. Do not finish with tests
  you could have run and did not.
- Add or change files under `src/domain`, `src/features`, `test/domain`,
  `test/features` and `test/support`. In `eslint.config.js` change only
  `vocabularies`. In `test/docs/tsdoc.test.ts` change only the minimum and its
  comment, which says how many exports this task adds and removes.
- Files stay under 250 lines and 80 columns.
- These existing tests change, and only as far as the new state, event and
  endings need: the ones that expect `NotYetSupported`; the one on the order of
  checks, which now plays to a real end of the game; the lists of player fields
  in `inspection.test.ts`; exact values for a runner's `reachedOn`, `pitcher`
  and `catcher`; comparisons of the whole state, which gain `status`; the seed
  helper, both oracles and the P10 helper. No other existing test is loosened
  or removed, and the handoff lists every one that changed.
- No dependency, `throw`, cast, non-null assertion or lint comment.
- TSDoc on every export, with the design section or OBR rule it implements.
  Never cite a ruling of this task or its session by number in the code, since
  the numbers mean nothing later.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Task review

Codex reviewed this task on 2026-12-17 (`mxrmxnrp-7654b8`). The coordinator
checked its two questions on the rules against the 2026 text: rulings 6 and 10
now answer them. Its other points changed rulings 3, 7 and 13, the tests and the
rules on existing tests. The design edits it lists, sections 7.1, 7.6, 11.3 and
13.6 and the import's check of `radj`, are the coordinator's at landing.

## Done when

- Every row above is a passing test, and the eight broken versions each
  failed one.
- `rg "NotYetSupported|LaterTranches|beyondSupport" src test` finds nothing.
- `bun run check` and `bun run test` pass. The coordinator also runs
  `bun run engine`.
- The handoff lists every departure from the design and why, and any defect
  found in it.
