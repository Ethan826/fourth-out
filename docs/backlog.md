# Backlog

The ordered work queue and the follow-ups nobody has filed yet. The
repository is github.com/Ethan826/fourth-out (public). Move an item to an
issue there once the owner authorizes filing.

## Checkpoint, 2026-12-18

Read this first in a new session, then "Delegation" and the skill
`tl-coordinator`.

Where to start (checkpoint of 2026-12-21): T06g, the divergence mark in the
core, is done and pushed (session `mxxtqsey-s0r5r4`, `9924d5b`). tarlatan is
v0.3.18 since 2026-12-28, Bun 1.5.0 locally and in CI. Live role draws are closed
to new tasks: wave w2's implementer cap is used and no new wave is open (the
Tarlatan session, 2026-12-25), so the owner chooses each task's roles. The export
agrees on 24,488 games of 26,727. V02, Skills v6.0.0 with `src` fixed, is done
(session `my3dmohm-x6pkut`, 2026-12-25, `2947799`). Q02, which times the core
tests on GitHub's runners, is done (session `my3hm6e1-2ifs9f`, 2026-12-25). The
next work, split off from V02 by the owner on 2026-12-21, moves
`tools/chadwick/**` out of `testFiles` in `eslint.config.js` and fixes the 442
reports in 30 files that this adds. It is four tasks. V03, 18 files, is done (session
`my3j611h-4pimb9`, `a5ca54e`). V04, five files, is done (session `my3pecm1-l4eyyg`, `58527a4`).
The last seven files, with 136 reports, are two tasks (owner, 2026-12-25). V05,
`credit-check`, `outcomes` and `pitches`, is done (session `my3to1tk-v5l7af`,
`7afb8ec`). V06, `game`, `play`, `problem` and `replay`, is done (session
`my4k7qnc-v6mnk5`, 2026-12-26, `e620329`), so the lint covers all of `tools/chadwick/`.
The vendored skills are v7.0.0 since 2026-12-28.
T09h, the divergence mark's `com` record, is done (session `my62i33w-k6xz35`,
2026-12-27, `9bbfd9f`). T09i, every
runner's advance stated in the exported line, is done (session `my66ebt8-df9p24`,
2026-12-27, `508055a`). S01, the rows of the linear scorecard and step 3 of the first
release, is done (session `my6hgbpk-uwvt3q`, 2026-12-27, `b838e0f`). By the agreed order,
step 4 comes next: click-entry support, which is the plays that make sense now and
the default advances. The owner approved its design on 2026-12-27
(`docs/plans/2026-12-27-click-entry-design.md`), in three tasks. S02, the table of likely
results, is done (session `my7dhn06-j5m407`, 2026-12-28, `2ae018b`). S03 is split in three, since the
lists must try each play on the step. S03a, the play that a click makes, is done (session
`my7hx9vy-y0ul12`, 2026-12-28, `bf10c8c`). S03b, the buttons
with no rows in the table and the pitch for a scorer who missed one, is done (session
`my7l3d7g-ujvs6w`, 2026-12-28, `bf7c098`). S03c, the lists and the state of each
button, is done (session `my7p62p6-w9r2w9`, 2026-12-28, `9c2521f`). S04 is split in three
(owner, 2026-12-28). S04a, automatic results and the pitch after a missed count, is done (session
`my82i9pe-d2zhtd`, 2026-12-28, `f7e991e`). S04b, a runner play on the pitch of a strikeout or a
walk, is done (session `my854ko0-eoecbg`, 2026-12-28, `95befa1`). The rest is in two parts. S04c, `movedBy` and
the rule that a replaced older at-bat still ends in a result, is done (session `my945reg-kwzkwx`, 2026-12-29, `43038ac`). S04d, the question "On that pitch" with its correction in
the ledger, and the menu that takes a result back, is done (session `my9fiss0-nhrtm9`, 2026-12-29, `3f2285c`). That ends step 4 of the first release.
Step 5, keeping games on disk, has an approved design (`docs/plans/2026-12-29-keeping-games-design.md`) in five tasks. The Effect upgrade (R00, 2026-12-29,
`b27c9a4`) and undo across restarts (U01, session `my9lj342-nnctr3`, 2026-12-29, `6d8d4a2`) are done. U02 (session `myafmkza-ovf4g4`, 2026-12-30, `55be99c`) replaced U01's rule with
one undo for the whole file. R01, the services on disk and in memory, is done (session `myatj2y6-8d7ffd`, 2026-12-30, `c626478`). R02, Program from the list of games to
a saved act, is two tasks (owner, 2026-12-31). R02a, from what the scorer did to a proposed act, is done (session `myc285st-1e5i2q`, 2026-12-31, `d34c748`). R02b, which opens games and saves the acts, is done (session `myc9dclz-pj7wds`, 2026-12-31, `f2eedaf`).
R03 is three tasks (owner, 2026-12-31). R03a, which receives a game and gives its handoff text, is done (session `mych2afv-33yn6l`, 2026-12-31, `cbbb9dd`). R03a2, the search of two devices, is done (session `myck9y4z-s5r4gw`, 2027-01-01, `1f9eec7`). R03b is in two parts (owner, 2027-01-01). The first, R03b1, the Retrosheet file and the command, is done (session `mydi3lmj-tyvno5`, 2027-01-01, `f50b445`). The second, R03b2, the crash tests on a real disk, is done (session `mydn7p1c-46alyh`, 2027-01-01, `8d11f84`). That ends step 5 of the first release. Step 6, the screens, is next and has no design yet.
Import from Retrosheet (T08b) has to recognize the comment that ends a partial file of ours. Step 5 has used about 113.4 million Codex tokens. Its former limits came from the coordinator's own estimates, and the owner dropped them on 2027-01-01.

Open items under "Left by" and "Found by" below, listed so that none goes unseen (S01,
2026-12-27). Read the item before filing a new one like it:

| Section | Open |
| --- | --- |
| Left by T04 | putout for a strikeout with no fielders; errors on a runner play's part |
| Left by T06a | what T08b's import needs: home club batting first, older rules, a tied call |
| Left by T06e | method and index signatures in the property scan; the skill's own gate |
| Left by T07b | `-0` in a count |
| Left by T08a, T08a2 and T09b | minor findings, none of which changes a result |
| Left by V02 | 2, no gate for import cycles |
| Left by V04 and V06 | two lint proposals for the skills repository; one bare zero |
| Left by T09h | 2, a note missing by type; 3, bare separators in tests; 4, timeouts under load |
| Left by T09i | 1, the tied walk-off inside the park; 2, L8 under load; 3, bare zeros in a test |
| Left by S01 | 1, unexplained numbers in a test generator; 2, timeouts under load |
| Left by S03a | 2, an error with an assist, then the batter out, cannot be exported |
| Left by S03b | 4, the checker's missing inside-the-park mark; 5, a pickoff out that loses its fielders; 6, unusual endings in the generated plays; 7, four proposals |
| Left by S03c | 2, no gate for the house budgets; 4, whether the line width covers tests |
| Left by S04a | 1, no real case after strike three; 2, when to commit a task |
| Left by S04b | 1, a steal with a wild pitch on one pitch; 2, Retrosheet's `NDP`; 3, three proposals |
| Left by S04c | 2, core tests near the time limit; 4, proposals |
| Left by S04d | 1, four cases missing from the random histories; 2, expected references taken from the code; 3, a script for the findings files; 4, proposals |
| Left by U01 | 3, proposals; 4, a gate for line width |
| Left by U02 | 2, a test near the time limit |
| Left by R01 | 1, what a save drops from a file; 4, proposals |
| Left by R02a | 3, proposals |
| Left by R02b | 2, the time of a list; 3, proposals |
| Left by R03a | 3, proposals |
| Left by R03a2 | 1, the older search times out under load; 2, one condition of the cache; 3, proposals |
| Left by R03b1 | 1, real games that cannot be exported; 2, a test near the time limit; 3, no real called game; 4, proposals |
| Left by R03b2 | 1, two starts at the same moment; 2, an older test with the same belief; 3, proposals |
| Found by the skills v7.0.0 update | 1, a script that refreshes the vendored copies; 2, a gate for checks run before the last correction |
| Found by T09e | 1, a test for the listed order |
| Found by T09f | 3, six games that still differ |
| Found by T06g | 1, two long files and a gate for length; 2, a gate for unmarked schemas |

Skills repository (`~/Desktop/skills`): v2.7.0 named identity values and
v3.0.0 added the baseline bullet "ask why a defect got through"; both are
pushed and tagged, with behavioral tests. The owner is passing a lint for bare
identity values and a rule that a regression test must exercise the code it
guards to Codex there; the coordinator's spec is
`~/Desktop/fourth-out-checks/runs/T08a3/codex-lint-spec.md`.
That lint shipped in v5.0.0, and V02 vendored it and fixed the reports in `src`.

- Done on 2026-12-18: T09c, the export projection (session `mxth78ic-sn9hu3`,
  `b87c274`), and T09d, the round trip (session `mxtjohxu-b5t1hh`, `5738771`).
  T09d's session record has the counts; its report is rewritten by each run.
  T08a3, the checker's fielding credits (session `mxtowz5h-huqi3x`, `b22d429`).
  T09e, the writer's outs (session `mxtsty7o-vhvdvw`, `c399113`).
  T08a4, throw targets (session `mxulxd68-bx8lil`, `75975a3`).
  T09f, main-part errors (session `mxunogkl-gso6n5`, `496b278`).
  T08a5, the third-out force (session `mxut5op9-6hxe2n`, `3dd9920`).
  T08a6, advance causes (session `mxv20cra-xtsysd`, `14afca1`).
  Q01, slow tests within a quarter of the timeout (session `mxw8bf47-56oni1`,
  `eb88f15`).
  T09g, batter out on an advance after the chain (session `mxxflv3l-u9bvbj`,
  `2157518`).
  T06g, the divergence mark in the core (session `mxxtqsey-s0r5r4`, `9924d5b`).
  V02, Skills v6.0.0 with `src` fixed (session `my3dmohm-x6pkut`, `2947799`).
  Q02, core tests timed on GitHub's runners (session `my3hm6e1-2ifs9f`, `4719b53`).
  V03, half of the checker's tools linted (session `my3j611h-4pimb9`, `a5ca54e`).
  V04, five more of them (session `my3pecm1-l4eyyg`, `58527a4`).
  V05, three more, with the tally returned (session `my3to1tk-v5l7af`, `7afb8ec`).
  V06, the last four, and the engine type check in `bun run check` (session
  `my4k7qnc-v6mnk5`, `e620329`).
