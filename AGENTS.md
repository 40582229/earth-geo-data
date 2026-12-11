# AGENTS.md

Rules for anyone — human or agent — changing this repository. They are not
suggestions; code that ignores them will be sent back.

## Rules

- **The owner must be able to explain every line.** This is a learning project.
  Keep changes small and explain them. Do not add features, maths or refactors
  that were not asked for.
- **Do not commit, push or open a pull request unless asked.** The owner says
  when. The section at the bottom is how a change is landed once they have.
- **The README describes what the code does — nothing it is going to do, and
  nothing it used to do.** It changes in the same commit as the code, including
  its numbers: a segment count, a byte total or a timing is either measured or
  absent.
- **Comment lines are a budget, not a style.** About 200 of the 3,300 lines in
  `src/` are comments. A change that doubles that will be sent back.

## Naming

**Full names, spelled out.** A name is read far more often than it is typed, so
take the longer one whenever it says more. That includes loop counters and
callbacks: there is no such thing as "it is only a temporary".

| not this | this |
|---|---|
| `i`, `j` | `index`, or `levelIndex` when there is more than one |
| `t` | `fraction`, `snowFraction` |
| `a`, `b` | `lowerAnchor`, `upperAnchor` |
| `at` | `offset`, `writeOffset` |
| `o`, `r`, `y` | `resolved`, `radiusAtHeight`, `heightOffset` |
| `h00`, `h01` | `topLeftHeight`, `topRightHeight` |
| `c0`, `r1` | `columnBefore`, `rowAfter` |
| `lut` | `lookupTable` |
| `spec` | `fieldHeader` |
| `full` | `resolvedView` |

If a name needs a comment to say what it is, the name is wrong.

**camelCase for every identifier that is not a type.** Variables, function
parameters, properties, and module constants — including exported ones:

```ts
export const earthRadiusM = 6371000
const elevationTableSize = 4096
const byId = new Map(...)
```

**PascalCase for classes, interfaces, type aliases and enums** — `EarthGeoData`,
`ElevationGrid`, `GlobeView`, `SurfaceColour`.

**Files and folders are lowercase**, hyphenated when there is more than one
word: `prepare-data.mjs`, `elevation/surface.ts`, `grid.types.ts`.

Two things keep their own casing because they belong to someone else: environment
variables (`EARTHGEO_SOURCE`) and format identifiers in strings
(`'earthGeoData/2'`).

What is left short is what the domain already speaks: the coordinates `x`, `y`,
`z`, `lon`, `lat`, and the colour triple `rgb`. Everything else is written out —
`earthRadiusM`, `snowWarmEdgeC`, `columnFraction`, `topRightHeight`.

**Arrow functions, always.** The `function` keyword does not appear in this
repository — not for exports, not for helpers:

```ts
export const loadElevationGrid = async (
  source = 'terrain-10800',
  options: LoadElevationOptions = {},
): Promise<ElevationGrid> => gridFromData(await openDataset(source, options))

const snowAmount = (latitude: number, metres: number): number => {
  const fraction = (snowWarmEdgeC - annualMeanCelsius(latitude, metres)) / snowBandC
  return fraction < 0 ? 0 : fraction > 1 ? 1 : fraction
}
```

A `function` declaration hoists, a `const` arrow does not, so **declare helpers
above the code that runs at module load**. The compiler says `TS2448` when you
get it wrong, and a `ReferenceError` if something slips past it.

## Comments

Default to **none**. Write one only when the code cannot say it itself:

- a formula, or where the arithmetic came from
- an order that matters (why ice is painted before the ocean)
- a workaround, or a limit imposed by a file format
- a licence or attribution requirement

What not to write:

- banner boxes, ASCII art, `/* ─── section ─── */` dividers
- "what this file is" essays at the top of a file — that belongs in the README
- a comment that restates the line under it
- commented-out code

JSDoc: **one line per exported declaration, at most**. If the type already says
it, say nothing. `/** The width of the grid in cells. */` above `width: number`
is noise.

The whole of `src/` currently carries about 180 comment lines in 2,400. Keep it
that way; a change that doubles it will be sent back.

## Layout

| folder | what lives there |
|---|---|
| `src/dataset/` | the `earthGeoData/2` container: decode, validate, read |
| `src/source/` | getting the bytes — file in Node, `fetch` in a browser |
| `src/projection/` | lon/lat → xyz, the one place that knows where anything is |
| `src/colour/` | the elevation ramp: height in metres, linear rgb out |
| `src/elevation/` | a grid becomes a surface (globe or flat map), and can be read at a coarser step |
| `src/contours/` | marching squares, height lines out of a grid |

Each folder has an `index.ts` barrel; import through it, not through the files
behind it. Every folder is also a published subpath — `earth-geo-data/colour`
and so on — so the barrels are public API, not tidiness.

