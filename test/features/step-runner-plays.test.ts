// Runner plays and the parts beside a batter play (coordinator ruling R1,
// items 5 and 9): what each part implies, a runner the play states
// nothing for, and a stated outcome's details kept whole in the
// resolution without changing the state.
import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import {
  Base,
  DestinationKind,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import { RbiMark, RunMark, RunnerPlayKind } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { step } from "../../src/features/step.ts"
import { credit, type EncodedOutcome } from "../support/encoded.ts"
import {
  ball,
  caughtStealing,
  home,
  onPitch,
  reached,
  stolenBase,
  strike,
  strikeout,
  throwTo,
  walk,
  wildPitch,
} from "../support/plays.ts"
import {
  applied,
  at,
  lastApplied,
  played,
  view,
  type Seed,
} from "../support/step.ts"

const firstAndSecond: Seed = {
  bases: { [Base.enums.First]: "d5", [Base.enums.Second]: "d6" },
}
const loaded: Seed = {
  bases: {
    [Base.enums.First]: "d5",
    [Base.enums.Second]: "d6",
    [Base.enums.Third]: "d7",
  },
}

/** The resolved outcomes of an applied play. */
const outcomesOf = (result: ReturnType<typeof lastApplied>) =>
  Option.getOrUndefined(result.resolution)?.play.outcomes

describe("runner plays", () => {
  it("a double steal whose lead runner is out", () => {
    const steal = onPitch([
      caughtStealing(Base.enums.Third),
      stolenBase(Base.enums.Second),
    ])
    const state = played(firstAndSecond, ball, steal)
    expect(view(state)).toMatchObject({ out: 1, bases: "- d5 -" })
  })

  it("the double steal's parts in the other order give the same state", () => {
    const steal = onPitch([
      stolenBase(Base.enums.Second),
      caughtStealing(Base.enums.Third),
    ])
    const state = played(firstAndSecond, ball, steal)
    expect(view(state)).toMatchObject({ out: 1, bases: "- d5 -" })
  })

  it("a double steal whose lead runner is stated to stay is refused", () => {
    const state = played(firstAndSecond, ball)
    const runners = { [Base.enums.Second]: reached(Base.enums.Second) }
    const steal = onPitch([stolenBase(Base.enums.Second)], runners)
    expect(Result.isFailure(step(state, at("9@A#0", steal)))).toBe(true)
  })

  it("a strikeout with a runner caught stealing for the second out", () => {
    const play = strikeout("d1", {
      alongside: [caughtStealing(Base.enums.Second)],
    })
    const state = played(
      { bases: { [Base.enums.First]: "d5" } },
      strike,
      strike,
      strike,
      play,
    )
    expect(view(state)).toMatchObject({ out: 2, bases: "- - -", due: "d2" })
  })

  it("a strikeout plus caught stealing from the part alone", () => {
    const play = strikeout("d1", {
      alongside: [caughtStealing(Base.enums.Second)],
    })
    const result = lastApplied({ bases: { [Base.enums.First]: "d5" } }, play)
    const outcomes = outcomesOf(result)
    expect(outcomes?.[Base.enums.First]).toEqual(
      Option.some({
        runner: "d5",
        destination: { _tag: DestinationKind.enums.Out, at: Base.enums.Second },
        stated: Option.none(),
      }),
    )
    expect(outcomes?.[RunnerOrigin.enums.Batter]).toEqual(
      Option.some({
        runner: "d1",
        destination: { _tag: DestinationKind.enums.Out, at: Base.enums.First },
        stated: Option.none(),
      }),
    )
  })

  it("a caught stealing for the third out, the batter at the plate", () => {
    const seed = {
      outs: 2,
      bases: { [Base.enums.First]: "d3" },
      due: { visitingTeam: 4 },
    }
    const steal = onPitch([caughtStealing(Base.enums.Second)])
    const state = played(seed, ball, steal)
    expect(view(state)).toMatchObject({ inn: "B1", out: 0, due: "bumba001" })
    expect(state.due.visitingTeam).toBe(4)
  })

  it("a runner the play states nothing for stays, resolved as a stay", () => {
    const seed = {
      bases: { [Base.enums.First]: "d5", [Base.enums.Third]: "d7" },
    }
    const play = onPitch([wildPitch], { [Base.enums.Third]: home() })
    const result = lastApplied(seed, ball, play)
    expect(view(result.after)).toMatchObject({ bases: "d5 - -", score: "1-0" })
    const outcomes = outcomesOf(result)
    expect(outcomes?.[Base.enums.First]).toEqual(
      Option.some({
        runner: "d5",
        destination: {
          _tag: DestinationKind.enums.Reached,
          base: Base.enums.First,
        },
        stated: Option.none(),
      }),
    )
    expect(outcomes?.[Base.enums.Third]).toEqual(
      Option.some({
        runner: "d7",
        destination: { _tag: DestinationKind.enums.Home, counted: true },
        stated: Option.some(expect.anything()),
      }),
    )
  })

  it("a pickoff throw changes nothing on the bases or in the count", () => {
    const before = played({ bases: { [Base.enums.First]: "d5" } }, ball, strike)
    const afterThrow = applied(
      before,
      at("9@A#0", throwTo(Base.enums.First)),
    ).after
    expect(view(afterThrow)).toEqual(view(before))
    expect(afterThrow.bases).toEqual(before.bases)
  })
})

/** A crossing with credits, a cause, a run mark and an RBI mark. */
const detailed: EncodedOutcome = {
  _tag: DestinationKind.enums.Home,
  credits: [credit(FieldingPosition.enums.Catcher)],
  cause: wildPitch,
  runMark: RunMark.enums.Unearned,
  rbi: RbiMark.enums.Denied,
}

/** The same crossing as the resolution keeps it. */
const detailedStated = {
  _tag: DestinationKind.enums.Home,
  credits: [
    {
      handlers: [
        { position: FieldingPosition.enums.Catcher, madeError: false },
      ],
      throwingError: false,
    },
  ],
  cause: Option.some({ _tag: RunnerPlayKind.enums.WildPitch, fielders: [] }),
  order: Option.none(),
  runMark: Option.some(RunMark.enums.Unearned),
  rbi: Option.some(RbiMark.enums.Denied),
}

describe("an outcome's details are kept and change nothing", () => {
  it("on a walk with the bases loaded", () => {
    const plain = walk("d1")
    const play = walk("d1", { runners: { [Base.enums.Third]: detailed } })
    const result = lastApplied(loaded, play)
    expect(outcomesOf(result)?.[Base.enums.Third]).toEqual(
      Option.some({
        runner: "d7",
        destination: { _tag: DestinationKind.enums.Home, counted: true },
        stated: Option.some(detailedStated),
      }),
    )
    expect(result.after).toEqual(lastApplied(loaded, plain).after)
    expect(view(result.after)).toMatchObject({
      bases: "d1 d5 d6",
      score: "1-0",
    })
  })

  it("on a wild pitch that brings the runner home", () => {
    const seed = { bases: { [Base.enums.Third]: "d7" } }
    const play = onPitch([wildPitch], { [Base.enums.Third]: detailed })
    const plain = onPitch([wildPitch], { [Base.enums.Third]: home() })
    const result = lastApplied(seed, ball, play)
    expect(outcomesOf(result)?.[Base.enums.Third]).toEqual(
      Option.some({
        runner: "d7",
        destination: { _tag: DestinationKind.enums.Home, counted: true },
        stated: Option.some(detailedStated),
      }),
    )
    expect(result.after).toEqual(lastApplied(seed, ball, plain).after)
    expect(view(result.after)).toMatchObject({ bases: "- - -", score: "1-0" })
  })
})
