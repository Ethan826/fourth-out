# fourth-out

A phone-first baseball scorekeeper. You score on a guided pad or by typing Retrosheet event lines, review the game as a Reisner or linear scorecard, and hand a game in progress to another device as a plain-text file. `vision.md` describes the goal.

Status: bootstrap. The toolchain and checks are in place; no scoring code exists yet.

## Working on it

Requires bun 1.3.6 and Python 3 (for the prose gate).

```
bun install
bun run verify
```

`AGENTS.md` has the engineering rules, for people and agents alike. The dependency reviews, the prior-art survey and the backlog are in `docs/`.

## License

MIT. See `LICENSE`. Vendored copies under `.claude/skills/`, `tools/prose/` and `vendor/tarlatan/` are MIT too, each with its license beside it.
