import { expect, it } from "vitest"

declare const setTimeout: (run: () => void, milliseconds: number) => void

it("planted: waits 1,300 ms", async () => {
  await new Promise<void>((resolve) => { setTimeout(resolve, 1_300) })
  expect(true).toBe(true)
})
