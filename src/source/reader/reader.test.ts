import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { dataRoot, gunzip, isNode, nodeReader, payloadPath } from './reader.js'

test('this runs in Node, and says so', () => {
  assert.equal(isNode(), true)
})

test('the node reader reads a file', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'earth-geo-data-'))
  await writeFile(join(folder, 'index.json'), '{"format":"nothing"}')
  const bytes = await nodeReader(folder)('index.json')
  assert.equal(new TextDecoder().decode(bytes), '{"format":"nothing"}')
})

test('a file that is not there fails instead of returning nothing', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'earth-geo-data-'))
  await assert.rejects(nodeReader(folder)('missing.json'), /ENOENT/)
})

test('dataRoot lands on the folder the manifest ships in', async () => {
  const bytes = await nodeReader(dataRoot)('index.json')
  const index = JSON.parse(new TextDecoder().decode(bytes)) as { format: string }
  assert.equal(index.format, 'earthGeoData-index/2')
})

test('an envelope names its payload by changing one suffix', () => {
  assert.equal(payloadPath('terrain/terrain-10800.json'), 'terrain/terrain-10800.bin.gz')
})

test('a payload survives the round trip through gzip', async () => {
  const bytes = new Uint8Array([0, 1, 2, 17, 253, 254, 255])
  const compressed = await new Response(
    new Response(bytes).body!.pipeThrough(new CompressionStream('gzip')),
  ).arrayBuffer()
  assert.deepEqual([...await gunzip(new Uint8Array(compressed))], [...bytes])
})
