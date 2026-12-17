# T06c: replay, the state at a point and the decide functions

Task kind: domain logic. Spec: sections 5.4, 6.4 to 6.8, 8.2, 8.7 and 8.10 of
`docs/plans/2026-12-13-event-model-design.md`, section 13, and the claims of
section 14 named below. Where a ruling below differs from the design, the
ruling wins.

## Task

Replay a whole game from its folded ledger, give the state at any point, and
decide what each act of the scorer writes: start a game, record at the end,
insert, correct, retract and undo. Everything is pure and lives in Domain and
Features. After this task a program can keep a game with no code outside these
functions but storage.

The fold (`foldLedger`), the step, `entryBefore` in `src/features/order.ts` and
`undoCandidate` in `src/features/force.ts` exist. Use them. Both take the sealed
ledger that `checkLedger` gives, and `effectiveGame` takes the same one, so check
the entries once and derive both from that. Read the caller's collection once,
as the fold does.

## What changes in the approved design

The owner approves these with the task.

1. A decide function returns the entry and also the replay of the game with the
   entry in it (ruling 5). The design returns the entry alone.
2. A new function, `decideStart`, writes the first entry of a game (ruling 6).
   The design has none.
3. A correction of an entry that comes after the first refused event is refused
   as `RecordAfterError` (ruling 9). The design says this of a new record only.
4. An act that names an entry the ledger lacks is `EntryNotInLedger { named }`
   (ruling 8). The design has no case for it.

Smaller differences: `ForkedLedger` becomes `LedgerDoesNotFold` with the whole
list (ruling 7); refusals of the fold serve the decide functions (ruling 8); the
state for the editors gets a function, `currentState` (ruling 3); and the last
possible counter has a refusal (ruling 4).

Claims of section 14 in scope: L2 to L4, L8, L10, L12, R1 to R7, R10 to R14 and
C5, each as far as it needs no codec and no raw line.

## The properties to build to

1. **Replay is the step, repeated.** It decides nothing of its own.
2. **Whole or nothing.** A decide function returns one entry or one refusal. It
   never returns an entry that the fold would refuse.
3. **An act answers for its own events only.** If the step refuses one of them
   at its place, nothing is written. If the act makes a later event impossible, the
   act is accepted, and replay flags that event.
4. **Nothing is lost.** Every effective event is in the replay, in game order,
   with or without a state.

## Input domain

Ledgers are any finite collection of `GameEntry` values that the strict decoder
or a decide function can make, in any order and with repeats, as for the fold.
Contents come from decoders and checked constructors. Devices take turns, so a
ledger with a fork is refused and never merged.

## Rulings

Owner rulings take effect with the owner's approval of this task. The rest are
the coordinator's.

**Replay**

1. **The result** is section 8.7's: `ReplayOf` in `src/domain/replay.ts`, with
   both refusals as type parameters, and `Replay` in `src/features/replay.ts`.
   `ReplayOutcome` and `ReplayResult` are `Schema.Enum`s, registered in the lint
   and in the test inventory. `Array.mapAccum` fits the scan: it takes a state
   and an event to the next state and a row.
2. **`stateAt`** and its three refusals are section 8.7's. A reference matches
   only when its entry, version and item all do, so one from an older fold is
   `EventNotReplayed`.
3. **`currentState`** gives the editors the state they work from: after the last
   event, or before the refused one. For a refused setup it is
   `StateOfRefusedSetup`.

**Every decide function**

4. **The new entry** has the head as its one parent, one more than the highest
   counter in the ledger as its counter, and the device it is given. A counter
   is a safe integer, so a ledger that holds the largest one can take no more
   entries: `CounterExhausted { highest }`. Only a made-up file can get there.
5. **Owner: the result** is `Decided { entry, replay }`, where `replay` is the
   replay of the ledger with the entry in it. The function needs it for its own
   checks, and the editors need it to show what an act would do, a play it breaks
   included, before the scorer commits it.
6. **Owner: `decideStart`** takes a device and a `GameSetup`. It gives the setup
   entry with counter 1 and no parent, or `IllegalLineup`.
7. **A ledger that does not fold** cannot take an act. The refusal is
   `LedgerDoesNotFold { refusals }`, with the fold's whole list. The design's
   name for it, `ForkedLedger`, fits one of sixteen cases.
8. **What an act names.** The design's refusals of the fold serve here too, with
   the same fields. Their `entry` is the identifier the new entry would have had.
   They are `CorrectionOfRetracted`, `ReplacementKindMismatch`, `RetractionOfRetracted`,
   `TargetKindMismatch` and `AnchorNotEvent`. **Owner:** an identifier that is
   not in the ledger is `EntryNotInLedger { named }`, which comes first.

**Each act**

