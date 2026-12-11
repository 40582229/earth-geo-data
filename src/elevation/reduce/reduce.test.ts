import assert from 'node:assert/strict'
import test from 'node:test'

import { loadElevationGrid } from '../grid/index.js'
import { reduceGrid } from './reduce.js'

/* Read at a fourth of the file's size, so the averages below are cheap to state
   and the grid is the same one the rest of the suite draws. */
const grid = await loadElevationGrid('terrain-10800', { divisor: 4 })

const at = (values: Float32Array, width: number, row: number, column: number): number => {
  return values[row * width + column]!
}

test('half the columns and half the rows', () => {
  const half = reduceGrid(grid, 2)
  assert.deepEqual([half.width, half.height], [1350, 675])
})

test('one height per cell, still', () => {
  const half = reduceGrid(grid, 2)
  assert.equal(half.heights.length, half.width * half.height)
})

test('a new cell is the mean of the four it covers', () => {
  const half = reduceGrid(grid, 2)
  const expected = (
    at(grid.heights, grid.width, 0, 0) + at(grid.heights, grid.width, 0, 1) +
    at(grid.heights, grid.width, 1, 0) + at(grid.heights, grid.width, 1, 1)
  ) / 4
  assert.equal(at(half.heights, half.width, 0, 0), expected)
})

test('a fractional divisor lands on whole cells too', () => {
  const twoThirds = reduceGrid(grid, 1.5)
  assert.deepEqual([twoThirds.width, twoThirds.height], [1800, 900])
})

test('and averages what each new cell covers, three source cells to two', () => {
  const twoThirds = reduceGrid(grid, 1.5)
  const source = (row: number, column: number) => at(grid.heights, grid.width, row, column)

  // target cell (0, 0) covers rows 0-1 and columns 0-1
  assert.equal(
    at(twoThirds.heights, twoThirds.width, 0, 0),
    (source(0, 0) + source(0, 1) + source(1, 0) + source(1, 1)) / 4,
  )
  // target column 1 covers only source column 2, so that cell is two sources wide
  assert.equal(
    at(twoThirds.heights, twoThirds.width, 0, 1),
    (source(0, 2) + source(1, 2)) / 2,
  )
})

test('no reduced cell is outside the range of the cells it covers', () => {
  const half = reduceGrid(grid, 2)
  let lowest = Infinity
  let highest = -Infinity
  for (let index = 0; index < half.heights.length; index++) {
    const value = half.heights[index]!
    if (value < lowest) lowest = value
    if (value > highest) highest = value
  }
  assert.ok(lowest >= grid.data.stats.min && highest <= grid.data.stats.max,
    `${lowest} .. ${highest} inside ${grid.data.stats.min} .. ${grid.data.stats.max}`)
})

test('a divisor that lands between cells is refused, and says which ones land on them', () => {
  assert.throws(
    () => reduceGrid(grid, 7),
    /does not divide 2700x1350 into whole cells[\s\S]*Try 2 \(1350 columns\), 3 \(900 columns\)/,
  )
})

test('a divisor of 1 or less is refused', () => {
  assert.throws(() => reduceGrid(grid, 1), /more than 1/)
  assert.throws(() => reduceGrid(grid, 0.5), /more than 1/)
})

test('the layout follows the reduced grid, not the file', () => {
  const half = reduceGrid(grid, 2)
  assert.equal(half.data.grid?.width, 10800)
  assert.equal(half.width, 1350)
})

test('it is the same data, at a coarser step', () => {
  const half = reduceGrid(grid, 2)
  assert.equal(half.data.id, grid.data.id)
  assert.equal(half.heights.length, grid.heights.length / 4)
})
