#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."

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

audit --root . --min-files 108 \
  --expect-file src/domain/state.ts \
  --expect-file src/features/forces.ts \
  --expect-file src/format/retrosheet/index.ts \
  --expect-file src/runtime/disk-saves.ts || fail 'source audit failed'

printf '%s\n' 'recursion: PASS (both controls and src)'
