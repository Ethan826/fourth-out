# S03a: the play that a click makes

Task kind: new code in Domain and Features. Spec: `docs/plans/2026-12-27-click-entry-design.md`,
approved by the owner on 2026-12-27. Read all of it. Its sections "A click" and "The play" are the
rules here. Where this task and the design differ, stop and say so.

## Task

Given the state, a play button, the fielders clicked and where everyone ended, make the exact event for
the history. When a fact is missing, such as who made an out, say which. Nothing calls the
function yet. S03b adds the lists, the button states, the buttons that have no rows in the table, and
the `X` for a pitch the scorer missed.

## Input domain

Any reachable `GameState`; each of the 19 members of `PlayButton`; any list of fielders, empty and
repeated ones included; an entry from the table or one set by hand, legal or not; and any answers. The
function never throws. An entry that does not fit the state or the button gets a refusal of this function's
own, and a play that the rules refuse gets the step's.

## Rulings

All are the coordinator's, applying the design.

1. **Input.** A click has the button and the fielders in order. A fielder repeated in a row counts once.
   An entry is a `LikelyEntry`, or a hand-set one, which has the same places, the parts of a runner play, and all
   the outs in the order they happened. The caller also gives the `EventRef` and the version identifiers that
   the step's `EffectiveEvent` needs.
2. **Results**, checked in this order. Each is a tagged type, and the union in Domain is generic in the
   refusal, which Features fills with `Inconsistency`.
   1. The entry does not fit: it lacks a place for the batter or an occupied base, or has one too many; it has a
      batter's place on a runner play or none on a ball in play; the bases of its parts are not ones the button's part
      can have (one or more for a part with a base, none twice, and none for the others); on Error, the batter's
      own place says it is on an error, which the button already says; or its order of outs repeats
      someone or names someone who is not out, or a hand-set order leaves out someone who is.
   2. The step's refusal. When facts are missing, the step is tried with the pitcher standing in for each
      unknown fielder, so that S03b can drop an illegal entry before anybody is asked. The
      stand-in never appears in a result.
   3. The facts still missing, all at once: the main error first, then the batter's, then first to third, and
      for one person the out before the error.
   4. The force question (ruling 14).
   5. The event.
   Results 3 and 5 also list the runners whose run the step does not count, so that the scorer sees it first.
   **Answers** are kept by person and kind: who put him out, who made the error on him, and whether the force
   still held. The main error has one too. An empty list of fielders is no answer. An answer that nothing
   asks for changes nothing.
3. **The batter's result.** Each of Ground, Fly, Line, and Pop is a fielded out with that batted-ball type, and
   Bunt is one with the ground bunt. The three hits and Fielder's choice are the result of
   the same name, with the first fielder alone in `fielders` and no batted ball. The batter is the
   state's current one.
4. **Error.** One fielder makes `reachedOnError` with him in `fielders`. With more, it is a fielded out with
   no `fielders` and no batted ball, and the batter's stated outcome has one credit group in which only the
   last fielder erred: `5E3`. With none, the main error is a missing fact, and its answer is read as if it
   had been clicked. When the batter is then put out, his outcome has the error's group first and then the out's. The
   writer cannot spell that for two or more fielders. No play of the 2,402,116 in the event files has it, so
   the limit is accepted.
5. **Which outs the clicked fielders made**, on the five out buttons: those in the table entry's order of outs; or,
   when that is empty, the batter's out at first alone. For a hand-set entry it is the batter's out when that
   is the only out, and otherwise none.
6. **Dividing the fielders among those outs.** With k outs, the first gets all but the last k - 1 fielders, and
   at least one. Each later out gets the last fielder of the out before and the next fielder, and the last
   out gets that fielder and all who are left. When no fielder is left, an out gets the last one clicked alone.
   Two exceptions, both when the batter's out is first and k is 2 or more: on a Fly, a Line or a Pop he gets the
   first fielder alone; on Ground and Bunt with k = 2 his part ends at the first baseman, if the first baseman
   was clicked and is not last. If he was clicked twice, it is the first time that counts.
7. **Hits and Fielder's choice.** If exactly one person is out and more than one fielder was clicked, the
   whole list made that out. Otherwise each out's fielders are missing facts. On Error they always are.
8. **Where credits go.** On an out button, the event's `fielders` are those of the batter's out at first,
   clicked or answered, and his stated outcome, if there is one, has no credits for it. If he is not out at first,
   `fielders` has the clicked list when the clicks made no runner's out, and is empty otherwise. Every other out
   states its own credit group. For one person, the group of an error comes before the group of an out.
9. **What is stated.** An outcome is stated only when it differs from what the step fills in, has an
   order, or has credits. Ask the step's own defaults, and do not copy them.
10. **Missing facts.** They are an out that the clicked fielders do not cover, and a place marked as on an error. An
    error's answer makes one credit group in which the last fielder erred.
11. **Order.** It is stated only when a run crosses and the outs reach three. The outs from ruling 5 come
    first, then the others, the lead runner first and the batter last. Runs go just before the last out, the
    lead runner first. A hand-set entry gives the order of all its outs, which replaces this one. In every other
    play no order is stated, a hand-set one included, since the step needs none.
12. **Marks** are for balls in play only, since a runner play has none. They follow the design's table, at
    most one of its first five and a sacrifice beside it. A hand-set entry never gets the force-out or the grounded-into-double-play mark: two outs on Ground or Bunt are then
    a plain double play. If the step refuses a mark, that refusal is the result: the function does not try
    again without it.
