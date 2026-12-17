import { describe, expect, it } from "@effect/vitest"
import { Record as Rec } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { decodeGameEvent, encodeGameEvent } from "../../src/domain/events.ts"
import { ReferenceRole } from "../../src/domain/ledger.ts"
import { PlayMark } from "../../src/domain/plays.ts"
import { memberOrder } from "../../src/domain/vocabulary.ts"
import { LedgerRefusalTag } from "../../src/features/refusals.ts"
import { batterPlayControl } from "../support/controls.ts"
import { decoded } from "../support/issues.ts"

const bases = [Base.enums.First, Base.enums.Second, Base.enums.Third]
const plateBases = [...bases, PlateBase.enums.HomePlate]
const origins = [RunnerOrigin.enums.Batter, ...bases]
const roles = [
  ReferenceRole.enums.Parent,
  ReferenceRole.enums.Anchor,
  ReferenceRole.enums.Target,
]
const marks = [
  PlayMark.enums.ForceOut,
  PlayMark.enums.DoublePlay,
  PlayMark.enums.GroundedIntoDoublePlay,
  PlayMark.enums.LinedIntoDoublePlay,
  PlayMark.enums.TriplePlay,
  PlayMark.enums.SacrificeFly,
  PlayMark.enums.SacrificeHit,
  PlayMark.enums.Interference,
  PlayMark.enums.Obstruction,
  PlayMark.enums.InsideTheParkHomeRun,
  PlayMark.enums.Throw,
]
const tags = [
  LedgerRefusalTag.enums.IdentifierConflict,
  LedgerRefusalTag.enums.MissingReference,
  LedgerRefusalTag.enums.ReferenceCycle,
  LedgerRefusalTag.enums.ReferenceNotEarlier,
  LedgerRefusalTag.enums.MultipleParents,
  LedgerRefusalTag.enums.SetupMissing,
  LedgerRefusalTag.enums.MultipleRoots,
  LedgerRefusalTag.enums.SetupNotRoot,
  LedgerRefusalTag.enums.MissingParent,
  LedgerRefusalTag.enums.Fork,
  LedgerRefusalTag.enums.AnchorNotEvent,
  LedgerRefusalTag.enums.TargetKindMismatch,
  LedgerRefusalTag.enums.CorrectionOfRetracted,
  LedgerRefusalTag.enums.ReplacementKindMismatch,
  LedgerRefusalTag.enums.RetractionOfRetracted,
  LedgerRefusalTag.enums.UndoNotLatest,
]

describe("written vocabulary order", () => {
  it("lists places in running order", () => {
    expect(Rec.values(Base.enums)).toEqual(bases)
    expect(Rec.values(PlateBase.enums)).toEqual(plateBases)
    expect(Rec.values(RunnerOrigin.enums)).toEqual(origins)
  })

  it("lists roles, marks and refusals in report order", () => {
    expect(Rec.values(ReferenceRole.enums)).toEqual(roles)
    expect(Rec.values(PlayMark.enums)).toEqual(marks)
    expect(Rec.values(LedgerRefusalTag.enums)).toEqual(tags)
  })

  it("compares every pair of plate bases by written position", () => {
    const compare = memberOrder(PlateBase)
    plateBases.forEach((left, leftPosition) => {
      plateBases.forEach((right, rightPosition) => {
        expect(compare(left, right)).toBe(
          Math.sign(leftPosition - rightPosition),
        )
      })
    })
  })

  it("compares every pair of reference roles by written position", () => {
    const compare = memberOrder(ReferenceRole)
    roles.forEach((left, leftPosition) => {
      roles.forEach((right, rightPosition) => {
        expect(compare(left, right), `${left} compared with ${right}`).toBe(
          Math.sign(leftPosition - rightPosition),
        )
      })
    })
  })

  it("encodes all eleven marks in written order from reverse order", () => {
    const control = { ...batterPlayControl, marks: [...marks].reverse() }
    const play = decoded(decodeGameEvent(control))
    expect(decoded(encodeGameEvent(play))).toEqual({ ...control, marks })
  })
})
