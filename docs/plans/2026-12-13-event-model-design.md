# The core event model: design

Status: approved by the owner on 2026-12-15, with the answers recorded at
the start of section 16. Written under tasks T01 and T01b
(`docs/plans/2026-12-13-event-model-design-task.md` and
`docs/plans/2026-12-13-event-model-design-T01b-task.md`). The code of T02
to T07b follows it. Known open points are in `docs/backlog.md`, "Overruled in T01b" and
"Checks for the first code tranches"; where code and tests show this
document wrong, fix both.

How to read the citations:

- `[RN: heading]` cites `docs/references/retrosheet-notes.md`, the
  coordinator's notes from Retrosheet's pages read on 2026-12-13, under
  the named heading. A Retrosheet fact the note does not record is marked
  "unverified", and section 11 gives each such token a disposition.
- "OBR" is the Official Baseball Rules, 2026 Edition. The coordinator
  checked these numbers against that edition (ruling R17): 5.11(a) and
  5.11(b) (the designated hitter, and the starting pitcher as designated
  hitter), 6.03(b) (batting out of turn), 7.01(a), (d) and (e) (regulation and called
  games), 7.01(b)(2) and 7.01(b)(2)(C) (the extra-inning runner), 7.02(a)
  (suspended games), 9.15(b), 9.16(g) and 9.16(h). Every other rule number
  in this design is marked "not in ruling R17", and the coordinator
  checks it before the owner reads the design (ruling R3).
- Papers are cited with authors, title, venue and year. The coordinator
  could not fetch them (ruling R17), so each paper citation is marked
  "not verified by the coordinator". No section number is given for a
  paper unless the paper names that part in its own title or headings,
  and then the heading is quoted and still marked unverified.
- "Ruling RN" is ruling N of session T01. "Ruling TRN" is the
  coordinator's ruling TRN of task T01b
  (`docs/plans/2026-12-13-event-model-design-T01b-task.md`), given on
  2026-12-15 in answer to that task's review.

Identifiers in examples: `7@A` is the entry with counter 7 written by
device A. `8@A#1` is the second event (items count from 0) in the
version of entry `8@A` that is in force. Player names stand for
Retrosheet player identifiers. Identifiers such as `murre001` in example
Retrosheet lines are illustrative and unverified.

When this design and the Official Baseball Rules disagree, the rules win
(owner, 2026-12-16).

## 1. Intent

`vision.md` asks for a scorekeeper that is as quick as a paper scorecard
and produces a record that can be kept, inspected and shared. Four
editors work on one game. A game scored on one phone opens on another,
even in the middle of a plate appearance at two balls and one strike.
The same game exports to Retrosheet, and Chadwick's `cwevent` checks
the export.

The event model is what makes that possible. It has three parts:

1. a ledger of the scorer's acts, which is the one authoritative
   record of the game (ruling 1);
2. a pure fold that turns the ledger into the effective sequence of
   game events (ruling 2);
3. a pure step that applies one game event to a game state, and a
   replay that folds the step over the effective events (ruling 2).

Everything a view shows comes out of replay: outs, score, bases, the
inning, the side at bat, the expected batter and the count (AGENTS.md,
"Architecture"; `vision.md`, "Shared rules and game history"). A
correction is one more entry in the ledger, and because every view is
recomputed from the ledger, the correction reaches every view. When a
correction makes a later play impossible, replay stops at that play and
flags it at its place in the scorecard (`vision.md`; ruling 10).

The ledger is also the handoff. The file a scorer sends to the next
device holds the whole ledger, so the receiving device has every
version of every entry and every reference between them (ruling 5).

## 2. Goals, non-goals and anti-goals

Goals:

- One ledger per game, append-only, whose entries refer to each other
  only by identifier (rulings 1 and 4; ruling C3).
- One fold from ledger to effective events, whose result depends only
  on the set of entries (ruling 4).
- One step and one replay, shared by every editor, Retrosheet import and
  export, and the handoff (ruling 2; ruling 8).
- One normalized play record that every editor produces before the step
  sees it (ruling 8).
- A history at the level of single pitches, with runner events between
  pitches and changes in the middle of a plate appearance (ruling 6).
- A named refusal or flag for every case outside the input domain, each
  reporting the identifier it concerns (task, "Input domain").
- Entries that keep every fact later scoring credit needs derivable,
  without a format change (ruling 7; ruling R13).

Non-goals for the first core:

- Scoring credit and statistics (ruling 7; section 15).
- Merging concurrent ledgers (rulings 3 and 4; section 15).
- Saved checkpoints of state (ruling 3).
- Suspended games resumed on another day, forfeits, batting out of turn,
  seven-inning games and courtesy runners (task, "Input domain").
- The outer layers: storage, the composition root and the editors
  (ruling 9). Section 10 lists what they need from the core.

Anti-goals. Each of these would count as failure even if the app
worked:

| Anti-goal | Why it fails |
| --- | --- |
| Outs, score, bases, inning, side or expected batter stored beside the history | Two homes for one fact; a correction would update one and leave the other (AGENTS.md, "Architecture"). |
| A handoff file that holds a snapshot of state or only the effective events | The receiver loses superseded versions and references (ruling 5). |
| Any act that refers to an event by its position | An insert-before would make the act resolve to a different event (ruling 4). |
| A fold whose result depends on the order in which entries arrived | A merge could never be added without changing results (ruling 4). |
| A fork resolved by picking a side | The core would guess (ruling 5). |
| Replay that skips a refused event and goes on, or applies part of it | Later state would rest on a play the rules refuse (ruling 10). |
| A default written into the ledger: an outcome that the play neither lists nor names in its `order`, or a responsible pitcher | A correction upstream could no longer change it (ruling R13). An outcome with an `order` is a stated outcome (ruling TR4, section 7.5). |
| A marker of who stated an outcome (a person, a typed raw line or an import) | One fact would get two rules: a stated outcome is checked the same way whoever wrote it (ruling TR4). |
| A second set of rules inside an editor | Two editors could disagree about one game (ruling 8; `vision.md`). |
| A Retrosheet letter used as a Domain value | The vocabulary would be defined twice (AGENTS.md, "Closed vocabularies"). |

## 3. Constraints

| Constraint | Source |
| --- | --- |
| Layers Domain, Features, Format, Runtime, Program, Facade; ESLint fails an import across an edge the table does not allow. Format may import Domain only. | AGENTS.md, "Architecture"; `eslint.config.js` |
| Outs, score, bases, the inning, the side at bat and the expected batter are derived by replay and never stored. | AGENTS.md, "Architecture" |
| Domain and Features are pure and total: failures are values, no throwing, no partial functions. | `decision-core-architecture` skill, "The core is pure and total" |
| A stateful use case is a step function, and state after a restart is rebuilt by folding the persisted inputs through the same step. | `decision-core-architecture` skill, "State: the shell holds it, the core transforms it" |
| Each closed vocabulary is defined once as a `Schema.Enum` in Domain and registered in `vocabularies` in `eslint.config.js`; a tag only one Format decoder knows stays a constant at the top of that decoder. | AGENTS.md, "Closed vocabularies" |
| TypeScript with Effect v4: `Result` for fallible pure functions, tagged errors, `Schema.Enum` for a vocabulary. | AGENTS.md; `effect-v4` skill, "v3 names that are wrong in v4", "Closed vocabularies" |
| No behavior selected by a flag or environment check; implementations are injected. | AGENTS.md, "Architecture" |
| Chadwick and boxball-rs give ideas only; no copied, translated or closely paraphrased code. | AGENTS.md, "Prior art and provenance" |
| Published components are named with their sources; an invented algorithm is flagged. | AGENTS.md, "Architecture"; section 12 |
| The ledger is append-only; a correction, a retraction or an undo is a new entry. | Ruling 1 |
| Ledger, then fold, then replay; no checkpoints, no merge machinery now. | Ruling 3 |
| Identifiers are (device, counter) pairs with a Lamport counter; acts refer by identifier; the fold ignores arrival order. | Ruling 4; ruling R20 |
| One device scores at a time; the handoff holds the whole ledger; the core detects forks and never resolves them. | Ruling 5; ruling C3 |
| A pitch-level history. | Ruling 6 |
| The first core derives game state only; facts for later credit stay derivable. | Ruling 7; ruling R13 |
| Replay stops at the first refused event; later events show with no state. | Ruling 10 |
| Undo retracts the most recent act still in force, whoever wrote it. | Ruling 11, changed on 2026-12-30 |
| MLB regular-season rules, with the extra-inning runner and early official games. | Ruling 12 |
| Game setup is a ledger entry; a regulation ending is derived; an early ending is an entry. | Ruling R14 |
| A raw line's pitches are matched as a prefix against pitches already recorded. | Ruling R12 |

## 4. Approaches

Three approaches were considered (ruling 3).

Approach A: ledger, fold, replay. The ledger holds acts. The fold
computes the effective events from the whole ledger, and replay runs
the step from the setup to the end every time a view needs state. A game
holds a few hundred events (about 300 pitches, 80 plate appearances and
a few dozen runner events and substitutions), so a full replay is a
linear pass over a short list. The cost is recomputation on every
change, which is small at this size. The gain is one path for
everything: opening a game, receiving a handoff, recovering after a
crash and showing the state after a correction all run the same fold
and the same replay.

Approach B: A plus saved checkpoints. Replay would start from the
nearest saved state before the change. The gain is speed on long
histories. The costs are a second home for state, which AGENTS.md
forbids, and an invalidation rule for every checkpoint after a
retroactive edit. A checkpoint that survived a correction it should not
have would show wrong state with nothing to flag it. At a few hundred
events there is no speed problem to solve. Declined (ruling 3).

Approach C: the ledger as a sequence CRDT from the start. The game order
would be a replicated growable array (Roh et al. 2011) and each entry's
content a register, so two devices could score at once and merge. The
gain is concurrent scoring. The costs are merge semantics that baseball
does not have yet: two scorers who both record the same pitch produce
two pitches, and no published sequence CRDT knows that they are one.
Declined for now (ruling 3), with the format kept ready for it
(ruling 4).

Choice: approach A, with the merge-ready identifiers and references of
ruling 4. Section 6.10 shows where in the fold a later merge would go.

## 5. The ledger

### 5.1 Identifiers

Each entry has an identifier `(device, counter)` (ruling 4).

- `device` is a random identifier the device makes once and keeps
  (Runtime generates and stores it; section 10). Devices never share
  one.
- `counter` is a Lamport clock (Lamport 1978, the headings "Logical
  Clocks" and "Ordering the Events Totally", not verified by the
  coordinator; ruling R20). A device
  writing a new entry gives it one more than the highest counter in the
  ledger that device holds. Receiving a handoff is Lamport's "receipt
  of a message": the receiver's next entry takes one more than the
  highest counter in what it received.
- Identifiers are totally ordered by counter, then by device identifier
  for equal counters. This is Lamport's total order with the device
  identifier as the order on processes. Sections 6.6 and 6.7 use it.

Changed on 2026-12-31 (owner; `2026-12-29-keeping-games-design.md`): each
proposed act gets a new random identifier, and `device` contains it. So no
identifier is used for two acts, even when an old copy of a file is put back,
and a request that is sent twice names the same act. From 2026-12-30 until
then each opening of a game had one identifier.

Under the baton every entry is written after every entry already in the
ledger, so counters across the whole game run 1, 2, 3 and so on, whatever
device writes them. The first entry's counter is 1. The per-game counter
of the task's first draft is replaced by this clock (ruling R20, which
supersedes ruling R11 and keeps its counter rule).

### 5.2 The envelope

Every entry has the same envelope:

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | `EntryId` | `(device, counter)`, section 5.1 |
| `parents` | `Array<EntryId>`, a set | The heads of write order the writer had seen when it wrote the entry: write order (ruling C3). Empty only for the setup. Under the baton it holds exactly one identifier, the entry it was written after, which ruling C3 calls the parent. |
| `act` | `Act` | One of the four kinds in section 5.3 |

`parents` is a set from format version 1 so that a later merge can
record everything a writer saw without a format change (ruling 4;
section 6.10). The first core's fold refuses an entry with two or more
parents by name (`MultipleParents`, section 6.3), because under the
baton no device can see two heads. "The parent" below means the one
member of `parents`.

The ledger file has a header with the format version (section 5.6). A game
is named by its `GameId`, which the setup act holds (section 5.3). It is not
the setup entry's identifier: every game a device begins has the setup
identifier `(device, 1)`, so two games begun on one device would share that
name (T07a, owner, 2026-12-17).

No entry has a wall-clock time. Order comes only from references
(ruling 1). An entry has no position, index or count of events
anywhere: every reference field has type `EntryId` (section 14, claim
L2).

### 5.3 Entry kinds

| Kind | Fields | What it does |
| --- | --- | --- |
| `setup` | `game: GameId`, `setup: GameSetup` | Starts the game and names it. Root of write order and of game order (ruling R14). `game` is a random nonempty string that Runtime makes; a correction's replacement holds a `GameSetup` only, so no act can change which game a ledger is. |
| `record` | `anchor: EntryId`, `events: NonEmptyArray<GameEvent>` | Adds events to the game. The events follow the anchor entry in game order, in list order. |
| `correct` | `target: EntryId`, `replacement: GameSetup` or `NonEmptyArray<GameEvent>` | Gives a new version of the content of a `setup` or `record` entry. |
| `retract` | `target: EntryId`, `cause: scorer` or `undo` | Takes a `record`, `correct` or `retract` entry out of force. |

`GameSetup` holds the two teams, which one is home, the rules profile
(one value now: MLB regular season, ruling 12), and for each team its
lineup: nine batting slots, its fielders by position, and whether and
how it uses the designated hitter (section 7.8).

A `record` entry may hold several events because one act of the scorer
may add several: the guided pad records a pitch and the passed ball on
it as one act, and a raw line adds the rest of a plate appearance as
one act (task, box 4 example). The events inside an entry are its
content. They are addressed as `entry#item` in replay output, and no
act ever refers to one of them; acts refer to entries.

Places are entry boundaries only (owner ruling R31). An insert before or
after names a whole entry, so a new `record` entry lands before or after
all of that entry's events, never between two of them. To add, remove or
change an event inside a multi-event entry, the scorer corrects that
entry. The correction holds the entry's full new event list, and that
list replaces the old one as a version (section 6.6). The editors decide
how this looks to the scorer: the guided pad may offer "insert a pitch
here" between two pitches of one entry, and it writes a `correct` entry
for that. Section 13.1 shows a pitch added inside box 4's `9@A`.

### 5.4 The scorer's acts

| Act | Entry written | Notes |
| --- | --- | --- |
| Record at the end of the game | `record`, anchor = the entry that holds the last effective event (the setup if there is none) | The usual act. |
| Insert before event entry X | `record`, anchor = the entry immediately before X in the current game order, or the setup when X is first (ruling R20) | Stored as an insert after that entry; there is no separate encoding. Written at the end of write order, placed early in game order (ruling C3). Section 6.7 shows why it lands immediately before X. |
| Insert after event entry Y | `record`, anchor = Y | Y may be retracted (section 6.7). |
| Correct entry X | `correct`, target = X, or the correction of X in force | Replaces the whole content of X. Moving an event is a retraction plus an insert; for an event inside a multi-event entry, the retraction is a correction of that entry without the event. |
| Add, remove or change an event inside multi-event entry X | `correct`, target = X, or the correction of X in force, replacement = X's full new event list | Ruling R31: no act refers to a place inside an entry (section 5.3). |
| Retract entry X | `retract`, target = X, cause `scorer` | X stops being in force. Retracting a retraction brings its target back. |
| Undo | `retract`, cause `undo`, target = the most recent undoable act still in force | Ruling 11, changed on 2026-12-30. Section 6.5 defines "undoable". |
| Call the game early | `record` holding a `gameCalled` event with its reason | Ruling R14; accepted only when the game is official (section 8.5). |
| Hand off | no entry | The ledger file is sent; section 11.3. |

The decide functions in Features (section 8.10) produce each entry from
the ledger and the scorer's intent, and refuse by name before anything
is written: a correction aimed at a retracted entry
(`CorrectionOfRetracted`, ruling 11), an undo with nothing to undo
(`NothingToUndo`), or an act whose own events the step refuses at their
place. An act whose events are legal at their place but that makes a
later event impossible is accepted and written (ruling 10).

### 5.5 Two orders

Write order (ruling C3). Each entry's parent, the one member of its
`parents`, is the entry it was written after. Under the baton the parents form one chain from the
setup to the newest entry, the head. A device continues from the head:
its next entry's parent is the head, and its counter is the head's
counter plus one. At a handoff the receiving device writes its first
entry with the last entry it received as parent.

Game order. Each `record` entry's `anchor` is the entry it follows in
the game. The anchors form a tree rooted at the setup. Section 6.7 turns
the tree into a sequence. Corrections and retractions have no anchor and
take no place in the game.

The two orders differ exactly when the scorer inserts. An insert-before
is the newest entry in write order and sits early in game order.

### 5.6 Format version

The ledger file's header states the format version, an integer starting
at 1. A reader that meets a version newer than it knows refuses the
whole file with `NewerFormatVersion { found, supported }` (Format,
section 11.3). Version 1 defines the four entry kinds, the event kinds
of section 7 and the vocabularies of section 9. A new event kind or a
new vocabulary value is a new version.

### 5.7 Type sketch

Sketch only, in Effect v4 style. Names are illustrative.

```ts
// sketch: src/domain/ledger.ts
import { Schema } from "effect"

export const EntryKind = Schema.Enum({
  Setup: "setup",
  Record: "record",
  Correct: "correct",
  Retract: "retract",
})

export const RetractionCause = Schema.Enum({ Scorer: "scorer", Undo: "undo" })

export const DeviceId = Schema.String.pipe(Schema.brand("DeviceId"))
export const Counter = Schema.Int.pipe(Schema.positive(), Schema.brand("Counter"))
export const EntryId = Schema.Struct({ device: DeviceId, counter: Counter })

export const Act = Schema.Union([
  Schema.TaggedStruct(EntryKind.enums.Setup, { setup: GameSetup }),
  Schema.TaggedStruct(EntryKind.enums.Record, {
    anchor: EntryId,
    events: Schema.NonEmptyArray(GameEvent),
  }),
  Schema.TaggedStruct(EntryKind.enums.Correct, { target: EntryId, replacement: Content }),
  Schema.TaggedStruct(EntryKind.enums.Retract, {
    target: EntryId,
    cause: RetractionCause,
  }),
])

export const Entry = Schema.Struct({
  id: EntryId,
  parents: Schema.Array(EntryId), // a set; canonical order is the total order of 5.1
  act: Act,
})
```

## 6. The fold

### 6.1 Input and output

```ts
// sketch: src/features/fold.ts
export const foldLedger: (
  entries: Iterable<Entry>,
) => Result.Result<EffectiveGame, NonEmptyArray<LedgerRefusal>>
```

The input is any collection of entries, in any order, with repeats
allowed. The fold treats it as a set. The output is either the effective
game or every refusal found, sorted in a canonical order (by refusal
kind in the order of section 6.9, then by the identifiers each reports,
in the total order of section 5.1). Sorting the refusals is what makes
the full diagnostic the same under any permutation (ruling R15).

`EffectiveGame` (a Domain type, so Format can read it; section 10):

| Field | Meaning |
| --- | --- |
| `setup` | An `EffectiveSetup`: `game`, the game's identifier from the setup act; `entry`, the setup entry's identifier; `version`, the identifier of the version in force (the setup itself or a correction of it); `setup`, that version's `GameSetup`; and `versions`, the identifiers of every version of it |
| `events` | The effective events in game order. Each has its `EventRef` (`entry`, `version`, `item`), the event, and the identifiers of every version of its entry, original first |
| `head` | The newest entry in write order, which the next act names as parent |
| `entries` | The canonical set, for views that show history (ruling 2: views read the fold's output and never the raw ledger) |

The fold runs in four phases. Phases 1 and 2 are the diagnostic
phases: they always both run, every check in them runs, and each check
reports every defect it finds, so a ledger with several independent
defects gets all of them in one diagnostic. Phases 3 and 4 run only if
phases 1 and 2 found nothing, because their rules assume a ledger whose
references resolve to one entry each.

### 6.2 Phase 1: identity

Group entries by identifier.

- Two entries with one identifier and equal contents (envelope and act
  compared field by field after decoding) are one entry. This outcome
  reports nothing, and the result is identical to the result without the
  copy (ruling C3).
- One identifier with different contents is `IdentifierConflict { id }`
  (ruling C3).

An identifier in conflict still takes part in phase 2, as a partly
known entry. Its known fields are those on which all its variants
agree: its kind, if every variant has the same kind; its `parents`, if
every variant has the same set; and each reference field (`anchor`,
`target`) that every variant has with the same value. Phase 2 uses the
known fields and skips, for that identifier only, any check that needs
a field the variants disagree on. References from other entries to it
resolve, because the identifier is present. This rule depends only on
the set of entries, so the diagnostic is the same under any permutation
(ruling R15).

### 6.3 Phase 2: structure

On the set of distinct identifiers, with the known fields of section 6.2
for those in conflict, each check below runs independently of the
others:

1. Every reference (each member of `parents`, `anchor`, `target`)
   resolves to an identifier in the set. Otherwise
   `MissingReference { entry, role, missing }`. A reference that does
   not resolve is left out of checks 2, 5 and 6; the entry's other
   references are still checked.
2. Every resolved reference points to an entry with a smaller counter.
   A Lamport counter guarantees this for any entry written by this core
   (section 5.1). If the resolved references among some entries form a
   cycle, the fold reports `ReferenceCycle { entries }` with the members
   of the cycle. It finds cycles as the strongly connected components
   of the reference graph that have more than one member or a self-loop
   (Tarjan 1972; not verified by the coordinator). Any other reference
   to an entry whose counter is not smaller is
   `ReferenceNotEarlier { entry, role, reference }`.
3. No entry has more than one parent. An entry with two or more is
   `MultipleParents { entry, parents }`. Under the baton a writer sees
   one head; section 6.10 says what this refusal becomes after a merge.
4. Exactly one entry has no parents, and it is a `setup`:
   - no `setup` at all is `SetupMissing`;
   - two or more `setup` entries with no parents are
     `MultipleRoots { roots }`, which lists every one of them in the
     total order of section 5.1;
   - a `setup` with a parent is `SetupNotRoot { entry }`;
   - a non-setup entry with no parents is `MissingParent { entry }`.
5. No two entries share a parent. Each entry that is a parent of two or
   more entries is `Fork { parent, children }`, with the children listed
   in the total order (ruling C3). Under the baton a fork means two
   devices scored past the same point.
6. Every `anchor` points to a `setup` or a `record` entry. Otherwise
   `AnchorNotEvent { entry, anchor }`. Every `correct` target is a
   `setup`, `record` or `correct` entry, and every `retract` target is
   a `record`, `correct` or `retract` entry. Otherwise
   `TargetKindMismatch { entry, target }`. A reference to an identifier
   whose kind is not known (section 6.2) is skipped by this check.

Two worked diagnostics, each the same under every permutation of its
entries and with any entry repeated (claim L3):

- D1. Take section 13.1's ledger, add a second `4@A` whose events differ
  from the first, and add `10@A` with parent `9@A` and anchor `99@C`,
  which is not in the ledger. The full diagnostic is
  `[IdentifierConflict { id: 4@A }, MissingReference { entry: 10@A, role: anchor, missing: 99@C }]`.
  The conflict does not hide the missing anchor, because check 1 runs on
  every identifier. Both variants of `4@A` are `record` entries with
  parent `3@A` and anchor `3@A`, so `5@A`'s references to `4@A` resolve
  and no other refusal fires.
- D2. Take section 13.3's ledger and add `1@B`, a second `setup` with no
  parents, and `2@B`, a `record` with parent `1@B` and anchor `1@B`.
  The full diagnostic is `[MultipleRoots { roots: [1@A, 1@B] }]`. Both
  setups are listed, and neither is reported as `SetupNotRoot`, because
  neither has a parent. (A `receive` of two such ledgers, if their game
  identifiers differ, is refused earlier as `DifferentGames`; D2 is a
  ledger that reached the fold some other way.)

### 6.4 Phase 3: each act as of its writing

Each entry's ancestors are the entries reachable from it through
`parents`, and the decide function that wrote the entry saw exactly
those. Under the baton, write order is a chain, so the ancestors are the
entries before it on the chain. Phase 3 checks each
`correct` and `retract` entry against the ledger of its ancestors, with
the in-force rule of section 6.5 applied to that smaller ledger:

- A `correct` whose target was not in force is
  `CorrectionOfRetracted { entry, target }` (ruling 11).
- A `correct` whose replacement is a different kind of content from its
  subject (events for a setup, or a setup for a record) is
  `ReplacementKindMismatch { entry, target }`.
- A `retract` whose target was not in force is
  `RetractionOfRetracted { entry, target }`.
- A `retract` with cause `undo` whose target was not the most recent
  undoable act in force is `UndoNotLatest { entry, target,
  expected }`.

Checking an act against its own ancestors, and never against the final
ledger, keeps the fold in step with what the decide function allowed.
A ledger written by this core never fails phase 3. A ledger that does
was written by something else, and the fold refuses it whole.

### 6.5 Phase 4a: what is in force

An entry is in force when no in-force `retract` entry targets it. The
recursion ends because every target has a smaller counter (phase 2).
The setup is always in force: no `retract` may target it (phase 2,
check 6).

Retracting a retraction brings its target back. Retracting that second
retraction takes the target out again.

Undo (ruling 11, changed by the owner on 2026-12-30). The undoable acts are
the `record`, `correct` and `retract` entries with cause `scorer`, whoever
wrote them. Undo entries are not undoable acts, so undoing twice goes further
back and never undoes the first undo. The setup is never undoable. Undo
retracts the undoable act with the highest identifier that is still in force
in the ledger (section 13.7). Before the change, a device undid only its own
acts. Nothing is lost by an undo: the act stays in the ledger, and a scorer can
retract the undo by name. An undo of an undo as an act of its own (redo) is
later work (section 15).

### 6.6 Phase 4b: versions

The subject of a `correct` is found by following `target` until a
`setup` or `record` entry. Each subject has its original content and the
in-force corrections whose subject it is. The version in force is the
correction with the highest identifier among them, or the original if
there is none. This is a last-writer-wins register (Shapiro et al.
2011, "A comprehensive study", its LWW-Register specification; not
verified by the coordinator) over the in-force corrections, with the
Lamport identifier as timestamp.

Consequences, each traced in section 13:

- A correction of a correction gives the subject a newer version. Its
  `target` records which version the scorer replaced, for display.
- Retracting or undoing the newest correction brings back the next
  newest in-force correction, or the original. That is the "version
  before it" of ruling 11.
- Retracting an older correction while a newer one is in force changes
  nothing visible, because the newer one still wins.
- A correction aimed at a retracted entry is refused by the decide
  function, and by phase 3 if one reaches the fold (ruling 11). To bring
  the entry back, the scorer undoes or retracts the retraction.

### 6.7 Phase 4c: game order

The game order is a tree. Each `record` entry is a child of its anchor;
the setup is the root. Children of one node are ordered by identifier,
highest first. The effective order is a depth-first pre-order walk of
the tree: a node, then each child's subtree in that order.

This is the sibling order ruling R20 fixes, and the order a replicated
growable array (RGA) gives. In RGA an element is inserted after a
reference element, and among elements inserted after the same reference
the one with the greater timestamp stands first (Roh et al. 2011, the
RGA insert operation and its precedence of insertions). The coordinator
could not fetch the paper (ruling R17), so this reading is not verified
by the coordinator and no section number is given. Attiya et al. (2016;
not verified by the coordinator) state RGA as this same tree and
pre-order walk. Because a child is always written after its anchor was
seen, a child's Lamport identifier exceeds its anchor's, which RGA's
argument needs (phase 2 checks it). The design follows ruling R20's
statement of the rule. If the coordinator's check of the paper finds a
different precedence, ruling R20's rule is kept as written, and the
provenance row changes from "adapted" to "invented".

Retracted entries stay in the tree. A retracted `record` contributes no
events, and its children keep their place. RGA keeps deleted elements
as tombstones for the same reason (Roh et al. 2011, the delete
operation; not verified by the coordinator). An event anchored on a
retracted entry appears where the retracted entry's events were
(ruling C3).

Insert before (ruling R20). There is no separate encoding for an insert
before X. The scorer's act "insert before X" is stored as an insert
after the entry W immediately before X in the walk as it stands when the
act is written: the `record` entry's anchor is W. W is the setup when X
is the first entry of the walk. The walk counts retracted entries in
their places, so W may be a retracted entry; section 13.10 shows why
that is the right W. The decide function computes W from the fold's
current game order (section 8.10), and the entry stores only the
anchor, an `EntryId`, never a position.

X and W are entries, and the walk is a walk over entries. An insert
before X lands before all of X's events, and an insert after Y lands
after all of Y's events. A place between two events of one entry is not
a place an insert can name (ruling R31); a change there is a correction
of that entry (section 5.3).

Why the new entry N then lands immediately before X, every time, under
one writer. N has the highest identifier in the ledger (section 5.1),
so among W's children it stands first. In a pre-order walk, the entry
just before X is one of two kinds:

- X's anchor, when X is that anchor's first child. Then W is X's anchor,
  N becomes W's new first child, and the walk gives W, N, X.
- The last entry of the subtree of the sibling just before X. That
  entry has no children, since it ends a subtree, so N becomes its only
  child, and the walk gives W, N, X.

N has no children of its own when written, so nothing comes between N
and X. This holds when X already has newer siblings, and when an
earlier insert-after shares X's anchor (section 13.10 traces both).
Consequences:

- Two inserts before the same X, one after the other, come out in the
  order the scorer wrote them: I1, I2, X. The second act's W is I1.
- An insert before the first event of the game is anchored on the
  setup.
- An insert before a retracted X lands where X's events were: before
  X's tombstone, so before X's children.
- An insert after Y stays anchored on Y, as before. It lands
  immediately after Y's own events and before Y's older children.

Under concurrent writers, which the first core does not have, two
inserts written against the same W are siblings and come out newest
first by RGA's rule. Section 16, question 2, records what that leaves
for the merge.

Each `record` entry contributes the events of its version in force, in
list order. A `record` entry whose subject is retracted contributes
nothing; corrections of it stay in the ledger and come back with it.

### 6.8 The effective sequence

The effective sequence is the walk of section 6.7, each in-force
`record` entry replaced by its version's events. Each event has
`EventRef { entry, version, item }`, where `version` is the identifier
of the entry whose content is in force (the `record` itself or a
`correct`). Replay flags use this reference (ruling 10).

### 6.9 Refusals of the fold

Each refusal is a tagged error in Features with the fields shown. The
fold returns all of them, sorted in this table's order. Section 14
gives the test case for each.

| Refusal | Phase | Reports | Case |
| --- | --- | --- | --- |
| `IdentifierConflict` | 1 | `id` | One identifier, two contents |
| `MissingReference` | 2 | `entry`, `role`, `missing` | A parent, anchor or target that is not in the ledger |
| `ReferenceCycle` | 2 | `entries` | References that form a cycle |
| `ReferenceNotEarlier` | 2 | `entry`, `role`, `reference` | A reference to a newer or equal counter, outside a cycle |
| `MultipleParents` | 2 | `entry`, `parents` | An entry that names two or more heads (a merge, which the first core does not do) |
| `SetupMissing` | 2 | nothing | No setup entry |
| `MultipleRoots` | 2 | `roots` | Two or more setups with no parents |
| `SetupNotRoot` | 2 | `entry` | A setup with a parent (a second setup) |
| `MissingParent` | 2 | `entry` | A non-setup entry with no parent |
| `Fork` | 2 | `parent`, `children` | Two entries written after the same entry |
| `AnchorNotEvent` | 2 | `entry`, `anchor` | An anchor on a correction or retraction |
| `TargetKindMismatch` | 2 | `entry`, `target` | A retraction of the setup, or a correction of a retraction |
| `CorrectionOfRetracted` | 3 | `entry`, `target` | Ruling 11 |
| `ReplacementKindMismatch` | 3 | `entry`, `target` | Events offered as a new setup, or the reverse |
| `RetractionOfRetracted` | 3 | `entry`, `target` | Retracting what is already out of force |
| `UndoNotLatest` | 3 | `entry`, `target`, `expected` | An undo that skipped a newer undoable act |

Outside the fold, Format refuses `NewerFormatVersion { found,
supported }` (section 11.3), and combining two ledgers refuses
`DifferentGames { local, received }` when their game identifiers differ
(section 8.10). The step's inconsistencies are in section 8.6.

### 6.10 Where a later merge would go

Approach C later (ruling 4) changes rules of the fold and no field of
any entry, so version 1 files stay readable and a version 1 writer's
entries mean the same thing after the change:

- Phase 2, check 5: a fork stops being a refusal. Two children of one
  parent become concurrent branches.
- Phase 2, check 3: `MultipleParents` stops being a refusal. An entry
  written after a device has received both branches lists both heads in
  `parents`. Because `parents` is a set in version 1 (section 5.2), that
  entry fits the version 1 envelope as it stands. Its ancestors, the closure through
  `parents`, are exactly the entries its writer had seen, which is the
  causal history a merge needs (Lamport 1978, the "happened before"
  relation; not verified by the coordinator).
- Phase 2, check 4: unchanged. One game still has one setup.
- Phase 3: unchanged in form. It already checks each act against its
  ancestors through `parents`, so after a merge it checks each act
  against what its writer saw.
- Phase 4c: concurrent inserts at one anchor are already ordered by
  RGA's sibling rule, which is the rule a merge would use (Roh et al.
  2011; not verified by the coordinator). Nothing changes there.
- Phase 4b: concurrent corrections of one subject are already resolved
  by the last-writer-wins register over Lamport identifiers (Shapiro et
  al. 2011; not verified by the coordinator). Nothing changes there
  either.
- Phase 4a would need a rule for a retraction concurrent with a
  correction of the same entry, and for undo across branches. That is
  the design work deferred to the merge (section 15). Both rules can be
  stated over the facts version 1 already stores: identifiers, targets,
  causes, and each entry's ancestors through `parents`. The design must
  also ask again whether two people who score at once undo each other's
  acts (owner, 2026-12-30).

The Lamport counter rule (section 5.1) already covers a writer that has
seen two branches: its next entry takes one more than the highest
counter in either.

## 7. Game events and the normalized play record

T03 built this section with these changes, each because one string has
one meaning or because a type holds a rule better than a check:

- The batter result `error` is `reachedOnError`. The fields
  `designatedHitter` of a lineup, `batter` of a batter play and `pitcher`
  of a responsibility override are `designatedHitterSlot`,
  `assertedBatter` and `responsiblePitcher`.
- The fields `visitors` and `home` of `GameSetup` are now `teams` and
  `lineups`, each keyed by `Team`.
- A runner outcome is tagged by its destination, with the destination's
  own fields beside the tag. `order` exists on `home` and `out` only,
  `forceRemovedAtOut` on `out` only, and `runMark` and `rbi` on `home` only.
- `cause` holds a whole runner-play part. `credits` is an ordered list of
  groups, each with its handlers in order and a flag for a throwing error.
- A card always has a player at each of the nine positions, so the reason
  `positionUnfilled` does not exist. An import that lacks one is refused
  by the importer.
