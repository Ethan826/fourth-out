# Design change: recording divergences from the rules

Approved by the owner on 2026-12-18 ("Approve all pending requests and
recommendations"). It changes sections 7, 8.3, 8.6 and 7.8 of
`docs/plans/2026-12-13-event-model-design.md`; the task that builds it writes the
change into those sections.

## The owner's decision

On 2026-12-18 the owner chose an explicit mark: "We should definitely record all
divergences from the controlling rules. We can even percolate that up to
game-level if needed to account for odd scoring."

## Why the rules require it

The step refuses plays that the Official Baseball Rules let stand once a game
moves on:

- OBR rule 8.02(c): "correction of a missed ball-strike count shall not be
  permitted after a pitch is thrown to a subsequent batter, or in the case of the
  final batter of an inning or game, after all infielders of the defensive team
  leave fair territory."
- OBR rule 5.10(d) has the umpire remove a player who re-enters once his
  presence is noticed. It does not say what becomes of the plays before that.
  Rule 4.03(c) does, for a player the umpires "handle ... as a player already
  removed from the game": "all action prior to the improper player being noticed
  is legalized." The design reads re-entry the same way; the owner can overrule
  that reading.

Retrosheet's own comments document 28 such plays in the 2010 to 2019 and 2023
files: 12 walks on three balls, 12 plate appearances that went on after ball
four, 2 count fields that record the umpire's count, 1 strikeout on two strikes
and 1 improper re-entry. Under the owner's standing rule (rules over design,
2026-12-16) the design changes to accept them. How they are recorded is the
owner's choice, made above.

## The change

1. **A divergence mark.** A closed vocabulary `RuleDivergence` in Domain, one
   value for each kind, each naming the rule that lets the play stand:
   - `missedCountWalk` (rule 8.02(c)): a walk awarded short of four balls.
   - `missedCountStrikeout` (rule 8.02(c)): a strikeout short of three strikes.
   - `missedCountContinued` (rule 8.02(c)): the plate appearance went on after
     the pitch that made ball four or strike three.
   - `improperReentry` (rule 5.10(d), with rule 4.03(c)'s reading): a player who had left the game
     came back in, and was not noticed before the play.
   Later kinds join the vocabulary the same way, each with its rule.
2. **Where the mark goes.** On the event the step would otherwise refuse, as an
   optional field `divergence`:
   - a batter play: `missedCountWalk` or `missedCountStrikeout`;
   - the first pitch after the plate appearance ended: `missedCountContinued`,
     with the count the umpire held, such as 3-2. That count becomes the count,
     and the plate appearance goes on from it as from any count. The scorer
     states the umpire's count, since the files do not say it reliably: some
     lines' count field holds it (`32,.BSBBCFBB,W`), and ten hold the true count,
     four balls (`42,FBBFBFBB,W`), which no count in the model can hold;
   - a substitution: `improperReentry`. The player is in the game until a later
     substitution removes him, as rule 5.10(d) has the umpire do.
3. **What the step does.** An event with a mark is applied only where it would
   have been refused with the matching refusal: `WalkWithoutFourBalls`,
   `StrikeoutWithoutThreeStrikes`, `PitchAfterPlateAppearanceEnded` or
   `ReentryNotAllowed`. A mark on an event the step would have applied anyway is
   itself refused (`DivergenceNotNeeded`), so a mark always records a real
   departure. An unmarked event is refused as now, so a typed mistake is still
   caught.
4. **At the game level.** The replay keeps a list of every marked divergence:
   its `EventRef`, its kind and its rule. The shell can show it beside the
   score, and later scoring credit can read it for odd scoring.
5. **Retrosheet.** Export writes the play as the file would, with the umpire's
   count in the count field, and a `com` record naming the divergence. (Changed by
   the owner on 2026-12-27: the umpire's count goes in only for a plate
   appearance that went on; a short walk or strikeout keeps the true count, as the
   real files do. T09h built it; section 7.10 of the event model has the text.) Import
   cannot read a mark from Retrosheet's free-text comments reliably, so it still
   refuses such a line and shows the comments near it; the scorer adds the mark.
   The audit's checker in `tools/` sorts documented divergences from file errors
   with its own reading of the comments, outside the core.

Item 5 differs from what the coordinator first proposed, "import sets the mark
only where the file's own comment documents the departure". Reading free text
into a mark in the core would guess, so the import keeps refusing, and the guess
stays in the audit tool. The owner approved this version.

## Not changed

The count rules of section 8.3, the award rules of section 7.7 and every other
refusal stay as they are. A marked plate appearance follows the same rules as
any other once the mark has set its count.
