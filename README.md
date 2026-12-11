# earth-geo-data

Elevation data, and the loaders that turn it into typed arrays.

A grid becomes a **globe or a flat map**, and its **height lines** come out as
vectors at whatever heights you ask for. No renderer, no dependencies. The output
is positions, colours and indices — the one thing every renderer, engine and
native binding can agree on.

```bash
npm install earth-geo-data
```

```js
import { loadSurface, buildContours } from 'earth-geo-data'

const surface = await loadSurface('terrain-10800', { divisor: 4, keepHeights: true })
const lines   = buildContours(surface, { every: 100 })

geometry.setAttribute('position', new BufferAttribute(surface.positions, 3))
geometry.setAttribute('color',    new BufferAttribute(surface.colors, 3, true))  // 16-bit
geometry.setIndex(surface.indices)

geometry.setAttribute('position', new BufferAttribute(lines.positions, 3))       // LineSegments
```

## What ships

One grid, in the repository, so cloning is all you need.

| id | shape | cell | size |
|---|---|---|---|
| `terrain-10800` | 10800×5400 | 0.033° | 89.4 MB gzipped, 116.6 MB of payload |

That is 3.7 km at the equator. The coarser Terrarium resolutions — 1024, 2048,
4096, 5120, 7200 — are still on the source side and `--all` copies them out of a
source folder:

```bash
EARTHGEO_SOURCE=/path/to/earthGeoData npm run prepare-data -- --all
```

`prepare-data` rewrites `data/index.json` from whatever is on disk and hashes each
payload, and `npm test` checks the two against each other.

## Read less of it

The file is the finest anything here gets; how much of it you keep is your
decision, and it is the difference between a phone and a laptop.

```js
loadElevationGrid('terrain-10800')              // 10800×5400, 58.3M cells
loadElevationGrid('terrain-10800', { divisor: 2 })   // 5400×2700
loadElevationGrid('terrain-10800', { divisor: 4 })   // 2700×1350, 3.6M cells
loadElevationGrid('terrain-10800', { divisor: 1.5 }) // 7200×3600
```

Each new cell is the **mean** of the cells it covers, not a sample of one of
them, so a peak averages into its slopes instead of disappearing. Any divisor
above 1 that lands on whole cells works — `width / divisor` has to be a whole
number — and one that does not throws and names the ones that do.

`divisor` decides what is built, not what is downloaded: the payload is fetched
whole either way.

## Sphere or flat

One option, and everything follows it:

```js
loadSurface('terrain-10800', { view: { surface: 'plane' } })
```

The plane is the same grid laid out 2:1 — 2 radii wide, 1 radius deep, north at
−z, east at +x, and the height still pushing up. **The index buffer is
identical.** The two shapes differ only in what the projection writes, so a layer
built with one view lands on a surface built with the same view and not
otherwise. Pass the same `view` to both.

Other knobs: `radius`, `heightExaggeration`, `longitudeOffset`.

## Putting something on it

A lat/lon is a place; a marker also needs to know which way is up and which way
is north. `frame` writes nine numbers — up, north, east, three each — and
`toQuaternion` turns them into the four an engine takes:

```js
import { projector, toQuaternion } from 'earth-geo-data'

const projection = projector(surface.view)   // the view the surface was built with
const point = new Float32Array(3)
const frame = new Float32Array(9)
projection.write(point, 0, -0.12, 51.5)     // longitude first, then latitude
projection.frame(frame, 0, -0.12, 51.5)

const spin = new Float32Array(4)
toQuaternion(spin, 0, frame)                // x, y, z, w — right-handed, Y up
```

`'y-up'`, the default, gives the asset's +Y the ground normal and its −Z the
north: a model standing on the surface, which is where three.js already points
it. Pass `'z-up'` for something that lies flat, like a `PlaneGeometry` decal —
then +Z is the normal and text still reads the right way round, because east
stays to the right in both.

The poles are the one place the question has no answer: there is no north at
90°, so it falls back to the direction longitude happens to give — finite and
square in every axis, rather than a NaN in the matrix.

