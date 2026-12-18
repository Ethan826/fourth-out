# Build plan for the core

Spec: `docs/plans/2026-12-13-event-model-design.md`, approved by the owner
on 2026-12-15. Each tranche is one tarlatan task with its own file, and
the owner approves each task before its session opens. The order is
inside out (design ruling 9).

| Tranche | Builds | Design sections | Done when |
| --- | --- | --- | --- |
| T02 | The ledger and its fold, with no baseball in them | 5, 6 | Any mix of acts folds to one sequence or to a full list of refusals |
| T03 | The baseball vocabularies; the event types; setup and lineup checks | 7, 9 | Every event of section 13 has a typed form. Every illegal lineup is refused |
| T04 | The step for pitches, runner plays and plate appearances | 8.1 to 8.6 | Box 4 and the paused 2-1 count replay |
| T05 | Batter plays: defaults, awards, third outs | 7.5 to 7.7 | Every play of section 13.9 scores as the table says |
| T06a | Substitutions, and the lineups during a game | 7.8, 8.4 | The examples of section 7.8 and section 13.5 replay, and each designated hitter rule has a test |
| T06b | Extra innings, the placed runner, the end of a game and a called game | 8.5 | Sections 13.6 and 13.8 replay |
| T06c | Replay, the state at a point, and the decide functions | 8.2, 8.7, 8.10 | Every worked example of section 13 passes, apart from the steps that use a codec |
| T06d | The count and the pending result as one state, with no change in behavior | 8.3 | Random games score the same before and after |
| T06e | A comment on every property, and a gate that requires one | 10 | Every property of an exported type has its own comment |
| T06f | Catcher's interference after an in-play pitch, as Retrosheet writes it | 7.5, 8.3, 8.8 | Every real catcher's interference replays past its play |
| T07a | A game's own identifier, and receiving a ledger from another device | 5.2, 8.10 | Two games begun on one device are told apart, and section 13.3 crosses devices |
| T07b | The handoff file, as JSON Lines | 5.6, 11.3 | A game saved on one device reopens on another, and a damaged file is refused |
| T08a | Real games through the step, checked against Chadwick's columns | 11.4 | Every game of the chosen seasons agrees or is reported with its first difference |
| T08a2 | The checker reads where outs were made, and in what order, from the event text | 11.2, 11.4 | The games T08a stopped at a guess run on, and each new reading is counted |
| T08b | Retrosheet import, with heald as the parser | 8.8, 8.11, 11.2 | Each distinct difference from `cwevent` over the chosen seasons is explained |
| T09a | The Retrosheet writer: records to event file text | 7.2 to 7.9, 11.5 | Every fact is written as the real files spell it or refused by name |
| T09b | `normalizePlay` and `StatedPlay`, for export now and import later | 8.8, 8.11, 11.2 | Claim F4's lines normalize as it says |
| T09c | The export projection: records, `leftOut` and promises 2 to 4, from a replay | 11.5 | The promises hold on the worked examples |
| T09d | The `cwevent` round trip over the real games | 11.4, 11.5 | Promise 1 holds as far as `cwevent` reads, until T08b adds re-import |

The stored format can change until the first release, because no game is
saved outside tests before then. After T06c the
editors can start in parallel.

T08a had the owner's approval of the Chadwick install and the download of
the event files (2026-12-17). T08b still needs heald approved as a
dependency.
