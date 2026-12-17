import { expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import {
  decodeGameEntry, encodeGameEntry,
} from "../../src/domain/game-ledger.ts"
import { HandoffProblem } from "../../src/domain/handoff-problem.ts"
import {
  EntryNotEncodable, HandoffEmpty, HandoffIncomplete, HandoffLineRefused,
  NewerFormatVersion, NotHandoffFile,
} from "../../src/format/handoff/errors.ts"
import { decodeLedger, encodeLedger } from "../../src/format/handoff/index.ts"
import { handoffText, note } from "../support/handoff.ts"

const header = '{"format":"fourth-out","version":1}'
const trailer = '{"entries":1}'
const entry = note("saved")
const file = handoffText([entry])
const [, body = ""] = file.split("\n")
const single = (line: string) => [header, line, trailer, ""].join("\n")
const singleWithEnd = (end: string, ending = "\n") =>
  `${header}\n${body}\n${end}${ending}`

const observed = body.replace('"_tag":"comment","text":"saved"',
  '"_tag":"observedCount","balls":0,"strikes":0')

const incomplete = (found: number, stated?: number) =>
  Result.fail(new HandoffIncomplete({
    stated: Option.fromNullishOr(stated), found,
  }))

const lineRefused = (
  lineNumber: number, problem: HandoffProblem, reason = Option.none<string>(),
) => Result.fail(new HandoffLineRefused({ lineNumber, problem, reason }))

it.each([
  ["empty text", ""],
  ["blank header", `\n${file}`],
  ["a different format", '{"format":"another","version":1}'],
  ["version zero", '{"format":"fourth-out","version":0}'],
  ["a fraction", '{"format":"fourth-out","version":1.5}'],
  ["a string version", '{"format":"fourth-out","version":"1"}'],
  ["an exponent", '{"format":"fourth-out","version":1e0}'],
  ["no version", '{"format":"fourth-out"}'],
  ["an unsafe version", '{"format":"fourth-out","version":9007199254740992}'],
  ["a header with spaces", '{"format": "fourth-out","version":1}'],
  ["an extra header field", '{"extra":0,"format":"fourth-out","version":1}'],
  ["a lone CR", "\r"],
  ["a double BOM", `\uFEFF\uFEFF${file}`],
  ["broken header, count and entry", "invalid\n{\nend"],
])("refuses %s as a handoff header", (_label, text) => {
  expect(decodeLedger(text)).toEqual(Result.fail(new NotHandoffFile()))
})

it.each([
  '{"format":"fourth-out","version":2}',
  '{"version":2, "format":"fourth-out"}',
  '{"extra":[],"version":2,"format":"fourth-out"}',
  '{"format":"fourth-out","version":2e0}',
])("reports a newer version before broken body and trailer: %s", (first) => {
  expect(decodeLedger(`${first}\n{\nend`)).toEqual(Result.fail(
    new NewerFormatVersion({ found: 2, supported: 1 }),
  ))
})

it.each([
  ["no trailer", `${header}\n${body}\n`, 1],
  ["only a header", header, 0],
  ["text after the trailer", `${file}text\n`, 3],
  ["a final blank", `${file}\n`, 3],
  ["an extra trailer key", singleWithEnd('{"entries":1,"extra":0}'), 2],
  ["a repeated trailer key", singleWithEnd('{"entries":1,"entries":1}'), 2],
  ["a space", singleWithEnd('{"entries": 1}'), 2],
  ["a decimal", singleWithEnd('{"entries":1.0}'), 2],
  ["an exponent", singleWithEnd('{"entries":1e0}'), 2],
  ["a negative count", singleWithEnd('{"entries":-1}'), 2],
  ["a negative zero count", singleWithEnd('{"entries":-0}'), 2],
  ["an unsafe count", singleWithEnd('{"entries":9007199254740992}'), 2],
  ["a trailer followed by lone CR", singleWithEnd(`${trailer}\r`, ""), 2],
  ["a misplaced BOM", singleWithEnd(`\uFEFF${trailer}`), 2],
  ["a bad entry and trailer", `${header}\n{\nend\n`, 2],
] satisfies ReadonlyArray<readonly [string, string, number]>)(
  "counts all lines after the header for %s", (_label, text, found) => {
    expect(decodeLedger(text)).toEqual(incomplete(found))
  },
)

it.each([
  ["a missing entry", [header, trailer, ""].join("\n"), 0],
  ["a repeated entry", [header, body, body, trailer, ""].join("\n"), 2],
  ["a second header", [header, header, body, trailer, ""].join("\n"), 2],
  ["two trailers", `${file}${trailer}\n`, 2],
  ["a malformed entry", `${header}\n{\n{"entries":2}\n`, 1, 2],
] satisfies ReadonlyArray<readonly [string, string, number, number?]>)(
  "reports the wrong count for %s before reading entries",
  (_label, text, found, stated = 1) => {
    expect(decodeLedger(text)).toEqual(incomplete(found, stated))
  },
)

it("refuses an exact empty handoff", () => {
  expect(decodeLedger(`${header}\n{"entries":0}\n`))
    .toEqual(Result.fail(new HandoffEmpty()))
})

it.each([
  ["broken JSON", "{"],
  ["a counted blank line", ""],
  ["a whitespace-only line", " "],
  ["a lone CR", "\r "],
  ["a lone CR before an entry", `\r${body}`],
  ["a lone CR in an entry", body.replace("saved", "sa\rved")],
  ["a lone CR before a CRLF", `${body}\r\r`],
  ["a misplaced BOM", `\uFEFF${body}`],
])("reports broken JSON for %s under the right count", (_label, line) => {
  expect(decodeLedger(single(line))).toEqual(lineRefused(
    2, HandoffProblem.enums.BrokenJson,
  ))
})

it.each([
  ["space", body.replace(',"id"', ', "id"')],
  ["decimal", body.replace('"counter":2', '"counter":2.0')],
  ["exponent", body.replace('"counter":2', '"counter":2e0')],
  ["needless escape", body.replace("saved", "\\u0073aved")],
  ["negative zero", observed.replace('"balls":0', '"balls":-0')],
  ["unsorted keys", body.replace('"counter":2,"device":"A"',
    '"device":"A","counter":2')],
  ["repeated outer key", body.replace('"parents":', '"parents":[],"parents":')],
  ["repeated nested key", body.replace('"counter":2',
    '"counter":3,"counter":2')],
])("reports noncanonical spelling for %s", (_label, line) => {
  expect(decodeLedger(single(line))).toEqual(lineRefused(
    2, HandoffProblem.enums.NoncanonicalEntry,
  ))
})

it.each([
  ["another JSON value", "null"],
  ["an array for an object", "[]"],
  ["an unknown outer key", body.replace('"parents"', '"extra":0,"parents"')],
  ["an unknown nested key", body.replace('"counter":2',
    '"counter":2,"extra":true')],
  ["the prototype key", body.replace('"counter":2',
    '"__proto__":{},"counter":2')],
  ["a missing outer key", body.replace(/,"parents":.*/u, "}")],
  ["a missing nested key", body.replace(',"text":"saved"', "")],
  ["an unsafe counter", body.replace('"counter":2',
    '"counter":9007199254740992')],
  ["an unknown event kind", body.replace('"comment"', '"unrecognized"')],
  ["a second header", header],
  ["a second trailer", trailer],
])("reports the exact schema reason for %s", (_label, line) => {
  const value: unknown = JSON.parse(line)
  const shape = decodeGameEntry(value)
  if (Result.isSuccess(shape)) return expect.unreachable(line)
  expect(decodeLedger(single(line))).toEqual(lineRefused(
    2, HandoffProblem.enums.InvalidEntry, Option.some(shape.failure.message),
  ))
})

const twoBadEntries = [header, body, "{", "[]", '{"entries":3}', ""].join("\n")

it("reports the first bad entry by its physical line", () => {
  expect(decodeLedger(twoBadEntries)).toEqual(lineRefused(
    3, HandoffProblem.enums.BrokenJson,
  ))
})

it("exposes the first bad entry's lineNumber as 3", () => {
  const decoded = decodeLedger(twoBadEntries)
  if (Result.isSuccess(decoded)) return expect.unreachable("expected refusal")
  const refusal = decoded.failure
  if (!Predicate.isTagged(refusal, "HandoffLineRefused")) {
    return expect.unreachable("expected an entry line refusal")
  }
  expect(refusal.lineNumber).toBe(3)
})

it("reports a counted blank between two good entries", () => {
  const text = [header, body, "", body, '{"entries":3}', ""].join("\n")
  expect(decodeLedger(text)).toEqual(lineRefused(
    3, HandoffProblem.enums.BrokenJson,
  ))
})

it("reports the first unencodable entry's index and schema reason", () => {
  const invalid = { ...entry, parents: [entry.id, entry.id] }
  const shape = encodeGameEntry(invalid)
  if (Result.isSuccess(shape)) return expect.unreachable("repeated parent")
  expect(encodeLedger([entry, invalid, invalid])).toEqual(Result.fail(
    new EntryNotEncodable({ index: 1, reason: shape.failure.message }),
  ))
})