The view decides the frame, exactly as it decides the surface. Pass the same one
to both, or your marker stands on a globe that is not the one on screen.

## Height lines

```js
buildContours(grid)                       // the classic sixteen
buildContours(grid, { every: 100 })       // every 100 metres
buildContours(grid, { levels: [1000] })   // one height
```

Traced by marching squares out of the grid you give it — so they work at any
resolution, at any level, on either shape. `levels` are sorted ascending, and the
buffer is grouped by level, so `levels[i].offset` lets you draw the 1000 m line
differently from the 250 m one without scanning.

`buildContours` needs the heights, which a surface drops unless you ask: build it
with `{ keepHeights: true }` and hand the surface straight over, or trace the grid
itself.

| grid | segments | traced in |
|---|---|---|
| `terrain-10800` ÷ 4 | 1,020,535 | 187 ms |

The default levels are uneven on purpose: −500, −1000, −2000, −3000, −4000,
−5000, −6000 below sea level, then 250, 500, 1000, 1500, 2000, 3000, 4000, 5000,
6000 on land. Most of the planet is abyssal plain and most of what people look at
is under 2 km, so evenly spaced lines would spend themselves in the wrong places.

## Two entry styles

```js
import { loadSurface, buildContours } from 'earth-geo-data'
```

or, one loader at a time:

```js
import { loadElevationGrid } from 'earth-geo-data/elevation'
import { buildContours }     from 'earth-geo-data/contours'
import { projector }         from 'earth-geo-data/projection'
import { elevationColor }    from 'earth-geo-data/colour'
import { parseEarthGeoData } from 'earth-geo-data/dataset'
import { openDataset }       from 'earth-geo-data/source'
```

## Browser

In Node the data is read from the package folder and there is nothing to
configure. A browser cannot read files, so serve the `data/` folder yourself and
say where it is:

```js
const surface = await loadSurface('terrain-10800', { base: '/earth-geo/', divisor: 4 })
```

```bash
cp -r node_modules/earth-geo-data/data public/earth-geo
```

Anything you do not want to serve, do not copy.

## The format

Datasets are `earthGeoData/2`: a small JSON **envelope** — the shape, the scale,
the credits — and a **payload** beside it, gzipped, named by changing one suffix.

```
terrain/terrain-10800.json      // 755 bytes: width, height, type, scale, offset
terrain/terrain-10800.bin.gz    // 89.4 MB: the cells themselves
```

The payload is raw little-endian `uint16`, `height = raw + offset`, so 2 bytes a
cell and no text to parse: `fetch` the bytes, inflate them, and you are holding
the grid. Both `Response` and `DecompressionStream` are built in to Node 18 and
every browser, which is how the package still has no dependencies.

`parseEarthGeoData(json, bytes)` gives you back something with `at()`, `value()`
and `gridValues()` — views onto that one buffer, not copies.

Anything that is not a grid can still be opened and read; it just has no surface
in it, and the loader says so by name rather than by producing an empty mesh.

## Cost, so it is not a surprise

A surface is three arrays, and on this grid the whole thing is **2.45 GB**:

| buffer | full grid | ÷ 4 |
|---|---|---|
| positions, 3 × float32 | 700 MB | 44 MB |
| colours, 3 × uint16 | 350 MB | 22 MB |
| indices, 3 × uint32 | 1.40 GB | 87 MB |
| **total** | **2.45 GB** | **153 MB** |

That is 58.3 M vertices and 116.6 M triangles at full size, against 3.6 M and
7.3 M at a quarter. Build it, do not stream it.

The heights are dropped unless `keepHeights` asks for them, which is another
233 MB at full size — the positions already carry every height.

## Licences

- The `terrain-*` grids: Mapzen/Tilezen elevation tiles via the AWS Open Data
  program — **public domain / CC0**. Attribution appreciated, not required.
- This package's code: Apache-2.0.

Each dataset carries its own `source` block, and `dataset.credit` prints it as
one line.
