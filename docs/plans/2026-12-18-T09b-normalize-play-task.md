# T09b: normalizing a stated play

Task kind: a Domain type and one Features function, both specified by the
approved design and needed by export now and by import later. Spec: sections 7.5
to 7.7, 8.8, 8.11 and 11.2 (the rows for `order` and `forceRemovedAtOut`) of
`docs/plans/2026-12-13-event-model-design.md`, with claim F4 (section 14) as the
oracle and section 13.9 for the prefixes and play shapes.

## Task

A Retrosheet line cannot say a play's `order` or `forceRemovedAtOut` (section
11.2). Import reads a line into a `StatedPlay` and calls `normalizePlay`, which
works them out from the line and the state or refuses with
`PlayOrderNotDerivable` (section 8.11). Export needs the same function: a play
may be written only if the line's reading of it gives the same state (section
11.5, promise 1). Until import exists (T08b), the export projection checks each
play by turning it into the `StatedPlay` its line would give, normalizing that,
and replaying the result. So `normalizePlay` is built now, as section 8.11
specifies it, and T08b uses it unchanged.

The export plan is now four tasks: T09a the writer (done), T09b this one, T09c the
projection, T09d the `cwevent` round trip over the real games. The coordinator
records the new numbering in the build plan and backlog at landing.

Build:

- In Domain, `src/domain/raw-line.ts`: `StatedPlay` and `RawPlayLine` as
  section 8.8 defines them, with the representations of ruling 1.
- In Features, `src/features/line.ts`: `normalizePlay(state, stated, line)`
  returning the normalized `BatterPlay` or `RunnerPlay`, or
  `PlayOrderNotDerivable`, by rulings 3 to 6.

## What changes in the approved design

1. **The refusal's field is `rawLine`, not `line`.** Section 8.11 writes
   `PlayOrderNotDerivable { line }`, but `test/docs/tagged-error-fields.test.ts`
   refuses a tagged error's field named `line`, since Bun hides it from `toEqual`
   (T07b). The field is `rawLine: RawPlayLine`; the coordinator updates the
   design's five mentions at landing.
2. **Built before T08b.** The build plan put `normalizePlay` in T08b; export
   needs it first (owner's approval of 2026-12-18 to check export before import
   exists). T08b builds the text decoder and `importEventFile` on top of it.

Neither changes what the app does.

## Input domain

A `StatedPlay` that decodes under ruling 2's invariants, and any state the step
can reach. Where the play is impossible in that state, `normalizePlay` still
returns a record when it can, and the step refuses it on replay by name (ruling
6). Only `PlayOrderNotDerivable` is `normalizePlay`'s own refusal.

## Rulings

1. **Representations,** as the engine has them now:
   - A `StatedPlay` batter play is the `BatterPlay` fields with no
     `assertedBatter` (`src/domain/play-records.ts`); a runner play is the
     `RunnerPlay` fields. Outcomes are `RunnerOutcome` values with no `order` and
     with `forceRemovedAtOut` none (`src/domain/outcomes.ts`).
   - A `RawPlayLine`'s count is the `observedCountFields` range of
     `src/domain/pitch.ts` (0 to 3 balls, 0 to 2 strikes) or none for `??`; its
     batter is a `PlayerId`; its pitches are `PitchSequenceItem` values from
     `src/domain/export.ts`; its play is `Option<StatedPlay>`, none for `NP`.
2. **`listed`,** the origins of the play's outs and stated advances in the order
   the event field writes them. The schema refuses, at decode:
   - an origin listed twice;
   - a stated outcome whose origin is not listed;
   - a listed origin that is neither a stated outcome, nor the batter whose
     result is an out (`63`, `K`), nor a runner a part of the play moves (`SB2`,
     `CS3(25)`).
   An outcome stated for a runner a part also moves overrides the part's
   implied destination, as `src/features/runner-claims.ts` already resolves it.
3. **The batter.** A normalized batter play's `assertedBatter` is the raw line's
   batter, and nothing else (section 8.8).
4. **No third out, or no listed crossing.** The play comes back as stated, with
   no `order` and `forceRemovedAtOut` none on every outcome (section 8.11;
   rulings TR7 and TR8). Defaults stay implicit: the batter's out on a `63`, an
   award's forced advances, an unlisted runner. A play with an out and a crossing
   that leaves fewer than three outs is in this case.
5. **A third out with a listed crossing.**
   - Every listed out and crossing is written as an outcome with an `order`, the
     batter's out implied by his result included (claim F4's M1-shaped line).
   - Outs take their places in `listed` order. Each listed crossing keeps its
     place in `listed` if that is before the third out; one listed after it moves
     to just before it, the crossings keeping their `listed` order among
     themselves. Orders run 1, 2, 3 with no gap. A safe advance that neither
     crosses nor is out gets no order.
   - `forceRemovedAtOut` stays none on every out. Each out's force is derived
     from that order (section 11.2): a forced runner stops being forced once a
     runner behind him, the batter included, is out earlier.
   - `PlayOrderNotDerivable { rawLine }` when, by that derivation, the third out
     is the force out of a runner still forced or the batter's out at first
     before he touched it, while a listed crossing needs the force to have been
     removed (section 11.2, F0- and T1-shaped lines with the run listed); and
     when an unlisted runner's default crosses on the play (ruling TR8).
