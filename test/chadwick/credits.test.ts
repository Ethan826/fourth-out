import { assert, expect, it } from "@effect/vitest"
import { Result, String as Str } from "effect"
import { RunnerOrigin } from "../../src/domain/bases.ts"
import { encodeGameEvent } from "../../src/domain/events.ts"
import { positionCodes } from "../../tools/chadwick/columns.ts"
import { auditCredits, creditPlay } from "../../tools/chadwick/credit-check.ts"
import { creditDifferences, creditsOf } from
  "../../tools/chadwick/credit-oracle.ts"
import type { Row } from "../../tools/chadwick/input.ts"
import { translate, translateLegacy } from "../../tools/chadwick/translate.ts"
import { row } from "./fixtures.ts"

const origins = RunnerOrigin.enums
const positions = (digits: string) => Array.from(digits, (digit) =>
  positionCodes[digit])
const group = (digits: string, error: string = Str.empty, throwing = false) => ({
  handlers: Array.from(Str.ReducerConcat.combineAll([digits, error]),
    (digit, index) => ({
      position: positionCodes[digit], madeError: index >= digits.length,
    })), throwingError: throwing,
})

const credited = (text: string, changes: Row) => {
  const input = row(changes)
  const counts = {}
  const translated = translate(input, text, false, counts)
  assert(Result.isSuccess(translated))
  expect(counts).toMatchObject({ creditsAgree: 1 })
  const encoded = encodeGameEvent(translated.success)
  assert(Result.isSuccess(encoded))
  expect(creditDifferences(translated.success, input)).toEqual([])
  return encoded.success
}

it("chains the first putout into the batter's fielded out", () => {
  expect(credited("64(1)3/GDP", {
    BASE1_RUN_ID: "v9", PO1_FLD_CD: "4", PO2_FLD_CD: "3",
    ASS1_FLD_CD: "6", ASS2_FLD_CD: "4", GDP_FL: "T",
  })).toMatchObject({
    fielders: positions("43"), runners: {
      [origins.First]: { credits: [group("64")] },
      [origins.Batter]: { credits: [] },
    },
  })
})

it.each([
  { text: "3(B)3(1)", fielders: "3", origin: origins.First, run: "3",
    changes: { BASE1_RUN_ID: "v9", PO1_FLD_CD: "3", PO2_FLD_CD: "3" } },
  { text: "3(B)25(3)", fielders: "3", origin: origins.Third, run: "325",
    changes: { BASE3_RUN_ID: "v9", PO1_FLD_CD: "3", PO2_FLD_CD: "5",
      ASS1_FLD_CD: "2", ASS2_FLD_CD: "3" } },
  { text: "6(1)3", fielders: "63", origin: origins.First, run: "6",
    changes: { BASE1_RUN_ID: "v9", PO1_FLD_CD: "6", PO2_FLD_CD: "3",
      ASS1_FLD_CD: "6" } },
])("places groups for $text", (item) => {
  expect(credited(item.text, item.changes)).toMatchObject({
    fielders: positions(item.fielders),
    runners: { [item.origin]: { credits: [group(item.run)] } },
  })
})

it("chains all three outs on a triple play", () => {
  expect(credited("5(2)4(1)3/GTP", {
    BASE1_RUN_ID: "v8", BASE2_RUN_ID: "v9", PO1_FLD_CD: "5",
    PO2_FLD_CD: "4", PO3_FLD_CD: "3", ASS1_FLD_CD: "5", ASS2_FLD_CD: "4",
  })).toMatchObject({ fielders: positions("43"), runners: {
    [origins.Second]: { credits: [group("5")] },
    [origins.First]: { credits: [group("54")] },
  } })
})

it.each(["2", "19"])("keeps the force out group for batter code %s", (code) => {
  expect(credited("36(1)/FO", {
    BAT_DEST_ID: "1", EVENT_CD: code, BASE1_RUN_ID: "v9",
    PO1_FLD_CD: "6", ASS1_FLD_CD: "3",
  })).toMatchObject({ fielders: [], runners: {
    [origins.First]: { credits: [group("36")] },
    [origins.Batter]: { credits: [] },
  } })
})

it.each([
  { text: "K", fielders: "", credits: [], putout: "2", assist: "0" },
  { text: "K23", fielders: "23", credits: [], putout: "3", assist: "2" },
  { text: "K.BX1(23)", fielders: "", credits: [group("23")],
    putout: "3", assist: "2" },
])("reads strikeout credits for $text", (item) => {
  expect(credited(item.text, { EVENT_CD: "3", PO1_FLD_CD: item.putout,
    ASS1_FLD_CD: item.assist })).toMatchObject({
    fielders: positions(item.fielders),
    runners: { [origins.Batter]: { credits: item.credits } },
  })
})