- Filed, not yet placed in the order: "Follow-up: bare identity values" and
  "Follow-up for export: writer refusals", both below. T08b inherits the import
  side of "Found while drafting T09c".
- Approved to follow, in this order: T09d, the `cwevent` round trip over the
  real games (done); the divergence-mark task
  (`docs/plans/2026-12-18-rule-divergences-design.md`); the audit checker task
  (roadmap items 1 and 2, `/OBS`, a runner who steals and goes on to the next
  base on the wild pitch, and the notice wording in `tools/chadwick/report.ts`);
  heald's T10 test input, which the coordinator writes without a session.
- Waiting on the owner: rules by season (roadmap item 4) needs a design
  conversation; whether fourth-out writes its grammars against heald's API early
  is still open.
- The single Retrosheet report waits for roadmap items 1 to 5. The prover is at
  github.com/Ethan826/issue-repros, `retrosheet-event-file-errors/`; the owner's
  own Codex run has local, uncommitted changes in that clone.

- Built, in tarlatan sessions that are closed: T02 (the ledger and its
  fold), T03 (the typed events and lineup cards), T04 (the step for
  pitches, runner plays and plate appearances) and T05 (batter plays,
  awards and third outs). Each has a session record in `docs/plans/`.
- Done on 2026-12-16: the vocabulary change in the skills repository
  (v2.4.0), Effect 4.2.1 here, and V01, which made every vocabulary a
  `Schema.Enum`.
- Done on 2026-12-17: T06a, substitutions and the lineups during a game.
- Done on 2026-12-17: T06b, extra innings, the placed runner and the end of a
  game. The step now scores whole games.
- Done on 2026-12-17: T06c, replay, the state at a point and the decide
  functions. A program can keep a game with nothing outside the core but storage.
- Done on 2026-12-17: T06d, the count and the pending result as one state.
- Done on 2026-12-17: T06e, a comment on every property (the owner's rule, now in
  AGENTS.md "Documentation").
- Done on 2026-12-17: T07a, a game's own identifier and `receive`.
- Done on 2026-12-17: T07b, the handoff file as JSON Lines. A game saved on one
  device reopens on another.
- Done on 2026-12-17: T08a, real games checked against Chadwick 0.12.0
  (`0116475`, session `mxs9odnt-rfn73m`). The session record has the counts; the
  run outputs are in `~/Desktop/fourth-out-checks/runs/T08a/`, and `report-2.md`
  is the last full report. Its five overruled findings are under "Left by T08a".
- Sorted on 2026-12-17: T08a's 1,623 other endings, under "T08a's differences,
  sorted". No rule mistake found.
- Done on 2026-12-17: T08a2, the checker reads where outs were made from the
  event text (`f41feeb`, session `mxscwkpa-yr1kvn`). 155 games still end otherwise;
  `~/Desktop/fourth-out-checks/runs/T08a2/report-2.md` is the last full report.
  Its three overruled findings are under "Left by T08a2".
- Sorted on 2026-12-18: T08a2's 155 games, under "T08a2's differences, sorted".
  No rule mistake found.
- Done on 2026-12-18: T06f, catcher's interference after an in-play pitch, the
  design change the owner approved that day (`7c0ebe1`, session
  `mxt2452l-32t76`). All 25 games it named replay past the play; one,
  `CHA201607050`, then stops because the checker does not read `/OBS`.
- Done on 2026-12-18: the Retrosheet error report, a prover in
  github.com/Ethan826/issue-repros under `retrosheet-event-file-errors/`, written
  by Codex, with fourth-out as a submodule. Pushed at `98b18b7` (owner's OK,
  2026-12-18); the owner sends the email, drafted in
  `~/Desktop/fourth-out-checks/retrosheet-email-draft.md`.
- Next: the order agreed for the first release.
- Export checked against Chadwick until import exists (owner, 2026-12-18:
  "Approved, as long as that doesn't create a ton of tech debt"). Section
  11.5's promise 1 is defined through `importEventFile`, which is T08b and needs
  heald. The coordinator had not seen that when the order was agreed. Until T08b,
  T09 checks promise 1 by running `cwevent` over the exported text and comparing
  its state with the replay, as section 11.4 says; promises 2 to 4 stand. Export
  leaves out what section 11.2 says the import refuses, with the same reasons.
  T09 splits into T09a (the writer), T09b (the projection, `leftOut` and
  promises 2 to 4) and T09c (the round trip over the real games); the
  coordinator split the first part again on 2026-12-18 to keep each session
  small.
- Done on 2026-12-18: T09b, `normalizePlay` and `StatedPlay` (session
  `mxtcqzm7-uwb3g8`, `0b512d9`), built ahead of import because export needs them. Export is
  now four tasks: T09a the writer, T09b `normalizePlay`, T09c the projection,
  T09d the `cwevent` round trip.
- Done on 2026-12-18: T09a, the Retrosheet writer (`298bfdd`, session
  `mxt45ms2-9oi711`). For T09b: `cwevent` drops a game with no `info,date` and
  warns with no `info,number`, so the projection must supply both.
  - The gap until T08b: `cwevent` gives only some fields of section 8.1, such
    as the outs, the score and the bases. It gives no designated-hitter status,
    pitcher responsibility or kind of an out. T08b adds the re-import check, and
    both checks stay.
  - The writer follows section 11.2's rules for what the import accepts, so the
    files stay readable by fourth-out's own import. What `cwevent` tolerates
    does not set the rules.
- First release (owner, 2026-12-17): "a rudimentary app we can serve locally
  that will allow typing in a linear scorecard possibly with clicking. This could
  be a mobile web app too, but not yet a mobile app." It is the linear scorecard
  of `vision.md`, served locally, a web app that may work on a phone's browser.
  Design it with the owner, one question at a time, before any task.
  Answers so far (owner, 2026-12-17): entry is both clicking and typing at once.
  Buttons for ball, called strike, swinging strike and foul, with rarer pitches in
  a context menu; and a typed line such as `BCBSX.S7/L7.1-3`, pitches then the
  play in Retrosheet's event notation.
  Then (owner, 2026-12-17), for where a typed play is read: option 3: in the
  first release only pitches are typed, plays chosen by clicking, typed plays
  later; and "let's defer the need for Heald as long as possible by adding all
  the 'backend' features we can first."
  The order the owner agreed on 2026-12-17: (1) finish T08a, then sort its
  real-game differences and fix the rule mistakes; (2) Retrosheet export (T09),
  checked by Chadwick; (3) the linear scorecard's rows, a pure function of a
  replay; (4) click-entry support, the plays that make sense now and the default
  advances; (5) Runtime and Program; (6) the screens, with a UI framework for the
  owner to approve.
- Open each session with `--implementer codex --corrector codex --reviewer
  claude` while live draws are paused. The defaults are the reverse, and roles
  cannot change later. Before the first launch, `tl next` must say
  `implement (codex)` and `review (claude, whole)`. T06d was first opened with the
  defaults and abandoned before any launch.
- What a coordinator does in each round, as in T06a to T07b:
  1. Launch each `tl` step in the background with its output in
     `~/Desktop/fourth-out-checks/runs/<task>/`. Confirm that it printed
     `Launching`, and that the first Codex rollout says `gpt-6.2-sol`. `implement`
     takes `--waive`; `review` and `correct` take `--waive --attest`; `task review`
     takes neither.
  2. Read the handoff and all of the source. Run `check-fourth-out.sh`, then
     `bun run engine`, and time the tests.
  3. Break rules one at a time in a copy of the tree. `mutants-1.py` in
     `runs/T06a` and `runs/T06b` are the models. Play long random games against
     the oracle: `runs/T06b/long-random.test.ts`. For the decide functions, use
     `random-histories.test.ts` and `timing.test.ts` in `runs/T06c`. For a
     refactor, play the same games on the old and new code, as
     `compare-games.test.ts` in `runs/T06d` does. Make copies in new folders, so
     that nothing has to be deleted. For a change to comments only, compare the
     tokens of `src/` (`tokens.ts` in `runs/T06e`) and count with a script of
     your own (`inventory.ts` there).
  - Shell: zsh does not split a variable into words, and macOS bash 3.2 has no
    `mapfile`. Read a list of paths with `while IFS= read -r` into a bash array.
  4. Record the results with `ruling add`, then review. Check each finding before
     it is passed on.
  - Get a green run of `verify.yml` after every correction, and never take a
    handoff's word that it passed: T07b's second correction reported 1,284
    passing tests while one failed in every run.
  - Under Bun an Error hides these fields from `toEqual`: line, column,
    sourceURL, originalLine, originalColumn, message, cause and stack.
    `test/docs/tagged-error-fields.test.ts` refuses them on tagged errors.
  5. `correct --findings` needs `# Findings` first, then `## Owner's notes`, then
     the draft's findings unchanged.
  6. A review with only minor findings, after a whole-tree review, gets no further
     round. Overrule each with a note, and record it here.
- Landing: close the session, apply the worktree's patch, compare every file, run
  `verify` and `engine`, and commit. Check with `tl account`. Then correct the
  design, add the session record, and commit those. Ask the owner before closing,
  committing and pushing, in one question.
- List every change to the approved design when asking for a task's approval. In
  T06a one was left out.
- Ask for the push with the commits each time a task lands (2026-12-16).
- The wrapper is `~/.config/tarlatan/tl-fourth-out`, on v0.3.18, and the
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

