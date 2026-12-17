# Prose gate

`bun run prose` runs `tell_lint.py` over the repository's Markdown and fails on any blocking finding. `bun run check` includes it. `check.sh` lists what it skips and why.

`tell_lint.py` and `tell_rules.json` are copied unchanged from github.com/Ethan826/skills, path `skills/humanized-prose-review/scripts/`, at the commit named in `tools/prose/VENDORED.json`. The vendored test requires that manifest and `.claude/skills/VENDORED.json` to name the same commit. Updates come from that repository. Do not edit the copies here.

Before checking real files, `check.sh` requires `lint-fixtures/prose/must-fail.md` to fail and `lint-fixtures/prose/clean.md` to pass.

A reviewed exception for one file goes in `keep/<path with / replaced by _>.json`, with a reason on every entry, in the format the humanized-prose-review skill describes. Adding one needs the owner's approval.
