declare module "node:util" {
  /** UTF-8 encoding for text already checked for lone surrogates. */
  export class TextEncoder {
    encode(text: string): Uint8Array
  }

  /** Strict UTF-8 decoding with the leading byte-order mark preserved. */
  export class TextDecoder {
    constructor(
      encoding: "utf-8",
      options: { readonly fatal: true; readonly ignoreBOM: true },
    )
    decode(bytes: Uint8Array): string
  }
}

declare module "node:buffer" {
  /** Bytewise comparison, including lengths, without decoding either input. */
  export const Buffer: {
    readonly compare: (left: Uint8Array, right: Uint8Array) => number
  }
}
