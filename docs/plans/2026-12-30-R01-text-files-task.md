# R01: keeping text files safely, on disk and in memory

Task kind: new code in Domain and Runtime. Step 3 of `docs/plans/2026-12-29-keeping-games-design.md`. Read all of that design with its dated changes, and sections 5.1 and 10 of the event model. Load the skills `decision-core-architecture` and `effect-v4`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

Runtime learns to keep the files of games: list them, read one, create one and replace one, so that a crash never leaves half a file and a reported save is always in the file. It also holds the lock that keeps a second server out, and makes random identifiers. It knows text and folders, and nothing about baseball. Nothing calls it until R02.

## Input domain

One folder on a local disk of a Mac, which the person can also open in the Finder. It may be missing. It may hold anything, under any name: files with any content, other folders, links. Another program may write, replace or remove a game's file at any moment, and can leave half a file there itself. The process may be killed at any moment, and any file call may fail. A power cut is outside the domain: the owner accepted on 2026-12-29 that one may lose the last acts. So are network folders and folders that a cloud service syncs, and a person who removes or replaces the hidden lock file, or the folder itself, while the program runs. Names of the pattern of ruling 8 belong to this program.

## Rulings

Those marked OWNER change the design or settle what it leaves open. The owner approved them on 2026-12-30, and the design has them.

1. OWNER: **No new package.** `@effect/platform-bun` is declined. It brings five more packages, among them `@types/node`, and this project allows no Node type package. The file calls that this task needs are declared in a `.d.ts` beside their one user, as AGENTS.md says. `docs/dependency-intake.md` records the package as considered and declined.
2. **Services.** Domain declares `GameFiles`, `FolderLock` and `RandomIds`, with their errors, as Effect services. Runtime has two versions of `GameFiles`, one on disk and one in memory. It also has `FolderLock` and `RandomIds`. The disk version of `GameFiles` cannot be built without the lock. A `RandomIds` with a fixed list is a helper in `test/runtime`.
3. **Names.** A game's file name is one path part that ends in `.jsonl` and does not start with a dot. A branded type in Domain says so. `list` gives every plain file with such a name, in order. Everything else is left out and never touched, a folder or a link with such a name too. The order is by the names' code units. A name is used as the disk gives it: on a Mac `Det.jsonl` and `det.jsonl` are one file, so creating the second is `GameFileExists`. The version in memory compares names exactly.
4. **Reading.** A file is read as bytes and decoded strictly as UTF-8, with a byte-order mark kept. Anything else is `GameFileNotText`. A link is not followed: a name that is a link or a folder is `GameFileNotPlain`, and one that is missing is `GameFileMissing`. An ordinary decoder would read two different broken files as the same text, and drop the mark.
5. **Replacing.** `replace(name, before, after)` does this in order: write `after` to a new temporary file, flush it, read the game's file, stop with `GameFileChanged` if its bytes are not those of `before`, rename the temporary file over it, flush the folder. The check comes last before the rename.
6. **Creating.** `create(name, text)` writes and flushes a temporary file, then links it to the name. A name that exists is `GameFileExists`, and that file is untouched. Then the folder is flushed and the temporary name removed.
7. OWNER: **Three answers.** A save succeeds, or it fails and the file is as it was, or it fails with `GameFileUncertain` and the new text may be in the file. The app must then read the file again before it says anything to the scorer. R02 does that. The table gives every case. A failed clean-up never changes the answer.

   | What happens | `create` | `replace` |
   | --- | --- | --- |
   | The text, or `before`, has half a surrogate pair | `GameTextNotUnicode`, and no file call is made | the same |
   | The temporary file cannot be made, written or flushed | `GameFileFailed` | the same |
   | The game's file is missing, or its bytes differ, broken UTF-8 included | not checked | `GameFileChanged` |
   | The name is a link or a folder | `GameFileExists` | `GameFileNotPlain` |
   | The game's file cannot be read | not checked | `GameFileFailed` |
   | The name exists | `GameFileExists`, when the link says so | not a failure |
   | The link or the rename fails in any other way | `GameFileUncertain` | the same |
   | The flush of the folder fails | `GameFileUncertain` | the same |
   | Only the removal of the temporary file fails | success | the answer that the save had |

