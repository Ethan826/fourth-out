# R01: keeping text files safely, on disk and in memory

Task kind: new code in Domain and Runtime. Step 3 of `docs/plans/2026-12-29-keeping-games-design.md`. Read all of that design with its dated changes, and sections 5.1 and 10 of the event model. Load the skills `decision-core-architecture` and `effect-v4`. If you find a contradiction, follow the design, say in the handoff what you did, and finish.

## Task

Runtime learns to keep the files of games: list them, read one, create one and replace one, so that a crash never leaves half a file and a reported save is always in the file. It also holds the lock that keeps a second server out, and makes random identifiers. It knows text and folders, and nothing about baseball. Nothing calls it until R02.

## Input domain

One folder on a local disk of a Mac, which the person can also open in the Finder. It may be missing. It may hold anything, under any name: files with any content, other folders, links. Another program may change or remove a file at any moment. The process may be killed at any moment, and any file call may fail. A power cut is outside the domain: the owner accepted on 2026-12-29 that one may lose the last acts. So are network folders and folders that a cloud service syncs.

## Rulings

Those marked OWNER change the design or settle what it leaves open. The owner approved them on 2026-12-30, and the design has them.

1. OWNER: **No new package.** `@effect/platform-bun` is declined. It brings five more packages, among them `@types/node`, and this project allows no Node type package. The file calls that this task needs are declared in a `.d.ts` beside their one user, as AGENTS.md says. `docs/dependency-intake.md` records the package as considered and declined.
2. **Services.** Domain declares `GameFiles`, `FolderLock` and `RandomIds`, with their errors, as Effect services. Runtime has two versions of `GameFiles`, one on disk and one in memory. It has the lock. It has two versions of `RandomIds`, one random and one with a fixed list for tests. The disk version cannot be built without the lock.
3. **Names.** A game's file name is one path part that ends in `.jsonl` and does not start with a dot. A branded type in Domain says so. `list` gives every plain file with such a name, in order. Everything else is left out and never touched, a folder or a link with such a name too.
4. **Reading.** A file is read as bytes and decoded strictly as UTF-8, with a byte-order mark kept. Anything else is `GameFileNotText`. An ordinary decoder would read two different broken files as the same text, and drop the mark.
5. **Replacing.** `replace(name, before, after)` does this in order: write `after` to a new temporary file, flush it, read the game's file, stop with `GameFileChanged` if it is not `before`, rename the temporary file over it, flush the folder. The check comes last before the rename.
6. **Creating.** `create(name, text)` writes and flushes a temporary file, then links it to the name. A name that exists is `GameFileExists`, and that file is untouched. Then the folder is flushed and the temporary name removed.
7. OWNER: **Three answers.** A save succeeds, fails with the file as it was, or fails with `GameFileUncertain`. The last one is for a failure after the rename or the link began: the new text may be in the file. The app must read the file again before it says anything to the scorer. R02 does that.
8. **Temporary files.** Each has a fresh random name of one pattern that starts with a dot. When the disk version starts, after it has the lock, it removes the plain files of exactly that pattern, and nothing else. A save removes its own on every way out but a kill.
9. **The lock.** `.fourth-out.lock` in the folder is an empty SQLite file, held by an exclusive transaction with no waiting. A second holder is `FolderInUse`, in the same process too. OWNER: when a file of that name is not such a database, the start fails with `FolderLockUnusable`, and the file is left as it is. The lock ends with its scope and with the process.
10. **One at a time, and whole.** Saves in one folder run one after another. A save that has begun is not interrupted.
11. **The folder.** A missing folder is made, with its parents. R01 takes the folder as a value and has no default.
12. **Identifiers.** `RandomIds` gives a game's identifier and an opening's, each 128 random bits in lowercase hex, from the system's secure source.
13. **File calls as a value.** The steps of rulings 5, 6 and 8 are written over a small record of file calls. The disk version passes the real calls and the search in the tests passes its own, so both run the same code.
14. **Not here.** How a new game's file is named, and what to do with a file that is no game or holds the wrong one. Anything about acts or their tokens. The command. R02 and R03 have these.

## Tests

Tests go in `test/runtime`. They run locally and not in CI, by the owner's rule of 2026-12-03. A test on the real disk makes a folder of its own and removes it.

| Ruling | Fact | Counterexample that would pass without it |
| --- | --- | --- |
| 3 | a folder with a game, a hidden file, a folder and a link that end in `.jsonl`, and a `.txt`: the list has the game alone. The type refuses `../a.jsonl`, `a/b.jsonl`, `.a.jsonl` and the empty text | everything listed |
| 4 | bytes that are no UTF-8, and a file with a byte-order mark: `GameFileNotText`, and the text with its mark. A `replace` whose `before` lacks the mark is `GameFileChanged` | an ordinary decoder |
| 5, 6 | on both versions, one shared set of cases: create, read, replace, read; create over a file; replace with an old `before`; replace of a missing file. Each file's bytes are written out | two versions that differ |
| 5 to 8 | **the search**, over the real steps and a pretend disk. Every run of up to 4 saves, with one trouble in each at every file call: a kill before it, a kill half way through a write, a failure, or another program's edit. Every run of up to 2 saves with two troubles in each. After each, the clean-up, itself killed or failing. In every case: the file is the old text, the new text or the edit, whole; "saved" means the new text was put there; a failure other than `GameFileUncertain` means that it was not; no file is written over by `create`; an edit is lost only between the check and the rename; after a clean start no temporary file is left | a rule that holds only in the cases that someone thought of |
| 5 to 8 | the search finds each of seven planted faults: a write in place, no check, a check before the write, a rename in place of the link, an uncertain save called failed, no clean-up, and a clean-up that takes too much | a search that finds nothing because it looks at nothing |
| 5, 6 | **kills on the real disk**: a writer prints each save that it was told of, and is killed 60 times at random moments. After each kill the file is whole, and is the last save that it printed or the next. The test also requires that the writer was alive at each kill, that at least 50 of the 60 rounds saved something new, and that at least 10 left a temporary file, which shows that they fell inside a save. The same test must fail on a control, a writer that keeps writing in place | a pretend disk that is kinder than the real one; a writer that had already stopped, which loses nothing |
| 8 | files whose names nearly fit the pattern, and a folder whose name fits it, are still there after a start | a loose pattern |
| 9 | twelve processes start at once: one holds, eleven are `FolderInUse`. The holder is killed, and the next start holds. A text file under the lock's name: `FolderLockUnusable`, with its bytes unchanged | a lock that is a file's existence |
| 10 | two saves begun together, each with the `before` of the first: one succeeds and the other is `GameFileChanged`. An interrupted save ends as saved, and the file has it | both succeed |
| 12 | 1,000 identifiers differ and have the form | a counter |

## Rules

AGENTS.md and the code skills hold. Effect values only: no promise and no thrown error leaves Runtime. The new vocabulary is registered in `eslint.config.js`. The recursion audit expects a file of `src/runtime`. The README's diagram shows Runtime as built. Set the TSDoc minimums to the exact counts. A search or a kill test may set its own timeout, with a comment that gives its measured time; aim at 10 seconds each.

## Done when

- The tests above pass, as do `bun run check`, `bun run test` and `bun run engine`. A check that you cannot run is reported in plain words, and it does not make the work incomplete.
- The coordinator alone runs, on the version that lands: 500 kills on the real disk; the planted faults, in the steps, the lock, the names and the decoding; and the time of a save of a 133 KB game.
- The coordinator amends section 10 of the event model, which asks for an append, and the design's text on the package.
