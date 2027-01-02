# Design: keeping games on disk

Status: approved by the owner on 2026-12-29, with the four choices at the end and the two changes to the event model (sections 5.1 and 10). A reviewer read two earlier drafts, and the last fixes had no review of
their own. It is step 5 of the first release (`docs/backlog.md`, "First release"). The owner chose files on the Mac behind a small local server. They
added that it is "not the final goal", which is "probably a distributed CDRT or similar".

## Intent

The core works out every act a scorer makes, and nothing keeps one. After this step a game survives a closed tab, a stopped server or a crash. It can be opened again, received from another
device, sent as a file and exported for Retrosheet's tools.

Goals:

- An act that the app reports as saved is in the file. When the app or the server crashes, at most the act being saved is lost.
- The file of a game is always a complete handoff file, which can be read or sent as it is.
- No saved game has to change when several devices can score at once, and no two different acts ever have the same identifier.

Not in this step: screens, the HTTP calls, several scorers at once, a way to delete a game, import from Retrosheet.

What would make it a failure: a lost act that was reported as saved, a pitch recorded twice, a game that will not open, or two copies of a game that can never be merged.

## Approaches

| | How | For | Against |
| --- | --- | --- | --- |
| Whole file, swapped in (chosen) | Each act writes the whole game to a temporary file, flushes it and renames it over the old one | The file is always complete, in the format that exists. A crash leaves the old file or the new one | Writes about 130 KB for each act |
| Append a line | Each act adds one line, as the event model's section 10 says | Writes least | Needs a second format, since a handoff file ends with a count, and a rule for a half-written last line |
| SQLite, which comes with Bun | One transaction for each act | Locking and recovery are solved | The stored game is not text. A text file would have to be written beside it or on request |

On real games of 2023 the longest had 505 acts and 133 KB, with one act for each event and no corrections. At the median the encoding took 4.3 ms and the flush with the rename 0.6 ms, of about 55 ms for
the act. An append would save the 4.3 ms. A writer was killed eight times while it replaced a file, and each time the file was whole. The choice changes section 10 of the event model, which asks for an
append.

## Identifiers

An act is named by its device and a counter (event model, section 5.1). If a saved game goes backward, by a power cut or an old copy put back, the server would use the same counter again for another act.
A copy sent earlier would hold the first one, and the two copies could never be joined.

So each proposed act gets a new random identifier, and no identifier is used twice (owner, 2026-12-31). This changes section 5.1, where a device makes one identifier and keeps it. The format does not
change, since an identifier is any text. From 2026-12-30 to 2026-12-31 the design had one identifier for each opening of a game, as Yjs has one for each session. That loses a pitch. Two equal quick taps get the same
identifier and content. The first is saved, the server stops, and the second is then told that it is in the game.

The entry itself now shows whether an act is saved. The price is that an entry no longer says which opening wrote it. A later merge finds what is missing by each entry's parents, as git does.

Undo takes back the newest act in force in the file, whoever recorded it (owner, 2026-12-30). It goes on after a restart, and from one device to another. For one day the design had an undo for each computer,
with the computer's name as a first part of the identifier. U01 built it, and U02 replaces it. The owner passes one game between a Mac and a phone, and an undo that skipped the other's acts got in the way.

Two copies that went different ways are always a `Fork`. Today `receive` refuses a fork by name, and section 6.10 says how a merge would accept it.

## The parts

**Runtime** knows text and folders and nothing about baseball. Domain declares its services and their errors.

- `GameFiles` lists files, reads one, creates one and replaces one. Replacing takes the text last read or written, and refuses with `GameFileChanged` when the file holds something else. Creating writes a
  temporary file and links it to the new name, which fails when the name exists. Both flush the file and then the folder. A failure after the rename or the link began is `GameFileUncertain`: the new text may be in the file, and the app reads it again before it says anything
  (owner, 2026-12-30). A file that is not strict UTF-8 is `GameFileNotText`. Each temporary file has a fresh name and is never listed. Those left by a crash are removed at the start, after the lock is held.
- `FolderLock` holds a lock of the operating system for as long as the server runs, through an exclusive transaction on an empty SQLite file. A second server refuses to start. The system frees the lock
  when the process ends, however it ends. In five trials with twelve starts at once, one got the lock and eleven were refused, and in three trials a killed holder left it free.
  Two starts at the same instant can both be refused: 12 of 400 pairs that were timed to collide (2027-01-01). In no pair did both get it, and a second try works.
  Nothing else opens, lists or removes that file, since closing a second handle to it can free the lock. When something else has that name, the start fails and the file is left as it is (owner, 2026-12-30).
- `RandomIds` makes the identifiers of games and of proposed acts.