it("keeps a hit's fielder separate from the batter's later out", () => {
  expect(credited("S9.BX2(9346)", {
    EVENT_CD: "20", PO1_FLD_CD: "6", ASS1_FLD_CD: "9",
    ASS2_FLD_CD: "3", ASS3_FLD_CD: "4",
  })).toMatchObject({ fielders: positions("9"), runners: {
    [origins.Batter]: { credits: [group("9346")] },
  } })
})

it.each([
  { text: "S.1X2(64)", changes: { BAT_DEST_ID: "1", BASE1_RUN_ID: "v9",
    PO1_FLD_CD: "4", ASS1_FLD_CD: "6" }, origin: origins.First,
    groups: [group("64")] },
  { text: "S.BX1(43)", changes: { PO1_FLD_CD: "3", ASS1_FLD_CD: "4" },
    origin: origins.Batter, groups: [group("43")] },
  { text: "S7.BX3(56)(E9/TH)", changes: { PO1_FLD_CD: "6",
    ASS1_FLD_CD: "5", ERR1_FLD_CD: "9" }, origin: origins.Batter,
    groups: [group("56"), group("", "9", true)] },
])("reads the advance groups on $text", (item) => {
  expect(credited(item.text, { EVENT_CD: "20", ...item.changes }))
    .toMatchObject({ runners: { [item.origin]: { credits: item.groups } } })
})

it.each([
  { text: "OA.2X3(5E4)", code: "12", changes: { BASE2_RUN_ID: "v9",
    RUN2_DEST_ID: "3" }, origin: origins.Second, handlers: "5", error: "4" },
  { text: "CS2(2E4).1-3", code: "6", changes: { BASE1_RUN_ID: "v9",
    RUN1_CS_FL: "T", RUN1_DEST_ID: "3" }, origin: origins.First,
    handlers: "2", error: "4" },
  { text: "PO1(E1).1-2", code: "8", changes: { BASE1_RUN_ID: "v9",
    RUN1_PK_FL: "T", RUN1_DEST_ID: "2" }, origin: origins.First,
    handlers: "", error: "1" },
])("places the canceled out on the safe outcome for $text", (item) => {
  expect(credited(item.text, { EVENT_CD: item.code, ...item.changes,
    ERR1_FLD_CD: item.error, ASS1_FLD_CD: item.handlers || "0" }))
    .toMatchObject({ runners: { [item.origin]: {
      credits: [group(item.handlers, item.error)],
    } }, parts: [{ fielders: [] }] })
})

it("reads a throwing error alongside a strikeout", () => {
  expect(credited("K+E2/TH.B-1", {
    EVENT_CD: "3", BAT_DEST_ID: "1", ERR1_FLD_CD: "2",
  })).toMatchObject({ fielders: [], runners: {
    [origins.Batter]: { credits: [group("", "2", true)] },
  } })
})

it("retains a pickoff error before a separate advance error", () => {
  expect(credited("PO1(E1).1-H(E3/TH)", {
    EVENT_CD: "8", BASE1_RUN_ID: "v9", RUN1_PK_FL: "T", RUN1_DEST_ID: "4",
    ERR1_FLD_CD: "1", ERR2_FLD_CD: "3",
  })).toMatchObject({ parts: [{ fielders: [] }], runners: {
    [origins.First]: { credits: [group("", "1"), group("", "3", true)] },
  } })
})

it.each([
  { text: "CS2(26)", code: "6", flag: "RUN1_CS_FL", digits: "26",
    putout: "6", assists: ["2"] },
  { text: "PO1(13)", code: "8", flag: "RUN1_PK_FL", digits: "13",
    putout: "3", assists: ["1"] },
  { text: "POCS2(1361)", code: "8", flag: "RUN1_PK_FL", digits: "1361",
    putout: "1", assists: ["1", "3", "6"] },
  { text: "POCS2(11361)", code: "8", flag: "RUN1_PK_FL", digits: "11361",
    putout: "1", assists: ["1", "3", "6"] },
  { text: "K+CS2(24)", code: "3", flag: "RUN1_CS_FL", digits: "24",
    putout: "4", assists: ["2"] },
])("retains ordered part credits for $text", (item) => {
  const encoded = credited(item.text, { EVENT_CD: item.code,
    BASE1_RUN_ID: "v9", [item.flag]: "T", PO1_FLD_CD: item.putout,
    PO2_FLD_CD: item.code === "3" ? "2" : "0",
    ...Object.fromEntries(item.assists.map((digit, index) =>
      [Str.ReducerConcat.combineAll(["ASS", String(index + 1), "_FLD_CD"]),
        digit])),
  })
  expect(encoded).toMatchObject({
    [item.code === "3" ? "alongside" : "parts"]: [
      { fielders: positions(item.digits) },
    ], runners: { [origins.First]: { credits: [] } },
  })
})

