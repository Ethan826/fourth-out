declare module "node:util" {
  /** The strict parser's token forms used to validate the command grammar. */
  interface GameArgumentToken {
    /** The parser's classification of this token. */
    readonly kind: "option" | "positional" | "option-terminator"
    /** The long name of an option, absent on the other tokens. */
    readonly name?: string
    /** The option or positional value, absent on the terminator. */
    readonly value?: string
  }

  /** Parses options and positionals without discarding duplicate tokens. */
  export function parseArgs(options: {
    /** Arguments after the executable and script, empty if none were given. */
    readonly args: ReadonlyArray<string>
    /** Accepted long options, all requiring one string value. */
    readonly options: Readonly<Record<string, { readonly type: "string" }>>
    readonly strict: true
    readonly allowPositionals: true
    readonly tokens: true
  }): {
    /** The provided option values by long name. */
    readonly values: Readonly<Record<string, string | undefined>>
    /** Positional words in order, empty if none were given. */
    readonly positionals: ReadonlyArray<string>
    /** The parser's ordered tokens, empty before any arguments are supplied. */
    readonly tokens: ReadonlyArray<GameArgumentToken>
  }
}

declare module "node:process" {
  /** Writes and reports when the process can safely end. */
  interface GameCommandOutput {
    write(text: string, done: () => void): boolean
  }
  const commandProcess: {
    /** Executable, script and any arguments, in that order. */
    readonly argv: ReadonlyArray<string>
    /** The stream for command results. */
    readonly stdout: GameCommandOutput
    /** The stream for warnings and refusals. */
    readonly stderr: GameCommandOutput
    exit(status: number): never
  }
  export default commandProcess
}