**Program** joins these to the core. It decides nothing about baseball.

- `listGames`, `startGame`, `openGame`, `proposeAct`, `commitAct`, `receiveGame`, `handoffFile`, `retrosheetFile`.
- An intent is what the scorer did. Pitches, clicks with their answers and choices of the menu go in as they are, and the core works out the events from the saved game. Substitutions, comments, counts, an early end,
  corrections and inserts go in as events, which the core checks.
- `proposeAct` answers with a question, a refusal or a proposal: the entry, the replay and the events that `movedBy` lists. Nothing is written.
  A tap that is proposed again comes with the identifiers of its earlier proposals. If the game has one of them, the answer is that the tap is saved.
- `commitAct` takes the intent and the proposed entry. An entry that the game has is answered with "saved", after Program has compared the file with the game that it holds (2026-12-31). If the entry's parent is not the newest entry, the answer is `ViewOutOfDate` with the current game: nothing was recorded, and the view proposes the
  tap again. So neither of two quick taps is lost. Otherwise Program works the act out again with the entry's own identifier, requires the same entry, writes the file and then answers (owner, 2026-12-31).
- A view that got no answer, or an unclear one, sends the same request again. That is safe at any time, also after a restart (owner, 2026-12-31).
- After `GameFileUncertain` Program closes the game and says that the save is unclear. The same request, sent again, opens the game from the file and gets the answer (owner, 2026-12-31).
- `startGame` takes no token. The view asks for the new game's identifier first and sends it with the setup. If a file holds that game already, the answer is that it is started, also after a restart (owner, 2026-12-31).
- Program compares the file with the text that this opening last held. If they differ, it writes nothing, closes the game and says that the save is unclear. Opening it again reads the file. Program makes the same comparison before it says that an act is saved.
- Acts on one game run one after another, by the game's identifier, and so do starting and receiving it.
- A call succeeds with what its caller asked for. Every refusal of Program is a typed failure, in one channel. A question, or a refusal by the rules of baseball, is an answer that the caller asked for (owner, 2026-12-31).
- `receiveGame` takes a handoff text and checks it alone first. If no file has its game, it creates one. If one has it, the two are joined, and the file is replaced only when the copy has more acts. An older copy changes nothing.
  A fork is refused, and both copies stay as they are. The answer gives the number of new acts. The same text can be sent again at any time.
- `handoffFile` gives the text of the game's file, after the comparison that "saved" needs.
- `retrosheetFile` takes the date and the game number from its caller each time. A game does not hold them. It refuses a game that replay refuses, or whose text Retrosheet cannot spell. The file is partial when the game is not over, or when any event but a comment or the early call could not be written. A partial file has `partial` in the name that Program gives it
  and ends with a comment that says why and where it stops (owner, 2027-01-01). Both marks are our own, since Retrosheet has none. A finished game that lacks only its early call or a comment has no mark, and the answer lists what was left out. The event model's `exportComplete` keeps its meaning.

**The process** in this step is a small command that opens a folder, runs Program and stops. The crash tests start and kill a small process of their own on the same wiring, since the command cannot enter an act (owner, 2026-12-31). The HTTP calls come with the screens. It runs on Bun.

**The folder** is `~/fourth-out/games/` unless another is given. It is outside iCloud's usual folders, since a sync could replace a file under the server. A file's name is for people: the teams and eight random
characters, such as `det-bal-3f9a0c2e.jsonl`. The app reads the game's identifier from the file. If two files hold the same game, the list shows both and neither opens until one is moved. A file that does not
decode, does not fold or has a newer version is listed with the reason and never changed.

## Several devices, later

| This step | When devices merge |
| --- | --- |
| The Mac is one device, whatever is open on it. A phone and a laptop are views of it | Each phone is a device with its own store |
| `GameFiles` has a disk and a memory implementation | A store in the browser is a third |
| `commitAct` refuses a view that is out of date | The act is written with the parents that its device had seen |
| What a copy lacks is found by the entries' parents, since an identifier names no device | Unchanged |
| The decide functions write one parent, and `movedBy` finds an act by its counter alone | Both must change, as must the fold's rules in section 6.10 |
| A file holds every entry with its parents | Unchanged |

Section 6.10 leaves two rules open, a retraction beside a correction and undo across branches. This step does not touch them.

## What is not promised

- A power cut can lose the last acts. On this Mac a flush through Bun takes 0.04 ms at the median and the same call through Node 2.9 ms, which suggests that Bun leaves the data in the drive's own cache. Acts lost
  this way are gone, and the copies can still be joined or merged later. Node may close the gap; no real power cut was tried.
- A program that edits the file in the millisecond between the check and the rename can lose its edit.
- The file has no checksum, as section 11.3 says.