- T06g (owner's design of 2026-12-18) adds an optional divergence mark on a
  pitch, a batter play and a substitution, for a play the rules let stand
  (section 7.10).

### 7.1 Event kinds

| Kind | What it is | Retrosheet counterpart |
| --- | --- | --- |
| `pitch` | One pitch, with its outcome and its marks | one letter in the pitches field [RN: The pitches field of the play record] |
| `pickoffThrow` | A throw to a base with no play recorded on it | markers `1`, `2`, `3`, `+` [RN: The pitches field of the play record] |
| `runnerPlay` | A play that does not involve the batter: steal, caught stealing, pickoff, wild pitch, passed ball, balk, defensive indifference, other advance | base-running events [RN: The event field of the play record] |
| `batterPlay` | The batter's result: the normalized play record of section 7.5 | batter events [RN: The event field of the play record] |
| `substitution` | A player enters the game | `sub` [RN: Other records] |
| `observedCount` | A count the scorer saw without the pitches that produced it (`vision.md`) | the count field when the pitches are missing or partial (section 8.8) |
| `responsibilityOverride` | The scorer's explicit choice of the pitcher charged with a runner (ruling R13) | `presadj` [RN: Other records] |
| `gameCalled` | The game ends early, with its reason (ruling R14) | unverified; no record in the note |
| `placedRunner` | The team's choice of the player before its pitcher as the runner on second in an extra half-inning (section 8.5; T06b) | `radj` [RN: Other records] |
| `comment` | Free text at a place in the game | `com`, unverified |
| `battingOrderAdjustment` | Reserved. Batting out of turn (OBR rule 6.03(b)); the decide function and the step refuse it with `BattingOutOfTurnNotSupported` | `ladj` [RN: Other records] |

### 7.2 Pitch

```ts
// sketch: src/domain/pitch.ts
export const Pitch = Schema.TaggedStruct(GameEventKind.enums.Pitch, {
  outcome: PitchOutcome,       // section 9
  catcherBlocked: Schema.Boolean,
  runnerGoing: Schema.Boolean,
})
```

Each Retrosheet pitch letter maps to one `PitchOutcome` value, and each
outcome has a count effect (section 8.3). The letters stay constants at
the top of the Retrosheet pitches decoder (AGENTS.md, "Closed
vocabularies"); Domain has only the outcome names.

A pitch may hold the divergence mark `missedCountContinued` with the
umpire's count (section 7.10).

### 7.3 Pitch-sequence markers

`docs/prior-art.md` ("Retrosheet pitch-sequence markers") proposes
adopting Retrosheet's markers. Each was checked against the note's copy
of `eventfile.htm` [RN: The pitches field of the play record]:

| Marker | Retrosheet meaning | In this model |
| --- | --- | --- |
| `1` `2` `3` | pickoff throw to first, second, third | a `pickoffThrow` event with `base` |
| `+` | the next pickoff throw is by the catcher | `byCatcher: true` on the next `pickoffThrow` |
| `*` | the catcher blocked the next pitch | `catcherBlocked: true` on the next `pitch` |
| `>` | a runner going on the pitch | `runnerGoing: true` on the next pitch; unverified whether `>` precedes or follows the pitch letter, and the decoder accepts it before the letter only until the `cwevent` check settles it |
| `.` | marks a play that did not involve the batter | the place of a `runnerPlay` among the pitches; see below |
| `N` | no pitch (balks, interference) | a `pitch` with outcome `noPitch`, which leaves the count alone |
| `!` `?` `#`, and `+` `-` as hit marks | "can be safely ignored" | dropped on import |

Prior-art said `+` "marks a throw by the catcher"; the note says it marks
the next pickoff throw as the catcher's, and the model follows the note.

A runner play attaches to a pitch by its `timing`:

- `onPitch`: it happened on the pitch just before it in the effective
  sequence (a wild pitch, a passed ball, a steal on the pitch). The step
  refuses `NoPitchForRunnerPlay` if the event before it in the same
  plate appearance is not a pitch. Observed counts, comments and
  responsibility overrides record nothing on the field, so this check
  skips them: section 8.8 writes an observed count between a pitch and
  its wild pitch. A `noPitch` is not a pitch here (T04).
- `betweenPitches`: it happened between pitches (a pickoff, a balk, a
  steal of home before the next pitch).

Both are relations in game order, which comes from anchors. Neither is a
stored position, so an insert before the runner play moves its pitch
with it, which is what the scorer asked for.

On a Retrosheet line, `.` sits at the place of the runner play among
the pitches. The real files usually put it after the item the play followed,
on every later line of the plate appearance and not on the runner play's own
line (`CCF1FFN` on `BK.1-2`, then `CCF1FFN.B2`), but placement varies, so a
reader ignores `.` when matching a line's pitches against the line before
(T08a2). The writer puts it there (T09a). `docs/references/retrosheet-grammar.md`
has the counts.

### 7.4 Runner plays

```ts
// sketch
export const RunnerPlay = Schema.TaggedStruct(GameEventKind.enums.RunnerPlay, {
  parts: Schema.NonEmptyArray(RunnerPlayPart), // kind, base where the kind needs one, fielders
  timing: RunnerPlayTiming,
  runners: RunnerOutcomes,                     // explicit outcomes only, section 7.6
})
```

Kinds [RN: The event field of the play record]: `BK` balk, `CS%($$)`
caught stealing, `DI` defensive indifference, `OA` other advance, `PB`
passed ball, `WP` wild pitch, `PO%($$)` pickoff, `POCS%($$)` caught
stealing after a pickoff attempt, `SB%` stolen base. Several parts in one
play (a double steal written `SB3;SB2`) is unverified; the decoder
accepts it, and the `cwevent` check confirms it.

### 7.5 The batter play record

This is the normalized record of ruling 8. Every editor produces it,
and the step sees nothing else (Chadwick items 1 and 2 in
`docs/prior-art.md`, used as ideas).

| Field | Type | Meaning | Retrosheet |
| --- | --- | --- | --- |
| `result` | `BatterResult` | out in the field, strikeout, single, double, triple, home run, ground-rule double, walk, intentional walk on four pitched balls, intentional walk on the defense's signal with no pitch (`intentionalWalkSignaled`, below), hit by pitch, error, fielder's choice, catcher's interference, foul-fly error | `63`, `K`, `S$`, `D$`, `T$`, `HR`, `DGR`, `W`, `IW`, `IW` after a run of `V`, `HP`, `E$`, `FC$`, `C/E$`, `FLE$` [RN: The event field of the play record]; catcher's interference is `C/E$` for any fielder, since OBR rule 5.05(b)(3) awards first when "The catcher or any fielder interferes with him" (owner, 2026-12-18) |
| `fielders` | `Array<FieldingPosition>` | The fielders who handled the ball for the batter's result: the last makes the putout on an out, the others assist; the hit's fielder on a hit; the erring fielder on an error; the interfering fielder on catcher's interference | `63`; `S8`; `E5`; `C/E2` [RN: The event field of the play record] |
| `batter` | `PlayerId` (section 7.8) | The batter the scorer asserted made this play: the batter a raw line names, or the batter the guided pad showed at the place. Stored because it is an assertion; the step compares it with the batter replay expects (section 8.4) | the `play` record's batter field [RN: `play`] |
| `alongside` | `Array<RunnerPlayPart>` | A runner play on the same pitch | `K+event`, `W+event`, `IW+event` [RN: The event field of the play record] |
| `battedBall` | `Option<{ type, location }>` | ground, line, pop, fly, or a bunt of each; `location` is kept as the text written | `G`, `L`, `P`, `F`, `BG`, `BP`, `BL`; hit locations unverified [RN: Play modifiers and explanations] |
| `marks` | `Set<PlayMark>` | force out, double plays, triple play, sacrifice fly, sacrifice hit, interference, obstruction, inside-the-park home run, throw | `FO`, `DP`, `GDP`, `LDP`, `TP`, `SF`, `SH`, `INT`, `OBS`, `IPHR`, `TH` [RN: Play modifiers and explanations] |
| `runners` | `RunnerOutcomes` | One optional outcome for each of batter, first, second, third: only the ones the scorer stated | the advances after `.` [RN: Event advances] |

A `RunnerOutcome`:

| Field | Meaning | Retrosheet |
| --- | --- | --- |
| `destination` | section 7.6 | `2-3`, `1X2`, `3-H`, `B-1` [RN: Event advances] |
| `credits` | fielders on the out or the error, in order: last fielder the putout, others assists; `E` charges an error, and an error in the same group as the out cancels the out | `(52)`, `(E5/TH)`, `BX2(7E4)`, `BX3(865)(E8)` [RN: Event advances] |
| `runMark` | none, `unearned`, `teamUnearned` | `(UR)`, `(TUR)` [RN: Event advances] |
| `rbi` | none (normal rules), `credited`, `denied` | `(RBI)`, `(NR)`; "When these parameters are not present, normal rules are followed" [RN: Event advances] |
| `cause` | none, or the runner play kind that moved the runner | `(WP)`, `(PB)`, `(SB2)`, `(CS3(15))` [RN: Event advances] |
| `order` | none, or a positive integer: this outcome's place in the play's sequence of outs and crossings of the plate (section 7.6) | none; Retrosheet has no syntax for it (section 11.2) |
| `forceRemovedAtOut` | `false` unless stated; on an `out` outcome only: at the moment the runner was put out, the force on him had been removed by his own touch of the base he was forced to. True for a runner who touched that base, overslid it and was tagged; false for one who never touched it, and false for one who touched it and then retreated toward the base he had last occupied, which reinstates the force (OBR rule 5.09(b)(6)). For the batter-runner the base is first: true when he had touched first before he was put out at first, for example after rounding it (section 7.6) | none; Retrosheet has no syntax for it in the note (section 11.2) |

The record stores only what the scorer stated (ruling R13). An outcome
is stated when the play lists it, or when the play's `order` names it,
because the order asserts that the out or the crossing happened. This
holds whether a person, a typed raw line or an import wrote the play,
and nothing records which one did (ruling TR4). Every other outcome is
a default, filled on every replay (section 7.7). The step checks a
stated outcome the same way whatever stated it: if an upstream edit
makes it impossible, the step refuses the play at its own reference
(ruling 10; section 13.4, fourth case).

The asserted batter. Every batter play stores `batter`, the player the
scorer asserted was at bat (gate review `mxmf6hdd-e0f2bq`, F1). The
batter replay expects is derived (section 8.4), and the two can part
when an edit upstream changes who is due. The step compares them and
refuses a mismatch by name, `AssertedBatterMismatch { stated, expected
}`, at the batter play (section 8.6; ruling 10). Section 13.11 traces
the case. A pitch, a pickoff throw and a runner play store no batter:
none of them is the batter's act, and a raw line's batter for them is
context that `checkLine` compares before commit (section 8.8).

The signaled intentional walk. Under current MLB play the defense can
signal an intentional walk at any count, and the batter is awarded
first with no further pitch (the rule's number is not in ruling R17;
the coordinator checks it). The scorer records it as one batter play
with result `intentionalWalkSignaled`, after whatever pitches were
already thrown. Nothing else is stored: no automatic balls stand in for
the balls that were never thrown, since replay can work out how many a
Retrosheet line needs (ruling R13). The pitches before it stay in the
plate appearance, and so does the count they made: after a ball and a
called strike the walk is awarded at 1-1, and the plate appearance
closes at 1-1 (section 13.1, last trace). Retrosheet writes the award
with `V`, "an automatic ball on an intentional walk" [RN: The pitches
field of the play record], and `IW`; section 8.8 says how a raw line
maps to this record, and section 11.3 how the handoff tells it apart
from a pitched one, which Retrosheet also writes `IW`. A pitched
intentional walk, such as Murray's in box 4, stays `intentionalWalk`
and needs four balls (section 8.3).

### 7.6 Destinations, and whether one per runner is enough

A destination is one of:

- `reached(base)`: safe at first, second or third;
- `home`: crossed the plate;
- `out(at)`: put out at first, second, third or home.

`home` records a fact on the field, the crossing. Whether the run counts
is never stored; the step derives it. Under OBR rule 5.08(a) (not in
ruling R17), a run does not count when the third out is made by the
batter-runner before he touches first base, or by a force out, or by a
preceding runner who missed a base. On any other third out, the run
counts if the runner crossed the plate before the out was made.

So on a play that makes the third out, the step needs two facts that
destinations alone do not give:

1. which out is the third out, and so whether it was a force, the
   batter-runner before first, or neither;
2. whether each crossing came before or after that out.

Both follow from the order of the play's outs and crossings, which the
scorer states in `order` (section 7.5): 1 for the first of them on the
play, 2 for the next, and so on. Order is a fact the scorer saw, and
nothing in the state can recover it, so it is stored (ruling R13). It
is a place inside one play record, never a reference to an event, so it
is not a position in the sense of ruling 4.

Order is not quite enough for the first fact. With two outs and runners
on first and third, a runner from first tagged at second before he
touches it is out on a force. The same runner tagged after he touched
second and overslid it is not, because touching the base he was forced
to removes the force (Definitions of Terms, "Force Play"; not in ruling
R17). The touch alone does not settle it, though. OBR rule 5.09(b)(6),
as the coordinator read it: "if the forced runner, after touching the
next base, retreats for any reason towards the base he had last
occupied, the force play is reinstated". A runner who touched second,
retreated toward first, and was put out when the defense tagged second
was out on a force. All three plays can share destinations (out at
second) and the order of crossing and out. Only the overslide is not a
force. So the scorer states the fact that decides
it, whether the force on the runner had been removed at the moment he
was put out, in `forceRemovedAtOut` (section 7.5): true for the
overslide, false for the runner who never touched and for the one who
touched and retreated. It is a fact seen on the field that nothing in
the state can recover, so it is stored (ruling R13). The field records
the force state at the out, and the touch itself is not stored, so one
field covers a touch that a retreat undid.

The batter-runner raises the same question at first. OBR rule 5.08(a)
(not in ruling R17) bars the run when the batter-runner is put out
before he touches first. A batter-runner who touched first, rounded it
and was tagged out at first on the throw behind him was not; with a run
crossing before the tag, that run counts. Both plays put the batter out
at first, in the same order. The same field records the difference,
with the same meaning: for the batter-runner, what removes the force at
first is his touch of first, and since rule 5.08(a) asks only whether
he had touched first, nothing he does afterward reinstates it.
`forceRemovedAtOut` on the batter's `out(at: first)` outcome says he
had touched first before the out. One field covers both cases, in the
play record and in the handoff (section 11.3).

The step's rules:

- `order` is required exactly when the play makes the third out of the
  half and a runner crosses the plate on it: its resolved play (stated
  outcomes and defaults) has at least one `home` outcome. Every `out`
  and every `home` outcome on such a play must have one, and the values
  must be 1 to n with no repeat. A missing value is
  `PlayOrderMissing { origins }`; a repeat, a gap, or an `order` on a
  `reached` outcome is `PlayOrderInvalid { origins }`. On any other
  play `order` may be given or left out (ruling TR7), for all its outs
  and crossings or for none. When given, it is
  kept for display and later credit, with the same validity check, and
  no run depends on it. On the last play of a game, section 8.5 limits the
  crossings that count further.
- The third out is the out whose place among the play's outs, added to
  the outs before the play, makes three. With `order`, its place is its
  `order` among the outs. Without `order`, which only a play with no
  crossing may lack, the step tries every order of the play's outs (at
  most six, for a triple play): the third out's kind is derived when
  every order gives the same kind, and is open otherwise. A play with
  one out is the simple case, since that out is the third. An open kind
  is not a refusal: no run depends on it, since nobody crossed, and the
  step then checks no `forceOut` mark against it (below). The step
  returns the third out with the resolved play, its kind or none when
  the kind is open, and replay keeps both on the play's `applied` row
  (sections 8.2 and 8.7). Section 13.9 shows M1 and M2 with the
  crossing removed.
- Its kind is derived, a value of `ThirdOutKind` (section 9):
  - `batterBeforeFirst`: the batter's own out at first with
    `forceRemovedAtOut` false, on a strikeout too. The batter's out at first
    after he touched it is `timePlay`, and so is his out at a base beyond
    first, which he could reach only by touching first;
  - `force`: a runner who was forced at the moment of the out, put out
    at or before the base he was forced to. A runner is forced at the
    start of a play when the batter becomes a runner and every base
    behind him is occupied. He stops being forced once a runner behind
    him, the batter included, is put out earlier in the play's order.
    His own touch of the base he was forced to removes the force too,
    and a retreat toward the base he had last occupied reinstates it;
    for his out, his outcome states which held with `forceRemovedAtOut`
    (OBR, Definitions of Terms, "Force Play", and rule 5.09(b)(6); not
    in ruling R17);
  - `timePlay`: any other out, such as a tag play. Runs that cross
    before it count, which is why it is called a time play.
- A `home` outcome on that play counts as a run when the third out is
  `timePlay` and the crossing's `order` is smaller than the third out's.
  It never counts when the third out is `force` or `batterBeforeFirst`.
  On a play with no third out, every `home` counts.
- A play's `forceOut` mark (Retrosheet `FO`) with no out derived as a
  force is `MarkInconsistentWithOuts`. With no order stated, that means
  that no order of the outs makes any of them a force. On a third-out play whose third
  out's kind is open, the step does not check the mark (ruling TR7).
- `forceRemovedAtOut` set on an outcome that is not an `out`, on a
  runner who was not forced at the start of the play, or on the batter's
  out anywhere but at first, is `ForceRemovedInvalid { origin }`. The step checks it on every play,
  third out or not.

Section 13.9 traces five sets of plays: a tag play with the crossing before or
after the third out, a force control where the run never counts, a
double play with identical destinations whose third out is a tag in one
order and the batter-runner in the other, a runner out at second
before touching it, after oversliding it, or after touching it and
retreating, and the batter-runner out at first before or after
touching it, each of the last two with identical destinations and
order. The overslide and the retreat sit side by side, with identical
destinations and order and the same true touch, and only
`forceRemovedAtOut` tells them apart. A preceding runner declared
out on appeal for missing a base is out of the first core's domain as a
separate appeal event; the scorer records the appeal's effect on the
play itself, and section 15 lists appeals as later work.

### 7.7 Defaults filled on replay

Features fills the outcomes the scorer did not state, from the state
before the play. These rules are the first core's reading of
Retrosheet's convention; the note confirms only that `B` is written
"when a batter advance must be explicitly given" and that RBI follow
"normal rules" when not marked [RN: Event advances]. The rest is
unverified, and the `cwevent` comparison (section 11.4) checks it.

An awarded advance is one the rules give a runner on the play, whatever
the fielders do. The step fills it for every runner the scorer did not
state. A play that awards nothing leaves an unstated runner where he
was. Awards come in three kinds, and they differ in what a stated outcome
may say:

- A dead-ball award is exact. The ball is dead, so no runner can go
  further or be put out by a play, and each runner gets exactly the
  award. These are a home run out of the park, a ground-rule double, a
  hit by pitch, catcher's interference and a signaled intentional walk.
  An unforced runner's award on one of these is to stay. A stated
  outcome on such a play must be the award itself, or
  an `out` that the rules allow while the award is run off: a runner who
  passes a preceding runner, or one called out on appeal for missing a
  base (section 7.6), both at or before his awarded base. Any other
  stated outcome is `OutcomeConflictsWithAward { origin, stated,
  awarded }`. A ground-rule double gives each runner two bases from the
  base he held when the pitch was made (OBR rule 5.06(b)(4)(F); not in
  ruling R17), so a runner from first goes to third and no further.
  When the play has the `interference` or `obstruction` mark, the umpire
  placed the runners (OBR rules 6.01(e) and 6.01(h)), so any stated
  outcome stands and the award is only the default (owner, 2026-12-16).
  In real files 18 of 5,229 ground-rule doubles sent a runner beyond the
  award, and all 18 are marked as fan interference. With an in-play pitch
  recorded, a ground-rule double counts from the base the runner held at
  that pitch, whatever runner play was recorded after it.
- A live-ball award is a minimum. On a walk and a pitched intentional
  walk the ball stays in play, and a runner may go beyond his award at
  his own risk (OBR rule 5.05(b)(1) and its comment; not in ruling
  R17). A stated outcome there may be any destination at or beyond the
  award, or an `out`. A stated `reached` short of the award is
  `OutcomeConflictsWithAward`. An unforced runner has no award here, so
  any stated outcome of his stands.
- A balk's one base is a minimum (OBR rule 6.02(a)). A runner who ends
  safe beyond it advanced on an error, so some stated outcome of the play
  must charge one; otherwise the play is `OutcomeConflictsWithAward`
  (owner, 2026-12-16). A stop short of the award is refused the same way,
  and any `out` stands.

Where a runner has no award, he may end behind the base he began on.
In 26,727 real games (Retrosheet, the 2010s and 2023) one such runner
was safe, `CS2(15).2-1`, and 22 were out, as in `FC5/G5.3X2(526);B-1`.

An inside-the-park home run is not an award: the ball is live, and the
scorer's outcomes are what was observed. The step fills an unstated
runner as `home` on it, and any stated outcome stands.

| Case | Batter | Runners not stated |
| --- | --- | --- |
| Home run out of the park (dead-ball award) | `home` | `home`, from every base: every runner scores (OBR rule 5.05(a)(5); not in ruling R17) |
| Inside-the-park home run (`insideTheParkHomeRun` mark; no award) | `home` | `home`, as a default for the unstated; stated outcomes stand |
| Ground-rule double (dead-ball award) | `reached(second)` | advance two bases from the base held when the pitch was made. A runner from first reaches third; a runner from second or third scores (OBR rules 5.05(a)(6) and 5.06(b)(4)(F); not in ruling R17) |
| Hit by pitch, catcher's interference, signaled intentional walk (dead-ball awards) | `reached(first)` | a runner forced by the batter advances one base, and so does each runner forced in turn; an unforced runner stays (OBR rule 5.05(b)(2) and (3); not in ruling R17) |
| Walk, pitched intentional walk (live-ball awards) | `reached(first)` | the same forced advances, as a minimum (OBR rule 5.05(b)(1); not in ruling R17) |
| Balk (a runner play; the award is a minimum) | not at bat | every runner advances one base (OBR rule 6.02(a)) |
| Single, double, triple | `reached(first)`, `reached(second)`, `reached(third)` | stays |
| Error, fielder's choice | `reached(first)` | stays |
| Out in the field, strikeout | `out(at: first)`; on a strikeout the putout goes to the catcher unless fielders are given | stays |
| Stolen base `SB%`, caught stealing `CS%` (runner plays) | not at bat | the runner on the base before `%` reaches `%`, or is out at `%` |
| Pickoff `PO%`, pickoff caught stealing `POCS%` (runner plays) | not at bat | on a pickoff the runner on `%` is out at `%`; on a pickoff caught stealing the runner on the base before `%` is out at `%` (owner, 2026-12-16) |
| Any other runner play | not at bat | stays |
| RBI | the step does not decide credit; the rule (OBR rule 9.04; not in ruling R17) is applied by the later credit tranche from the stated marks | |

"Stays" is the strict choice, and it never hides a missing statement.
If a hit's batter default lands on or passes an unstated runner who
stays, the step refuses the play: a bare `S8` with a runner on first is
`RunnersOnOneBase { base: first, origins: [batter, first] }`, and a bare
`D7` with a runner on first is `RunnerPassed { origin: batter, passed:
first }`. Both name the runner whose outcome the scorer must state. A
bare `T8` with a runner on third is `RunnersOnOneBase` at third.

One exception (owner, 2026-12-19, choosing option B for T08a5): on a play
whose outs end the half-inning, an unstated runner who stays by default is
not refused for sharing a base. The half is over, so the runners'
places no longer matter (OBR rule 5.08 counts no run on a third-out force,
and no rule places the other runners), and the event files leave such a
runner unwritten on 141 of 865 third-out force plays (`5(2)/FO/G56` with no
`1-2`). A collision the scorer states, such as `1-1` beside the batter's
`B-1`, is still `RunnersOnOneBase`, and so is any base where two runners end
by a stated outcome or a default arrival, whatever a third runner does (owner,
2026-12-19). When such a play also ends the game, the final bases of section
8.5 hold, on the shared base, the runner who moved onto it; the unstated
runner who stayed is left off, since nothing follows the end of the game
(owner, 2026-12-19).

Replays with occupied bases, each a test of claim R9 (section 14):

| Before | Play as stated | Resolved | Runs |
| --- | --- | --- | --- |
| runner on first | `HR` | batter `home`, first `home` | 2 |
| loaded | `HR` | all four `home` | 4 |
| runner on first | `DGR` | batter `reached(second)`, first `reached(third)` | 0 |
| runners on second and third | `DGR` | batter `reached(second)`, second `home`, third `home` | 2 |
| runner on first | `DGR.1-H` | refused, `OutcomeConflictsWithAward { origin: first, stated: home, awarded: reached(third) }` | |
| runner on first | `DGR.1-3` | batter `reached(second)`, first `reached(third)`, the award restated | 0 |
| runner on first | `HP.1-3` | refused, `OutcomeConflictsWithAward { origin: first, stated: reached(third), awarded: reached(second) }` | |
| runner on second | `W` | batter `reached(first)`, second stays (not forced) | 0 |
| runner on first | `W.1-3` | batter `reached(first)`, first `reached(third)` as stated, beyond the live-ball award | 0 |
| runners on first and third | `W` | batter first, first to second, third stays | 0 |
| loaded | `W` | each forced runner advances one base | 1 |
| runner on first | `S8` | refused, `RunnersOnOneBase` | |
| runner on first | `S8.1-3` | batter first, first third | 0 |

The files write a pickoff that way: in the same 26,727 games, 1,996
pickoffs and 1,974 pickoff caught stealings state no outcome and no
error. The parts of a play hold no errors, so a runner who was safe on
one must have his outcome stated, and the importer states it for a line
such as `CS2(2E6)`. The parts in `alongside` give the same defaults, and
they meet an award as a stated outcome would. Two parts that give
defaults to the same runner, with no outcome stated for him, are
`ConflictingRunnerParts`.

A stated outcome wins over a default that is not an award, and over a
live-ball award when it goes at least as far. On a dead-ball award it
may only restate the award or record an out the award allows, such as
a runner out for passing another on a home run. The step never fixes a
conflicting outcome to fit the award; it refuses the play by name
(ruling 10).

A default is never stored. A default is an outcome that the play
neither lists nor names in its `order`; an outcome the order names is
stated, whoever wrote the play (ruling TR4, section 7.5). A correction
upstream that changes the bases before a play changes its defaults on
the next replay (section 13.4). A stated outcome is never changed: if a
correction upstream makes it impossible, the step refuses it (section
13.4). An outcome stated because an import's order names it is checked
the same way, with no marker of where it came from (section 13.4,
fourth case).

### 7.8 Setup, lineups and substitutions

`GameSetup`:

| Field | Meaning |
| --- | --- |
| `visitors`, `home` | team identifiers and names |
| `rulesProfile` | one value now: MLB regular season (ruling 12) |
| `lineups` | for each team a `Lineup`, below |

Players. The model holds each player as a `Player`: a `PlayerId` and a
name. `PlayerId` is a branded string, the player identifier the scorer
or the file uses (a Retrosheet player identifier such as `murre001` on
import), defined once in `src/domain/players.ts` (section 10). Every
field that identifies a player has this one type: the lineup's slots and fielders, the state's
runners and lineups, a substitution's player, a batter play's
`batter`, the `radj` runner a file states (section 8.11), and the
fields of every refusal that reports a player, such as
`AssertedBatterMismatch`, `BatterNotExpected` and
`PlacedRunnerMismatch`. Two players are the same player exactly when
their `PlayerId`s are equal; names are never compared (claim V2).

A `Lineup` has:

| Field | Meaning |
| --- | --- |
| `slots` | batting slots 1 to 9, each a `Player` |
| `fielders` | the nine fielding positions, pitcher to right field, each a `Player` |
| `designatedHitter` | `none`, or `slot(n)`: the batting slot of the designated hitter (OBR rule 5.11(a)) |

The lineup card relations, checked by the step's `start` before any
event (ruling R14). Write B for the set of players in `slots`, F for the
set in `fielders`, P for the pitcher and D for the player in the DH
slot.

| Lineup | Relation | Source |
| --- | --- | --- |
| Any | nine distinct players in `slots`; nine distinct players in `fielders` | OBR rule 5.11(a) for the DH case; the batting order rules otherwise (not in ruling R17) |
| No DH | B = F: the same nine players bat and field | the batting order rules (not in ruling R17) |
| DH, separate players | B minus D = F minus P; D is not in F; P is not in B. Ten players in all | OBR rule 5.11(a) |
| DH, starting pitcher as DH | D = P: one player holds the DH slot and pitches. B minus D = F minus P still holds. The card has ten entries with that player listed twice, and the model treats him as two roles held by one player | OBR rule 5.11(b) |

One relation, B minus D = F minus P, covers both DH cases, so the step
checks one rule; D = P is the case of rule 5.11(b), allowed only on the
initial lineup card. A failure is `IllegalLineup { setup, version,
team, reason }`, reported at the setup entry through replay's
setup-failure outcome (section 8.7), with `reason` a value of
`IllegalLineupReason` (section 9): `duplicateBatter`,
`battersAreNotFielders` (no DH, B differs from F),
`designatedHitterFields` (D at a position other than pitcher),
`pitcherBats` (DH, P in a slot other than the DH slot), or
`battingAndFieldingDiffer` (DH, B minus D differs from F minus P).
Retrosheet's `start` record gives the same facts [RN: Other records].

The state keeps each team's lineup with a DH status: `notUsed`,
`active`, or `ended`, and, while rule 5.11(b) applies, the player who
holds both roles. The substitution transitions:

| Transition | Effect | Source |
| --- | --- | --- |
| Pinch hitter or pinch runner for the DH | he becomes the DH; status stays `active` | OBR rule 5.11(a) |
| The DH moves to a fielding position other than pitcher | status `ended` for the rest of the game; the pitcher must take a batting slot, the one the substitution entries state | OBR rule 5.11(a) |
| The DH moves to the mound | status `ended` for the rest of the game. He keeps his batting slot and pitches. The pitcher he replaces is displaced from pitcher. He has no batting slot, so he leaves the game when the run of substitutions ends unless the run gives him a position or a batting slot (the rule of leaving, below). If he leaves, B = F holds at the next pitch or play. If the run gives him a position or a slot, he stays, and the lineup checks at that pitch or play decide whether the lineup is legal | OBR rule 5.11(a) |
| A pitcher, the current one or a new one, enters the batting order or pinch hits | status `ended` | OBR rule 5.11(a) |
| A pinch hitter or pinch runner for any player then goes in to pitch | status `ended` | OBR rule 5.11(a) |
| The pitcher moves to another fielding position | status `ended` | OBR rule 5.11(a) |
| Rule 5.11(b) player replaced as pitcher | he stays in the DH slot as DH; the new pitcher takes no batting slot; the two roles are now two players | OBR rule 5.11(b) |
| Rule 5.11(b) player replaced as DH | he stays in the game as pitcher with no batting slot; the substitute holds the DH slot | OBR rule 5.11(b) |
| Rule 5.11(b) player replaced in both roles | he leaves the game | OBR rule 5.11(b) |
| After the game starts, a substitution that would leave one player holding both roles: the DH role (`designatedHitter`) given to the player at pitcher, the current one or one made pitcher in the same run of substitutions | refused: `PitcherAsDesignatedHitterAfterStart`; rule 5.11(b) applies only to the initial lineup card. A DH who moves to the mound is not this case: the move ends the DH role (the row above), so he never holds both | OBR rule 5.11(b) |
| No DH: a new pitcher | takes the batting slot the substitution states, normally the one of the player he replaces | the batting order rules (not in ruling R17) |

The coordinator matched each transition to its subsection on 2026-12-16,
and the rules corrected the table in two places (T06a). The DH role ends as
soon as, after a substitution is applied, one of these is true. The rule
5.11(b) starter is exempt from the first two while he is both pitcher and
DH.

- The pitcher holds a batting slot (rules 5.11(a)(5), (9), (10) and (14)).
  Rule 5.11(a)(14) was missing: a fielder who goes to the mound ends the
  role.
- The DH holds a fielding position (rule 5.11(a)(12)).
- A player who has been the pitcher at any time since the run of
  substitutions began holds another position (rules 5.11(a)(8) and
  5.11(b)). So the order of the pitcher's move and the reliever's entry
  makes no difference.

More about the DH and the pitcher:

- The rule 5.11(b) starter was replaced as pitcher if, when the run ends,
  another player pitches and he is at no position. He may not pitch again:
  `PitcherMayNotReturn`. A pitcher who only moved to another position may.
- The pitcher may pinch-hit or pinch-run only for the DH (rule
  5.11(a)(10)): `PitcherMayPinchOnlyForDesignatedHitter`.
- The DH role may be given only in the DH's slot while the status is
  `active` (rules 5.11(a)(3) and (7)): `DesignatedHitterRoleNotAvailable`.
- A player who is the pitcher, or was at any time since the run began, may
  not be given the DH role: `PitcherAsDesignatedHitterAfterStart`. The
  exception is the rule 5.11(b) starter who still holds the DH slot and is
  off the mound.

How the state holds the fielders. In the state, `fielders` maps each of
the nine positions to a player or to `vacant`. The setup has no vacant
position (its type requires all nine). A position becomes vacant when
the player at it is displaced from it (below) and nobody takes it. A
pinch hitter or pinch runner for a fielder takes the fielder's batting
slot. The fielder is displaced from the slot and from his position,
which stays vacant until a defensive substitution fills it. A
position also becomes vacant when its player moves to another position
and nobody takes his old one. F, in the relations, is the set of
players at positions that are not vacant.

When the relations are checked. A team's lineup is checked only when
that team is in the field, at each pitch or play. An unchanged lineup
passes again, so a fault is found at the first one after a run of
substitutions. "Pitch or play" means a `pitch`, `pickoffThrow`,
`runnerPlay` or `batterPlay` event. A team at bat is never checked, so a
pinch hitter or pinch runner for a fielder is accepted, and the team
keeps batting with the fielder's position vacant. The check comes at the
team's first pitch or play after it takes the field, or at the next one
for a change the fielding team makes during its own half, such as a
pitching change. If the game ends before the team takes the field, as
on a walk-off, the check never comes.

At that event the step checks, in this order:

1. No position is vacant. Otherwise
   `DefenseIncomplete { team, positions }`, which lists every vacant
   position.
2. The relation of the current DH status holds: B = F when the status
   is `notUsed` or `ended`, and B minus D = F minus P when it is
   `active`. Otherwise `LineupInconsistent { team, reason }`, with the
   same reasons as `IllegalLineup`.

The refusal is reported at that pitch or play, the first event of the
fielding team that the broken lineup touches (ruling 10). For example,
under no DH, a pinch hitter for the left fielder in the bottom of an
inning is accepted, and the home team bats on. At the top of the next
inning, a substitution that moves the pinch hitter to left field, or
puts a new left fielder into his batting slot, fills the position, and
the visitors' first pitch is accepted. Without that substitution, the
first pitch of the top half is refused with
`DefenseIncomplete { team: homeTeam, positions: [leftField] }`.

An example, illustrative: Baltimore starts BP as pitcher and DH in slot
9 (rule 5.11(b)). A reliever R2 replaces BP as pitcher: BP stays in slot
9 as DH, and R2 has no slot. Later a pinch hitter PH bats for BP in
slot 9: PH is the DH, and the status stays `active`. BP, displaced from
slot 9 and holding no position, leaves the game when Baltimore's run
of substitutions ends, at the first pitch to PH. Had R2 instead been put into batting slot 4 in place of a
fielder, the status would have become `ended`.

A second example, illustrative: Detroit's DH D7 bats seventh, and Morris
pitches with no batting slot. In the middle of the game a substitution
moves D7 to pitcher. The status becomes `ended`. D7 bats seventh and
pitches. Morris is displaced from pitcher, and the run gives him no
position and no slot, so he leaves the game when it ends, at Detroit's
next pitch. Then the nine players in `slots` are the nine at the
positions, so B = F holds at that pitch. Had the same run also moved
Morris to first base in slot 3, the first baseman's slot, Morris would
stay in the game and the first baseman would leave instead; B = F holds
either way. A
substitution in the same run that instead gives the DH role to D7, or
to a new pitcher, is refused with
`PitcherAsDesignatedHitterAfterStart { team: visitingTeam, player }`.

`Substitution`:

| Field | Meaning | Retrosheet `sub` field |
| --- | --- | --- |
| `team` | a `Team` value, `visitingTeam` or `homeTeam` | team |
| `player` | the player entering, a `Player` | player identifier and name |
| `slot` | batting slot 1 to 9, or none for a pitcher under an active DH | batting slot; the value used for none is unverified |
| `role` | a fielding position, the designated hitter, pinch hitter, or pinch runner | fielding position; 11 pinch hitter, 12 pinch runner [RN: Other records]; 10 for the DH is unverified |

Who leaves the game. One rule covers every substitution, whether the
player it names is entering or already in the game (a fielder switching
positions, the DH moving to left field or to the mound), and the step
derives who leaves from the state:

- A substitution displaces the holder of the batting slot it names from
  that slot, and the holder of the fielding position it names from that
  position, when either is another player. A named player already in
  the game gives up his own old position when the substitution gives
  him a different one; a position he gives up and nobody takes is
  vacant. He never gives up his slot (the next rule). A pinch hitter or pinch runner takes a slot and no position.
  He displaces the player in that slot from the slot, from his place at
  the plate or on base, and from his fielding position, if he has one,
  which becomes vacant. The rule 5.11(b) player keeps pitcher, since a
  pinch hitter or runner for him replaces him as DH only (OBR rule
  5.11(b)).
- Batting slots follow OBR rule 5.10(a), read by the coordinator:

  > A substitute player shall bat in the replaced player's position in
  > the team's batting order.

  A player in the batting order keeps his slot for as long as he is in
  the game. A substitution that specifies a player
  who holds a slot must name that slot; one that names another slot is
  refused at the substitution, `BattingSlotChanged { team, player,
  held, named }`. Only a player who has held no slot in this game may
  take one: a player entering the game, or a pitcher with no slot under
  the DH, whose taking one ends the DH (the transitions above). He
  takes the slot of the player he displaces from it, and in a double
  switch each substitution of the run states which slot its player
  takes. A player displaced from his slot never takes another, so he
  leaves the game when the run ends unless he keeps a position. The
  rule 5.11(b) player replaced as DH, who keeps pitcher, is the one
  case where that is legal; any other displaced player who keeps a
  position fails the lineup checks at the next pitch or play.
- A run of substitutions is a team's substitutions with no pitch or play
  of the game between them. For the team in the field, the run ends at
  the team's next pitch or play in the field. For the team at bat, it
  ends at the next pitch or play of its half, such as the first pitch to
  a pinch hitter.
- When the run ends, every player it displaced who has no fielding
  position and no batting slot has left the game. Until then a
  displaced player is still in the game, so a later substitution of the
  same run may give him a position and a slot, as when the pitcher a DH
  replaces on the mound moves to first base.
- A player who has left the game may not come back
  (`ReentryNotAllowed`; OBR rule 5.10(d); not in ruling R17).

The run of the team at bat ends at its own next pitch or play, and not
at its next one in the field. Otherwise a fielder replaced by a pinch
hitter would still be in the game when his team took the field, and a
substitution there could put him back in his slot after the pinch
hitter batted, which rule 5.10(d) forbids.

Each row of the transition table follows from this rule. A pinch hitter
or runner for the DH displaces him from his slot; the DH has no
position, so he leaves when the run ends. A DH who moves to a fielding
position displaces that position's player from the position only, and
he keeps his own batting slot. If another substitution of the run takes
that slot, he still holds his position, so he stays in the game, and the
lineup check refuses the next pitch or play. If the run instead moves him
to catcher and puts the pitcher into the catcher's slot, he stays in
the game at catcher, and the catcher, displaced from both, leaves. A DH
who moves to the mound displaces the pitcher, who has no slot under
the DH and so leaves unless the run gives him a position or a slot.
A new pitcher displaces the old one from pitcher. Under no DH he also
displaces whoever holds the slot the substitution names from that slot:
the old pitcher in a plain change, and another player in a double
switch, where the old pitcher keeps his own slot unless another
substitution of the run takes it. In each case a displaced player who
keeps a position or a slot stays in the game, and the lineup checks
above decide at the next pitch or play whether the lineup is legal. A
rule 5.11(b) player
replaced as pitcher keeps his slot, and one replaced as DH keeps
pitcher, so neither leaves; one replaced in both roles has neither and
leaves when the run ends.

A double switch and a swap, illustrative, under no DH. Detroit's
pitcher P1 bats ninth and its left fielder L1 fifth. A run of two
substitutions brings in P2 at pitcher in slot 5 and L2 in left field in
slot 9. P1 is displaced from pitcher and from slot 9, and L1 from left
field and from slot 5, so both leave when the run ends, and B = F holds
at Detroit's next pitch. Both substitutes entered the game, so each
takes the slot of a player who leaves, and the step applies the run.
Now take shortstop S in slot 1 and second baseman T in slot 2, both in
the game. A substitution naming S at shortstop in slot 2 is refused at
once, `BattingSlotChanged { team: visitingTeam, player: S, held: 1,
named: 2 }`, though a second substitution naming T in slot 1 would
leave every position filled and B = F true: S and T may not trade
places in the order.

The step checks a substitution in this order (T06a):
`SubstitutionBeforePlay` (section 8.3), `RoleNotForSide`,
`ReentryNotAllowed` (OBR rule 5.10(d); a substitution marked
`improperReentry` passes it, section 7.10),
`PitcherAsDesignatedHitterAfterStart`, `DesignatedHitterRoleNotAvailable`,
`PitcherMayNotReturn`, `BattingSlotChanged` (OBR rule 5.10(a)),
`PitcherMayPinchOnlyForDesignatedHitter` and `NobodyToPinchFor`. At a pitch
or play it checks the team in the field first, for
`DefenseIncomplete { team, positions }` and then
`LineupInconsistent { team, reason }` (above).

- Each side has its own roles (owner, 2026-12-17). The team at bat enters
  pinch hitters and pinch runners, and the team in the field enters
  fielders and the DH. All 301,452 substitutions in 26,727 real games
  follow this. Rule 5.10(a) would allow more.
- A pinch hitter takes the slot due, and a pinch runner the slot of a player
  on base.
- A player who has left is refused even though, under the comment on rule
  5.10(d), the plays he took part in would count (owner, 2026-12-17). It
  happened once in those games, by mistake.
- Limits on when a manager may make a change are the umpire's and are not
  checked (owner, 2026-12-17): the minimum of three batters, for example.

A substitution can sit anywhere in game order, including between two
pitches of one plate appearance. Retrosheet writes a `play` line with
event `NP` before each `sub` ("A sub record is always preceded by a play
NP") [RN: Other records]. `NP` is a Retrosheet marker and has no event
of its own here. The importer reads an `NP` line followed by `sub`
records as the pitches so far plus substitutions (section 11.2). How
export writes them is the export tranche's (section 15).

### 7.9 The other events

- `observedCount { balls, strikes }`: the count the scorer saw. Section
  8.3 gives its effect.
- `responsibilityOverride { base, pitcher }`: the scorer's explicit
  change of the pitcher responsible for the runner on `base`, the
  `presadj` record [RN: Other records]. The first core stores it and
  replays it into state, and the later credit tranche reads it.
- `gameCalled { reason }`: section 8.5.
- `placedRunner { player }`: section 8.5.
- `comment { text }`: shown at its place; no effect on state.

### 7.10 Divergences the rules let stand

The step refuses plays that the Official Baseball Rules let stand once the
game moves on. Rule 8.02(c): "correction of a missed ball-strike count shall
not be permitted after a pitch is thrown to a subsequent batter". Rule 5.10(d)
has the umpire remove a player who re-enters once he is noticed, and rule
4.03(c), read with it, legalizes "all action prior to the improper player
being noticed". The owner chose an explicit mark, kept at game level (design
change of 2026-12-18, `docs/plans/2026-12-18-rule-divergences-design.md`;
built by T06g).

`RuleDivergence` (section 9) has one member for each kind, and a Domain table
names each kind's rule: `missedCountWalk`, `missedCountStrikeout` and
`missedCountContinued` (8.02(c)), and `improperReentry` (5.10(d)). The mark
is an optional field, allowed only on these events by their schemas:

| Event | Mark | Applied where the unmarked event is refused with |
| --- | --- | --- |
| batter play | `missedCountWalk` | `WalkWithoutFourBalls` |
| batter play | `missedCountStrikeout` | `StrikeoutWithoutThreeStrikes` |
| pitch | `missedCountContinued`, with `umpireCount` (0 to 3 balls, 0 to 2 strikes) | `PitchAfterPlateAppearanceEnded`, with `fourthBall` or `thirdStrike` pending |
| substitution | `improperReentry` | `ReentryNotAllowed` |

- A marked walk or strikeout is applied on its count, and every later check of
  the play runs as for any play.
- A marked pitch sets the count to the umpire's and the pending result to
  `open`, and clears the superseded third strike's eligibility; it then counts
  as a pitch on that count, and its own third-strike eligibility is read from
  that count. With `ballInPlay` or `pitchHitBatter` pending no count was
  missed, and the refusal stands.
- A marked re-entry must name the slot the player held (rule 5.10(a)), though
  he is no longer its batter; every other substitution check runs. He leaves
  the departed list while in the game, and returns to it when a later
  substitution removes him.
- A mark on an event the step would apply unmarked is `DivergenceNotNeeded`
  (section 8.6), as is a count mark while the count is not checked. A marked
  event refused unmarked for any other reason keeps that refusal, so a mark
  never hides another problem.
- The replay lists every applied marked event among the effective events, with
  its reference, kind and rule (section 8.7).
- A raw Retrosheet line has no syntax for a mark, so its decoder refuses one.
  Import still refuses such a line, and the scorer adds the mark (design
  change, item 5).
- Export writes a marked event as Retrosheet does, then explains it in a `com`
  record (T09h). The writer's play and pitch types have no mark;
  the projection removes it and adds a `divergenceRecord` directly after the
  line that holds the event. That record has no `sources`, since the event is
  already in that line's. The text of each kind:

  | Mark | Comment |
  | --- | --- |
  | `missedCountWalk` | `$walk awarded with the count 3-2 (OBR rule 8.02(c))` |
  | `missedCountStrikeout` | `$strikeout recorded with the count 1-2 (OBR rule 8.02(c))` |
  | `missedCountContinued` | `$plate appearance went on after ball four, umpire's count 3-2 (OBR rule 8.02(c))`, or `after strike three` |
  | `improperReentry` | `$player came back in after leaving the game (OBR rule 5.10(d))` |

- The count field holds the umpire's count only as the count before a marked
  pitch. A marked walk or strikeout keeps the true count before its last pitch,
  as all 13 such lines in the 2010 to 2019 and 2023 files do (owner, 2026-12-27).

## 8. Game state and the step

### 8.1 The state

Every field is derived by replay. None is stored in the ledger.

| Field | Meaning |
| --- | --- |
| `inning`, `half` | inning from 1; top or bottom |
| `outs` | 0 to 2 while a half-inning is open |
| `score` | runs for visitors and home |
| `inningStartScore` | the score when the current inning's top half began, for the call rules of section 8.5 |
| `bases` | for each base: empty, or a runner. A runner has the player; the `EventRef` of the event on which he reached, or that he was placed, for the extra-inning runner; the pitcher and the catcher in the game at that moment (Chadwick item 3; ruling 7), or for a placed runner at the first pitch or play of the half, and neither until then; and any responsibility override |
| `lineups` | for each team: batting slots, fielders by position (each a player or `vacant`), the DH status (`notUsed`, `active`, `ended`), the rule 5.11(b) starter and whether he may still pitch, the players displaced and the players who pitched in the team's open run of substitutions, the players who have left, and the slot each player has held in this game, for rule 5.10(a) (section 7.8) |
| `due` | for each team, the batting slot due next |
| `plateAppearance` | the open plate appearance: batter, its first event's `EventRef`, its count (section 8.3), its pending result (section 8.3), whether a pitch was recorded, whether the last event was a pitch, who was on each base at the last pitch, whether the batter may run on the third strike, each pitcher who pitched in it with the count when he entered, each batter who batted in it with the count when he entered |
| `status` | in progress, or ended with the reason (regulation, walk-off, called), and the cause of a call |

The expected batter is the player in the batting team's `due` slot. The
side at bat is the visitors in the top half and home in the bottom.

### 8.2 The step and replay

```ts
// sketch: src/features/step.ts
export const start: (setup: EffectiveSetup) => Result.Result<GameState, IllegalLineup>

export const step: (
  state: GameState,
  event: EffectiveEvent,
) => Result.Result<Applied, Inconsistency>

// sketch: src/domain/plays.ts
export interface ThirdOut {
  readonly origin: Option.Option<RunnerOrigin> // the third out's runner; none when the outcomes leave it open
  readonly kind: Option.Option<ThirdOutKind>   // a ThirdOutKind value; none when the kind is open (section 7.6)
}
export interface Resolution {
  readonly play: ResolvedPlay                  // every outcome, stated and default, each home marked counted or not
  readonly thirdOut: Option.Option<ThirdOut>   // none when the play makes no third out
}

// sketch: src/domain/state.ts
export interface Applied {
  readonly after: GameState
  readonly resolution: Option.Option<Resolution> // some exactly for a batterPlay or runnerPlay event
}

// sketch: src/features/replay.ts
export const replay: (game: EffectiveGame) => Replay
```

`step` is total. For every state and event it returns the next state or
one named `Inconsistency` with the event's `EventRef`. It never applies
part of an event: it computes the whole next state and returns it only
if every check passed (ruling 10).

The step returns, with the next state, what it worked out for a play:
the `Resolution`. A `ResolvedPlay` is the batter play or runner play
with every runner's outcome resolved, the stated ones and the defaults
of section 7.7, and each `home` outcome marked counted or not (section
7.6). `thirdOut` is none when the play makes no third out; otherwise it
gives the third out's runner and kind, each none when section 7.6 leaves
it open. The step computes these once, to derive the next state, and
hands them back, so no reader computes them again: replay keeps them on
the event's `applied` row (section 8.7), and the claims read them there
(claim R6), as any later reader can. A pitch, a substitution and every other event that is not a play
has `resolution` none.

`start` takes the `EffectiveSetup` of section 6.1 instead of a bare
`GameSetup`. Its refusal reports the setup entry and the version in
force, and the `EffectiveSetup` holds both identifiers beside the
`GameSetup` it checks. `start` reads only the `setup` field for its
checks and copies `entry` and `version` into `IllegalLineup`
unchanged. A caller that checks a setup not yet written, such as
`decideCorrect` with a setup replacement or `importEventFile` with the
file's setup, builds the `EffectiveSetup` from the identifiers the
entry will have: `entry` the setup entry (the subject of a correction),
`version` the new entry's own identifier.

`replay` first runs `start` on `game.setup`. If `start` refuses it,
replay returns the setup-failure outcome of section 8.7. That outcome
holds the `IllegalLineup` refusal with the setup entry's identifier and
the version's, and replay derives no state at all. Otherwise
`replay` is the left fold of `step` over the effective events, from
`start(setup)`, kept as a scan: it returns the state after every event,
and the step's `resolution` for every play.
The state at any point in the game is the state after the prefix ending
there (ruling 2). Replay of the first k events gives the same state as
entry k of the scan (section 14, claim R2).

### 8.3 The count

The count of the open plate appearance is `known(balls, strikes)` or
`unknown`. A plate appearance starts at `known(0, 0)`.

| Pitch outcome | Effect on a known count |
| --- | --- |
| ball, intentional ball, pitchout, automatic ball | one more ball |
| called strike, swinging strike, automatic strike, strike of unknown type, missed bunt, swinging on a pitchout, foul tip, foul tip on a bunt | one more strike |
| foul, foul on a pitchout | one more strike if fewer than two strikes, else none (OBR, Definitions of Terms, "Strike") |
| foul bunt | one more strike, a third strike included (OBR rule 5.09(a)(4)) |
| in play, in play on a pitchout, hit batter | none; the play ends the plate appearance |
| no pitch | none |
| unknown | the count becomes `unknown` |

The letters for these come from [RN: The pitches field of the play
record]. That a foul tip on a bunt (`O`) can be a third strike is
unverified; the design treats it as a foul tip.

After ball four or strike three, a pitch marked `missedCountContinued` sets
the count to the umpire's and the plate appearance goes on from it (section
7.10). A walk or strikeout marked as a missed count is applied on a count the
check below would refuse.