### One folder per file

Every file with code in it — a function, a constant, a class — sits in a folder
named after itself, with its types, its tests and a barrel around it:

```
src/colour/ramp/
  index.ts        the barrel: the only way in
  ramp.ts         the code
  ramp.types.ts   the types it owns
  ramp.test.ts    the checks that fail when it changes
```

- **`ramp.types.ts` holds the file's own exported types** — its interfaces and
  type aliases, and no values at all. A module that declares no types of its own
  has no `.types.ts`: `src/elevation/layout/` is three files, not four, because
  everything `gridLayout` speaks is a type it imports. An empty file is not
  part of the pattern.
- **`ramp.test.ts` sits beside what it tests**, and never reaches `dist/`:
  `tsconfig.json` excludes `*.test.ts`, so a test cannot be published by
  accident.
- **`index.ts` re-exports the module and its types** — `export { ramp } from
  './ramp.js'`, `export type { RampAnchor } from './ramp.types.js'` — so the
  folder presents one edge to the folder above, the way every folder here does.
  Import through it, never through `ramp.ts`.

Two files are not modules and get no folder: `index.ts`, which is the barrel
itself, and a folder-level `types.ts`, which holds a type the whole folder
speaks — `src/colour/types.ts` keeps `Color3` because it is the colour triple
and `ramp` and the surface builder are only users of it. A type that belongs to one
module goes in that module's `.types.ts`, however many modules import it:
`GridShape` stays in `container.types.ts` because that is where the format
declares it.

That is the shape of the tree, and it stays that shape: every module under
`src/` is a folder, `src/source/index.ts` is a barrel and nothing else, and each
check lives in the `.test.ts` of the module it covers. **Nothing new is added
flat.**

## Types

**One shape, one name.** "A count of records and where they start" was written
out three times — in `PartHeader`, in `RingHeader`, and again as the parameter
of `checkTiling` — and that parameter is the proof it is one thing. Name it,
then compose the rest:

```ts
export type RecordRun = { offset: number; count: number }

export type PartHeader = RecordRun & { name: string; closed?: boolean }
export type RingHeader = RecordRun & { role: 'outer' | 'hole' }
```

`&`, `Pick`, `Omit` and `Partial` are how a variant is made. Never restate a
field list and hope the copies stay in step: the compiler does not compare two
unrelated types, so the day one of them grows a field is the day they quietly
stop describing the same thing.

**Composition is type-level only.** The envelope on disk stays flat —
`PartHeader` is still `{ name, offset, count, closed? }`, and `container.ts`
reads those four keys from the same JSON it always read. Never nest a field to
make a type reusable: `data/` is the format, and the format does not move.

**Two fields can share a name and share nothing else.** `FieldHeader.offset` is
the `offset` in `raw * scale + offset`; `PartHeader.offset` is a record index.
Both are called offset because the format says so. Extract the shape that means
the same thing, not the one that looks the same — a `FieldHeader` built on
`RecordRun` would let a scale factor be passed where an index belongs, and the
type would say nothing.

**A shared type lives where the thing it names is declared**, not in a folder of
its own. `GridShape`, `RecordRun` and `FieldEncoding` are in
`container.types.ts` because the format declares them first and everything that
lays out a grid is downstream of it; `Color3` is in `colour/types.ts` because it
is the colour triple itself.

**Two fields is the minimum worth a name.** `{ name: string }` under a name of
its own, or a `Record<string, number>` renamed `DatasetStats`, is a hop with
nothing at the end of it.

**Derive the variant instead of copying it:**

```ts
export type FieldSummary = Pick<FieldHeader, 'name' | 'type'> & { unit: string | null }
```

The `Pick` says which keys the manifest repeats, the rest says what changed,
and both are on one line.

**Import types with `import type`.** It is erased at build time, so a type-only
import cannot pull a module into the bundle or into a cycle.

**Derive what a function hands back; do not restate it.** A prop built out of
another module's result is `Pick<ElevationSurface, 'view'>` or
`Omit<GlobeData, 'width' | 'height'>`, so a change at the source flows through
instead of needing to be found.

**A shape with no runtime cannot be tested at runtime.** When the shape itself
is the contract — the wire headers above — pin it with a compile-time check in
the `.test.ts` beside it: `container.test.ts` holds each header against a
literal written out from the format, and `npm run typecheck` is what runs it. A
field then cannot be added, removed, or given another type without saying so.

**The check compares the shape, not the key names.** `Equal<Flatten<PartHeader>,
WirePart>` sees `closed: boolean` become `closed: string`; a `keyof` comparison
sees a key appear or disappear and nothing else. `Flatten` walks the composition
away, one level of array included, because `Equal` reports two identical shapes
as different while one of them is still an intersection — that is a property of
the trick, not of the shape.

