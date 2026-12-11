/** Read one file's bytes. Overridable, which is how the tests run without a disk. */
export type Reader = (path: string, signal?: AbortSignal) => Promise<Uint8Array>