Once a count is `unknown`, later pitches leave it `unknown` until an
`observedCount` event, which sets it to the count observed. An
`observedCount` can stand anywhere in a plate appearance; the scorer
who saw a 3-1 count and missed the pitches records one event, and the
count is 3-1 (`vision.md`).

The pending result. The count alone cannot say how a plate appearance
ended: an in-play pitch and a hit batter both leave the count as it
was. So the state also holds, for the open plate appearance, the
pending result of its last known pitch, a value of `PendingResult`
(section 9). The step sets it from each pitch, and every check that
needs it reads it from the state, so a correction to an earlier pitch
changes it on the next replay, whichever editor wrote the pitch.

| Event | Pending result after it |
| --- | --- |
| start of the plate appearance | `open` |
| a pitch that makes the fourth ball of a known count | `fourthBall` |
| a pitch that makes the third strike of a known count | `thirdStrike` |
| in play, in play on a pitchout | `ballInPlay` |
| hit batter | `pitchHitBatter` |
| any other pitch, a `noPitch` and an `unknown` pitch included, and any ball or strike while the count is `unknown` | `open` |
| an `observedCount` | `open` |
| a pickoff throw, a runner play, a comment, an override | unchanged |
| a substitution, allowed only while it is `open` | unchanged |

`open` means the pitch that ends the plate appearance, if there is one,
was not observed: no pitch is recorded yet, the last one was `U`, the
count is unknown, or the scorer recorded the play without its last
pitch. Any batter play may follow `open`, subject to the count checks
below. Each other value admits only the batter results that such a
pitch can end in:

| Pending result | Batter results accepted after it |
| --- | --- |
| `open` | any, subject to the count checks below |
| `fourthBall` | walk, pitched intentional walk |
| `thirdStrike` | strikeout |
| `ballInPlay` | out in the field, single, double, triple, home run, ground-rule double, error, fielder's choice, catcher's interference |
| `pitchHitBatter` | hit by pitch |

A batter result outside its row is
`PlayInconsistentWithPitch { pending, result }`, reported at the batter
play's `EventRef`, and ruling 10 flags it there (section 13.4, third
case). A foul-fly error and a signaled intentional walk are accepted
only after `open`. Catcher's interference is accepted after `open` and
after `ballInPlay` (owner, 2026-12-18): in the event files of 2010 to
2019 and 2023, all 434 `C/E2` lines and all 7 written with another
fielder have `X` as their last pitch (T08a2, T06f).

What the count and the pending result allow:

- A pitch, or an `observedCount`, while the pending result is not
  `open` is `PitchAfterPlateAppearanceEnded { pending }`: the last
  known pitch already ended the plate appearance. A
  runner play may still come before the batter play. A substitution may
  not: it is `SubstitutionBeforePlay { pending }`, so that each result
  stays with the batter and pitcher who made it (owner, 2026-12-17).
- A walk or a pitched intentional walk (`intentionalWalk`) needs four
  balls, and a strikeout three strikes, when the count is known and the
  plate appearance has at least one pitch: `WalkWithoutFourBalls`,
  `StrikeoutWithoutThreeStrikes`. A `noPitch` is not a pitch here, and
  an observed count alone does not turn the check on (T04).
- A signaled intentional walk (`intentionalWalkSignaled`, section 7.5)
  is accepted without a pitch or a fourth ball, after `open`: at any
  known count with fewer than four balls and fewer than three strikes,
  and at an unknown count (which Retrosheet cannot express, so export
  leaves the walk out with a reason and is incomplete, section 11.5). It leaves the pitches and the count as they were, so the
  plate appearance closes with that count, 1-1 after a ball and a called
  strike.
- With four balls or three strikes on a known count, the pending
  result is `fourthBall` or `thirdStrike`, and the table above admits
  only a walk or a strikeout of the matching kind; a signaled
  intentional walk is not one (`PlayInconsistentWithPitch`).
- A batter play in a plate appearance with no pitch and no observed
  count has unrecorded pitches. Its count is `unknown` and its pending
  result `open`, so none of the checks above refuse it. This matches a
  Retrosheet line with an empty pitches field and `??` [RN: `play`].

The uncaught third strike (owner, 2026-12-16: the rules win over this
design). Under OBR rule 5.05(a)(2) the batter becomes a runner when a
third strike is not caught and first base is empty or two are out. On a
strikeout he became one when his stated outcome is safe, home, an out
beyond first, or an out at first with `forceRemovedAtOut`; his out is
then classed as on any other result. If he could not, the play is
`BatterMayNotRun`.

- It is judged by first base and the outs when the third strike was
  thrown. That pitch is the one that made a known third strike, or the
  last one recorded if it adds a strike and leaves the count unknown. With
  no such pitch, the state before the play decides.
- He never runs on a foul bunt, a foul tip or an automatic strike.

In 26,727 real games the batter ran on 1,718 strikeouts, and the rule
allowed every one.

The raw editor's check of an absent count field (section 8.8, case (a))
reads the same rule before commit, as an early warning. The step's
check is the one that holds: it runs on every replay, so it also
catches a guided-pad entry and a later correction.

### 8.4 Plate appearances

A plate appearance opens when a batter comes due and closes when the
batter play ends it. A foul-fly error does not end it: the batter stays
at the plate with his count and his slot due, as he did on all 457 of
them in 26,727 real games (owner, 2026-12-16). It gives the batter no
outcome, and runners stay unless stated. Runner plays, pickoff throws, substitutions,
comments and observed counts inside it belong to it. The scorecard
opens a row at the first pitch, throw, play or observed count, and keeps every event
in that row until the plate appearance ends (section 8.12). That is how
the passed ball and the walk of box 4 land in one box (section 13.1).

A third out made on the bases closes the half-inning with the batter
still at the plate. His plate appearance ends with no result; its
pitches stay in the history. He leads off his team's next half-inning
with a new count, because the next half starts with the player after
the last one who completed a time at bat (OBR rule 5.04(a)(3)). The
step leaves that team's `due` slot where it was (section 13.2).

A pinch hitter who enters mid-count takes over the count. The state
records who batted with which count, so the later credit tranche can
apply OBR rule 9.15(b) (section 8.9). It records each pitcher in the same
way. One who is replaced before any pitch or play is taken out of the
record again.

The batter play closes the plate appearance, and the step first checks
its asserted `batter` (section 7.5) against the expected batter, the
player in the batting team's `due` slot in the state before the play. A
pinch hitter who entered earlier in the plate appearance holds that
slot, so he is the expected batter. A difference is
`AssertedBatterMismatch { stated, expected }` at the batter play, and
replay stops there (ruling 10). The step checks it on every replay, so
it catches an upstream edit that changed who is due after the play was
written: an inserted or retracted plate appearance, or a corrected
substitution. `checkLine`'s `BatterNotExpected` (section 8.8) is the
same comparison made before commit, as an early warning; the step's
check is the one that holds.

### 8.5 Half-innings, extra innings and the end of the game

- Three outs end the half-inning: bases clear, outs reset, the other
  side bats.
- A regulation ending is derived (ruling R14). The game ends after the
  top of the ninth or a later inning if the home team is ahead, and
  after a complete bottom of the ninth or a later inning if either team
  is ahead. It also ends as soon as the home team takes the lead in the
  bottom of the ninth or a later inning; runs after the winning run do
  not count, except that every runner scores on a home run out of the
  park (OBR rules 7.01(b)(1) and (e)). The exception needs the batter to
  come home. If he is out, as for passing a runner, only the runs up to the
  winning one count. Runners cross in their order on the bases, since the
  step refuses any other.
- A play that ends the game does all it would do, but the half does not
  change over. So the inning and half stay the play's, the outs can be 3, and
  the runners left on stay on their bases (owner, 2026-12-17). An event after
  the end is `EventAfterGameEnded`, except a comment, which changes nothing
  (owner, 2026-12-17).
- Each half-inning from the tenth on starts with a runner on second:
  the player in the batting order just before the half's leadoff batter,
  or a pinch runner for him (OBR rule 7.01(b)(2); ruling 12). The step
  places him; nothing in the ledger does (ruling R13). His `bases` entry
  says that he was placed. His pitcher and catcher are those at the first
  pitch or play of the half, since teams change pitchers between innings
  (owner, 2026-12-17). When that player is the pitcher, the team may use the
  player before him (OBR rule 7.01(b)(2)(B)). The scorer records the choice
  as a `placedRunner` event before the first pitch or play, and any other use
  is `PlacedRunnerNotAllowed { player }` (owner, 2026-12-17). In 2023, 4 of
  1,108 placed runners were such a choice. Retrosheet records the same runner with `radj`, for
  example `radj,turnj001,2` [RN: Other records]; the importer
  (`importEventFile`, section 8.11) checks a `radj` line against the
  derived runner and refuses
  `PlacedRunnerMismatch` if they differ.
- An early ending is the `gameCalled` event (ruling R14). A called game
  that is not over must be suspended in the three cases of OBR rule
  7.02(a), and suspended games are outside the first core (ruling R2).
  So the step accepts the call only when none of the three applies, and
  gives each its own refusal. Before them comes `CallBeforePlay { pending }`,
  while the play of a finished plate appearance is still to be recorded
  (owner, 2026-12-17). Then, in this order:
  1. `GameNotYetOfficial { inning, half, outs }`: the game is not yet a
     regulation game under OBR rule 7.01(d) (rule 7.02(a)(1)). It is one
     once five innings are complete, or in the bottom of the fifth when the
     home team is ahead or has tied the score in that half. The cause of the
     call makes no difference.
  2. `CalledGameTied { score }`: the score is tied (rule 7.02(a)(2)).
  3. `CalledWithVisitorsLeadUnanswered { inning, half, inningStartScore,
     score }`: an inning is in progress, the visitors have tied or taken
     the lead in it, and the home team has not retied or retaken the
     lead (rule 7.02(a)(3)). Since a tie is case 2, this is the case
     where the visitors lead now and did not lead at `inningStartScore`,
     and the inning is not complete.

  Section 13.8 traces an accepted call and each refusal.

### 8.6 Inconsistencies of the step

Each is a tagged error with the `EventRef` of the refused event,
plus the fields shown. The one exception is `IllegalLineup`, which
refuses the setup and reports its identifiers instead.

| Inconsistency | Fields | Case |
| --- | --- | --- |
| `IllegalLineup` | `setup`, `version`, `team`, `reason` | setup lineup broken. `start` refuses it, and `step` never does. It has no `EventRef`. It gives `setup`, the setup entry's identifier, and `version`, the identifier of the setup version in force (the setup itself or a correction of it), both copied from the `EffectiveSetup` that `start` checks (section 8.2). Replay returns it in its setup-failure outcome (section 8.7) |
| `AssertedBatterMismatch` | `stated`, `expected` | a batter play whose asserted `batter` is not the expected batter (sections 7.5 and 8.4); both are `PlayerId`s |
| `RunnerNotOnBase` | `origin` | an outcome for an empty base, stated or given by a part of the play, or a responsibility override on one |
| `ConflictingRunnerParts` | `origin` | two parts of a play give defaults to one runner, and the play states no outcome for him (section 7.7) |
| `RunnersOnOneBase` | `base`, `origins` | two runners end on one base |
| `RunnerPassed` | `origin`, `passed` | a runner ends ahead of the runner who was ahead of him, or crosses the plate, by the stated orders, before a runner ahead of him who also crosses (OBR rule 5.09(b)(9)) |
| `BatterMayNotRun` | none | a strikeout whose batter became a runner when rule 5.05(a)(2) did not let him (section 8.3) |
| `BatterStillAtBat` | none | a stated outcome for the batter on a foul-fly error (section 8.4) |
| `BalkAlongsideBatterPlay` | none | a balk in `alongside`: under OBR rule 6.02(a) either the balk is enforced and there is no batter play, or play goes on without regard to it |
| `TooManyOuts` | `outs` | the play's outs take the half past three; `outs` is the total they would reach |
| `OutcomeConflictsWithAward` | `origin`, `stated`, `awarded` | a stated outcome that differs from a dead-ball award other than by an allowed out, or that falls short of a live-ball award (section 7.7) |
| `MarkInconsistentWithOuts` | `mark`, `outs` | `DP`, `GDP` or `LDP` with fewer than two outs on the play, `TP` with fewer than three (Chadwick item 6); `FO` with no out derived as a force in the stated order or, with no order, in any order of the outs (section 7.6) |
| `PlayOrderMissing` | `origins` | a third-out play with a crossing, and an out or crossing without `order` (section 7.6) |
| `PlayOrderInvalid` | `origins` | a repeated or skipped `order`, or one on a `reached` outcome (section 7.6) |
| `ForceRemovedInvalid` | `origin` | `forceRemovedAtOut` on an outcome that is not an out, on a runner not forced at the start of the play, or on the batter's out other than at first or on a strikeout (section 7.6) |
| `NoPitchForRunnerPlay` | none | an `onPitch` runner play with no pitch just before it |
| `PitchAfterPlateAppearanceEnded` | `pending` | a pitch or an observed count after the last known pitch ended the plate appearance (section 8.3) |
| `WalkWithoutFourBalls`, `StrikeoutWithoutThreeStrikes` | `count` | section 8.3 |
| `PlayInconsistentWithPitch` | `pending`, `result` | a batter result that the pending result of the last known pitch does not admit (section 8.3) |
| `SubstitutionBeforePlay` | `pending` | a substitution after the last known pitch ended the plate appearance and before its play (section 8.3) |
| `RoleNotForSide` | `team`, `role` | a pinch hitter or runner for the team in the field, or a fielder or DH for the team at bat (section 7.8) |
| `ReentryNotAllowed` | `team`, `player` | a player who has left the game (section 7.8) |
| `DivergenceNotNeeded` | `kind` | a divergence mark on an event the step would apply without it, or a count mark while the count is not checked (section 7.10) |
| `NobodyToPinchFor` | `team`, `player`, `slot` | a pinch hitter for a slot that is not due, a pinch runner for a player not on base, or either for himself (section 7.8) |
| `PitcherMayNotReturn` | `team`, `player` | the rule 5.11(b) starter back on the mound after he was replaced there (section 7.8) |
| `PitcherMayPinchOnlyForDesignatedHitter` | `team`, `player`, `slot` | the pitcher pinch-hitting or pinch-running for a player other than the DH (section 7.8) |
| `DesignatedHitterRoleNotAvailable` | `team`, `player`, `slot`, `status` | the DH role in another slot than the DH's, or with the status not `active` (section 7.8) |
| `BattingSlotChanged` | `team`, `player`, `held`, `named` | a substitution that names a player who holds a batting slot with a different slot, or gives a slot to a player who has held one before in this game (`held` is that slot). `named` is none when the substitution states no slot. OBR rule 5.10(a), section 7.8 |
| `DefenseIncomplete` | `team`, `positions` | a vacant position at a pitch or play of the fielding team (section 7.8) |
| `LineupInconsistent` | `team`, `reason` | the lineup relation broken at a pitch or play of the fielding team (section 7.8) |
| `PitcherAsDesignatedHitterAfterStart` | `team`, `player` | after the start, a substitution that gives the DH role to the pitcher or to a player who pitched since the run of substitutions began; rule 5.11(b) applies only to the initial lineup card (section 7.8) |
| `PlacedRunnerMismatch` | `stated`, `derived` | a `radj` line whose player differs from the placed runner, or a `radj` line where no runner is placed (`derived` none). Import only: `importEventFile` makes this check, and the step never does (sections 8.5 and 8.11) |
| `EventAfterGameEnded` | none | any event but a comment after the end (section 8.5) |
| `PlacedRunnerNotAllowed` | `player` | a `placedRunner` event outside the one case rule 7.01(b)(2)(B) allows (section 8.5) |
| `CallBeforePlay` | `pending` | a call after the last known pitch ended the plate appearance and before its play (section 8.5) |
| `GameNotYetOfficial` | `inning`, `half`, `outs` | rule 7.02(a)(1), section 8.5 |
| `CalledGameTied` | `score` | rule 7.02(a)(2), section 8.5 |
| `CalledWithVisitorsLeadUnanswered` | `inning`, `half`, `inningStartScore`, `score` | rule 7.02(a)(3), section 8.5 |
| `BattingOutOfTurnNotSupported` | none | the reserved event kind (ruling 12) |

### 8.7 After a refusal

`Replay` has two results, values of `ReplayResult` (section 9):

| Result | Meaning |
| --- | --- |
| `replayed { initial, rows, divergences }` | `start` accepted the setup; `initial` is the state `start` returned, before any event, and `rows` holds one row per effective event, as below. `divergences` lists each applied marked event, in replay order, with its `EventRef`, kind and rule (section 7.10); it is empty in a game with no marks |
| `setupRefused { refusal, events }` | `start` refused the setup in force. `refusal` is the `IllegalLineup` with the setup entry's identifier and the version's (section 8.6). `events` lists the `EventRef` of every effective event in game order, each shown with no derived state, as after the error |

A row of `replayed`:

| Outcome | Meaning |
| --- | --- |
| `applied { before, after, resolution }` | the step accepted it; `after` and `resolution` are the step's `Applied` (section 8.2), so a play's row holds its resolved play and its third out, if any, with the kind or none when open |
| `refused { inconsistency }` | the first event the step refused |
| `afterError { refused: EventRef }` | an event after the refusal; no state |

The setup failure is its own result, never an empty list of rows: a
ledger that holds only an illegal setup must not look like a valid game
with no events yet. It is ruling 10 applied to the setup. The setup is
kept, no state is derived from it, every event is listed at its place
with no state, and the scorer fixes the record by correcting the setup
(`decideCorrect` accepts a setup replacement that `start` accepts).

Where the types live. `Inconsistency` and `IllegalLineup` are Features
types (section 10), and Domain may not import Features
(`eslint.config.js`). So Domain defines the result with both refusals
as type parameters, and Features fixes them:

```ts
// sketch: src/domain/replay.ts
export type ReplayRow<Refusal> =
  | { readonly _tag: typeof ReplayOutcome.enums.Applied; readonly event: EventRef; readonly before: GameState; readonly after: GameState; readonly resolution: Option.Option<Resolution> }
  | { readonly _tag: typeof ReplayOutcome.enums.Refused; readonly event: EventRef; readonly inconsistency: Refusal }
  | { readonly _tag: typeof ReplayOutcome.enums.AfterError; readonly event: EventRef; readonly refused: EventRef }

export type ReplayOf<SetupRefusal, Refusal> =
  | { readonly _tag: typeof ReplayResult.enums.Replayed; readonly initial: GameState; readonly rows: ReadonlyArray<ReplayRow<Refusal>> }
  | { readonly _tag: typeof ReplayResult.enums.SetupRefused; readonly refusal: SetupRefusal; readonly events: ReadonlyArray<EventRef> }

// sketch: src/features/replay.ts
export type Replay = ReplayOf<IllegalLineup, Inconsistency>
```

Every reader of a replay matches on both results. Opening a game is
`decodeLedger`, then `foldLedger`, then `replay` (Program wires the
three, section 10); a `setupRefused` result is what the open shows,
with the refusal and the setup entry's identifier. `lineContext`
refuses any place in such a game with `RecordAfterSetupRefused { setup,
version }` (section 8.8), and `projectForExport` refuses it with
`ExportOfRefusedSetup { setup, version }` (section 11.5).

The state at a point. Views ask for the state at a point through one
function:

```ts
// sketch: src/features/replay.ts
export const stateAt: (replay: Replay, after: Option.Option<EventRef>)
  => Result.Result<GameState, NoStateAt>
```

`after` none asks for the state at the start of the game, before any
event; `after` some event asks for the state after it. `NoStateAt` is
the union of three refusals:

- `StateOfRefusedSetup { setup, version }` for every point, the start
  included, when the replay is `setupRefused`. It names the setup entry
  and the version in force, from the `IllegalLineup` the replay holds,
  so a refused correction of a setup is named by the correction's
  identifier. No state is exposed: none was derived (ruling 10).
- `StateAfterRefusal { event, refused }` when the row of `event` is
  `refused` or `afterError`; `refused` is the refused event's
  reference.
- `EventNotReplayed { event }` when no row has that `EventRef`, as for
  a reference from an older fold.

Otherwise it returns the `after` state of the event's `applied` row,
or `initial` for none.

The editors work from one state, which `currentState(replay)` gives: the
state after the last event, or the one before the refused event. With no
event applied it is `initial`. For a refused setup it is
`StateOfRefusedSetup`. Nothing else in the core returns a state from a
replay, so every view of a game whose setup is refused shows the refusal and
no state.

Nothing in Domain or Format names `Replay`. Format consumes only the
Domain `ExportProjection` that Features computes from it (section 11.5;
ruling R8), which holds no `Inconsistency`.

Within `replayed`, replay stops deriving state at the first refusal. Every later event is
still listed and marked as after the error, with the refused event's
reference,
so the scorecard shows it at its place with no state (ruling 10;
`vision.md`, "flag the affected play at its place in the scorecard").
Replay never skips the refused event and never applies part of it. The
current state for the editors is the state before the refused event
(`currentState`), and the raw editor's prefill comes from it.

### 8.8 Checking a raw line

Format decodes `play,inning,side,batter,count,pitches,event` into a
`RawPlayLine`: the stated context (inning, side, batter, count as
`Option<Count>`, none for `??`), the pitches field as a list of
`PitchSequenceItem` values, and the event as `Option<StatedPlay>`,
none for `NP` [RN: `play`]. Format checks only syntax (ruling C6).

`StatedPlay` is a Domain type: a batter play record (section 7.5) or a
runner play (section 7.4) exactly as the event field states it, with
three differences. The batter play has no `batter`: the event field
does not name one (a `K` alone cannot say who struck out), and the
raw line's context holds it, so `normalizePlay` sets the normalized
`BatterPlay`'s `batter`, which is required there, from the
`RawPlayLine`'s stated batter (section 8.11). That context is the one
source of the asserted batter. No outcome has `order` or
`forceRemovedAtOut`, since Retrosheet has no syntax for either (section
11.2). And the record has `listed`, the origins of its outs and stated
advances in the order the event field writes them. `listed` is a fact
of the text, so Format can read it without game state. Turning a
`StatedPlay` into the normalized record needs game state, so Features
does it (`normalizePlay`, step 5 below; section 8.11). The guided pad
never makes a `StatedPlay`: it produces the normalized record, with
`batter`, `order` and `forceRemovedAtOut` stated by the scorer.

