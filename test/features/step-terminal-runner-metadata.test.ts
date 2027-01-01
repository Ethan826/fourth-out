import { assert, expect, it } from "@effect/vitest"
import { Equal, Option, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { PlayerId } from "../../src/domain/players.ts"
import { ReachedOnTag } from "../../src/domain/state.ts"
import { randomLateGame } from "../support/late-games.ts"
import { eventRef } from "../support/step.ts"

it("keeps the advancing runner's record when the last out ends the game", () => {
  const { random } = randomLateGame({
    cards: ["pitcherAsHitter", "separate"], inning: 9, score: [0, 1],
    seed: 2147483644,
  })
  const closingPlay = eventRef("91@A#3 (1091@B)")
  const row = random.find(({ event }) => Equal.equals(event.ref, closingPlay))
  assert(row?.scoredAfter !== undefined)
  assert(Result.isSuccess(row.result))
  const runner = Option.some({
    player: PlayerId.make("v9"),
    reachedOn: {
      _tag: ReachedOnTag.enums.ReachedOnPlay,
      event: eventRef("76@A#3 (1076@B)"),
    },
    pitcher: Option.some(PlayerId.make("sub63")),
    catcher: Option.some(PlayerId.make("h1")),
    responsiblePitcher: Option.none(),
  })
  expect(row.result.success.after.bases[Base.enums.Third]).toEqual(runner)
  const [, , third] = row.scoredAfter.bases
  expect(Option.fromNullishOr(third)).toEqual(runner)
})
