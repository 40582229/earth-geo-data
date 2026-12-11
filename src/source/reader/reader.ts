import type { Reader } from './reader.types.js'

/* The folder the data ships in, resolved from this file's compiled location. */
export const dataRoot = new URL('../../../data/', import.meta.url)

export const isNode = (): boolean => {
  return typeof process !== 'undefined' && typeof process.versions?.node === 'string'
}

const isHttp = (base: string | URL | undefined): boolean => {
  if (base === undefined) return false
  const text = typeof base === 'string' ? base : base.href
  return text.startsWith('http://') || text.startsWith('https://')
}

/* A URL from a string that might be absolute, or relative to the page. */
const absolute = (raw: string): URL => {
  try {
    return new URL(raw)
  } catch {
    // not absolute: let the page resolve it
  }
  const location = (globalThis as { location?: { href: string } }).location
  if (location) return new URL(raw, location.href)
  throw new Error(
    `earthGeoData: "${raw}" is not an absolute URL and there is no page to resolve ` +
    'it against. In Node pass a folder path; in a browser pass "/data/" or a full URL.',
  )
}

/** Guaranteed to end in a slash so `new URL(path, it)` appends to the directory
 *  instead of replacing its last segment. */
const asDirectory = (url: URL): URL => {
  return url.pathname.endsWith('/') ? url : new URL(`${url.href}/`)
}

/** Read from disk. `base` is a folder path or a file: URL. */
export const nodeReader = (base: string | URL = dataRoot): Reader => {
  return async (path) => {
    const { readFile } = await import('node:fs/promises')
    let root: URL
    if (base instanceof URL) {
      root = asDirectory(base)
    } else {
      const { pathToFileURL } = await import('node:url')
      root = asDirectory(base.startsWith('file:') ? new URL(base) : pathToFileURL(base))
    }
    return readFile(new URL(path, root))
  }
}

/** Read over the network. `base` has to be an absolute URL — `/data/` is not
 *  enough on its own, because relative to what is the browser's question, not
 *  this package's. */
export const fetchReader = (base: string | URL): Reader => {
  const root = asDirectory(typeof base === 'string' ? absolute(base) : asDirectory(base))
  return async (path, signal) => {
    const url = new URL(path, root)
    const response = await fetch(url, signal ? { signal } : undefined)
    if (!response.ok) {
      throw new Error(`${url}: HTTP ${response.status} ${response.statusText}`)
    }
    return new Uint8Array(await response.arrayBuffer())
  }
}

/** The payload behind an envelope: `x/y.json` arrives as `x/y.bin.gz`. */
export const payloadPath = (envelopePath: string): string => {
  return envelopePath.endsWith('.json')
    ? `${envelopePath.slice(0, -'.json'.length)}.bin.gz`
    : `${envelopePath}.bin.gz`
}

/** Inflate one of those payloads. The Browser and Node 18 both have this
 *  built in, so the package still has no dependencies. */
export const gunzip = async (bytes: Uint8Array): Promise<Uint8Array> => {
  const stream = new Response(bytes).body
  if (!stream) throw new Error('earthGeoData: the payload could not be streamed to the inflater')
  const inflated = stream.pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(inflated).arrayBuffer())
}

/** Decode a JSON file's bytes. */
export const asText = (bytes: Uint8Array): string => {
  return new TextDecoder().decode(bytes)
}

/* The reader to use when the caller did not name one. */
export const defaultReader = (base?: string | URL): Reader => {
  if (isHttp(base)) return fetchReader(base as string | URL)
  if (isNode()) return nodeReader(base ?? dataRoot)
  if (base === undefined) {
    throw new Error(
      'earthGeoData: no base to read from. In a browser the data has to be served ' +
      'from somewhere — pass { base: "/data/" } or a full URL to openDataset().',
    )
  }
  return fetchReader(base)
}