8. **Temporary files.** Each is `.fourth-out-` with 32 random hex digits and `.tmp`. It is opened so that an existing file is a failure, and there is no second try. When the disk version starts, after it has the lock, it removes the plain files of exactly that pattern, and nothing else. A save tries to remove its own on every way out but a kill, and one that stays is removed at the next start. A start goes on when it cannot remove one.
9. **The lock.** `.fourth-out.lock` in the folder is an empty SQLite file, held by an exclusive transaction with no waiting. A second holder is `FolderInUse`, in the same process too. OWNER: when a file of that name is not such a database, the start fails with `FolderLockUnusable`, and the file is left as it is. The lock ends with its scope and with the process. A refused start leaves the holder's lock in force.
10. **One at a time, and whole.** Saves in one folder run one after another. A save that has begun is not interrupted: it finishes, and its caller then ends as interrupted. A save that still waits its turn is given up when it is interrupted, and touches nothing.
11. **The folder.** A missing folder is made, with its parents. When it cannot be made or is not a folder, the start fails with `GameFolderUnusable`. The caller gives the folder. R01 has no default.
12. **Identifiers.** `RandomIds` gives a game's identifier and an opening's, each 16 bytes from the system's secure source, in lowercase hex. The source of the bytes is a value that a test can replace.
13. **File calls as a value.** The steps of rulings 5, 6 and 8 are written over a small record of file calls. The disk version passes the real calls and the search in the tests passes its own, so both run the same code.
14. **Not here.** How a new game's file is named, and what to do with a file that is no game or holds the wrong one. Anything about acts or their tokens. The command. These belong to R02 and R03.

## Tests

Tests go in `test/runtime`. They run locally and not in CI, by the owner's rule of 2026-12-03. A test on the real disk makes a folder of its own and removes it.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 3 | a folder holds `b.jsonl`, `a.jsonl` and `C.jsonl`. Beside them are a hidden file, a `.txt`, a folder named `d.jsonl` and a link named `e.jsonl`. The list is `C`, `a`, `b`. The type refuses `../a.jsonl`, `a/b.jsonl`, `.a.jsonl`, `.jsonl` and the empty text | everything listed; the disk's own order |
| 3, 4 | `read` and `replace` are tried on a link, on a folder and on a missing file. `create` is tried over a folder, over a link and over a link to nothing. Each gives its exact error, and leaves the link, its target and the folder as they were | a link followed or written over |
| 4 | broken UTF-8, and a file with a byte-order mark: the exact results. A `replace` whose `before` lacks the mark is `GameFileChanged`, and the file keeps its bytes | an ordinary decoder |
| 5 to 7 | on both versions, one shared set of cases with outcomes written out: each row of ruling 7 that both can reach, a save of the same text again, and the content after each. On disk the bytes are compared | two versions that differ |
| 5 to 8 | **the search**, below | a rule that holds only in the cases that someone thought of |
| 5, 6 | the exact order of the file calls of one `create` and one `replace`: the temporary file is flushed before the link or rename, and the folder after | a flush left out or moved, which no kill can show |
| 5, 6 | **the kill test**, below | a pretend disk that is kinder than the real one |
| 8 | before a start: a file and a link whose names fit the pattern, a folder whose name fits it, and four files whose names nearly do. After it, only the first is gone. While another process holds the lock, a refused start removes nothing | no clean-up; a loose pattern; a clean-up before the lock |
| 8 | the temporary name is taken: `GameFileFailed`, and that file is as it was | a file written over |
| 9 | twelve processes start at once: one holds, eleven are `FolderInUse`. The holder is killed, and the next start holds. In one process: a second start is refused, a third from another process is refused after it, and one succeeds when the first scope ends. A text file and a folder under the lock's name: `FolderLockUnusable`, both as they were | a lock that is a file's existence; a lock freed by a refused start |
| 10 | the first save is held at a known file call. A second starts then. It waits, without a file call, until the first ends, and is `GameFileChanged`. The first is interrupted while it is held: its bytes are in the file in the end. The second is interrupted while it waits: it never touches the disk | saves that overlap |
| 11 | a missing folder two levels deep is made. A path that is a file: `GameFolderUnusable` | a folder that must be there |
| 12 | both identifiers from given bytes, exact; the source is asked for 16 bytes each time; two from the real source differ | a counter written as hex |

