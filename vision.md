# Baseball scorekeeping

Build a scorekeeper that feels as quick as a good paper scorecard and produces a game record you can keep, inspect, and share. The test is simple: score four innings on your phone, send someone a plain-text file, and let them score the fifth on theirs. The same game should open as a scorecard, replay as a play-by-play, and export to a documented format that existing baseball tools can read.

The project draws on Project Scoresheet’s chronological notation, Retrosheet’s text event files, and the experience of scoring on K-ForCE on an iPAQ. It should be friendly to someone scoring their first game and fast enough for someone who already thinks in `64(1)3/GDP`.

## Four ways to score

| Mode | What it should feel like |
| --- | --- |
| **Guided scoring** | A K-ForCE-style scoring pad built for live play. Tap a pitch, choose what happened on contact, and confirm where the runners went. Use baseball terms throughout. Make a routine play quick and let the scorer record every throw in a rundown. |
| **Raw Retrosheet** | A keyboard-first editor for real event lines. Prefill the inning, the team at bat, and the batter from game state, with every field directly editable. Check the line as it is typed and show what committing it would do. Support pasting complete records. |
| **Reisner-style scorecard** | A batting-order grid whose diamonds show the runners at the start of each trip to the plate. The cell shows the batter’s result underneath and marks runner action during the at-bat. Render it early and try it at a game before deciding how much direct editing it needs. |
| **Linear scorecard** | An editable, chronological scorecard with half-inning breaks. Pitching changes appear where they occurred, as do steals and other plays that involve only runners. Try this as a phone-friendly way to score and review the game. |

A compact three-line editor is also worth trying in a scorecard cell. Putting pitches, the batter’s result, and runner advances on separate lines makes the shorthand easy to type and scan. The original Project Scoresheet form uses its first line for action before the batter’s result. A pitch-first editor needs a way to tie a steal, wild pitch, or pickoff to a specific pitch or to the gap between pitches.

All editors work on the same game. Score a pitch in the guided pad, finish the play by typing, then open the resulting scorecard to correct it.

## The raw editor

Start with `play,3,0,fraza001,` and put the cursor in the count field. A completed line might look like this:

```text
play,3,0,fraza001,31,BBBCX,S8/L8LM.1-2
```

Check the record’s syntax and, when the pitch sequence is complete, whether it agrees with the stated count. Then check the line against game state. Is Frazier due up? Is first base occupied? If the scorer changes the prefilled batter, show the mismatch and let them record a substitution, a batting-order adjustment, or a correction to an earlier entry. Keep partially typed lines as drafts until the scorer commits them.

## Shared rules and game history

Use onion architecture. A pure TypeScript core models pitches, plays, runner movements, substitutions, and game state. One set of rules applies those events and can replay the game to any point. An application layer handles commits, undo, corrections, and replay. Editors call the same application operations and render their own views. The Retrosheet codec and file storage sit at the edge.

Keep the game history authoritative. Derive the score and outs by replay, along with which bases are occupied. Derive the inning, the team at bat, and the expected batter from the game context and lineup. A full pitch sequence determines the count. If the scorer saw a 3–1 count but missed the pitches, keep the observed count. The raw editor and export can repeat context for readability. In the underlying model, give each fact one authoritative home so a correction propagates through every view.

The history needs to capture runner events between pitches, changes in the middle of an at-bat, and incomplete or uncertain observations. If an earlier correction makes a later play inconsistent, flag the affected play at its place in the scorecard.

## Portable text

Support Retrosheet import and export for a documented subset early. Use Chadwick’s `cwevent` to check exported plays against the app’s interpretation. Preserve a versioned, documented plain-text record for live handoffs. It should hold enough context to reopen a game offline, including a plate appearance paused at two balls and one strike. Retrosheet attaches pitch sequences to play records, so the handoff format needs room for a live pitch sequence that has yet to produce a play.

## First prototype

Build a phone-sized web app with the guided pad and raw editor. Score part of a real broadcast, export mid-inning, reopen on a second device, and finish scoring there. Compare the resulting game state and the export with the broadcast and available Retrosheet data.

Use box 4 of the Project Scoresheet example as an early test. A passed ball advances both runners before Eddie Murray’s intentional walk. Enter the passed ball in the guided pad and the walk in the raw editor. The history should show both events in order, and the scorecard should show them in the same box. Also test a retroactive correction and a caught stealing for the third out with the batter still at the plate.

## References

- [Project Scoresheet history](https://www.retrosheet.org/sc-hist.htm) and [example scorecard](https://www.retrosheet.org/ex-sheet.htm)
- [Retrosheet event file format](https://www.retrosheet.org/eventfile.htm) and [Chadwick documentation](https://chadwick.readthedocs.io/en/stable/)
- [K-ForCE quick start](https://www.allprosoftware.com/kforce/QuickStart/)
- [Reisner scoring method](https://www.reisnerscorekeeping.com/how) and [nine-batter sample](https://www.reisnerscorekeeping.com/samples/ReisnerScorecard.9batter.sample.pdf)
- [Baseball Bingo linear scorecard reference](http://www.baseballbingo.org/scorecard)
