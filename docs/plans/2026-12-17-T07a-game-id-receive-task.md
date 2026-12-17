# T07a: a game's identifier, and receiving a ledger

Task kind: domain logic. Spec: sections 5.2, 5.5, 6.9, 8.10 and 11.3 of
`docs/plans/2026-12-13-event-model-design.md`, and claim H3. Where a ruling below
differs from the design, the ruling wins. T07b, the file, comes after it.

## Task

The design names a game by its setup entry's identifier. A device gives every
game's setup the identifier `(device, 1)`, so two games begun on one device have
the same name. The coordinator tried it on 2026-12-17: two such games, joined,
fold to `IdentifierConflict` when both have plays, and fold as one game when the
second has none. `DifferentGames` could never be reported for two games begun on
one device.

Give each game an identifier of its own, and write `receive`, which joins a ledger
from another device with the one here.

## Input domain

A ledger is any finite collection of `GameEntry` values, in any order and with
repeats, as for the fold. The one received may be empty, broken, an older copy, a
newer copy, a fork, or another game. The one held here may be empty, which is a
device that has never had the game.

## Rulings

1. **Owner (2026-12-17): each game has its own random identifier, stored with its
   setup.** `GameId` is a nonempty string with a brand, in `src/domain/game.ts`.
   Runtime will make it, as it makes the device's.
2. **It is on the setup act**, beside `setup`, as a record's `anchor` is beside its
   `events`: `{ _tag, game, setup }`. A correction's replacement has no `game`, so
   no act can change which game a ledger is. The type and schema parameters of
   `Entry` and `Act` stay two.
3. **`EffectiveSetup` gains `game`.** `decideStart` takes the identifier after the
   device.
4. **`receive(local, received)`** is in `src/features/receive.ts`. It gives the
   folded game of both ledgers together, whose `entries` are what to store, or a
   refusal. Its `entries` are the fold's canonical set: an identical repeat counts
   once and parents are in canonical order, but no distinct entry and no field of
   an act is changed or dropped.
5. **Owner (2026-12-17): both copies are checked, and the refusal says which one
   is at fault.** The order of the checks:
   1. The received ledger does not fold: `ReceivedDoesNotFold { refusals }`.
   2. The local one is empty: the received game.
   3. The local one does not fold: `LocalDoesNotFold { refusals }`.
   4. The games differ: `DifferentGames { local, received }`, two `GameId`s.
   5. The two together do not fold: `LedgersDoNotJoin { refusals }`. A fork is the
      usual cause. Section 16 leaves what the scorer does then to the app.
6. **An older copy** joins to the local ledger unchanged, and the same copy twice
   is the same as once. Neither is a refusal.
7. **Each collection is iterated at most once.** The received one first; when it
   is refused, the local one need not be read.

## Out of scope

The file's text, storage, making random identifiers, merging a fork, and the
editors.

## Tests

| Fact | What tells it from a wrong version |
| --- | --- |
| Two games begun on one device, same device and setup, are `DifferentGames` with both identifiers, with plays and without | A check of the setup entry's identifier joins the second case |
| A correction that changes the setup leaves the game's identifier as it was. The new content and version are in force. The copies from before and after it join | A version whose `game` came from the content in force; one that ignored the correction |
| A newer copy, an older copy and the same copy again each give the longer game, compared whole and both ways round | Keeping only the local ledger; taking only the received one; keeping repeats |
| An empty local ledger takes the received game, compared whole | `LocalDoesNotFold` with `SetupMissing` |
| An empty received ledger, and both empty, are `ReceivedDoesNotFold { refusals: [SetupMissing] }` | Taking it as "nothing new"; looking at the local one first |
| A fork whose two sides each fold. Both start from `1@A`. One goes on with `2@A`, the other with `2@B`, and each then has its own `3@A`. The result is `LedgersDoNotJoin` with `IdentifierConflict` then `Fork`, every field | Reporting only the first refusal |
| Another game whose ledger is also broken, by a fault of its own beside its own setup, is `ReceivedDoesNotFold` with its whole diagnostic | `DifferentGames` looked at first |
| A broken local ledger and another game: `LocalDoesNotFold` with its whole diagnostic | `DifferentGames` looked at first |
| Both broken, with different diagnostics: the received one is reported | Looking at the local one first |
| A local ledger that lacks a parent the received one holds is `LocalDoesNotFold` | Folding only the two together |
| A received game whose setup `start` refuses is received, into an empty and into a matching local ledger, and replay of the result is `setupRefused` | Refusing it here |
| Section 13.3's paused plate appearance: B receives A's ledger, writes `6@B` and `7@B` with `decideRecord` on the received `entries`, and A receives them back. After each receive, compare the entries field by field; `4@A` and its correction `5@A` must be there. Check each written entry whole, and every row | A receive that keeps only effective events |
| Each argument is iterated at most once, as `iteration.test.ts` checks the fold | A second pass, or indexed reads |
| The strict codec round-trips a setup with its `game`, and refuses a setup act without one, with an empty one, and a setup replacement that has one. A plain string is not a `GameId` to the compiler | A decoder that drops `game` from a replacement |

As a property, on the generated two-device games of T06c's tests: cut a ledger at
any point after the setup in write order. Receiving the whole from the cut, and
the cut from the whole, gives the whole. The order and repeats of either change
nothing. At the cut before the setup, receiving the whole into the empty ledger
gives the whole, and receiving the empty ledger is `ReceivedDoesNotFold`.

Every fixture that writes a setup entry gains a `game`. Change the builders in
`test/support`, and expected values only where they hold a whole setup act or an
`EffectiveSetup`. No other expected value changes, and no test is loosened.

Before the handoff, make each wrong version of the table, one at a time, and
record the test that fails. Restore the code each time.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code` and
  `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. This target
  has no `tl-test`, whatever the brief says.
- Change `src/domain`, `src/features`, `test/domain`, `test/features` and
  `test/support`. In `test/docs/tsdoc.test.ts` and
  `test/docs/tsdoc-properties.test.ts` change only the minimums and their
  comments.
- TSDoc on every export and on every property, with the design section it
  implements. Never cite a ruling of this task by number in the code.
- New files stay under 250 lines and new lines under 80 columns. No dependency,
  `throw`, cast, non-null assertion or lint comment.
- No test with the five-second limit takes more than one second alone.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Task review

Codex reviewed this task on 2026-12-17 (`mxs4jmnk-j1vcoo`), with seven findings,
all accepted. F1 fixed the property at the cut before the setup. F2 allowed the
property minimum. F3 to F6 strengthened the table. F7 narrowed the opening claim
and ruling 4; its part on the design is the coordinator's when this lands.

## Done when

- Every row is a passing test, and each wrong version failed one.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`.
- The handoff lists every test whose expected value changed, and every departure
  from the design.
