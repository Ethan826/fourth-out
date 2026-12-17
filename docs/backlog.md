# Backlog

The ordered work queue and the follow-ups nobody has filed yet. The
repository is github.com/Ethan826/fourth-out (public). Move an item to an
issue there once the owner authorizes filing.

## Checkpoint, 2026-12-16

Read this first in a new session, then "Delegation" and the skill
`tl-coordinator`.

- Built, in tarlatan sessions that are closed: T02 (the ledger and its
  fold), T03 (the typed events and lineup cards), T04 (the step for
  pitches, runner plays and plate appearances) and T05 (batter plays,
  awards and third outs). Each has a session record in `docs/plans/`.
- Done on 2026-12-16: the vocabulary change in the skills repository
  (v2.4.0), Effect 4.2.1 here, and V01, which made every vocabulary a
  `Schema.Enum`.
- Next, in this order (the owner wants the first one soon):
  1. The re-vendoring of skills v2.4.0, in "Skills v2.4.0 and
     TypeScript", below. The toolchain half is done. No task is written
     yet;
  2. T06, whose task starts from "Left by T05" and "Checks for the first
     code tranches".
- No session is open. tarlatan's worktree still has V01's changes
  uncommitted, all of them in `14cc529`. Before the next task review,
  confirm that and reset it to `main`, as for V01.
- Ask for the push with the commits each time a task lands (2026-12-16).
- The wrapper is `~/.config/tarlatan/tl-fourth-out`, on v0.3.12, and the
  check is `~/.config/tarlatan/check-fourth-out.sh`.
- How each task has gone: `bun run verify` and `bun run engine` after
  every step, recorded as a ruling; the coordinator breaks rules in a copy
  of the tree before asking for approval; the code lands exactly as the
  session left it, checked with `tl account --to`, and follow-ups go in a
  second commit that is made only if the checks pass.
- The owner wants plain, short reports in American English, with one
  question at the end.
- Outside the repository, in `~/Desktop/fourth-out-checks/references/`:
  the text of the 2026 Official Baseball Rules, two Retrosheet event
  files (2023 and the 2010s), and the script that counted them.

### What the 2010s event files show

Counted on 2026-12-16 over 24,297 games, as the owner asked.

| | Plays | Runners who took a base beyond the award | With a reason on the line |
| --- | --- | --- | --- |
| Balks | 1,520 | 2 | 2: `BK.1-3(E1/TH)` and `BK.1-3(E1/TH2)` |
| Walks | 150,736 | 66 | 61 |

- Walk: five real advances have no scored reason, such as `W.2-3`. The
  coordinator recommends that the step accept them, so that real files
  load, and that the guided pad ask for the reason and let the scorer
  skip it. T04 accepts them. What the guided pad asks is undecided.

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

Live role draws (owner, 2026-12-16, by way of the tarlatan session): for
each new code task here, a random draw decides whether Claude or Codex
implements, and the other client runs every review. The draw comes after
the task review and its edits, on the final task file, and before
`session open`. The receipt goes in `<task file>.live-draw.json` and in
the first ruling, never in the task file. Read "Live role draws" in
`~/Desktop/tarlatan-feedback/RELEASES.md` and the wave's
`coordinator-procedure.md` first, and check the script's hash against
`frozen-scripts.md`. The owner allows the push that each draw makes to
the tarlatan repository's `measurement-anchors` branch without asking
("You may push draws to GH without asking."). That covers no other push.
A corrector's draw freezes witnesses, checks that fail before the
correction and pass after it. A witness tests only what the correction's
notes state; if it needs an exact string, the notes say so. A frozen
witness is never changed or judged again after the draw.

