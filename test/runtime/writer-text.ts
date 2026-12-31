import { String } from "effect"

// About the size of the longest encoded game measured in the storage design.
const payload = String.repeat("r01-write\n", 13_300)

export const writerName = (mode: string, number: number) =>
  mode === "create" ? `create-${number.toString()}.jsonl` : "replace.jsonl"

export const writerText = (number: number) => `${number.toString()}\n${payload}${number.toString()}\n`
