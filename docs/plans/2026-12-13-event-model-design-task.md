# T01: the core event model, as a design document

## Task

Write the design of fourth-out's core event model as one Markdown file,
`docs/plans/2026-12-13-event-model-design.md`. This task produces a
document only. No code goes into `src/` or `test/`; the owner approves
the design before any implementation tranche is written.

`src/` is empty (AGENTS.md, "Status"). `vision.md` states what to build:
four editors over one game, Retrosheet import and export, and a
plain-text handoff that reopens a game mid-plate-appearance on another
device ("Shared rules and game history", "Portable text", "First
prototype"). AGENTS.md fixes the layers (Domain, Features, Format,
Runtime, Program, Facade) and requires that outs, score, base
occupancy, the inning, the batting side and the expected batter be
derived by replay and never stored. `docs/prior-art.md` records what
Chadwick, Retrosheet's pitch markers, boxball-rs and the MLB live feed
teach; read all of it. Chadwick and boxball-rs give ideas only: do not
copy, translate or closely paraphrase their code (AGENTS.md, "Prior art
and provenance").

Sources. The session has no network. The coordinator's notes in `docs/references/retrosheet-notes.md`
record what was read from Retrosheet on 2026-12-13: the
`play` record, the pitch codes and markers, the event codes, the
modifiers, the advance syntax, the `sub`, `ladj`, `radj` and `presadj`
records, and the game context of box 4. Cite it for every Retrosheet
fact. A Retrosheet fact it does not hold is marked "unverified" in the
design. Cite rule numbers of the Official Baseball Rules and published
papers in full (authors and title; venue and year; the section or rule);
the coordinator checks those citations before the owner reads the
design.

The owner settled the questions below with the coordinator on
2026-12-13. The design works them out in enough detail that a builder
new to the project could plan the Domain, Features and Format tranches
from it without asking the owner.

## Input domain

The design covers:

- a single game between two teams under the current Official Baseball
  Rules as Major League Baseball plays its regular season (owner,
  2026-12-13): nine innings or more, the runner placed on second to
  start each extra half-inning (Retrosheet `radj`), and a game called
  early that is already an official game; the half-inning structure, lineups, the designated hitter
  as a lineup option, and substitutions (pinch hitters, pinch runners,
  defensive changes, pitching changes), including changes in the middle
  of a plate appearance;
- pitches, and runner events between pitches (steals, pickoffs, wild
  pitches, passed balls, balks, defensive indifference, caught
  stealing);
- the batter's plays that Retrosheet event files express;
- incomplete observations: a count the scorer saw without the pitches
  that produced it (`vision.md`: keep the observed count);
- the scorer's acts on the record: recording, correcting, retracting,
  inserting an event before an earlier one, and undo;
- one device scoring at a time, with the game handed off between
  devices.

Outside the domain, the design says what the core does, and gives each
such case its own refusal or flag with a name. The core never guesses.
The cases: a ledger whose entries do not resolve (a correction that
points at an entry that does not exist, a cycle of anchors); two
entries with the same identifier and different contents; two entries
written after the same entry (a fork after a handoff, ruling C3); an
event that the game state makes impossible; and a record from a newer
format version. These are out of scope for the first core: a game
suspended and resumed on another day; forfeits; batting out of turn
(rule 6.03(b), Retrosheet `ladj`), which gets a named refusal now and a
place kept for a later event kind (owner, 2026-12-13); and other
leagues' rules (seven-inning games, courtesy runners). The design lists
them as later work and keeps room for them.

## Rulings (owner, 2026-12-13; all settled)

1. **The record is a ledger.** Nothing in it is changed or removed. A
   correction, a retraction and an undo are each a new entry. The
   record keeps what was first written and what replaced it. Apply the
   ideas of an append-only data model (immutable identities; facts that
   only grow; current state as a fold over the facts; order by
   explicit references between entries, never by time) to a file-based
   ledger; there is no database in this design. Ruling C3 replaces the
   "per-game counter" of the first draft of this task.
2. **Two layers.** The ledger holds the scorer's acts. A pure fold turns
   the ledger into the effective sequence of game events. A pure step
   takes a game state and an event and returns the next state or a
   named inconsistency. Replay is the left fold of that step over the
   effective events; any point in the game is a prefix. Every view reads
   the replayed result, never the raw ledger.
3. **Approach A.** Ledger, then fold, then replay, with no saved
   checkpoints and no merge machinery now. Full replay is the plan, since
   a game holds a few hundred events. Checkpoints (approach B) and a
   ledger that is a sequence CRDT from the start (approach C) were
   considered and declined; the design's Approaches section records
   both and why.
4. **Merge-ready from the start**, so that moving to C later is not a
   format change:
   - each entry's identifier is a pair of a device identifier and that
     device's counter;
   - every act that adds an event names, by identifier, the entry it
     follows; every correction or retraction gives the identifier of its
     target; no act refers to a position;
   - the fold depends only on the set of entries and their references.
     The order in which the entries arrived plays no part. Under the baton each entry
     follows the one before it, so this costs nothing now.
   The design cites the published rules a later merge would use for
   concurrent inserts at one anchor and for concurrent corrections of
   one entry (for example RGA's sibling order, Roh et al. 2011; a
   last-writer-wins register, Shapiro et al. 2011), with full
   citations, and says where in the fold each would go. It does not
   design the merge.
5. **The baton.** One device scores at a time. The handoff file holds
   the whole ledger. It is never a snapshot of state. The receiving device continues
   from the last entry. Two entries with one identifier and different
   contents are a fork, which the core reports as a named conflict and
   never resolves by choosing a side. Stopping the sending device from
   scoring belongs to the shell. The core only detects forks.
6. **Pitch-level history.** The history holds each pitch, each event
   between pitches, and the plays, so that a plate appearance can pause
   at 2-1 and resume on another device, and a passed ball before an
   intentional walk sits in the same box as the walk.
7. **What the first core derives.** Game state only: the count, outs,
   score, base occupancy, inning, side at bat, expected batter, and the
   checks the raw editor needs (`docs/prior-art.md`, Chadwick item 6).
   Scoring credit and statistics come later, but every entry stores the
   facts they will need, so adding them leaves every format as it is.
   Those facts are the fielding credits, and the pitcher and catcher in the game when each runner
   reached (Chadwick item 3).
8. **Normalized play record.** Every editor produces the same
   normalized record before the step sees it (parse, then apply:
   Chadwick items 1 and 2). The design defines that record.
9. **Inside out.** The design covers the three core layers (Domain,
   Features, Format). For the outer layers it lists what they will need
   from the core, and stops there.
10. **After an inconsistency, stop the state and flag the rest.** A
    correction that makes a later event impossible is kept. Replay
    derives state up to the first event the step refuses, and flags that
    event by its identifier. Later events stay visible on the scorecard,
    each marked as coming after an error, with no derived state, until
    the scorer fixes the record. The core never applies part of a
    refused event and never skips one to keep going.
11. **Undo.** Undo retracts this device's most recent act still in
    force, a correction included, which brings back the version before
    it. Undoing again goes further back. A correction aimed at a
    retracted entry is refused by name; to bring the entry back, the
    scorer undoes the retraction.
12. **Rules profile.** The input domain's first item, as the owner chose
    it: current Official Baseball Rules as Major League Baseball plays
    its regular season, with the extra-inning runner and early official
    games. Batting out of turn waits (input domain).

## Rulings (coordinator, 2026-12-13, from the task review; all settled)

These answer the task review's findings (`mxma4h82-9b7mrf`).

### C1. Sources (F1)

As the paragraph "Sources" above says. Box 4's worked example starts
from the state in the reference note: bottom of the first, one out,
Dwyer on second, Lowenstein on first, Murray at bat, Morris pitching,
Fahey catching.

### C2. Prose review (F2)

The humanized-prose-review skill is not vendored here. The design must
pass the prose gate; the coordinator runs the skill on the design
before the owner reads it.

### C3. Two orders, and forks (F3)

The ledger has two orders, and the design defines both.

- Write order: each entry gives the identifier of the entry it was
  written after (its parent in the ledger). The first entry has none. A
  device's counter starts at 1 for that device and only grows. At a
  handoff the receiving device writes its first entry with the last
  entry it received as parent.
- Game order: each act that adds an event gives the identifier of the
  event entry it follows in the game (its anchor). An insert-before is
  written at the end of write order and placed early in game order.
- Two entries with one identifier and identical contents are one entry
  (a duplicate is harmless). One identifier with different contents is
  a named conflict. Two entries with the same parent are a named fork.
  Under the baton a fork means two devices scored past the same point.
- The design says what happens to an event anchored on a retracted
  entry, and shows that every reference survives a handoff round trip.

### C4. Count checks (F4)

The design states how a raw line's count is checked against its pitches
when the pitch string is complete, partial (it holds `U` or is cut
short) or absent (`??` or empty), and whether the count is read before
the last pitch of the line.

### C5. Facts for later credit (F5)

The design lists which stored facts and references let a later tranche
work out the charged pitcher and catcher after a fielder's choice, after
a pitching change in the middle of a count (rules 9.16(g) and 9.15(a) in
current numbering, to be checked), and for a runner placed by `radj`.
It says which scoring rules the "no format change" promise covers and
which it does not. The pitching-change example keeps the count and both
pitchers.

### C6. Format and Features (F6)

Format decodes a raw line into Domain values and the line's stated
context (inning, side, batter, count) and checks only syntax. Features
checks the line against game state and fills in state-dependent
defaults. Export takes a Domain value computed by Features and passed in
by the caller, since Format cannot import Features. The design covers
`NP` before a substitution, how the handoff format uses the pitch
markers, and the differential check against `cwevent` that a later
tranche will build.

### C7. Stronger tests (F7, F8)

The table under "Tests" holds the stronger rows.

## What the design must contain

Use these sections, in this order.

1. **Intent.** What the model is for and why, in the owner's terms from
   `vision.md` and the rulings.
2. **Goals, non-goals and anti-goals.** An anti-goal is a result that
   would count as failure even if it worked (for example, outs stored
   beside the history).
3. **Constraints.** From AGENTS.md and the rulings, each with its source.
4. **Approaches.** The three approaches of ruling 3, what each trades
   off, and the owner's choice (A, with ruling 4).
5. **The ledger.** Its entry kinds, the fields of each, identifiers,
   references, the per-game counter, and the format version. Each of the
   scorer's acts (undo, correct, retract, insert before) as an entry.
6. **The fold.** How the ledger becomes the effective event sequence.
   What happens when a correction is itself corrected or retracted, and
   when a retracted entry is corrected. The named
   refusals of rule 4 and of the input domain.
7. **Game events and the normalized play record.** The event kinds
   (pitch, between-pitch runner event, play, substitution, observed
   count, comment) and the play record's fields: one destination per
   base with its marks (put-out, fielder's choice, RBI); the fielding
   credits; the defaults filled in afterwards. How a pitch-sequence marker
   (`docs/prior-art.md`, "Retrosheet pitch-sequence markers") ties a
   runner event to a pitch. Check each marker against Retrosheet's
   `eventfile.htm` and cite it.
8. **Game state and the step.** The state's fields, which are derived,
   the step's signature, and its named inconsistencies. How the count
   comes from pitches, and what an observed count without pitches does.
   How a correction that makes a later event inconsistent is reported
   at that event's place (`vision.md`: flag the affected play at its
   place in the scorecard).
9. **Closed vocabularies.** Each one the model needs (event kinds;
   bases; fielding positions; pitch codes; batted-ball types; any
   others), defined once in Domain as AGENTS.md "Closed vocabularies"
   requires.
10. **Module map.** Each module, its layer, and what it exports, checked
    against the layer edges in `eslint.config.js`.
11. **Format boundary.** What the Retrosheet codec and the handoff codec
    need from Domain. Propose the documented Retrosheet subset for the
    first import and export, and the handoff format's outline, enough to
    show the ledger round-trips; their full grammars are later tasks.
12. **Provenance.** A table with one row per algorithmic component (the
    fold, the step, replay, count derivation, runner ordering, fork
    detection, and any others): its published source, and its fidelity
    (faithful, adapted or invented). An adapted row says what changed.
    An invented row says why no published source fits and what the
    standard alternative would cost.
13. **Worked examples.** Each traced as ledger entries, then the
    effective events, then the state after each event:
    - box 4 of the Project Scoresheet example (`vision.md`, "First
      prototype"), from the state in ruling C1: a passed ball advances
      both runners, then Eddie Murray is walked intentionally; the
      passed ball entered as one act and the walk as another;
    - a caught stealing for the third out with the batter still at the
      plate, and what happens to that batter's plate appearance;
    - a plate appearance paused at 2-1, handed off, and finished on the
      second device;
    - a retroactive correction that makes a later play inconsistent, and
      the flag it produces;
    - a pitching change in the middle of a plate appearance;
    - an extra half-inning that starts with the runner placed on second;
    - an undo of a correction, and an insert-before around a retracted
      entry.
14. **Claims and their checks.** Every claim the design makes about a
    procedure (for example "the fold is independent of arrival order",
    "replay of a prefix equals the state at that point", "every fork is
    detected"), each with the test or property that would show it, and
    for each one an example that separates it from its nearest weaker
    or stronger variant. Name the property-based tests the
    implementation tranche will write.
15. **Later work.** Scoring credit and statistics, merge (ruling 4),
    out-of-domain rule sets, and anything else deferred, each with what
    the design leaves in place for it.
16. **Open questions for the owner.** Only questions whose answer would
    change what gets built. Each with the options and a recommendation.

## Tests

The task changes no code, so its tests are checks on the document. The
reviewer checks each row.

| Fact | Counterexample that must not pass |
| --- | --- |
| Each ruling, owner's and coordinator's, is followed, checked one at a time. | A design that derives all state by replay yet hands off only the effective events, or keeps a checkpoint. |
| No act refers to an event by position. | After an insert-before, a correction, a retraction or an undo that resolves to a different event than it named. |
| The fold's result does not depend on arrival order. | A ledger with a handoff and a retroactive edit that folds differently when its entries are permuted; or a conflicting ledger that gives a different named conflict under a permutation. |
| A duplicate, a conflict and a fork each get their own outcome. | One generic error for all three, or a fork with distinct identifiers that goes undetected. |
| Each named refusal or flag is exercised on its own case and reports the affected identifier where there is one. | One error reused for a missing target, a cycle, a conflict, a fork, a newer version and an impossible play. |
| A handoff round trip keeps the whole ledger. | A round trip at 2-1 with a superseded entry that loses the superseded version, the live count or a reference. |
| Undo and corrections compose as rulings 10 and 11 say. | An undo of a correction that leaves the correction in force; a correction of a retracted entry that is accepted. |
| Replay stops at the first refused event and names it (ruling 10). | Replay that skips the event and goes on, or that flags the wrong event after an insert-before. |
| One destination per runner is shown to be enough, or the design says what more is stored. | A third-out case where a run's timing decides whether it counts, with nothing in the record to tell when the run scored. |
| Each worked example starts from a stated lineup or prefix and gives the state and any flag after every event. | An example with a starting state that no ledger in the design produces. |
| Each provenance row names an exact source and section, or says invented, with the reason and the standard alternative. | "Standard practice," or a published source cited for a rule it does not contain. |
| Each claim has a check, and an example that separates it from its nearest weaker form. | A prefix-replay check that would also pass if replay always ran to the end. |
| Each Retrosheet token the design relies on is cited to `docs/references/retrosheet-notes.md` with an example, or marked unverified. | A token with the right page cited and the wrong meaning or placement. |

## Rules

- Edit only `docs/plans/2026-12-13-event-model-design.md`. Do not edit
  `vision.md`, AGENTS.md, CLAUDE.md, this task, the backlog, any config,
  any vendored file under `.claude/skills/` or `tools/prose/`, or
  anything under `src/`, `test/` or `lint-fixtures/`.
- Write in American English, plainly, for a builder. The prose gate
  (`bun run prose`, part of `bun run check`) must report no blocking
  finding in the new file; fix the wording, never add a keep entry.
- Use no emoji.
- Code in the design is illustration only: TypeScript type sketches in
  Effect v4 style are welcome, labeled as sketches.
- If a ruling looks wrong or two rulings conflict, say so in "Open
  questions for the owner" and follow the rulings as written.

## Done when

- The design file exists with every section above.
- `bun run check` and `bun run test` pass, exactly as written.
- The handoff lists the open questions for the owner and any place the
  design departs from `docs/prior-art.md`.
