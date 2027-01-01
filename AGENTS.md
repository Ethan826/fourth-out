# fourth-out: agent instructions

fourth-out is a phone-first baseball scorekeeper. It records a game as an
authoritative history of events and derives everything else by replay:
four editors (guided pad, raw
Retrosheet, Reisner scorecard, linear scorecard) over one game, Retrosheet
import and export, and a plain-text handoff format that reopens a game
mid-plate-appearance on another device. `vision.md` is the owner's
statement of what to build. When this file and `vision.md` disagree about
what is being built, `vision.md` wins. When they disagree about how, this
file wins.

Status (2026-12-27): the core event model is designed and approved
(`docs/plans/2026-12-13-event-model-design.md`). The ledger with its fold
(T02), the typed events and lineup cards (T03), and the step for pitches,
runner plays and plate appearances (T04), batter plays (T05), substitutions
(T06a) and the end of a game (T06b), and replay with the decide functions (T06c)
are built, and the count is one state (T06d). Every property has its own comment (T06e). A game has its own identifier,
and `receive` joins a ledger from another device (T07a). A game travels as
a JSON Lines handoff file (T07b). Real games from Retrosheet replay through
the step and are checked against Chadwick's `cwevent` (T08a, T08a2), and catcher's
interference is accepted after an in-play pitch, as Retrosheet writes it (T06f). Records
are written as Retrosheet event file text (T09a), a play marked as a divergence from
the rules included, with a comment that names it (T09h), and each line
states every runner's advance (T09i). A game's events are grouped into the rows of the
linear scorecard (S01). A table made from the real games lists the likely results of each
play, for click entry (S02). A click on a play button, with its fielders and where everyone
ended, becomes an exact play (S03a), and a click can also add a pitch that the scorer
missed (S03b). For a click, the likely results are listed in order, and each button is ready or
refused with its reason (S03c). The pitch that ends an at-bat brings its walk, strikeout or hit
batter with it, and the pitch after a missed count asks for the umpire's (S04a). A runner play on the
pitch of a strikeout or a walk joins that result as one play (S04b). Before an act is written, the pitches
that it would move to another batter are listed (S04c). The latest strikeout, walk or hit batter has a menu
that takes it back or changes it, and an older at-bat may end with a runner's third out (S04d).
Undo takes back the newest act in the game, whoever recorded it (U02). Runtime
keeps text files so that a crash never leaves half a file, holds one lock on their folder, and makes random
identifiers (R01). One function turns what the scorer did into a question, a refusal
or a proposed act (R02a). Program opens games and saves their acts. A request whose
answer was lost can be sent again, also after a restart (R02b). Program also receives a copy of a game from
another device and gives a game's handoff text. Every refusal of a call is a failure
(R03a). A search of two devices that send each other copies tries every order of moves within bounds,
and in all of them receiving loses no act (R03a2). `bun run games` lists the saved games, receives a handoff
file, and writes handoff and Retrosheet files. A Retrosheet file of a game that is not over, or that lacks a
pitch or a play, ends with a line that says so, and its default name has `partial` (R03b1). The order of the rest is in
`docs/plans/2026-12-15-core-build-plan.md`; `docs/backlog.md` says what
comes next.

## Commands

```
bun install          # dependencies, exactly as bun.lock records them
bun run check        # tsc for the tree and for the core layers alone, ESLint, the prose gate, the agent-baseline drift check
bun run test         # vitest: the lint fixtures, the vendored-copy pins
bun run verify       # check, then test; GitHub runs the two halves side by side
bun run engine       # the core layers alone: types, lint, recursion audit and tests
bun run timing       # the core tests one file at a time; fails on one over 1,250 ms
bun run games        # the command for saved games; without arguments it prints its four forms
bun run recursion    # the audit that src has no recursion; check runs it, and engine runs it on the core layers alone
```

Except for `bun install`, none of these runs on the owner's Mac (owner, 2027-01-01). About seven agents
share it, and it has failed twice in a week under the load. That covers the coordinator,
the agents that tarlatan launches and every subagent. It also covers planted faults,
searches, real-game checks, kill tests and timing. Push a branch named
`perf/**` and read the run. The owner allows that push for any task without asking each
time (2026-12-25). It is public, and it does not cover overwriting a branch or a push to `main`.
On the Mac an agent may edit, use git, run a formatter or the prose linter on a file it
changed, and run a script that takes a few seconds. A small run is no exception.