13. **Runner plays.** Each button is one part kind, with one part for each base of the entry, or one part
    with no base. The fielders of an out that a part implies go in that part. Any other out states its own
    credits. The timing is on the pitch when `afterPitch` is true, except for Pickoff, Pickoff caught stealing and
    Balk, which are always between pitches. Clicked fielders mean nothing here.
14. **The force question.** Only for a hand-set entry. When the step takes the play but does not
    count a run because the third out is a force or the batter's before first, the function asks about the
    person who made it: was the force still on him when he was put out, or, for the batter, was he out before he
    touched first? No states `forceRemovedAtOut` on that out, and Yes leaves the event as it was. This
    replaces the design's question, "had he touched the base": a runner who touched it and went back is
    forced again (OBR rule 5.09(b)(6); event model, section 7.6). The question is asked only if stating
    the fact would give a play that the step takes and that counts another run.
15. **Placement.** Types in Domain, functions in Features, no import from Format or `tools/`.

## Tests

Each fixture asserts the whole event: parts, `fielders`, every credit group, the stated outcomes and those left
out, the exact set of marks, the order and the timing. Those that go through the step also assert which runs counted.

| Fact | Counterexample that would pass without it |
| --- | --- |
| The design's example: first occupied, one out, 6-4-3, `X1,X2/1B` gives `fielders` second then first, the runner's out by short then second, and the grounded-into-double-play mark; the half ends | the two credit groups traded |
| Two outs: `43(B)6(1)` is 4-3 and 3-6; 6-3 is 6, then 6-3; one fielder has both; 3-6-3-6 with the batter first is 3 alone, then all four; 6-6-3 is 6-3 | the exceptions of ruling 6 lost; every repeat dropped |
| A caught line drive with a runner doubled off; a fly and a ground ball with three outs, each with four fielders | the fly's exception applied to grounders |
| Single to right with the runner out at third: 9 asks for exactly him, 9-5 credits both and leaves right field in `fielders`; two outs ask for both, in order; the same for Fielder's choice | the outfielder credited alone |
| `E6`; `5E3`; an Error with no fielder; an Error with the batter then out at second, by one fielder and by two; a different runner who scores on an error of his own | the wrong fielder charged; the main error lost |
| Every row of the mark table, each beside a play one fact away: a sacrifice fly to center, against one to short; Fly and Line alike; one out against two; the runner on third scoring, against staying; a sacrifice beside a double play; table against hand-set outs, on Ground and Bunt | a mark given on every run or every two outs |
| A single with two out and a runner from first tagged out at third (a time play) as another scores: the run is before the out and counts. With two runs; and by hand, with an order of outs other than the inferred one | no order; the hand-set order ignored |
| A hand-set double play with no run states no order | an order nobody needs |
| Each runner button, with its exact part; a double steal, both targets in the entry's order; caught stealing, the runner out there, then safe on an error; a pickoff, safe on an error; a plain balk; a balk with an extra base on an error; the same with no error, which the step refuses | the part's default stated twice; the error lost |
| Timing after a pitch for all nine runner buttons; after a pickoff throw; after a pitch and then a comment | timing by button alone |
| Force question, by hand: a force for the third out as a run crosses asks about that runner; No counts the run, Yes does not and gives the first event again; the same for the batter at first; not asked for a table entry, or when the flag would be refused or count nothing | a run lost or added silently |
| Each misfit of ruling 2, exact | an extra place dropped, and a play recorded that differs from the entry |
| An illegal entry that also lacks a fact gets the step's refusal; a legal one gets the facts | the scorer asked about a play that cannot be |
| Property: from generated states and clicks, with legal entries that the test builds, the answers asked for lead to an event that the step takes, with everyone where the entry put him; at least a fifth of the cases ask for something | a function that always refuses, or never asks |
| Property: on a ball in play with no outs, changing a legal entry to put two runners on one base gives exactly `RunnersOnOneBase` or `RunnerPassed` | a refusal by another name |
| Property: an answer that nothing asked for leaves the result equal | stray answers used |

## Rules

- Follow AGENTS.md. Load `effect-v4`, `readable-functional-code` and `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Add files. Change existing ones in `src/features/` only to export something already there. Change
  `eslint.config.js` and `test/support/vocabulary-inventory.ts` only to register a vocabulary, and the
  minimums in the two TSDoc tests as AGENTS.md says. Change nothing in `docs/`, `src/format/`, `tools/` or `assets/`.
- No cast, non-null assertion, `throw` or lint comment. Files under 250 lines. Each new test within 1,250 ms alone.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`.
- The handoff lists each new export and file, and each existing file changed.
- The coordinator alone runs these checks, each on the version that lands:
  - the real plays of 2018, 2019 and 2023, rebuilt from button, fielders and entry: all 331,031 balls in play
    and 16,190 runner plays give the same state, and the credits of plays with two or more outs differ on
    at most the 20 known ones of 9,906, compared play by play with the list that the design's test script gives;
  - mutants of rulings 4 to 14 each fail an assertion;
  - the core tests' times on GitHub.
- For the real plays, "same state" is the design's C1: bases, outs, score and next batter. The coordinator's script
  takes the button, fielders and entry from S02's reader, and answers only what the function asks, from the real
  play's credits. It gives the function the replayed state and nothing else about the timing.

## Task review

Review `my7hoed4-osihos` (2026-12-28) had nine findings, all accepted. F1, an entry that does not fit, and what comes
first (ruling 2). F2, the Error button (ruling 4). F3, answers and credits (rulings 2, 8 and 9). F4, the two orders and
the repeated first baseman (rulings 6 and 11). F5, the force question (ruling 14), settled by the
Official Baseball Rules. F6, marks (ruling 12). F7, the tests. F8, the generic type (ruling 2). F9, the
coordinator's checks (Done when).
