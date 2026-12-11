import type { EarthGeoData, GridHeader, GridShape } from '../../dataset/container/index.js'

/** What the layout needs: the file it came from, and the shape being drawn. */
export type GridLayoutSource = GridShape & { data: EarthGeoData }

export const gridLayout = (grid: GridLayoutSource): GridHeader => {
  const header = grid.data.grid
  if (!header) {
    throw new Error(
      `earthGeoData/${grid.data.id}: no grid header, so there is nowhere to put the cells`,
    )
  }
  if (header.layout !== 'equirectangular') {
    throw new Error(
      `earthGeoData/${grid.data.id}: layout is "${header.layout}"; this package ` +
      'only knows "equirectangular" — the one where longitude is a column and latitude is a row',
    )
  }
  if (header.rowZero !== 'north') {
    throw new Error(
      `earthGeoData/${grid.data.id}: rowZero is "${header.rowZero}"; this package draws row 0 ` +
      'at the north pole. A south-first grid would come out upside down, so it stops here.',
    )
  }
  /* The header describes the file; the grid may have been read at a coarser step,
     so the shape comes from the grid that is actually being drawn. Everything
     else — spans, where column 0 sits — is the file's. */
  return { ...header, width: grid.width, height: grid.height }
}