**Break it once.** A check that cannot fail proves nothing: change one field on
purpose, watch the compiler refuse the build, put it back. The same goes for a
runtime test — empty the body of the thing it covers and watch it go red.

**A cast is a claim, not a proof.** Outside a test that builds a value the type
forbids on purpose, `src/` has four, all in `open.ts`: three of them the claim
that `JSON.parse` returned what the type says, and one narrowing a payload's
`ArrayBufferLike` to `ArrayBuffer` so `crypto.subtle` will hash it. That is the edge and it is the only
place one is allowed; `as const` is not a cast, and `layout.test.ts`'s
`as unknown as ElevationGrid` is a refusal test earning its keep. Everywhere
else `unknown` goes in and a checked type comes out, with the error naming the
key that was wrong.

**A union that is branched on ends in `casesHandled`.** `check()` narrows `kind`
to `'lines'` once grid, polygons and points have returned, and
`if (kind !== 'lines') casesHandled(kind)` is what turns a fifth kind into a
build failure rather than a new kind validated as lines.

## Commands

```bash
npm install          # dev dependencies only; there are no runtime ones
npm run clean        # removes dist/ and .test-dist/
npm run build        # tsc -> dist/, with *.test.ts left out
npm run typecheck    # tsc --noEmit over src/ and the tests beside it
npm test             # builds dist/ and .test-dist/, then 105 checks on the data
npm run prepare-data # fill data/ from a source folder (see below)
```

Both builds empty their output folder first. `tsc` overwrites what it emits and
leaves everything else, so without that a renamed module stays in `dist/` and
ships beside the one that replaced it.

`npm test` compiles twice: `dist/` without the tests, which is what ships, and
`.test-dist/` with them, which is what runs. `node --test` takes one file at a
time here — almost every test opens the 69 MB grid, and the surface tests hold
half a gigabyte each.

## Constraints

- **No runtime dependencies.** `dependencies` stays empty. Nothing here may
  import three.js, or any renderer — output is typed arrays and nothing else.
- **ESM only.** `"type": "module"`, and relative imports carry the `.js`
  extension (`./grid.js`, not `./grid`).
- **Strict TypeScript**, `target: ES2022`, Node 18 and up, with
  `exactOptionalPropertyTypes` on: a key that is absent and a key set to
  `undefined` are different things on a wire. No `any` without a reason. No `!`
  in place of a check — the twenty-five in `march.ts` are not that, each indexes
  a typed array by a loop bound and the length is the proof. That is also why
  `noUncheckedIndexedAccess` stays off: it would demand a `!` on thirty-eight
  reads in `src/`, twenty-six of them in `ramp.ts`, and every one is an index
  the loop bound already proves.
- **The tests are the spec.** `npm test` checks numbers against an independent
  implementation, not just "it did not throw". If you change the tracer, the
  projection or the palette, a number moving is a decision you have to justify.
- **`data/index.json` is generated.** `scripts/prepare-data.mjs` writes it from
  what is on disk. Never hand-edit it, and never hand-add a dataset to it.

## Data

One grid ships, and it is committed: `terrain-10800`, 89.4 MB gzipped against
116.6 MB of payload. It is stored as `earthGeoData/2` — a small envelope plus a
gzipped `.bin.gz` beside it — which `prepare-data` writes out of a source folder
of `earthGeoData/1` files (the payload base64'd into the envelope).

```bash
EARTHGEO_SOURCE=/path/to/earthGeoData npm run prepare-data           # the shipped grid
EARTHGEO_SOURCE=/path/to/earthGeoData npm run prepare-data -- --all  # every resolution
```

The coarser Terrarium resolutions (1024, 2048, 4096, 5120, 7200) are opt-in that
way and are not committed. Sampling the shipped grid down is `divisor` at load
time, which is a read, not a file.

`data/index.json` is generated — never hand-edit it. The manifest records the
envelope, the payload path, the compressed size, the raw size and a SHA-256 of
the payload, and `npm test` checks all of them against what is on disk.

## Pull requests

Once the owner has asked for it to land, `main` takes changes only through a pull
request, so every change starts on a branch:

```bash
git switch -c what-you-are-doing
git commit -m "…"
git push -u origin what-you-are-doing
gh pr create --fill --draft
```

Open it as a **draft** and leave it a draft. Three clicks belong to the human and
never to you:

- **opening** anything other than a draft — `gh pr create --draft`, every time
- **marking it ready for review** — that click is what runs the review workflow
- **merging** — not the web button, not `gh pr merge`, not a push to `main`

Stop at a pushed branch and a draft pull request, then say what you did and wait.
The human marks it ready, reads the review, and merges it in the browser.

## Before you commit

```bash
npm run typecheck && npm test
```

All 105 checks pass, `data/` holds one envelope and one payload and nothing else,
and the diff contains no banner comments.