Live role draws are closed to new tasks since 2026-12-25; the owner chooses the
roles. What follows records how they worked.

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

- Roles (owner, 2026-12-16: "use Codex to implement and Claude to review.
  Ensure we're using Sol not Astra."): Codex implements and corrects on
  `gpt-6.2-sol`, which is tarlatan v0.3.12's default, and Claude reviews.
  Check the model in the run's rollout file after the first launch. The
  tarlatan session reports that the owner also paused live draws that day,
  to save Claude usage. Until it says they have resumed, do not draw, and
  write "owner role choice 2026-12-16 (draws paused)" where a receipt would
  go.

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
with it on 2026-12-15. Skills v2.2.0 (commit `dcef495`) added the same
advice to the agent-baseline skill.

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
fixed in T01b. Of the two from the last review of session
`mxpb2epx-ucvotd`, N2 was settled by T06a. N1 is open and kept verbatim.

#### mxpdunoh-at8wpi:N1 (minor)

Claim F6's fixed cases list the section 13.9 plays export can write as 'P, Q, F, F2, F0, M1, M2, M1c, M2c, Mc, McF and T0', but section 11.5 now lists the new play R as writable too, and the 11.2 row says R imports as F0 does. Add R to F6's list so the claim tests what 11.5 promises.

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

## Left by T06a

From session `mxre522e-m8w7jk`. T05's two leftovers are done in it.

- For T08: the import meets `ReentryNotAllowed` in one real game
  (BOS201708250, Chris Young's turn at bat in the ninth).
- For T08, found while writing T06b: in eight of the games the home club
  batted first (`info,htbf,true`), and "home team" in the rules and in the
  step is the team that bats last. Games before 2020 have no placed runner, so
  the import needs a rules profile for them. One tied game was called and never
  resumed (PIT201609290), which the step refuses as `CalledGameTied`. A
  `radj` line for the player before the pitcher becomes a `placedRunner`
  event.
- The code and its tests cite this session's ruling R10 by number in a few
  comments. The session record has its text.

## Left by T06b

From session `mxrqv5f7-sg2ozk`.

Its one leftover, a property over new late games, was done in T06c. T06c's, a
fixed test of an insert before a refused event, was done in T06d.

## Left by T06e

From session `mxs29tlo-ekdhgg`.

- The property scan skips method signatures and index signatures. `src/` has
  none today. If one is added, decide whether it needs a comment, and extend the
  scan with a test.
- The vendored reference gate in the skill `readable-functional-code` checks
  exports only. The property rule belongs there too, and in the skill's text, so
  that other projects get it. That is a change to the skills repository, and it
  needs the owner's OK.

## Left by T07b

From session `mxs5ne5a-qbcx5y`.

- A deliberate edit of a play still reads as a valid file. A checksum on the last
  line would catch it; the owner left it out of version 1.
- `-0` and `0` share a text. No decoder or decide function makes `-0`, so the
  round trip is promised without it. If counts ever come from arithmetic, decide
  whether the schemas should refuse `-0`.

## A substitution heard about late

The owner's question, 2026-12-17: the announcer mentions, later in the inning, a
defensive change made at its start. The coordinator tried it on a folded ledger.
A substitution anchored after the last event of the half before lands before the
first pitch, and every later event replays with the new player. Plays keep
fielding positions and not names, so the plays already scored become his.

Still needed:

- Done in T06c: the insert, the replay that shows its effect, and this case in
  `test/features/decide-substitution.test.ts`.
- If the replaced player has batted since, that batter play is refused as
  `AssertedBatterMismatch`, and nothing after it has a state until the scorer
  fixes it. The editor should offer the fix with the insert: "h4 batted in the
  fourth. Was that the new player?"
- A substitute whose name is not known yet. An identifier never depends on the
  name, so the app can make one up, show "new center fielder", and correct the
  name later without breaking a later event. What the app shows and how an
  export treats such a player are undecided.

## State machine libraries, for the guided pad

The count needed none (T06d). XState 5 (its own `transition` is pure) and
effect-machine 0.32.2 (for Effect 4) are worth a look for the guided pad, where
screens, timers and asynchronous work come in. Neither has been reviewed.
`Graph.toMermaid` in Effect could draw a machine from its table.

## Situation stats, an idea for after T08

Agreed by the owner on 2026-12-17 as an idea. `vision.md` does not mention it,
so it needs a design and the owner's approval first.

The app could show what usually happens in a situation like the present one.
A pure function reduces a state to a key: the bases and outs (24), with the
count (288), or with the inning, half and score difference for the chance of
winning. The imported games run through the same `step`, so both sides mean the
same by a situation. The results ship as a small table, and nothing in the
scoring reads them.

- A situation with few matches falls back to a coarser key, and the sample
  size is always shown.
- Seasons differ: the runner on second in extra innings began in 2020.
- Retrosheet's notice goes wherever its data is distributed.
- Runs expected by bases and outs, compared with a published table, would also
  test the import.

## T08a's differences, sorted

Sorted by the coordinator on 2026-12-17 from `report-2.md`, cwevent's CSV and the
event files. Each of the 1,623 games is counted once, by its first difference. No
mistake in the step's rules was found. The checker's guesses cause 1,062 games,
and those games hide whatever comes after their first difference, so mistakes
could still be there.

Checker limits, 1,062 games. The step follows the rules on what it was given.

- 762 (753 score differences, 9 events after the replay ended the game): every
  one follows a third-out play that scored, such as `S7.2-H;1X3(75)`,
  `8/SF/DP.3-H;1X2(86)`, `43(B)6(1)/GDP/G4S.3-H(NR)` or
  `K+CS2(243)/DP.3-H(NR)`. Chadwick's columns give an out no base, so the checker
  puts a runner out at his next base (`runnerOutAtNextBase`) and the batter out at
  first, even on a caught fly or a strikeout, and orders the batter's out last.
  That turns a tag play into a force out, or the batter-runner's out before first
  into the third out, and under OBR rule 5.08(a) the run does not count. The text
  gives the base (`1X3`, `6(1)`) and the order of the outs.
- 198 `RunnersOnOneBase`, all on a third-out force play such as `5(2)/FO/G56`
  with runners on first and second: Chadwick leaves the runner from first at
  first (`RUN1_DEST_ID` 1), since the half is over, while the batter reaches
  first.
- 82 combined runner plays, such as `SB2.3-H(WP)`: a steal with an advance on a
  wild pitch, which the task's ruling 5 left untranslated.
- 20 `OutcomeConflictsWithAward`: 18 ground-rule doubles marked `FINT`, such as
  `DGR/7/FINT.1-H`, and 2 balks advanced on an error, `BK.1-3(E1/TH)`. The design
  accepts both, but the checker passes no interference mark and no error charge.

Points the design left open, which the data settles, 487 games:

- 410 `PlayInconsistentWithPitch`: every one is catcher's interference with `X`
  as its last pitch, as in `C/E2.1-2` after `CCBB1B>FX`. Section 8.3 left the
  letter before `C/E2` unverified and accepts interference only after `open`. The
  step should accept it after `ballInPlay` too.
- 39 pitch strings that differ from the line before only in where `.` stands, as
  `CBLBFF` then `.CBLBFFBFB` across a substitution. Section 7.3 left the placement
  of `.` unverified. Matching a line against the one before should ignore `.`.
- 25 a `>` before a pickoff throw where a pitch was expected, as in `C>1` on
  `POCS2(134)`.
  Section 7.3 left the placement of `>` unverified.
- 13 games where the file's home team batted first (`info,htbf,true`), all moved
  to another park, such as Toronto at Philadelphia in June 2010. The design has no
  way to say it. This needs the owner.

Errors in Retrosheet's own lines, 71 games. The step was right to refuse them.

- 40 pitch strings rewritten between two lines of one plate appearance, as `FSB`
  and then `SFB.X`, or an `N` that a later line drops.
- 28 counts the pitches cannot make: 12 walks with three balls (`W` after
  `SCFBBB`), 13 pitches after the fourth ball or third strike, 2 counts that
  differ from Chadwick's, and 1 strikeout after `BFS`.
- 3 lineups: Chris Young re-enters after being replaced (`BOS201708250`), and 2
  double switches written as two `sub` records with pitches between them
  (`ARI201908200`, `PIT201904220`).

Rules of an earlier season or features left out by design, 3 games: a game called
tied in the sixth in 2016 (`PIT201609290`), which counted as a tie then, and 2 `ladj`
records of batting out of turn.

One play inside the 762 needs a rule question later: `S4/INT.3-H;2X3(5);1-2`
(`MIN201009050`), a runner hit by the batted ball for the third out, where
Retrosheet counts the run forced home.

Recommended next: one more checker task, T08a2, that reads the out's base and the
order of outs from the event text, passes `FINT` and the error charge, ignores `.`
when matching pitch strings, and accepts `>` before a throw, then a rerun. It
would show what the 1,062 games hide. The interference change to the step is a
design change for the owner to approve.

## Retrosheet's notice, worded as it requires

Checked on 2026-12-18, after heald's coordinator noticed two wordings: Retrosheet's
play-by-play page requires, verbatim, "The information used here was obtained
free of charge from and is copyrighted by Retrosheet. Interested parties may
contact Retrosheet at 20 Sunset Rd., Newark, DE 19711." The older ending, "at
www.retrosheet.org", is fixed in the two reference notes. It remains in
`tools/chadwick/report.ts`; the next checker task changes it.

## Roadmap: one full report to Retrosheet

The owner wants to file a single report with Retrosheet (2026-12-18).
The prover pushed at `98b18b7` covers only what the checker reached. The owner's
own Codex run then found that Retrosheet's `com` records show 28 of the 59
anomalies really happened in the game, such as an umpire's miscount. That leaves
30 possible file errors, 1 to corroborate and 7 more from a wider scan.

What the audit cannot yet do, and what it waits on:

1. Stop at the first difference in a game. The checker could carry on from
   Chadwick's state after a difference and report every anomaly in the game. A
   checker task; no dependency.
2. Tell a faithful record of a mistake from a file error. Read the `com` records
   near each anomaly and classify the documented ones. A checker task; no
   dependency.
3. Record what really happened. The step refuses a walk on three balls or a
   pitch after ball four even when the umpire allowed it and the game went on.
   fourth-out keeps the history of the game, so it needs a way to record an
   umpire's departure from the rules as it happened. Decided by the owner on
   2026-12-18: an explicit mark. "We should definitely record all divergences
   from the controlling rules. We can even percolate that up to game-level if
   needed to account for odd scoring." The rules allow these plays to stand: OBR
   rule 8.02(c) forbids correcting "a missed ball-strike count ... after a pitch
   is thrown to a subsequent batter", and rule 4.03(c), for a player treated as
   already removed from the game (rule 5.10(d)), says "all action prior to the
   improper player being noticed is legalized". So the step
   accepts such a play only with a mark naming the departure and the rule, and
   an unmarked one is still refused. Import cannot read a mark from Retrosheet's
   free-text comments reliably, so it still refuses such a line and the scorer
   adds the mark; the audit checker sorts documented divergences from file
   errors with its own reading of the comments (the approved design's item 5,
   which replaced the first proposal that import set the mark). The 28
   documented cases are 12 walks on three balls, 12 at-bats that went on after
   ball four, 2 count fields that say so, 1 strikeout on two strikes and 1
   improper re-entry. The design change,
   `docs/plans/2026-12-18-rule-divergences-design.md`, was approved on
   2026-12-18. T06g built items 1 to 4 (`9924d5b`), and T09h item 5's `com`
   record (`9bbfd9f`).
4. Earlier rules. The step plays the 2026 rules, so the 2,122 extra-inning games
   before 2020 and the 2016 tie stop at their first difference. Rules by season
   need a design (which seasons, which rules) and tasks.
5. Read the text itself. The checker takes some values from
   Chadwick, so an error both read the same way is hidden. Needs import, T08b,
   and so heald.
6. Scoring credits. None of the scorer's credits is derived yet: RBI, earned
   runs, fielding credits, the pitchers of record (section 15). A design area of its own, then
   tasks, then a comparison with Retrosheet's box scores.
7. The whole archive. Older seasons have no pitch strings, and other leagues and
   the postseason are not read yet.
8. A grammar to offer back (owner, 2026-12-19: "Yes roadmap"). Write the event
   field's syntax as ABNF (RFC 5234), which any parser tool can read, and the rules
   that need game state (credit chaining, a force's third out, unstated moves)
   as a separate numbered list with the line counts behind each. Generate two
   parsers from the ABNF with unrelated generators, such as ANTLR 4 and a PEG
   tool, parse every line with both, and treat any line on which they disagree
   as a finding; check the parse against `cwevent`'s columns as
   `tools/chadwick` does. Ship the grammar, the rules, a synthetic conformance
   set (lines that must parse and lines that must fail) and the counts, with no
   Retrosheet data. A corpus check is evidence and not a proof, and no test
   proves a grammar unambiguous. Ask Retrosheet first whether they want it, and
   see first whether heald's grammar can be converted instead of written anew.
   Heald's coordinator answered on 2026-12-19: a checked heald grammar is LL(1)
   and its choice is context-free alternation, so an ABNF export would give the
   same language, for grammars over code points only. Actions and values have
   no ABNF form and are dropped, and labels become comments. Strings must be
   written as `%x` or `%s` (RFC 7405), since ABNF's quoted strings ignore case.
   Rule names need a mapping with a collision check, and counts such as `3*5`
   come out expanded. It is not on heald's roadmap; adding it is heald's owner's
   call, after `check` (T04e) and the text facade (T09). Its claim, that the
   exported language equals heald's, could be tested with heald's span oracle
   (T04f1) against an independent ABNF parser. The claim that a PEG generator
   reads an LL(1) grammar as the same language needs a source before it is
   relied on.

Items 1, 2 and 4 can start before heald. Item 3 needs the owner first. Item 5
waits for heald, and item 6 for its own design.

The owner's decision, 2026-12-18: "Agreed. Let's provide Retrosheet with the most
immaculate feedback possible." The coordinator had recommended filing after items
1 to 5, with scoring credits left for later, and reads the decision that way.

## T08a2's differences, sorted

Sorted by the coordinator on 2026-12-18 from `runs/T08a2/report-2.md`, cwevent's
CSV and the event files. Each of the 155 games is counted once, by its first
difference. Again no mistake in the step's rules was found. 57 games still stop
at a limit of the checker, so what follows in them is unchecked.

Checker limits, 57 games:

- 38 runner plays where one runner steals and then advances on the wild pitch or
  passed ball, as `SB2.1-3(WP)` and `DI.1-3(WP)`. T08a2's ruling 5 covers only a
  second runner. Whether one runner may have two parts in one runner play is a
  design question for the task that reads these.
- 19 catcher's interference with `>` before the `X`, as `C/E2.1-2` after
  `1BB>X`. Dropping the `X` (T08a2's ruling 6) leaves the `>` with no pitch. The
  design change below removes the need to drop it.

Points for the design, 35 games:

- 6 interference or obstruction written with another fielder, as
  `C/E1/OBS/G23-` and `C/E3/OBS/G3S-`, with `X` as the last pitch. Retrosheet
  writes them with the event code of catcher's interference. The design reads
  only `C/E2`.
- 8 score differences that the line cannot settle. In 7, Retrosheet counts a run
  after an out at the base the runner was forced to, which only a runner who had
  touched that base and was then tagged explains: `S7.2-H;1X2(74)`,
  `E3/G3.3-H(NR)(UR);2X3(3142);1-2` and `S9/L9LS.3-H;1-3;BX1(93)`. Section 11.2
  already has the import refuse these as `PlayOrderNotDerivable`, since
  `forceRemovedAtOut` is not on the line. In 1, `36(1)3/GDP/G3S.3-H(NR)`
  (`WAS201908130`), the counted run says the batter was out before the runner,
  though the line writes the runner first.
- 7 pitch strings where an `N` (no pitch) ending one line is dropped or replaced
  on the next, as `FBN` on an `NP` line and then `FBX`. Section 11.2 left open
  what the line after an `NP` repeats; this is the answer for `N`.
- 1 `>` at the end of a pitch string, `CB1F*B>` on `OA.1X2(23)`: a runner thrown
  out after breaking, with no pitch.
- 13 games whose file's home team batted first (`info,htbf,true`), as before.

Errors in Retrosheet's own lines, 59 games. The step was right to refuse them.

- 27 pitch strings rewritten between two lines of one plate appearance: letters
  changed (`FSB` then `SFB.X`; `BCF` then `BCS.X` across a pinch hitter), pickoff
  throws dropped or moved (`BC2>S` then `BC>S.FS`), and pitches added at the
  start (`FBBBF` then `CFBBBF.H`).
- 28 counts the pitches cannot make, as in T08a: 12 walks with three balls, 13
  pitches after the fourth ball or third strike, 2 counts that differ from
  Chadwick's, and 1 strikeout after `BFS`.
- 1 `K/BF` whose last pitch is `X` (`MIL201906050`).
- 3 lineups, as in T08a: one re-entry and two double switches split by pitches.

Rules of an earlier season or left out by design, 3 games, as in T08a: a tie in
2016 and two `ladj` records.

A rule question, 1 game: `S4/INT.3-H;2X3(5);1-2` (`MIN201009050`), a runner hit
by the batted ball for the third out with the bases loaded. Retrosheet counts the
run forced home; the step does not, though only because the checker calls the
out a force at third. Whether the run counts under OBR rules 5.08(a) and
5.09(b)(7) is for the owner.

Proposed design change, for the owner: accept catcher's interference after an
in-play pitch (`ballInPlay`) as well as after `open`, since Retrosheet writes `X`
as the last pitch of all 434 `C/E2` lines in these seasons and of all 7 written
with another fielder, and read `C/E<fielder>` for any
fielder as the same result with that fielder charged. It would let the checker
stop dropping the `X`, which ends the 19 games above, and it covers the 6 with
another fielder.

## Left by T08a

From session `mxs9odnt-rfn73m`, overruled as minor after the second review.

- `F1`: a pickoff caught stealing alongside a batter play gets a pickoff part, but
  its out is put at the next base. 11 rows in 11 games.
- `F2`: a `+` that is not before a throw would set `byCatcher`. No such string in
  either season.
- `F3`: the double-play reading `GDP_FL` is not in the task's list of readings.
- `F4`: the hand-written game ends by an inferred call; a generated game tests a
  regulation ending.
- `F5`: six lines are exactly 80 columns, which the lint allows.

## Found while drafting T09c

Counted by the coordinator on 2026-12-18 over the 2010 to 2023 event files in
`data/retrosheet/`. Each is a place where real files differ from a reading
section 8.8 left unverified. The owner ruled the same day that the real files
are a source of truth, as the rules are: "We should not ship code that would
round trip in a way that makes the corpus of Retrosheet files invalid." T09c
writes as the files do (its "What changes" item 4), and the coordinator corrects
section 8.8 at its landing. T08b settles how import aligns the `NP` marks.

- An `NP` line's place is marked with `.` in the later lines of the plate
  appearance: 182,234 of 183,351 lines after an `NP` for the same batter.
  Section 8.8 refuses a `.` with no runner play as `RunnerPlayNotRecorded`.
- A signaled intentional walk's count field holds three balls on every one of
  3,126 lines (`30,VVVV,IW`; `30,.BBBV,IW`): it is the count before the last
  `V`, and on every line the trailing run of `V`s fills the balls to four.
  Section 8.8 reads the count at the award and takes 4 minus its balls as the
  award's `V`s, so it would read `30,VVVV,IW` as three thrown automatic balls
  and a walk at 3-0. On a real line, a thrown `V` just before the award cannot
  be told from an awarded one.
- A foul-fly error's place is marked with `.` in the next line for the batter
  from 2019 on (all 79 lines in 2019 and 2023); from 2010 to 2018, 375 of 377
  lines have no dot. Export writes the current convention, and import must read
  both.
- A runner play's count field is the count before its last pitch on 5,466 of
  6,183 lines with pitches in 2023, after it on 402, and both on 304. Section
  8.8 puts the checkpoint after it, and section 11.2 already says import does
  not check this count.

## Follow-up: bare identity values

The owner's rule of 2026-12-18 (AGENTS.md, "Identity values") came after T09a
wrote the Retrosheet writer, which has about ten bare `""` identities:
`Arr.join(xs, "")` in `digits.ts`, `pitches.ts`, `event.ts`, `advances.ts` and
`index.ts`; `() => ""` fallbacks in `event.ts:132` and `advances.ts:126-131`;
`cond ? "" : prefix + x` in `event.ts:78` and `advances.ts:46`; and
`flag ? "*" : ""` in `pitches.ts:36`, `37` and `39` and `advances.ts:118` and
`122`, which the owner found on 2026-12-18 and which take `Boolean.match`. A small task
rewrites every instance in `src/` and `tools/` (T09c's new files included, if any remain after
its session, and the two in `tools/chadwick` that T09d's last review found:
`checkExport`'s and `pairPlays`'s `offset = 0` defaults), with tests unchanged. A lint rule that catches them is a change
to the vendored rules in the skills repository and needs the owner's OK.

V02 (`2947799`) fixed every instance in `src/` that the lint of Skills v5.0.0
reports. Its review found two that the lint cannot see: `lineupOf` starts
`pitcherMayNotReturn` at `false`, which `closeSubstitutionRun` combines with `||`,
and `initialState`'s `noRuns` starts each team's runs at `0` (both in
`src/features/sides.ts`). `tools/chadwick` is the next lint task.

## Left by V02

1. Done with R01: `engine` runs `recursion:core`. **Keep CI's recursion audit to the core.** `bun run engine` audits all of
   `src/`, which is only core layers today. When `src/` gains its first file
   outside Domain, Features and Format, limit the audit in `engine` to those
   three, since CI covers the core only (owner, 2026-12-03).
2. **No gate stops an import cycle.** The audit cannot follow a call through
   another module and back. The modules in `src/` have no cycle of value
   imports (checked by hand on 2026-12-25), but nothing would fail if one
   appeared.

## Left by V04

1. **No lint rule puts imports first.** An implementer left two imports in the middle
   of `tools/chadwick/input.ts`, and every check passed. No other file in `src/` or
   `tools/chadwick/` had one. A rule belongs in the skills repository's lint, so it
   is a proposal for the Skills session and needs the owner's OK.

## Left by V05

1. **`bun run verify` can pass on a tree that CI refuses.** CI type-checks with
   `tsconfig.engine.json`, which leaves out `tools/chadwick/node.d.ts`. A Format test
   imports `translate.ts`, so a new import there can bring a file with Node calls into
   that program. V05's first tree did, and only `bun run engine` showed it. Done in V06
   with the owner's OK of 2026-12-25: `bun run check` also runs
   `tsc --noEmit -p tsconfig.engine.json`.

## Left by V06

1. **A bare zero in `agreement`.** `tools/chadwick/game-records.ts` takes a missing
   `crossingOrder` count as `constant(0)`. It should be `Number.ReducerSum.initialValue`,
   as in `increment` in `tally.ts`. Fix it with the next change to that file.
2. **The lint does not see that zero.** The rule for bare identity values passes
   `constant(0)` as the default of a count. A rule for it belongs in the skills
   repository's lint, beside the proposal in "Left by V04", and needs the owner's OK.

## Left by T09h

1. **The export leaves out forced advances.** Done by T09i (`508055a`). It was "Found by
   T09d", item 3, filed on 2026-12-18, and never scheduled.
2. **A note can be missing by type.** Review F1: `batterNote` and `pitchNote` in
   `src/features/export-divergence.ts` return an `Option`, so a marked event with no
   known count, or with neither ball four nor strike three pending, would be written
   with no comment. The step's checks make both impossible today. Make the note
   total, or stop the export there.
3. **A bare empty separator in tests.** Review F2: `.join("")` in three places under
   `test/`: `test/support/orders.test.ts` and twice in `test/format/handoff-v1.test.ts`.
   T09i fixed a fourth. The lint does not report it there. A rule belongs in the
   skills repository's lint, beside the proposals in "Left by V04" and "Left by V06",
   and needs the owner's OK.
4. **Two generated-game tests time out under load.** In `step-coverage-orders.test.ts`,
   "two crossings stated out of order, refused" (also seen in V02) and "a strikeout at
   an unknown count refused by its pitch" passed 5 s once in the implementer's run,
   with the Mac's load average near 60. On GitHub's runner the first takes 609 ms
   alone and no core test passes 862 ms (2026-12-27), so the machine was the cause.

## Left by T09i

1. **A tied walk-off home run inside the park, with runners on.** Replay counts only
   the winning run, so with the bases loaded the export writes `HR7/IPHR.3-H`. `cwevent`
   sends the batter home on any `HR`, so it has one crossing too many. The two real
   walk-offs of this kind, `CLE201608190` and `SFN201305250`, do not show it, since the
   batter's own run won both. Decide whether the step should refuse a home run
   there: a hit that drives in the winning run is credited with no more bases than
   that run needs.
2. **Property L8 timed out once.** `test/features/properties-acts.test.ts` passed 5 s in
   the task reviewer's run on the busy Mac. On GitHub's runner no core test takes more
   than 935 ms (2026-12-27). It is the same cause as "Left by T09h", item 4.
3. **Bare zeros in a test.** Review F1: `test/features/export-advance-subsets.test.ts`
   starts two sums at `0`. Sum the mapped counts with `Number.ReducerSum`. The lint
   does not report either form in tests; add that to the proposal in "Left by V06".
4. **Filed work can sit unseen.** Done with S01's records: "Where to start" has the list. The defect T09i fixed was in this file for nine days
   and in every export report, and the coordinator filed it a second time. "Where to
   start" should list the open items of the "Found by" and "Left by" sections.

## Left by S01

1. **Unexplained numbers in a test generator.** Review F1: `test/support/scorecard-games.ts`
   writes two scorer commands as `32 + (7 << 14)` and `(1 << 20) + 64 + 4`. The
   first is a strikeout at the end of the game, and the second a correction. The properties'
   sample checks need both, and nothing in the file says so. Build the two from named
   parts beside `commandFrom` in `generated-decisions.ts`.
2. **Four core tests timed out under load.** In a full local run on 2026-12-27, with the
   Mac's load average at 106 from other projects, these passed 5 s: property L8 in
   `properties-acts.test.ts`, the oracle in `step-late-games.test.ts`, "each kind" in
   `step-coverage.test.ts` and "two crossings" in `step-coverage-orders.test.ts`. All pass on
   GitHub's runner, where no core test takes more than 749 ms. For S01's commits the
   owner let a passing run there stand in for the local core tests. Whether that
   becomes the rule in AGENTS.md is the owner's decision. On 2026-12-29 a fifth did the same in a run for a change to documents alone:
   property C7 in `scorecard-properties.test.ts`, with the load average near 70. It failed again when its file ran alone at 65.

## Left by S02

1. **`likelyRowAt` looks through the rows in order.** There are 1,751, and one click looks up
   two, so it does not matter for a person. Closed by S03c's timing: `buttonsAt`, which tries every button,
   typically takes 0.5 to 1.8 ms and took 11 ms at worst. It needs no index.

## Left by S03a

1. Done in S03b. **Some generated plays had the batter pass a runner.** In `test/features/click-generator.ts`, a
   batter put out at second left the runner from first free to stay there. The step takes the
   play, since a batter who passes a runner is out, and no expected value is wrong. S03a's task asked
   for entries in which nobody passes. Now every safe runner ends ahead of the base where the batter
   was put out, and a test asserts it. A strikeout is left out, since a runner may hold on one.
2. **An error with an assist, after which the batter is put out, cannot be exported.** An example
   is `5E3.BX2(36)`. The writer reads a main error only from a batter who is safe. No play of the
   2,402,116 in the event files has it. The game keeps the play, and the export names it as refused.
3. Done on 2026-12-28: two steps for every code task, a list of the design's rules beside the task's
   rulings and a named test for each row of the test table, are in AGENTS.md, "Working under
   tarlatan". No gate checks that they were taken.

## Left by S03b

The last review found the first three points. All are minor and right. By the owner's practice a
review with only minor findings gets no further round. S03c changed the same files and fixed all three.

1. Done in S03c. **Two exports had no user.** `clickButtonOrder` in `src/domain/click-button.ts` and
   `ClickActEvent` in `src/domain/click-play.ts`. Both are removed.
2. Done in S03c. **The comment above `propertyMinimum` had no line for S03b.** The minimum in
   `test/docs/tsdoc-properties.test.ts` went from 528 to 533.
3. Done in S03c. **Two imports in tests were untidy.** `test/features/click-usual.test.ts` had a type import inside a
   parameter, and `test/features/click-new-fielders.test.ts` imported `effect` after the local files.
4. **The checker does not read `IPHR`.** `tools/chadwick/` turns an inside-the-park home run into a
   home run with no mark. The files of 2018, 2019 and 2023 have 34, and S03b's main check of the real
   plays clicked them as plain home runs.
5. **The checker loses the fielders of an out after a pickoff error.** In `PO1(E1/TH).1X3(35)`
   (SLN202309300), the runner's out has no credits in the model's play.
6. **The generated plays give the nine new buttons only their usual endings.** Fixtures and 81 real
   plays cover the others, such as a dropped third strike.
7. **Four proposals for the coordinator's work, none approved.** Report the count of real plays for
   every button, zeros included. Compare `tl --version` with `docs/dependency-intake.md` before a session
   opens. After an edit to the script of planted faults, run it on a version with a known result. Say in
   the standing OK for `perf/**` that it does not cover overwriting a branch.

## Left by S03c

1. Done in S04a. **Two comments left out the edge cases.** The comments of `choicesFor` and `buttonsAt` should say when the list is empty,
   when it is cut to one choice, that the nine buttons with no rows keep their usual result, and when `NobodyOnBase` is given. The last review
   found this. It was the only finding, and minor, so it got no further round.
2. **No gate counts the house budgets.** `choicesFor` passed every check with ten local names against eight and more than 30 lines. S03a had
   the same fault in `playFor`. A lint rule in the skills repository, or a script in `tools/`, would find it. Neither is approved.
   `~/Desktop/fourth-out-checks/runs/S04/budgets.mjs` counts all four budgets with a parser, and the coordinator runs it by hand.
3. Done in S04a. **Rule 4 of the list needs two or more fielders.** The owner approved this on 2026-12-28, for S04. A first baseman who
   makes both outs alone usually steps on first before he tags the runner, so the batter is out first. The rule put
   him last. In the real plays of 2018, 2019 and 2023, the change moves nine such double plays: six `3(B)3(1)` go
   up the list, and three `3(1)3` go down.
4. **Does the limit of 80 columns cover tests?** The house rule does not say. The click tests have many longer lines, and 15
   lines in 8 files of `src` had them before S03c. This is a question for the owner.

## Left by S04a

1. **No real case of an at-bat that went on after strike three.** The event files of 2010 to 2019 and 2023 have 15 that went on
   after ball four, and none after strike three. That path has made-up tests only.
2. **Two texts disagree about when to commit a task.** The skill `tl-coordinator` commits it before the task review. The coordinator's notes commit it
   after. In S04a the reviewer found the old design in the tree and the changed one only as an attachment, which cost a major finding. For S04b,
   commit first, or tell the reviewer that the attachment replaces the file.

## Left by S04b

1. **A steal and a wild pitch on one pitch cannot both be recorded.** `K+SB2.B-1(WP)` is one: the runner stole second, and the batter reached
   when the ball got away. Four real plays of 2018, 2019 and 2023 are like that, all with two outs: BAL202308220, BOS201908200, MIN201907060 and
   OAK202304140. Steal is dimmed for them. They can be set by hand, and the game then has the steal but not the wild pitch or passed ball.
2. **The model has no `NDP`.** In eight real plays of those seasons Retrosheet says that two outs were no double play, and the click gives them the double play
   mark. The scorer is to take it off on the card. Whether to record `NDP` is a product decision.
3. **Three proposals for the coordinator's work, none approved.** A script that checks real games prints one block whose parts add up to the plays in the raw
   files, and that block goes into the question to the owner. When a ruling filters a list, each rule that reads the list gets its own row in the list of
   rules. That list is written again when a task review changes the rulings.

## Left by S04c

1. Done by R00 (2026-12-29). **Upgrade Effect to 4.2.2 before Runtime is written.** The durable-effect session reported on 2026-12-29 that `Effect.forEach` with limited concurrency can run
   one item twice in 4.0.0 to 4.2.1, and that 4.2.2 does not. Nothing here sets a concurrency today: the one `Effect.forEach`, in `test/domain/vocabularies.test.ts`,
   runs one item at a time. The report's script was not run here; the
   coordinator's own script shows the fault in 4.2.1 and not in 4.2.2 (`docs/dependency-intake.md`).
2. **Older core tests come near the limit on GitHub.** The limit is 1,250 ms. Over S04c's three runs the slowest took 1,185, 1,033 and 1,184 ms, in `click-menu-properties` and
   `scorecard-properties`. None is a test of S04c.
3. Done by S04d (2026-12-29). **An older at-bat cannot be replaced by one that a runner's out cut short.** If the scorer took a caught stealing for the third out as a strikeout, `replaceAtBatEnd` refuses the
   replacement, as the design says, since no play in it completes the at-bat. `decideCorrect` still takes it, and `movedBy` lists what it moves. S04d should say what the menu offers then.
4. **Proposals for the coordinator's work, none approved.** They are in the session record.

## Left by S04d

1. **The random histories of the menu miss four cases.** They never replace an older at-bat with a runner's out, keep a hit batter at the plate with a called strike, keep a runner play after
   "The at-bat went on", or meet a refusal of `changeResult` or `joinOnPitch`. Written tests cover all four, and the real games cover the first. The coordinator also tried the first two on 1,760
   random histories outside the repository, and the model and the code agreed: 54 older at-bats took a runner's third out, 162 were refused with fewer than two out before, and 164 hit batters
   stayed at the plate with a called strike. The committed test should draw all four.
2. **Some expected offers copy their references from the code under test.** `result-offer.test.ts` and `change-result.test.ts` take the event's reference and versions from `latestResult`.
   `recorded-result.test.ts` writes them out and catches a wrong one. They should be written out in all three.
3. **A script should build each file of findings for a correction.** tarlatan refuses a review when the handoff says that the work is incomplete. The coordinator's notes for two of
   the corrections left out the sentence that prevents it, and one correction had to be handed off again. The script would copy the draft and always add that sentence.
4. **Proposals for the coordinator's work, none approved.** They are in the session record.

## Left by U01

1. Closed on 2026-12-30: undo is the file's, and no computer's part is stored. **A copied games folder shares its undo.** The design keeps the computer's part of the identifier in the games folder. If the folder is copied to a second Mac, both have the same part, and undo
   on one takes back acts of the other. R01 must decide whether that is wanted.
2. Closed by U02, which replaced them with five short ones. **The fixed mixed histories are much alike.** Five of the six in `decide-properties.test.ts` follow one script with other pitches. They meet the minimums of the task, and random histories run beside
   them, three each time.
3. **Proposals for the coordinator's work, none approved.** They are in the session record.
4. **Nothing checks the line width of `src`.** The limit is 80 columns and `bun run check` passed with a line of 82. Fourteen lines are over it today, in `standing.ts`, three export modules, `sealed.ts`,
   `raw-line.ts` and `event.ts`. A lint rule and the fourteen fixes are one small task.

## Left by U02

1. Closed for saving by R01, whose evidence is in the design. The part about identifiers and repeated saves is item 2 of "Left by R01". **The evidence for the claims about saving.** Skills v8.0.0 has a skill, `pyramid-of-proof`, that asks for more evidence where stored data could be lost. Step 5 claims that a saved act is in the file, that no
   identifier is used twice, and that a repeated save records nothing twice. R01's draft must bring the owner a table with the tests on a real disk, a bounded search over crashes and restarts,
   and either a proof or a request for an exception. The skills vendored here are v7.0.0.
2. **`C4 keeps the last score` is near the time limit.** It is in `scorecard-properties.test.ts`. On GitHub it took 1,020 ms on 2026-12-30 at 04:09 UTC and 1,219 ms later that day, with no change to it. The limit is 1,250 ms.

## Left by R01

1. **A save drops what the Finder keeps with a file.** Each save puts a new file in the place of the old one. By that design a Finder tag or another extra attribute is lost at the next save, and only the
   user's own account can read the new file. Nobody has tried it.
2. Closed by R02b, with a proof and a search. **The evidence for tokens and identifiers.** R02 claims that a repeated save records nothing twice and that no identifier is used twice. It brings the owner its own table of evidence, with a proof or a
   request for an exception. The exception of 2026-12-30 covers R01 only.
3. Closed by R03b2, whose aimed kills show each step of a save. **The kill test's control is weak.** It is killed while it waits in the middle of a write. A control that writes in two pieces at full speed, and is killed at random, would show that a random kill finds
   half a file. R01's session record has the counts.
4. **Proposals, none approved.** They are at the end of R01's session record.
5. Closed by the move to GitHub, 2027-01-01. **A count in the kill test depends on the load.** In Codex's first full test run of R02b, 23 of 30 trials saw a second announced create, and the test requires 25. The checks of the files passed in all 30. The test
   counts a progress line before the scheduled kill, so the count depends on when the writer gets the processor. The later full runs passed.
   On 2026-12-31 both trials of 30 kills also took longer than their limit of 15 s and failed, in a full run with the Mac's load between 15 and 19. Alone at that load they took 9.2 s and 7.7 s. In one of Codex's runs of R03a, 21 of 30 replacing trials saw a second save, and 25 are required.
   In Codex's runs of R03a2 on 2027-01-01 the two kill tests failed several times. They missed the count above, with 24 and 20 of 30. They also missed a second count, of trials that leave a reserved temporary file: 3 and 4 in earlier runs, then 0 when creating and 1 when replacing, and 5 are required. Three more times a test passed its time limit. The same tests passed in each full run of the coordinator, with the Mac's load between 14 and 21, so load alone may not explain it. Codex runs them in a sandbox.
   The test killed the writer after a fixed delay of 12 to 28 ms, whatever the speed of the machine. A slow writer had not saved twice by then. Now each kill waits for the writer's own saves and comes at a random point of the next one. A trial goes on past 30 kills, to 120 at most, until 5 have left a temporary file. The new test waits for the second save, so it no longer counts it. In 20 trials of 30 kills on Linux and 20 on a Mac, the kills left a temporary file in 14 to 25 kills on Linux and 5 to 24 on the Mac. That the delay caused the counts of 0 and 1 in Codex's sandbox is inferred; nobody has run the new test there.

## Left by R02a

1. Closed for clicks by R03b2, with 1,321 plays of 24 real games. No real game uses the menu, so only written tests cover it there. **No real game has gone through a click or the menu in `proposeAct`.** The coordinator's real games typed each pitch, recorded everything else as events, and took acts back with undo. Clicks, the choices of
   the menu, corrections and retractions have only written and generated tests there. The functions behind the clicks and the menu had real-game checks of their own in S03 and S04. A check through `proposeAct` fits R03, whose real games run act by act.
2. Closed by R02b. **What R02b's search has to show.** The first model of saving passed a variant that never compared the file, because the model had no rule that this could break. R02b's task should ask for a broken variant of every rule, each caught by the search, and for
   wider bounds after the last change to the rules.
3. **Proposals, none approved.** They are at the end of R02a's session record.

## Left by R02b

1. Closed by R03a: every refusal is a failure. **Program refuses in two ways, and R03 settles it first.** Some refusals come back as answers and others as failures of the effect. `startGame` answers with `GameInSeveralFiles` and `GameDoesNotFold`, while opening, proposing and committing fail with them.
   A removed file is `SaveUnclear` while its game is open, and a `GameNotFound` failure after a restart. A caller has to handle both on every call. The review found it, and the owner left it for R03, the first caller (2026-12-31).
2. **A list, a start and an opening read every file.** With 100 files of the longest game of one 2017 team, a list takes 1.5 s, and a start or an opening 0.65 s.
3. **Proposals, none approved.** They are at the end of R02b's session record.

## Left by R03a

1. Closed by R03a2. **The search of two devices.** The owner approved landing R03a before this search exists (2026-12-31). The proof covers copies between devices for two claims: no act is recorded twice, and no identifier is used twice. No theorem says that receiving loses no act. Until the search exists, that rests on the tests, real games, and random walks that the coordinator ran outside the repository. The draft of R03a2 has findings F3 to F5 of R03a's task review.
2. Closed by R03b2. **No process was killed while it received a game on a real disk.**
3. **Proposals, none approved.** They are at the end of R03a's session record.

## Left by R03a2

1. **The search of one device can time out under load.** It did so once in Codex's runs of 2027-01-01, at its limit of 30 s. Alone it takes about 3 s. R03a2 left its limit as it was. It now runs beside the search of two devices, which takes about 7 s on a quiet Mac.
2. **The cache of the two-device search has a condition.** Two calls share an answer when their arguments give the same JSON. A new field of an intent or an entry that `JSON.stringify` drops would break that. The comment over `memoizedProgram` says so, and no test does.
3. **Proposals, none approved.** They are at the end of R03a2's session record.

## Left by R03b1

1. **A game that the writer refuses gives no file at all.** In the sample of 771 real games, one whole game and two cut ones were refused with `MissingRunnerFielders`. The script did not record whether they are the same game. The core alone gives the same refusals. Their cause is not checked. "Left by S03b" 5 may be the same fault.
2. **One test is near the time limit.** The test that starts the real command six times takes 1,048 ms alone on GitHub, and the limit is 1,250 ms.
3. **No real game was called early in the check.** Written tests cover a called game. Retrosheet's files have no record for the call, so the checker cannot make one from them.
4. **Proposals, none approved.** They are at the end of R03b1's session record.

## Left by R03b2

1. **Two starts at the same moment can both be refused.** The lock takes three steps in SQLite, and each process can stop the other halfway. It happened in 12 of 400 pairs that were timed to collide. No game is touched, and a second try works. The owner decides: leave it, or try again a few times after a short random wait before refusing.
2. **An older test believes that one always wins.** `folder-lock.test.ts` starts twelve processes at once and expects one holder. It can fail by chance for the reason above. It has not been seen to.
3. **Proposals, none approved.** They are at the end of R03b2's session record.

## Found by the skills v7.0.0 update

The coordinator made two mistakes on 2026-12-28. The owner approved filing a fix for each
here. Neither fix is built.

1. **Refresh the vendored copies with a script.** The coordinator typed the list of changed
   files by hand, and told the owner that only two skills had changed. The prose linter had
   changed too. A script in `tools/` should read `.claude/skills/VENDORED.json` and
   `tools/prose/VENDORED.json`, compare every file they pin with a given tag of the skills
   repository, list what differs or is new, and refresh the copies and the hashes. It should
   cover `lint-fixtures/` too, which comes from the same commit.
2. **Fail the close when a real-game check is older than the last correction.** S02's
   `chadwick:check` and `chadwick:export` ran on its first version, and the session record did
   not say so. Each session record should name the version that every check ran on. The
   closing step should compare that with the code that is about to land, and fail when they
   differ.

## Q02: timing in CI

The owner runs several agent sessions at once, so a timing taken on the Mac is
not reliable. On 2026-12-25 the owner approved a workflow that times the core
tests on GitHub's runners, which are free for a public repository, with "standing
authority to push to CI branches and open PRs, and merge, all in order to
facilitate this". It covers `perf/**` branches for this work and nothing else.

Calibration run 51837683357 (branch `perf/calibrate-timing`, which stays unmerged)
used three machines. With one test file at a time, no core test took longer than
912 ms, so the 1,250 ms limit can stay. With files in parallel the slowest took
1,461 to 2,259 ms. The parallel figures are from nine runs and the others from
three.

Done in session `my3hm6e1-2ifs9f`: `bun run timing` and
`.github/workflows/timing.yml`. To time a change, push its tree to a `perf/`
branch. The owner allows that push for any task, without asking each time ("yes you
may", 2026-12-25); the branch is public. It does not cover the task's pull request,
merge or push to `main`. One
follow-up: `bun run engine` and its ESLint call pass test paths without a final
`/`, and Vitest matches them as substrings, so a directory such as
`test/domainx/` would run in CI unasked. None exists today.

The job in `engine.yml`, which `verify.yml` replaced on 2027-01-01, had a limit of 15
minutes, as `timing.yml` has (owner, 2026-12-25). Without one, a run that hangs lasts until GitHub's own limit of six
hours, and takes one of the 20 jobs all the owner's projects share.

## Found by T09d

Each verified by the coordinator against the 2010 to 2023 event files; the
counts are in `docs/plans/2026-12-18-T09d-session-record.md`. Together they make
the export break the owner's rule that a round trip must not make the corpus
invalid, so each is a task.

1. **The checker's credits.** Done by T08a3 (`b22d429`). T08a's checker leaves fielding credits empty, so a
   caught stealing or pickoff exported from a real game has no fielder and the
   writer refuses it (10,192 games), and every out advance is written without
   its group. Read the credits from the event text, as T08a2 reads the outs.
2. **The writer's outs.** Done by T09e (`c399113`). An out advance needs its fielder group: none of the
   17,919 real ones lacks it, and `cwevent` does not count one without it. A
   runner put out in a force or a double play is written in the event field, as
   `64(1)3/GDP` and `64(1)/FO` are, where the writer now writes `6.1X2;BX1` and
   `6.1X2;B-1`. An out the scorer recorded without the fielders who made it is
   refused by name, never written without them (owner, 2026-12-18: "As
   recommended."), since no real file has one and `cwevent` counts no out for it.
3. **Every moving runner stated.** Done by T09i (`508055a`). The export wrote only the
   outcomes the scorer stated and left defaults implicit (T09c ruling 8), while the
   files state every runner who moves and `cwevent` infers none of them.

## Found by T09e

From session `mxtsty7o-vhvdvw` (2026-12-18); the counts are in T09e's session
record.

1. **A test for the order the check lists.** T09e ruling 6 lists a chained
   runner before the batter, and no test fails under the old order: the
   projection tests start with one out and add two, and the third-out test is
   refused under both orders. Add a projection test whose result depends on
   the order, such as runners on second and third with one out, the runner
   from second out at third and the batter out at first, with a run stated.
   Overruled as minor in the fifth review (ruling R15).
2. **The checker's unread forms leave outs without credits.** All 593 games
   the writer refuses with `MissingOutFielders` contain a form T08a3 counts as
   unread: a throw to a named base (`B-2(TH3)`, `throwTarget`, 6,294 rows) or
   an error in the main part (`34E1`, 757). Those plays keep T08a's
   translation, so their outs have no credits, and the owner's ruling refuses
   them. Reading the two forms in the checker would let the export write them.
3. **The chain refuses a batter who advanced on an error.** T09e ruling 1
   turns the chain off when the batter's outcome holds any credit group, so
   `36(1)/FO/G34S.B-2(E6/TH1)` is refused `MissingBatterFielder`. An error group
   is not a putout credit. T09e's session record called its 277 such refusals
   "by design" from the implementer's audit label without checking them; after
   T08a4, 303 of 393 are this form. Fixed by T09f ruling 5 (coordinator,
   2026-12-19). Done by T09f (`496b278`).

## What the newly written games show (coordinator, 2026-12-19)

After T09e, 935 real games differ. The first difference in each was classified
against `cwevent`'s output for the original file:

- 669 of the 675 that differ in outs, and all 593 refused `MissingOutFielders`,
  hold a form the checker does not read. 579 games have only a throw to a named
  base (`B-2(TH3)`, `(E6/TH1)`; 6,464 lines in all), 563 only an error in the
  main part (`34E1/G34`; 777 lines), and 120 both. The unread play keeps T08a's
  translation, so `34E1/G34.2-3` is exported as `3/G.2-3;B-1`, an out that was an
  error. These are two tasks, one per form. The throw target is T08a4
  (`docs/plans/2026-12-19-T08a4-throw-targets-task.md`): the checker reads the
  target and drops it, as it does a plain `(TH)` (owner, 2026-12-19,
  "Approved", on the coordinator's recommendation). Keeping the target in the
  model so the writer can reproduce `TH3` is roadmap work beside item 8.
- All 196 that differ in `RUN1_DEST_ID` are one case: a force out for the third
  out with the runner from first left on his base, as the files write it
  (`5(2)/FO/G5`), exported with `1-2` because the model moves the forced runner
  (`docs/references/retrosheet-grammar.md`, on `5(2)/FO/G56`).
- "Found by T09d", item 3, does not fit the real games: the checker states every
  runner, including those who stay (`K.3-3;2-2;1-1;BX1`). Its one case is the
  synthetic walk-off home run (`BAL202306280`).

## Found by T09f

1. **Property tests time out under load.** Done in Q01 (`eb88f15`): the cause
   was load, and the slow tests now fit a quarter of the timeout alone. In session `mxunogkl-gso6n5`
   (2026-12-19) the implementer reported two property-test timeouts in a
   `bun run test` run made while a corpus command ran in parallel; the next full
   run passed with the existing timeouts. A check that fails and then passes
   has failed. The handoff does not name the tests: find them, measure their
   time alone and under load, and make them deterministic or bound their
   input, without raising a timeout.
   A possible cause: Bun 1.4.5's FTL JIT miscompiled Effect's `pipeArguments`
   under load (oven-sh/bun#50400). The Mac's Bun is 1.5.0 since 2026-12-19,
   and `bun run verify` and `bun run engine` pass on it. Check whether the
   timeouts recur before changing any test.
   It recurred in T08a5 (session `mxut5op9-6hxe2n`, 2026-12-19):
   `test/features/export-properties.test.ts`, "P16 partitions every effective
   event…", timed out at 5000 ms once, then passed five runs. That launch may
   have started before the Bun upgrade.
   It recurred again in T08a6 (session `mxv20cra-xtsysd`, 2026-12-19, on Bun
   1.5.0): one test timed out in a rerun during concurrent corpus processing
   and passed alone. So Bun 1.5.0 does not explain it; the timeouts come with
   load. The handoff did not name the test.
   Two more timed out under load in V02 (2026-12-25), named in its session
   record. Q02 moved the timing check off this machine; the ordinary timeouts
   can still trip here.
4. **CI runs another Bun.** `.github/workflows/engine.yml` pinned Bun 1.3.6,
   which also has oven-sh/bun#50400 (Skills measured 56 failures in 240 runs
   on it). Moved to 1.5.0 on 2026-12-19 with the owner's OK, relayed by the
   Tarlatan coordinator; local checks on 1.5.0 pass.
2. **35 batter outs still refused.** Done in T09g (`2157518`): all 35 now agree. After T09f, the export refuses 35 games
   with `MissingBatterFielder`: a fielded out with empty `fielders` whose
   batter's stated `out` outcome holds a clean group (`BX2(…)` 22, `BX1(…)` 11,
   two with an error group too). They are outside T09f's rulings.
3. **Six games newly exposed** (review `mxuows47-e1oc17`, F3; the coordinator
   found each game's first differing `cwevent` row):
   - `ARI201510040`, `NYA201608070`, `COL201808240` (`differsFromReplay:after:battingScore`):
     a stolen base with another runner's advance caused by a wild pitch or
     passed ball, `SB2.3-H(WP)(NR)`, is exported as two parts, `SB2;WP.3-H`, and
     `cwevent` then scores the run otherwise. The advance's cause becomes a
     separate part somewhere between the checker's translation and the writer.
   - `HOU201905090`, `NYN202305190` (`differsFromOriginal:RUN1_DEST_ID`): the
     third-out force with the runner left on first, already listed under "What
     the newly written games show".
   - `CHN201006150` (`agreesIncomplete:reimportRefused`): every written row
     agrees, but 6 of 86 events are left out on re-import; the cause is not yet
     found.

## Found by T06g

1. **Over-length files.** `src/features/inconsistencies.ts` (303 lines) and
   `src/features/ledger-index.ts` (342) break the 250-line rule that every task
   states; no lint enforces it, so only review catches it. A follow-up splits
   both and adds a gate for file length.
2. **Schemas built from the event schemas.** The raw line and the export
   accepted the new optional mark because each reuse of `Pitch` or
   `BatterPlay` had to block it field by field, and the excess-key tests try
   only unknown keys. They now build from `src/domain/unmarked.ts`, but nothing
   makes a future schema built from those events start unmarked. A follow-up
   adds a gate.
3. **The export refuses a mark at runtime only.** `UnmarkedPitch` and
   `UnmarkedBatterPlay` check the mark on decoding and encoding, keeping the
   type, because the writer (`src/format/retrosheet/event.ts`) passes recorded
   plays to helpers typed by `ExportPlay` and T06g could not change
   `src/format/`. Done by T09h: the writer's types have no mark.

## Follow-up for export: writer refusals

T09c's input domain leaves out a record that `encodeEventFile` refuses by name:
a comment with a line break or a double quote, a player name with a double
quote, or a play T09a's ruling 6 cannot spell. Such a game fails at encoding
instead of listing the event in `leftOut` with `notInSubset`, which promise 2
asks for. A comment may hold a line break under section 7.9, so this is
reachable. A follow-up task decides how the projection learns what the writer
can spell (Features cannot import Format) and what a setup the writer cannot
spell does.

## Left by T09b

From session `mxtcqzm7-uwb3g8`, overruled as minor after the second review
(`mxtdjs6j-q8ozoo`). Neither changes a result.

- `F1`: `normalizePlay` refuses a third-out play with a listed crossing when an
  implied out (the batter's `K` or `63`, or a `CS` or `PO` part's runner) is not
  in `listed`. That is the only coherent answer, and a Retrosheet line always
  writes that out, but no comment says so and no test covers it.
- `F2`: `src/domain/raw-line.ts` picks `RunnerOutcome`'s members by their place
  in the union. Picking them by tag would survive a reordering.

## Left by T08a2

From session `mxscwkpa-yr1kvn`, overruled as minor after the second review
(`mxse2itz-mcfzu0`). None changes a game's result.

- `F1`: `+POCS` alongside a batter play is counted as `read:POCS`, the same name as
  `POCS` at the start of the text, and does not show in the per-play list.
- `F2`: a `>` dropped before a pickoff throw is counted both as
  `read:pitchItem:>` and as `runnerGoingBeforeThrow`, 28 times in the run.
- `F3`: `applyPitches` takes a boolean that moves the count's checkpoint on
  catcher's interference, where AGENTS.md asks for no behavior flags. The caller
  could pass the checkpoint instead.

## heald, agreed with its coordinator on 2026-12-17

heald's coordinator asked when fourth-out needs heald. fourth-out answered:
nothing has a date. The first release types pitches only, and plays are clicked.
heald is needed for typed plays and the raw editor, and for Retrosheet import
(T08b). The features wanted first are `parse` with values and with positions in
its diagnostics, then `expectedNext` for the editor's suggestions. fourth-out
hands heald strings, so heald's text task (its T08) is on fourth-out's path.

heald then had about 9 to 11 sessions left before a version fourth-out could use
by a local path dependency. Its `check` refuses two alternatives that share a
prefix, as `S7` and `SB2` do, and names the shared symbol to factor out. It does
not factor a grammar itself, and it gives no hint when the shared lead can match
empty input.

Open for the owner: whether fourth-out writes its pitch-string and event-field
grammars against heald's planned API early, so that heald can test with them.

The grammar reference, 2026-12-18. On the owner's instruction ("send what you
come up with to Heald to make sure y'all are aligned") the coordinator wrote
`docs/references/retrosheet-grammar.md` from the real files and sent it to
heald's coordinator. heald's answer: its model can express all of it, each
shared prefix factored by hand for one token of lookahead (`S` against `SB`, `K`
against `K+`, `PO` against `POCS`, and record names such as `padj` and
`presadj`); nested groups such as `(CS3(15))` need no recursion; matching pitch
strings across lines is fourth-out's job; positioned diagnostics, then
`expectedNext`, stay the order. Its one question, whether a location can start
with a letter, is answered in the reference: never, over all 2,402,116 lines.

heald asks, for its test input (its T10): the event field as productions with
prefixes left unfactored; the 122 forms with counts and examples; must-accept
and must-reject lines by layer, each reject with its character position; and
the notice for any sample string. The owner approved making them on 2026-12-18
("Approve all pending requests and recommendations"). The owner's choice about
writing fourth-out's grammars against heald's API early is still open; no API or
timing is committed by either side.

## Suggestions from the grammar and the state, an idea for the raw editor

The owner's idea, 2026-12-17: heald, the parser library planned for T08, can
say which tokens may come next, and the editor could fill in state from that.
heald has no library code yet.

heald knows the grammar and nothing about the game, by design. The step knows
the game. Together:

1. heald lists what may come next in a partly typed line.
2. Where a choice completes a play, the step is tried on the present state, and
   choices it refuses are dropped or shown with the reason. After
   ball four, for example, only a walk is left.
3. For the choices that remain, the editor shows the state each would give:
   runners, outs and score, before the scorer commits. `vision.md` asks the raw
   editor for this.

The step is pure, so trying a play changes nothing. Most half-typed lines are
not yet a play, so only the grammar can judge them. The guided
pad could use the second and third steps without heald.

Situation stats (above) could then put the likeliest choices first. The owner
likes this one (2026-12-17). To settle in its design:

- It needs a count of what happened next in each situation, as well as the runs
  that followed. Both come from the same pass over the imported games.
- In the raw editor the list can be in order of likelihood. On the guided pad,
  buttons that move between pitches would cause wrong taps, so there the likely
  ones are marked and stay where they are.
- A rare choice is never hidden. Only the step's refusal takes a choice away.

## Skills v2.4.0 and TypeScript

On 2026-12-16, fourth-out refreshed the vendored skills, prose linter
and lint fixtures to v2.4.0. The fixture test checks severity and exact
notices, and `lint` and `engine` fail on warnings. See
`docs/dependency-intake.md` for the toolchain pins.

Agents that tarlatan launches have no network and cannot edit `.claude/`
or AGENTS.md. So the coordinator installed the packages and copied the
skills in, and Codex, run directly with `codex exec` in a scratch clone at
the owner's request, wrote the test, lint and prose changes.

Move to TypeScript 7 once typescript-eslint supports it, then replace
the TSDoc gate's port with the vendored reference.

## How unions and orders are defined

Settled by the owner on 2026-12-16 and built by V01: "Closed vocabularies"
in AGENTS.md, and section 9 of the design. Text forms: nothing uses one
yet. Derive one with `Schema.toFormatter` when a log or a message first
needs it.

## Checks for the first code tranches

From the coordinator's reading of the 2026 Official Baseball Rules on
2026-12-15, after T01b's last review:

Both notes on rule 5.11, about the pitcher who pinch-hits and the starter
who is also the DH, were settled and tested by T06a.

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
