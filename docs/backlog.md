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

Checkpoint, 2026-12-03, before the owner renames the owner checkout from
`~/Desktop/baseball` to `~/Desktop/fourth-out`.

Done: `~/.config/tarlatan/fourth-out.json`, the `tl-fourth-out` wrapper
(refuses a vendored copy that differs from `VENDORED.json`),
`check-fourth-out.sh`, `probe-fourth-out.sh`, `worktree create` (supervisor
`~/Desktop/fourth-out-wt/work` on `tarlatan/work`, base `b3982ad`, locked
by tarlatan), `bun install` in that worktree, the owner check green there,
and `codex-home/{home,codex}` made with mode 0700 in
`~/Desktop/fourth-out-state`. No session has opened, and the shared
ledger holds nothing for fourth-out.

After the move, in this order:

1. Change `/Users/ethan/Desktop/baseball` to `/Users/ethan/Desktop/fourth-out`
   in `~/.config/tarlatan/fourth-out.json` (`ownerCheckout`),
   `tl-fourth-out` (`repo=`) and `probe-fourth-out.sh` (`release=`).
2. From the new checkout, `git worktree repair ~/Desktop/fourth-out-wt/work`,
   which rewrites the worktree's link to the moved `.git`. Confirm with
   `git worktree list`.
3. `~/Desktop/fourth-out-state/target-binding.json` still records the old
   `ownerCheckout`, so `tl-fourth-out status` should report a target
   mismatch. Ask the tarlatan coordinator for the supported way to rebind
   a target that moved before any session; do not edit the state by hand.
4. Run `tl-fourth-out status` and `check-fourth-out.sh`; both should pass.
5. The Codex login (the owner runs it once):
   `HOME=/Users/ethan/Desktop/fourth-out-state/codex-home/home CODEX_HOME=/Users/ethan/Desktop/fourth-out-state/codex-home/codex codex -c cli_auth_credentials_store=file login`
6. The sandbox probe (one Claude launch, needs the owner's approval):
   `~/.config/tarlatan/probe-fourth-out.sh ~/Desktop/fourth-out-wt/work ~/Desktop/fourth-out-checks/probe-1 "bun run check" "bun run test"`

Open decision: the wrapper runs the vendored copy behind its hash check;
the coordinator suggested running `~/Desktop/tarlatan-release/v0.2.3`
(same commit) instead.

### Unpushed commits

`b3982ad` (CI, vision.md, tarlatan rules) and `4ffd0f5` (README art) are
local only. Pushing them, with the owner's OK, starts the first CI run.

### Web shell

The phone-sized app needs a UI framework and bundler, each reviewed in
`docs/dependency-intake.md`.

### Personal baseline block

`agent-baseline/personal.example.md` can be installed as a second block if
the owner wants their personal preferences in this repository.