`PitchSequenceItem` is a Domain type with three cases: a pitch (its
outcome, `catcherBlocked`, `runnerGoing`), a pickoff throw (its base,
`byCatcher`), and a runner-play marker, the place of a play not
involving the batter (Retrosheet's `.`). Format decodes the letters and
markers of section 7.3 into it. Features projects recorded events into
the same type: a `pitch` event to a pitch, a `pickoffThrow` to a pickoff
throw, a `runnerPlay` to a runner-play marker. Substitutions, comments,
observed counts and overrides have no item, as they have no mark in a
Retrosheet pitches field. Prefix matching compares Domain values item by
item; no Retrosheet text is compared in Features.

What `checkLine` reads. The state alone does not hold the open plate
appearance's events, so Features builds a `LineContext` from the replay:

```ts
// sketch: src/features/line.ts
export interface LineContext {
  readonly state: GameState                                // after the last applied row before the place
  readonly recorded: ReadonlyArray<EffectiveEvent>         // the open plate appearance's events before the place, in game order
}
export const lineContext: (game: EffectiveGame, replay: Replay, place: RecordPlace)
  => Result.Result<LineContext, RecordAfterError | RecordAfterSetupRefused>
export const checkLine: (context: LineContext, line: RawPlayLine)
  => Result.Result<ReadonlyArray<GameEvent>, LineRefusal>   // may be empty
```

`RecordPlace` is the end of the game, or an insert before or after an
entry (section 5.4). Its cases hold an `EntryId` and never an item
index, so no place falls inside an entry (ruling R31). `recorded` runs from the open plate appearance's
first `EventRef` (section 8.1) to the place. A place after a refused row
has no state (ruling 10), so `lineContext` refuses it as
`RecordAfterError { refused }`; the scorer fixes the record or inserts
before the refused event. When the replay is `setupRefused`, no place
has state, and `lineContext` refuses every place as
`RecordAfterSetupRefused { setup, version }`; the scorer corrects the
setup first. `checkLine` returns the new events to write,
which the decide function puts into one `record` entry. The list may
be empty (ruling TR6): an `NP` line whose pitches field adds no item
after `recorded`, and whose count field is `??` or equals the count at
its checkpoint (below), adds no event, and the check still succeeds. A
`record` entry needs at least one event, so `decideRecord` writes no
entry for such a line (section 8.10). A batter play that `checkLine`
writes holds the line's batter as its asserted `batter` (section 7.5).

`checkLine` refuses by name:

1. `ContextMismatch { field, stated, derived }` for an inning or side
   that differ from the state.
2. `BatterNotExpected { stated, expected }` when the batter is not the
   one due. The raw editor then offers a substitution, a correction of
   an earlier entry, or (later) a batting-order adjustment (`vision.md`,
   "The raw editor"); batting out of turn gives
   `BattingOutOfTurnNotSupported` now (ruling 12). This is the step's
   `AssertedBatterMismatch` comparison (section 8.4) made before
   commit, for every line, `NP` and runner-event lines included. The
   step repeats it for the batter play on every replay.
3. Prefix matching (ruling R12). Let R be `recorded` projected into
   pitch sequence items, and S the line's items. The subset accepts two
   shapes of pitches field, and no others:
   - Whole. S holds the plate appearance's items so far, from its first
     pitch: S starts with R, item for item, and the new events are the
     items after R, then the line's event. This is the shape every line
     of a Retrosheet file has under this design's reading, since a later
     line for the same batter repeats the earlier pitches (section
     13.1's `I.III`; unverified for lines after `NP`, section 11.2).
   - Empty. S is empty: no pitches are added, whatever R holds, and the
     count rules for an absent field below apply.

   Any other S is `PitchPrefixMismatch { recorded: R, stated: S }`. A
   field that holds only the continuation is not a third shape: it is
   read as whole, so it either fails the prefix (recorded `BB`, typed
   `CX`) or, if it happens to start with R, has only its tail appended.
   Section 13.5 shows the walk after an `NP` written whole. Either way
   no recorded pitch is written twice: new events come only from the
   items after R, and R is never rewritten. To change a recorded pitch
   the scorer corrects its entry (ruling R12). A `.` also marks the
   place of an earlier `NP` line of the plate appearance (182,234 of
   183,351 lines after an `NP` for the same batter, 2010 to 2023) and,
   from 2019 on, of an earlier foul-fly error (all 79 lines in 2019 and
   2023; 2 of 377 before). Such a mark adds nothing. A runner-play
   marker in the continuation that marks none of these has no runner
   play to go with it, because a runner play is written on its own line
   before the batter's line; it is `RunnerPlayNotRecorded { stated: S }`.
   How prefix matching aligns the marks of `NP` lines, which write no
   event, is T08b's to settle (owner, 2026-12-18: the real files are a
   source of truth, as the rules are). A line whose own event is a
   runner play may end with `.`; the marker is its own event's place and
   adds nothing (unverified, section 7.3).
4. The count check (ruling C4), next: `CountMismatch`,
   `PitchesShortOfCount` and `IntentionalWalkSignalUnreadable`.
5. The line's `StatedPlay`, if it has one, goes through `normalizePlay`
   with the state just before it: the state after the continuation's
   pitches (section 8.11). This makes the play's state-dependent
   decisions, or refuses `PlayOrderNotDerivable { rawLine }`. An `NP` line
   skips this step.
6. The new events are run through the step after the state. A refusal
   there is the step's inconsistency, shown before commit ("show what
   committing would do", `vision.md`).

The count check. The count field is the count "when this particular
event (play) occurred" [RN: `play`]. The page does not say which digit
is balls [RN: `play`]; `31,BBBCX` reads balls first, and the design
follows that.

The checkpoint. Where in the line the count field is read depends only
on the kind of line, and this one definition serves both the check
below and the place where an `observedCount` goes (review
`mxpda0mu-hvx9st`, F3):

| Kind of line | Checkpoint | Example |
| --- | --- | --- |
| a batter play, other than a signaled intentional walk | before L, the line's last pitch, the one that ended the plate appearance | `vision.md`'s `31,BBBCX`: `BBBC` makes 3-1, and `X` is the ball in play |
| a signaled intentional walk | before the last `V`: three balls and the strikes at the award (the last part of this section) | `31,BCVVV,IW` after recorded `B C` |
| a runner play | after the line's last pitch item, so the count includes the pitch the runner event came on | section 13.1's passed ball typed as `10,I.,PB.2-3;1-2`: after `I`, 1-0 |
| `NP` | after the line's last pitch item | `21,BCB,NP` after recorded `B C`: 2-1 |

With no pitch item in S, the checkpoint is the count after `recorded`.
The batter-play row follows the page's `31,BBBCX`, and the
signaled-walk row follows the real files (T09c, 2026-12-18). The `NP`
row is the design's reading, which all 112 real `NP` lines of 2023 with
pitches and a known count fit (97 of them only that way). The
runner-play row is the design's reading too, but the real files mostly
write the count before the last pitch: 5,466 of the 6,183 runner-play
lines with pitches in 2023, against 402 after it and 304 that fit both.
Section 11.2 says import does not check a runner play's count, and
export writes it before the last pitch, as the files do (T09c). Where
the row still matters, in placing an `observedCount` on a partial or
absent field, T08b reconciles it with the files, with claim C2 and with
section 13.1's typed passed ball.

The class of a pitches field depends only on the field itself, never on
the count being checked:

- absent: the field is empty;
- partial: the field holds at least one `U`, Retrosheet's "unknown or
  missed pitch" [RN: The pitches field of the play record];
- complete: any other non-empty field.

So a field with no `U` is complete by definition, and owner ruling R24
settles what happens when it is short. A complete field that does not
reach the stated count is refused by name, `PitchesShortOfCount {
stated, derived }`. That is the case when the stated count can stand at
the checkpoint (at most three balls and two strikes), is not in the
derived set of counts (below), and has at least as many balls and at
least as many strikes as some count in that set: more pitches could
have reached it, but the field does not say they were thrown. `31,BBCX`
is one (derived 2-1), and so is `31,X` (derived 0-0). A complete field
whose stated count no added pitch could reach, such as `21,BBBCX`
(derived 3-1), is `CountMismatch`. The core never guesses the missing
pitches (ruling R24).

Ruling C4's "cut short" field is a field with `U` marks (ruling R24).
A scorer or an importer marks a cut-short observation in one of two
ways, and Features records each without inventing a pitch:

- One `U` for each missed pitch, when the scorer knows how many were
  thrown. The field is partial. Features writes each `U` as a `pitch`
  event with outcome `unknown`, which makes the count `unknown`
  (section 8.3), and, when the count field is given, an `observedCount`
  with it at the checkpoint, so the count is known again from there.
  `21,BUCX` writes `B`, the unknown pitch, `C`, the observed 2-1, `X`
  and the play. A runner-play line `21,BUC,WP.1-2` writes `B`, the
  unknown pitch, `C`, the observed 2-1 and the wild pitch: its
  checkpoint is after `C`.
- Only the observed count, when the scorer does not know how many
  pitches were missed. In the guided pad that is an `observedCount`
  event after the pitches the scorer saw. On a raw line it is an empty
  pitches field with the count (the absent class): after recorded
  `B B`, the line `32,,S8` writes the observed 3-2 and the single.

Real Retrosheet files with short fields and no `U` are handled later by
a named import quirk (section 15), never by the count check.

The count at the checkpoint is computed as a set of possible counts.
The line's last pitch, written L, is the last pitch item of the whole
shape S, which holds R and then the continuation. L may be in the
continuation, or it may be the last pitch of R when the continuation
holds no pitch: the guided pad recorded every pitch, and the scorer
commits the plate appearance with a line that repeats them. Write C0
for the set holding the count after `recorded`: 0-0 when nothing is
recorded, or every count from 0-0 to 3-2 when the recorded count is
`unknown`.

- Checkpoint after the last pitch item (a runner play, `NP`). Start
  from C0 and pass over every item of the continuation. When the
  continuation holds no pitch, as when L is the last pitch of R or S
  holds no pitch, the set is C0.
- Checkpoint before L (a batter play), L in the continuation. Start
  from C0 and pass over the continuation's items up to, but not
  including, L.
- Checkpoint before L, L the last pitch of R. Start from, and stop at,
  the set holding the count in the replay state just before the event
  that holds L, or every count from 0-0 to 3-2 when that count is
  `unknown`. Any items of R after L are pickoff throws and runner-play
  markers, which do not change the count. An `observedCount` before L
  is part of that state.
- Checkpoint before L, S with no pitch. The set is C0.
- Checkpoint at a signaled walk's award: the last part of this section.

In the pass, a known pitch maps each count by the table of section 8.3. A
`U` maps each count to three: one more ball, one more strike, and a foul
(one more strike below two strikes, else none). Counts with four balls
or three strikes are dropped. The set has at most twelve counts, so the
check is a small reachability pass.

| Class | Count field | Check | Accepted | Refused |
| --- | --- | --- | --- | --- |
| complete | given | the field must be in the set; else `PitchesShortOfCount { stated, derived }` when more pitches could reach it, and `CountMismatch { stated, derived }` otherwise (above). When the starting count is known, the set has one count, so this is equality | `31,BBBCX` (3-1). `30,BBBB,W` after recorded `B B B B`: L is the recorded fourth ball, the count before it is 3-0, and the act writes only the batter play. `30,BBBB,W` after recorded `B B`: the continuation is `B B`, L is its second ball, and the pass from 2-0 over one ball gives 3-0. `10,I.,PB.2-3;1-2`, section 13.1's passed ball typed as a raw line: a runner play, so the checkpoint is after `I`, and the pass from 0-0 over the one intentional ball gives 1-0. `21,BCB,NP` after recorded `B C`: checkpoint after the continuation's `B`, 2-1 | `31,BBCX`: `PitchesShortOfCount`, derived 2-1. `31,X`: `PitchesShortOfCount`, derived 0-0. `21,BBBCX`: `CountMismatch`, derived 3-1. `40,BBBB,W` after recorded `B B B B`: `CountMismatch`, derived 3-0, since 4-0 cannot stand at a checkpoint. `00,I.,PB.2-3;1-2`: `CountMismatch`, derived 1-0, since the checkpoint is after the intentional ball |
| complete | `??` | none; the count is derived | `??,BBBCX` | none for the count; the test asserts neither `CountMismatch` nor `PitchesShortOfCount` for any complete field |
| partial | given | the field must be in the set; else `CountMismatch { stated, derived: the set }`. An `observedCount` with the field goes at the checkpoint, so later counts are known | `21,BUCX`: after `B` the set is 1-0, after `U` it is 2-0 and 1-1, after `C` it is 2-1 and 1-2. `02,CCUX`: after `C C` the set is 0-2; the `U` gives 1-2 by a ball, 0-3 by a strike, which is dropped, and 0-2 by a foul, so the set is 1-2 and 0-2 | `30,BUCX`: 3-0 is not in the set |
| partial | `??` | none; the count is `unknown` from the first `U` | `??,BUCX` | none for the count |
| absent | given | two cases, tried in this order. (a) Only for a batter play, whose checkpoint is before L: R has a last pitch, the field equals the count before it, and that pitch ends the plate appearance the way the line's event says: a pitch that makes the fourth ball for `W` or a pitched `IW`, one that makes the third strike for `K`, `HP` (hit batter) for `HP`, and an in-play pitch (in play, in play on a pitchout) for a ball put in play (an out in the field, a hit, an error, a fielder's choice). Then the line says its play happened on that recorded pitch, so the act writes no `observedCount`, and the replayed count is left as it is. Catcher's interference after an in-play pitch takes case (a) as a ball put in play does (owner, 2026-12-18). Any other event (a foul-fly error, a signaled walk) never takes case (a). (b) Otherwise the field must be reachable from the count after `recorded` with unknown pitches: no fewer balls, no fewer strikes, and fewer than four balls and three strikes. With nothing recorded, every count is reachable. With no pitch item, every checkpoint reads the count after `recorded`, so this one test serves every kind of line. The act writes an `observedCount` with the field at the checkpoint (before the batter play or runner play, or as the only event of an `NP` line), unless the field equals the count after `recorded` | `31,` with nothing recorded: case (b), writes the observed 3-1 and the play. `21,,WP.1-2` after recorded `BBC` (2-1): a runner play, case (b), the field equals the count after `recorded`, so the act writes only the wild pitch. `31,` after recorded `BBC` (2-1): case (b), writes the observed 3-1 and the play. `30,,W` after recorded `B B B B`: case (a), since 3-0 is the count before the recorded fourth ball; the act writes only `batterPlay walk`, and replay applies the walk at 4-0 with no flag. `11,,S8` after recorded `B C X`: case (a), since the recorded `X` is in play and 1-1 is the count before it; the act writes only the single | `10,` after recorded `BBC` (2-1): balls cannot go down, `CountMismatch`. `00,,S8` after recorded `B`: case (a) does not apply, since the recorded `B` is a ball and not in play; case (b) refuses it, since 0-0 is not reachable from 1-0, `CountMismatch { stated: 0-0, derived: 1-0 }` |
| absent | `??` | none; unrecorded pitches (section 8.3) | `??,` | none for the count |

In the table `recorded` is empty unless the row says otherwise, so the
whole field is the continuation.

A signaled intentional walk on a raw line. Retrosheet's `V` is "a ball
called for a mound visit, or an automatic ball on an intentional walk or
a pitch timer violation" [RN: The pitches field of the play record]. A
line whose event is `IW` and whose continuation ends with a run of `V`,
the event coming right after the run, is read as a signaled walk
(section 7.5) when the count field is given. Every `V` of that run is
the award and writes no event, and the run fills the balls to four: let
b be the balls before the run; the run must be 4 - b long. The count
field is the count before the last `V`, three balls and the strikes at
the award, and must equal it. A run of another length, or a count that
differs, is `CountMismatch`. The act writes the pitches of the
continuation before the run, then `batterPlay intentionalWalkSignaled`.
This is how the real files write it: on all 3,126 such lines of 2010 to
2023 the run fills the balls to four and the count field has three
balls (`30,VVVV,IW`, `30,.BBBV,IW`). The design first read the count at
the award and let `V`s before the award be thrown; the files settle it
the other way (owner, 2026-12-18, T09c). A thrown automatic ball just
before the award cannot be told from an awarded one on such a line, so
export writes a thrown one on an `NP` line first, and the `.` that marks
that line ends the run. Examples:

- After recorded `B C` (1-1), `31,BCVVV,IW`: three `V`s are the award,
  and the act writes only the signaled walk. Replay applies it at 1-1,
  and the plate appearance closes (section 13.1).
- After recorded `V` and an `NP` line, `30,V.VVV,IW`: the `.` ends the
  recorded part, and the three `V`s after it are the award.
- After recorded `B C`, `31,BCVV,IW`: the run is shorter than three,
  `CountMismatch`.

With count `??`, the design refuses the line,
`IntentionalWalkSignalUnreadable { stated: S }`, and the core does not
guess. A line with event `IW` whose last pitch is not a `V` is a
pitched intentional walk, as in box 4's `I.III` (section 13.1).

### 8.9 Facts for later credit

The first core credits nothing (ruling 7). Ruling R13 reads ruling 7 as
"keep the facts derivable": the ledger stores what the scorer asserted,
and replay works out the rest. These facts and references let a later
tranche charge pitchers and catchers:

| Case | Rule | What the later tranche reads |
| --- | --- | --- |
| Runner who reached, and his responsible pitcher and catcher | Chadwick item 3 | `bases[*].reachedOn`, `pitcher`, `catcher` in each replayed state; the substitutions in game order that put each pitcher and catcher in the game |
| Runs by runners on base when a relief pitcher enters, and a runner who reached on a fielder's choice that put out a runner left by a preceding pitcher, which substitutes for that runner | OBR rule 9.16(g) | the play's `result` (fielder's choice) and `runners` outcomes, which say which runner was put out; the state before the play, which says whose runner that was |
| Pitching change in the middle of a count: a walk from a count that favored the batter at the change is charged to the preceding pitcher | OBR rule 9.16(h) | `plateAppearance.pitchers`: each pitcher with the count when he entered (section 13.5) |
| Batter replaced with two strikes: a strikeout completed by the substitute is charged to the first batter | OBR rule 9.15(b) | `plateAppearance.batters`: each batter with the count when he entered |
| Runner placed by the extra-inning rule; for earned runs he is treated as having reached on an error, with no error charged | OBR rule 7.01(b)(2), and 7.01(b)(2)(C) for earned runs under rule 9.16 | `reachedOn = placed`, and the pitcher at the start of the half (section 13.6) |
| Scorer's explicit override | Retrosheet `presadj` [RN: Other records] | the `responsibilityOverride` event, stored because it is an assertion |
| Earned and unearned runs as the scorer marked them | OBR rule 9.16 | `runMark` (`UR`, `TUR`) on each outcome |
| Runs that crossed but did not count | OBR rule 5.08(a); not in ruling R17 | `home` outcomes with `order`, and the third out's kind derived from them (section 7.6) |

The task named rules 9.16(g) and 9.15(a) for the middle-of-a-count
cases. Ruling R17 corrects that to 9.16(h) for the walk and 9.15(b) for
the batter, and keeps 9.16(g) for runners on base when a reliever enters
and the fielder's-choice substitution of runners.

What the promise of "no format change" covers. Any credit rule
computable from what the ledger holds. The ledger holds the events in
game order and the play records with everything in them: fielders,
credits, destinations, `order`, and the scorer's marks. It also holds
the pitches and the substitutions. The rules this covers:

- fielding credit and hits, under OBR rule 9.02 (not in ruling R17);
- RBI with their `(RBI)` and `(NR)` marks, under rule 9.04 (not in
  ruling R17);
- left on base;
- the responsible pitcher for each run, under rules 9.16(g) and 9.16(h);
- the placed runner's earned-run treatment, under rule 7.01(b)(2)(C);
- the strikeout charge of rule 9.15(b).

What it does not cover. A credit rule that depends on a judgment of the
official scorer that the play syntax does not record. One example is
the choice of the winning pitcher when the starter does not qualify
(OBR rule 9.17; not in ruling R17). Another is the reconstruction of an
inning for earned runs beyond the `UR` and `TUR` marks (rule 9.16(a);
not in ruling R17). Adding such a judgment needs a new event kind,
which is a new format version (section 5.6).

### 8.10 Decide functions

Features also decides what each act writes. All are pure:

```ts
// sketch: src/features/decide.ts
export interface Decided { readonly entry: GameEntry; readonly replay: Replay }
export const decideStart: (device: DeviceId, setup: GameSetup)
  => Result.Result<Decided, IllegalLineup>
export const decideRecord: (entries: Iterable<GameEntry>, device: DeviceId, intent: RecordIntent)
  => Result.Result<Decided, ActRefusal>   // append, insert before, insert after
export const decideCorrect: (entries: Iterable<GameEntry>, device: DeviceId, named: EntryId, replacement: Content)
  => Result.Result<Decided, ActRefusal>
export const decideRetract: (entries: Iterable<GameEntry>, device: DeviceId, named: EntryId)
  => Result.Result<Decided, ActRefusal>
export const decideUndo: (entries: Iterable<GameEntry>, device: DeviceId)
  => Result.Result<Decided, ActRefusal>
// sketch: src/features/receive.ts (T07a)
export const receive: (local: Iterable<GameEntry>, received: Iterable<GameEntry>)
  => Result.Result<Game, ReceiveRefusal>
```

`receive` joins a ledger from another device with the one held here (T07a).
It gives the folded game of both, whose `entries` are what to store, or the
first of these refusals, each with the fold's whole diagnostic where it has
one: `ReceivedDoesNotFold { refusals }`; then, when the local ledger is empty,
the received game; `LocalDoesNotFold { refusals }`; `DifferentGames { local,
received }`, two `GameId`s; and `LedgersDoNotJoin { refusals }`, usually a
fork, which section 16 leaves to the app. An older copy, or the same copy
again, is not a refusal. Each collection is read at most once, the received
one first. `decideStart` takes the game's identifier after the device.

T06c built these, apart from `receive` (T07a) and the raw line. The owner approved
four changes to the first design on 2026-12-17:

- A decide function returns the entry with the replay of the game that holds
  it. The function needs that replay for its own checks, and an editor shows
  from it what an act would do, a play it breaks included, before the scorer
  commits.
- `decideStart` writes the first entry of a game, with counter 1 and no
  parent.
- A correction of an entry after the first refused event is refused as
  `RecordAfterError`, like a new record there, since nothing says whether its
  events are legal. The scorer can always correct the refused event, insert
  before it, retract or undo.
- An act that names an entry the ledger lacks is `EntryNotInLedger { named }`.

An act answers for its own events only. If the step refuses one of them at its
place, nothing is written. If the act makes a later event impossible, it is
accepted and replay flags that event (ruling 10). A correction of the setup is
refused only as `IllegalLineup`, whatever it does to later events. A retraction
and an undo have no events of their own, so no inconsistency refuses them.

`decideCorrect` takes the subject or any correction of it, and the stored target
is the version in force. Both the entry named and its subject must be in force.
Otherwise it is `CorrectionOfRetracted`, whose `target` is the entry named if
that one is out of force, and the subject if not.

When an act breaks several rules, the first of these is reported:
`LedgerDoesNotFold`, `CounterExhausted`, `EntryNotInLedger`, the refusals of the
fold in the order of section 6.9, `RecordAfterSetupRefused` or `IllegalLineup`,
then the act's own events.

Each new entry takes `parents` = the one head and `counter` = the
highest counter in the ledger plus one (section 5.1). Counters are safe
integers, so an act on a ledger that holds the largest one is refused as
`CounterExhausted { highest }`. The raw line below is T08's, and so is how an
act that writes nothing is returned. `RecordIntent`
holds either the events the guided pad built or a raw line, with its
place. For a raw line, `decideRecord` runs `lineContext` and `checkLine`
itself (section 8.8), so the raw editor and the file import (section
8.11) take one path, where neither handles the checked event list.
`decideRecord` returns none, and nothing is written, exactly when the
intent is a raw line whose `checkLine` result is empty (ruling TR6,
section 8.8); every other success is one `record` entry. The guided pad
puts the batter it shows at the place, the expected batter there when
the act is written, into each batter play it builds as its asserted
`batter` (section 7.5). For an insert
before X, `decideRecord` folds the ledger, walks the game order with
retracted entries in place, and stores as anchor the entry just before
X, or the setup when X is first (section 6.7; ruling R20). A change
inside a multi-event entry goes through `decideCorrect` with the
entry's full new event list (ruling R31); `RecordIntent` has no case
for a place inside an entry. `ActRefusal` is
the union of `LedgerDoesNotFold { refusals }` (no act may be added; `refusals`
is the fold's whole list), `CounterExhausted`, `EntryNotInLedger`,
`CorrectionOfRetracted`, `RetractionOfRetracted`, `ReplacementKindMismatch`,
`AnchorNotEvent`,
`TargetKindMismatch` (a retraction of the setup, for example),
`NothingToUndo`, `RecordAfterError` and `RecordAfterSetupRefused` (section
8.8; a `record` act, or a correction of one, in a game whose setup `start`
refuses), `IllegalLineup`
(a setup or a setup correction that `start` refuses), the line refusals of
section 8.8 for an act entered as a raw line, and the step's
inconsistency for an act whose own events are refused at their place.

One more pure function serves export (section 11.5):

```ts
// sketch: src/features/export.ts
export const projectForExport: (game: EffectiveGame, replay: Replay)
  => Result.Result<ExportResult, ExportRefusal>   // complete or incomplete, section 11.5
```

The export tranche adds any further input its own check needs
(section 15).

### 8.11 Importing a Retrosheet file, and normalizing a stated play

Ruling R8 splits import in two. Format decodes text into Domain values
and checks syntax. Features makes every decision that needs game state.
The same Features functions serve a pasted file and a raw line, so the
two cannot drift apart.

What crosses from Format to Features. Both are Domain types in
`src/domain/raw-line.ts`, so Format can build them and Features can read
them:

```ts
// sketch: src/domain/raw-line.ts
export interface DecodedEventFile {
  readonly setup: GameSetup                      // from the info and start records (section 11.2)
  readonly setupLine: number                     // the file line of the first start record
  readonly records: ReadonlyArray<DecodedRecord> // every record after the start records, in file order
}

export type DecodedRecord = { readonly line: number } & (
  | { readonly _tag: typeof DecodedRecordKind.enums.PlayLine; readonly play: RawPlayLine }          // play, NP included
  | { readonly _tag: typeof DecodedRecordKind.enums.GameEvent; readonly event: GameEvent }          // sub, presadj, com, ladj
  | { readonly _tag: typeof DecodedRecordKind.enums.StatedPlacedRunner; readonly player: PlayerId; readonly base: Base } // radj; PlayerId from src/domain/players.ts, the type the lineups use, and a Base value
)
```

- A raw line typed in the raw editor crosses as one `RawPlayLine`
  (section 8.8).
- A pasted file crosses as one `DecodedEventFile`. Its `play` lines are
  the same `RawPlayLine` values a typed line gives. A `sub`, `presadj`
  or `com` record becomes the `GameEvent` it encodes, which needs no
  state to decode. A `ladj` record becomes the reserved
  `battingOrderAdjustment` event, so that Features, and not Format,
  refuses it by name. A `radj` record is kept as a stated fact, never as
  an event, because replay places that runner (ruling R13).
- `line` is the record's line in the file, so every refusal can name it.

The Features entry points:

```ts
// sketch: src/features/line.ts
export const normalizePlay: (state: GameState, stated: StatedPlay, line: RawPlayLine)
  => Result.Result<BatterPlay | RunnerPlay, PlayOrderNotDerivable>  // field rawLine, since the tagged-error gate refuses `line` (T09b)

// sketch: src/features/import.ts
export const importEventFile: (file: DecodedEventFile, device: DeviceId)
  => Result.Result<Ledger, ImportRefusal>  // ImportRefusal = { line, refusal }
```

The `Ledger` an import returns holds the setup entry and zero or more
`record` entries (ruling TR6). A file with no `play` record, or whose
only records are `NP` lines that add no event (section 8.8), imports as the setup
alone, and that is a success. (A `radj` line also writes nothing, but
one that matches needs an extra half-inning, which only a game with
records reaches.)

`normalizePlay` makes the state-dependent decisions for one play. It
reads the outs before the play, the bases and who is forced, and the
defaults of section 7.7 for the outcomes the line leaves unstated. The
defaults are worked out to find the play's outs and crossings and are
not written (ruling R13). `StatedPlay` has no batter (section 8.8), so
a batter play it returns takes its required `batter` from `line`, the
raw line's stated batter, and from nowhere else (section 7.5). Then:

- A play that does not make the third out of the half, or makes it with
  no crossing of the plate, needs no `order` (section 7.6; ruling TR7).
  It comes back as stated, with no `order` and with `forceRemovedAtOut`
  false on every outcome. A runner the line does not list gets no
  outcome (ruling TR8).
- A third-out play with a crossing gets its `order` and
  `forceRemovedAtOut` from `listed` and the state, by the rules of
  section 11.2's `order` and `forceRemovedAtOut` rows. When those rules
  leave the third out's kind open, the result is `PlayOrderNotDerivable
  { line }`, and nothing is guessed. Section 7.6 requires an `order` on
  every out and crossing of such a play. The outs and crossings it
  orders are those of `listed`: the outs the event field writes,
  including the batter's out that its result states (the `63` of a
  ground out, the `K` of a strikeout), and the listed advances. So
  `normalizePlay` writes each of them out as an outcome with its
  `order`, including the batter's out at first on a `63`, which the
  line's advances leave out. Each is stated because the order names it
  (ruling TR4, section 7.5), and the step checks it from then on as any
  stated outcome. A runner the line does not list gets no outcome and
  no `order`, and his default is recomputed on every replay (ruling
  TR8). If the resolved play gives such a runner a crossing (an award's
  default on a third-out play), the line cannot place that crossing in
  the order, and the result is `PlayOrderNotDerivable { rawLine }`: import
  never records a crossing the line does not state.

`checkLine` calls `normalizePlay` as its step 5 (section 8.8). So a
typed raw line and a line of a pasted file get the same decision.

`importEventFile` builds a new ledger for the file's game, written on
`device` through the decide functions of section 8.10, in file order:

1. The setup entry is formed from `file.setup`, and `start` checks it
   as an `EffectiveSetup` whose `entry` and `version` are both that
   entry's identifier (section 8.2). A refusal is `IllegalLineup` with
   that identifier as `setup` and `version`, reported with `setupLine`,
   and the import stops.
2. Each record, against the ledger so far and its replay:
   - `playLine`: `decideRecord` with a raw-line `RecordIntent` holding
     the line, at the end of the game. This is the path a typed raw line
     takes (section 8.10): `decideRecord` runs `lineContext` and
     `checkLine` itself, so the import never handles the checked event
     list. When `checkLine` returns an empty list, as for an `NP` line whose
     pitches field and count field add nothing (section 8.8), `decideRecord` returns none, nothing is
     written, and the import goes on (ruling TR6). Otherwise it returns
     the one `record` entry, and the import appends it.
   - `gameEvent`: `decideRecord` appends the event. The step checks a
     substitution as it would one from the guided pad, and a
     `battingOrderAdjustment` is `BattingOutOfTurnNotSupported`.
   - `statedPlacedRunner`: the radj check. The state after the last
     applied row must be at the start of a half-inning from the tenth
     on, with its placed runner on second (section 8.5), and the stated
     player and base must equal them. When the placed runner is the pitcher
     and the stated player is the one before him, the import writes a
     `placedRunner` event (T06b). Otherwise the refusal is
     `PlacedRunnerMismatch { stated, derived }`, where `derived` is none
     when the state has no placed runner. Nothing is written for a
     `radj` line that matches.
3. The first refusal stops the import. The result is `ImportRefusal {
   line, refusal }`, and no ledger is returned, so a file is imported
   whole or not at all. `refusal` is any of `IllegalLineup`, the line
   refusals of section 8.8, `PlayOrderNotDerivable`,
   `PlacedRunnerMismatch`, `BattingOutOfTurnNotSupported`, or the step's
   inconsistency for the events of that record.

The import writes an outcome only when the line lists it or the play's
`order` names it, and such an outcome is stated, with no marker that an
import wrote it (ruling TR4). It never writes any other default, and
writes a placed runner only for the team's choice of section 8.5. If a later correction
upstream makes an imported stated outcome impossible, the step refuses
that play at its own reference, as for any stated outcome (section
13.4, fourth case). The ledger the import returns replays to the file's
game, and the scorer can go on scoring from its last entry.

### 8.12 The rows of the linear scorecard

`scorecard(game)` in `src/features/scorecard.ts` replays an effective game and
groups its events into half headings, rows and notes. It always returns a card, even
when replay refuses an event or the setup. The rules are in
`2026-12-27-scorecard-rows-design.md`, approved by the owner on 2026-12-27 and built by
S01. The outs, the scores and the refusals are replay's own.

The build settled four points that the design leaves open:

- When the setup is refused, the state is unknown from the first event, and no event is
  the refused one. Rules 1 to 3 place each event by its kind, and rules 8 and 9 do the
  rest.
- A comment inside a row makes its own line, which takes the pitches held so far. The
  design's claim C7, that a comment changes nothing else, holds once those pitches
  are put back in front of the next line's.
- When a starting card gives one identifier two names, the batting order's name wins
  over the fielders' (owner, 2026-12-27). A substitution's name wins over both.
- The card has every name in force, one from a substitution after a refusal included.

### 8.13 The table of likely results

For a play button, the occupied bases, the outs and the fielders clicked, the table lists where
the batter and runners ended in real games, most frequent first. The rules are in
`2026-12-27-click-entry-design.md`, approved by the owner on 2026-12-27, and in S02's
task, which built it. `assets/likely-results.txt` is the file. `bun run chadwick:likely` makes
it from the real games, `src/format/likely-results/` reads and writes it, and
`likelyRowAt` in `src/domain/likely-results.ts` finds a row. `choicesFor` reads the table
(section 8.15). It falls back to a broader row, and the step checks each entry.

### 8.14 The play that a click makes

`playFor` in `src/features/click-play.ts` takes the state, a play button with the fielders clicked, where
everyone ended, and the scorer's answers so far. It gives one of five results, in this order: the entry does not fit, the
step's refusal, the facts still missing, the question about a force, or the event. The rules are in
`2026-12-27-click-entry-design.md` and in S03a's task, which built it. While a fact is missing, the
step is tried with the pitcher standing in, so an illegal entry is refused before anyone is asked. The
stand-in is never in a result.

`ClickButton` adds nine buttons to the 19 that have rows in the table. `usualEntry` in
`src/features/click-usual.ts` says where everyone ends on each of the nine, from the step's own
defaults and awards.

`actFor` in `src/features/click-act.ts` takes what `playFor` takes and gives one or two events. If the at-bat has a
recorded pitch and no result is pending, it puts an `X` before a play that needs a ball in play. After ball four or strike
three, that `X` needs the umpire's count, so `actFor` asks for it once nothing else is missing (S04a). If the
step refuses a walk or a strikeout because the count falls short, it offers two fixes: the scorer missed a pitch,
or the umpire lost count. The first adds an unknown pitch, and the second gives the play its mark
(section 7.10). The second event's reference has `item` one higher than the first's.

### 8.15 The list for a click and the state of each button

`choicesFor` in `src/features/click-choices.ts` takes the table, the state and a click, and gives the
entries to offer, best first. Each comes with what `actFor` gives for it before the scorer answers anything. `buttonsAt` in
`src/features/click-buttons.ts` gives all 28 buttons in the order of the design's table. Each is ready or has the reason
that it is not, and the result says which group the scorer probably wants. The rules are in
`2026-12-27-click-entry-design.md` and in S03c's task, which built both. Neither has a caller until the screens
come. Both rely on two facts about the shipped table, which `test/features/click-shipped-choices.test.ts` checks: every
ball-in-play button has the rows it needs, and with nobody on the first entry is the usual result, except after an error.

### 8.16 The events of a typed pitch

`pitchActFor` in `src/features/pitch-act.ts` takes the state, a pitch as typed and the umpire's count, if the scorer gave
one. It gives the step's refusal, a question, or the events: the pitch, and after it the walk, strikeout or hit by pitch that it
settles. An editor records the events as one act, so one undo takes back both. The question comes when the at-bat went on after ball four or
strike three. It offers the count from before that ball or strike, and the pitch then gets its mark (section 7.10). `resultOf`, in the
same file, gives the result alone, from the pending result after the pitch (section 8.3). The rules are in
`2026-12-27-click-entry-design.md` and in S04a's task, which built both. Neither has a caller until the screens come.

### 8.17 A runner play on the pitch of a result

`playOnPitch` in `src/features/on-pitch-play.ts` takes a recorded strikeout or walk, a runner button if there is one, and where everyone ended. It gives one
batter play with the button's parts in `alongside` (section 7.5), or what `playFor` gives when it cannot. `onPitchChoices` in
`src/features/on-pitch-choices.ts` lists the likely entries, best first, and `startingEntry` gives the one to begin from by hand. Each entry says where the
batter ended. An entry that leaves the same situation as the result alone is not listed; `sameSituation` in `src/domain/situation.ts` compares the two.
`runnerButtonsAfter` in `src/features/runner-buttons-after.ts` says which runner buttons are ready on that pitch and which in the next at-bat. The rules are in
`2026-12-27-click-entry-design.md` and in S04b's task, which built all of it. Nothing calls it until S04c and the screens come.

### 8.18 The events that an act moves to another batter

`movedBy` in `src/features/moved-by.ts` takes a ledger and a decision made from it, before the new entry is stored. It lists each pitch, pickoff throw, runner play and observed count
that would have another batter than the last one it was known to have. That batter comes from the newest earlier ledger whose replay applied the event, so a move that takes two acts is
listed too. `replaceAtBatEnd` in `src/features/replace-at-bat-end.ts` replaces an older act that ended an at-bat. Comments may follow its last event. That event completes the at-bat, or
it is a runner play or a dropped foul fly on which a runner makes the third out (S04d). No earlier event completes an at-bat, and the half does not end before the last one. Otherwise it
fails with `AtBatLeftUnfinished`. A play that completes nothing does not qualify when the winning run ends the game on it. `completesAtBat` in `src/domain/plays.ts` is the one rule for what completes an at-bat. The rules are in
`2026-12-27-click-entry-design.md` and in the tasks of S04c and S04d. Nothing calls the two functions until the screens come.

### 8.19 The menu on a strikeout, a walk or a hit batter

`resultIn` in `src/features/recorded-result.ts` finds the result in a named act, and `latestResult` finds it only while nothing but comments follows it in the game. Neither stores anything.
`src/features/result-menu.ts` says what the scorer can do with it: `choicesOn` lists the menu, `asksOnPitch` says whether a runner play may belong to the same pitch, and `onPitchOffer`
says what a runner button opens there. Each choice is one act. `mistypedLastPitch`, `atBatWentOn` and `keptAtPlate` are in `src/features/result-pitches.ts`; `changeResult` and `joinOnPitch`
are in `src/features/change-result.ts`. Each reads the ledger itself, corrects the version in force, and retracts the record when no event is left. It fails with `ResultNotLatest` when
something else has followed, and with `ChoiceNotOffered` when the result does not have the choice. The rules are in `2026-12-27-click-entry-design.md` and in S04d's task. Nothing calls
them until the screens come.

## 9. Closed vocabularies

Each is a `Schema.Enum` in Domain (owner, 2026-12-16; built by V01). The
schema is the definition: a member is `Base.enums.First`, the type is
`Base`, and an order comes from the order the members are written in, by
`memberOrder` in `src/domain/vocabulary.ts`. It is registered in
`vocabularies` in `eslint.config.js` when it lands (AGENTS.md, "Closed
vocabularies").
Values are words. No Domain vocabulary uses a Retrosheet letter as a
value, because the lint bans a vocabulary's values as string literals
everywhere else, and the Retrosheet decoder must be free to write `"B"`
and `"S"` as its own constants.

| Constant | Module | Values |
| --- | --- | --- |
| `EntryKind` | `src/domain/ledger.ts` | setup, record, correct, retract |
| `RetractionCause` | `src/domain/ledger.ts` | scorer, undo |
| `GameEventKind` | `src/domain/events.ts` | pitch, pickoffThrow, runnerPlay, batterPlay, substitution, observedCount, responsibilityOverride, gameCalled, placedRunner, comment, battingOrderAdjustment |
| `Team` | `src/domain/game.ts` | visitingTeam, homeTeam |
| `Half` | `src/domain/game.ts` | top, bottom |
| `Base` | `src/domain/bases.ts` | first, second, third |
| `PlateBase` | `src/domain/bases.ts` | `Base`'s three values, by reference, and homePlate (where an out can be made) |
| `RunnerOrigin` | `src/domain/bases.ts` | batter, and `Base`'s three values, by reference |
| `DestinationKind` | `src/domain/bases.ts` | reached, home, out |
| `ThirdOutKind` | `src/domain/plays.ts` | batterBeforeFirst, force, timePlay (derived by the step, section 7.6; a vocabulary because replay rows and diagnostics report it) |
| `FieldingPosition` | `src/domain/positions.ts` | pitcher, catcher, firstBase, secondBase, thirdBase, shortstop, leftField, centerField, rightField |
| `SubstitutionRoleTag` | `src/domain/positions.ts` | fielder, designatedHitter, pinchHitter, pinchRunner |
| `DesignatedHitterStatus` | `src/domain/designated-hitter.ts` | notUsed, active, ended (section 7.8) |
| `IllegalLineupReason` | `src/domain/game.ts` | duplicateBatter, battersAreNotFielders, designatedHitterFields, pitcherBats, battingAndFieldingDiffer (section 7.8) |
| `PitchSequenceItemKind` | `src/domain/raw-line.ts` | pitchItem, pickoffThrowItem, runnerPlayMarker (section 8.8) |
| `DecodedRecordKind` | `src/domain/raw-line.ts` | playLine, gameEvent, statedPlacedRunner (section 8.11) |
| `ExportResultKind` | `src/domain/export.ts` | exportComplete, exportIncomplete (section 11.5) |
| `LeftOutReason` | `src/domain/export.ts` | reimportRefused, reimportStateDiffers, notInSubset (section 11.5) |
| `PitchOutcome` | `src/domain/pitch.ts` | ball, calledStrike, swingingStrike, foul, foulTip, foulBunt, missedBunt, foulTipOnBunt, inPlay, hitBatter, intentionalBall, pitchout, swingingOnPitchout, foulOnPitchout, inPlayOnPitchout, automaticStrike, automaticBall, strikeOfUnknownType, unknown, noPitch |
| `CountEffect` | `src/domain/pitch.ts` | addBall, addStrike, addStrikeBeforeTwo, noEffect, putsBallInPlay, hitsBatter, makesCountUnknown |
| `PendingResult` | `src/domain/pitch.ts` | open, fourthBall, thirdStrike, ballInPlay, pitchHitBatter (section 8.3) |
| `RunnerPlayKind` | `src/domain/plays.ts` | balk, caughtStealing, defensiveIndifference, otherAdvance, passedBall, wildPitch, pickoff, pickoffCaughtStealing, stolenBase |
| `RunnerPlayTiming` | `src/domain/plays.ts` | onPitch, betweenPitches |
| `BatterResult` | `src/domain/plays.ts` | fieldedOut, strikeout, single, double, triple, homeRun, groundRuleDouble, walk, intentionalWalk, intentionalWalkSignaled, hitByPitch, reachedOnError, fieldersChoice, catchersInterference, foulFlyError |
| `BattedBallType` | `src/domain/plays.ts` | ground, line, pop, fly, groundBunt, popBunt, lineBunt |
| `PlayMark` | `src/domain/plays.ts` | forceOut, doublePlay, groundedIntoDoublePlay, linedIntoDoublePlay, triplePlay, sacrificeFly, sacrificeHit, interference, obstruction, insideTheParkHomeRun, throw |
| `RunMark` | `src/domain/plays.ts` | unearned, teamUnearned |
| `RbiMark` | `src/domain/plays.ts` | credited, denied |
| `RulesProfile` | `src/domain/game.ts` | mlbRegularSeason |
| `GameEndReason` | `src/domain/game-status.ts` | regulation, walkOff, called |
| `GameStatusTag` | `src/domain/game-status.ts` | inProgress, gameEnded (section 8.1) |
| `ReachedOnTag` | `src/domain/state.ts` | reachedOnPlay, placedOnBase (section 8.1) |
| `CallReason` | `src/domain/game.ts` | weather, darkness, curfew, other (the scorer's stated reason; the list is a product choice, section 16) |
| `ReplayOutcome` | `src/domain/replay.ts` | applied, refused, afterError |
| `ReplayResult` | `src/domain/replay.ts` | replayed, setupRefused (section 8.7) |
| `RuleDivergence` | `src/domain/divergence.ts` | missedCountWalk, missedCountStrikeout, missedCountContinued, improperReentry (section 7.10) |
| `HandoffProblem` | `src/domain/handoff-problem.ts` | brokenJson, invalidEntry, noncanonicalEntry (section 11.3) |
| `RecordPlace` | `src/domain/decisions.ts` | atEnd, beforeEntry, afterEntry (section 8.10) |
| `CardElementKind` | `src/domain/scorecard.ts` | cardHalf, cardRow, cardNote (section 8.12) |
| `RowEnding` | `src/domain/scorecard.ts` | rowCompleted, rowCutShort, rowOpen, rowUnknown (section 8.12) |
| `CardStanding` | `src/domain/scorecard.ts` | cardApplied, cardRefused, cardUnchecked (section 8.12) |
| `CardChangeKind` | `src/domain/scorecard.ts` | cardEntered, cardMoved (section 8.12) |
| `PlayButton` | `src/domain/likely-results.ts` | one for each button with rows, each ending in `Button`, such as singleButton and stealButton (section 8.13) |
| `ClickButton` | `src/domain/click-button.ts` | the values of `PlayButton`, and walkButton, strikeoutButton, hitByPitchButton, intentionalWalkSignaledButton, homeRunButton, insideTheParkHomeRunButton, groundRuleDoubleButton, catchersInterferenceButton, droppedFoulFlyButton (section 8.14) |
| `ClickButtonGroup` | `src/domain/click-menu.ts` | ballInPlayButtons, runnerButtons, otherButtons (section 8.15) |
| `ClickButtonRefusalKind` | `src/domain/click-menu.ts` | NobodyOnBase (section 8.15) |
| `ShortCountFix` | `src/domain/click-play.ts` | clickMissedPitch, clickUmpireLostCount (section 8.14) |
| `ClickEntryKind` | `src/domain/click-play.ts` | clickTableEntry, clickHandSetEntry (section 8.14) |
| `ClickMisfit` | `src/domain/click-play.ts` | clickBatterPlace, clickRunnerPlaces, clickPartBases, clickDuplicateMainError, clickRepeatedOut, clickUnknownOut, clickMissingOut (section 8.14) |
| `ClickResultKind` | `src/domain/click-play.ts` | clickMisfit, clickRefused, clickShortCount, clickMissingFacts, clickForceQuestion, clickUmpireCountQuestion, clickReady (section 8.14) |
| `PitchActKind` | `src/domain/pitch-act.ts` | pitchActRefused, pitchActUmpireCountQuestion, pitchActReady (section 8.16) |
| `ClickFactKind` | `src/domain/click-play.ts` | clickMainError, clickRunnerError, clickRunnerOut (section 8.14) |

The refusal tags of sections 6.9, 8.6 and 8.8 are a closed vocabulary
too. They are the `_tag` values of tagged error classes, each defined
once where the error is produced (Features), so the class names are the
one definition.

`CountEffect` maps each `PitchOutcome` once, in `src/domain/pitch.ts`,
with a `Record` keyed by the outcomes, so the table in section 8.3 has
one home. `countStateAfter` in `src/features/count.ts` maps each effect and the
count before it to the next count and pending result, with a `Record` keyed by
the effects (T06d). It takes no pending result, because a pitch is refused unless
that is `open`.

One string, one vocabulary (ruling TR5; review `mxmf0wzm-frww07`, N3).
A value with one meaning is defined in one vocabulary, and any other
vocabulary that needs it refers to it there: `PlateBase` and
`RunnerOrigin` are built by spreading `Base.enums` (`{ ...Base.enums,
HomePlate: "homePlate" }`), so `first`, `second` and `third` are written once, in
`Base`, and only `homePlate` and `batter` are registered as their own
names. A value with two meanings has two strings. The audit of this
table found these collisions in the previous draft and renamed them:

| Previous string | Vocabularies | Now |
| --- | --- | --- |
| `home` | `Team`, `PlateBase`, `DestinationKind` | `homeTeam` (and `visitingTeam`) in `Team`; `homePlate` in `PlateBase`; `home`, the crossing, stays in `DestinationKind` |
| `other` | `ThirdOutKind`, `CallReason` | `timePlay` in `ThirdOutKind`; `other` stays in `CallReason` |
| `pitch`, `pickoffThrow` | `GameEventKind`, `PitchSequenceItemKind` | `pitchItem`, `pickoffThrowItem` in `PitchSequenceItemKind` |
| `ball`, `unknown` | `PitchOutcome`, `CountEffect` | `addBall`, `makesCountUnknown`, and the other `CountEffect` values renamed to name an effect |
| `inPlay`, `hitBatter` | `PitchOutcome`, `PendingResult` | `ballInPlay`, `pitchHitBatter` in `PendingResult`; a pending `ballInPlay` also follows an in-play pitchout, so it is not the pitch outcome |
| `first`, `second`, `third` | `Base`, `PlateBase`, `RunnerOrigin` | one meaning, so defined in `Base` and spread into the other two |

The rename matters for the build as well as for reading. The vendored
vocabulary rule lets each vocabulary's module spell its own names and
no other vocabulary's (`.claude/skills/effect-v4/lint/eslint.rules.js`,
"Each vocabulary's module may spell its own names, and no other
vocabulary's"). So two modules whose vocabularies share a string could
not both be written: `src/domain/game.ts` could not spell `Team`'
`home` while `src/domain/bases.ts` registers `home` too. Claim V1 checks
the result.

## 10. Module map

The ledger and fold rows describe the plan. T02 built them with type
parameters for the setup and the event, and split `fold.ts` by
responsibility; `src/features/fold.ts` is still the one entry point.

T04 split the step by responsibility; `src/features/step.ts` is still its
one entry point, and the order of its checks is written there. T05 added
`forces.ts`, `play-order.ts`, `third-out.ts`, `out-checks.ts`,
`batter-awards.ts`, `batter-checks.ts`, `third-strike.ts` and
`start.ts` beside it. The
types of section 8.2 are in `src/domain/resolution.ts` and
`src/domain/state.ts`, and the defaults and awards are in
`src/features/resolve.ts`, `runner-claims.ts` and `awards.ts`.

Checked against `eslint.config.js`: `domain` imports nothing outside
Domain; `features` and `format` import `domain` only; `runtime` imports
`domain`; `program` imports all four; `facade` imports `domain`,
`features`, `format` and `program`.

| Module | Layer | Exports | Imports |
| --- | --- | --- | --- |
| `src/domain/ledger.ts` | Domain | `EntryId`, `DeviceId`, `Counter`, `Entry`, `Act`, `Ledger`, `EntryKind`, `RetractionCause`, the total order on `EntryId` | domain |
| `src/domain/players.ts` | Domain | `PlayerId` (a branded string), `Player` (a `PlayerId` and a name), section 7.8 | domain |
| `src/domain/game.ts` | Domain | `GameId`, `GameSetup`, `Lineup`, `Team`, `Half`, `RulesProfile`, `CallReason` | domain |
| `src/domain/game-status.ts` | Domain | `GameStatus`, `GameStatusTag`, `GameEndReason` | domain |
| `src/domain/bases.ts` | Domain | `Base`, `PlateBase`, `RunnerOrigin`, `Destination`, `DestinationKind` | domain |
| `src/domain/positions.ts` | Domain | `FieldingPosition`, `SubstitutionRoleTag` | domain |
| `src/domain/pitch.ts` | Domain | `Pitch`, `PickoffThrow`, `PitchOutcome`, `CountEffect`, `countEffectOf`, `PendingResult`, `Count` | domain |
| `src/domain/plays.ts` | Domain | `BatterPlay` (the normalized record), `RunnerPlay`, `RunnerOutcome`, `ResolvedPlay`, `ThirdOut` and `Resolution` (what the step works out for a play, section 8.2), their vocabularies | domain |
| `src/domain/events.ts` | Domain | `GameEvent`, `GameEventKind`, `Substitution`, `ObservedCount`, `ResponsibilityOverride`, `GameCalled`, `Comment` | domain |
| `src/domain/effective.ts` | Domain | `EventRef`, `EffectiveGame`, `EffectiveEvent`, `EffectiveSetup` (the fold's output types; `start` takes `EffectiveSetup`, section 8.2) | domain |
| `src/domain/state.ts` | Domain | `GameState`, `RunnerOnBase`, `PlateAppearanceState`, `Applied` (the step's success, section 8.2) | domain |
| `src/domain/replay.ts` | Domain | `ReplayRow<Refusal>`, a row parameterized by the refusal type; `ReplayOf<SetupRefusal, Refusal>`, the replay result with its setup-failure case; `ReplayOutcome`, `ReplayResult` (section 8.7) | domain |
| `src/domain/decisions.ts` | Domain | `RecordPlace`, `RecordIntent`, and the refusals of section 8.10 that need no Features type | domain |
| `src/domain/raw-line.ts` | Domain | `RawPlayLine` (stated context plus decoded content), `StatedPlay`, `PitchSequenceItem`, `PitchSequenceItemKind`, `DecodedEventFile`, `DecodedRecord`, `DecodedRecordKind` (sections 8.8 and 8.11) | domain |
| `src/domain/export-records.ts` | Domain | `ExportRecord` and its members, `ExportRecordKind`, `ExportPlay`, `PitchSequenceItem` (sections 7.10 and 11.5) | domain |
| `src/domain/export.ts` | Domain | `ExportProjection`, `LeftOut`, `ExportResult`, `ExportResultKind`, `LeftOutReason` (section 11.5) | domain |
| `src/domain/scorecard.ts` | Domain | `ScorecardOf<SetupRefusal, Refusal>`, `CardElement` and its parts, and the four vocabularies of the card (section 8.12) | domain |
| `src/features/fold.ts` | Features | `foldLedger`, `LedgerRefusal` and its members | domain |
| `src/features/order.ts` | Features | `gameOrder` (the tree walk of section 6.7) | domain |
| `src/features/force.ts` | Features | `inForce`, `versionInForce`, `undoCandidate` | domain |
| `src/features/count.ts` | Features | `countStateAfter`, `CountState`, `checkStatedCount` | domain |
| `src/features/defaults.ts` | Features | `resolvePlay` (stated outcomes plus defaults) | domain |
| `src/features/step.ts` | Features | `start`, `step`, `Inconsistency` and its members | domain |
| `src/features/replay.ts` | Features | `replay`, `stateAt`, `currentState` and `NoStateAt` with its members (section 8.7), and `Replay`, the concrete result: `ReplayOf<IllegalLineup, Inconsistency>` (section 8.7) | domain |
| `src/features/scorecard.ts` | Features | `scorecard`, `Scorecard`; the facts of one event and the players' names are in `scorecard-facts.ts` (section 8.12) | domain |
| `src/features/line.ts` | Features | `lineContext`, `checkLine`, `normalizePlay`, `LineContext`, `LineRefusal` and its members, `PlayOrderNotDerivable` (section 8.11) | domain |
| `src/features/import.ts` | Features | `importEventFile`, `ImportRefusal` (section 8.11) | domain |
| `src/features/decide.ts` | Features | `decideStart`, `decideRecord`, `decideCorrect`, `decideRetract`, `decideUndo`, `Decided`, `ActRefusal`; its checks are in `decision-checks.ts` | domain |
| `src/features/receive.ts` | Features | `receive`, `ReceiveRefusal` and its four members (section 8.10; T07a) | domain |
| `src/features/export.ts` | Features | `projectForExport`, `ExportRefusal` | domain |
| `src/format/retrosheet/pitches.ts` | Format | decode and encode the pitches field | domain |
| `src/format/retrosheet/event.ts` | Format | decode and encode the event field | domain |
| `src/format/retrosheet/records.ts` | Format | `play`, `start`, `sub`, `radj`, `presadj`, `ladj`, `info`, `com` lines | domain |
| `src/format/retrosheet/file.ts` | Format | `decodeEventFile` (text to `DecodedEventFile`, syntax only), `decodePlayLine` (one line to `RawPlayLine`); the writer, `encodeEventFile(records)`, is in `src/format/retrosheet/` (T09a) | domain |
| `src/domain/likely-results.ts` | Domain | `PlayButton`, `LikelyResults` and its parts, `likelyRowAt` (section 8.13) | domain |
| `src/domain/click-play.ts` | Domain | `PlayClick`, `ClickEntry`, `ClickAnswers`, `ClickResult` and their parts (section 8.14) | domain |
| `src/domain/click-button.ts` | Domain | `ClickButton` (section 8.14) | domain |
| `src/domain/click-menu.ts` | Domain | `ClickChoice`, `ClickButtonMenu` and their parts (section 8.15) | domain |
| `src/features/click-choices.ts` | Features | `choicesFor`; the order is in `click-ranking.ts` (section 8.15) | domain, features |
| `src/features/click-buttons.ts` | Features | `buttonsAt` (section 8.15) | domain, features |
| `src/features/click-act.ts` | Features | `actFor` (section 8.14) | domain, features |
| `src/domain/on-pitch.ts` | Domain | `RunnerButton`, `OnPitchChoice`, `RunnerButtonAfter` (section 8.17) | domain |
| `src/domain/result-menu.ts` | Domain | `ResultChoice`, `RecordedResult`, the offers and the two refusals (section 8.19) | domain |
| `src/features/recorded-result.ts` | Features | `resultIn`, `latestResult`, `completesAppearance` (section 8.19) | domain, features |
| `src/features/result-menu.ts` | Features | `choicesOn`, `asksOnPitch`, `onPitchOffer`, `plainResult` (section 8.19) | domain, features |
| `src/features/result-pitches.ts` | Features | `mistypedLastPitch`, `atBatWentOn`, `keptAtPlate`; the checks they share are in `result-decision.ts`, and the runner play that stays is in `result-runner-play.ts` (section 8.19) | domain, features |
| `src/features/change-result.ts` | Features | `changeResult`, `joinOnPitch` (section 8.19) | domain, features |
| `src/domain/batter-move.ts` | Domain | `BatterMove`, `TrackedBatterEvent` (section 8.18) | domain |
| `src/features/moved-by.ts` | Features | `movedBy`, `movedByWith` (section 8.18) | domain, features |
| `src/features/replace-at-bat-end.ts` | Features | `replaceAtBatEnd` (section 8.18) | domain, features |
| `src/domain/situation.ts` | Domain | `sameSituation` (section 8.17) | domain |
| `src/features/on-pitch-play.ts` | Features | `playOnPitch`; the places are in `on-pitch-places.ts` (section 8.17) | domain, features |
| `src/features/on-pitch-choices.ts` | Features | `onPitchChoices`, `startingEntry` (section 8.17) | domain, features |
| `src/features/runner-buttons-after.ts` | Features | `runnerButtonsAfter` (section 8.17) | domain, features |
| `src/domain/pitch-act.ts` | Domain | `TypedPitch`, `PitchActResult` (section 8.16) | domain |
| `src/features/pitch-act.ts` | Features | `pitchActFor`, `resultOf`; the umpire's count is in `pitch-continuation.ts` (section 8.16) | domain, features |
| `src/features/click-usual.ts` | Features | `usualEntry` (section 8.14) | domain, features |
| `src/features/click-play.ts` | Features | `playFor`; its parts are in the other `click-*.ts` files (section 8.14) | domain, features |
| `src/format/likely-results/index.ts` | Format | `decodeLikelyResults`, `encodeLikelyResults`; the refusals are in `lines.ts` (section 8.13) | domain |
| `src/format/handoff/index.ts` | Format | `encodeLedger`, `decodeLedger`, and the refusals of section 11.3 in `errors.ts` (T07b) | domain |
| `src/domain/scorer-intent.ts` | Domain | `ScorerIntent`, `ScorerIntentKind`, `ScorerAnswerKind` (R02a) | domain |
| `src/features/propose-act.ts` | Features | `proposeAct`, `ScorerAnswer`; a pitch and a click are tried in `scorer-record.ts` (R02a) | domain, features |
| `src/domain/saved-game.ts` | Domain | `OpenGame`, `ListedGameFile`, `SavedKind` and its answers; the refusals are in `game-store-refusals.ts` (R02b) | domain |
| `src/features/save-act.ts` | Features | `savedProposal`, `decideCommit` (R02b) | domain, features |
| `src/features/save-game.ts` | Features | `decideNewGame`, `gameFileName`, `confirmSaved`, `saveRefusal` (R02b) | domain, features |
| `src/features/game-catalog.ts` | Features | `listSavedGames`, `findSavedGame`, `openSavedGame` (R02b) | domain, features |
| `src/features/receive-game.ts` | Features | `decideReceive`; its plan is `ReceivePlan` in `saved-game.ts` (R03a) | domain, features |
| `src/program/receive-game.ts` | Program | `receiveGame` (R03a) | domain, features, format |
| `src/program/game-program.ts` | Program | `makeGameProgram`; the open games and locks are in `game-session.ts`, and the writes in `publish-game.ts` (R02b) | domain, features, format |
| `src/domain/game-files.ts` | Domain | `GameFileName`, `GameFileStore`, `GameFiles`; the errors are in `game-file-errors.ts` (R01) | domain |
| `src/domain/folder-lock.ts` | Domain | `FolderLock`, `LockedFolder` and the three refusals of a start (R01) | domain |
| `src/domain/random-ids.ts` | Domain | `RandomIds`, `RandomIdsUnavailable` (R01) | domain |
| `src/runtime/disk-game-files.ts` | Runtime | `diskGameFilesLayer`, `diskGameFiles`; the steps of a save are in `disk-saves.ts`, over the calls in `file-calls.ts` (R01) | domain |
| `src/runtime/node-files.ts` | Runtime | `nodeFileCalls`; `node-folders.ts` and `node-entry.ts` are beside it (R01) | domain |
| `src/runtime/memory-game-files.ts` | Runtime | `memoryGameFilesLayer` (R01) | domain |
| `src/runtime/folder-lock.ts` | Runtime | `folderLockLayer` (R01) | domain |
| `src/runtime/identifiers.ts` | Runtime | `randomIdsLayer`, `systemBytes`, `randomHex` (R01) | domain |

Each file's Retrosheet letters and keywords sit as constants at the top
of the file that reads them (AGENTS.md, "Closed vocabularies").
`encodeEventFile` takes the `ExportProjection` that Features computed
and the caller passed in, because Format cannot import Features (ruling
C6). The projection's type lives in Domain for that reason. The export
tranche gives it every fact the encoder writes, so the encoder decides
nothing (section 11.5).

Tests go under `test/domain`, `test/features` and `test/format`, so CI
runs them (AGENTS.md, "Commands").

What the outer layers will need from the core (ruling 9), and no more
here:

- Runtime: replacing a game's whole file before the act is
  acknowledged; reading that file; making a random identifier for each
  proposed act. The core
  needs no clock. (Changed on 2026-12-30 and 2026-12-31. This first asked for an append
  of one entry and for an identifier that the device keeps. The reasons
  are in `2026-12-29-keeping-games-design.md`.)
- Program: the wiring of storage to the decide functions, the fold and
  replay.
- Facade: commands (record, insert before, insert after, correct,
  retract, undo, call the game, import Retrosheet, export Retrosheet,
  export a handoff, receive a handoff) and queries (the effective game,
  the replay rows, the state at an event, a raw line's check before
  commit). Drafts of partly typed lines are shell state and never enter
  the ledger (`vision.md`, "The raw editor").

## 11. Format boundary

### 11.1 What the codecs need from Domain

The Retrosheet codec decodes into `GameSetup`, `GameEvent` and its
parts, `RawPlayLine`, `StatedPlay` and `PitchSequenceItem`, and a whole
file into `DecodedEventFile` (section 8.11). It encodes from
`ExportProjection` (section 11.5), with the vocabularies of section 9.
Every import decision in section 11.2 that reads game state (the `radj`
check, the order of outs and crossings on a third-out play,
`forceRemovedAtOut`, and the defaults these read) is made by Features'
`normalizePlay` and `importEventFile` (section 8.11), never by the
codec.
The handoff codec needs `Ledger`, `Entry`, `EntryId`, `GameSetup` and
`Lineup`, and the same event types. Neither codec decides anything about game state.

### 11.2 The Retrosheet subset for the first import and export

| Token or record | Source | Disposition |
| --- | --- | --- |
| `play` with its six fields | [RN: `play`] | import and export |
| count field, `??` | [RN: `play`] | import and export; balls first, from `vision.md`'s `31,BBBCX`. On a runner play the files write the count both ways: of 6,284 runner-play lines in 2023, `cwevent` gives the count before the last pitch for 5,464, after it for 401, both for 404 and neither for 15 (T08a). Import does not check the count on a runner play |
| pitch letters `B C F H I K L M N O P Q R S T U V X Y A` | [RN: The pitches field of the play record] | import and export |
| a run of `V` before `IW`, for an intentional walk awarded with no pitch | [RN: The pitches field of the play record]; [RN: The event field of the play record] | import and export as `intentionalWalkSignaled` (section 8.8): one `V` per ball short of four, with the count before the last `V`, as all 3,126 real lines of 2010 to 2023 write it |
| a pitches field short of its count with no `U` | [RN: `play`] | refused, `PitchesShortOfCount` (ruling R24, section 8.8); a named import quirk later (section 15) |
| markers `+ * . 1 2 3 >` | [RN: The pitches field of the play record] | import and export. A `.` marks an earlier runner play, `NP` line or (from 2019) foul-fly error of the plate appearance, as the real files write it (section 8.8); placement of `>` unverified (section 7.3), settled by the `cwevent` check |
| `! ? #`, hit marks | [RN: The pitches field of the play record] | dropped on import |
| batter events of section 7.5 | [RN: The event field of the play record] | import and export |
| `NP` | [RN: The event field of the play record]; [RN: Other records] | import as a marker: the line's pitches field is matched as a prefix (section 8.8) and its continuation recorded; export as the export tranche decides (section 15). Whether the line after an `NP` repeats the pitches before it is unverified; this design reads it as whole (section 8.8), and a file that writes only the continuation fails by name with `PitchPrefixMismatch` or `CountMismatch` until the `cwevent` check settles it |
| base-running events | [RN: The event field of the play record] | import and export |
| modifiers of section 7.5 | [RN: Play modifiers and explanations] | import and export |
| hit locations such as `78` in `D8/78` | [RN: Play modifiers and explanations] | unverified; kept as text and exported as read, with no check |
| advances, fielder groups, `E` in groups, `(UR)`, `(RBI)`, `(NR)`, `(TUR)`, `(WP)`, `(PB)`, `(SB2)`, `(CS3(15))` | [RN: Event advances] | import and export; export also states the advances a play gives by award or default (section 11.5) |
| `start`, `sub` (position 11 is a pinch hitter, 12 a pinch runner) | [RN: Other records] | import and export |
| 10 for the DH; the batting-slot value for a pitcher not in the order | none | unverified; the importer refuses a record it cannot place until the builder checks the live page |
| `radj` | [RN: Other records] | import checked against the derived runner by `importEventFile` (section 8.11); export written from the replay |
| `presadj` | [RN: Other records] | import and export as `responsibilityOverride`; its field layout is unverified and checked on the live page before the tranche |
| `ladj` | [RN: Other records] | import refused, `BattingOutOfTurnNotSupported` |
| `badj`, `padj` | [RN: Other records] | outside the first subset; import refuses them with a syntax error that gives the record's type |
| `id`, `version`, `info`, `com`, `data` records | none | unverified; the tranche checks the live page, then imports `info` for teams and the DH, `com` as `comment`, and refuses the others by name |
| a crossing that does not count (section 7.6), and `order` | none | Retrosheet has no syntax for `order` in the note. Export writes `-H` only for a run that counts and leaves out a crossing that does not (unverified; the `cwevent` check confirms the run total). Import orders a play only when it makes the third out and has a crossing; any other play imports with no `order` (ruling TR7). On a play it orders, import sets each listed `-H` before the third out, takes the order of outs from the order the event field gives them in (unverified), and refuses `PlayOrderNotDerivable { rawLine }` when that leaves the third out's kind open. A runner the line does not list has no stated outcome and gets no `order` (ruling TR8): his default is recomputed on every replay, and import never records a crossing the line does not state. When the default does not cross, the replayed state is the same whether or not that runner in fact crossed after the third out, since the third out ends the half, clears the bases and leaves the score as it was. When the default does cross (an award on a third-out play), the line cannot place that crossing, and import refuses `PlayOrderNotDerivable { rawLine }` (section 8.11). A play whose line this import refuses, or reads to a different state, is never exported in altered form: under section 11.5's promises it is left out with its reason, and the export is incomplete. The handoff keeps `order` exactly (section 11.3) |
| `forceRemovedAtOut` (section 7.6) | none | Retrosheet has no syntax for it in the note. Import first takes the order of outs from the event field (the row above), then derives each runner's force under section 7.6 from that order with `forceRemovedAtOut` false: a runner is no longer forced once a runner behind him, the batter included, is out earlier in that order. Import sets the field `false`, except when the line lists a `-H` and the third out is, by that derivation, the out of a runner still forced at the moment of it: the listed run then says the force was gone, which only his own touch with no retreat after it can explain, so the kind is open, and the import refuses `PlayOrderNotDerivable { rawLine }` and does not guess (unverified that Retrosheet writes such plays this way). A forced runner whose force the order has already removed is not this case. The batter-runner is treated the same way: when the line lists a `-H` and the third out is the batter's out at first, only a touch of first can explain the run, so the import refuses `PlayOrderNotDerivable { rawLine }` (a line shaped like section 13.9's T1), and with no `-H` listed it imports with the field false (shaped like T0). A line shaped like section 13.9's M1 (batter out at first first, then the runner from first tagged at second for the third out, with the run listed) imports with `forceRemovedAtOut` false: the batter's earlier out ends the force, the third out is `timePlay`, and the listed run counts. A line shaped like section 13.9's R (the retreat) has no run listed, since the run does not count, and imports as F0 does, with the field false. Export writes nothing for it; it shows only in which `-H` are written. So a play whose counted run depends on `forceRemovedAtOut`, such as section 13.9's O and T1, cannot be exported: with the run listed the import refuses it, and without it the score differs. Under section 11.5's promises such a play is left out with its reason, and the export is incomplete. The handoff keeps it exactly (section 11.3) |
| the `gameCalled` event | none | unverified; export writes nothing for it until a record is found on the live page |

Retrosheet's notice goes with any file built from its data (AGENTS.md,
"Prior art and provenance"). Real event files used in tests stay in
`data/retrosheet/`, which git ignores; committed fixtures are synthetic.

### 11.3 The handoff file

T07b built this (owner, 2026-12-17). It replaced the outline that was here, a
notation built on Retrosheet's play syntax with extensions of its own, which
needed a Retrosheet parser that T08 has not built. That outline is in this
file's history.

The file is JSON Lines (jsonlines.org), in `src/format/handoff/`:

```text
{"format":"fourth-out","version":1}
{"act":{"_tag":"setup","game":"...","setup":{...}},"id":{"counter":1,"device":"A"},"parents":[]}
{"act":{"_tag":"record","anchor":{"counter":1,"device":"A"},"events":[...]},"id":{"counter":2,"device":"A"},"parents":[{"counter":1,"device":"A"}]}
{"entries":2}
```

- The first line is the header, read before anything else. A header naming
  `fourth-out` with a safe integer version above 1 is
  `NewerFormatVersion { found, supported: 1 }`, whatever else the file holds.
  Anything but the exact version 1 header is `NotHandoffFile`.
- Each entry line is the strict encoding of one `GameEntry`, with its keys sorted
  and no spaces, as the JSON Canonicalization Scheme (RFC 8785) writes it; a lone
  surrogate is kept as its escape. The game's identifier is in the setup entry's
  line. Every field of every entry is written, so nothing is lost: retracted
  entries, superseded versions and an open plate appearance all come back.
- A line is accepted only as `encodeLedger` writes it. That refuses a repeated
  key, which a JSON reader would silently drop, and spaces, `2.0`, `-0`, needless
  escapes and unsorted keys. The owner allowed three changes that mail and text
  editors make: CRLF line ends, no line end after the last line, and a
  byte-order mark at the start.
- The last line counts the entries. A file that lost its end, or lost or repeated
  a line, is `HandoffIncomplete { stated, found }`.
- The first bad entry line is `HandoffLineRefused { lineNumber, problem, reason }`,
  `problem` a value of `HandoffProblem` (section 9). A file with no entries is
  `HandoffEmpty`, and a value the strict encoder refuses is
  `EntryNotEncodable { index, reason }`.
- `encodeLedger` writes the entries in the order given, repeats included, and
  `decodeLedger` gives them back in that order. Two parents are written and read
  (claim L11); the fold refuses them.
- A deliberate edit of a play still reads as a valid file. A checksum would catch
  it, and none is in version 1.

Round trip. `decodeLedger(encodeLedger(L))` equals `L`, entry for entry and in
order, for any list the strict encoder accepts and that holds no `-0`. Two values
that differ only in `-0` and `0` share a text, and `-0` never comes from a decoder
or a decide function. A changed format, such as a new key or a new vocabulary
value, is a new version (section 5.6); a fixed version 1 file in the tests shows
when that has happened.

### 11.4 The differential check against `cwevent`

T08a ran it first, before fourth-out reads Retrosheet text (owner,
2026-12-17). `tools/chadwick/` turns `cwevent` 0.12.0's columns for real
games into events, replays them through the decide functions and the step,
and compares the state before every play and at the end of each game. It
infers some facts the columns leave out under named rules and counts each
use, and it tallies the count on a runner play rather than comparing it
(section 11.2). Its results are in `docs/plans/2026-12-17-T08a-session-record.md`.
T08a2 then read the base and the order of outs from the event text, where the
columns give neither, and 155 of 26,727 games still end in a refusal or a
difference (`docs/plans/2026-12-17-T08a2-session-record.md`). The text's order of
outs, which section 11.2 left unverified, agrees with Chadwick's run count on
nearly every third-out play. Two kinds of line still differ: a run Retrosheet
counts after a runner out at the base he was forced to, as `S7.2-H;1X2(74)`,
which only a removed force explains (`forceRemovedAtOut`), and an order written
runner first, as `36(1)3/GDP/G3S.3-H(NR)`, where the counted run says the batter
was out first.

The check below is T09's (`docs/prior-art.md`, Chadwick item 8;
`vision.md`, "Portable text"). It runs `cwevent`, as a separate
program, over a file written from an `exportComplete` result
(section 11.5), and it must show three things:

1. Every `play` record of the file that `cwevent` reports agrees with
   this design's replay at the same point in the game. The fields are
   the inning, the side, the batter, the count, the outs, bases and
   score before the play and after it, and the pitcher and catcher.
2. Every difference that is allowed has an explicit, named rule, as in
   Chadwick's `contrib/regress/compare.py` (idea only). Any other
   difference fails.
3. A failure gives the `EventRef`s of the scorer's events that the
   record writes, so they are found at once.

T09d settled the matching: each `play` line that is not `NP` gets one row, and
nothing else does. It also compares each row with the original file's row for
the same play, and checks the records an incomplete export writes, with a named
rule for the end flag of a file that stops early
(`docs/plans/2026-12-18-T09d-cwevent-round-trip-task.md`).

No checker translation sets a divergence mark, so the real files do not test one.
T09h's coordinator ran `cwevent` over one exported game with all four kinds.

It runs on synthetic fixtures committed to the repository and on real
files in `data/retrosheet/` when present. It is a local check, outside
CI, because CI runs only the core layers (AGENTS.md, "Commands"). It
settles the unverified items of sections 7.3, 7.7, 8.8 and 11.2.

### 11.5 The export contract

Export crosses the boundary between Features and Format in the
direction opposite to import (ruling R8). Features builds a Domain
value, the `ExportProjection`, from the effective game and its replay.
Format's `encodeEventFile(records)` writes the projection's records as text,
and Format never imports Features (section 10). The setup reaches the text as
`start` and `info` records and `leftOut` is not text, so the records hold
everything the file needs; each keeps its `sources`, and nothing of the step's
resolution, since the `cwevent` check replays those events itself (T09a, owner's
approval of 2026-12-18). This section states what export
promises and no more (owner's ruling of 2026-12-15 on review
`mxpck4b6-uc2nan`). How the projection is built is the export
tranche's: how events are held and grouped into records, the fields of
each record, the context of a record without events, where an export
stops, and how records are matched with `cwevent`'s rows (section 15).

```ts
// sketch: src/domain/export.ts
export interface ExportRecord {
  readonly sources: ReadonlyArray<EventRef>   // the effective events the record writes, possibly none;
                                              // the record's other fields are the export tranche's
}

export interface LeftOut {
  readonly event: EventRef                    // an effective event no written record holds
  readonly reason: LeftOutReason              // a LeftOutReason value (section 9)
}

export interface ExportProjection {
  readonly setup: GameSetup                   // the setup in force
  readonly records: ReadonlyArray<ExportRecord>   // in file order
  readonly leftOut: ReadonlyArray<LeftOut>
}

export type ExportResult =
  | { readonly _tag: typeof ExportResultKind.enums.Complete; readonly projection: ExportProjection }
  | { readonly _tag: typeof ExportResultKind.enums.Incomplete; readonly projection: ExportProjection }
```

The promises, for a game whose replay applies every row:

1. Same state on re-import. Every record written, imported again and
   replayed, gives the same game state as the original at that point,
   with no refusal. The import is `importEventFile` (section 8.11).
   "The same game state" means equal in every field of section 8.1
   except the `EventRef`s, which name entries of two different
   ledgers. For a record that writes events, the point is after the
   last of them. A record that writes none, such as the `NP` line
   Retrosheet puts before a pitching change made before the first
   pitch, has its point fixed by the export tranche with its context
   (section 15). One exception (owner, 2026-12-27): the line of an event with
   a divergence mark (section 7.10) gives the same state once the scorer puts
   the mark back. Until then import refuses it. A game whose marked events are
   all written is still `exportComplete`.
   A line also states the advance of each runner whom an award or a default
   moved, when the scorer did not state it and no part of the play moves him
   (owner, 2026-12-27; T09i): `W.1-2`, `HR.3-H;2-H;1-H`. Real files state all
   105,992 such advances of 2010 to 2019 and 2023, and `cwevent` infers none. A
   runner who stays and the batter's own default are not written. The state
   is the same on re-import, but there the advance is a stated outcome, which a
   later correction does not recompute (ruling R7). The ledger and the handoff
   keep only what the scorer stated.
2. Never altered. An event that export cannot write under promise 1 is
   never written in an altered form, such as a play with a counted
   crossing left out. It is in `leftOut` with its `EventRef` and a
   reason: `reimportRefused` when the import refuses the line that
   would hold it, `reimportStateDiffers` when that line reads to a
   different state, and `notInSubset` when the supported subset has no
   record for it, as for a `gameCalled` (section 11.2) or the pitches of
   a plate appearance still open at the end.
3. Each event once. Every effective event is in exactly one place: the
   `sources` of one written record, or `leftOut`. No event is in both,
   and none is in neither.
4. Incomplete when state is missing. The result is `exportIncomplete`
   exactly when `leftOut` holds an event other than `gameCalled` whose
   replay row changes the game state, that is, whose state after differs
   from its state before in some field of section 8.1 other than an
   `EventRef`. A left-out comment or call keeps the export complete
   (owner, 2026-12-15). A left-out pitch, play or substitution makes it
   incomplete. The shell must not present an incomplete export as a
   finished file, and it can show the scorer each entry of `leftOut`.
   The ledger and the handoff keep every event either way.

The cases the earlier sections hold follow from these promises alone:

- A signaled intentional walk at an unknown count (section 8.3 accepts
  it). Section 8.8 refuses every line with count `??` and a run of `V`
  before `IW`, whatever the run's length, as
  `IntentionalWalkSignalUnreadable`, since nothing then says how many
  `V`s are the award (owner ruling R26). So the walk is in `leftOut`
  with `reimportRefused`, and the export is incomplete.
- A called game. The note gives no Retrosheet record for the call
  (section 11.2), so `gameCalled` is in `leftOut` with `notInSubset`.
  The export stays complete (owner, 2026-12-15, applied by T09c).
- Section 13.9's plays, each re-imported from the state before it under
  section 11.2's rows for `order` and `forceRemovedAtOut`. P, Q, F, F2,
  F0, R, M1, M2, M1c, M2c, Mc, McF and T0 can be written: each
  re-imports to the state section 13.9's table shows. M2 re-imports
  with no `order` and its third out's kind open, as Mc; the kind is not
  a field of the state, so the states are equal. O and T1 cannot be
  written, since their counted run depends on `forceRemovedAtOut`. With the run listed the
  import refuses the line (`PlayOrderNotDerivable`, section 11.2), and
  without it the re-import gives 0-0 against the original 1-0. So each
  is in `leftOut`, with `reimportRefused` if the line tried lists the
  run and `reimportStateDiffers` if it does not, and a game holding either
  exports as `exportIncomplete`. P0 never reaches the projection:
  replay refuses it (below).

`projectForExport` refuses `ExportOfInconsistentGame { refused }` when
the replay has a refused row: there is no state after it to project
(ruling 10). It refuses `ExportOfRefusedSetup { setup, version }` when
the replay is `setupRefused`, with or without events: there is no
state at all, and the setup itself breaks the rules, so no `start`
records may be written from it. `ExportRefusal` is the union of the
two.

## 12. Provenance

| Component | Source | Fidelity |
| --- | --- | --- |
| Append-only ledger, state as a fold over facts | Helland, P., "Immutability Changes Everything," CIDR 2015 (7th Biennial Conference on Innovative Data Systems Research); not verified by the coordinator; owner's skill `append-only-data-model` (ruling 1) | Adapted: a file per game with no database. Order comes from the references between entries only. |
| Entry identifiers and counters | Lamport, L., "Time, Clocks, and the Ordering of Events in a Distributed System," Communications of the ACM 21(7), 1978, pp. 558-565, the headings "Logical Clocks" and "Ordering the Events Totally"; not verified by the coordinator | Faithful: one more than the highest counter seen; ties broken by a fixed order on devices. |
| Write order and what a writer saw (`parents` as a set) | Lamport 1978, as above, the "happened before" relation; not verified by the coordinator | Adapted: each entry lists the heads it saw, so its ancestors are its causal past. Under the baton there is one parent. |
| Game order: anchors, the order of siblings and the tombstones | Ruling R20 states the sibling rule and stores an insert-before as an insert after the entry before X. Roh, H.-G., Jeon, M., Kim, J.-S., Lee, J., "Replicated abstract data types: Building blocks for collaborative applications," Journal of Parallel and Distributed Computing 71(3), 2011, pp. 354-368, its RGA insert and delete operations; the tree form from Attiya, H., Burckhardt, S., Gotsman, A., Morrison, A., Yang, H., Zawirski, M., "Specification and Complexity of Collaborative Text Editing," PODC 2016, pp. 259-268. Neither verified by the coordinator, and no section is given (ruling R17) | Adapted: Lamport identifiers replace RGA's s4vector timestamps; each element is a ledger entry holding a list of events; there is no concurrency under the baton, so only the sibling rule and tombstones are used. |
| Version in force | Shapiro, M., Preguiça, N., Baquero, C., Zawirski, M., "A comprehensive study of Convergent and Commutative Replicated Data Types," INRIA Research Report RR-7506, 2011, its LWW-Register specification; the same authors' "Conflict-free Replicated Data Types," SSS 2011, LNCS 6976, pp. 386-400. Neither verified by the coordinator | Adapted: the register's candidates are only the in-force corrections, so retracting the newest brings back the one before it. |
| In force under retraction and undo | None published; the rule is ruling 11's text as changed on 2026-12-30: retract the newest undoable act, and retracting a retraction restores its target. | Invented, because the owner stated the rule and no published undo scheme states it for a ledger of acts. The standard alternative is Logoot-Undo's visibility degree (Weiss, S., Urso, P., Molli, P., "Logoot-Undo: Distributed Collaborative Editing System on P2P Networks," IEEE Transactions on Parallel and Distributed Systems 21(8), 2010, pp. 1162-1174; not verified by the coordinator). It costs a counter per element with its own merge rules, which pay off only under concurrency. |
| Phase 3 (each act as of its writing) | None published | Invented, because a ledger written by the decide functions must fold to what they allowed, and no source covers decide functions of this kind. The standard alternative is to check acts against the final ledger only, which accepts an act its writer could never have written. |
| Fork and conflict detection | None published | Invented: two children of one parent are a fork, and one identifier with two contents is a conflict. Under the baton the parent chain already gives write order, so no extra structure is needed. The standard alternative is version vectors (Parker, D. S., et al., "Detection of Mutual Inconsistency in Distributed Systems," IEEE Transactions on Software Engineering SE-9(3), 1983, pp. 240-247; not verified by the coordinator). They cost a vector per entry and detect the same forks under the baton. Content-addressed identifiers would detect conflicts too, but ruling 4 fixes the identifier as (device, counter). |
| Full diagnostic with conflicts (known fields, section 6.2) | None published | Invented, because no source covers diagnostics over a ledger whose identifiers clash. The standard alternative is to stop at the first conflict, which loses independent defects and breaks ruling R15. |
| Cycle reporting | Tarjan, R., "Depth-First Search and Linear Graph Algorithms," SIAM Journal on Computing 1(2), 1972, pp. 146-160, the strongly connected components algorithm; not verified by the coordinator | Faithful. |
| Parse, then apply; one normalized record | Chadwick, `src/cwlib/parse.c` and `gameiter.c` (ideas only; GPL-2.0-or-later, no code taken); `docs/prior-art.md` items 1 and 2 | Adapted: the record holds only stated outcomes, and defaults are recomputed on each replay (ruling R13). An outcome is stated when the play lists it or its `order` names it, whoever wrote the play, with no marker of the writer (ruling TR4). The record also stores the asserted batter, which the step checks against the expected batter (section 8.4). |
| One destination per runner | Chadwick, `docs/prior-art.md` item 2 (idea only) | Adapted: the destination records the crossing (`home`), and an `order` among the play's outs and crossings is added, so the step derives whether each run counts (section 7.6). |
| Third out's kind and whether a run counts | OBR rule 5.08(a) and the definition of a force play (not in ruling R17) | Faithful to the rules as cited, for the force and batter-runner cases; appeals deferred. The force-removal rule follows the rule's text; no published algorithm states it. |
| Responsible pitcher and catcher per runner | Chadwick, `docs/prior-art.md` item 3 (idea only) | Adapted: kept in derived state, never in the ledger (ruling R13). |
| Runner ordering in a play | Chadwick, `docs/prior-art.md` item 4 (idea only) | Adapted: the step applies all outcomes of a play at once and checks the result; lead runner first is the order of its checks and of its diagnostics. |
| Step and replay | The left fold and scan of the Haskell 2010 Language Report (Marlow, S., ed., 2010), its `Data.List` library chapter, `foldl` and `scanl`; not verified by the coordinator; the step-function shape of the `decision-core-architecture` skill | Faithful. |
| Count derivation | OBR, Definitions of Terms ("Ball", "Strike", "Foul Tip") and rules 5.05(b)(1) and 5.09(a)(2) and (4); not in ruling R17; pitch letters from [RN: The pitches field of the play record] | Faithful to the rules as cited; Chadwick does not derive counts (`docs/prior-art.md`). |
| Pending result of the last known pitch (section 8.3) | None published as an algorithm; which results each kind of pitch can end in follows OBR rules 5.05(a) and 5.05(b)(1) and (2) and 5.09(a)(2) (not in ruling R17) | Invented, because no published source states a check of the batter's result against the recorded pitch. The standard alternative is Chadwick's: trust the event field and never read the pitches (`docs/prior-art.md`). It costs the flag of section 13.4's third case, where a corrected pitch no longer fits the play after it. |
| Count check of a raw line (section 8.8) | None published | Invented, because no published source states the check. The set of possible counts is a reachability pass over a twelve-state machine, the usual simulation of a nondeterministic automaton. The standard alternative is Chadwick's: trust the count field and never read the pitches (`docs/prior-art.md`). It costs the check `vision.md` asks for. |
| Pitch prefix matching (ruling R12) | None published; ruling R12 states the rule | Invented, because the rule comes from ruling R12. The standard alternative is a diff of the old and new pitch strings (Myers, E. W., "An O(ND) Difference Algorithm and Its Variations," Algorithmica 1, 1986, pp. 251-266; not verified by the coordinator). It would rewrite recorded pitches, which ruling R12 forbids. |
| Defaults for unstated outcomes | Retrosheet's convention [RN: Event advances], with the gaps of section 7.7 unverified; the award rules of OBR cited in section 7.7; not in ruling R17 | Adapted: written as a table checked by the `cwevent` comparison; a runner with no award stays, and the step refuses a play that then collides. The split of dead-ball awards (exact) from live-ball awards (a minimum) follows the cited rules; the refusal of a conflicting stated outcome is this design's. |
| Lineup relations and DH transitions | OBR rules 5.11(a) and 5.11(b) (ruling R17) | Faithful to the rules as quoted in ruling R17; the transitions of rule 5.11(a) are named by content until the coordinator matches each to its subsection. |
| Call refusals | OBR rules 7.01(d) and 7.02(a)(1) to (3) (ruling R17) | Faithful: one refusal per case of rule 7.02(a). |
| Export promises: each written record re-imports to the same state, nothing is written altered, each event is accounted for once, and a missing state change makes the export incomplete (section 11.5) | None published; the owner's statements of the rule (coordinator, 2026-12-15, on review `mxpbsl33-drkg9x` F1; owner, 2026-12-15, on review `mxpck4b6-uc2nan`) | Invented, because no source states a round-trip promise for a lossy export. The standard alternative is a fixed list of plays the encoder cannot write, which misses any case nobody listed. How the projection is built, and its provenance, are the export tranche's (section 15). |
| Differential check | Chadwick `contrib/regress/compare.py` (idea only) | Adapted: compares `cwevent`'s rows with this design's replay at the same points, with every allowed difference a named rule; the export tranche matches rows to records. |
| Raw line quirks (later) | boxball-rs's quirk catalog (idea only; no license) | Deferred (section 15). |

## 13. Worked examples

Each example states its starting lineup or prefix ledger and gives the
state after every effective event. Columns: `Inn` inning and half (`T1`
top of the first), `Out`, `Base` (first, second, third; `-` empty),
`Score` visitors-home, `Due` the batter at the plate or due, `Count`,
`Flag`.

The examples share one setup, `1@A`, built from the game of box 4:
Detroit at Baltimore, June 27, 1982 [RN: Box 4 of the example
scorecard]. Baltimore bats Bumbry, Dwyer, Lowenstein, Murray, Ripken,
Crowley, Nolan, Sakata, then a ninth batter, written B9. Morris pitches
and Fahey catches for Detroit. The note does not give Detroit's batting
order, Baltimore's pitcher or the fielding positions, so the setup uses
Detroit batters D1 to D9 with Fahey as D9, Baltimore's pitcher BP, and
positions assigned for illustration. Both teams use the DH, as the
American League did in 1982, each with a separate DH (section 7.8):
Baltimore's DH is B9, batting ninth, and Detroit's is D7. Each setup is
the lineup kind "DH, separate players", so B minus D = F minus P holds
for both teams. Lines marked "illustrative" are not from the source.

Every batter play stores its asserted `batter` (section 7.5), and every
batter play written out in full below names it as `batter` and a
`PlayerId`. The identifiers are illustrative: `d1` to `d9` for
Detroit's batters D1 to D9; for Baltimore, the identifiers this
document's lines already use (`bumba001`, `murre001`, `ripkc001`), and
otherwise `b` and the batting slot, such as `b3` for Lowenstein. A play
given by a name and its Retrosheet text, such as `2@A` D1 `K`, asserts
the batter it names. In these examples the asserted batter is the
batter due before the play, the one the earlier row shows in the `Due`
column. Section 13.11 is the example where they differ.

### 13.1 Box 4: a passed ball, then Murray's intentional walk

Prefix ledger, all on device A, each a `record` anchored on the entry
before it. The top of the first is illustrative; the bottom of the first
follows the note's play-by-play.

| Entry | Events | Inn | Out | Bases | Score | Due | Count |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `1@A` | setup | T1 | 0 | - - - | 0-0 | D1 | 0-0 |
| `2@A` | D1 `K` (illustrative) | T1 | 1 | - - - | 0-0 | D2 | 0-0 |
| `3@A` | D2 `63` (illustrative) | T1 | 2 | - - - | 0-0 | D3 | 0-0 |
| `4@A` | D3 `8` (illustrative) | B1 | 0 | - - - | 0-0 | Bumbry | 0-0 |
| `5@A` | Bumbry `K` | B1 | 1 | - - - | 0-0 | Dwyer | 0-0 |
| `6@A` | Dwyer `S4` | B1 | 1 | Dwyer - - | 0-0 | Lowenstein | 0-0 |
| `7@A` | Lowenstein `S7.1-2` | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 0-0 |

This is the state of ruling C1: bottom of the first, one out, Dwyer on
second, Lowenstein on first, Murray at bat, Morris pitching, Fahey
catching. The plays with no pitches have unrecorded pitches (section
8.3), so no count check applies to them.

The actual pitches of 1982 are not in the note, so the pitches below are
illustrative: the passed ball comes on an intentional ball, and three
more make the walk.

The passed ball, entered in the guided pad as one act:

- `8@A`: `record`, parent `7@A`, anchor `7@A`, events
  `[pitch intentionalBall, runnerPlay passedBall onPitch, outcomes second->third, first->second]`.

The same passed ball typed instead as a raw line,
`play,1,1,murre001,10,I.,PB.2-3;1-2` (advances as [RN: Event
advances] writes them; the exact line is the codec's to confirm):

- `checkLine`: nothing is recorded for Murray, so the continuation is
  `I .` and the passed ball. The line's event is a runner play, so its
  checkpoint is after its last pitch item (section 8.8): the pass from
  0-0 over `I` gives 1-0, which equals the field. The runner-play marker
  is the event's own place and adds nothing.
- `8@A` is written with the same events as above, and the rows below
  are the same. A check that read this line before its last pitch would
  find 0-0 and refuse it as `PitchesShortOfCount`.

The walk, entered in the raw editor as `play,1,1,murre001,30,I.III,IW`:

- Format decodes the stated context (inning 1, home, Murray, count 3-0),
  the pitches `I . I I I`, and the event `IW`.
- `checkLine`: inning, side and batter agree with the state. The
  recorded prefix for Murray's plate appearance is `8@A`'s events,
  written `I.`; the line starts with `I.`, so the continuation is
  `I I I` and the play. The pitches are complete; read before the last
  pitch, `I I I` gives 3-0, which equals the field.
- `9@A`: `record`, parent `8@A`, anchor `8@A`, events
  `[pitch intentionalBall, pitch intentionalBall, pitch intentionalBall, batterPlay intentionalWalk, batter murre001]`.

Effective events and state after each:

| Event | Inn | Out | Bases | Score | Due | Count | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `8@A#0` intentional ball | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 1-0 | |
| `8@A#1` passed ball | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 1-0 | |
| `9@A#0` intentional ball | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 2-0 | |
| `9@A#1` intentional ball | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 3-0 | |
| `9@A#2` intentional ball | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 4-0 | |
| `9@A#3` intentional walk | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 0-0 | |

The walk's batter outcome is a default (reached first). No runner was
forced, because first base was empty, so no runner outcome is filled.

One scorecard box. Murray's plate appearance starts at `8@A#0`, so all
six events group under it: the passed ball and the walk sit in the same
box, in order, though one came from the guided pad and the other from
the raw editor (`vision.md`, "First prototype"; ruling R12).

An export of this game must write lines that re-import to these rows
(section 11.5). How it groups the passed ball and the walk into lines
is the export tranche's (section 15).

A pitch inside `9@A` (ruling R31). Illustrative: the scorer later finds
that a called strike came between the first and second intentional
balls of `9@A`. That place lies inside one entry, so no insert can name
it:

- An insert after `8@A` (the act "insert before `9@A`") lands before all
  of `9@A`'s events. The strike would come before the first of the
  three intentional balls, at 1-1.
- An insert after `9@A` lands after the walk, so the strike would be
  the first pitch to Ripken.

So the scorer corrects `9@A`, and the correction holds its full new
event list:

- `10@A`: `correct`, parent `9@A`, target `9@A`, replacement
  `[pitch intentionalBall, pitch calledStrike, pitch intentionalBall, pitch intentionalBall, batterPlay intentionalWalk, batter murre001]`.

The effective events now take their content from version `10@A`. Each
`EventRef` keeps entry `9@A` with version `10@A` (section 6.8), written
`9@A#i (10@A)` below. `8@A` is untouched.

| Event | Inn | Out | Bases | Score | Due | Count | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `8@A#0` intentional ball | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 1-0 | |
| `8@A#1` passed ball | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 1-0 | |
| `9@A#0 (10@A)` intentional ball | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 2-0 | |
| `9@A#1 (10@A)` called strike | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 2-1 | |
| `9@A#2 (10@A)` intentional ball | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 3-1 | |
| `9@A#3 (10@A)` intentional ball | B1 | 1 | - Lowenstein Dwyer | 0-0 | Murray | 4-1 | |
| `9@A#4 (10@A)` intentional walk | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 0-0 | |

The walk has four balls on a known count, so the step applies it. All
seven events stay in Murray's box. The ledger keeps `9@A`'s first
version, and undoing `10@A` brings it back (section 6.6). As a raw
line the corrected walk now reads `play,1,1,murre001,31,I.ICII,IW`: the count
before the last pitch is 3-1.

The same plate appearance under current rules, with a signaled
intentional walk (section 7.5). Prefix: `1@A` to `7@A` above, the state
of ruling C1. The pitches are illustrative. The scorer enters a ball and
a called strike in the guided pad, then the defense signals the walk,
and the scorer types `play,1,1,murre001,31,BCVVV,IW`:

- `8@A`: `record`, parent `7@A`, anchor `7@A`, events `[pitch ball]`.
- `9@A`: `record`, parent `8@A`, anchor `8@A`, events
  `[pitch calledStrike]`.
- `checkLine`: the recorded prefix is `B C`, and the continuation is
  `V V V` and `IW`. One ball comes before the run, so the run of three
  `V`s fills the balls to four and is the award, and no `V` is a thrown
  ball. The count before the last `V` is 3-1, which equals the field
  (section 8.8).
- `10@A`: `record`, parent `9@A`, anchor `9@A`, events
  `[batterPlay intentionalWalkSignaled, batter murre001]`. No pitch is written for the
  `V`s.

| Event | Inn | Out | Bases | Score | Due | Count | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `8@A#0` ball | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 1-0 | |
| `9@A#0` called strike | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 1-1 | |
| `10@A#0` signaled intentional walk | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 0-0 | |

The walk's `applied` row has count 1-1 in its `before` state, and
Murray's plate appearance closes at 1-1 with both pitches in its box.
Lowenstein is forced to second and Dwyer to third by default (section
7.7). A step that required four balls would refuse `10@A#0` with
`WalkWithoutFourBalls`; a design that stored three automatic balls
would show 4-1 and would have to rewrite them if a correction changed
the count before the award. In the handoff the walk is
`play:IW ~batter=murre001 ~result=intentionalWalkSignaled`, so it
never comes back as a pitched one (section 11.3). The line the scorer
typed re-imports to these rows, so an export can write the walk at its
known count (section 11.5).

### 13.2 A caught stealing for the third out, batter at the plate

Prefix: `1@A` and, illustrative, `2@A` D1 `K`, `3@A` D2 `63`, `4@A` D3
`S8`. State: top of the first, two out, D3 on first, D4 at the plate.

Acts: `5@A` pitch ball; `6@A` pitch calledStrike; `7@A`
`[pitch ball runnerGoing, runnerPlay caughtStealing second onPitch, fielders catcher then second base]`
(Retrosheet `play,1,0,D4,21,BC>B,CS2(24)`, with the count field and
the place of `>` unverified).

| Event | Inn | Out | Bases | Score | Due | Count | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `4@A#0` D3 single | T1 | 2 | D3 - - | 0-0 | D4 | 0-0 | |
| `5@A#0` ball | T1 | 2 | D3 - - | 0-0 | D4 | 1-0 | |
| `6@A#0` called strike | T1 | 2 | D3 - - | 0-0 | D4 | 1-1 | |
| `7@A#0` ball, runner going | T1 | 2 | D3 - - | 0-0 | D4 | 2-1 | |
| `7@A#1` caught stealing | B1 | 0 | - - - | 0-0 | Bumbry | 0-0 | |

D4's plate appearance ends with no result. Its three pitches stay in the
history and in D4's box with the caught stealing. Detroit's `due` slot
stays at 4, so when Detroit bats in the second, D4 leads off with a new
count of 0-0 (OBR rule 5.04(a)(3)). Retrosheet's next line for him
starts a new pitch string.

The half-inning's balance (claim R8, property P10). Four batters came to
the plate, but D4's plate appearance ended with no result, and he will
come to the plate again as the next half's leadoff batter, so it is not
a completed plate appearance. Three batters completed one: D1, D2 and
D3. Each ends in one terminal category: D1 and D2 put out as batters,
D3 put out as a runner. Runs 0, left on base 0, put out 3, crossed
without counting 0: the balance is 3 = 3. Counting every batter who
came to the plate would give 4 and break it.

### 13.3 A plate appearance paused at 2-1, handed off, finished elsewhere

Prefix: `1@A` only. D1 leads off.

On device A:

| Entry | Parent | Act | Event | Count after |
| --- | --- | --- | --- | --- |
| `2@A` | `1@A` | record, anchor `1@A` | ball | 1-0 |
| `3@A` | `2@A` | record, anchor `2@A` | called strike | 1-1 |
| `4@A` | `3@A` | record, anchor `3@A` | called strike | 1-2 |
| `5@A` | `4@A` | correct `4@A` | ball (replaces the called strike) | 2-1 |

Effective events and state (top of the first, no outs, bases empty,
score 0-0, D1 at the plate throughout):

| Event | Count | Flag |
| --- | --- | --- |
| `2@A#0` ball | 1-0 | |
| `3@A#0` called strike | 1-1 | |
| `4@A#0` in version `5@A`: ball | 2-1 | |

Device A exports the handoff file: the header, game `1@A`, and entries
`1@A` to `5@A`, the superseded called strike of `4@A` included (section
11.3 shows its lines). Device B, which had no ledger for this game,
runs `receive(empty, file)` and then the fold. The decoded set equals
A's set field by field; B's replay gives 2-1 with D1 at the plate; and
the head is `5@A`.

On device B:

| Entry | Parent | Act | Event | Count after |
| --- | --- | --- | --- | --- |
| `6@B` | `5@A` | record, anchor `4@A` | foul | 2-2 |
| `7@B` | `6@B` | record, anchor `6@B` | `[pitch inPlay, batterPlay single, batter d1, fielders centerField]` | 0-0, D2 due |

| Event | Inn | Out | Bases | Score | Due | Count |
| --- | --- | --- | --- | --- | --- | --- |
| `6@B#0` foul | T1 | 0 | - - - | 0-0 | D1 | 2-2 |
| `7@B#0` in play | T1 | 0 | - - - | 0-0 | D1 | 2-2 |
| `7@B#1` single | T1 | 0 | D1 - - | 0-0 | D2 | 0-0 |

The counter continues at 6 on device B: one more than the highest
counter it received (section 5.1). Every reference survives: `6@B`'s
anchor `4@A` and parent `5@A` name entries from A, and `5@A`'s target
is `4@A`, all as written. If A later receives B's file, the union is
`1@A` to `7@B` with no fork, because `6@B` is the only child of `5@A`.
If A had also written `6@A` after `5@A` before receiving it, the fold
of the union reports `Fork { parent: 5@A, children: [6@A, 6@B] }`.

### 13.4 A retroactive correction, the flag it produces, and defaults

Start from the ledger of section 13.1 (`1@A` to `9@A`).

Act: the scorer decides Lowenstein flied out to left. `10@A`:
`correct`, target `7@A`, replacement `[batterPlay fieldedOut, batter b3, fielders leftField, battedBall fly]`
(Retrosheet `7/F`). The decide function accepts it: the replacement is
legal at its own place. It makes the passed ball's stated outcome from
second impossible, and ruling 10 keeps the correction anyway.

| Event | Inn | Out | Bases | Score | Due | Count | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `6@A#0` Dwyer single | B1 | 1 | Dwyer - - | 0-0 | Lowenstein | 0-0 | |
| `7@A#0` in version `10@A`: fly out | B1 | 2 | Dwyer - - | 0-0 | Murray | 0-0 | |
| `8@A#0` intentional ball | B1 | 2 | Dwyer - - | 0-0 | Murray | 1-0 | |
| `8@A#1` passed ball | | | | | | | refused: `RunnerNotOnBase { event: 8@A#1, origin: second }` |
| `9@A#0` intentional ball | | | | | | | after error at `8@A#1` |
| `9@A#1` intentional ball | | | | | | | after error at `8@A#1` |
| `9@A#2` intentional ball | | | | | | | after error at `8@A#1` |
| `9@A#3` intentional walk | | | | | | | after error at `8@A#1` |

The passed ball moves two runners. The step refuses the whole event: it
does not move Dwyer from first on the strength of the second outcome,
and it does not skip the event. `9@A#0` would be legal on the state
after `8@A#0`, yet it shows no state, because it comes after the error
(ruling 10). The current state for the editors is the state after
`8@A#0`.

This is also ruling R13's second case: an explicit advance (second to
third, stated in `8@A`) made impossible by a correction, refused by the
step and flagged.

Ruling R13's first case, a correction that changes an omitted advance.
Start again from section 13.1's ledger. `10@A`: `correct`, target
`8@A`, replacement `[pitch intentionalBall]`, which removes the passed
ball and keeps the pitch.

| Event | Inn | Out | Bases | Score | Due | Count | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `8@A#0` in version `10@A`: intentional ball | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 1-0 | |
| `9@A#0` intentional ball | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 2-0 | |
| `9@A#1` intentional ball | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 3-0 | |
| `9@A#2` intentional ball | B1 | 1 | Lowenstein Dwyer - | 0-0 | Murray | 4-0 | |
| `9@A#3` intentional walk | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 0-0 | |

The walk's entry `9@A` is unchanged, and it states no runner outcomes.
Before the correction, first base was empty and no runner was forced.
Now Lowenstein on first and Dwyer on second are forced, so the defaults
move them to second and third. The bases end loaded either way, but the
resolved play differs, and a Retrosheet line for the walk states the forced advances if
Retrosheet requires them (unverified, section 7.7).

A third case: a correction of the pitch that ended a plate appearance
(section 8.3, the pending result). Start from section 13.3's ledger up
to `6@B` (2-2, D1 at the plate). On device B the scorer taps the
in-play pitch and the single as two acts in the guided pad, and later
decides the pitch hit the batter:

- `7@B`: `record`, parent `6@B`, anchor `6@B`, events `[pitch inPlay]`.
- `8@B`: `record`, parent `7@B`, anchor `7@B`, events
  `[batterPlay single, batter d1, fielders centerField]`.
- `9@B`: `correct`, parent `8@B`, target `7@B`, replacement
  `[pitch hitBatter]`. The decide function accepts it: a hit batter at
  2-2 is legal at its own place, and ruling 10 keeps the correction.

| Event | Inn | Out | Bases | Score | Due | Count | Pending | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `6@B#0` foul | T1 | 0 | - - - | 0-0 | D1 | 2-2 | open | |
| `7@B#0` in version `9@B`: hit batter | T1 | 0 | - - - | 0-0 | D1 | 2-2 | pitchHitBatter | |
| `8@B#0` single | | | | | | | | refused: `PlayInconsistentWithPitch { event: 8@B#0, pending: pitchHitBatter, result: single }` |

The count is 2-2 before and after the correction, so a check of the
count alone would accept the single. The raw editor's case (a) never
ran here: the guided pad wrote both entries, and the correction came
later. Before `9@B`, the same rows read `ballInPlay` and an applied single
with D1 on first.

Two controls. With `9@B` replaced by a correction of `7@B` to
`[pitch unknown]`, the pending result is `open`, and the single is
applied: the pitch that ended the plate appearance was not observed.
The second control keeps `9@B` and adds `10@B`: `correct`, parent
`9@B`, target `8@B`, replacement `[batterPlay hitByPitch, batter d1]`. The pitch
now reads `hitBatter` (version `9@B`) and the play reads hit by pitch
(version `10@B`), which section 8.3's table admits, so every row is
applied with D1 on first. Without `9@B`, a correction of `8@B` alone
would leave `7@B` as `[pitch inPlay]`, and the step would refuse the hit
by pitch with `PlayInconsistentWithPitch { event: 8@B#0, pending:
ballInPlay, result: hitByPitch }`: the pitch and the play must be corrected
together.

A fourth case: an imported third-out play whose ordered outcome an
upstream correction makes impossible, beside an unlisted default in the
same game that recomputes (ruling TR4; acceptance check TR3(b)). Device
A imports a synthetic file (illustrative) with setup `1@A` and these
lines, all with count `??` and no pitches:

- `play,1,0,D1,??,,S8` gives `2@A`, D1's single.
- `play,1,0,D2,??,,K` gives `3@A`, a strikeout.
- `play,1,0,D3,??,,W` gives `4@A`, a walk that lists no runner. D1's
  move from first to second is a default (section 7.7), and nothing
  about it is written.
- `play,1,0,D4,??,,K` gives `5@A`, a strikeout.
- `play,1,0,D5,??,,S9.2-H;1X3(95)` gives `6@A`. It makes the third out
  with a crossing, so `normalizePlay` orders it from `listed`: the run
  from second 1, the runner from first out at third 2 (section 8.11).
  `6@A` holds `[batterPlay single, batter d5, fielders rightField, runners
  second->home order 1, first->out at third (rightField, thirdBase)
  order 2]`. Both outcomes are stated, because the line lists them and
  the order names them. The batter's reach of first is neither an out
  nor a crossing, so the order does not name it, and it stays a
  default.

| Event | Inn | Out | Bases | Score | Due | Third out | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `2@A#0` D1 single | T1 | 0 | D1 - - | 0-0 | D2 | | |
| `3@A#0` strikeout | T1 | 1 | D1 - - | 0-0 | D3 | | |
| `4@A#0` D3 walk | T1 | 1 | D3 D1 - | 0-0 | D4 | | |
| `5@A#0` strikeout | T1 | 2 | D3 D1 - | 0-0 | D5 | | |
| `6@A#0` D5 single, run then tag | B1 | 0 | - - - | 1-0 | Bumbry | timePlay, order 2 | |

D3 was forced only to second, so his out at third is a time play, and
the run that crossed before it counts.

Act: the scorer decides D1 tripled. `7@A`: `correct`, target `2@A`,
replacement `[batterPlay triple, batter d1, fielders centerField]`. The decide
function accepts it, since a triple is legal at its own place.

| Event | Inn | Out | Bases | Score | Due | Third out | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `2@A#0` in version `7@A`: D1 triple | T1 | 0 | - - D1 | 0-0 | D2 | | |
| `3@A#0` strikeout | T1 | 1 | - - D1 | 0-0 | D3 | | |
| `4@A#0` D3 walk | T1 | 1 | D3 - D1 | 0-0 | D4 | | |
| `5@A#0` strikeout | T1 | 2 | D3 - D1 | 0-0 | D5 | | |
| `6@A#0` single | | | | | | | refused: `RunnerNotOnBase { event: 6@A#0, origin: second }` |

The walk's default is recomputed: with first base empty before the
walk, D1 on third is not forced and stays, so the walk is applied with
a different resolved play and no flag. The run from second at `6@A`
is a stated outcome that came from the line and its order, and the
correction makes it impossible, since second base is now empty. The
step refuses the play at its own reference, as for any stated outcome
(ruling 10), and the ledger records nothing about which act stated the
outcome. A design that stored the walk's forced advance as stated
fails this trace: it refuses `4@A#0` with `RunnerNotOnBase { origin:
first }`, a play nothing contradicts, and so flags the wrong place.

### 13.5 A pitching change in the middle of a plate appearance

Start from section 13.1's ledger. Ripken is at the plate, 0-0, bases
loaded, one out. The pitching change is illustrative; Detroit's reliever
is written R1.

| Entry | Act | Event |
| --- | --- | --- |
| `10@A` | record, anchor `9@A` | ball |
| `11@A` | record, anchor `10@A` | ball |
| `12@A` | record, anchor `11@A` | substitution: R1, Detroit, no batting slot, pitcher |
| `13@A` | record, anchor `12@A` | ball |
| `14@A` | record, anchor `13@A` | `[pitch ball, batterPlay walk, batter ripkc001]` |

| Event | Inn | Out | Bases | Score | Due | Count | Pitchers in this plate appearance |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `10@A#0` ball | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 1-0 | Morris from 0-0 |
| `11@A#0` ball | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 2-0 | Morris from 0-0 |
| `12@A#0` R1 replaces Morris | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 2-0 | Morris from 0-0; R1 from 2-0 |
| `13@A#0` ball | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 3-0 | same |
| `14@A#0` ball | B1 | 1 | Murray Lowenstein Dwyer | 0-0 | Ripken | 4-0 | same |
| `14@A#1` walk | B1 | 1 | Ripken Murray Lowenstein | 0-1 | Crowley | 0-0 | closed |

The count survives the change: 2-0 before, 2-0 after. Who leaves is
derived (section 7.8): R1 displaces Morris from pitcher, Morris has no
batting slot under the DH, and the run gives him nothing else, so he
leaves the game when the run ends at `13@A#0`. Detroit is in the field, so its
lineup is checked at `13@A#0`, its first pitch after the change: no
position is vacant, and with the DH active, R1 at pitcher with no
batting slot keeps B minus D = F minus P (section 7.8). The walk forces every runner, so
Dwyer scores by default. Each runner's responsible pitcher in the state
is Morris, since all three reached before the change. Ripken reached
with R1 in the game, but the plate appearance records that R1 entered
at 2-0; the later credit tranche applies OBR rule 9.16(h) to charge
the walk, and Ripken as a runner, to Morris. Nothing in the ledger
states that charge.

In Retrosheet the change is written as `play,1,1,ripkc001,20,BB,NP`
then the `sub` record, then the walk's line,
`play,1,1,ripkc001,30,BBBB,W`. The `NP` line's count, 2-0, is read at
its checkpoint, after its last pitch (section 8.8), and equals the
count after the two balls. Entered as a raw line after `12@A`
instead of through the pad, the walk is checked like this. `recorded`
is `10@A#0`, `11@A#0`, `12@A#0`; projected into pitch sequence items it
is `B B`, because a substitution has no item (section 8.8). The line's
field `BBBB` is the whole shape: it starts with `B B`, so the
continuation is `B B` and the walk. The count before the last pitch is
3-0, which equals the field. The act writes two pitches and the walk,
and no recorded pitch is written again. A line `30,BB,W` holding only
the continuation is read as whole: it matches `B B` and adds no pitch.
Its last pitch is then the recorded second ball, the count before it
is 1-0, and the field has no `U`, so the count check refuses it as a
field short of its count, `PitchesShortOfCount { stated: 3-0, derived:
1-0 }` (ruling R24). A line `30,CBB,W` is
`PitchPrefixMismatch`. Whether Retrosheet's own files repeat the
pitches after an `NP` is unverified (section 11.2).

### 13.6 An extra half-inning with the runner placed on second

Prefix: `1@A`, then `2@A` to `55@A`, each a strikeout by the batter due
(illustrative). Three per half-inning for nine innings: 54 strikeouts,
the game tied 0-0, and the bottom of the ninth complete, so the game
goes on (section 8.5). Each team has sent 27 batters, so D1 and Bumbry
are due.

| Entry | Act | Event |
| --- | --- | --- |
| `56@A` | record, anchor `55@A` | `[batterPlay single, batter d1, fielders centerField, runners second->home]` (Retrosheet `S8.2-H`) |
| `57@A` to `59@A` | records | three strikeouts by D2, D3, D4 |
| `60@A` | record, anchor `59@A` | substitution: pinch runner PR for B9, Baltimore, slot 9 |
| `61@A` | record, anchor `60@A` | `[batterPlay homeRun, batter bumba001]` |

| Event | Inn | Out | Bases | Score | Due | Count | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `55@A#0` strikeout, end of B9 | T10 | 0 | - D9 - | 0-0 | D1 | 0-0 | |
| `56@A#0` single | T10 | 0 | D1 - - | 1-0 | D2 | 0-0 | |
| `57@A#0` strikeout | T10 | 1 | D1 - - | 1-0 | D3 | 0-0 | |
| `58@A#0` strikeout | T10 | 2 | D1 - - | 1-0 | D4 | 0-0 | |
| `59@A#0` strikeout | B10 | 0 | - B9 - | 1-0 | Bumbry | 0-0 | |
| `60@A#0` PR runs for B9 | B10 | 0 | - PR - | 1-0 | Bumbry | 0-0 | |
| `61@A#0` home run | B10 | 0 | - - - | 1-2 | (game over) | | game ended: walk-off |

The placed runners come from the step: D9 precedes the leadoff batter
D1, and B9 precedes Bumbry. No entry places them (ruling R13). Each has
no reach event and, as pitcher and catcher, those at the half's first pitch
or play. The pinch runner takes B9's place and keeps that record. B9 is
Baltimore's DH (section 13's setup), so PR becomes the DH and the DH
status stays `active` (section 7.8). B9, displaced from slot 9 and with
no position, leaves the game when Baltimore's run of substitutions ends
at `61@A#0`, the next play of its half. Either way, `61@A` is not where
Baltimore's lineup is checked: Baltimore is at bat, and its lineup is
checked only at its first pitch or play in the field (section 7.8).
Had B9 been a fielder, PR would leave that position vacant, and the
check would have come at the top of the eleventh, which the walk-off
ends the game before. A Retrosheet file states both with `radj`
lines (`radj,<player>,2` [RN: Other records]), which import checks
against the derived runner (section 8.11).
The home run ends the game: the home team took the lead in an extra
half-inning, and on a home run all runners score (the walk-off rule,
OBR 7.01(e)(3)). The pinch runner's `home` is a default
award of section 7.7, since `61@A` states no runner outcome. Any event but a
comment after `61@A` is `EventAfterGameEnded`.

