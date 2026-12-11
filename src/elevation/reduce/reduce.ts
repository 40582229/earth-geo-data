import type { ElevationGrid } from '../grid/index.js'

/* Read the grid at a coarser step. Each new cell is the mean of the old cells it
   covers, which is what keeps a mountain a mountain instead of occasionally
   missing it: dropping every other cell would take a peak or a trench with it. */

/** The whole divisors of `width` above 1, smallest first — the ones worth naming
 *  in an error, because they are the steps nobody has to think about. */
const wholeDivisors = (width: number, atMost = 3): number[] => {
  const divisors: number[] = []
  for (let divisor = 2; divisor <= width && divisors.length < atMost; divisor++) {
    if (width % divisor === 0) divisors.push(divisor)
  }
  return divisors
}

/** A grid at `width / divisor` columns. `divisor` has to land on whole cells. */
export const reduceGrid = (grid: ElevationGrid, divisor: number): ElevationGrid => {
  const { width, height, heights } = grid
  const id = grid.data.id

  if (!Number.isFinite(divisor) || divisor <= 1) {
    throw new Error(
      `earthGeoData/${id}: divisor ${divisor} — it has to be more than 1. Leave it out for ` +
      'the grid at full size.',
    )
  }

  const targetWidth = width / divisor
  const targetHeight = height / divisor
  if (!Number.isInteger(targetWidth) || !Number.isInteger(targetHeight)) {
    const examples = wholeDivisors(width)
      .map((whole) => `${whole} (${width / whole} columns)`)
      .join(', ')
    throw new Error(
      `earthGeoData/${id}: divisor ${divisor} does not divide ${width}x${height} into whole ` +
      `cells (${width} / ${divisor} = ${targetWidth}). Try ${examples}.`,
    )
  }

  const reduced = new Float32Array(targetWidth * targetHeight)

  for (let row = 0; row < targetHeight; row++) {
    const firstRow = Math.round(row * divisor)
    const lastRow = Math.round((row + 1) * divisor)
    for (let column = 0; column < targetWidth; column++) {
      const firstColumn = Math.round(column * divisor)
      const lastColumn = Math.round((column + 1) * divisor)

      let sum = 0
      let cells = 0
      for (let sourceRow = firstRow; sourceRow < lastRow; sourceRow++) {
        const from = sourceRow * width
        for (let sourceColumn = firstColumn; sourceColumn < lastColumn; sourceColumn++) {
          sum += heights[from + sourceColumn]!
          cells++
        }
      }
      reduced[row * targetWidth + column] = sum / cells
    }
  }

  return { ...grid, width: targetWidth, height: targetHeight, heights: reduced }
}