it("uses an advance out group when the same out has a runner part", () => {
  expect(credited("CS2(26).1X2(26)", {
    EVENT_CD: "6", BASE1_RUN_ID: "v9", RUN1_CS_FL: "T",
    PO1_FLD_CD: "6", ASS1_FLD_CD: "2",
  })).toMatchObject({ parts: [{ fielders: [] }], runners: {
    [origins.First]: { credits: [group("26")] },
  } })
})

it.each([
  { text: "E6", code: "18", reached: "1", digits: "6", error: "6" },
  { text: "C/E2", code: "17", reached: "1", digits: "2", error: "2" },
  { text: "FLE5", code: "13", reached: "0", digits: "5", error: "5" },
  { text: "8!/L8LS", code: "2", reached: "0", digits: "8", putout: "8" },
  { text: "5!3/G6S", code: "2", reached: "0", digits: "53",
    putout: "3", assist: "5" },
  { text: "6+3", code: "2", reached: "0", digits: "63",
    putout: "3", assist: "6" },
  { text: "6-3", code: "2", reached: "0", digits: "63",
    putout: "3", assist: "6" },
  { text: "S7", code: "20", reached: "1", digits: "7" },
  { text: "D8", code: "21", reached: "2", digits: "8" },
  { text: "T9", code: "22", reached: "3", digits: "9" },
  { text: "HR7", code: "23", reached: "4", digits: "7" },
  { text: "DGR8", code: "21", reached: "2", digits: "8" },
  { text: "FC5", code: "19", reached: "1", digits: "5" },
])("reads token digits and skips markers in $text", (item) => {
  expect(credited(item.text, { EVENT_CD: item.code, BAT_DEST_ID: item.reached,
    ERR1_FLD_CD: item.error ?? "0", PO1_FLD_CD: item.putout ?? "0",
    ASS1_FLD_CD: item.assist ?? "0" }))
    .toMatchObject({ fielders: positions(item.digits) })
})

it.each([
  { text: "34E1/G34.2-3", reason: "main:$E$" },
  { text: "E6/TH2.2-H(E9/THH)", reason: "throwTarget" },
  { text: "E6.2-3(E9/THH)", reason: "throwTarget" },
  { text: "E6/TH2.2-3(E9)", reason: "throwTarget" },
])("keeps the complete legacy translation of $text", (item) => {
  const input = row({ EVENT_CD: "18", BAT_DEST_ID: "1",
    BASE2_RUN_ID: "v9", RUN2_DEST_ID: "3", FLD_CD: "3" })
  const old = translateLegacy(input, item.text, false, {})
  assert(Result.isSuccess(old))
  const play = creditPlay(old.success, item.text)
  expect(play).toEqual({ event: old.success, unread: item.reason })
  const counts = {}
  auditCredits(play, input, item.text, counts)
  expect(counts).toEqual({ creditsNotRead: 1,
    [Str.ReducerConcat.combineAll(["creditsNotRead:", item.reason])]: 1 })
})

it("keeps repeated putouts and repeated assists across separate outs", () => {
  const text = "64(1)64(2)3"
  const input = row({ BASE1_RUN_ID: "v8", BASE2_RUN_ID: "v9",
    PO1_FLD_CD: "4", PO2_FLD_CD: "4", PO3_FLD_CD: "3",
    ASS1_FLD_CD: "4", ASS2_FLD_CD: "6", ASS3_FLD_CD: "4",
    ASS4_FLD_CD: "6" })
  const original = translateLegacy(input, text, false, {})
  assert(Result.isSuccess(original))
  const play = creditPlay(original.success, text)
  expect(play.unread).toBeUndefined()
  const derived = creditsOf(play.event)
  expect([...derived.putouts].sort()).toEqual(positions("443").sort())
  expect([...derived.assists].sort()).toEqual(positions("6464").sort())
  expect(creditDifferences(play.event, input)).toEqual([])
  const changed = { ...input, PO2_FLD_CD: "0", ASS5_FLD_CD: "1" }
  expect(creditDifferences(play.event, changed)).toEqual(["putouts", "assists"])
  const counts = {}
  auditCredits(play, changed, text, counts)
  expect(counts).toEqual({ creditsDiffer: 1, putouts: 1, assists: 1 })
})
