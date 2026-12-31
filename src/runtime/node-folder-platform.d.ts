declare module "node:fs" {
  /** Canonicalizes an existing path, following directory aliases. */
  export function realpathSync(path: string): string
  /** Creates the folder and any missing parents. */
  export function mkdirSync(path: string, options: { readonly recursive: true }): string | undefined
  /** Identifies a folder by device and inode, without rounding either number. */
  export function statSync(path: string, options: { readonly bigint: true }): {
    readonly dev: bigint
    readonly ino: bigint
    isDirectory(): boolean
  }
}
