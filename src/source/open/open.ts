import type {
  EarthGeoData,
  EarthGeoDataIndex,
  EarthGeoDataIndexEntry,
  EarthGeoDataJson,
} from '../../dataset/container/index.js'
import { parseEarthGeoData } from '../../dataset/container/index.js'
import type { Reader } from '../reader/index.js'
import { asText, defaultReader, gunzip } from '../reader/index.js'
import type { SourceOptions } from './open.types.js'

/** Cached per base, because loading six datasets should not fetch the manifest
 *  six times. A caller-supplied `read` is deliberately not cached: it is often a
 *  stub in a test, and a hidden second request would make that test lie. */
const indexes = new Map<string, Promise<EarthGeoDataIndex>>()
const readers = new Map<string, Reader>()

const keyOf = (options: SourceOptions): string => {
  return options.base === undefined ? '' : String(options.base)
}

const readerFor = (options: SourceOptions): Reader => {
  if (options.read) return options.read
  const key = keyOf(options)
  let reader = readers.get(key)
  if (!reader) {
    reader = defaultReader(options.base)
    readers.set(key, reader)
  }
  return reader
}

/** The manifest: every dataset with its shape, size, licence and hash. */
export const datasetIndex = (options: SourceOptions = {}): Promise<EarthGeoDataIndex> => {
  if (options.read) {
    return options.read('index.json', options.signal).then(parseIndex)
  }
  const key = keyOf(options)
  let pending = indexes.get(key)
  if (!pending) {
    pending = readerFor(options)('index.json', options.signal).then(parseIndex)
    indexes.set(key, pending)
    // a failed read must not be cached, or one offline moment poisons the page
    pending.catch(() => indexes.delete(key))
  }
  return pending
}

const parseIndex = (bytes: Uint8Array): EarthGeoDataIndex => {
  return JSON.parse(asText(bytes)) as EarthGeoDataIndex
}

/** The manifest entry for an id, or the entry whose path matches. */
export const datasetEntry = async (
  source: string,
  options: SourceOptions = {},
): Promise<EarthGeoDataIndexEntry> => {
  const index = await datasetIndex(options)
  const entry = isPath(source)
    ? index.datasets.find((candidate) => candidate.path === source || candidate.path.endsWith(`/${source}`))
    : index.datasets.find((candidate) => candidate.id === source)

  if (!entry) {
    throw new Error(
      `earthGeoData: no dataset "${source}". The manifest lists ${index.datasets.length}: ` +
      `${index.datasets.map((dataset) => dataset.id).join(', ')}`,
    )
  }
  return entry
}

/** True when the string looks like a path rather than an id. Ids never contain
 *  a slash or a dot; every path ends in .json. */
export const isPath = (source: string): boolean => {
  return source.includes('/') || source.endsWith('.json')
}

/* Open a dataset by id or by path: the envelope says what it holds, the payload
   beside it holds the bytes. */
export const openDataset = async (
  source: string,
  options: SourceOptions = {},
): Promise<EarthGeoData> => {
  const read = readerFor(options)
  const entry = await datasetEntry(source, options)

  const compressed = await read(entry.payload, options.signal)
  if (options.verify) await verify(entry.payload, compressed, entry.sha256)

  const envelope = await read(entry.path, options.signal)
  return parseEarthGeoData(
    JSON.parse(asText(envelope)) as EarthGeoDataJson,
    await gunzip(compressed),
  )
}

/** Every dataset in the manifest. */
export const listDatasets = async (options: SourceOptions = {}): Promise<EarthGeoDataIndexEntry[]> => {
  return (await datasetIndex(options)).datasets
}

const verify = async (path: string, bytes: Uint8Array, expected: string): Promise<void> => {
  // The digest wants an ArrayBuffer-backed view; this is that view, not a copy.
  const view = new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength)
  const digest = await crypto.subtle.digest('SHA-256', view)
  const actual = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  if (actual !== expected) {
    throw new Error(`earthGeoData: ${path} has sha256 ${actual}, the manifest says ${expected}`)
  }
}
