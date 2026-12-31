# Dependency intake

Reviews follow the dependency-intake skill. Every package is pinned exactly
in `package.json`, and `bun install` resolves it into the committed
`bun.lock`. Our ESLint packages and TypeScript match the versions used
to check the vendored lint config (`.claude/skills/effect-v4/lint/README.md`).

## effect 4.2.2

- Why: the owner chose TypeScript with Effect v4 for the project
  (2026-12-03). Schema decodes the Retrosheet and handoff formats; the
  data types model the domain; Layer and Context.Service provide the
  Runtime capabilities.
- Alternatives considered: PureScript (better ADTs, but a second language
  under a TypeScript web shell, with no generated types at the boundary);
  plain TypeScript with zod or hand-written guards (a second vocabulary, and
  casts the baseline forbids).
- Footprint: no runtime dependencies. Runtime dependency.
- Fit: the core layers import `effect` and nothing else.
- Release cycle and maintenance: Effect-TS organization. Minor releases add
  and rename APIs, so every upgrade is a review (skill `effect-v4` lists the
  v3 names that no longer exist).
- Security and supply chain: no install scripts, no downloaded binaries.
- License: MIT.
- Pinning: exact. `@effect/vitest` moves with it.
- Upgrade from 4.1.4 on 2026-12-16, at the owner's request. Reviewed: the
  changelog for 4.1.5 to 4.2.1, against every Effect function that `src/`
  and `test/` call. No code changed, and no new package came in. What
  touches this project:
  - String helpers now run at once when called with the string first, so
    one passed as a callback needs a unary wrapper. None is passed here.
  - A `Result` serializes its value under `success`, where it used
    `value`. Nothing here serializes a `Result`; the handoff format must
    not either.
  - `Order.Struct` compares symbol fields, and `Array.sort` applies the
    order to `undefined`. The sorts here have neither.
  - `Arbitrary` shrinks strings differently, so a recorded replay token
    may need to be recorded again. None is kept.
  - `DateTime.make` reads a string with no zone as UTC. No dates yet.

  All 850 tests passed on every run of a dozen, and test times are
  within the machine's noise of 4.1.4.
- Upgrade from 4.2.1 on 2026-12-29, before Runtime is written. In 4.2.1,
  `Effect.forEach` with limited concurrency can run one item twice, when an
  item finishes another while the loop is still starting items. The
  coordinator's script did that in 112 of 208 cases under 4.2.1 and in none
  under 4.2.2. The one `Effect.forEach` here runs an item at a time.
  Reviewed: the changelog of 4.2.2, against the Effect functions that
  `src/`, `test/` and `tools/` call. The first reading was filtered by
  keyword; every entry was read after the commit, and nothing was added. No code changed, and no other package
  moved. What touches this project:
  - `Iterable` functions close their source when they stop early. The
    sources here are arrays, or a caller's entries, which are read once.
  - `Match.exhaustive` refuses, at compile time, an object pattern that
    misses an absent optional key. The types pass, so none does here.
  - `Schema.Record` refuses names such as `1` beside `"1"`. The four uses
    here have a team, a fielding position or any text as the key, and none
    has a number.
  - `Equal.equals` tells a hole in an array from `undefined`, and compares
    iterators by reference. All tests pass with both changes.

  All 2,988 tests passed. On 594 games of 2019, 54 of them skipped by the
  checker, the two real-game checks of S04d gave the same files under both
  versions. `bun audit` reports the same two advisories, one high and one
  moderate. The vendored skills were checked against 4.2.1, and the two
  versions export the same modules. Version 4.2.3 was published on
  2026-12-30 at 02:52 UTC, less than an hour before this review, and waits.

## @effect/vitest 4.2.2 and vitest 5.1.0

- Why: Effect-aware tests (`it.effect`, shared layers) and their runner.
- Alternatives considered: `bun test`, which `@effect/vitest` does not
  support; `node:test`, which has no Effect helpers.
- Footprint: dev-only. vitest brings vite with rolldown and lightningcss,
  which ship platform-specific native binaries as optional packages.
- Fit: test files only.
- Release cycle and maintenance: `@effect/vitest` is versioned with
  `effect`; vitest ships majors often, so it is upgraded on purpose.
- Security and supply chain: native bundler binaries from the npm registry.
- License: MIT.
- Pinning: exact.