### 13.7 Undo of a correction, and undo across a handoff

Prefix: `1@A`. D1 at the plate.

| Entry | Device | Act | Effective pitches after | Count |
| --- | --- | --- | --- | --- |
| `2@A` | A | record, anchor `1@A`: ball | B | 1-0 |
| `3@A` | A | record, anchor `2@A`: called strike | B C | 1-1 |
| `4@A` | A | record, anchor `3@A`: foul | B C F | 1-2 |
| `5@A` | A | correct `4@A`: ball | B C B | 2-1 |
| `6@A` | A | retract `3@A`, cause scorer | B B | 2-0 |
| (handoff to B) | | | | |
| `7@B` | B | record, anchor `4@A`: ball | B B B | 3-0 |
| (handoff back to A) | | | | |
| `8@A` | A | retract `7@B`, cause undo | B B | 2-0 |
| `9@A` | A | retract `6@A`, cause undo | B C B | 2-1 |
| `10@A` | A | retract `5@A`, cause undo | B C F | 1-2 |

The state after every event of the final effective sequence (top of the
first, no outs, bases empty, D1 at the plate):

| Event | Count |
| --- | --- |
| `2@A#0` ball | 1-0 |
| `3@A#0` called strike | 1-1 |
| `4@A#0` foul (original version again) | 1-2 |

