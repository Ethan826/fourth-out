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

Configured on 2026-12-03 (`~/.config/tarlatan/fourth-out.json`, the
`tl-fourth-out` wrapper, `check-fourth-out.sh`). Still to do: the sandbox
probe (one Claude launch, needs the owner's approval of the command line)
and the Codex reviewer's login, which the owner runs once.

### Web shell

The phone-sized app needs a UI framework and bundler, each reviewed in
`docs/dependency-intake.md`.

### Personal baseline block

`agent-baseline/personal.example.md` can be installed as a second block if
the owner wants their personal preferences in this repository.
