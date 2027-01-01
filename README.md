# fourth-out

![At dusk in a small ballpark, fielders walk toward the dugout while one holds up the ball at third base. The umpire is still watching, and a scorekeeper pauses with a red pencil above the card.](docs/assets/fourth-out.svg)

A phone-first baseball scorekeeper. You score on a guided pad or by typing Retrosheet event lines, review the game as a Reisner or linear scorecard, and hand a game in progress to another device as a plain-text file. `vision.md` describes the goal.

Status: early. The game record works: entries, corrections, undo, inserts, and the order they fold into. Every event a scorer records has a typed form, and starting lineups are checked. The rules score every pitch and play, and say which runs count when a play makes the third out. Substitutions and the end of a game are in the rules too. Games are kept as text files, and `bun run games` lists them, receives one from another device, and writes one as a handoff or a Retrosheet file. The editors are still to come.

## Architecture

![fourth-out's layers as concentric rings: Domain (the ledger) at the center; Format (codecs) and Features (rules) sharing the next ring; then Runtime, Program and the four editors. Every import points inward, and Format imports only Domain.](docs/diagrams/onion.svg)

The game is a ledger of what the scorer did; outs, score, bases and the batter due up are derived by replaying it, never stored. `AGENTS.md` describes each layer. The drawing comes from `docs/diagrams/onion-spec.json` (`bun run diagram`), and a test fails if it drifts from the spec or from the lint layer table.

## Working on it

Requires bun 1.5.0 and Python 3 (for the prose gate).

```
bun install
bun run verify
```

`AGENTS.md` has the engineering rules, for people and agents alike. The dependency reviews, the prior-art survey and the backlog are in `docs/`.

## License

MIT. See `LICENSE`. Vendored copies under `.claude/skills/` and `tools/prose/` are MIT too, each with its license beside it.