`.github/workflows/verify.yml` runs `bun run check` and `bun run test`, all tests
included, on a push to those branches and to `main`. A commit goes to `main` only
after that run ended with `success` for the same commit. A push runs only its last
commit, so push each commit of a series to a branch of its own.

`.github/workflows/mac.yml` runs the tests of saving on a Mac, on a push to `main` or by
hand. A landing does not wait for it, because GitHub sometimes has no Mac free and
cancels the job before its first step. A run that started and failed is a defect to fix.
It is the only run that tests the refusal of a name that differs from another in case
alone. Before looking for a hang in any job, check that the job got a runner.

For work that no workflow does, such as planted faults, add a temporary workflow on a
throwaway `perf/**` branch. Use at most six jobs at once.

A test on the default timeout takes at most 1,250 ms alone, a quarter of
the timeout (owner, 2026-12-20). A slower test cuts its work, or sets its own
timeout with a comment giving its measured time and why its input must be that
large.

The core tests are timed on a GitHub runner (owner, 2026-12-25).
`.github/workflows/timing.yml` runs `bun run timing` on a push to a `perf/**` branch,
or by hand. There the limit has no exceptions, even for a test with its own timeout;
adding one is the owner's decision. For it to be timed, a test for a core module goes under `test/domain`,
`test/features` or `test/format`. For a test outside the core, run `bun run test:slow` in a
temporary workflow.

## Architecture

Use the decision-core architecture (skill `decision-core-architecture`).
`vision.md` asks for an onion with a pure TypeScript core; these are its
layers here:

| Layer | Holds |
| --- | --- |
| Domain | Pitches, plays, runner movements, substitutions, lineups and game state, as types and pure constructors. |
| Features | The one set of rules: apply an event to a state, replay a history to any point, check a play against game state, and decide what a commit or an undo does to the history. |
| Format | The Retrosheet codec and the handoff format, decoding and encoding only. |
| Runtime | Storage and the clock, in Effect. |
| Program | Wires capabilities to Features. |
| Facade | The editors. They convert input to calls and render what comes back, and decide nothing. |

The layer table is in `eslint.layers.json`, which `eslint.config.js` reads,
and ESLint fails an import that crosses an edge it does not allow. The
README's diagram draws the same table; `test/docs/onion.test.ts` fails when
they differ. The game history is the one
authoritative record. Outs, score, base occupancy, the inning, the batting
side and the expected batter are derived by replay, never stored beside it.

Load the skills `effect-v4` and `readable-functional-code` before writing or
reviewing code in `src/` or `test/`, and `decision-core-architecture` before
placing a new module or designing a boundary.

- TypeScript with Effect v4, exact pins, `bun.lock` committed.
- Inject implementations; never select behavior with a flag or an
  environment check.
- Compose published components and name their sources (skill
  `compose-published-primitives`). Flag any invented algorithm.
- No Node type package. A Node call a test or the runtime needs is declared
  in a `.d.ts` beside it (see `test/support/node.d.ts`), one reviewed line
  at a time.

## Lint

`eslint.config.js` sets this project's parameters for the reference rules
in `.claude/skills/effect-v4/lint/eslint.rules.js`. Never edit the vendored
rules; a rule change goes into the skills repository and arrives by
re-vendoring. The must-fail and clean fixtures in `lint-fixtures/` come from
the same skills commit, and `test/lint/fixtures.test.ts` requires each to
report what `lint-fixtures/expected.json` lists. No lint-disable comments.

### Closed vocabularies

A closed vocabulary (event types, bases, fielding positions, pitch codes,
batted-ball types) is defined once as a `Schema.Enum` in Domain, named in
the singular, such as `Base`. A member is `Base.enums.First`, and no other
file writes the strings. The type, the keys of records and any order derive
from the schema: use `memberOrder` (`src/domain/vocabulary.ts`), and export
the `Order`, never a rank. Register each one in `vocabularies` in
`eslint.config.js` so ESLint bans its names as string literals elsewhere.
A tag that only one Format decoder knows, such as a Retrosheet token, stays
a constant at the top of that decoder.