## What backs the claims about saving

R01's claim: when a save is reported, its text was put in the file whole. When it is reported as not saved, it was not. The file is never part of a text, whenever the process is killed or a file call
fails. A power cut can break this, and so can another program's edit between the check and the rename.

| Evidence | In R01 |
| --- | --- |
| Tests on the real disk | A writer is killed at random moments. The same test must fail on a writer that writes in place |
| Every case within bounds | Any number of saves in a row with up to two troubles in each, over the real steps and a pretend disk. After a clean start the folder is in one of two states, and the search tries everything from both |
| A proof about a model | None. The owner approved this exception on 2026-12-30 |

So the claim, once the first two pass, is accepted without a proof. Whether a save with more than two troubles could break it is not known, nor whether the real disk does something that the pretend one does not and the kills did not show. 

R02's claims, which R03 extends to several devices: a tap is in the file at most once, whatever answer is lost and whenever the process is killed. No identifier names two acts. An act is in the file at the moment when it is reported as saved. The claims are about views that send back what they were given, and about copies whose acts were made under these rules. Receiving loses no act that either copy had.

| Evidence | In R02 and R03 |
| --- | --- |
| Tests on the real disk | R01's tests, and those of R03, which kill the whole command |
| Every case within bounds | A search over the real Program, with files in memory that can fail. It compares each write with the model of the proof. Since R03a2 a second search has two devices that send each other copies |
| A proof about a model | `docs/proofs/Saves.lean` proves the first two claims for any number of events and devices (owner, 2026-12-31) |

No theorem covers the last sentence of the claims, that receiving loses no act. The model takes it as a condition of receiving. What backs it is that the fold refuses a fork, the tests, and the search of two devices, which finds no lost act within its bounds. What stays unknown: whether Program matches the model beyond the bounds of the search, and what happens when a file has acts that were written or changed by hand.

## Provenance

| Part | Source | Fidelity |
| --- | --- | --- |
| Temporary file, flush, rename, flush the folder | The usual way to replace a file on POSIX systems | faithful |
| Create by a link | The same; `link` fails when the name exists | faithful |
| Refuse a write from an old view | Optimistic concurrency control (Kung and Robinson, 1981) | adapted: the version is the newest entry |
| A new identifier for each proposed act, which a repeated request brings back | The usual idempotency key of web interfaces | faithful, and kept in the file as part of the entry |
| The lock | SQLite's file locks | faithful |
| The file's format, and the merge | Event model, sections 11.3 and 6.10 | unchanged |

## The work

1. **R00** (done, 2026-12-29). Effect 4.2.2 with its intake record. It fixes a fault in `Effect.forEach`. Version 4.2.3 came out less than an hour before the upgrade and waits.
2. **U01** (done, 2026-12-29). Undo by the first part of the identifier, in the core, with section 5.1 and 6.5 of the event model.
   **U02** (done, 2026-12-30) replaced it with one undo for the file.
3. **R01** (done, 2026-12-30). The services on disk and in memory, with their errors in Domain. It adds no package (owner, 2026-12-30): `@effect/platform-bun` brings `@types/node`, which this project
   does not allow, and about a dozen file calls are enough. It extended the recursion audit to the outer layers, and amended section 10 of the event model.
4. **R02.** Program from the list of games to a saved act, in two tasks (owner, 2026-12-31). **R02a** (done, 2026-12-31) is the pure function from what the scorer did to a proposed act. **R02b** (done, 2026-12-31) opens games and saves the acts. The table of likely results is
   read in the task of the screens, since no act needs it.
5. **R03**, in three tasks (owner, 2026-12-31). **R03a** (done, 2026-12-31) receives games and gives their handoff text, and it makes every refusal a failure. **R03a2** (done, 2027-01-01) is the search of two devices. **R03b** is in two parts (owner, 2027-01-01). The first (R03b1, done, 2027-01-01) writes the Retrosheet file and has the command. The second (R03b2, done, 2027-01-01) has the tests on a real disk. Those tests kill a small process of their own, since the command cannot enter an act. They kill it at random moments while it creates and replaces files, start servers together, change a file under the
   server, repeat a commit, and put an old copy back. Real games then run act by act and are compared with the core alone.

Since 2027-01-01 the tests of Runtime and Program run on GitHub with all the others, and none of them runs on the owner's Mac (owner).

## What the owner confirmed, 2026-12-29

1. When two screens have one game open, the second to save is told that the game has moved on, sees the new state, and enters the act again if it still applies.
2. Undo goes on after a restart, through everything recorded in the game, on any device (changed on 2026-12-30).
3. The folder is `~/fourth-out/games/`.
4. A power cut may lose the last acts in this release.