9. **The check of an act's own events** reads the replay of the ledger with the
   new entry in it. For a record or a correction of one, look at the rows of the
   entry's subject. If one is `refused`, the act is refused with that
   inconsistency. If they are `afterError`, it is
   `RecordAfterError { refused }`, since nothing says whether they are legal.
   **Owner:** this holds for a correction as for a new record. So the scorer
   fixes the first refused event first. He can always correct that event, insert
   before it, retract, or undo.
10. **`decideRecord`** takes the events and a place: at the end, before an entry
    or after an entry. The anchors are section 5.4's. The entry
    in "before" is a `record`, in force or not. The entry in "after" is a `record`
    or the setup. While the setup in force is refused, every record, and every
    correction of one, is `RecordAfterSetupRefused { setup, version }`.
11. **`decideCorrect`** takes an entry and its new content. The scorer may name
    the subject or any correction of it. The entry stored targets the version in
    force. Both the subject and the entry named must be in force, since a
    correction can be in force while its record is not, and a new one would then
    be written with none of its events checked. Otherwise it is
    `CorrectionOfRetracted`, whose `target` is the entry named if that one is out
    of force, and the subject if not. `ReplacementKindMismatch` has the target
    that would have been stored. A correction of the setup is refused only by
    `IllegalLineup`, whatever it does to later events.
12. **`decideRetract`** and **`decideUndo`** have no events of their own, so no
    inconsistency refuses them. An event they bring back may be flagged by
    replay. Undo is section 6.5's. It takes back the device's own newest undoable
    act in force, or it is `NothingToUndo { device }`. Undo never picks an undo.
    The scorer may still retract one by name, which brings back what it undid
    (section 5.4). Only a redo command is later work.
13. **The order** when an act breaks several rules: `LedgerDoesNotFold`,
    `CounterExhausted`, `EntryNotInLedger`, the fold's refusals in the order of section 6.9, then
    `RecordAfterSetupRefused` or `IllegalLineup`, then ruling 9.
14. **Not in this task.** `receive`, for a handoff, is T07's. The raw line, with
    `checkLine`, `lineContext` and an act that writes nothing, is T08's, so
    `decideRecord` always gives an entry here. `projectForExport` is T09's.

**Left by T06b**

15. `test/features/step-late-games.test.ts` plays eight fixed seeds. Make it a
    property that draws a new seed, card, inning and starting score on each run.
    Draw the inning and the score together, since an untied game is over after
    nine. Check the ending only in games that reach one, and the whole-state
    oracle on every row. Keep the fixed seeds as a second test, which shows that a
    walk-off, a regulation ending, an extra inning and an uncounted crossing on
    the last play are reached.

## Out of scope

Everything in ruling 14, merging, redo, storage, the clock and the editors. A
finding about one of these is later work.

## Tests

Write each test before the code it tests.

**Section 13.** Every worked example, through the decide functions, with every
row asserted: 13.1 to 13.8, 13.10 and 13.11. A handoff in them is the other
device writing the next entry. Steps that use a codec are later work.

- Where the section shows a row that a decide function must refuse to write, as
  in 13.4's control and 13.8's prefixes B to D, test both: the refusal of
  `decideRecord`, and the replay of a ledger built with the strict entry decoder.
  Claim R13's refused setups are built that way too.
- After 13.6's last play the state has the next batter and a fresh count, as
  `step-worked-endings.test.ts` says. The table's "game over" is for display.
- Section 13.9: record each play with the pitch before it as one entry, P0 and
  the two plays with a missing order included, and check the resolutions.

**A substitution heard about late.** The announcer says, after the bottom of the
second, that the home team changed its center fielder before the top of it. An
insert before that half's first entry is accepted, every later row applies, and
the new player is in center field and in the batting order in each. Then the
same with a player who has batted since: the insert is accepted, its replay
flags his batter play as `AssertedBatterMismatch`, a record at the end is
`RecordAfterError`, a correction of that batter play is accepted, and then every
row applies. Last, the new player under a made-up name, with a correction of the
name that keeps the identifier. Every later row has the same score, outs, bases,
lineups, count and resolution. Only the version in a reference to the corrected
substitution may differ.

**Pairs that must differ:**

| Accepted, or one result | Refused, or another result | What tells them apart |
| --- | --- | --- |
| An insert that makes a later play impossible | An insert the step refuses at its place | property 3 |
| A correction of the refused event | A correction of an entry after it | ruling 9 |
| An insert before the refused event | A record at the end | ruling 9 |
| Two events in one act, both legal | The second refused: nothing is written, the first event included | property 2 |
| Two inserts before the same entry: in the order written | Two inserts after the same entry: the later one first | section 6.7 |
| An insert before a retracted entry | The same before an entry the ledger lacks | rulings 8, 10 |
| An insert after a retracted entry | A correction of it: `CorrectionOfRetracted` | rulings 10, 11 |
| A correction named by its subject | The same named by an older correction in force, from the same ledger: the same stored target, a third entry | ruling 11 |
| A correction of a record in force | The same when the record was retracted and its correction was not, by either name | ruling 11 |
| Events for a record, and a setup for the setup | Events for the setup, and a setup for a record: `ReplacementKindMismatch` | ruling 8 |
| An insert after the setup | An insert before the setup, and one after a correction or a retraction: `AnchorNotEvent` | ruling 10 |
| A retraction of a retraction: the events come back | A second retraction of a retracted entry | section 6.5 |
| Undo on a device whose newest act is older than another device's: its own act goes | Undo on a device with no act, and on one whose acts are all out of force: `NothingToUndo` | section 6.5 |
| Undo twice: two acts back | A retraction of the first undo: the act it undid comes back | ruling 12 |
| A refused setup, corrected, with events under it | A record, and a correction of a record, in a game whose setup is refused | rulings 10, 11 |
| The state after an event, by a copy of its reference | A reference whose version, entry or item alone differs: `EventNotReplayed` | ruling 2 |
| `stateAt` with none: before the first event | `stateAt` with the first event | section 8.7 |

