# R02a: from what the scorer did to a proposed act

Task kind: new code in Domain and Features. The first half of step 4 of `docs/plans/2026-12-29-keeping-games-design.md`. Read that design with its dated changes, and sections 8.10 and 8.14 to 8.19 of the event model. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

One pure function takes a game's entries, the identifier of the opening and an intent, which is what the scorer did. It answers with a question, a refusal or a proposal. It adds no rule of baseball: each intent goes to the one function that already decides it.

## Input domain

Any entries, also a ledger that does not fold or whose setup is refused. Any intent that its type allows, with names of entries that may not exist. The function reads each collection once and changes nothing.

## Rulings

1. **Intents.** `ScorerIntent` in Domain is a tagged union, with one case for each row.

   | Intent | Holds | Decided by |
   | --- | --- | --- |
   | a typed pitch | the pitch, the umpire's count if given | `pitchActFor` at the end of the game, then `decideRecord` at the end |
   | a click | the click, the entry, the answers | `actFor` at the end of the game, then `decideRecord` at the end |
   | a choice of the menu, one case each | the named act, and what that function takes | `mistypedLastPitch`, `atBatWentOn`, `keptAtPlate`, `changeResult`, `joinOnPitch` |
   | events at a place | a `RecordIntent` | `decideRecord` |
   | a correction | the named act and its replacement | `decideCorrect` |
   | an older at-bat replaced | the named act and its events | `replaceAtBatEnd` |
   | a retraction | the named act | `decideRetract` |
   | undo | nothing | `decideUndo` |

2. **Answers.** A question is an answer that the scorer can settle: the umpire's count for a pitch or a click, a short count, missing fielding facts, and whether a force still held. Everything else that is not a proposal is a refusal, a misfit too. Each holds what the function gave, unchanged, also when a function of the menu gives a question as its failure. A proposal holds the entry, the replay, what `movedBy` lists, and the runners whose crossings do not count, which is empty for an intent that cannot have any.
3. **The state for a pitch and a click** is the state at the end of the replay. When the ledger does not fold, its setup is refused or an earlier event is refused, the answer is the refusal that `decideRecord` gives for a record at the end, and nothing is asked. Note that `currentState` gives the state before the first refused event, so it cannot tell a broken game from a sound one.
4. **The identity for a pitch and a click** is that of the entry that `decideRecord` will write, item 0. A test compares the two.
5. **The same input gives the same proposal**, field for field. Saving relies on this: it works an act out again and compares (R02b).
6. **Where it lives.** The intents are types in Domain. The function and its answer are in Features, since the answer holds a replay. Nothing calls the function until R02b.

## Tests

In `test/features`, so CI runs them. Each on a small game, with the expected entry written out.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | each of the twelve intents gives the entry that its own function gives, and at least one refusal or question of each that has one comes back unchanged | an intent sent to the wrong function |
| 1 | a typed third strike is one entry with two events; a click that needs an `X` is one entry with two | a pitch recorded alone |
| 2 | a change that moves pitches to another batter lists them; one that moves none lists none | `movedBy` not called |
| 2 | a click where a runner crosses without scoring names that runner | the fact dropped |
| 3 | a ledger that does not fold, a refused setup and an earlier refused event, for a pitch and for a click | a state made up for a broken game |
| 4 | the references in the events of a pitch and of a click name the entry that is written | an identity that belongs to no entry |
| 5 | generated games and intents: two calls give equal answers, and a proposal folds and replays with the entries | a hidden input |

## Rules

AGENTS.md and the code skills hold. A new vocabulary is registered in `eslint.config.js`. No line of a new file in `src` is over 80 columns. Set the TSDoc minimums and the count of tagged errors to the exact numbers. A new core test takes at most 500 ms alone on this Mac, since GitHub takes about twice as long. Change no existing function and no existing test, apart from those counts. Comments name no ruling and no task.

## Done when

The tests pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete. The coordinator plays real games through it and compares each entry with the one that the core gives alone, and plants faults.
