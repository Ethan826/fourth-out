# T01b: finish the core event model design, within a bounded domain

Task kind: docs (a design document) and domain logic. Record each
review's client, scope and position, and each finding's disposition,
in the session record, as `docs/plans/2026-12-13-T01-session-record.md`
does for T01.

## Task

Session T01 (`mxmaxmzf-ebyy93`) wrote the design in
`docs/plans/2026-12-13-event-model-design.md` and closed unconverged on
2026-12-13 (owner's ruling R33). Its last gate review found one
structural defect, and four minor findings were overruled into
`docs/backlog.md`. This task fixes those five and nothing else, then
holds the design to the bounded domain below so that the session can
converge.

Read the original task, `docs/plans/2026-12-13-event-model-design-task.md`,
with its rulings: its owner rulings 1 to 12 and coordinator rulings C1
to C7 still hold, as do the session rulings of T01 that the design
already follows. Where this task and the design disagree, this task
wins.

## The fixes

1. **The asserted batter** (gate review `mxmf6hdd-e0f2bq`, F1). The batter
   a raw line names is a fact the scorer asserted, and the batter replay
   expects is derived. Store the asserted batter on the batter play in
   the ledger and the handoff. The step compares it with the derived
   batter, and a mismatch is a named inconsistency flagged at that event
   under owner ruling 10. Show it with the example from the review:
   record D1's strikeout, commit D2's strikeout from a raw line, then
   retract D1's entry.
2. **N1 to N4** of review `mxmf0wzm-frww07`, verbatim in `docs/backlog.md`,
   "Overruled in T01, for the implementation tranches". For N1, follow
   the coordinator's proposal there: outcomes the importer must work out
   to order a third-out play are stored as stated facts marked as coming
   from import, so a later contradicting correction is flagged.

When the fixes are in, remove N1 to N4 from that backlog section in the
handoff report (the coordinator edits the backlog; the implementer does
not).

## The bounded domain (owner, 2026-12-13)

The design must be right for these situations and no others:

- game setup with the three kinds of lineup (no DH, separate DH, the
  starting pitcher as DH), and substitutions with their transitions;
- pitches, including `U`, `V` and the no-pitch intentional walk, and the
  count derived from them;
- the between-pitch runner events the design already lists;
- the batter plays and dead-ball awards in the design's section 7.7
  table, and the third-out rules with the `order` and touch facts;
- the extra-inning runner, regulation endings, and early official
  endings with the three named refusals for suspended games;
- the scorer's acts: record, correct, retract, insert at entry
  boundaries (owner's ruling R31), and undo;
- the fold, replay's stop at the first refused event, and fork and
  conflict detection under the baton;
- the boundary between Format and Features for import and export, as
  contracts; the grammars themselves belong to later tasks.

A situation outside this list is not a defect of this design. A
reviewer who finds one reports it as a Later-work item with severity
minor. The coordinator records it in `docs/backlog.md`, and it gets no
correction round (owner's ruling R33). Examples: interference and
obstruction awards beyond the 7.7 table, appeals, batting out of turn,
scoring credit, and the exact Retrosheet token mapping.

A defect inside the domain is in scope at any severity: a rule the
design states wrongly, a contradiction between sections, a type that
cannot be built, or a layer edge the lint table forbids.

## Rules

- Edit only `docs/plans/2026-12-13-event-model-design.md`.
- Change nothing outside the fixes above, except where a fix forces it;
  name every such change in the handoff.
- `bun run check` and `bun run test` must pass, exactly as written.
- American English; no emoji; the prose gate must report no blocking
  finding.

## Done when

- The five fixes are in, with the F1 example traced.
- Section 16 lists the open questions for the owner, and section 15
  holds the Later-work items, including those this session's reviewers
  report.
- `bun run check` and `bun run test` pass.
