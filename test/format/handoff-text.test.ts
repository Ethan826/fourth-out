import { expect, it } from "@effect/vitest"
import { Arbitrary, Equal, Result, Schema } from "effect"
import { Team } from "../../src/domain/game.ts"
import { Counter } from "../../src/domain/ledger.ts"
import { decodeLedger } from "../../src/format/handoff/index.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { setupEntry, recordEntry } from "../support/encoded.ts"
import { handoff, handoffText, note, readEntry } from "../support/handoff.ts"
import { lineupSetup } from "../support/substitutions.ts"
import { observed } from "../support/plays.ts"

const ledger = [note("saved"), note("finished", 3)]
const text = handoffText(ledger)
const bom = "\uFEFF"
const allCrlf = (source: string) => source.replaceAll("\n", "\r\n")
const mixed = (source: string) => source.replace(/^(.*\n.*)\n/u, "$1\r\n")
const noEnd = (source: string) => source.slice(0, -1)

it.each([
  ["CRLF throughout", allCrlf(text)],
  ["mixed CRLF and LF", mixed(text)],
  ["no final line end", noEnd(text)],
  ["a leading BOM", bom + text],
  ["all three mail and editor changes", bom + allCrlf(noEnd(text))],
  ["CRLF on the final line", `${noEnd(text)}\r\n`],
])("accepts %s", (_label, input) => {
  expect(decodeLedger(input)).toEqual(Result.succeed(ledger))
})

it("preserves special characters in names and comments", () => {
  const sample = '"\\\n\r\u2028\uFEFF\u{1f600}\ud800{"entries":73}'
  const setup = lineupSetup("none")
  const visitors = Team.enums.VisitingTeam
  const root = readEntry(setupEntry("1@A", {
    ...setup,
    teams: {
      ...setup.teams, [visitors]: { ...setup.teams[visitors], name: sample },
    },
  }))
  const entries = [root, note(sample)]
  const file = handoffText(entries)
  expect(file.split("\n")).toHaveLength(5)
  expect(file).toContain("\\ud800")
  expect(decodeLedger(file)).toEqual(Result.succeed(entries))
})

it("preserves omitted and repeated entries when the count matches", () => {
  expect(Result.isFailure(foldLedger(ledger))).toBe(true)
  expect(handoff(ledger)).toEqual(ledger)
  expect(handoff([note("finished", 3)])).toEqual([note("finished", 3)])
  expect(handoff([...ledger, ledger[0] ?? expect.unreachable()]))
    .toEqual([...ledger, ledger[0]])
})

it("writes negative zero as zero and reads it back as positive zero", () => {
  const atZero = (zero: number) =>
    readEntry(recordEntry("2@A", "1@A", "1@A", observed(zero, zero)))
  const negative = atZero(-0)
  const positive = atZero(0)
  expect(negative).not.toEqual(positive)
  expect(handoffText([negative])).toBe(handoffText([positive]))
  expect(handoff([negative])).toEqual([positive])
})

it("refuses each proper prefix except the cut before the final LF", () => {
  for (let cut = 0; cut < text.length - 1; cut += 1) {
    expect(Result.isFailure(decodeLedger(text.slice(0, cut))),
      `cut at ${String(cut)}`).toBe(true)
  }
  expect(decodeLedger(noEnd(text))).toEqual(Result.succeed(ledger))
})

const normalize = (input: string) => {
  const lines = input.replace(/^\uFEFF/u, "").replaceAll("\r\n", "\n")
  return lines.endsWith("\n") ? lines : lines + "\n"
}

const edit = (input: string, index: number, change: string) =>
  input.slice(0, index) + change + input.slice(index + 1)

const damage = (input: string, seed: number, replacement: string) => {
  const index = seed % input.length
  const current = input.charAt(index)
  const next = input.charAt(index + 1)
  const swap = input.slice(0, index) + next + current + input.slice(index + 2)
  return [edit(input, index, ""), edit(input, index, current.repeat(2)),
    swap, edit(input, index, replacement)]
}

const seed = Arbitrary.schema(Schema.Int.check(Schema.isBetween({
  minimum: 0, maximum: 100_000,
})))

it.prop("single-character damage is refused or exactly re-encodable",
  [Arbitrary.schema(Schema.String), seed, Arbitrary.schema(Schema.String)],
  ([comment, draw, character]) => {
    const original = handoffText([note(comment), note("another", 3)])
    for (const changed of damage(original, draw, character.charAt(0) || "x")) {
      const result = decodeLedger(changed)
      if (Result.isSuccess(result)) {
        expect(handoffText(result.success)).toBe(normalize(changed))
      }
    }
  },
  { arbitrary: { runs: 70 } },
)

it("accepts a one-character CRLF edit and a changed comment as another file",
  () => {
    expect(decodeLedger(mixed(text))).toEqual(Result.succeed(ledger))
    const changed = text.replace("saved", "paved")
    const entries = [note("paved"), note("finished", 3)]
    expect(decodeLedger(changed)).toEqual(Result.succeed(entries))
    expect(handoffText(entries)).toBe(changed)
  },
)

it("round-trips 5,000 ordered entries", () => {
  const base = note("at scale")
  const entries = Array.from({ length: 5_000 }, (_, index) => ({
    ...base, id: { ...base.id, counter: Counter.make(base.id.counter + index) },
  }))
  expect(Equal.equals(handoff(entries), entries)).toBe(true)
})
