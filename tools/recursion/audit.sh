#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."

mode=${1-all}
case "$mode:$#" in
  all:0|all:1|core:1) ;;
  *)
    printf 'recursion: FAIL: expected mode all or core, got %s\n' "$*" >&2
    exit 1
    ;;
esac

temporary=$(mktemp -d "${TMPDIR:-/tmp}/fourth-out-recursion.XXXXXXXX")
trap 'rm -rf "$temporary"' EXIT
trap 'exit 1' HUP INT TERM
approvals="$temporary/approvals.json"
report="$temporary/report.json"
printf '%s\n' '{"schemaVersion":1,"boundedRecursions":[]}' > "$approvals"

audit() {
  bun .claude/skills/effect-v4/lint/recursion.audit.js \
    --source-root src --approvals "$approvals" "$@" > "$report"
}

stage_core() {
  # The auditor requires a real src directory and resolves types with ESLint.
  mkdir -p "$source_project/src"
  cp -RP src/domain src/features src/format "$source_project/src/"
  cp eslint.layers.json tsconfig.json package.json "$source_project/"
  ln -s "$PWD/node_modules" "$source_project/node_modules"
  ln -s "$PWD/.claude/skills/effect-v4/lint" "$source_project/recursion-rules"
  sed 's|"\./\.claude/skills/effect-v4/lint/eslint\.rules\.js"|"./recursion-rules/eslint.rules.js"|' \
    eslint.config.js > "$source_project/eslint.config.js"
}

fail() {
  printf 'recursion: FAIL: %s\n' "$1" >&2
  bun -e '
    const report = await Bun.stdin.json()
    const files = report.files
      .filter(({ diagnostics }) => diagnostics.length > 0)
      .map(({ file, diagnostics }) => ({ file, diagnostics }))
    console.error(JSON.stringify({ findings: report.findings, files }, null, 2))
  ' < "$report"
  exit 1
}

# Require the recursion diagnostic itself so broken inputs cannot pass.
status=0
audit --root lint-fixtures/recursion/non-tail --min-files 1 \
  --expect-file src/domain/known.ts || status=$?
if [ "$status" -ne 1 ]; then
  fail "non-tail fixture exited $status, expected 1"
fi
if ! bun -e '
  const report = await Bun.stdin.json()
  const found = report.files.some(({ diagnostics }) =>
    diagnostics.some(({ category }) => category === "unapproved-scc"))
  process.exitCode = found ? 0 : 1
' < "$report"; then
  fail 'non-tail fixture did not report unapproved-scc'
fi

audit --root lint-fixtures/recursion/clean --min-files 1 \
  --expect-file src/domain/known.ts || fail 'clean fixture failed'

case "$mode" in
  all)
    source_project=.
    set -- --min-files 176 --expect-file src/runtime/disk-saves.ts
    ;;
  core)
    source_project="$temporary/core"
    stage_core
    set -- --min-files 159
    ;;
esac

audit --root "$source_project" \
  --expect-file src/domain/state.ts \
  --expect-file src/features/forces.ts \
  --expect-file src/format/retrosheet/index.ts \
  "$@" || fail 'source audit failed'

printf 'recursion: PASS (both controls and %s source)\n' "$mode"
