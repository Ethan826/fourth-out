# Backlog

The ordered work queue and the follow-ups nobody has filed yet. The
repository is github.com/Ethan826/fourth-out (public). Move an item to an
issue there once the owner authorizes filing.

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

Before the first supervised session: the supervisor worktree
`~/Desktop/fourth-out-wt/work` is still at `b3982ad` on `tarlatan/work`,
which predates the README art, the move, and the removal of
`vendor/tarlatan/`. Ask the tarlatan coordinator how a session should
start from the current `main` (a fresh `worktree create` refuses the
existing branch), and get the owner's OK before changing it.

### Web shell

The phone-sized app needs a UI framework and bundler, each reviewed in
`docs/dependency-intake.md`.

### Personal baseline block

`agent-baseline/personal.example.md` can be installed as a second block if
the owner wants their personal preferences in this repository.
