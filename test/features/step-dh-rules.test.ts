import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import { BattingSlot, Half, Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import {
  BattingSlotChanged, DesignatedHitterRoleNotAvailable,
  PitcherAsDesignatedHitterAfterStart, PitcherMayPinchOnlyForDesignatedHitter,
  ReentryNotAllowed,
} from "../../src/features/step.ts"
import { ball, play } from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { after, at, playerId, view } from "../support/step.ts"
import {
  battingSlot, fielder, lineupGame, substitute,
} from "../support/substitutions.ts"

const H = Team.enums.HomeTeam
const D = DesignatedHitterStatus.enums
const R = SubstitutionRoleTag.enums
const { FirstBase, LeftField, Pitcher } = FieldingPosition.enums
const pitch = at("8@A#0", ball)
const relief = at("2@A#0", substitute(H, "r1", fielder(Pitcher)))
const dh = at("3@A#0", substitute(H, "dh2", { _tag: R.DesignatedHitter }, 9))

it("5.11(a)(3), (7): only the active DH slot admits a DH assignment", () => {
  const noDh = lineupGame("none")
  const active = lineupGame("separate")
  const wrong = at("3@A#0", substitute(H, "dh2", {
    _tag: R.DesignatedHitter,
  }, 4))
  refuses(noDh, dh, new DesignatedHitterRoleNotAvailable({
    event: dh.ref, team: H, player: playerId("dh2"),
    slot: battingSlot(9), status: D.NotUsed,
  }))
  refuses(active, wrong, new DesignatedHitterRoleNotAvailable({
    event: wrong.ref, team: H, player: playerId("dh2"),
    slot: battingSlot(4), status: D.Active,
  }))
  const same = at("4@A#0", substitute(H, "h9", { _tag: R.DesignatedHitter }, 9))
  const unchanged = after(active, same)
  expect(unchanged.lineups).toEqual(active.lineups)
  expect(unchanged.plateAppearance.firstEvent).toEqual(Option.some(same.ref))
  expect(after(unchanged, pitch).lineups[H].designatedHitterStatus)
    .toBe(D.Active)
})

it("5.11(a)(5), (12): DH to left and reliever in the displaced slot", () => {
  const start = lineupGame("separate")
  const left = at("2@A#0", substitute(H, "h9", fielder(LeftField), 9))
  const mound = at("3@A#0", substitute(H, "r1", fielder(Pitcher), 6))
  expect(after(start, left).lineups[H].designatedHitterStatus).toBe(D.Ended)
  expect(after(start, mound).lineups[H].designatedHitterStatus).toBe(D.Ended)
  const done = after(start, left, mound, pitch)
  expect(done.lineups[H].slots[5]).toBe("r1")
  expect(done.lineups[H].slots[8]).toBe("h9")
  expect(done.lineups[H].left).toEqual(expect.arrayContaining(["h6", "h10"]))
  const unavailable = new DesignatedHitterRoleNotAvailable({
    event: dh.ref, team: H, player: playerId("dh2"),
    slot: battingSlot(9), status: D.Ended,
  })
  refuses(done, dh, unavailable)
})

it("5.11(b): as DH only, replaced while still pitching", () => {
  const start = lineupGame("pitcherAsHitter")
  const replaced = after(start, dh, pitch)
  expect(replaced.lineups[H].fielders.pitcher)
    .toEqual(Option.some(playerId("h9")))
  expect(replaced.lineups[H].slots[8]).toBe("dh2")
  expect(replaced.lineups[H].designatedHitterStatus).toBe(D.Active)
  const named = at("9@A#0", substitute(H, "h9", fielder(Pitcher), 9))
  refuses(replaced, named, new BattingSlotChanged({
    event: named.ref, team: H, player: playerId("h9"), held: 9,
    named: BattingSlot.makeOption(9),
  }))
})

it.each([R.PinchHitter, R.PinchRunner])(
  "5.11(b): replacing the starter as DH with %s leaves him pitching",
  (role) => {
    const hitter = role === R.PinchHitter
    const start = lineupGame("pitcherAsHitter", "none", {
      half: Half.enums.Bottom, outs: 2, due: { [H]: hitter ? 9 : 1 },
      bases: hitter ? {} : { [Base.enums.Second]: "h9" },
    })
    const pinch = at("2@A#0", substitute(H, "newdh", { _tag: role }, 9))
    const entered = after(start, pinch)
    expect(entered.lineups[H].fielders[Pitcher]).toEqual(
      Option.some(playerId("h9")),
    )
    const last = at("3@A#0", play(BatterResult.enums.FieldedOut,
      hitter ? "newdh" : "h1"))
    const done = after(entered, last, pitch)
    expect(view(done).inn).toBe("T2")
    expect(done.lineups[H]).toMatchObject({
      designatedHitterStatus: D.Active,
      fielders: { [Pitcher]: Option.some(playerId("h9")) },
      left: [],
    })
    expect(done.lineups[H].slots[8]).toBe("newdh")
    expect(done.plateAppearance.pitchers).toEqual([
      { player: playerId("h9"), count: start.plateAppearance.count },
    ])
  },
)

it("5.11(b): the starter leaves at the next pitch after both changes", () => {
  const start = lineupGame("pitcherAsHitter")
  const open = after(start, relief, dh)
  expect(open.lineups[H].left).toEqual([])
  const done = after(open, pitch)
  expect(done.lineups[H].left).toEqual(["h9"])
  expect(done.lineups[H].designatedHitterStatus).toBe(D.Active)
  const named = at("9@A#0", substitute(H, "h9", fielder(Pitcher), 9))
  refuses(done, named, new ReentryNotAllowed({
    event: named.ref, team: H, player: playerId("h9"),
  }))
})

it.each([
  [relief, at("4@A#0", substitute(H, "h9", fielder(LeftField), 9))],
  [at("4@A#0", substitute(H, "h9", fielder(LeftField), 9)), relief],
])("5.11(b): starter moved off the mound can return in either order",
  (one, two) => {
    const start = lineupGame("pitcherAsHitter")
    const slot = at("5@A#0", substitute(H, "r1", fielder(Pitcher), 6))
    const done = after(start, one, two, slot, pitch)
    expect(done.lineups[H].designatedHitterStatus).toBe(D.Ended)
    expect(done.lineups[H].pitcherMayNotReturn).toBe(false)
    const back = at("9@A#0", substitute(H, "h9", fielder(Pitcher), 9))
    const left = at("10@A#0", substitute(H, "r1", fielder(LeftField), 6))
    const moved = after(done, back, left, pitch)
    expect(moved.lineups[H].fielders.pitcher)
      .toEqual(Option.some(playerId("h9")))
  },
)

it("the ordinary pitcher can return after an inning at first base", () => {
  const start = lineupGame("none")
  const first = at("3@A#0", substitute(H, "h9", fielder(FirstBase), 9))
  const mound = at("4@A#0", substitute(H, "h2", fielder(Pitcher), 2))
  const moved = after(start, first, mound, pitch)
  const back = at("5@A#0", substitute(H, "h9", fielder(Pitcher), 9))
  const restore = at("6@A#0", substitute(H, "h2", fielder(FirstBase), 2))
  expect(after(moved, back, restore, pitch).lineups[H].fielders.pitcher)
    .toEqual(Option.some(playerId("h9")))
})

it("5.11(b): a DH assignment to the current pitcher is refused", () => {
  const start = lineupGame("pitcherAsHitter")
  const named = at("3@A#0", substitute(H, "h9", {
    _tag: R.DesignatedHitter,
  }, 4))
  refuses(start, named, new PitcherAsDesignatedHitterAfterStart({
    event: named.ref, team: H, player: playerId("h9"),
  }))
})

const nameAsDh = (id: string) =>
  at("4@A#0", substitute(H, id, { _tag: R.DesignatedHitter }, 9))

it.each([false, true])(
  "5.11(b): separate-DH starter cannot become DH (relief first: %s)",
  (reliefFirst) => {
    const start = lineupGame("separate")
    const before = reliefFirst ? after(start, relief) : start
    const named = nameAsDh("h10")
    refuses(before, named, new PitcherAsDesignatedHitterAfterStart({
      event: named.ref, team: H, player: playerId("h10"),
    }))
  },
)

it("5.11(b): a replaced reliever cannot become DH in the same run", () => {
  const second = at("3@A#0", substitute(H, "r2", fielder(Pitcher)))
  const open = after(lineupGame("separate"), relief, second)
  const named = nameAsDh("r1")
  refuses(open, named, new PitcherAsDesignatedHitterAfterStart({
    event: named.ref, team: H, player: playerId("r1"),
  }))
})

it("5.11(b): a replaced dual-role starter can be named in his DH slot", () => {
  const open = after(lineupGame("pitcherAsHitter"), relief)
  const named = after(open, nameAsDh("h9"))
  expect(named.lineups).toEqual(open.lineups)
  const done = after(named, pitch)
  expect(done.lineups[H]).toMatchObject({
    designatedHitterStatus: D.Active,
    fielders: { [Pitcher]: Option.some(playerId("r1")) },
    pitcherMayNotReturn: true,
  })
  expect(done.lineups[H].slots[8]).toBe("h9")
})

it.each([R.PinchHitter, R.PinchRunner])(
  "5.11(a)(10): the pitcher may pinch for the DH only (%s)", (role) => {
    const endOfHalf = (slot: number) => {
      const runner = role === R.PinchRunner
        ? { [Base.enums.Second]: `h${String(slot)}` }
        : {}
      return lineupGame("separate", "none", {
        half: Half.enums.Bottom, outs: 2, bases: runner,
        due: { [H]: role === R.PinchHitter ? slot : 1 },
      })
    }
    const change = at("2@A#0", substitute(H, "h10", { _tag: role }, 9))
    const open = after(endOfHalf(9), change)
    expect(open.lineups[H].designatedHitterStatus).toBe(D.Ended)
    const last = at("3@A#0", play(BatterResult.enums.FieldedOut,
      role === R.PinchHitter ? "h10" : "h1"))
    expect(view(after(open, last, pitch)).inn).toBe("T2")
    const refused = at("2@A#0", substitute(H, "h10", { _tag: role }, 5))
    const wrongSlot = new PitcherMayPinchOnlyForDesignatedHitter({
      event: refused.ref, team: H, player: playerId("h10"),
      slot: battingSlot(5),
    })
    refuses(endOfHalf(5), refused, wrongSlot)
  },
)
