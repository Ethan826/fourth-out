import { expect, it } from "@effect/vitest"
import { Predicate, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { ExportRecordKind, LeftOutReason } from "../../src/domain/export.ts"
import { Team, type EncodedGameSetup } from "../../src/domain/game.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { FieldingPosition, SubstitutionRoleTag } from
  "../../src/domain/positions.ts"
import { ExportOfRefusedSetup, projectForExport } from
  "../../src/features/export.ts"
import { appended, id, retractEntry, setupEntry } from "../support/encoded.ts"
import { complete, extend, header, incomplete, projected } from "../support/export.ts"
import { extraHalfStrikeouts } from "../support/export-games.ts"
import { ref } from "../support/ledger.ts"
import { ball, comment, override, thrown, walk } from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import { fielder, lineupSetup, substitute } from "../support/substitutions.ts"
import { boxFour, boxFourCorrected } from "../support/worked/section-13-1.ts"
import { extraInning } from "../support/worked/section-13-6.ts"
import { boxFourSetup, setupOneA } from "../support/worked/setup.ts"

const second = Base.enums.Second
const V = Team.enums.VisitingTeam
const H = Team.enums.HomeTeam
const records = ExportRecordKind.enums
const reasons = LeftOutReason.enums

it("writes the extra-half adjustments, including after the pinch runner", () => {
  const result = projected(extend(extraInning, comment("final")))
  complete(result)
  expect(result.text).toContain("radj,d9,2\nplay,10,0,d1")
  expect(result.text).toContain('play,10,1,bumba001,00,,NP\n' +
    'sub,pr,"PR",1,9,12\nradj,pr,2\nplay,10,1,bumba001')
  expect(result.text.endsWith('com,"final"\n')).toBe(true)
})

const noDhExtra = () => {
  const setup = lineupSetup("none", "none")
  return [setupEntry("1@A", setup), ...appended("1@A", 2, extraHalfStrikeouts())]
}
const choice = { _tag: GameEventKind.enums.PlacedRunner, player: "v8" } as const

it("writes the placed-runner choice as the adjustment's sole source", () => {
  for (const ledger of [
    extend(noDhExtra(), choice), extend(noDhExtra(), choice, walk("v1")),
  ]) {
    const result = projected(ledger)
    complete(result)
    expect(result.projection.records.find(Predicate.isTagged(records.RunnerPlaced)))
      .toMatchObject({ playerId: "v8", sources: [eventRef("56@A#0")] })
  }
})

it("writes a pinch runner before the adjustment and names the new runner", () => {
  const result = projected(extend(noDhExtra(), substitute(V, "pr",
    { _tag: SubstitutionRoleTag.enums.PinchRunner }, 9), walk("v1")))
  complete(result)
  expect(result.text).toContain('play,10,0,v1,00,,NP\nsub,pr,"pr",0,9,12\n' +
    "radj,pr,2\nplay,10,0,v1,00,.,W\n")
})

it("writes the adjustment before pitches flushed for a pitching change", () => {
  const result = projected(extend(noDhExtra(), ball, substitute(H, "rp",
    fielder(FieldingPosition.enums.Pitcher), 9), ball, ball, ball, walk("v1")))
  complete(result)
  expect(result.text).toContain("radj,v9,2\nplay,10,0,v1,10,B,NP\n" +
    'sub,rp,"rp",1,9,1\nplay,10,0,v1,30,B.BBB,W\n')
})

it("writes the adjustment before presadj and stops at a later placement", () => {
  const result = projected(extend(noDhExtra(), override(second, "h9"),
    choice, walk("v1")))
  incomplete(result)
  expect(result.text.endsWith("radj,v9,2\npresadj,h9,2\n")).toBe(true)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("57@A#0"), reason: reasons.NotInSubset },
    { event: eventRef("58@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})

it("accounts for a waiting placement when a pending pitch stops export", () => {
  const prefix = noDhExtra()
  const result = projected(extend(prefix, choice,
    thrown(PitchOutcome.enums.InPlay), override(second, "h9"),
    comment("after stop")))
  incomplete(result)
  expect(result.text).toBe(projected(prefix).text.replace("radj,v9,2\n", ""))
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("56@A#0"), reason: reasons.NotInSubset },
    { event: eventRef("57@A#0"), reason: reasons.NotInSubset },
    { event: eventRef("58@A#0"), reason: reasons.NotInSubset },
    { event: eventRef("59@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})

it("writes the worked setup's opening records in order", () => {
  const result = projected([setupOneA])
  complete(result)
  expect(result.text.startsWith("id,BAL198206270\nversion,2\n" +
    "info,visteam,DET\ninfo,hometeam,BAL\ninfo,date,1982/06/27\n" +
    "info,number,0\ninfo,usedh,true\n")).toBe(true)
  const starts = result.projection.records.filter((record) =>
    Predicate.isTagged(record, records.Start))
  expect(starts.map(({ team, slot, position }) => [team, slot, position]))
    .toEqual([
      [V, 1, 8], [V, 2, 4], [V, 3, 6], [V, 4, 3], [V, 5, 7],
      [V, 6, 5], [V, 7, 10], [V, 8, 9], [V, 9, 2], [V, 0, 1],
      [H, 1, 8], [H, 2, 9], [H, 3, 7], [H, 4, 3], [H, 5, 6],
      [H, 6, 5], [H, 7, 2], [H, 8, 4], [H, 9, 10], [H, 0, 1],
    ])
  expect(result.projection.records.every(({ sources }) => sources.length === 0))
    .toBe(true)
})

it("writes no-DH, mixed-DH, and two-way lineup cards", () => {
  const none = projected([setupEntry("1@A", lineupSetup("none", "none"))])
  expect(none.text).toContain("info,usedh,false\n")
  const starts = none.projection.records.filter((record) =>
    Predicate.isTagged(record, records.Start))
  expect(starts.map(({ team, slot, position }) => [team, slot, position]))
    .toEqual([
      [V, 1, 2], [V, 2, 3], [V, 3, 4], [V, 4, 5], [V, 5, 6],
      [V, 6, 7], [V, 7, 8], [V, 8, 9], [V, 9, 1],
      [H, 1, 2], [H, 2, 3], [H, 3, 4], [H, 4, 5], [H, 5, 6],
      [H, 6, 7], [H, 7, 8], [H, 8, 9], [H, 9, 1],
    ])
  const mixed = projected([setupEntry("1@A",
    lineupSetup("pitcherAsHitter", "none"))])
  expect(mixed.text).toContain("info,usedh,true\n")
  expect(mixed.text).toContain('start,h9,"h9",1,9,10\nstart,h9,"h9",1,0,1\n')
  expect(mixed.text.match(/^start,/gm)).toHaveLength(19)
})

it("names the active version of a correction and omits a retracted record", () => {
  const corrected = projected(boxFourCorrected)
  const refs = corrected.projection.records.flatMap(({ sources }) => sources)
  expect(refs.filter(({ entry }) => entry.counter === 9)).toEqual(
    gameOf(boxFourCorrected).events.filter(({ ref }) => ref.entry.counter === 9)
      .map(({ ref }) => ref))
  expect(refs.filter(({ entry }) => entry.counter === 9)
    .every(({ version }) => version.counter === 10)).toBe(true)
  const retracted = projected([...extend([setupOneA], ball, comment("kept")),
    retractEntry("4@A", "3@A", "2@A")])
  complete(retracted)
  expect(retracted.projection.records.flatMap(({ sources }) => sources))
    .toEqual([eventRef("3@A#0")])
  expect(retracted.projection.leftOut).toEqual([])
})

it("refuses all three R13 ledgers with the effective setup identifiers", () => {
  const card = boxFourSetup.lineups[H]
  const [lead, , ...tail] = card.slots
  const invalid: EncodedGameSetup = { ...boxFourSetup, lineups: {
    ...boxFourSetup.lineups, [H]: {
      ...card, slots: [lead, lead, ...tail],
  } } }
  const root = setupEntry("1@A", invalid)
  const correction = {
    id: id("8@A"), parents: [id("7@A")],
    act: { _tag: EntryKind.enums.Correct, target: id("1@A"),
      replacement: { _tag: EntryKind.enums.Setup, setup: invalid } },
  } as const
  for (const [ledger, version] of [
    [[root], "1@A"],
    [[root, ...boxFour.slice(1, 7)], "1@A"],
    [[...boxFour.slice(0, 7), correction], "8@A"],
  ] as const) expect(projectForExport(gameOf(ledger), header)).toEqual(
    Result.fail(new ExportOfRefusedSetup({ setup: ref("1@A"), version: ref(version) })))
})