In each row, check the stored anchor or target as well as the result, and start
both sides from the same ledger. For inserts, check the whole walk, retracted
entries included. Show the caller's ledger unchanged after a refusal.

**Other fixed cases.** A record at the end when the newest entry is a correction
or a retraction, and when no event is left in force. `currentState` with no
event, after the last event, with the first event refused, and with a later one
refused. A collection that can be read only once.

**Refusals.** One test for each refusal of each function, with every field, and
one for each neighboring pair in ruling 13 that one act can break.

**Properties**, on games that a generator writes through the decide functions
only, on two devices, with every kind of act and place:

- R1, R2 and P7: each row is the step applied to the state before it, and
  replaying the first k events gives row k, for every k, also between two events
  of one entry.
- R3 and P8: after an accepted act that breaks an event, that event is
  `refused`, and every later one `afterError` with its reference. Nothing is
  missing and nothing has a state. Some of the later events would have been
  accepted by a replay that skipped the refused one.
- Every entry a decide function gives is accepted by the fold, which then has
  that entry as its head, and `replay` in the result equals a fresh fold and
  replay of the whole ledger.
- L8: an accepted act that can be undone, then an undo at once on the same
  device, give back the setup and its version, each event with its reference, and
  the rows. The list of an event's versions still holds the undone correction.
- L10: an insert before X lands directly before X, with retracted entries
  counted. Whatever later comes between them in the walk descends from the
  insert.
- The ledger's order and repeats change no result.
- A refused act leaves nothing: the function gives no entry.

Show that the generated games include each kind of act, each place, an act that
breaks a later event, a repair of it, and every refusal but `LedgerDoesNotFold`,
`CounterExhausted` and those of a refused setup. Decide functions cannot make
such ledgers, so those come from the strict decoder in fixed tests: the whole
diagnostic in order, with repeated entries, and first in ruling 13's order.

Before the handoff, break the code in eight ways, one at a time, and record
which test fails for each: replay goes on after a refusal; an act that breaks a later
event is refused; an insert before X is anchored on X's own anchor; a record at
the end is anchored on the newest entry; undo takes another device's act; a
correction stores the target as named; the counter follows the device's own last
entry; `stateAt` ignores the version. Restore the code each time.

No test with the five-second limit may take more than one second when the suite
runs alone. The coordinator measures two more things. On a warm run, an insert near
the start of a legal game of 600 entries of one event each takes a median of at
most 100 milliseconds. And 5,000 events that all apply replay with no stack
overflow.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`,
  `readable-functional-code` and `decision-core-architecture` first.
- Run `bun run check` and `bun run test` directly, exactly as written. This
  target has no `tl-test`, whatever the brief says. Do not finish with tests you
  could have run and did not.
- Add or change files under `src/domain`, `src/features`, `test/domain`,
  `test/features` and `test/support`. In `eslint.config.js` change only
  `vocabularies`. In `test/docs/tsdoc.test.ts` change only the minimum and its
  comment, which says how many exports this task adds and removes.
- New files stay under 250 lines and 80 columns, with exports before private
  helpers, and no changed line in an old file passes 80 columns.
- No existing test is loosened or removed. `step-oracle-agreement.test.ts` and
  `step-p14.test.ts` write the string "refused", which becomes a registered
  name, so spell it another way there. The handoff lists every test that changed.
- No dependency, `throw`, cast, non-null assertion or lint comment.
- TSDoc on every export, with the design section it implements. Never cite a
  ruling of this task or its session by number in the code.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Task review

Codex reviewed this task on 2026-12-17 (`mxrtq7xo-qljr07`), with twelve findings,
all accepted. F1 added `CounterExhausted`, F2 the two checks of ruling 11, and F3
the sentence on retracting an undo in ruling 12. F4 to F9 changed the tests, and
F10 to F12 the rules and the measurements.

## Done when

- Every row above is a passing test, and the eight broken versions each failed
  one.
- `bun run check` and `bun run test` pass. The coordinator also runs
  `bun run engine`.
- The handoff lists every departure from the design and why, and any defect
  found in it.