- The first undo, `8@A`: the undoable acts in force are `2@A`, `4@A`,
  `5@A`, `6@A` and `7@B`. The newest is `7@B`, which device B wrote, and
  undo takes it back.
- The second undo, `9@A`: `8@A` is an undo and never a candidate. The
  newest candidate is `6@A`. Retracting it brings `3@A` back.
- The third undo, `10@A`: the candidates are `2@A`, `3@A`, `4@A` and
  `5@A`; the newest is `5@A`, the correction. Retracting it brings back
  the version before it, the original foul of `4@A` (ruling 11).
- A `correct` aimed at `3@A` while `6@A` was in force (after `6@A`
  and before `9@A`) is refused by `decideCorrect` with
  `CorrectionOfRetracted { target: 3@A }`, and nothing is written. After
  `9@A` the same correction is accepted, because the undo brought `3@A`
  back.

### 13.8 Calling the game

Prefix A (illustrative): `1@A`; `2@A` to `4@A`, three Detroit
strikeouts; `5@A`, Bumbry's home run; then `6@A` to `32@A`, strikeouts
by whoever is due. That is five complete innings, Baltimore ahead 0-1,
top of the sixth, D7 due.

- `33@A`: `record`, anchor `32@A`, `[gameCalled weather]`. The game is
  a regulation game under OBR rule 7.01(d). The score is untied, and
  the visitors did not take the lead in the open inning (`inningStartScore` 0-1,
  score 0-1), so none of the cases of rule 7.02(a) applies and the step
  accepts it.

| Event | Inn | Out | Bases | Score | Status | Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `32@A#0` strikeout | T6 | 0 | - - - | 0-1 | in progress | |
| `33@A#0` game called | T6 | 0 | - - - | 0-1 | ended: called (weather) | |

Prefix B: `1@A` and 12 strikeouts, `2@A` to `13@A`: two complete
innings, top of the third, D7 due. A call now is refused before it is
written: `decideRecord` runs the step on the new event and returns
`GameNotYetOfficial { inning: 3, half: top, outs: 0 }`. The game is not
yet a regulation game, so it would be suspended (OBR rule 7.02(a)(1)),
which is outside the first core. If a foreign ledger holds the entry
anyway, replay refuses it at its place with the same inconsistency.

Prefix C, visitors take the lead in the open inning: prefix A without
its `33@A`, then `33@A` D7 `S8` and `34@A` D8 `HR`, both illustrative.
The home run states no runner outcome, so D7 scores by the award of
section 7.7.

| Event | Inn | Out | Bases | Score | Status | Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `32@A#0` strikeout | T6 | 0 | - - - | 0-1 | in progress | |
| `33@A#0` D7 single | T6 | 0 | D7 - - | 0-1 | in progress | |
| `34@A#0` D8 home run | T6 | 0 | - - - | 2-1 | in progress | |
| `35@A#0` game called (weather) | | | | | | refused: `CalledWithVisitorsLeadUnanswered { event: 35@A#0, inning: 6, half: top, inningStartScore: 0-1, score: 2-1 }` |

`decideRecord` refuses the call before it is written, as for prefix B;
the row shows what replay reports if a foreign ledger holds it. The
game is a regulation game and not tied, but the visitors took the lead
in the sixth and the home team has not batted to retake it, so OBR rule
7.02(a)(3) would suspend it. A call later in the same inning is
accepted only once the home team has retaken the lead; a retie leaves
the score tied, which case 2 refuses, as prefix D shows.

Prefix D, tied: prefix A without its `33@A`, then `33@A` D7 `HR`
(illustrative), which makes it 1-1. A call at `34@A` is refused with
`CalledGameTied { event: 34@A#0, score: 1-1 }` (OBR rule 7.02(a)(2)),
checked before the visitors' lead case because the step checks the
three cases in the order of section 8.5.

### 13.9 Run timing on a third out

Two prefixes, both illustrative.

- Prefix X, one out: `1@A`; `2@A` D1 `S8`; `3@A` D2 `K`; `4@A` D3
  `S9.1-3`. State: top of the first, one out, D3 on first, D1 on third,
  D4 at the plate.
- Prefix Y, two out: prefix X and `5@A` D4 `K`. State: top of the
  first, two out, D3 on first, D1 on third, D5 at the plate.
- Prefix Z, two out, runner on third only: `1@A`; `2@A` D1 `T8`; `3@A`
  D2 `K`; `4@A` D3 `K`. State: top of the first, two out, D1 on third,
  D4 at the plate.

On prefix Y, three plays at `6@A`, each `[pitch inPlay, batterPlay ...]`:

- P, a tag play, run first: `single, batter d5, fielders rightField, runners third->home order 1, first->out at third (rightField, thirdBase) order 2`
  (Retrosheet `S9.3-H;1X3(95)`). The batter reaches first by default.
- Q, the same tag play, out first: `third->home order 2`,
  `first->out at third order 1` (Retrosheet export `S9.1X3(95)`; the
  export leaves out the crossing that does not count, section 11.2).
- F, a force: `fieldersChoice, batter d5, fielders shortstop, runners third->home order 1, first->out at second (shortstop, secondBase) order 2`,
  with the `forceOut` mark. F2 is the same with the two orders swapped.
- F0, F without the `forceOut` mark, which is optional: the runner from
  first is tagged at second before he touches it.
- O, an overslide: F0 with `forceRemovedAtOut` on the runner from
  first's outcome. He touched second, overslid it and was tagged off
  the base. Everything else is as in F0.
- R, a retreat, beside O: the runner from first touched second, then
  retreated toward first, and the shortstop tagged second before he got
  back. The force was reinstated (OBR rule 5.09(b)(6)), so his outcome
  has `forceRemovedAtOut` false, and the record is F0's. O and R share
  destinations, credits, order and the touch of second, and differ
  only in `forceRemovedAtOut`.
- P0, P with no `order` on either outcome.

On prefix X, two double plays at `5@A` with identical destinations
(batter out at first, runner from first out at second, runner from third
`home`) and the `doublePlay` mark:

- M1, batter first: `fieldedOut, batter d4, fielders firstBase, runners batter->out at first (firstBase) order 1, third->home order 2, first->out at second (firstBase, shortstop) order 3`.
  The first baseman steps on first, then throws to second, where the
  runner is tagged.
- M2, runner first, the batter play of M1 (`fieldedOut, batter d4`)
  with these outcomes: `runners first->out at second (firstBase, shortstop) order 1, third->home order 2, batter->out at first (shortstop, firstBase) order 3`.
  The throw to second forces the runner, and the return throw beats the
  batter.
- M1c and M2c, M1 and M2 with the crossing removed (ruling TR7): the
  runner from third has no stated outcome, so he stays by default
  (section 7.7), and nobody crosses. M1c orders the batter 1 and the
  runner from first 2; M2c orders the runner from first 1 and the
  batter 2.
- Mc, the same play with no `order` at all, which ruling TR7 allows
  because nobody crosses. The step tries both orders of its two outs:
  batter first gives a `timePlay` third out, as in M1c, and runner first
  gives `batterBeforeFirst`, as in M2c. The kind is open. McF is Mc
  with the `forceOut` mark: one order makes the out at second a force
  and the other does not, so the step does not check the mark.

On prefix Z, two plays at `5@A`, each `[pitch inPlay, batterPlay ...]`,
with identical destinations (runner from third `home`, batter out at
first), credits and order:

- T0, the batter thrown out before he reaches first:
  `fieldedOut, batter d4, fielders rightField then firstBase, runners third->home order 1, batter->out at first (rightField, firstBase) order 2`.
  The run crosses before the throw beats the batter to first.
- T1, the batter tagged after touching first: T0 with
  `forceRemovedAtOut` on the batter's outcome. He touched first, rounded
  it, and was tagged out at first on the right fielder's throw behind
  him, after the run crossed. Everything else is as in T0, the result
  included, so only the touch differs. A scorer would likely credit a
  hit here; the step does not read `result` to classify the third out,
  so the pair keeps it fixed.

The event field's double-play syntax gives the outs in its own order
[RN: The event field of the play record]; how import reads that order
is section 11.2's unverified row, so no Retrosheet text is given here.

| Ledger | Event | Inn | Out | Bases | Score | Third out | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P | `6@A#0` in play | T1 | 2 | D3 - D1 | 0-0 | | |
| P | `6@A#1` single, run then tag | B1 | 0 | - - - | 1-0 | timePlay, order 2 | |
| Q | `6@A#0` in play | T1 | 2 | D3 - D1 | 0-0 | | |
| Q | `6@A#1` single, tag then run | B1 | 0 | - - - | 0-0 | timePlay, order 1 | |
| F | `6@A#0` in play | T1 | 2 | D3 - D1 | 0-0 | | |
| F | `6@A#1` force at second, run first | B1 | 0 | - - - | 0-0 | force, order 2 | |
| F2 | `6@A#1` force at second, run after | B1 | 0 | - - - | 0-0 | force, order 1 | |
| F0 | `6@A#0` in play | T1 | 2 | D3 - D1 | 0-0 | | |
| F0 | `6@A#1` tag at second before the touch, run first | B1 | 0 | - - - | 0-0 | force, order 2 | |
| O | `6@A#0` in play | T1 | 2 | D3 - D1 | 0-0 | | |
| O | `6@A#1` tag at second after the touch, run first | B1 | 0 | - - - | 1-0 | timePlay, order 2 | |
| R | `6@A#0` in play | T1 | 2 | D3 - D1 | 0-0 | | |
| R | `6@A#1` touch, retreat, second tagged, run first | B1 | 0 | - - - | 0-0 | force, order 2 | |
| P0 | `6@A#1` single, no order | | | | | | refused: `PlayOrderMissing { event: 6@A#1, origins: [first, third] }` |
| M1 | `5@A#0` in play | T1 | 1 | D3 - D1 | 0-0 | | |
| M1 | `5@A#1` double play, batter first | B1 | 0 | - - - | 1-0 | timePlay, order 3 | |
| M2 | `5@A#0` in play | T1 | 1 | D3 - D1 | 0-0 | | |
| M2 | `5@A#1` double play, runner first | B1 | 0 | - - - | 0-0 | batterBeforeFirst, order 3 | |
| M1c | `5@A#1` double play, batter first, no crossing | B1 | 0 | - - - | 0-0 | timePlay, order 2 | |
| M2c | `5@A#1` double play, runner first, no crossing | B1 | 0 | - - - | 0-0 | batterBeforeFirst, order 2 | |
| Mc | `5@A#1` double play, no crossing, no order | B1 | 0 | - - - | 0-0 | none (open) | |
| McF | `5@A#1` as Mc, with the `forceOut` mark | B1 | 0 | - - - | 0-0 | none (open) | |
| T0 | `5@A#0` in play | T1 | 2 | - - D1 | 0-0 | | |
| T0 | `5@A#1` batter out at first before the touch, run first | B1 | 0 | - - - | 0-0 | batterBeforeFirst, order 2 | |
| T1 | `5@A#0` in play | T1 | 2 | - - D1 | 0-0 | | |
| T1 | `5@A#1` batter out at first after the touch, run first | B1 | 0 | - - - | 1-0 | timePlay, order 2 | |

Why. In P and Q the third out is the runner from first, put out at
third. He was forced only to second, so the out is not a force, and the
run counts exactly when the crossing's order is smaller: 1-0 for P, 0-0
for Q. In F and F2 the third out is a force at second, so the run never
counts, whatever the order; the crossing is still recorded. F0 and O
have the same destinations, credits, marks and orders. In F0 the runner
from first is still forced when he is tagged, so his out is a force and
the run does not count. In O he had touched second, which removed the
force, and it was still removed when he was tagged, so the tag is an
out of kind `timePlay`, and the run that crossed before it counts. In R
he had touched second too, but his retreat toward first reinstated the
force (OBR rule 5.09(b)(6), read by the coordinator), so the out at
second is a force and the run does not count. O and R share the touch;
a field that recorded the touch would mark both true and score R 1-0.
Only `forceRemovedAtOut`, the force state at the out, tells O from R
and from F0. In M1 the
batter is out first, which removes the force on the runner from first
(section 7.6), so the tag at second is the third out, of kind `timePlay`,
and the run that crossed before it counts. In M2 the force at second is
the second out and the batter, out at first, is the third, so no run
counts (OBR rule 5.08(a); not in ruling R17). M1 and M2 have the same
destinations and the same `doublePlay` mark; only the order tells them
apart, and a play-wide force mark could not. T0 and T1 have the same
destinations, credits, result and order. In T0 the batter-runner is out
before he touches first, so under OBR rule 5.08(a) (not in ruling R17)
the run does not count, though it crossed first. In T1 he touched first
before the tag, so the third out is `timePlay`, and the run that crossed
before it counts. Only `forceRemovedAtOut` on the batter's outcome
tells them apart; nothing he did after touching first would change it
(section 7.6).

M1c, M2c and Mc have no crossing, so no run depends on the order, and
all three replay to the same state, 0-0 with the half over. With an
`order`, as in M1c and M2c, the step derives the third out's kind and
reports it. Without one, as in Mc, the kind is open: the step reports
none and applies the play, and in McF it neither checks the `forceOut`
mark nor refuses the play (ruling TR7). M1 and M2 keep their crossing,
so each needs its `order`, and without it each is `PlayOrderMissing`, as
P0 is.

### 13.10 Inserts around the first event and a retracted entry

Each act "insert before X" is stored as an insert after W, the entry
just before X in the walk when the act is written (ruling R20; section
6.7). The tables give W for each such act, the anchor stored, and the
effective sequence after the entry. A retracted entry is written in
brackets where the walk passes it, as `[3]`; it contributes no events.

First ledger. Prefix: `1@A`. D1 at the plate.

