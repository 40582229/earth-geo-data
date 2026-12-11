import type { EarthGeoData, GridShape } from '../../dataset/container/index.js'
import type { GlobeView } from '../../projection/projector/index.js'
import type { SourceOptions } from '../../source/index.js'

/** A decoded elevation grid, in metres, with the shape of the grid. */
export type ElevationGrid = GridShape & {
  data: EarthGeoData
  heights: Float32Array
  view?: GlobeView
}

/** Where to read from, and how much of it to keep. */
export type LoadElevationOptions = SourceOptions & {
  /** Read every `divisor`th cell: 2 halves each side, 1.5 keeps two thirds.
   *  Any value above 1 that lands on whole cells — `width / divisor` has to be
   *  a whole number — or this throws and says which ones do. */
  divisor?: number
}