**The search** runs the real steps over a pretend disk. A run starts with no file, or with one from elsewhere. Each save is a `create`, a `replace` with the right `before` or one with an old `before`, and its text is new or the same as the last. A trouble comes at any file call: a kill before it, a kill half way through a write, a failure without effect, a failure after its effect, or another program's edit, each with a text of its own. It tries each kind of save with no trouble, with each one, and with each two. After each save the program starts again, and its clean-up may itself be killed or fail once before it runs whole.

After a clean start, two folders that differ only in which text the game's file holds are one state. The search starts from no file and from one file, tries everything from each state, and goes on from each new state until none comes. So it covers a run of any number of saves. There are two states, and the search fails when it meets more than five, since then something is left behind. The pretend disk knows which save made each file, so a save of the same text cannot pass for another. In every case:

- the game's file is what was there, or what this save made, or an edit, and is whole unless an edit was not;
- "saved" means that this save's file took the name;
- a failure other than `GameFileUncertain` means that it did not;
- `create` never takes a name that exists;
- an edit is lost only when it comes right between the check and the rename;
- after a clean start no temporary file is left, and the game's file is untouched.

The test pins the number of states and of cases, and that each answer of ruling 7 that the search can reach was reached. Each of these planted faults must fail the assertion that is about it: a write in place, no check, a check before the write, a rename in place of the link, an uncertain save called failed, a failed one called saved, no clean-up, a clean-up that takes too much. The coordinator's prototype, `merged.ts`, tried 2,178 saves from the two states in 14 ms and found nothing wrong. It found each fault that it was given. It once missed two of them, because its rule for a lost edit was too loose, so show each fault's failing assertion.

**The kill test** has two writers on the real disk. One creates a new file each time, and one replaces a file. Each prints a save after it was told of it, and each text has its own number at both ends. Each is killed 30 times at random moments. After a kill, each printed save is whole in its file, and the next one is whole or absent. The test also requires that the writer was alive at each kill, that at least 25 of 30 rounds saved something new, and that at least 5 left a temporary file. A control, which keeps writing in place, must fail the check of the content itself. In the prototype 280 kills broke nothing, and the control was wrong in 51 of 150. If your sandbox cannot start or kill processes, say so: the coordinator then runs these tests.

## Rules

AGENTS.md and the code skills hold. Effect values only: no promise and no thrown error leaves Runtime. The new vocabulary is registered in `eslint.config.js`. The search's helpers and the writers stay under `test/runtime`, since CI checks `test/support`. `tagged-error-fields.test.ts` lists the field names that an error may not use, such as `cause` and `message`. Raise its count of errors to the exact number. A declaration for SQLite, the secure source or child processes goes beside its one user too. The diagram's spec and its picture change together. The audit names a file of Runtime now, and of Program and Facade when they come. Set the TSDoc minimums to the exact counts. A search or a kill test may set its own timeout, with a comment that gives its measured time; aim at 10 seconds each.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete.
- The coordinator alone runs, on the version that lands: 500 kills on the real disk; the planted faults, in the steps, the lock, the names and the decoding; and the time of a save of a 133 KB game.
- The coordinator amends section 10 of the event model, which asks for an append and for an identifier that a device keeps.

## Task review

Review `myatacl3-cez4ho` (2026-12-30) had ten findings, six of them major, all accepted. F1 (Input domain, ruling 8). F2 (ruling 7). F3 (the search). F4 (the kill test). F5 (Tests, rulings 8 to 10). F6 (rulings 3, 4 and 7). F7 (rulings 11 and 12). F8 to F10 (Rules, Done when).
