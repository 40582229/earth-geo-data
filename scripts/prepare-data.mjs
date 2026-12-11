#!/usr/bin/env node
/* Fills data/ with the grids and writes a manifest describing exactly what is
   there: one envelope per dataset, the gzipped payload beside it, and an entry
   for everything on disk. */

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = join(here, '..')
const dataDirectory = join(pkg, 'data')

/* Where the source grids live is a property of the machine, not of the repo:
   the data is not committed. Take it from the argument, then the environment,
   then the one place it has always been — and if none of those exist, say so
   instead of failing on a read three lines later. */
const source = [
  process.argv[2],
  process.env.EARTHGEO_SOURCE,
  join(pkg, '..', 'learningThreeWithDeepSeek', 'public', 'data', 'earthGeoData'),
].find((path) => path && existsSync(join(path, 'index.json')))

if (!source) {
  console.error(
    'No earthGeoData folder found. Point me at the folder holding index.json:\n\n' +
    '  EARTHGEO_SOURCE=/path/to/earthGeoData npm run prepare-data\n' +
    '  node scripts/prepare-data.mjs /path/to/earthGeoData\n',
  )
  process.exit(1)
}

const index = JSON.parse(await readFile(join(source, 'index.json'), 'utf8'))

/** The Terrarium grids, coarse to fine. */
const isElevation = (entry) => entry.path.startsWith('terrain/terrain-')

/* One ships: 10800 is 3.7 km a cell, and finer than that is over GitHub's file
   limit even gzipped. `--all` takes every resolution the source offers, which is
   what you want locally and never in CI. */
const shippedElevation = ['terrain-10800']
const wantsEverything = process.argv.includes('--all')

const elevation = index.datasets
  .filter(isElevation)
  .filter((entry) => wantsEverything || shippedElevation.includes(entry.id))

if (!elevation.length) {
  console.error(`no elevation datasets in ${source}/index.json`)
  process.exit(1)
}

await mkdir(dataDirectory, { recursive: true })

/** `terrain/x.json` arrives as `terrain/x.bin.gz`. */
const payloadOf = (path) => path.replace(/\.json$/, '.bin.gz')

/* The source ships earthGeoData/1: the payload base64'd into the envelope. Write
   earthGeoData/2 instead — the envelope without the payload, and a separate
   gzipped file — which is a third smaller and does not need decoding to text. */
const write = async (path, envelope) => {
  const { data, format, ...rest } = envelope
  if (data === undefined) throw new Error(`${path}: the source envelope has no payload`)
  if (format !== 'earthGeoData/1') {
    console.error(`  warn  ${path}: envelope is ${format}, expected earthGeoData/1`)
  }

  const bytes = Buffer.from(data, 'base64')
  if (bytes.length !== envelope.byteLength) {
    throw new Error(
      `${path}: the payload decodes to ${bytes.length} bytes, the envelope says ${envelope.byteLength}`,
    )
  }

  const destination = join(dataDirectory, path)
  await mkdir(dirname(destination), { recursive: true })

  const envelopeJson = { format: 'earthGeoData/2', ...rest }
  const gzipped = gzipSync(bytes, { level: 9 })
  await writeFile(destination, `${JSON.stringify(envelopeJson)}\n`)
  await writeFile(join(dataDirectory, payloadOf(path)), gzipped)

  return {
    bytes: gzipped.length,
    sourceBytes: bytes.length,
    sha256: createHash('sha256').update(gzipped).digest('hex'),
  }
}

const written = new Map()

const hashPayload = async (file) => {
  const bytes = await readFile(file)
  return {
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }
}

for (const entry of elevation) {
  const envelope = JSON.parse(await readFile(join(source, entry.path), 'utf8'))
  written.set(entry.path, await write(entry.path, envelope))
}

/** Every envelope in data/, relative to it and sorted. index.json is not one. */
const datasetsIn = async (dir, prefix = '') => {
  const found = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) found.push(...await datasetsIn(join(dir, entry.name), path))
    else if (entry.name.endsWith('.json') && path !== 'index.json') found.push(path)
  }
  return found.sort()
}

/* An entry for a file the source manifest did not describe. Everything in it is
   read straight out of the envelope the file carries, the same fields the source uses,
   so both kinds of entry sit in one list without a special case. */
const describe = (path, envelope, written) => {
  const grid = envelope.grid ?? {}
  const origin = envelope.source ?? {}

  return {
    id: envelope.id,
    path,
    payload: payloadOf(path),
    kind: envelope.kind,
    title: envelope.title,
    width: grid.width,
    height: grid.height,
    unit: grid.unit,
    bytes: written.bytes,
    sourceBytes: envelope.byteLength,
    sha256: written.sha256,
    licence: origin.licence,
    attribution: origin.attribution,
    retrieved: origin.retrieved,
    stats: envelope.stats,
  }
}

const fromSource = new Map(elevation.map((entry) => [entry.path, entry]))
const onDisk = await datasetsIn(dataDirectory)
const datasets = []

for (const path of onDisk) {
  const envelope = JSON.parse(await readFile(join(dataDirectory, path), 'utf8'))
  const entry = fromSource.get(path)
  const hashes = written.get(path) ?? await hashPayload(join(dataDirectory, payloadOf(path)))

  datasets.push(
    entry
      ? { ...entry, path, payload: payloadOf(path), ...hashes }
      : describe(path, envelope, hashes),
  )
}

/* Elevation first, in the order the source listed it; anything else after. */
const rank = new Map(elevation.map((entry, at) => [entry.path, at]))
datasets.sort((a, b) => {
  const left = rank.get(a.path) ?? Number.MAX_SAFE_INTEGER
  const right = rank.get(b.path) ?? Number.MAX_SAFE_INTEGER
  return left - right || onDisk.indexOf(a.path) - onDisk.indexOf(b.path)
})

let bytes = 0
let payload = 0
const licences = {}
const byKind = {}

for (const entry of datasets) {
  bytes += entry.bytes
  payload += entry.sourceBytes ?? 0
  byKind[entry.kind] = (byKind[entry.kind] ?? 0) + 1
  ;(licences[entry.licence] ??= []).push(entry.id)

  console.log(
    `  ${entry.id.padEnd(24)} ${(entry.bytes / 1e6).toFixed(2).padStart(8)} MB  ` +
    `${entry.width}x${entry.height}`,
  )
}

const manifest = {
  format: 'earthGeoData-index/2',
  generated: new Date().toISOString().slice(0, 10),
  root: './',
  totals: {
    datasets: datasets.length,
    bytes,
    megabytes: Number((bytes / 1e6).toFixed(1)),
    records: 0,
  },
  licences,
  byKind,
  datasets,
}

await writeFile(join(dataDirectory, 'index.json'), `${JSON.stringify(manifest, null, 2)}\n`)

console.log(
  `\n${datasets.length} datasets, ${(bytes / 1e6).toFixed(1)} MB gzipped, ` +
  `${(payload / 1e6).toFixed(1)} MB of payload -> ${dataDirectory}`,
)