6. **Impossible plays.** A play with more than three outs, or one the state
   refuses for another reason, is returned as stated with no orders when the
   rules above do not refuse it; the step then refuses it on replay
   (`TooManyOuts` and the like), which names the real problem.

## Tests

Claim F4 is the oracle. Each case is a `StatedPlay` built as its Retrosheet line
states it, on a prefix of section 13.9, with the expected normalized record
compared whole (credits, causes, run and RBI marks, marks and `alongside` kept),
and its replay.

| Fact | Counterexample that would pass without it |
| --- | --- |
| P-shaped `S9.3-H;1X3(95)` on prefix Y: crossing order 1, out order 2, the run counts | the crossing ordered after the out |
| Q-shaped `S9.1X3(95)`: no order, runner from third absent from the outcomes, no run | a crossing invented for an unlisted runner |
| F-shaped line with no `-H`: runner from third unlisted, no order anywhere, replays to 0-0 | an order given to an unlisted runner |
| F0-shaped line with the run listed: `PlayOrderNotDerivable` with the line as `rawLine` | a guess that counts the run |
| R-shaped line (as F0, no run listed): no order, `forceRemovedAtOut` none | the flag set |
| M1-shaped line (batter out at first, then runner from first out at second, run from third listed): batter 1, run 2, runner 3, the batter's out written out, replays to 1-0 | the implied batter out left unordered |
| M2-shaped line with the run listed: `PlayOrderNotDerivable` | the run counted through a force |
| M2-shaped line with no `-H`: as Mc, no order, replays to 0-0 | an order added where TR7 allows none |
| M1c- and M2c-shaped lines: both normalize to Mc's record | the lost order guessed back |
| T0-shaped line with no `-H`: no order, the batter's out left implicit, replays to 0-0 | the implicit out written out |
| T1-shaped line with the run listed: `PlayOrderNotDerivable` | a guess |
| A single, a strikeout and `SB2` come back exactly as stated | normalization touching plays it should not |
| An out and a crossing with fewer than three outs: no order | ordering outside the third-out case |
| A home run with runners on and fewer than three outs: unlisted crossings stay implicit | defaults written out |
| A third-out runner play from parts, `CSH(25);SB2` style with a run listed: ordered from its parts | parts ignored |
| Two outs, a double play with two crossings listed and a safe advance listed between them: contiguous orders, crossings before the third out, the safe advance unordered | a gap, or a safe advance numbered |
| Two forced runners where an earlier out removes only one force, `listed` one way and then reversed: the two decisions differ as section 11.2 derives (section 15's open case) | the force read at the start of the play |
| An unlisted award crossing on a third out: `PlayOrderNotDerivable`; the same crossing listed: ordered | a crossing recorded that the line does not state |
| The line's batter differs from the state's expected batter: the record holds the line's, and replay refuses `AssertedBatterMismatch` | the expected batter used |
| Four outs on a play: returned unordered, and replay refuses `TooManyOuts` | the wrong refusal |
| Domain: both `StatedPlay` variants decode; a raw line with `??` and no play; counts 3-2 accepted and 4-0, 0-3 refused; each of ruling 2's three refusals; no `assertedBatter`, `order` or `forceRemovedAtOut` accepted on a `StatedPlay` | schemas that accept anything |

Before the handoff, break `normalizePlay` three ways and record the assertion
that fails: crossings ordered after the third out (P); the derived force flag set
true (M1); the batter taken from the state (the mismatch case).

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Add `src/domain/raw-line.ts`, `src/features/line.ts` and tests under
  `test/domain/` and `test/features/`. Build the prefixes from the fixtures of
  `test/support/worked/section-13-9.ts`. Register any new closed vocabulary in
  `eslint.config.js` and `test/support/vocabulary-inventory.ts`, and raise the
  TSDoc gates' minimums. Change nothing else in `src/`.
- Reuse the step's own functions for resolving outcomes, deriving forces and
  classifying outs (`src/features/step-play.ts` shows how they compose); do not
  write a second rule set.
- TSDoc on every export and every property. No cast, non-null assertion, `throw`
  or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass, and the three broken versions each failed its assertion.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`.

## Task review

Codex reviewed this task on 2026-12-18 (`mxtaasyv-bopl8y`), with seven findings,
all accepted. F1 replaced the oracle with claim F4's lines. Section 13.9's ledger
records hold uncounted crossings, which a line cannot state. F2 became ruling 1, F3
rulings 2 and 6, F4 and F5 the tests, F6 the field `rawLine` (listed under
changes), and F7 the numbering stated under "Task". The review left three points
to the owner and coordinator: the refusal's field, the placement of several
crossings (ruling 5) and `listed`'s invariants (ruling 2). The coordinator
settled all three: the gate decides the field name, and the other two follow
section 11.2's rules and add none of their own.