## typescript 6.0.3

- Why: the compiler and the type-aware lint rules.
- Alternatives considered: TypeScript 7.0.2, which typescript-eslint does not
  accept (8.74.0 and 8.76.0 both require a version below 6.1). Compiling
  with 7 and linting with 6 would mean keeping two versions; the owner chose
  one (2026-12-16).
- Footprint: dev-only, no dependencies.
- License: Apache-2.0.
- Pinning: exact, held below 6.1 until typescript-eslint supports 7.
- Upgrade from 5.9.3 on 2026-12-16. No code changed. `tsconfig.json` already
  sets the options whose defaults we rely on, and the TSDoc gate's port
  (`test/support/tsdoc-gate.ts`) works on the 6.0.3 compiler API.

## eslint 10.16.0, @eslint/js 10.0.1, typescript-eslint 8.74.0, eslint-plugin-functional 10.0.1

- Why: the house rules (`.claude/skills/effect-v4/lint/eslint.rules.js`)
  were checked against exactly these versions in skills v2.4.0.
- Alternatives considered: Biome or oxlint (neither runs the type-aware
  rules or eslint-plugin-functional).
- Footprint: dev-only.
- Fit: the whole lint surface; the fixtures in `lint-fixtures/` prove each
  rule group still reports.
- Release cycle and maintenance: moved only together with the skills
  repository's `checks/effect-v4-lint`, which pins the same set.
- License: MIT.
- Pinning: exact, as one family.
- Upgrade on 2026-12-16 from 9.39.2, 9.39.2, 8.54.0 and 9.0.4. Reviewed by
  comparing the resolved config of four files before and after: six more
  rules are on, none went off, and our code breaks none of them.
  - Three of the six come from @eslint/js: `no-unassigned-vars`,
    `no-useless-assignment` and `preserve-caught-error`.
  - Changing the versions alone left `@typescript-eslint/type-utils` 8.54.0
    in `bun.lock`, under eslint-plugin-functional. It requires TypeScript
    below 6.0, and no check noticed.
    `bun update @typescript-eslint/type-utils` removed it. After the next
    upgrade, search `bun.lock` for the old version numbers.
  - `bun audit` goes from three advisories to one, in deepmerge-ts 7.1.6
    under eslint-plugin-functional (GHSA-ggr8-5vv4-36mx, high). The fix is in
    8.0.0, outside the range the plugin accepts. It is a development tool
    that reads only our own config.

## Vendored skills (github.com/Ethan826/skills)

- Why: Claude Code launched by tarlatan reads only project and local
  settings, and Codex reads `.agents/skills`, so the house skills reach a
  supervised agent only as copies in the repository.
- What: `decision-core-architecture`, `effect-v4`,
  `readable-functional-code`, `agent-baseline`, `exact-and-total` and
  `gate-integrity`, refreshed on 2026-12-28 to tag `v7.0.0` (commit
  `06ff72814c3497a23339385bfd7cd51ccfc4c299`), from `v6.1.0` (commit
  `9917148`). The prose linter in `tools/prose/` and the ESLint fixtures
  in `lint-fixtures/` come from the same commit; `lint-fixtures/` keeps its
  own `eslint.config.js` (only the import path differs) and `prose/`.
- What the refresh of 2026-12-28 brought: the baseline block is v6. After a defect or a
  mistake of its own, an agent names the test, script, or gate that will stop the next
  one, and it opens the skill `retrospective` before it commits. `gate-integrity` says
  more about operation counts and split suites. The prose linter has two new rules,
  for serial commas and for punctuation inside quotation marks. Both make notes and
  block nothing. No lint rule changed. `retrospective` is new in v7.0.0 and is not
  vendored here: an agent under tarlatan cannot commit, and a fresh process reviews
  its work. The block tells an agent without the skill to report its mistake and
  wait, which for that agent means its handoff.
- What the refresh of 2026-12-27 brought, from `v6.0.0` (commit `f66b627`): only `gate-integrity` changed, in
  four files. It now says to compare a must-fail fixture's complete findings,
  to judge time budgets only in CI or on an unloaded machine, and to prove that
  a split suite ran every case once. The lint rules, the prose linter and the
  baseline block are the same as in v6.0.0. v6.1.0 also adds a skill,
  `hosted-ci`, which is not vendored here.
