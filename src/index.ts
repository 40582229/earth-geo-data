/* earth-geo-data — a grid becomes a surface, and its height lines become
   vectors.

   No renderer is imported; everything comes back as typed arrays.

     const surface = await loadSurface('terrain-10800')
     const lines   = buildContours(surface, { every: 100 }) */

export * from './dataset/index.js'
export * from './projection/index.js'
export * from './colour/index.js'
export * from './source/index.js'
export * from './elevation/index.js'
export * from './contours/index.js'
