#!/bin/sh
set -eu

report_dir=$(mktemp -d "${TMPDIR:-/tmp}/fourth-out-timing.XXXXXXXX")
trap 'rm -rf "$report_dir"' 0
trap 'exit 1' HUP INT TERM

vitest_status=0
bun --bun vitest run test/domain/ test/features/ test/format/ test/lint/ \
  --no-file-parallelism --reporter=json --outputFile="$report_dir/report.json" \
  >"$report_dir/vitest.log" 2>&1 || vitest_status=$?

judge_status=0
bun tools/timing/main.ts "$report_dir/report.json" || judge_status=$?
if [ "$judge_status" -eq 2 ] ||
  { [ "$vitest_status" -ne 0 ] && [ "$judge_status" -eq 0 ]; }; then
  cat "$report_dir/vitest.log" >&2
fi
if [ "$vitest_status" -ne 0 ]; then
  exit "$vitest_status"
fi
exit "$judge_status"
