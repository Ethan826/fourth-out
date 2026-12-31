declare module "node:fs" {
  /** Makes a new private directory with a unique name starting at the prefix. */
  export function mkdtempSync(prefix: string): string
  /** Removes the test's own temporary directory and descendants. */
  export function rmSync(path: string, options: { readonly recursive: true; readonly force: true }): void
  /** Tests whether this exact path resolves to an existing entry. */
  export function existsSync(path: string): boolean
  /** Writes fixture bytes or UTF-8 text to the test directory. */
  export function writeFileSync(path: string, contents: string | Uint8Array): void
  /** Writes a fixture protocol line synchronously to its stdout descriptor. */
  export function writeFileSync(fd: 1, contents: string): void
  /** Creates a symbolic link containing the exact fixture target. */
  export function symlinkSync(target: string, path: string): void
}
declare module "node:os" {
  /** The system temporary directory, respecting the process's TMPDIR. */
  export function tmpdir(): string
}
