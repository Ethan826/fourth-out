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