| Entry | Act as the scorer made it | Anchor stored | Walk after (setup left out) | Effective sequence after | Counts after each event |
| --- | --- | --- | --- | --- | --- |
| `2@A` | record: ball | `1@A` | 2 | 2 | 1-0 |
| `3@A` | record: foul | `2@A` | 2 3 | 2 3 | 1-0, 1-1 |
| `4@A` | record: foul | `3@A` | 2 3 4 | 2 3 4 | 1-0, 1-1, 1-2 |
| `5@A` | insert before `3@A`: ball | `2@A` (W, the anchor of `3@A`, whose first child is `3@A`) | 2 5 3 4 | 2 5 3 4 | 1-0, 2-0, 2-1, 2-2 |
| `6@A` | insert before `3@A` again: foul | `5@A` (W, the last entry of the subtree of `3@A`'s newer sibling `5@A`) | 2 5 6 3 4 | 2 5 6 3 4 | 1-0, 2-0, 2-1, 2-2, 2-2 |
| `7@A` | insert before `2@A`, the first event: ball | `1@A` (W, the setup) | 7 2 5 6 3 4 | 7 2 5 6 3 4 | 1-0, 2-0, 3-0, 3-1, 3-2, 3-2 |
| `8@A` | retract `3@A`, cause scorer | | 7 2 5 6 [3] 4 | 7 2 5 6 4 | 1-0, 2-0, 3-0, 3-1, 3-2 |
| `9@A` | insert before `3@A` (retracted): foul | `6@A` (W) | 7 2 5 6 9 [3] 4 | 7 2 5 6 9 4 | 1-0, 2-0, 3-0, 3-1, 3-2, 3-2 |
| `10@A` | insert after `3@A` (retracted): foul | `3@A` | 7 2 5 6 9 [3] 10 4 | 7 2 5 6 9 10 4 | 1-0, 2-0, 3-0, 3-1, 3-2, 3-2, 3-2 |
| `11@A` | insert before `10@A`: foul | `3@A` (W, retracted; `10@A` is its first child) | 7 2 5 6 9 [3] 11 10 4 | 7 2 5 6 9 11 10 4 | 1-0, 2-0, 3-0, 3-1, 3-2, 3-2, 3-2, 3-2 |
| `12@A` | retract `8@A`, cause scorer, which brings `3@A` back | | 7 2 5 6 9 3 11 10 4 | 7 2 5 6 9 3 11 10 4 | 1-0, 2-0, 3-0, 3-1, 3-2, 3-2, 3-2, 3-2, 3-2 |

Why, by the rule of section 6.7.

- `5@A`: `3@A` is the first child of `2@A`, so W is `2@A`. The new
  entry is `2@A`'s newest child and stands first: 2 5 3.
- `6@A`: `3@A` now has a newer sibling, `5@A`. Under ruling R11's rule
  (anchor on `3@A`'s anchor) the new entry would land before `5@A`,
  giving 2 6 5 3 4. Under ruling R20, W is `5@A`, the entry just before
  `3@A`, and `6@A` becomes `5@A`'s only child: 2 5 6 3 4, with the new
  event immediately before `3@A`. Two inserts before `3@A` in turn come
  out in the order the scorer wrote them.
- `7@A`: before the first event, W is the setup, and the new entry is
  its newest child.
- `9@A`: an insert before a retracted entry lands where its events
  were, before its tombstone and so before its children.
- `10@A`: an insert after a retracted entry anchors on it and stands
  first among its children.
- `11@A`: W is the retracted `3@A`. When `12@A` brings `3@A` back,
  `11@A` is still immediately before `10@A`, which is where the scorer
  put it. Had W skipped the retracted entry and been `9@A`, the effective
  sequence after `11@A` would be the same, but after `12@A` it would
  read 9 11 3 10, with `3@A`'s foul between the insert and `10@A`.

Every row replays without a flag, and the last column gives the count
after each event of the row's sequence (top of the first, no outs,
bases empty, D1 at the plate throughout).

Second ledger, the case of finding N2: an earlier insert-after shares
X's anchor. Prefix: `1@A`. D1 at the plate.

| Entry | Act as the scorer made it | Anchor stored | Effective sequence after | Counts after each event |
| --- | --- | --- | --- | --- |
| `2@A` | record: ball | `1@A` | 2 | 1-0 |
| `3@A` | record: called strike | `2@A` | 2 3 | 1-0, 1-1 |
| `4@A` | insert after `2@A`: ball | `2@A` | 2 4 3 | 1-0, 2-0, 2-1 |
| `5@A` | insert before `3@A`: foul | `4@A` (W, a leaf just before `3@A`) | 2 4 5 3 | 1-0, 2-0, 2-1, 2-2 |

Under ruling R11's rule, `5@A` would be anchored on `2@A` and stand
before `4@A`: 2 5 4 3. Under ruling R20 it lands immediately before
`3@A`.

### 13.11 The asserted batter after an upstream retraction

The case of gate review `mxmf6hdd-e0f2bq`, F1, and acceptance check
TR3(a). Prefix: `1@A`. D1 leads off. Player identifiers are written
`d1`, `d2` in lines and refusals.

On device A:

- `2@A`: the guided pad records D1's strikeout. `record`, parent
  `1@A`, anchor `1@A`, events `[batterPlay strikeout, batter d1]`; the
  pad showed D1 at the plate.
- The scorer types `play,1,0,d2,??,,K` in the raw editor. `checkLine`:
  inning 1 and the top half agree with the state, and the line's batter
  `d2` is the expected batter, so `BatterNotExpected` does not fire.
  The pitches field is empty and the count `??`, so no count check
  applies, and the play makes no third out, so it needs no `order`.
- `3@A`: `record`, parent `2@A`, anchor `2@A`, events
  `[batterPlay strikeout, batter d2]`. The line's batter is stored as
  the asserted batter.

| Event | Inn | Out | Bases | Score | Due | Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `2@A#0` D1 strikeout | T1 | 1 | - - - | 0-0 | D2 | |
| `3@A#0` D2 strikeout | T1 | 2 | - - - | 0-0 | D3 | |

The handoff. Device A encodes the ledger, and its two record lines are:

```text
entry,2@A,1@A,record,1@A,play:K ~batter=d1
entry,3@A,2@A,record,2@A,play:K ~batter=d2
```

Device B runs `receive(empty, file)`. The decoded set equals A's field
by field, `batter` included, and B's replay gives the same two rows.

On device B, the scorer retracts D1's entry:

- `4@B`: `retract`, parent `3@A`, target `2@A`, cause `scorer`.
  `decideRetract` accepts it: the retraction is legal, and an act that
  makes a later event impossible is still written (section 5.4; ruling
  10).

| Event | Inn | Out | Bases | Score | Due | Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `3@A#0` D2 strikeout | | | | | | refused: `AssertedBatterMismatch { event: 3@A#0, stated: d2, expected: d1 }` |

With `2@A` out of force, D1 is due before `3@A#0`. The play asserts
`d2`, so the step refuses it at D2's original reference, entry `3@A` in
its own version, with D2 stated and D1 expected. The current state for
the editors is `initial`, with D1 at the plate and nobody out, and
`stateAt` after `3@A#0` is `StateAfterRefusal { event: 3@A#0, refused:
3@A#0 }`. The scorer can undo `4@B`, or correct `3@A` if D1 in fact
struck out there.

Without the stored batter the step would have nothing to compare: it
would apply `3@A#0` as D1's strikeout, one out, D2 due, and the
scorecard would move the strikeout the scorer typed for D2 into D1's
box with no flag.

## 14. Claims and their checks

Each claim has the test or property that shows it, and an example that
separates it from its nearest weaker or stronger form, which the test
must include. Property tests use generated ledgers from a generator
that writes entries through the decide functions (so they are valid)
and a second generator that breaks them on purpose.

| Id | Claim | Check | Separating example |
| --- | --- | --- | --- |
| L1 | Every act refers to entries by identifier and to no position. | Schema inspection test: walk the `Entry` schema. Every field that refers to another entry has type `EntryId`. No entry field is a number other than `counter` or a number inside event content (a count, a batting slot). | After an insert-before, a correction of the entry the scorer meant still resolves to that entry. A design that stored "event 5" would resolve to the inserted one (section 13.10: correct `4@A` after `5@A` was inserted). |
| L2 | The fold depends only on the set of entries. | Property P1: `foldLedger(permute(L))` equals `foldLedger(L)` for valid ledgers, including ones with a handoff and a retroactive edit. | Sections 13.3 and 13.4 joined into one ledger: a fold that applied entries in arrival order would let a correction that arrived late lose to an older one. |
| L3 | Diagnostics do not depend on arrival order, and independent defects are all reported. | Fixed cases D1 and D2 of section 6.3: every permutation of each ledger, with each entry also repeated once, gives exactly the listed diagnostic, compared as a whole list with every field. Property P2: the breaker injects two independent defects, each from a different check of phases 1 and 2. Every permutation then gives the same full sorted list, and the list holds both defects. | A fold that stops at the first defect it meets gives `[IdentifierConflict]` alone for D1, or a different single refusal under a permutation. A fold that drops a conflicted identifier from phase 2 reports a spurious `MissingReference` from `5@A` to `4@A` in D1. A fold with no multiple-root rule reports D2 as `SetupNotRoot` or as nothing. |
| L4 | An exact duplicate changes nothing. | Property P3: `foldLedger(L ++ [copy of e])` equals `foldLedger(L)`, both the effective events and the diagnostics. | A fold that treated a duplicate as a conflict or as a fork fails. |
| L5 | One identifier with two contents is `IdentifierConflict` with that identifier. | Unit test per field: change one field of a copy (the parent, the anchor, one event) and expect the conflict with its `id`. | A check that compared only the act would miss a copy with a different parent. |
| L6 | Every fork is detected with both children. | Property P4: for any valid ledger and two acts written after the same head by different devices, the fold returns `Fork { parent, children }` with both. | Branches of different lengths (one entry on A, three on B) with different counters: a check that compared the heads' counters would miss it. |
| L7 | Each fold refusal of section 6.9 fires on its own case and reports its identifiers. | One unit test per row of section 6.9. Each asserts the tag with every reported field, and that no other refusal fires. | A missing target that came back as `ReferenceCycle`, or a fork reported as `IdentifierConflict`, fails. |
| L8 | Undo and corrections compose as rulings 10 and 11 say. | Section 13.7 as a test, with the effective events asserted after each entry. Property P5: for any valid ledger and device, an act followed by an undo gives the same effective events as before the act. The act and the undo may come from any two devices (2026-12-30). | An undo of a correction that left the correction in force; an undo that redid the previous undo; a correction of a retracted entry that was accepted. |
| L9 | Corrections pick the newest version in force. | Unit test: two corrections C1, C2 of X. Retracting C2 gives C1's content; retracting C1 instead gives C2's. | A rule that took the last correction written and ignored retraction would keep C2 after C2's undo. |
| L10 | Game order is RGA's order, and an insert before X, stored as an insert after the entry before X (ruling R20), lands immediately before X. | Section 13.10's two tables as tests, with the sequence asserted after every entry. Property P6: for any ledger written by the decide functions through any sequence of the scorer's acts (appends, inserts before or after, retractions, undos), take each entry N written as an insert before X, and the walk of section 6.7 with retracted entries included. (a) In the walk just after N is written, N immediately precedes X. (b) In the walk after every later entry, N still precedes X, and every entry between them is a descendant of N in the game-order tree, so it was written after N. A retraction or an undo leaves every anchor as it was, so it never puts an entry between them. When neither N nor X is retracted and no descendant of N with events lies between them, N's events are immediately before X's in the effective sequence. | An order by counter alone puts every insert at the end and fails (a). Ruling R11's rule (anchor on X's anchor) passes a test with only appends and fails (a) in 13.10's second table, where it gives 2 5 4 3. An anchor on the entry before X that skips retracted entries passes the effective-sequence check while the retraction stands, but P6 walks with retracted entries included, and there the walk just after `11@A` is 9 11 [3] 10, so the rule already fails (a) at `11@A`. It fails (b) as well in 13.10's first table at `12@A`: `3@A` comes back between `11@A` and `10@A`, and `3@A` was written before `11@A`, so it is not its descendant. The generator also undoes random retractions so that (b) is exercised on walks where retracted entries come back into force. The weaker form, "N precedes X" alone, accepts R11's 2 5 4 3 and so does not separate. The stronger form, "N stays immediately before X", fails a correct implementation: an insert after `5@A` in 13.10's second table becomes `5@A`'s child and gives 2 4 5 6 3, and an append whose anchor is N, written when X is a retracted entry at the end of the walk, does the same. Both new entries are descendants of N, so (b) holds. |
| L11 | `parents` is merge-ready with no format change. | Unit tests: the handoff codec round-trips an entry with two parents (`5@A+6@B`); the first core's fold refuses it as `MultipleParents { entry, parents: [5@A, 6@B] }`, together with the `Fork` that two resolved parents always imply (found by T02: both descend from one setup, so some entry between has two children). | A design with a single `parent` field could not decode the two-parent entry at all, so a merge would need a version 2. |
| L12 | Inserts name entry boundaries only, and a change inside a multi-event entry is a correction with the full new event list (ruling R31). | Schema inspection test: every case of `RecordPlace` and `RecordIntent` holds an `EntryId` and no item index. Section 13.1's pitch inside `9@A` as a test: `decideCorrect` writes `10@A` with all five events, every row is asserted, and undoing `10@A` gives back the first table's rows. Property P18: for any ledger and any multi-event entry X, `decideRecord` with an insert before or after X places the new events before all of X's events or after all of them, never between. | A design with an item index in the place would let the scorer put the strike between `9@A#0` and `9@A#1` with no correction, and then an index that a later correction of `9@A` shifts would name a different event. Either insert that the decide function can write puts the strike at 1-1 before the first intentional ball or on Ripken, and the rows differ from the corrected table. |
| R1 | Replay is the left fold of `step` over the effective events. | Unit tests per worked example, with every row of section 13 asserted. | A replay that started each entry from a fresh plate appearance would show 1-0 at `9@A#0` in section 13.1, where the right count is 2-0. |
| R2 | Replay of a prefix equals the state at that point. | Property P7: for every k, the final state of `replay` over the first k events equals row k of the full scan. The generator yields only games where at least one k has a state different from the final one. | A replay that always ran to the end would pass on games whose state never changes. The generator excludes those, and section 13.1 at `8@A#1` (runners on second and third) differs from its end (bases loaded). |
| R3 | Replay stops at the first refused event and gives its reference. | Section 13.4 as a test: `refused` at `8@A#1`, then `afterError { refused: 8@A#1 }` on each later row. Property P8: put an impossible event at a random place and expect the same shape. | Replay that skipped `8@A#1` would show state for `9@A#0`. Replay that applied half the passed ball would show Dwyer on second. After an insert-before ahead of the refused event, the flag still gives `8@A#1`. |
| R4 | `step` is total and never applies part of an event. | Property P9: for generated states and events, `step` returns an `Applied` (the next state, with a resolution exactly for a play) or an inconsistency and never throws. For generated multi-runner plays whose last outcome alone is impossible, it returns the inconsistency. | A step that moved runners one at a time (the trailing runner first) and stopped at the bad one would return a state with Dwyer on second in section 13.4. |
| R5 | Each inconsistency of section 8.6 fires on its own case with the event's reference. | One unit test per row of section 8.6. | `RunnerNotOnBase` reused for `RunnersOnOneBase` fails. |
| R6 | One destination per runner, with `order` on a third-out play that has a crossing, is enough for state, and the crossing is recorded apart from whether the run counts. | Section 13.9 as a test, every row with the third out's derived kind, read from the `resolution` of the play's `applied` row (section 8.7). P gives 1-0 and Q gives 0-0 with the same destinations. F and F2 give 0-0, and the crossing stays in the record. M1 gives 1-0 and M2 gives 0-0 with the same destinations and marks. F0 gives 0-0 and O gives 1-0, and the two differ only in `forceRemovedAtOut`. O and R side by side (review `mxpda0mu-hvx9st`, F2): R gives 0-0 with `force`, O 1-0 with `timePlay`, and they differ only in `forceRemovedAtOut`, though in both the runner touched second. T0 gives 0-0 with `batterBeforeFirst` and T1 gives 1-0 with `timePlay`, and they too differ only in `forceRemovedAtOut`, here on the batter's outcome. P0 is `PlayOrderMissing`. With the crossing removed (ruling TR7), M1c gives `timePlay` and M2c `batterBeforeFirst`, both 0-0. Mc and McF are applied with no kind reported, 0-0. McF's `forceOut` mark draws no `MarkInconsistentWithOuts`. M1 and M2 with their orders removed are `PlayOrderMissing`. A unit test per case of `ForceRemovedInvalid` (the flag on F0's `home` outcome; on the out at home of a runner from third with only first and third occupied, who is not forced; on the batter's out at second). T0, T1, O and R round-trip through the handoff, T1 with `~forceRemoved=BX1`, O with `~forceRemoved=1X2`, and R with no `~forceRemoved=`. Property P14: for generated third-out plays, a swap of the orders of a crossing and a non-force third out flips whether that run counts. The same swap never changes the result when the third out is a force or the batter before first. Take a generated third-out play whose third out is a forced runner's out at or before his forced base, with a crossing ordered before it. Then `forceRemovedAtOut` on that runner turns the third out's kind from `force` to `timePlay`. The run counts once the flag is set. The same holds for a third out that is the batter's out at first: the flag turns `batterBeforeFirst` into `timePlay`. Destinations and orders stay as they were. The generator always includes the pairs F0 with O, O with R, and T0 with T1. | A record with destinations only cannot tell P from Q or M1 from M2. A record with destinations and order cannot tell F0 from O, or T0 from T1. A field that recorded the touch, as the previous draft's `touchedForcedBase` did, is true on both O and R and scores R 1-0, a run rule 5.09(b)(6) denies. A touch field valid only for runners on base, as in an earlier draft, cannot record T1 at all, and the step then scores 0-0 for a run that counts. A record that stored "the run counts" could not express F's crossing, and a play-wide force mark would classify M1's third out as a force. A step that required `order` on every third-out play refuses Mc, which ruling TR7 allows; one that guessed a kind for Mc (say, from the order the outcomes are listed in) would check McF's mark against a guess. |
| R7 | Defaults are recomputed; stated outcomes are not. An outcome is stated when the play lists it or gives it an `order`, whoever wrote the play. The step checks every stated outcome the same way (ruling TR4). | The first two cases of section 13.4 as tests. Section 13.4's fourth case as a test (acceptance check TR3(b)): the imported ledger replays with every row applied and the run counted; after `7@A`, the walk at `4@A#0` is applied with D1 staying on third, and `6@A#0` is `refused` with `RunnerNotOnBase { event: 6@A#0, origin: second }`. A schema inspection test finds no field on `RunnerOutcome`, `BatterPlay` or `Entry` that records who stated an outcome. A handoff round trip of a `63` play whose order includes the batter's out restores that outcome as stated, with its `order` (section 11.3). | A design that stored defaults would keep the walk's resolved play unchanged after the passed ball is removed. In the fourth case it would refuse the walk at `4@A#0` instead of the play at `6@A#0`. A design whose handoff wrote only the Retrosheet text of the `63` play would decode the batter's out as a default and lose its `order`. |
| R8 | Each half-inning that has ended balances. | Property P10: a half-inning has ended when it reaches three outs, when the game ends in it on the winning run (section 8.5), or when an accepted `gameCalled` ends the game in it. All three are checked; a half still open at the end of the replay is not. Every batter who completed a plate appearance in the half, plus the placed runner if there is one, ends in exactly one terminal category: scored a run that counts, put out, left on base at the end of the half, or crossed the plate on a play where the crossing did not count (section 7.6, and runs after the winning run, section 8.5). Left on base means safe on a base among the resolved outcomes of the half's last event, or on a base before it if that event is not a play; for a third out that is the runners the third out strands, for a winning run or a call it is the runners on base when the game ends. So the completed plate appearances plus the placed runners equal the sum of the four categories. A plate appearance that ended with no result (section 8.4) is not a completed one, since that batter comes to the plate again. A pinch runner takes over his predecessor's place and adds none. The idea of the check is the box-score proof of OBR rule 9.03(c) (not in ruling R17); the four categories are this design's own, and the half-inning form is adapted from it. Fixed cases: section 13.2 (3 completed = 0 runs + 3 put out + 0 left + 0 crossed) and section 13.9's play Q (5 completed: D1 to D5 = 0 runs + 3 put out, D2, D4 and D3, + 1 left, D5 + 1 crossed, D1). Two ended halves with no third out. The called top of the sixth of section 13.8's prefix A has no completed plate appearance: 0 = 0. An illustrative walk-off, bottom of the ninth tied 1-1, no one out: H1 walks, H2 singles (H1 to second), H3 singles and H1 scores the winning run, with H2 to second and H3 on first. 3 completed = 1 run + 0 put out + 2 left (H2 and H3) + 0 crossed. The same with H2 also stated `home` on H3's single gives 3 = 1 + 0 + 1 + 1, since the crossing after the winning run does not count. | A step that lost a runner on a multi-runner play breaks the balance. A balance that counted left on base only at a third out gives 3 against 1 on the walk-off. A balance over every batter who came to the plate gives 4 against 3 in section 13.2. A balance with no category for a crossing that did not count gives 5 against 4 on play Q. |
| R9 | Awarded advances replay with occupied bases, an unstated runner on a play with no award stays, a dead-ball award is exact, and a live-ball award is a minimum. | Every row of the table in section 7.7 as a test, which asserts the resolved play and the runs, or the refusal with every field. `DGR.1-H` and `HP.1-3` are `OutcomeConflictsWithAward`; `DGR.1-3` and `W.1-3` are applied. Section 13.8's prefix C asserts the home run's award inside a full replay. | A default table with only batter defaults leaves the runner on first after `HR` and scores 1, not 2; a `DGR` with no batter default refuses or leaves the batter at the plate; a default of "every runner advances as far as the batter" scores the runner from first on `S8` instead of refusing it. A rule where a stated outcome always wins, as in the previous draft, accepts `DGR.1-H` and scores 1, a run the ground rule forbids. A rule that treated every award as exact refuses `W.1-3`, where the runner went beyond his award on a live ball. |
| R10 | Lineups follow OBR rules 5.10(a), 5.11(a) and 5.11(b). | Section 7.8's double switch beside its swap. The double switch's run is applied. At Detroit's next pitch P1 and L1 have left, with P2 in slot 5 and L2 in slot 9, and the pitch is applied. The swap's first substitution is refused with `BattingSlotChanged { team: visitingTeam, player: S, held: 1, named: 2 }`. The same pair in the other order is refused at T's substitution. A further case: the rule 5.11(b) player, replaced as DH and still pitching, given a batting slot by a substitution, is `BattingSlotChanged` with the DH slot as `held`. One accepted `start` test for each kind of lineup in section 7.8: no DH, a separate DH, and the starting pitcher as DH. One refused test for each `IllegalLineupReason` value, with its team and reason. One step test for each DH transition in section 7.8, which asserts the DH status and the batting slots after it. The two examples at the end of section 7.8 as sequences: in the second, the move of D7 to the mound is applied with status `ended`. After it D7 is in slot 7 and at pitcher, and Detroit's next pitch is applied, at which Morris has left. The same run with a second substitution moving Morris to first base in the first baseman's slot keeps Morris in the game, at first base in that slot, and the first baseman has left; Detroit's next pitch is applied. The same run with a substitution giving the DH role to D7 is `PitcherAsDesignatedHitterAfterStart` with its team and player. A re-entry test: under no DH, PH bats for the home left fielder, PH's first pitch is applied, and at the top of the next inning a substitution putting the left fielder back into his slot at left field is `ReentryNotAllowed` with his player. Two step tests of a pinch hitter for a fielder, from section 7.8's timing rule. Test (a): under no DH, PH bats for the home left fielder in the bottom of an inning. Every later event of that half is applied with left field vacant. At the top of the next inning a substitution moves PH to left field. The visitors' first pitch is applied. Test (b): the same ledger without that substitution. The visitors' first pitch is refused with `DefenseIncomplete { team: homeTeam, positions: [leftField] }`, and every row before it is applied. Section 13.6 asserts that the pinch runner for the DH is accepted at `60@A` and `61@A`. | A check of "nine distinct batters and nine filled positions" accepts a no-DH lineup whose batters and fielders differ. A check that keeps the pitcher out of the order under the DH refuses the rule 5.11(b) card. A check at the next pitch for both teams refuses test (a) at the pinch hitter's own pitch. A check that never looks at the team that takes the field accepts test (b). A rule that refused any DH taking the mound after the start, as in the previous draft, refuses D7's legal move under rule 5.11(a). A rule that let the DH keep his role on the mound accepts the refused case and leaves one player in both roles. A rule under which a player already in the game displaces nobody, as the previous draft's general rule said, keeps Morris in the game with no position and no slot, so a later substitution could bring him back, which rule 5.10(d) forbids; the test asserts that a substitution naming Morris after Detroit's next pitch is `ReentryNotAllowed`. A rule that removed the displaced pitcher at once refuses the move of Morris to first base. A rule that ended the batting team's run only at its next pitch in the field accepts the left fielder's re-entry. A rule under which a player already in the game gives up his old slot for any new slot a substitution gives him, as the previous draft's said, accepts the swap of S and T, since B = F holds and nobody leaves. |
| R11 | An early call is accepted only outside the three cases of rule 7.02(a), each refused by its own name. | Section 13.8 as a test: prefix A accepted, prefix B `GameNotYetOfficial`, prefix C `CalledWithVisitorsLeadUnanswered`, prefix D `CalledGameTied`, each with its fields. | A step that accepts any regulation, untied game accepts prefix C. A step that reports every suspension as `GameNotYetOfficial` fails the field assertions of C and D. |
| R12 | The step checks each batter play against the pending result of the last known pitch, on every replay, and accepts any play after an unobserved one. | Section 13.4's third case as a test: `refused` at `8@B#0` with `pending: pitchHitBatter` and `result: single`, every earlier row applied. The first control (`7@B` corrected to `[pitch unknown]`) applies the single. The second control keeps `9@B` and adds `10@B`, which corrects `8@B` to the hit by pitch; it applies every row with D1 on first. A ledger built by hand (the decide function refuses to write this correction, section 5.4) that corrects `8@B` to the hit by pitch and leaves `7@B` in play gives `refused` at `8@B#0` with `pending: ballInPlay`, `result: hitByPitch`. Property P17: for generated plate appearances and batter results, the step applies the result exactly when section 8.3's table admits it for the pending result, and a correction that changes only the last pitch's outcome changes the replay row of the batter play accordingly. A unit test per value of `PendingResult`, and `PitchAfterPlateAppearanceEnded { pending: ballInPlay }` for a pitch after `X`. | A step that checked only the count accepts the single after the hit batter, since both leave 2-2. A check that ran only in `checkLine` passes every raw-line test and accepts section 13.4's third case, which no raw line wrote. A step that demanded an in-play pitch before every hit refuses the control with `[pitch unknown]`, and refuses section 13.1's prefix, whose plays have no pitches. |
| R13 | A setup that `start` refuses is reported by replay with the setup entry's identifier, and opening and exporting surface it (ruling R14, section 8.7). | Unit tests on three ledgers whose setup `1@A` repeats a batter: (a) the setup alone; (b) the setup and section 13.1's `2@A` to `7@A`; (c) a legal `1@A` with `2@A` to `7@A` and `8@A`, a `correct` of `1@A` whose replacement repeats a batter. The tests build these ledgers directly, since the decide functions refuse such a setup before writing it (section 8.10); a ledger can still hold one when it comes from another program. For each: opening it (`decodeLedger` of its handoff text, then `foldLedger`, then `replay`, in a test under `test/features`) gives `setupRefused` with `IllegalLineup { setup: 1@A, version, team, reason: duplicateBatter }`, where `version` is `1@A` for (a) and (b) and `8@A` for (c). Its `events` are empty for (a) and `2@A#0` to `7@A#0` for (b) and (c). `projectForExport` gives `ExportOfRefusedSetup` with the same identifiers, and `lineContext` at the end of the game gives `RecordAfterSetupRefused`. `stateAt` (section 8.7), at the start and after each listed event, exposes no state. It gives `StateOfRefusedSetup { setup: 1@A, version }`, where `version` is `1@A` for (a) and (b). For (c) it is `8@A`, the refused correction of the setup (acceptance check TR3(c)). Undoing `8@A` in (c) gives `replayed` with every row applied, and `stateAt` then returns states. A unit test of `start` asserts that it copies `entry` and `version` from the `EffectiveSetup` it is given (section 8.2). | A replay that returned an empty list of rows for (a) would show a valid game with no events, and export would write it. A replay that reported the refusal at the first event's row would have no row for (a) and would name `2@A#0`, an event with nothing wrong. One that named the setup but not the version would hide that (c)'s correction broke the lineup. A `stateAt` that returned `start`'s state for a refused setup, or that named only the setup entry, would show a state for (a) or hide (c)'s correction. |
| R14 | Every batter play stores its asserted batter, and the step refuses a play whose asserted batter is not the expected one, on every replay (gate review `mxmf6hdd-e0f2bq`, F1). | Section 13.11 as a test (acceptance check TR3(a)). The test writes `2@A`, then `3@A` through `checkLine` from the raw line. It round-trips the ledger through `encodeLedger` and `decodeLedger` and compares the sets, `batter` included. It writes `4@B` by `decideRetract` on the decoded ledger. Replay then gives one row: `refused` at `3@A#0`, version `3@A`, with `AssertedBatterMismatch { stated: d2, expected: d1 }`. A control: the same ledger with `4@B` undone applies both rows. A step test of a pinch hitter who enters mid-count and then makes the batter play with himself asserted is applied. | A design that derived the batter only applies `3@A#0` as D1's strikeout with no flag. A check made only in `checkLine` passes every raw-line test and misses this case, where the retraction came after the commit. A handoff that dropped `batter` would decode `3@A` with no assertion and replay it as D1's on device B. |
| C1 | The count comes from the pitches. | Property P11: the count from `countStateAfter` equals a direct count of the pitch outcomes under the table of section 8.3, for generated pitch lists. | A count that added a strike for every foul fails on `F F F`. |
| C2 | A raw line's count is checked as section 8.8 says, with the class of the field set by the field alone. | Every accepted and refused example in the count table of section 8.8 as a test, each refusal asserted by name and fields. `31,BBCX` and `31,X` give `PitchesShortOfCount`. `21,BBBCX` gives `CountMismatch`. `21,BUCX` passes, as does `02,CCUX`. More cases have pitches already recorded, and each asserts the events the act writes and that replay of the ledger with them applies every row with no flag. After recorded `B B B B`, the line `30,BBBB,W` writes only `batterPlay walk`. After recorded `B B`, the same line writes two balls and the batter play. After recorded `B B B B`, `30,,W` writes only `batterPlay walk`, no `observedCount`, and replay applies the walk at 4-0. After recorded `B B C`, `31,` with event `S8` writes `observedCount 3-1` and the single. After recorded `B C X`, `11,,S8` writes only the single. After recorded `B`, `00,,S8` is `CountMismatch { stated: 0-0, derived: 1-0 }` and writes nothing. After recorded `B B B B`, `40,BBBB,W` is `CountMismatch`. The two lines of section 8.8's cut-short list write the events listed there. The checkpoint table of section 8.8 (review `mxpda0mu-hvx9st`, F3) gives one test per kind of line, each asserting both the check and where any `observedCount` lands. Section 13.1's passed ball typed as `10,I.,PB.2-3;1-2` passes at 1-0 with `8@A`'s events. `00,I.,PB.2-3;1-2` is `CountMismatch { stated: 0-0, derived: 1-0 }`. `21,BUC,WP.1-2` puts its `observedCount 2-1` after `C`, before the wild pitch. After recorded `B C`, `21,BCB,NP` writes one ball. After recorded `B B C`, `21,,WP.1-2` writes only the wild pitch. | A check that read every line before its last pitch would refuse the typed passed ball at 0-0 as `PitchesShortOfCount`, and would refuse `21,BUC,WP.1-2` as `CountMismatch`, since its set before `C` is 2-0 and 1-1. A check that validated at the checkpoint but placed the `observedCount` before the last pitch would replay that line at 2-2. A check that read the count after the last pitch would refuse `30,BBBB,W` with nothing recorded: after the fourth ball the count is 4-0, not 3-0. (`31,BBBCX` does not separate it, since `X` leaves 3-1 as it was.) A check that started from the count after `recorded` when the continuation has no pitch would refuse `30,BBBB,W` after recorded `B B B B`. Its set would be 4-0, a count with four balls, which the check drops. A check that kept 4-0 instead would accept `40,BBBB,W`. An absent-field check that always wrote an `observedCount` with the field would write 3-0 after `B B B B`, and the step would then refuse the walk. A case (a) that matched the count alone, without the last pitch's kind, would accept `00,,S8` after recorded `B` and write a single that replay applies after a ball with no in-play pitch. A check that treated a complete field short of its count as cut short would accept `31,BBCX`. A partial check with no foul branch for `U` would refuse `02,CCUX`: its set after `C C U` would be 1-2 alone. (`30,BUCX` does not separate it: below two strikes a foul is a strike, and both checks give 2-1 and 1-2.) |
| C3 | Recorded pitches are a prefix and never rewritten or written twice. | Unit tests: section 13.1's line passes and writes three pitches and the walk; `play,1,1,murre001,30,B.III,IW` against the recorded `I.` is `PitchPrefixMismatch`; the three lines of section 13.5 give, in turn, two new pitches and the walk, `PitchesShortOfCount { stated: 3-0, derived: 1-0 }`, and `PitchPrefixMismatch`. Property P15: for a generated open plate appearance and a generated whole line that extends it, the events written are exactly the items after the recorded ones, and the effective pitches afterwards equal the line's. | A diff-based merge would replace the recorded intentional ball. A rule that appended the whole line would write `B B` twice in section 13.5. A `checkLine` given only the state could not tell `I.` from `B.`. |
| H1 | A handoff round trip keeps the whole ledger. | Property P12: `decodeLedger(encodeLedger(L))` equals `L` entry for entry and in order, for schema-generated entries and for two-device games written through the decide functions, whose decoded ledger also replays to the same rows, the open count included. Property P20: every one-field variation of every event kind, of the entry and of the setup, each vocabulary value and each optional field present and absent, comes back exactly; the list is built from the schemas and its size pinned. A fixed version 1 file written by hand. Sections 13.3, 13.9 (P and Q) and 13.11 through the text, and the two intentional walks after an unknown pitch (T07b). | A handoff that kept only effective events would lose `4@A`'s first version in 13.3. One that wrote keys in schema order would change the file when a schema changed, and the fixed file would show it. |
| H2 | A newer format version is refused. | Unit test: header version 2 gives `NewerFormatVersion { found: 2, supported: 1 }`. | A file of version 2 whose body also has an unknown entry kind must give the version refusal. A reader that parsed the body first would report a syntax error. |
| H3 | Ledgers of two games are never combined. | Unit test: `receive` of ledgers with different game identifiers gives `DifferentGames` with both, among them two games begun on one device with the same lineups (T07a). | A union without the check would report `SetupNotRoot` or `Fork`, the wrong refusal. |
| C4 | Each line refusal of section 8.8 fires on its own case. | One unit test each for `ContextMismatch`, `BatterNotExpected`, `PitchPrefixMismatch`, `RunnerPlayNotRecorded`, `CountMismatch`, `PitchesShortOfCount`, `IntentionalWalkSignalUnreadable`, `RecordAfterError` and `BattingOutOfTurnNotSupported`, with its fields asserted. An `NP` line whose pitches field repeats the recorded items exactly succeeds with no events, and `decideRecord` with it returns none and writes nothing (ruling TR6). | A raw line with the wrong batter reported as `ContextMismatch` fails, and so does `31,BBCX` reported as `CountMismatch`. |
| C5 | A signaled intentional walk awards first at any count below four balls and three strikes. The pitches before it stay, with their count. Its `V`s add no pitch to the record. | Section 13.1's last trace as a test, every row asserted, and the walk's `before` count 1-1. Step tests: `intentionalWalkSignaled` at 0-0 with no pitch, at 3-2, and at an unknown count are applied; at 4-0 it is `PlayInconsistentWithPitch { pending: fourthBall }`, and after an in-play pitch at 1-1 it is `PlayInconsistentWithPitch { pending: ballInPlay }`; a pitched `intentionalWalk` at 1-1 is `WalkWithoutFourBalls`. The three lines of section 8.8's signaled-walk list, each with the events it writes, and `??,BCVVV,IW` refused as `IntentionalWalkSignalUnreadable`. The trace's export is `exportComplete` and re-imports to its rows, the walk at 1-1 included. A ledger with `pitch unknown`, then `batterPlay intentionalWalkSignaled`, is applied with no flag and kept by a handoff round trip as the signaled walk (claim H1); its export is `exportIncomplete`, with the walk in `leftOut` with `reimportRefused` (section 11.5), and no line of the exported file has count `??` with an `IW` after a run of `V`. | A step with one rule for both intentional walks either refuses the 1-1 award or accepts a pitched intentional walk at 1-1. An exporter that wrote the unknown-count walk as `??,UVVVV,IW` (or any line with `??` and a `V` run) would produce a line its own importer refuses. One that dropped the walk without listing it would fail property P16. One that left the walk out and reported the file complete fails promise 4 of section 11.5. A reader that wrote every `V` as an automatic ball would record 4-1 for the trace, and a later correction of the ball to a strike would then leave the stored balls wrong. A reader that took the count at the award would refuse the real files' `31,BCVVV,IW` as `CountMismatch`, and one that read the run's length from the count field would read the real files' `30,VVVV,IW` as three thrown balls and an award at 3-0. |
| F1 | The Retrosheet event codec round-trips the subset. | Property P13: for generated play records in the subset, decode of encode is the identity. | An encoder that dropped `(NR)` passes on plays without marks. The generator covers every mark and parameter of section 7.5. |
| F2 | The export accounts for every effective event exactly once: in the `sources` of one written record, or in `leftOut` with a reason (section 11.5, promise 3). | Property P16: for generated games, every effective event is in the `sources` of exactly one record or in `leftOut`, never in both and never in neither, for complete exports and incomplete ones alike. The generator includes signaled walks at known and unknown counts, comments between pitches, substitutions before a plate appearance's first pitch, extra half-innings, and called games. Fixed cases: claim C5's walk at an unknown count, which is in `leftOut` with `reimportRefused`; section 13.8's prefix A, whose `gameCalled` is in `leftOut` with `notInSubset`; and the export tranche's first two test cases (section 15), each event of which the test finds in exactly one place. | A projection that skipped a record without listing its events loses them from the union. One that listed an event as left out after a record already wrote it counts it twice. One that dropped the events it was holding for a record that then failed, as in the second test case of section 15, has them in neither place. |
| F6 | Every record the export writes re-imports and replays to the original game state at its point, with no refusal. An event export cannot write so is never written altered: it is in `leftOut` with its `EventRef` and a reason. A left-out event that changes the game state makes the export incomplete (section 11.5, promises 1, 2 and 4). | Property P19: for generated games that replay with every row applied, `projectForExport` gives a result in which (a) decoding the encoded file and running `importEventFile` on it replays with no refusal, and the state after each record's last source equals the original state after that event in every field of section 8.1 but the `EventRef`s; a record without events is checked at the point the export tranche fixes for it (section 15); (b) every entry of `leftOut` has a `LeftOutReason` value, and no written line holds an altered form of a left-out event; (c) the result is `exportIncomplete` exactly when some event in `leftOut` other than `gameCalled` has a replay row whose state after differs from its state before. The generator includes third-out plays with and without a crossing, a touch or an order. It includes substitutions, extra half-innings with a placed runner, comments, called games, and signaled walks at known and unknown counts. Fixed cases: each of section 13.9's plays on its prefix. P, Q, F, F2, F0, R, M1, M2, M1c, M2c, Mc, McF and T0 are written. O and T1 are in `leftOut` with a re-import reason, so the export is incomplete. Further fixed cases: claim C5's walk at an unknown count; section 13.8's prefix A, complete with its call left out (owner, 2026-12-15); and, if the tranche's export leaves comments out, a game whose only left-out event is a comment, which is complete. | An exporter that dropped O's counted run would write a file that replays 0-0 where the game was 1-0, and (a) fails. One that wrote O with the run would write a line its importer refuses. One that left O out and reported the file complete fails (c). A check that only listed O and T1 by shape would miss a play nobody listed; the property tries every written line. A rule that made every left-out event mark the export incomplete would fail the comment case, and one that ignored left-out events would pass O as complete. |
| F3 | Export agrees with `cwevent`. | The differential check of section 11.4: every `play` record `cwevent` reports agrees with replay at the same point, every allowed difference is a named rule, and a failure gives the record's source `EventRef`s. | A check of the final score alone would miss a wrong out count in the middle of an inning. The comparison is per record. |
| F5 | Format decodes syntax only, and every state-dependent import decision is made in Features, the same way for a pasted file and a typed raw line (ruling R8, section 8.11). | Unit tests on `importEventFile` with synthetic `DecodedEventFile` values: section 13.1's game imports to a ledger whose replay equals section 13.1's rows; a synthetic file of section 13.6's game with its two `radj` lines imports with them checked, and the ledger holds an entry for none of them; the same file with the `radj` naming another player is `ImportRefusal { line, refusal: PlacedRunnerMismatch { stated, derived } }` with that line's number; a `radj` line in a half with no placed runner gives `derived: none`; a `ladj` line is `BattingOutOfTurnNotSupported` with its line; a file whose `start` records repeat a batter is `IllegalLineup` at `setupLine`. Each refusal test asserts that no ledger is returned. For each third-out line of claim F4, `checkLine` on it as a typed line and `importEventFile` on a file holding it give the same events or the same `PlayOrderNotDerivable`. Format tests decode the same lines with no game state given. Two files import as a ledger holding the setup entry alone, a success (ruling TR6). One has `start` records with no `play` record after them. The other has the setup and one `NP` line for the leadoff batter with an empty pitches field, which adds nothing; the test asserts that `decideRecord` returned none for it. The matching `radj` case stays on section 13.6's game above, the matching half of claim V2's pair. | An import that checked `radj` in Format could not see the derived runner. An import that wrote the `radj` runner as an event would keep a runner the next replay also places. An import that returned the ledger up to the bad line would hand the scorer half a game with no error. An import that passed `checkLine`'s empty list to a record write would build a `record` entry with no events, which section 5.3 forbids. A `normalizePlay` used only by import would leave a typed third-out line with no `order`, and the step would refuse it as `PlayOrderMissing`. |
| F4 | Import of a third-out play with a crossing reads the force from the order of outs it takes from the event field (section 11.2). A runner the line does not list has no stated outcome, and import never records a crossing the line does not state (ruling TR8). | Unit tests on decoded third-out lines from the three prefixes of section 13.9; their exact Retrosheet text waits on section 11.2's unverified order row. An M1-shaped line (batter out at first, then the runner from first out at second for the third out, run from third listed) imports with `forceRemovedAtOut` false, orders batter 1, run 2, runner 3, and replays to 1-0 as M1 does. An M2-shaped line with no `-H` imports with no `order` and the runner from third unlisted, as Mc, and replays to 0-0 (ruling TR7). An F-shaped line with no `-H` imports with the runner from third unlisted: he has no stated outcome and no `order`, no outcome of the play has an `order`, and the replay gives 0-0, the state F gives (ruling TR8). An F0-shaped line with the run listed (the runner from first out at second for the third out, nobody out before him) is `PlayOrderNotDerivable { rawLine }`. From prefix Z, a T0-shaped line with no `-H` imports with `forceRemovedAtOut` false. It has no `order`, its one out is derived as `batterBeforeFirst`, and it replays to 0-0, and a T1-shaped line with the run listed is `PlayOrderNotDerivable { rawLine }`. | An import that tested the force at the start of the play would refuse the M1-shaped line, though its order already explains the run. An import that never refused would read the F0-shaped line as F0 and drop the run the file lists. An import that gave every unlisted runner an `order` after the third out, as the previous draft did, would store a crossing the F-shaped line never states. |
| V1 | No vocabulary value is written twice, and no string is a value of two vocabularies unless one refers to the other's entry (ruling TR5; acceptance check TR3(d)). | The ESLint vocabulary rule, with each vocabulary registered as it lands. A unit test under `test/domain` imports every vocabulary object of section 9 and asserts that no string is a value of two of them, except the `Base` values that `PlateBase` and `RunnerOrigin` spread from `Base`, which the test checks are the same entries. A second test asserts that the name lists registered in `eslint.config.js` are pairwise disjoint. | A module that wrote `"first"` as a literal passes a check of `Schema.Literals` arguments alone. The vendored rule also bans the values as string literals (`effect-v4` skill, "Closed vocabularies"). The lint alone misses two vocabularies of one module that share a string, as `PitchOutcome` and `PendingResult` did with `inPlay`, since a module may spell its own names; the disjointness test catches it. |
| V2 | One Domain type, `PlayerId` from `src/domain/players.ts`, identifies every player, so the lineup, the radj runner and the comparisons between them agree (acceptance check TR3(e)). | Schema inspection test: every player field of `Lineup`, `Substitution`, `BatterPlay`, `RunnerOnBase`, `DecodedRecord` and the refusals of sections 8.6 and 8.8 has type `PlayerId`. The radj cases of claim F5 as the matching and mismatching pair: the file's `radj` player equal to the placed runner's `PlayerId` is accepted. Another player's is `PlacedRunnerMismatch { stated, derived }` with both `PlayerId`s. Section 13.11 as the pair for the asserted batter. Before `4@B` the stated and expected `PlayerId`s match, so the play is applied; after it they differ. | A design that compared names, or a decoder-only identifier type for `radj` beside a lineup type of its own, would let one player fail to match himself, or two players with one name match. |

Property-based tests the implementation tranches will write: P1 to P20
above, named in each tranche's plan. Their generators live in
`test/support` and produce ledgers only through the decide functions,
plus a breaker that injects one named defect at a time.

## 15. Later work

| Work | What this design leaves in place |
| --- | --- |
| Scoring credit and statistics | Every fact of section 8.9 is derivable; `responsibilityOverride` and the run and RBI marks are stored. |
| Merge of concurrent ledgers (approach C) | Lamport identifiers, references by identifier, `parents` as a set so an entry can record every head it saw, RGA order and the LWW register (section 6.10), all in format version 1. Still to design, as fold rules over facts version 1 already stores: retraction concurrent with correction, and undo across branches. |
| Recovery from a fork under the baton | The fork refusal reports both children; section 16 asks what the scorer does next. |
| Redo (undo of an undo) | A `retract` of an undo entry is already well defined by section 6.5; only the decide function and its UI are missing. |
| Batting out of turn (OBR rule 6.03(b), `ladj`) | The reserved event kind `battingOrderAdjustment` and the named refusal. |
| Suspended games resumed later; forfeits | `GameNotYetOfficial`, `CalledGameTied` and `CalledWithVisitorsLeadUnanswered` refuse the three cases of OBR rule 7.02(a) now; `GameEndReason` can grow in a new format version. |
| Other leagues' rules (seven-inning games, courtesy runners) | `rulesProfile` in the setup. Program would map each profile to its own rules value, injected into the step. |
| Appeal plays as events | The scorer records an appeal's effect in the play; an appeal event kind would be a new version. |
| Quirks of real Retrosheet files | boxball-rs's idea of named quirks in the decoder; the decoder's errors already give line and column. The first such quirk is a pitches field short of its count with no `U`, refused now as `PitchesShortOfCount` (ruling R24). |
| Wall-clock times on entries | None stored now; adding one is a new format version and never affects order. |
| Measured replay time on a phone | Full replay is the plan (ruling 3); a threshold is a product choice and is not set here. |
| The export tranche: how the projection is built (owner's ruling of 2026-12-15 on review `mxpck4b6-uc2nan`) | The promises and the type sketch of section 11.5, `projectForExport` with its two refusals, the `cwevent` check of section 11.4, and claims F2, F3 and F6. Its open points: (1) how events are held and grouped into records, and the kinds of record the file has. (2) The fields of each record. These include each `play` line's count and pitches fields and the `V`s of a signaled walk at a known count. They also include the defaults a line states, and what a record keeps of the step's resolution for the `cwevent` comparison. (3) The context (inning, half, batter, count, pitches) and the comparison point of a record without events, such as an `NP` line before a pitching change made before the first pitch, or a `radj` line. (4) Where an export stops after a left-out event that changes the state, and how the events it was holding are listed. (5) Pitches that cannot reach a later observed count; written out, they would make a field short of its count (ruling R24). (6) How records are matched with `cwevent`'s rows, and whether `NP` lines get a row. (7) Any further input its re-import check needs, such as a device identifier for a scratch ledger that is never stored. Its first test cases follow the table. T09c settled points 1 to 5 and 7 (`docs/plans/2026-12-18-T09c-export-projection-task.md`, rulings 2 to 11); point 6 is T09d's. |

The export tranche's first test cases. Each states its input and the
expected result, and each checks claims F2 and F6 besides what it
names.

1. A record that writes no event (review `mxpck4b6-uc2nan`, F2). Input:
   section 13.1's ledger `1@A` to `9@A`, which leaves Ripken due at
   0-0 with the bases loaded and one out; then `10@A`, a substitution
   of R1 for Morris, Detroit, no batting slot, pitcher; then `11@A`,
   `[pitch ball, pitch ball, pitch ball, pitch ball, batterPlay walk,
   batter ripkc001]`. Expected: `exportComplete`. The change is
   written with the line Retrosheet puts before a `sub` (`NP`), whose
   context is inning 1, the bottom half, Ripken, count 0-0 and no
   pitches (field forms unverified, section 8.8), and whose re-import
   gives the state after `10@A#0`: R1 pitching, Morris out of the game.
   The walk re-imports to the bases loaded, 0-1, Crowley due. Every
   event is in exactly one record's `sources`.
2. A held pitch before a record that fails (review `mxpck4b6-uc2nan`,
   F3). Input: setup `1@A`; `2@A` `[pitch ball]` to D1; `3@A` a
   `comment`; `4@A` `[pitch ball, pitch ball, pitch ball, batterPlay
   walk, batter d1]`. Expected: `exportComplete`, re-importing to D1
   on first, D2 due, 0-0, with `2@A#0`, `3@A#0` and each event of `4@A`
   in exactly one place. A projection that writes the comment as its
   own record must check it at a point where re-import and the original
   agree. If its check of the comment's record fails, the comment may
   be left out with its reason, which keeps the export complete, but
   `2@A#0` must still be in the walk's record or in `leftOut`. A
   projection that lists only the comment and the events after it
   leaves `2@A#0` in neither place, the defect the review found.
3. A signaled intentional walk at a known count after pitches that
   cannot reach the observed count before it. Input: setup `1@A`;
   `2@A` `[pitch ball]` to D1; `3@A` `observedCount 2-1`; `4@A`
   `[batterPlay intentionalWalkSignaled, batter d1]`. Expected: the
   line written for the walk reads under section 8.8's signaled-walk
   rule, and the test re-imports it to D1 on first with D2 due; if the
   recorded ball cannot be written with it, the ball is in `leftOut`
   with its reason and the export is incomplete.

Edge cases for the implementation tranches. Under owner ruling R26 a
narrower case in an area this design already specifies becomes a test
case in the tranche that builds that area, and the design stays as it
is. Each tranche's plan turns these into tests:

- Case (a) of the absent-field count row for a strikeout on a foul tip
  or a dropped third strike, and for a pitched `IW` on a fourth
  intentional ball; catcher's interference after an in-play pitch; a
  foul-fly error after a recorded pitch, which must fall to case (b).
- A third out
  on the bases while the pending result is not `open`; and a pending
  `ballInPlay` followed by a substitution and then the batter play.
- Awards with exceptions (section 7.7): a balk on a pitch the batter
  hits, where play goes on (OBR rule 6.02(a); not in ruling R17);
  catcher's interference where the offense takes the play instead of
  the award (OBR rule 6.01(c); not in ruling R17), recorded as the play
  itself.
- Catcher's interference with a runner from third trying to score on a
  squeeze or a steal (OBR rule 6.01(g); not in ruling R17, unverified).
  Under that rule the runner scores even when the batter's award does
  not force him, so section 7.7's exact award, which moves only forced
  runners, would refuse `C/E2.3-H` with first base empty as
  `OutcomeConflictsWithAward`. The test settles that case and whether
  other runners who were stealing on the pitch are awarded their base,
  then adjusts the award rule.
- A rule 5.11(b) player who was replaced as pitcher, stays as DH, and
  later moves back to the mound (section 7.8).
- Import of a third-out play with two forced runners where the order of
  outs removes the force on one of them only (section 11.2's
  `forceRemovedAtOut` row).
- Property P10 on a walk-off home run, where every runner scores and
  each run counts (section 8.5), and on a call accepted between halves.
- Import of a third-out play on which an award's default moves an
  unlisted runner across the plate, refused now as
  `PlayOrderNotDerivable` (section 8.11; ruling TR8). The test settles
  whether real files contain such lines; if they do, the case becomes a
  named import quirk.
- The third out's kind with no `order` on a triple play (section 7.6):
  the step tries all six orders, and the test covers a triple play
  whose kind is determined and one whose kind is open.

## 16. Open questions for the owner

The owner answered these on 2026-12-15:

- Questions 1, 3 and 4: as recommended.
- Question 2: waits for the merge design.
- Question 5: the design's reading stands.
- Question 6: (a). Every batter play keeps the batter it was entered
  with, the guided pad's included.
- Question 7: (c), if the `cwevent` check shows that Retrosheet's tools do
  not count such a run; otherwise (a). Settled as (a) on 2026-12-18: `cwevent` counts such
  a run, and no real walk-off line from 2010 to 2023 writes one (T09d's task).
- Called games: an export that leaves out only the call is complete, and
  it lists the call in `leftOut`. Section 11.5's fourth promise says
  otherwise today; the export tranche changes it.

The questions as they were asked:

1. What does the scorer do after a fork? The core reports `Fork` and
   never picks a side (ruling 5), and no act can be added to a forked
   ledger (`LedgerDoesNotFold`, section 8.10). Options: (a) the app shows both branches,
   the scorer keeps one ledger file whole and re-enters the other
   branch's acts by hand; (b) add a "resolve fork" entry with two
   parents that retracts one branch, which is a format change and a
   first step toward merge. Recommendation: (a) for the first core; the
   shell builds it, and the core needs nothing more.

2. Narrowed by ruling R20, which settles inserts under one writer: an
   insert before X lands immediately before X, and two inserts in turn
   come out in the order written (sections 6.7 and 13.10). What remains
   arises only under concurrent writers, which the first core refuses as
   a fork. Two devices that each insert before the same X, from the same
   game order, anchor on the same entry W, and a merge would place the
   two inserts newest first by identifier, whatever order the pitches
   were thrown in. The same holds for an insert after Y on one device and
   an insert before Y's next entry on the other. Options for the merge
   design: (a) accept RGA's order and let the scorer reorder by a
   retraction plus an insert; (b) add a merge rule that orders
   concurrent siblings by something other than identifier. Option (b)
   changes the fold rule that section 6.10 says a merge keeps.
   Recommendation: (a). Nothing in the first core depends on the
   answer, so it can wait for the merge.

3. A ledger from another program that holds an act this core would
   never write (a correction of a retracted entry, an undo that skipped
   a newer act) is refused whole by phase 3. Options: (a) refuse the
   whole ledger, as designed; (b) open it and flag the entry as having
   no effect. Recommendation: (a), the stricter option: under the baton
   every ledger comes from this core, so such an entry means a bug.

4. The reasons offered for calling a game (`CallReason`: weather,
   darkness, curfew, other) are a product choice. Recommendation: keep
   these four and the free-text comment for anything else.

5. Two rulings read differently in one place. Ruling 5 calls "two
   entries with one identifier and different contents" a fork; ruling
   C3 calls that a conflict and reserves "fork" for two entries with one
   parent. The design follows C3 (`IdentifierConflict` and `Fork` are
   separate). Ruling C3's "a device's counter starts at 1" is replaced by
   the Lamport counter of ruling R20. No decision is needed unless the owner
   reads ruling 5 otherwise.

6. The asserted batter on guided-pad entries. Fix F1 stores the batter
   a raw line names (section 7.5). This design stores a batter on every
   batter play, the guided pad's included, where it is the batter the
   pad showed. So an upstream edit that changes who is due, such as
   retracting an earlier plate appearance or inserting a forgotten one,
   flags the first later batter play whose batter is no longer due, and
   replay stops there (ruling 10) until the scorer fixes the record; no
   play moves silently to another batter. That is behavior the scorer
   will notice. Options: (a) every batter play asserts its batter, as
   designed; (b) only a raw line's play asserts one, and a guided-pad
   play follows whoever is due after the edit. Recommendation: (a). It
   is the stricter choice, one rule covers all four editors, and under
   (b) the case of section 13.11 entered in the pad would move D2's
   strikeout into D1's box with no flag.

7. A crossing after the winning run, and export. Section 8.5 says such
   a crossing does not count, and section 11.2 writes `-H` only for a
   run that counts. Without the `-H`, the runner's default on re-import
   may leave him on a base the original state shows empty. Then the
   play fails promise 1 of section 11.5, is left out with
   `reimportStateDiffers`, and the export is incomplete. So, as
   designed, a walk-off whose scorer stated a runner crossing after the
   winning run exports as `exportIncomplete`. A scorer will notice
   that. Options: (a) keep it as designed; (b) once the game has ended
   on the play, compare every field but the bases, so the play is
   written without the crossing and the export is complete, with that
   runner left on base in the file; (c) let section 11.2 write a
   crossing after the winning run as a `-H`, since the importer's step
   finds that it does not count just as the original replay did, so
   the states match and the export is complete. Recommendation: (c),
   provided the `cwevent` check of section 11.4 shows that Retrosheet's
   tools do not count such a run (unverified); otherwise (a), the
   stricter option. Option (b) weakens promise 1 and would write a file
   that disagrees with the scorer's record about where a runner ended.
   The design stays at (a) until the owner answers.
