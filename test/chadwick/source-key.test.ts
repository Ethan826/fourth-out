import { expect, it } from "@effect/vitest"
import type { EventRef } from "../../src/domain/effective.ts"
import { Counter, DeviceId } from "../../src/domain/ledger.ts"
import { sourceKey } from "../../tools/chadwick/export-types.ts"

const ref = (
  entryCounter: number, entryDevice: string, versionCounter: number,
  versionDevice: string, item: number,
): EventRef => ({
  entry: {
    counter: Counter.make(entryCounter), device: DeviceId.make(entryDevice),
  },
  version: {
    counter: Counter.make(versionCounter), device: DeviceId.make(versionDevice),
  },
  item,
})

const original = () => ref(1, "a", 2, "b", 0)

it.each([
  { field: "entry counter", other: ref(2, "a", 2, "b", 0) },
  { field: "entry device", other: ref(1, "c", 2, "b", 0) },
  { field: "version counter", other: ref(1, "a", 3, "b", 0) },
  { field: "version device", other: ref(1, "a", 2, "c", 0) },
  { field: "item", other: ref(1, "a", 2, "b", 1) },
])("distinguishes references by $field", ({ other }) => {
  expect(sourceKey(original())).not.toBe(sourceKey(other))
})

it("distinguishes references whose comma-separated fields collide", () => {
  expect(sourceKey(ref(1, "a,1", 2, "b", 0)))
    .not.toBe(sourceKey(ref(1, "a", 1, "2,b", 0)))
})

it("keys independently built equal references equally", () => {
  expect(sourceKey(original())).toBe(sourceKey(original()))
})