### Identity values

A bare identity value is a magic constant (owner, 2026-12-18): `""`, `[]`,
`{}`, `0` as the start of a sum, and `true` or `false` as the start of an all or
an any. Take it from the module that names it, such as `String.empty` or
`Arr.empty()`, or from the `initialValue` of its `Reducer`. Write a
concatenation as `String.ReducerConcat.combineAll` over its pieces, and an
optional piece as a fold over `Arr.getSomes`, or with `Boolean.match` and
`String.empty` when a flag decides it (`cond ? "*" : ""` is the bare form). A join with a real separator, such
as `";"`, stays `Arr.join`.

## Vendored code

Third-party copies are pinned by hash and checked by
`test/docs/vendored.test.ts`. Refresh a copy from the commit or tag named in
its manifest, rewrite the manifest, and record the change in
`docs/dependency-intake.md`; never edit a copy in place.

- `.claude/skills/`: `decision-core-architecture`, `effect-v4`,
  `readable-functional-code`, `agent-baseline`, `exact-and-total` and
  `gate-integrity` from
  github.com/Ethan826/skills, pinned by `.claude/skills/VENDORED.json`.
  Codex reads them through the relative link `.agents/skills`. They are
  vendored because Claude Code launched by tarlatan reads only project and
  local settings.
- `tools/prose/`: the prose linter, pinned by `tools/prose/VENDORED.json`.

## Working under tarlatan

tarlatan is the owner's supervisor that runs implement, review and
correct cycles on this repository. It runs from a tagged release outside
the repository (`docs/dependency-intake.md`), its configuration lives
outside it too, and each live client run needs the owner's authorization.

These hold for every agent tarlatan launches here, and for anyone else:

- If Bash is denied a read or an edit inside the worktree, use the Read,
  Edit and Write tools instead. If the denial is of the effect itself (a
  path outside the worktree, a protected path, a git commit), quote the
  denial and stop (owner ruling, Pinnule item 15).
- The supervised step has no tool for deleting files. List any deletion in
  the handoff report for the supervisor to make.
- An agent that tarlatan launches runs no checks and no tests, and its handoff says
  so. That does not make the work incomplete. The coordinator pushes the tree to a `perf/**` branch
  after the handoff, records the result as a ruling before the review, and sends each
  failure back as a correction.

The coordinator takes four more steps on every code task (owner, 2026-12-28):

- Before the task review, write a list with each rule of the design beside the
  task's ruling for it. The list covers every section of the design whose functions the
  task touches, dated additions included. Settle every difference, and give the list to
  the task reviewer with the task.
- Before the task review, try each ruling on ordinary plays, and give each part of it a
  row in the task's test table.
- Before the first code review, match every row of the task's test table with a
  named test and the exact assertion that meets the row. An expected value taken from the
  code under test does not meet it. Give any row that is not met to the reviewer, and tell
  the owner about it.
- In a report on a real-game check, give every count that differs, was left out, was
  skipped or was made up by the script.

## Prior art and provenance

`docs/prior-art.md` records what was studied and what it taught. Chadwick is
GPL-2.0-or-later: take its ideas, never its code. Do not copy, translate or
closely paraphrase its C into this project. Running `cwevent` as a separate
program in a differential test is fine. boxball-rs has no license, so the
same rule holds for it. Retrosheet event files used in tests stay in the
ignored `data/retrosheet/`. Commit synthetic fixtures and counts, and give
Retrosheet's required notice wherever its data is distributed.

## Documentation

Every exported declaration in `src/` has a TSDoc comment that says what it
is or does, its units and edge cases where they matter, and the rule it
implements. So does every property, at the property (owner, 2026-12-17):
what it holds, its unit or range, and when it is none or empty. The type's
own comment says what the whole is. This covers the properties of exported
interfaces and object types and the fields of every `Schema.Struct`,
`Schema.TaggedStruct`, `Schema.Class` and record of schema fields; it leaves
out `_tag`, the members of a `Schema.Enum` and lookup tables.
`test/docs/tsdoc.test.ts` and `test/docs/tsdoc-properties.test.ts` fail on
an export or a property without one, and on a scan that finds fewer than
its minimum; raise the minimums when a change adds exports or properties.