The rules come first (owner, 2026-12-16: "We will ALWAYS follow the rules
over what we've approved in a design."). When the Official Baseball Rules
and the design disagree, the coordinator rules for the rules, quotes
them, corrects the design at landing, and reports it, without asking. A
question the rules leave open still goes to the owner.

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

Before drafting that tranche's task, use the lessons tarlatan's
coordinator sent on 2026-12-15 from heald, where ten extra rounds went
into one input boundary:

- State the boundary as a property: every line that is not a well-formed
  event line is refused, with its raw text kept, through one entry point
  that every reader calls.
- Write the must-reject list by layer before any code, with near misses
  that must pass, and make each a test. Build it with the skill
  `adversarial-procedure-review`. Start from three layers:
  - raw text: encoding; byte-order mark; line endings; extra fields at
    the end; empty lines;
  - shape: field count; record kind; count syntax; pitch syntax; the
    modifier grammar;
  - meaning against the game state: a runner who is not on base; more
    than three outs; a batter out of order; an inning or side that does
    not match.
- At a third finding with one cause, decide whether the class is
  bounded. Sweep it in one round if it is; narrow the claim if it is not.

### Baseline check under `sh`

Reported by the heald session through the Skills session (2026-12-13):
`package.json` runs the bash script `baseline.sh` with `sh`, which works
on macOS and fails on Ubuntu, where `sh` is dash. Owner, 2026-12-13: the
coordinator changes the script to run under `bash` directly, after
session T01 closes, then runs `bun run verify` and the sandbox probe
(the editing profile must allow it), and commits with the owner's OK.
CI stays as ruled on 2026-12-03: no baseline step for now.

Done on 2026-12-14, after T01 closed: the script runs under `bash`, and
`bun run verify` passes. The sandbox probe on tarlatan v0.3.12 passed
with it on 2026-12-15. Skills v2.2.0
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

1. Build the core from the approved design
   (`docs/plans/2026-12-13-event-model-design.md`), inside out, one
   tarlatan task at a time. The owner approves each task.

## Overruled in T01b, for the implementation tranches

T01's findings N1 to N4 and T01b's finding `mxpd5eex-3xu6ln:R1` were
fixed in T01b. These two, from the last review of session
`mxpb2epx-ucvotd`, are open and kept verbatim.

#### mxpdunoh-at8wpi:N1 (minor)

Claim F6's fixed cases list the section 13.9 plays export can write as 'P, Q, F, F2, F0, M1, M2, M1c, M2c, Mc, McF and T0', but section 11.5 now lists the new play R as writable too, and the 11.2 row says R imports as F0 does. Add R to F6's list so the claim tests what 11.5 promises.

#### mxpdunoh-at8wpi:N2 (minor)

Section 7.8, in the paragraph that explains the transition table, still says a DH who moves to a fielding position 'leaves when the run ends only if another substitution of the run also takes that slot, as when the pitcher ... is put into it'. The F1 fix added that a displaced player who keeps a position does not leave and fails the lineup checks at the next pitch or play. The leave rule ('no fielding position and no batting slot') agrees with the new sentence, so the older example contradicts both, and under rule 5.11(a) the pitcher batting in the DH's slot while the DH stays in the field is not a legal move anyway. Reword the older example to say what really happens: he stays in the game and the lineup check refuses it.

## Known limits of T03

From the last review of session `mxq5i2el-uhman8`
(`mxq7m0qm-fmpbtd:F1`), accepted by the owner on 2026-12-16: a spread copy
of a `BattedBall` or a `Substitution` keeps its brand, so code can copy a
valid one, drop the facts its rule needs, and still type-check. The
strict encoder refuses both values, which the coordinator confirmed by
running it, so nothing wrong is saved. Close it with a union if a later
tranche finds such a copy in real code.

The suite passes with three copies running at once on ten processors, and
tests with the five-second limit time out with six.

## Left by T04

From session `mxqe97fd-h4jmgb`.

- Known limit, accepted by the owner on 2026-12-16
  (`mxqgqng8-1z6nbt:F1`): the step's resolution returns the play it was
  given, so an undeclared key under `runners` stays on the returned play,
  and the encoder refuses it. It refuses the input play too, and the
  decoder admits neither, so only code in this repository could make one.
- For the credit tranche (`mxqffadt-vzd5i7:F4`): a strikeout with no
  fielders gives the putout to the catcher (section 7.7). T04 leaves it
  out, because section 8.9 says the first core credits nothing.
- For the Format tranche: a `RunnerPlayPart` cannot hold an error, so the
  importer states the safe outcome for a line such as `CS2(2E6)` or
  `PO1(E1).3-H`. `count-runner-parts.py`, beside the event files, counts
  these lines.

## Left by T05

From session `mxqjus4g-jrktnu`.

- For T06: add a test of the `forceOut` mark on a play that makes the
  third out with no order, where the kind is open and no order gives a
  force. One out, the batter out at first and an unforced runner from
  second out at third is such a play. The step accepts the mark, and no
  test would notice if it did not.
- For T06, a bug (`mxqmsz3r-7hud8c:F1`): a foul-fly error should clear
  `mayRunOnThirdStrike`, because a batter who stays at the plate shows
  that the strike before it was not his third. One out, a runner on
  first; an unknown pitch, a swinging strike, a foul-fly error that moves
  the runner to second, then a strikeout with the batter safe at first.
  The step refuses it as `BatterMayNotRun`, and rule 5.05(a)(2) allows
  it. The fix is in `stillAtBat` in `src/features/half-inning.ts`; the
  oracle's `strikeUnseen` probably needs it too.

## Skills v2.4.0 and TypeScript

The owner wants both upgraded soon (2026-12-16). What is known:

- The vendored skills are at `e02757f`. From there to the tag `v2.4.0`
  eight files change in the four vendored skills, about 520 lines added.
  `agent-baseline/baseline.md` does not change, so neither does the block
  in AGENTS.md. Read the whole diff first: it is instructions for agents.
- V01's code passes v2.4.0's reference lint config under our present
  toolchain, with no finding.
- Done on 2026-12-16: TypeScript 6.0.3 and the eslint family at the
  versions v2.4.0 was checked with (`docs/dependency-intake.md`). The owner
  chose one TypeScript version for everything. Move to 7 once
  typescript-eslint supports it.
- The vendored `tsdoc-gate.ts` now imports `typescript/unstable/*`, which
  only 7.0 has. Our tests run a port of the old one,
  `test/support/tsdoc-gate.ts`, on the compiler API, and passes on 6.0.3.
  The vendored file itself cannot run here until we move to 7.
- `lint-fixtures/` and its `expected.json` come from the same skills
  commit, and `test/lint/fixtures.test.ts` reads them. The fixtures changed
  with v2.4.0, and inline directives are now reported as notices, so the
  test needs to learn those.
- Also to update: `.claude/skills/VENDORED.json` with every hash, and
  `docs/dependency-intake.md`. Then drop the last sentence of "Closed
  vocabularies" in AGENTS.md.
- The toolchain half landed as a direct dependency commit, with the owner's
  OK, because the agents tarlatan launches have no network and cannot
  install packages.
- The re-vendoring is a code task. Agents cannot edit `.claude/` or
  AGENTS.md, so the coordinator copies the skills in, rewrites the manifest
  and corrects AGENTS.md. The agent teaches `test/lint/fixtures.test.ts`
  about notices and errors' severity, as `lint.ts` does in the skills
  repository, and makes `lint` and `engine` fail on warnings
  (`--max-warnings 0`), since ESLint reports the notices as warnings.
- The prose linter in `tools/prose/` comes from the same old commit, and it
  changed too. Decide in the task whether it moves with the skills.
- Roles (owner, 2026-12-16: "use Codex to implement and Claude to review.
  Ensure we're using Sol not Astra."): Codex implements and corrects on
  `gpt-6.2-sol`, which is tarlatan v0.3.12's default, and Claude reviews.
  Check the model in the run's rollout file after the first launch. The
  tarlatan session reports that the owner also paused live draws that day,
  to save Claude usage. Until it says they have resumed, do not draw, and
  write "owner role choice 2026-12-16 (draws paused)" where a receipt would
  go.

## How unions and orders are defined

Settled by the owner on 2026-12-16 and built by V01: "Closed vocabularies"
in AGENTS.md, and section 9 of the design. Text forms: nothing uses one
yet. Derive one with `Schema.toFormatter` when a log or a message first
needs it.

## Checks for the first code tranches

From the coordinator's reading of the 2026 Official Baseball Rules on
2026-12-15, after T01b's last review:

- Rule 5.11(a)(10) lets the game pitcher pinch-hit or pinch-run only for
  the DH. The design's table ends the DH role when a pitcher pinch-hits
  and does not say for whom he may. Test it.
- Under rule 5.11(b), a starting pitcher who is also the DH can no longer
  pitch once he is replaced as pitcher. The design does not state this.
  Test it.

Papers: the bibliographic details of Lamport 1978, Roh et al. 2011,
Attiya et al. 2016, Tarjan 1972, Myers 1986 and Weiss et al. 2010 match
Crossref. Not checked: Helland at CIDR 2015, Parker et al. 1983, INRIA
report RR-7506, the Haskell 2010 report, and the content of every paper.
Roh et al. matters most, since the order of sibling inserts follows it.
That order has no effect while one device writes at a time.

Export: the method T01b took out of the design is saved outside the
repository in
`~/Desktop/fourth-out-checks/runs/T01b/export-method-11.4-11.5.md`, as a
starting point for the export tranche. That tranche also changes section
11.5's fourth promise: an export that leaves out only the call of a game
is complete (owner, 2026-12-15).

## Follow-ups from the bootstrap (2026-12-03)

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
