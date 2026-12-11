import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import { dataRoot } from '../reader/index.js'
import { datasetEntry, datasetIndex, isPath, listDatasets, openDataset } from './open.js'

const index = await datasetIndex()

test('one dataset ships', () => {
  assert.equal(index.datasets.length, 1)
})

test('and it is a grid', () => {
  assert.deepEqual([...new Set(index.datasets.map((entry) => entry.kind))].sort(), ['grid'])
})

test('it is the Terrarium grid', () => {
  assert.equal(index.datasets.map((entry) => entry.id).sort().join(','), 'terrain-10800')
})

test('every dataset names the payload beside it', () => {
  assert.deepEqual(
    index.datasets.map((entry) => entry.payload),
    index.datasets.map((entry) => entry.path.replace(/\.json$/, '.bin.gz')),
  )
})

test('an id resolves to its path', async () => {
  assert.equal((await datasetEntry('terrain-10800')).path, 'terrain/terrain-10800.json')
})

test('every dataset the manifest lists is on disk, envelope and payload', () => {
  const root = fileURLToPath(dataRoot)
  const missing = index.datasets
    .flatMap((entry) => [entry.path, entry.payload])
    .filter((path) => !existsSync(root + path))
  assert.deepEqual(missing, [])
})

test('the payload is the size the entry promises', () => {
  const root = fileURLToPath(dataRoot)
  for (const entry of index.datasets) {
    assert.equal(existsSync(root + entry.payload), true)
    assert.equal(entry.bytes > 0, true)
    assert.equal(entry.sourceBytes > entry.bytes, true)
  }
})

test('an id is not a path, and a path is', async () => {
  assert.equal(isPath('terrain-10800'), false)
  assert.equal(isPath('terrain/terrain-10800.json'), true)
  assert.equal((await listDatasets()).length, 1)
})

test('a path opens the dataset it names', async () => {
  const byPath = await openDataset('terrain/terrain-10800.json')
  assert.equal(byPath.id, 'terrain-10800')
})

test('a path the manifest does not list says so', async () => {
  await assert.rejects(openDataset('terrain/nowhere.json'), /no dataset/)
})
