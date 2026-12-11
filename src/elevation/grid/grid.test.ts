import assert from 'node:assert/strict'
import test from 'node:test'

import { loadElevationGrid } from './grid.js'

const grid = await loadElevationGrid('terrain-10800')

test('width', () => {
  assert.equal(grid.width, 10800)
})

test('height', () => {
  assert.equal(grid.height, 5400)
})

test('one height per cell', () => {
  assert.equal(grid.heights.length, 10800 * 5400)
})

test("the heights match the converter's own min and max", () => {
  let lowest = Infinity
  let highest = -Infinity
  for (let index = 0; index < grid.heights.length; index++) {
    const height = grid.heights[index]
    if (height < lowest) lowest = height
    if (height > highest) highest = height
  }
  assert.equal(lowest, grid.data.stats.min)
  assert.equal(highest, grid.data.stats.max)
})

test('the payload matches the manifest hash', async () => {
  const verified = await loadElevationGrid('terrain-10800', { verify: true })
  assert.equal(verified.heights.length, 10800 * 5400)
})

test('a dataset that is not here says so', async () => {
  await assert.rejects(loadElevationGrid('ne-50m-land'), /no dataset/)
})

test('terrain-10800 decodes to one height per cell', () => {
  assert.equal(grid.heights.length, grid.width * grid.height)
})

test('a divisor reads the same grid at a coarser step', async () => {
  const quarter = await loadElevationGrid('terrain-10800', { divisor: 4 })
  assert.deepEqual([quarter.width, quarter.height], [2700, 1350])
  assert.equal(quarter.heights.length, 2700 * 1350)
})

test('a divisor that does not land on whole cells is refused', async () => {
  await assert.rejects(loadElevationGrid('terrain-10800', { divisor: 7 }), /does not divide/)
})
