# T09b: normalizing a stated play

Task kind: a Domain type and one Features function, both specified by the
approved design and needed by export now and by import later. Spec: sections 7.5
to 7.7, 8.8, 8.11, 11.2 (the rows for `order` and `forceRemovedAtOut`) and 13.9
of `docs/plans/2026-12-13-event-model-design.md`.

## Task

A Retrosheet line cannot say a play's `order` or `forceRemovedAtOut` (section
11.2). Import reads a line into a `StatedPlay` and calls `normalizePlay`, which
works them out from the line and the state or refuses with
`PlayOrderNotDerivable` (section 8.11). Export needs the same function: a play
may be written only if the line's reading of it gives the same state (section
11.5, promise 1). Until import exists (T08b), the export projection (T09c) checks
each play by turning it into the `StatedPlay` its line would give, normalizing
that, and replaying the result. So `normalizePlay` is built now, as section 8.11
specifies it, and T08b uses it unchanged.

Build:

- In Domain, `src/domain/raw-line.ts`: `StatedPlay` and `RawPlayLine` as
  section 8.8 defines them. `StatedPlay` is a batter play with no `batter`, or a
  runner play, with no `order` and no `forceRemovedAtOut` on any outcome, and
  with `listed`, the origins of its outs and stated advances in the order the
  event field writes them. `RawPlayLine` holds the stated context (inning, side,
  batter, count or none for `??`), the pitch items and `Option<StatedPlay>`.
  Import `PitchSequenceItem` from `src/domain/export.ts`, where T09a put it.
- In Features, `src/features/line.ts`: `normalizePlay(state, stated, line)`
  returning the normalized `BatterPlay` or `RunnerPlay`, or
  `PlayOrderNotDerivable { line }`, by section 8.11's rules.

## What changes in the approved design

None. This builds what sections 8.8 and 8.11 specify, earlier than the build plan
placed it (in T08b), because export needs it (owner's approval of 2026-12-18 to
check export before import exists). T08b then builds the text decoder and
`importEventFile` on top of it.

## Input domain

Any `StatedPlay` and any game state the step can reach, including states where
the play is impossible: then `normalizePlay` returns its normalized record
anyway, and the step refuses it on replay, as section 8.11 has it. Only
`PlayOrderNotDerivable` is `normalizePlay`'s own refusal.

## Rulings

1. **The batter.** A batter play's `batter` comes from the raw line's stated
   batter and nowhere else (section 8.8).
2. **No third out with a crossing.** The play comes back as stated, with no
   `order` and `forceRemovedAtOut` false on every outcome (section 8.11, first
   bullet; ruling TR7). A runner the line does not list gets no outcome (TR8).
3. **A third out with a crossing.** Section 11.2's `order` and
   `forceRemovedAtOut` rows, applied as section 8.11 says: every out and
   crossing in `listed` is written out as an outcome with its `order`, the
   batter's out at first on a fielded out included; listed crossings go before
   the third out; outs take the order `listed` gives them; force removal is
   derived from that order with `forceRemovedAtOut` false, except where 11.2
   says the kind is open, which is `PlayOrderNotDerivable`. An unlisted runner
   whose default crosses is `PlayOrderNotDerivable`.
4. **Defaults** are worked out to find the play's outs and crossings and are
   never written (ruling R13).

## Tests

Section 13.9 is the oracle. Each case gives a `StatedPlay` as its Retrosheet line
would state it, the state before, and the expected result; replaying the result
gives the state 13.9's table shows.

| Fact | Counterexample that would pass without it |
| --- | --- |
| P (`S9.3-H;1X3(95)` on prefix Y): the run counts, order 1 to the crossing | the crossing ordered after the out |
| Q (`S9.1X3(95)`): no crossing listed, so no order, and no run | a crossing invented for an unlisted runner |
| F and F2 as their lines state them | the force derived from the wrong order |
| F0, R | `forceRemovedAtOut` set where the line cannot say it |
| O and T1 with the run listed: `PlayOrderNotDerivable` | a guess that counts the run |
| O and T1 without the run: normalized, and the replay gives 0-0 | a refusal where the line is readable |
| M1, M2 (written as `listed` puts the batter's out first and last) | `listed` order ignored |
| M1c, M2c and Mc (no crossing): no order | an order added where TR7 allows none |
| T0 | the batter's out at first missing from the written outcomes |
| A plain single with no out, a strikeout, and a runner play (`SB2`) come back as stated | normalization touching plays it should not |
| An unlisted runner whose award default crosses on a third-out play: `PlayOrderNotDerivable` | a crossing recorded that the line does not state |
| When the line's batter and the state's expected batter differ, the line's is used | the expected batter used |

Before the handoff, break `normalizePlay` three ways and record the assertion
that fails: crossings ordered after outs; `forceRemovedAtOut` set true when
derived; the batter taken from the state.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written.
- Add `src/domain/raw-line.ts`, `src/features/line.ts` and tests under
  `test/domain/` and `test/features/`. Register any
  new closed vocabulary in `eslint.config.js` and
  `test/support/vocabulary-inventory.ts`, and raise the TSDoc gates' minimums.
  Change nothing else in `src/`.
- TSDoc on every export and every property. No cast, non-null assertion, `throw`
  or lint comment. Files under 250 lines.
- Edit nothing under `docs/`.

## Done when

- The tests above pass, and the three broken versions each failed its assertion.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`.
