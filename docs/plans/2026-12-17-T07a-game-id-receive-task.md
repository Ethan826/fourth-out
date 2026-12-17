# T07a: a game's identifier, and receiving a ledger

Task kind: domain logic. Spec: sections 5.2, 5.5, 6.9, 8.10 and 11.3 of
`docs/plans/2026-12-13-event-model-design.md`, and claim H3. Where a ruling below
differs from the design, the ruling wins. T07b, the file, comes after it.

## Task

The design names a game by its setup entry's identifier. A device gives every
game's setup the identifier `(device, 1)`, so two games begun on one device have
the same name. The coordinator tried it on 2026-12-17: two such games, joined,
fold to `IdentifierConflict` when both have plays, and fold as one game when the
second has none. `DifferentGames` could never be reported.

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
   refusal. It never changes or drops an entry.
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
7. Read each collection once.

## Out of scope

The file's text, storage, making random identifiers, merging a fork, and the
editors.

## Tests

| Fact | What tells it from a wrong version |
| --- | --- |
| Two games begun on one device with the same lineups are `DifferentGames`, with plays and without | A check of the setup entry's identifier joins the second case |
| A correction of the setup leaves the game's identifier as it was | A version whose `game` came from the content in force |
| A newer copy, an older copy and the same copy each give the longer game | Refusing an older copy |
| An empty local ledger takes the received game | `LocalDoesNotFold` with `SetupMissing` |
| An empty received ledger is `ReceivedDoesNotFold` with `SetupMissing` | Taking it as "nothing new" |
| A fork is `LedgersDoNotJoin`, with the whole diagnostic | Reporting only its first refusal |
| Another game whose ledger is also broken is `ReceivedDoesNotFold` | `DifferentGames` looked at first |
| A broken local ledger and another game: `LocalDoesNotFold` | `DifferentGames` looked at first |
| A received game whose setup `start` refuses is received, and replay reports it | Refusing it here |
| Section 13.3's paused plate appearance: B receives A's ledger, writes `6@B` and `7@B`, and A receives them back, with every row asserted | A receive that keeps only effective events |

As a property, on the generated two-device games of T06c's tests: cut a ledger at
any point in write order, and receiving the whole from the cut, or the cut from
the whole, gives the whole. The order and repeats of either change nothing.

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
  `test/support`, and in `test/docs/tsdoc.test.ts` the minimums and their comment.
- TSDoc on every export and on every property, with the design section it
  implements. Never cite a ruling of this task by number in the code.
- New files stay under 250 lines and new lines under 80 columns. No dependency,
  `throw`, cast, non-null assertion or lint comment.
- No test with the five-second limit takes more than one second alone.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Done when

- Every row is a passing test, and each wrong version failed one.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`.
- The handoff lists every test whose expected value changed, and every departure
  from the design.
