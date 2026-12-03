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

### Prose gate scope for vision.md

The gate skips `vision.md` as the owner's document. It has 5 blocking
findings today: two participial clauses, two lists of three, and one
figurative verb. Owner decision: revise the wording and bring it under the
gate, or keep the exclusion.

### CI

The public remote exists, with nothing pushed yet. Run `bun run verify`
in CI so the gates do not depend on a local run, once the owner approves
the workflow and its cost.

### tarlatan configuration

A configuration for this project (target checkout, supervisor worktree,
state directory, check commands) lives outside the repository, as
Waxwing's does. Needs the owner's choices and authorization.

### Web shell

The phone-sized app needs a UI framework and bundler, each reviewed in
`docs/dependency-intake.md`.

### Personal baseline block

`agent-baseline/personal.example.md` can be installed as a second block if
the owner wants their personal preferences in this repository.
