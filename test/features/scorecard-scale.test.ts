import { expect, it } from "@effect/vitest"
import { EntryKind } from "../../src/domain/ledger.ts"
import { CardElementKind } from "../../src/domain/scorecard.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { scorecard } from "../../src/features/scorecard.ts"
import { opened, success } from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"
import { comment } from "../support/plays.ts"
import { typed } from "../support/step.ts"

it("builds a card for 10,000 comments on the default timeout", () => {
  const count = 10_000
  const root = opened().entry
  const note = typed(comment("a note"))
  const game = success(foldLedger([root, {
    id: ref("2@A"), parents: [root.id],
    act: { _tag: EntryKind.enums.Record, anchor: root.id,
      events: [note, ...Array.from({ length: count - 1 }, () => note)] },
  }]))
  const { elements } = scorecard(game)
  expect(elements).toHaveLength(count + 2)
  expect(elements[0]).toMatchObject({ _tag: CardElementKind.enums.Note, event: { ref: { item: 0 } } })
  expect(elements[count - 1]).toMatchObject({
    _tag: CardElementKind.enums.Note, event: { ref: { item: count - 1 } },
  })
})
