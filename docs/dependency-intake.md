# Dependency intake

Reviews follow the dependency-intake skill. Every package is pinned exactly
in `package.json`, and `bun install` resolves it into the committed
`bun.lock`. The toolchain versions match the ones the vendored reference
lint config was checked against (`.claude/skills/effect-v4/lint/README.md`),
which is also tarlatan's toolchain.

## effect 4.1.4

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

## @effect/vitest 4.1.4 and vitest 5.1.0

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

## typescript 5.9.3

- Why: the compiler and the type-aware lint rules.
- Alternatives considered: TypeScript 7, which typescript-eslint 8.54.0 does
  not accept.
- Footprint: dev-only, no dependencies.
- License: Apache-2.0.
- Pinning: exact, held below 6.0 until typescript-eslint supports newer.

## eslint 9.39.2, @eslint/js 9.39.2, typescript-eslint 8.54.0, eslint-plugin-functional 9.0.4

- Why: the house rules (`.claude/skills/effect-v4/lint/eslint.rules.js`)
  are written for exactly these versions.
- Alternatives considered: Biome or oxlint (neither runs the type-aware
  rules or eslint-plugin-functional).
- Footprint: dev-only.
- Fit: the whole lint surface; the fixtures in `lint-fixtures/` prove each
  rule group still reports.
- Release cycle and maintenance: moved only together with the skills
  repository's `checks/effect-v4-lint`, which pins the same set.
- License: MIT.
- Pinning: exact, as one family.

## Vendored skills (github.com/Ethan826/skills)

- Why: Claude Code launched by tarlatan reads only project and local
  settings, and Codex reads `.agents/skills`, so the house skills reach a
  supervised agent only as copies in the repository.
- What: `decision-core-architecture`, `effect-v4`,
  `readable-functional-code` and `agent-baseline`, from commit
  `e02757f6b509eb9921e21ce441f4be24c1536954`, unmodified. The prose linter
  in `tools/prose/` comes from the same commit.
- Pinning: each copy has a `VENDORED.json` (in `.claude/skills/` and
  `tools/prose/`) listing the SHA-256 of every file; `test/docs/vendored.test.ts` fails on any
  difference.
- Refresh: `git archive` the new commit, rewrite the manifests, rerun
  `bun run verify`, and record the commit here.
- License: MIT. A copy of the skills repository's `LICENSE` sits in each
  vendored folder, listed in its manifest.

## tarlatan v0.2.3 (vendored)

- Why: the owner runs supervised agent cycles through tarlatan, and asked for a vendored copy until tarlatan reaches 1.0
  (2026-12-03). Below 1.0 its stored formats may change in a minor release, so a pinned copy keeps this project on one known version.
- What: `src/`, `package.json`, `bun.lock`, `LICENSE`, `README.md`,
  `CHANGELOG.md` and `tsconfig.json` from tag `v0.2.3`, commit
  `d2dd363cb5dd4ab3875c7277c26a9a03b72d5945`, unmodified, in
  `vendor/tarlatan/`.
- Footprint: its one runtime dependency, `effect` 4.1.4, installs into
  `vendor/tarlatan/node_modules` from its own lockfile
  (`bun run tl:install`), apart from this project's tree.
- Fit: run as a separate program (`bun run tl`). Nothing in `src/` or
  `test/` imports it, and the lint, type and prose gates skip it.
- Pinning: `vendor/tarlatan/VENDORED.json`, checked by
  `test/docs/vendored.test.ts`. An agent working in a supervised worktree
  could edit the copy; the pin makes that fail the check.
- Leaving it: when tarlatan tags 1.0, replace the vendored copy with that
  release (or the install method tarlatan documents then), delete
  `vendor/tarlatan/` with its manifest, drop its test entry, and record
  the change here. Upgrades before then: copy the new tag the same way and read its
  `CHANGELOG.md` for state-format changes first.
- License: MIT.

## Considered and declined

| Candidate | License | Why declined | Reopen if |
| --- | --- | --- | --- |
| Chadwick (libchadwick) | GPL-2.0-or-later | Linking or translating it would make this project GPL. Its ideas are in `docs/prior-art.md`, and `cwevent` runs only as an external program in differential tests. | The project chooses a GPL license. |
| boxball-rs (droher) | None | No permission to copy; ideas only. | It gains a license. |
| scorekeepr (npm) | None | No license, inactive since 2024. | Never likely. |
| retrosheet (Rust crate) | Not checked | Parser only, last released 2019. | Never likely. |
| full-count | MIT | A mutable-state terminal scorer that does not fit a history-first core. | Never likely. |
