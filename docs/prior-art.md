# Prior art

Surveyed 2026-12-03 for ideas the rules core can borrow. Licenses decide
what may be taken: see `docs/dependency-intake.md`, "Considered and
declined". Nothing below is copied code. Where a source file is named, read
it for the idea and write the code independently.

## Chadwick (github.com/chadwickbureau/chadwick)

GPL-2.0-or-later. The rules are about 4,400 lines of C in `src/cwlib/`:
`parse.c` (play strings), `gameiter.c` (game state), `lint.c` (checks).

1. **Parse, then apply.** `cw_parse_event` turns a play string into a flat
   record with no game state; `cw_gamestate_update` applies that record.
   Here, every editor (guided pad, raw line, scorecard) should produce the
   same normalized record, so the rules see one input shape.
2. **One destination per base.** The record holds a destination for the
   batter and each runner, with put-out, fielder's-choice and RBI flags
   and fielding credits. Defaults are filled in afterwards: a single puts
   the batter on first, a home run scores him with an RBI. The guided pad's
   runner confirmation edits this record.
3. **Runners keep their responsible pitcher.** Each runner on base records
   the responsible pitcher, the responsible catcher, and the event that put
   him there. A fielder's choice can move that charge to another runner. State also
   keeps who is charged with a walk or strikeout when a pitcher or batter
   is replaced mid-count (rules 9.16, 9.15 in current numbering; 10.18(h)
   and 10.17(b) in Chadwick's comments). Earned runs and mid-at-bat
   changes depend on it.
4. **Runner order.** Lead runner first, then trailing runners, then
   backward moves (added after a real play), then the batter.
5. **Look ahead by replaying.** `cw_gameiter_runner_fate` copies the
   iterator and replays forward to find where a runner ended up. A Reisner
   cell needs this to mark runner action, and replay from history already
   provides it.
6. **State checks.** `lint.c` is a first list for the raw editor: a runner
   advancing from an empty base, a runner passing the runner ahead, a play
   marked DP with fewer than two outs or TP with fewer than three, and a
   starter in an invalid slot or position.
7. **Substitutions and comments hang off events.** `NP` ("no play") anchors a
   change in the middle of a plate appearance.
8. **Differential testing.** `contrib/regress/compare.py` compares
   `cwevent` output field by field with explicit rules for which
   differences to ignore. Write the same kind of harness for export.

Where Chadwick does not help:

- The parser reports only pass or fail, with no error position, so live
  checking in the raw editor is new work.
- It reads the count from the count field and never interprets the pitch
  string, so deriving the count from pitches is new work too.

## Retrosheet pitch-sequence markers

The pitch string already ties runner events to pitches, which answers
`vision.md`'s question about steals and pickoffs between pitches. `1`, `2`
and `3` are pickoff throws to a base, `+` marks a throw by the catcher,
`>` means the runner was going on the pitch, and `.` marks a play that did
not involve the batter. Adopt these in the handoff format before inventing
anything. Check each marker against eventfile.htm before relying on it.

## boxball-rs (github.com/droher/boxball-rs)

No license; ideas only.

- A PEG grammar for play strings, with a quirk catalogue: the grammar
  accepts divergences found in the real Retrosheet corpus and reports each
  as a named quirk, which a caller can log, ignore or treat as an error.
  This fits a raw editor that should accept real records while saying what
  is unusual about them.
- A crosscheck tool that runs the grammar over every play in the corpus and
  lists the distinct failures for a person to judge.

## MLB Stats API live feed

Not open source; studied as a data model only. This description is from
memory and was not checked in this survey. Each plate appearance holds a list of play events, each
either a pitch or an action between pitches (a steal, a substitution).
Each runner movement records its start and end base, whether the runner
was out, and which out of the inning it was.

## Not useful

full-count (MIT, a mutable-state terminal scorer), scorekeepr (no license,
inactive), the retrosheet Rust crate (parser only, 2019), and pychadwick
(bindings to Chadwick, same license).
