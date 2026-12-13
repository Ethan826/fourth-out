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

The owner settled the questions below with the coordinator on
2026-12-13. The design works them out in enough detail that a builder
new to the project could plan the Domain, Features and Format tranches
from it without asking the owner.

## Input domain

The design covers:

- a single game between two teams, nine innings or more, with the
  official rules' half-inning structure, lineups, the designated hitter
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
points at an entry that does not exist, a cycle of anchors), two entries with the same identifier and
different contents (a fork after a handoff), an event that the game
state makes impossible, and a record from a newer format version. These are out of scope for the first core: a
game suspended and resumed on another day; forfeits; leagues with
rules other than the official ones (extra-inning runner on second,
seven-inning games, courtesy runners). The design lists them as later
work and keeps room for them.

## Rulings (owner, 2026-12-13; all settled)

1. **The record is a ledger.** Nothing in it is changed or removed. A
   correction, a retraction and an undo are each a new entry. The
   record keeps what was first written and what replaced it. Apply the
   ideas of an append-only data model (immutable identities; facts that
   only grow; current state as a fold over the facts; order by an
   explicit per-game counter and never by time) to a file-based ledger;
   there is no database in this design.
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
      prototype"): a passed ball advances both runners, then Eddie
      Murray is walked intentionally; the passed ball entered as one act
      and the walk as another;
    - a caught stealing for the third out with the batter still at the
      plate, and what happens to that batter's plate appearance;
    - a plate appearance paused at 2-1, handed off, and finished on the
      second device;
    - a retroactive correction that makes a later play inconsistent, and
      the flag it produces;
    - a pitching change in the middle of a plate appearance.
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
| Every ruling above appears in the design and is followed. | A design that stores outs or base occupancy in an entry, or orders entries by time. |
| No act refers to an event by position. | A correction addressed as "the 34th event" or by array index. |
| The fold's result does not depend on arrival order. | A fold that reads the ledger file's line order to decide which correction wins. |
| Each worked example traces to concrete entries and states. | An example that says "the fold handles this" without the entries and states. |
| Each provenance row names a checkable source. | A row citing "standard practice" or a source that does not describe the component. |
| Each claim has a check and a separating example. | A claim whose only support is a worked example from the same design. |
| Each Retrosheet token the design relies on is cited to `eventfile.htm`. | A marker described from memory with no citation. |
| Out-of-domain inputs have named refusals or flags. | "Invalid input is rejected" with no name or case. |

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
