import { String } from "effect"

const payload = String.repeat("r01-write\n", 2048)

export const writerLimit = 8
export const writerName = (mode: string, number: number) => `${mode}-${number.toString()}.jsonl`

export const writerText = (number: number) => `${number.toString()}\n${payload}${number.toString()}\n`