## Records

Findings, follow-ups and deferred decisions go in `docs/backlog.md` until
the owner authorizes filing issues in github.com/Ethan826/fourth-out
(skill `decisions-as-issues`). Design decisions and their reasons go in
`docs/`.

## Writing

American spelling. Run the humanized-prose-review skill on README and
documentation prose. `bun run prose` fails on a blocking finding in any
Markdown file outside the exclusions listed in `tools/prose/check.sh`; fix
the wording rather than adding a keep entry.

## Commits

Conventional commits, `type(scope): subject`. The body gives the reason
for the change; the diff already shows what changed. Each commit passes `verify.yml` on its own.

<!-- agent-baseline:start v6 -->
## Agent baseline

These rules hold in every session and every subagent. They live here
because skills load only when they trigger, and this file is always read.
The agent-baseline skill installs this block from its source file, so
change that file and reinstall.

- Own every failure you see: name it in your report, then fix it or file
  it. "Already broken" exempts nothing, and a check that fails and then
  passes on a rerun has still failed. Fix every instance of a pattern,
  including the ones nobody pointed at. Writing a limitation down instead
  of fixing it keeps the failure. Treat each check as a floor: never
  loosen a tolerance, weaken an assertion, or delete a test to get green
  (root-cause-debugging).
- When a check, a review, or the user finds a defect, or you find your own
  mistake, ask at once what let it through: which rule, skill, or gate
  should have caught it, and why it did not. Say so in your report, say
  where else it occurs, and fix that cause as well as the instance: name
  the test, script, or gate that now stops it. A promise, a note, or firmer
  wording for a rule that was already broken is not a fix. If the change
  needs approval, propose it in the report and ask
  (root-cause-debugging).
- When you find that you made a mistake, broke a rule, or reported
  something wrongly, in this session or in a step that your log records,
  you must open the retrospective skill before you commit. Where the skill
  is not installed, tell your human partner what you did and wait for
  their answer before you commit (retrospective).
- Never use an escape hatch: no lint-disable or type-checker suppression
  comments, no casts or non-null assertions to silence the compiler, no
  skipped or focused tests, no new allowlist entries, and no edits to
  checks or configs to get green. Overriding a rule on your own judgment
  is worse than a mistake, however good the reason. If a rule blocks you,
  stop and report the line and the rule.
- In coding practice, take the stricter option without asking. Product
  decisions, such as a threshold, a default, or behavior a user would
  notice, go to the human.
- Run the command that proves a claim before you make the claim
  (verify-before-claiming).
- You must run the humanized-prose-review skill on any prose that other
  people will read (a README, documentation, release notes, a pull request
  description) before you show it, commit it, or paste it into a task. Put
  the summary line of its linter beside the text. Prose with no summary line
  has not been reviewed. Running the examples on a page checks its facts,
  and says nothing about whether a reader can follow it. For a commit
  message, you must run the linter, with `--plain`. Where the skill is not
  installed, say that the prose is unreviewed.
- Stage explicit paths, never a directory. Leave the user's untracked
  files alone; they are the user's work in progress.
- Never push, publish, or file anything remotely without an explicit OK
  for that action. One OK covers one action. If CI or deploys are
  billed, batch commits and wait to be asked (landing-a-branch).
- If a tool call is denied, stop and quote the denial. Never reach the
  same effect another way, since that defeats the policy behind the
  denial. A message that only asks you to reshape a command
  is not a denial; follow it.
- Brief every subagent as if it sees only this file and its brief. Some
  harnesses pass memory or the conversation to a subagent and some do
  not, so never rely on either. Put the rules a subagent needs in this
  file or in its brief (dispatching-agents).
- Before expensive agent work, state the cost, and wait for a yes when
  the cost is large; the human pays for it. Answer status questions
  cheaply.
- Count a finding as captured only once it has a durable record, such as
  an issue. A chat message or an agent report does not count
  (decisions-as-issues).
- Use no emoji anywhere. Write words such as PASS and FAIL instead.
<!-- agent-baseline:end -->
