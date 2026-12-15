# Backlog

The ordered work queue and the follow-ups nobody has filed yet. The
repository is github.com/Ethan826/fourth-out (public). Move an item to an
issue there once the owner authorizes filing.

## Delegation

All work on this repository runs as tarlatan sessions, with the session
agent as coordinator (owner, 2026-12-13: "I do want tarlatan for
everything.").

Standing grants (owner, 2026-12-13, "Standard loop"): without asking,
`session open` once the owner approves a task, a waived `implement`, the
check, and waived review and correct rounds until a review has no
findings; `rounds grant 1` for minor findings only, at most twice per
session. Ask first: any product decision, `session close --finished`,
each commit and push, any release switch, any edit to tarlatan's
configuration, and any live run outside the loop such as a probe.

Review rounds (owner, 2026-12-13, practice relayed from tarlatan's
coordinator and confirmed): after a session's first gate review, a
review whose open findings are all minor gets no further round: each
finding is overruled with a note and recorded here. A nit never earns a
round. Any
further round needs the owner, except one round to sweep a cause that
has come back a third time. When a session passes about ten rulings, or
a gate's majors are new cases of the domain, the coordinator stops and
brings a revised task that bounds the domain.

Rulings of 2026-12-13: fast-forward `tarlatan/work` to `main`; move the
wrapper from v0.2.3 to v0.3.9, probe included; design the event model
by Q&A with the owner in the coordinator's session, then a tarlatan
session writes the design document for Codex review and owner approval.

Event-model decisions so far (owner, 2026-12-13): the game record is a
ledger, append-only, with corrections as new entries (skill
`append-only-data-model`); one device scores at a time and passes a baton
at handoff, with merging of concurrent ledgers left for later; and the
build goes inside out, the core layers (Domain, Features, Format) before
the outer layers (Runtime, Program, the editors). The first core derives game state
only (count, outs, score, bases, inning, side at bat, expected batter,
and the state checks), while each entry records the facts later scoring
credit needs: fielding credits, and the pitcher and catcher in the game
when each runner reached.

### Retrosheet parsing (Format tranche)

Open decision, raised by the owner on 2026-12-13. Format needs parsers
for the pitch string and the event field, for import and for the raw
editor. The editor checks a line as it is typed, so the parser must
report where the input failed and what could come next; Chadwick's
reports only pass or fail (`docs/prior-art.md`). The leading option is
an applicative parser, whose grammar a program can inspect before any
input arrives (Swierstra and Duponcheel, 1996; free applicatives,
Capriotti and Kaposi, 2014). Candidates checked on npm that day, each
needing a review in `docs/dependency-intake.md` before use:

| Option | Notes |
| --- | --- |
| Own grammar type, interpreted twice | One interpreter parses; another lists expected tokens. Small, since the Retrosheet grammar is small. Adapted from the papers above, so it needs the owner's approval. |
| Chevrotain 13.3.0 (Apache-2.0) | LL(k), maintained, built for error recovery in editors. |
| Peggy 5.1.1 (MIT) | A PEG generator, maintained; boxball-rs took the PEG route. |
| parser-ts 0.7.0 (MIT) | Haskell-style, but last released in April 2023, and it needs fp-ts beside Effect. |
| parsimmon, arcsecond, typescript-parsec | Monadic combinators, no release since 2023 or earlier. |

Chadwick and boxball-rs give ideas only; `cwevent` runs only as a
separate program in the differential test.

The owner chose the first option as a project of its own, heddle, at
`~/Desktop/projects/heddle` (2026-12-13), general purpose, with
fourth-out as its first user. Its `docs/handoff.md` says how it starts.
fourth-out takes it through `docs/dependency-intake.md` when the Format
tranche comes.

### Baseline check under `sh`

Reported by the heald session through the Skills session (2026-12-13):
`package.json` runs the bash script `baseline.sh` with `sh`, which works
on macOS and fails on Ubuntu, where `sh` is dash. Owner, 2026-12-13: the
coordinator changes the script to run under `bash` directly, after
session T01 closes, then runs `bun run verify` and the sandbox probe
(the editing profile must allow it), and commits with the owner's OK.
CI stays as ruled on 2026-12-03: no baseline step for now.

Done on 2026-12-14, after T01 closed: the script runs under `bash`, and
`bun run verify` passes. The probe of the editing profile is still to
run; it can share the probe for the tarlatan upgrade. Skills v2.2.0
(tag `v2.2.0`, commit `dcef495`) adds the same advice to the
agent-baseline skill; fourth-out vendors `e02757f`, so taking v2.2.0 is
a re-vendoring step with its own intake record and the owner's OK.

### Diagram generator workaround

The decision-core-architecture skill's `diagram/onion.ts` fails the
effect-v4 lint rules and calls Node globals without declaring them, so
fourth-out does not copy it: `bun run diagram:render` runs the vendored
file on `docs/diagrams/onion-spec.json` through `bun -e`, and
`test/docs/onion.test.ts` checks the result. The Skills session
confirmed the defect (2026-12-13) and proposed a fix in its harmonizing
release, pending the owner's OK. When that release is vendored here,
import `renderOnion` and `layerTable` directly and drop the `bun -e`
script.

### Corpus suite against Chadwick

The owner asked on 2026-12-13 for a test suite over the full set of
Retrosheet event files, run against Chadwick for parse-ability and for
stats output. Proposed shape, for the tranche that builds it:

1. Parse-ability: every play line in the corpus decodes, or fails with
   a named quirk; the run lists the distinct failures for a person to
   judge (boxball-rs's crosscheck, `docs/prior-art.md`).
2. Game state: replay each game and compare, event by event, with
   `cwevent`'s fields (outs, runners, score, batter, count), under
   written rules for which differences to ignore (Chadwick item 8).
3. Stats: once scoring credit lands, compare game and player totals
   with `cwbox` or `cwgame`.

Constraints: the corpus stays in the ignored `data/retrosheet/` and
Chadwick's output in `data/cwevent/` (AGENTS.md); Chadwick runs only
as a separate program (GPL); the suite runs locally as a package
script, outside CI, since the data is not committed; Retrosheet's
notice goes with any distributed result. Chadwick 0.11.0 is available
through Homebrew and not installed; installing it, and fetching the
corpus, each need the owner's OK and an intake record. Pitch sequences
exist only from about 1988, so the count checks cover that era; to
verify against Retrosheet before relying on it.

### Concurrent scoring (later)

Two devices scoring at once, with their ledgers merged, waits until
after the baton. The owner expects a published algebra to fit
(2026-12-13). Candidates to survey then, under skill
`compose-published-primitives`: CRDTs over sequences (Shapiro et al.,
2011; RGA, Roh et al., 2011; Fugue, Weidner and Kleppmann, 2023) and
operational transformation (Ellis and Gibbs, 1989).

## Next

1. Design the core event model: the history, the normalized play record
   (`docs/prior-art.md`, Chadwick items 1 to 3), pitches and between-pitch
   events, and the replay function. Start with the design-brainstorming
   skill; the owner approves the design before code.

## Overruled in T01, for the implementation tranches

Findings overruled in session `mxmaxmzf-ebyy93` under the review-round
practice above, kept verbatim for the implementation tranches. For N1
the coordinator proposes: outcomes the importer must work out to order
a third-out play are stored as stated facts marked as coming from
import, so a later correction that contradicts them is flagged under
ruling 10.

#### mxmf0wzm-frww07:N1 (minor)

File: `docs/plans/2026-12-13-event-model-design.md`

Section 8.11 contradicts itself and section 7.7. normalizePlay writes every out and crossing of a third-out play with a crossing, 'including one the line left to a default, such as the batter's out at first on a 63', yet the same section ends 'The import never writes a default (ruling R13)', and section 7.7 says 'A default is never stored.' The handoff asks the owner to confirm this reading of ruling R13, but section 16 does not record that question. Either state in 7.7 and 8.11 that the outcomes section 7.6 requires an order on become stated outcomes when imported (and say how a later upstream correction is then handled), or add the question to section 16 with options and a recommendation.

#### mxmf0wzm-frww07:N2 (minor)

File: `docs/plans/2026-12-13-event-model-design.md`

Section 8.2 sketches start as (setup: GameSetup) => Result<GameState, IllegalLineup>, but section 8.6 now gives IllegalLineup the fields setup and version, both entry identifiers that a bare GameSetup does not hold. Either pass the setup's EntryId and version to start, or have start return a reason that replay wraps with the identifiers, and say which. The design also never says what stateAt (section 10) returns when replay is setupRefused.

#### mxmf0wzm-frww07:N3 (minor)

File: `docs/plans/2026-12-13-event-model-design.md`

Section 9 puts some values in more than one closed vocabulary. ExportRecordKinds repeats substitution and comment from GameEventKinds, and PitchSequenceItemKinds repeats pitch and pickoffThrow from GameEventKinds. This goes against claim V1 ('No vocabulary value is written twice') and the AGENTS.md rule that a vocabulary's strings appear only in its own object. The previous step saw it and left no written record. Rename the values so they are distinct, or record the overlap and how the vocabulary lint will treat it.

#### mxmf0wzm-frww07:N4 (minor)

File: `docs/plans/2026-12-13-event-model-design.md`

Section 8.11's DecodedRecord uses PlayerId for the radj runner, but no Domain module in section 10 defines or exports a player identifier type, and section 7.8 describes the player only as 'player identifier and name'. Name the type and the Domain module that exports it, so the radj check's stated-versus-derived comparison has a defined type.

## Follow-ups from the bootstrap (2026-12-03)

### TSDoc gate

Port `readable-functional-code/tsdoc/tsdoc-gate.ts` as a test with
must-fail cases and a scan minimum when the first module lands in `src/`.
It is not in place now because a scan over an empty `src/` could only pass
on empty input.

### tarlatan onboarding

Done before the move (2026-12-03): `~/.config/tarlatan/fourth-out.json`,
the `tl-fourth-out` wrapper (refuses a vendored copy that differs from
`VENDORED.json`), `check-fourth-out.sh`, `probe-fourth-out.sh`, `worktree
create` (supervisor `~/Desktop/fourth-out-wt/work` on `tarlatan/work`, base
`b3982ad`, locked by tarlatan), `bun install` in that worktree, and
`codex-home/{home,codex}` with mode 0700 in `~/Desktop/fourth-out-state`.

Done after the move to `~/Desktop/fourth-out` (2026-12-03): the three
config files name the new path, `git worktree repair` relinked the
supervisor worktree, and the tarlatan coordinator rewrote the target
binding and the one log event in place, a one-time fix the owner
approved because v0.2.3 has no rebind command (recorded as item 4 in
`~/Desktop/tarlatan-feedback/fourth-out.md`). `tl-fourth-out status`
reports TargetBound with no findings and no session, and
`check-fourth-out.sh` passes.

The owner completed the Codex login. The sandbox probe passed on its
second launch: `bun run check` and `bun run test` both exit 0 inside the
editing profile (`~/Desktop/fourth-out-checks/probe-2`). The first launch
ran nothing, because the agent wrapped the command in a timing shell and
the profile denied it (item 5 in the feedback file). The pre-rebind backup
is deleted. Onboarding is complete.

The owner then moved tarlatan out of `vendor/tarlatan/`: the wrapper and
the probe script run the release worktree
`~/Desktop/tarlatan-release/v0.2.3`, and the wrapper refuses unless it is
at the pinned commit with no changes (`docs/dependency-intake.md`).

On 2026-12-13, with the owner's OK, the coordinator fast-forwarded
`tarlatan/work` in `~/Desktop/fourth-out-wt/work` from `b3982ad` to
`main` at `3ed346c` (`bun.lock` unchanged, so its `node_modules` stands)
and moved the wrapper and the probe script to v0.3.9
(`docs/dependency-intake.md`; the old scripts are kept beside them as
`*.v0.2.3.bak`). Under v0.3.9, `tl-fourth-out status` reports
TargetBound, no findings, no session, both pins matching and the Codex
pin verified. The sandbox probe under v0.3.9 passed on its first launch
(one Claude launch, $0.13): `bun run check` and `bun run test` both
passed inside the editing profile with no edits
(`~/Desktop/fourth-out-checks/probe-3-v0.3.9`).

### Web shell

The phone-sized app needs a UI framework and bundler, each reviewed in
`docs/dependency-intake.md`.

### Personal baseline block

`agent-baseline/personal.example.md` can be installed as a second block if
the owner wants their personal preferences in this repository.
