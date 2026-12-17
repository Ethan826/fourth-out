# T07b: the handoff file

Task kind: an input boundary. Spec: sections 5.6 and 11.3 of
`docs/plans/2026-12-13-event-model-design.md`, and claims H1, H2 and L11. Where a
ruling below differs from the design, the ruling wins. It follows T07a.

## Task

Write a game's ledger as a plain-text file and read it back, in
`src/format/handoff/`. `encodeLedger` gives the text, and `decodeLedger` gives the
entries or one refusal. Storage and the fold are not here.

```text
{"format":"fourth-out","version":1}
{"act":{"_tag":"setup","game":"...","setup":{...}},"id":{"counter":1,"device":"A"},"parents":[]}
{"act":{"_tag":"record","anchor":{"counter":1,"device":"A"},"events":[...]},"id":{"counter":2,"device":"A"},"parents":[{"counter":1,"device":"A"}]}
{"entries":2}
```

## What changes in the approved design

The owner approved all four on 2026-12-17.

1. **JSON, one entry a line**, replaces section 11.3's notation, which was built
   on Retrosheet's. The codec then does without a Retrosheet parser and a table of
   extensions.
2. **The last line counts the entries**, so a file that lost its end is refused.
3. **A line must be exactly what this program writes** (ruling 3).
4. **Three changes that mail and text editors make are allowed** (ruling 4).

## The property to build to

**One way in.** `decodeLedger` is the only reader. It accepts a text exactly when
`encodeLedger` could have written it, apart from the three changes of ruling 4.
Every other text is refused, with the line where that is known. Nothing is
repaired, skipped or guessed.

## Input domain

Any string. Most are files this program wrote, whole or damaged; some come from a
newer version, and some are not ours. `encodeLedger` takes a nonempty list of
`GameEntry` values. They need not fold, since the fold is the caller's next step.

## Rulings

1. **JSON Lines** (jsonlines.org): UTF-8 text with one JSON value a line. Each
   entry line is the strict encoding of a `GameEntry`, which Domain already gives.
2. **The text of a line** follows the JSON Canonicalization Scheme (RFC 8785):
   keys sorted, no spaces, and numbers and strings as `JSON.stringify` writes them.
   So the order in which a schema lists its fields does not matter to a file. One
   departure: half of a surrogate pair is written as its escape and kept, where the
   RFC stops, because a name is kept as it was written.
3. **Exact lines.** A line is accepted only if encoding what it decodes to gives
   the same line. That refuses a repeated key, which `JSON.parse` would silently
   drop, and spaces, `2.0`, `2e0`, needless escapes and unsorted keys.
4. **Owner (2026-12-17): what may differ.** A line may end in CRLF, the last
   line may have no end, and the text may begin with a byte-order mark. Mail and
   text editors make these changes, and none can touch an entry, because JSON
   escapes those characters inside a string. Any mix of CRLF and LF is allowed.
5. **`encodeLedger`** writes the entries in the order given, repeats included,
   ends each line with LF, and puts `{"entries":n}` last. For a value the strict
   encoder refuses it gives `EntryNotEncodable { index, reason }` for the first such
   entry, counted from 0, with the schema's message. Program will pass the `entries`
   of a folded game.
6. **Negative zero.** The schemas take `-0` where they take `0`, and JSON writes
   both as `0`. A file never holds `-0`, since ruling 3 refuses it. A value with
   `-0` comes only from code, and decodes back as `0`; the round trip is promised
   for values without it. One fixed test shows this.
7. **The header** is the first line, read before anything else, with any byte-order
   mark removed. It is parsed as JSON. When it is an object whose `format` is
   `fourth-out` and whose `version` is a safe integer above 1, the file is
   `NewerFormatVersion { found, supported: 1 }`, whatever else that line or the
   file holds; a newer version may write its header otherwise. When it is exactly
   `{"format":"fourth-out","version":1}`, reading goes on. Anything else on the
   first line, an empty text included, is `NotHandoffFile`.
8. **The end** is read next. The last line counts only when it is exactly
   `{"entries":n}` with `n` written as `JSON.stringify` writes a safe integer of 0
   or more. With no such last line, the file is
   `HandoffIncomplete { stated: none, found }`, and with another number than the
   entry lines, `HandoffIncomplete { stated: some(n), found }`. `found` counts the
   lines between the header and that last line, or, without one, every line after
   the header. Whitespace, `2.0`, `-1`, an extra key and a key written twice all
   leave `stated` none.
9. **The entries** come last, in order. The first bad one is
   `HandoffLineRefused { line, problem, reason }`, `line` counted from 1 as a text
   editor counts, the header being line 1. `problem` is a `HandoffProblem`, a
   `Schema.Enum` in Domain: broken JSON, some other JSON value, or an entry
   written another way. `reason` is the schema's message for some other JSON
   value, and none for the rest. A blank line, and a lone CR, are broken JSON.
10. **What the count settles.** A list with an entry left out or written twice,
    and a matching count, is a list `encodeLedger` could write, so it decodes; the
    fold judges it. A file that lost or repeated a line and kept its old count is
    `HandoffIncomplete`.
11. **No entries** is `HandoffEmpty` when the count says 0. `encodeLedger` never
    writes it.
12. **Two parents** decode and encode in the order given (claim L11). The fold
    refuses them.
13. **JSON** is parsed and written through Effect's schemas, such as
    `Schema.fromJsonString`, in one module. The lint forbids `JSON` itself.
14. **The layer.** Format imports Domain only. Its refusals are tagged errors in
    Format.

## Must be refused, by layer

