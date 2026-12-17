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
5. **`encodeLedger`** writes the entries in the order given, ends each line with
   LF, and gives `EntryNotEncodable { entry }` for a value the strict encoder
   refuses. Program will pass the `entries` of a folded game.
6. **The header** is read before anything else. Its `format` and `version` are read
   first, so a newer file is `NewerFormatVersion { found, supported }` whatever
   else it holds. A first line that is no such header is `NotHandoffFile`. For
   version 1 the line must then be exact.
7. **The end** is read next. With no last line of the form `{"entries":n}`, the
   file is `HandoffIncomplete { stated: none, found }`, and with another number,
   `HandoffIncomplete { stated, found }`. `found` counts the lines between the
   header and the last line; with no such last line, it counts every line after the
   header.
8. **The entries** come last. The first bad line is
   `HandoffLineRefused { line, problem, reason }`, with lines counted from 1.
   `problem` is a `HandoffProblem`, a `Schema.Enum` in Domain: broken JSON, some
   other JSON value, or an entry written another way. `reason` is the schema's
   message for some other JSON value, and none for the rest. A blank line is broken
   JSON.
9. **No entries** is `HandoffIncomplete` with `found` 0 when the count says
   otherwise, and `HandoffEmpty` when it says 0.
10. **Two parents** decode and encode (claim L11). The fold refuses them.
11. **The layer.** Format imports Domain only. Its refusals are tagged errors in
    Format.

## Must be refused, by layer

- Text: empty; a byte-order mark inside; a lone CR; a blank line anywhere; text
  after the last line; two headers; two last lines.
- Shape: cut at every character of a small file; a missing line; a repeated line;
  a repeated, unknown or missing key; a key `__proto__`; spaces; `2.0`; `2e0`; a
  counter past the largest safe integer; an unknown event kind; an array for an
  object.
- Header: another format; version 0, 1.5, `"1"` and none; version 2 with a body
  this version cannot read.

## Must be accepted

- CRLF throughout, CRLF in one line, no final line end, a byte-order mark, and all
  three at once, each giving the same entries as the plain file.
- A name and a comment with a quotation mark, a backslash, a line break, CR, U+2028,
  an emoji, half of a surrogate pair, and text that looks like a last line.
- A ledger that does not fold, and one with two parents.

## Tests

- Round trip (H1, P12). Decoding what was encoded gives the same list, for
  generated ledgers with every event kind, every field, setup corrections,
  retracted and superseded entries, and the three kinds of lineup. The decoded
  ledger folds and replays to the same rows, the count of an open plate appearance
  included.
- Every value (P20). For each field of each event kind, of the entry and of the
  setup, and each value of its vocabulary, a ledger with that value comes back. List
  the values from the schemas, so that a new one is covered or fails. An exact round
  trip means that no two ledgers share a text.
- Fixed files. One file, written out in the test, holds every act and every
  event kind. Encoding its ledger gives that text, byte for byte. This is what shows
  that a later change has broken version 1.
- Section 13.3 across two devices through the text: A's text, B's `receive`, two
  entries, B's text, and A's `receive`. Then 13.1, 13.9's plays with an order, and
  13.11.
- One test for each refusal with every field, and one for each neighboring pair of
  rulings 6 to 8 that one text can break.
- Damage, as a property. Delete, repeat, swap or change one character of a
  generated file. The result is refused, or is a change ruling 4 allows, or decodes
  to entries whose own encoding is that text.

Before the handoff, break the code in eight ways, one at a time, and record the
test that fails: the exact check left out; the count ignored; the body read before
the version; keys in schema order; a blank line skipped; CRLF refused; line numbers
from 0; an unknown key dropped. Restore the code each time.

## Rules

- Follow AGENTS.md. Load the skills `effect-v4`, `readable-functional-code`,
  `decision-core-architecture` and `exact-and-total` if it is there.
- Run `bun run check` and `bun run test` directly, exactly as written. This target
  has no `tl-test`, whatever the brief says.
- Add files under `src/format/handoff` and `test/format`. Put `HandoffProblem` in
  `src/domain`, and register it in the lint and the vocabulary inventory. Support
  files may be added to `test/support`. In `test/docs/tsdoc.test.ts` change the
  minimums and their comment.
- TSDoc on every export and on every property, with the design section it
  implements. Never cite a ruling of this task by number in the code.
- New files stay under 250 lines and new lines under 80 columns. No dependency,
  `throw`, cast, non-null assertion or lint comment. `JSON.parse` is called in one
  place, through Effect.
- No test with the five-second limit takes more than one second alone. A file of
  5,000 entries encodes and decodes with no stack overflow.
- Edit nothing under `docs/`. The coordinator corrects the design.

## Out of scope

Sending or saving a file, compression, a checksum against a deliberate edit, the
Retrosheet formats, and reading any version but 1.

## Done when

- Every item of the two lists and every row above is a passing test, and the eight
  broken versions each failed one.
- `bun run check` and `bun run test` pass. The coordinator runs `bun run engine`,
  and tries damaged files of its own.
- The handoff lists every departure from this task and why.