- What the refresh of 2026-12-25 brought, from `v3.0.0` (commit `b2de7fb`):
  `exact-and-total` and `gate-integrity` are new here, because the other skills
  send the reader to them; v5.0.0 has lint rules for bare
  identity values, string concatenation with `+` and recursion, and the
  recursion audit that `bun run recursion` runs; v5.1.0 adds reading rules for
  names, `pipe` and comments, which no lint checks; v6.0.0 adds the baseline
  bullet on reviewing prose, so AGENTS.md has the v5 block. `lint-fixtures/`
  gains `tools/` and two of the audit's projects in `recursion/`.
- What the refresh of 2026-12-18 brought, from `v2.4.0`: v2.5.0 lets core code call `Object.freeze`
  and restricts `Object.assign`; v2.6.0 judges array mutation by the
  receiver's type, so a pure `push` is allowed and a mutating one inside
  a class is flagged; v2.7.0 names identity values in effect-v4 and
  readable-functional-code, tested with and without the new text (the
  skills repository's `tests/effect-v4/identity-values/`); v3.0.0 adds the
  baseline bullet that asks why a defect got through, so AGENTS.md has the
  v4 block.
- The reference lint config was checked against our exact ESLint package
  versions, and the Effect skill was checked against Effect 4.2.1.
- We keep the vendored `tsdoc-gate.ts` for reference only. It needs
  TypeScript 7 for `typescript/unstable/*`. The tests use the earlier
  gate's port on TypeScript 6.0.3.
- Pinning: each copy has a `VENDORED.json` (in `.claude/skills/` and
  `tools/prose/`) listing the SHA-256 of every file; `test/docs/vendored.test.ts` fails on any
  difference.
- Refresh: `git archive` the new commit, rewrite the manifests, rerun
  `bun run verify`, and record the commit here.
- License: MIT. A copy of the skills repository's `LICENSE` sits in each
  vendored folder, listed in its manifest.

## tarlatan v0.3.18 (external release)

- Why: the owner runs supervised agent cycles through tarlatan. Below 1.0
  its stored formats may change in a minor release, so this project stays
  on one known tag.
- What: tag `v0.3.18`, commit `5a73178d0643924160a29819273468f3e5e420c8`,
  run from the owner's release worktree
  `~/Desktop/tarlatan-release/v0.3.18`.
- Footprint: none in this repository. Nothing in `src/` or `test/`
  imports it. Its three runtime dependencies, `effect` 4.2.1, `markdown-it`
  14.3.3 and `picomatch` 4.0.7, install in the release worktree from
  tarlatan's own lockfile.
- Pinning: the owner's wrapper `tl-fourth-out` refuses to run unless the
  release worktree is at that commit with no changes, tracked or
  untracked.
- History: from 2026-12-03 the copy was vendored in `vendor/tarlatan/`
  under a hash manifest. The owner moved it out the same day, so that a
  branch switch, a merge or a landed edit in this checkout cannot change
  or stop the tool that supervises it. On 2026-12-13 the owner moved the
  wrapper from v0.2.3 to v0.3.9. Release 0.3.0 migrates the project log in
  place with no way back, so the v0.2.3 log was copied first to
  `~/Desktop/fourth-out-state/log-backup-v0.2.3-2026-12-13`. The
  configuration needed no change: Codex `codex-cli 0.170.0` is the verified
  pin, and the default review schedule (Codex first and at the gate,
  Claude between) applies. On 2026-12-15, between sessions, the owner
  moved the wrapper and the probe script from v0.3.9 to v0.3.12 (old
  scripts kept as `*.v0.3.9.bak`). Releases 0.3.10 to 0.3.12 are patches
  that leave the log, ledger, configuration, binding and state files
  unchanged. Two of them change how the coordinator works: 0.3.11
  accepts a findings file only in the draft's shape, with any notes in
  one `## Owner's notes` section, and 0.3.12 adds `tl account`, run
  before each push. The probe passed on
  v0.3.12 on 2026-12-15 ($0.17), with the baseline check running under
  `bash`. On 2026-12-19 the owner moved the wrapper to v0.3.13 (`902d813`).
  On 2026-12-20, between sessions, the owner moved it to v0.3.14
  (`91fe65e`, old wrapper kept as `tl-fourth-out.v0.3.13.bak`). Both are
  patches that leave the state formats unchanged. In 0.3.14 a Codex brief
  without configured test commands no longer names `tl-test` (Q01's
  implementer reported it missing), an editor that stops early can write
  `Work incomplete: <reason>` so tl records the attempt as unusable, and
  `tl account` follows a completed back-up. Later that day the owner moved
  it to v0.3.15 (`3df3c4e`, old wrapper kept as `tl-fourth-out.v0.3.14.bak`),
  a patch with no format change whose task-review briefs list cited paths
  outside the worktree or with a protected name. On 2026-12-25, between
  sessions, the owner approved the move to v0.3.16 (`5b7029b`, old wrapper
  kept as `tl-fourth-out.v0.3.15.bak`), a patch with no change to the formats
  or the configuration. Its implement and correct briefs say that a check the
  editor cannot run does not by itself call for `Work incomplete:`. `status`
  verified both client pins afterwards. On 2026-12-26 the wrapper moved to
  v0.3.17 (`2f719c3`, old wrapper kept as `tl-fourth-out.v0.3.16.bak`), a patch
  with no change to the formats or the configuration, in which `tl account`
  also lists every review finding and what became of it. On 2026-12-28 at 00:20 the
  wrapper moved to v0.3.18 (`5a73178`, old wrapper kept as
  `tl-fourth-out.v0.3.17.bak`), a patch with no change to the formats, the configuration
  or the commands, in which `tl status` and `tl next` also say what became of
  every finding. This project's coordinator noticed the move only later that day, and the owner
  approved it then. The probe script still
  points at v0.3.12; no probe has run on the later releases.
- Upgrades: point the wrapper at the new tag's release worktree after
  reading its `CHANGELOG.md` for state-format changes, and record the
  change here.
- License: MIT.

## Chadwick 0.12.0 (a separate program, for local checks)

- Why: the owner approved, on 2026-12-17, a check that replays real games from
  `cwevent`'s columns and compares the state with Chadwick's after every play,
  before fourth-out reads Retrosheet text itself (T08a). Chadwick is the standard
  reader of Retrosheet event files.
- Alternatives considered: waiting for heald's parser before any check against
  real games; writing a Retrosheet parser here, which would duplicate heald.
- Footprint: the `cwevent` binary, installed with Homebrew on the coordinator's
  machine. Nothing in `package.json`, nothing in CI, and nothing in the repository
  links to it or copies it.
- Fit: a package script runs it as a separate program over files in the ignored
  `data/retrosheet/` and writes CSV to the ignored `data/cwevent/`. The checker
  reads that CSV. It only reads files and writes CSV.
- Release cycle: Chadwick Baseball Bureau. The owner approved 0.11.0; Homebrew's
  bottle on 2026-12-17 was 0.12.0, which the owner approved in its place on 2026-12-17.
  The report records the version it ran with.
- License: GPL-2.0-or-later. Its ideas only, never its code (AGENTS.md); running
  it as a separate program is fine.
- Data: Retrosheet's event files for 2023 and the 2010s, downloaded on
  2026-12-16 and kept in `~/Desktop/fourth-out-checks/references/`. They are
  never committed, and Retrosheet's notice goes with anything built from them. The one
  such file in the repository is `assets/likely-results.txt` (S02, 2026-12-28), a list of
  results in order with no game, player or count in it. Its first line is the notice.

## Considered and declined

| Candidate | License | Why declined | Reopen if |
| --- | --- | --- | --- |
| @effect/platform-bun | MIT | R01 needs only a small set of file calls. This adapter would add five packages, including `@types/node`, which the project excludes (owner, 2026-12-30). | Revisit if the project adopts Node types and needs more platform services. |
| Chadwick (libchadwick) | GPL-2.0-or-later | Linking or translating it would make this project GPL. Its ideas are in `docs/prior-art.md`, and `cwevent` runs only as an external program in differential tests. | The project chooses a GPL license. |
| boxball-rs (droher) | None | No permission to copy; ideas only. | It gains a license. |
| scorekeepr (npm) | None | No license, inactive since 2024. | Never likely. |
| retrosheet (Rust crate) | Not checked | Parser only, last released 2019. | Never likely. |
| full-count | MIT | A mutable-state terminal scorer that does not fit a history-first core. | Never likely. |