- Text: empty; a lone CR anywhere; a blank line anywhere; a byte-order mark after
  the first character outside a string, which is broken JSON; text after the last
  line; two headers; two last lines.
- Shape: a cut at every character of a small file, except just before its final
  LF; a line left out or written twice with the old count; a repeated, unknown or
  missing key, nested ones included, each with its `problem`; a key `__proto__`;
  spaces; `2.0`; `2e0`; `-0`; a counter past the largest safe integer; an unknown
  event kind; an array for an object.
- Header: another format; version 0, 1.5, `"1"`, `1e0` and none; version 1 with a
  space or an extra key. Version 2 is `NewerFormatVersion` even with a broken body,
  a broken last line, an extra key in the header, or its keys in another order.

## Must be accepted

- CRLF throughout, CRLF in one line, no final line end, a byte-order mark, and all
  three at once, each giving the same entries as the plain file.
- A name and a comment with a quotation mark, a backslash, a line break, CR, U+2028,
  U+FEFF, an emoji, half of a surrogate pair, and text that looks like a last line.
- A ledger that does not fold, one with a repeated entry, and one with two parents.

## Tests

- Round trip (H1, P12). Decoding what was encoded gives the same list, entry for
  entry and in order. Retracted entries and superseded versions stay in it. Two generators:
  schema-valid entries for the codec alone, and two-device games written through
  the decide functions, whose decoded ledger also folds and replays to the same
  rows, the count of an open plate appearance included. Show that the generators
  reach every event kind, every act, both kinds of replacement, and the three kinds
  of lineup.
- Every value (P20). From a base ledger per event kind, the entry and the setup,
  make each one-field variation in turn: each value of each vocabulary, a present
  and an absent optional field, and each branch of a union, nested fields included.
  Build the list from the schemas and assert how many it holds, so that a new field
  or value is covered or fails. Each comes back exactly. Keep H1's pair: after one
  prefix and `pitch unknown`, an intentional walk and a signaled one.
- Version 1, fixed. One file written out by hand in the test holds every act, every
  event kind and both kinds of replacement, with keys in an order that differs
  from the schemas' somewhere. Encoding its ledger gives that text byte for byte,
  and decoding the text gives the ledger. A second test lists version 1's
  vocabularies and the keys of each object, so that adding one shows.
- Worked examples through the text. Section 13.3, with the assertions of
  `receive.test.ts` and decoded text passed to both calls to `receive`. Section 13.9's P
  and Q, which differ only in `order`, score 1-0 and 0-0 after the trip. Section
  13.11: B decodes A's text, retracts `2@A`, and replay gives the exact
  `AssertedBatterMismatch`. L11: an entry with two distinct parents keeps them in
  order, and the fold of the decoded ledger gives `MultipleParents` and `Fork`.
- Refusals. One test for each, with every field. For each neighboring pair of
  rulings 7 to 9 that one text can break, the earlier wins. Two bad entry lines:
  the first is reported, with its line number. A nested unknown key reports some
  other JSON value with the schema's reason, so dropping the key would fail.
- Damage, as a property. Delete, repeat, swap or change one character of a
  generated file. Each result is refused, or is one of ruling 4's changes, or
  decodes to entries whose encoding is that text after ruling 4's changes are
  undone. Fixed controls show each way: a CRLF edit accepted, and a change of one
  letter in a comment accepted as another file.
- Scale. A file of 5,000 entries encodes and decodes to the same list, in order,
  with no stack overflow.

Before the handoff, break the code in eight ways, one at a time, and record the
test that fails. Each must fail on the assertion meant for it, with a text that
reaches that stage: the exact check left out, shown by an entry spelled another
way under a right count; the count ignored, shown by good entries under a wrong
count; the body read before the version, shown by a version 2 header over a broken
body and last line; keys in schema order; a blank line skipped, with the count
counting it; CRLF refused, in a file that mixes CRLF and LF; line numbers from 0;
an unknown key dropped. Restore the code each time.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code`,
  `decision-core-architecture` and `exact-and-total` if it is there.
- Run `bun run check` and `bun run test` directly, exactly as written. This target
  has no `tl-test`, whatever the brief says.
- Add files under `src/format/handoff` and `test/format`. Put `HandoffProblem` in
  `src/domain`, and register it in the lint and the vocabulary inventory. Support
  files may be added to `test/support`. In `test/docs/tsdoc.test.ts` and
  `test/docs/tsdoc-properties.test.ts` change only the minimums and their comments.
- TSDoc on every export and on every property, with the design section it
  implements. Never cite a ruling of this task by number in the code.
- New files stay under 250 lines and new lines under 80 columns. No dependency,
  `throw`, cast, non-null assertion or lint comment.
- No test with the five-second limit takes more than one second in a run of the
  whole suite. Report the slowest new ones, read from a run
  with `--reporter=json`. The coordinator measures again.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Out of scope

Sending or saving a file, compression, a checksum against a deliberate edit, the
Retrosheet formats, and reading any version but 1.

## Task review

Codex reviewed this task on 2026-12-17 (`mxs5hlyx-wuzxaz`), with twelve findings,
all accepted. F1 and F3 corrected the lists against the rule of one way in. F2
added ruling 6. F4 made rulings 5, 7, 8 and 9 exact. F5 to F10 strengthened the
tests, F11 allowed the property minimum, and F12 named the JSON route the lint
allows. The coordinator settled F2 and F4 without the owner: neither changes what
a scorer can write or read, and a newer version still wins.

## Done when

- Every item of the two lists and every test above is a passing test, and the
  eight broken versions each failed the one meant for it.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`,
  and tries damaged files of its own.
- The handoff lists every departure from this task and why.
