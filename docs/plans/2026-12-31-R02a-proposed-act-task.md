# R02a: from what the scorer did to a proposed act

Task kind: new code in Domain and Features. The first half of step 4 of `docs/plans/2026-12-29-keeping-games-design.md`. Read that design with its dated changes, and sections 8.10 and 8.14 to 8.19 of the event model. Load the skills `decision-core-architecture`, `effect-v4` and `readable-functional-code`. Section 8.10 also describes raw lines and an act that writes nothing. Both are later work, and the types of today are right for this task. If you find another contradiction, follow the design, say in the handoff what you did, and finish.

## Task

One pure function takes a game's entries, the identifier of the opening and an intent, which is what the scorer did. It answers with a question, a refusal or a proposal. It adds no rule of baseball: each intent goes to the one function that already decides it.

## Input domain

Any entries, also a ledger that does not fold or whose setup is refused. Any intent that its type allows, with names of entries that may not exist. The function reads the caller's entries once, through one iterator, and changes nothing.

## Rulings

1. **Intents.** `ScorerIntent` in Domain is a tagged union, with one case for each row.

   | Intent | Holds | Decided by |
   | --- | --- | --- |
   | a typed pitch | the pitch, the umpire's count if given | `pitchActFor` at the end of the game, then `decideRecord` at the end |
   | a click | the click, the entry, the answers | `actFor` at the end of the game, then `decideRecord` at the end |
   | a choice of the menu, one case each | the named act, and what that function takes | `mistypedLastPitch`, `atBatWentOn`, `keptAtPlate`, `changeResult`, `joinOnPitch` |
   | events at a place | a `RecordIntent` as it is today, with typed events and never a raw line | `decideRecord` |
   | a correction | the named act and its replacement | `decideCorrect` |
   | an older at-bat replaced | the named act and its events | `replaceAtBatEnd` |
   | a retraction | the named act | `decideRetract` |
   | undo | nothing | `decideUndo` |

2. **Answers.** A question is an answer that the scorer can settle: the umpire's count for a pitch or a click, a short count, missing fielding facts, and whether a force still held. Everything else that is not a proposal is a refusal, a misfit too. Each holds what the function gave, unchanged, also when a function of the menu gives a question as its failure. A proposal holds the entry, the replay and what `movedBy` lists, as the design says. It has no list of runners whose crossings do not count, since the replay marks each crossing. A question keeps the list that its function gave.
3. **The state for a pitch and a click** is the state at the end of the replay. A record at the end can be refused before any pitch or click is looked at. The first of these is the answer, and nothing is asked: the ledger does not fold, the counter is exhausted, the setup is refused, an earlier event is refused. That is the order of `decideRecord`. This check is for these two intents alone: an undo, a retraction, a correction or an insert can still be right in a broken game. Note that `currentState` gives the state before the first refused event, so it cannot tell a broken game from a sound one.
4. **The identity for a pitch and a click** is that of the entry that `decideRecord` will write, item 0. A test compares the two.
5. **The same input gives the same proposal**, field for field. Saving relies on this: it works an act out again and compares (R02b).
6. **Where it lives.** The intents are types in Domain. The function and its answer are in Features, since the answer holds a replay. Nothing calls the function until R02b.

## Tests

In `test/features`, so CI runs them. Each on a small game, with the expected entry written out.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 1 | each of the twelve intents gives its whole entry. The games are chosen so that no other intent gives the same one. Undo and retraction take back different acts. A record goes before an entry in one case, after it in another | an intent sent to the wrong function |
| 1 | a typed third strike is one entry, the pitch and then the strikeout. A click that needs an `X` is one entry, the `X` and then the play | a pitch recorded alone, or the order turned |
| 2 | each of the five questions, whole: the count for a pitch, the count for a click, a short count, missing facts, a force. Two more come from `keptAtPlate` and `changeResult`, which give them as failures | a question of the menu called a refusal |
| 2 | whole refusals: a misfit, a refusal by the step for a pitch and for a click, `ResultNotLatest`, `ChoiceNotOffered`, `AtBatLeftUnfinished`, `NothingToUndo` and `EntryNotInLedger` | a refusal rebuilt with less in it |
| 2 | the moves, with each event and both batters, for a retraction that moves pitches, for one that moves none, and for a repair after which events that an earlier refusal had hidden have another batter | a comparison of only the last two replays |
| 2 | a click and a changed result where a runner crosses without scoring: the row of the replay marks the crossing as not counted | the fact lost |
| 3 | for a pitch and for a click, each of the four refusals, whole. Then two at once: the last counter with a pitch that would ask for a count, and the last counter with an earlier refused event | another order, or a question asked in a broken game |
| 3 | in a game with a refused event, an undo and an insert before that event are proposals | the check used for every intent |
| 4 | the refusal of a pitch by the step refers to the next entry, item 0. The refusal of a click's play after an added `X` refers to item 1. The next entry's identifier is written out | an identity made up for the trial, which the fold would hide in the final replay |
| 5 | generated games and intents: two calls give equal answers. The proposal's replay equals a new fold and replay of the entries with the new one. At least half of the runs are proposals | a function that always refuses |
| Input domain | a changed result with an iterable that can be read once: the same proposal, one reading, and the entries unchanged | the caller's entries read again |

## Rules

AGENTS.md and the code skills hold. A new vocabulary is registered in `eslint.config.js`. No line of a new file in `src` is over 80 columns. Set the TSDoc minimums and the count of tagged errors to the exact numbers. The limit for a core test is GitHub's 1,250 ms, and the coordinator runs that check. Aim at 500 ms on this Mac, which is a guide and no condition. Change no existing function and no existing test, apart from those counts. Comments name no ruling and no task.

## Done when

The tests pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete. The coordinator plays real games through it and compares each entry with the one that the core gives alone, and plants faults.

## Task review

Review `myc209vc-aowqw1` (2026-12-31) had nine findings, six of them major, all accepted. F1: the coordinator's list and trials. F2: ruling 3 and its tests. F3: the raw line, at the top and in ruling 1. F4: ruling 2. The replay marks each crossing, so a proposal has no list of its own, and the design needs none. F5 to F8: Tests. F9: Rules.
