/**
 * Bellhollow village lots, traced from the Hogwarts Legacy Hogsmeade map
 * (https://game-maps.com/HL/Map-Hogsmeade-Village.asp).
 *
 * North is −Z. East is +X. The playable square stays −120..+120.
 * The Three Broomsticks lot is our inn, kept at its current greybox footprint
 * so the inn work already approved does not move. Every other lot is placed
 * relative to that centre.
 */

export type LotKind = 'inn' | 'shop' | 'house' | 'pub' | 'outskirt' | 'landmark'

export type VillageLot = {
  id: string
  /** Hogsmeade name on the reference map. */
  source: string
  kind: LotKind
  x0: number
  z0: number
  x1: number
  z1: number
  floors: number
  wall: 'plaster' | 'timber' | 'stone'
  roof: 'clay' | 'slate' | 'stone'
  /** Street face and door centre on that face. */
  door: { side: 'n' | 's' | 'e' | 'w'; at: number }
  /** Optional second way out for combat shells. */
  back?: { side: 'n' | 's' | 'e' | 'w'; at: number }
  windows?: Partial<Record<'n' | 's' | 'e' | 'w', number[]>>
}

/** Inn centre on the Three Broomsticks lot. */
export const VILLAGE_ORIGIN = { x: 15, z: 13 }

/**
 * Named lots. Footprints are in world metres. The inn footprint is unchanged.
 * Surrounding shops follow the Hogsmeade streets: south gate, west to the Hog's Head,
 * north over the river, northeast to the square and Honeydukes.
 */
export const VILLAGE_LOTS: VillageLot[] = [
  {
    id: 'inn',
    source: 'The Three Broomsticks',
    kind: 'inn',
    x0: 8,
    z0: 6,
    x1: 22,
    z1: 20,
    floors: 3,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'w', at: 13 },
    back: { side: 'e', at: 17.6 },
    windows: { w: [8, 17], s: [12, 18], n: [12, 18] },
  },
  {
    id: 'ollivanders',
    source: "Ollivanders",
    kind: 'shop',
    x0: -12,
    z0: 10,
    x1: 0,
    z1: 18,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'e', at: 14 },
    back: { side: 'w', at: 14 },
    windows: { e: [12, 16], n: [-10, -4] },
  },
  {
    id: 'zonkos',
    source: "Zonko's Joke Shop",
    kind: 'shop',
    x0: 10,
    z0: -10,
    x1: 20,
    z1: 0,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: 15 },
    back: { side: 'n', at: 15 },
    windows: { s: [12, 18], e: [-6, -2] },
  },
  {
    id: 'spintwitches',
    source: 'Spintwitches Sporting Needs',
    kind: 'shop',
    x0: 10,
    z0: 28,
    x1: 20,
    z1: 38,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 'w', at: 33 },
    back: { side: 'e', at: 33 },
    windows: { w: [30, 36] },
  },
  {
    id: 'tomes',
    source: 'Tomes and Scrolls',
    kind: 'shop',
    x0: 6,
    z0: 48,
    x1: 18,
    z1: 60,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'n', at: 12 },
    back: { side: 's', at: 12 },
    windows: { n: [9, 15], e: [52, 56] },
  },
  {
    id: 'apothecary',
    source: "J. Pippin's Potions",
    kind: 'shop',
    x0: -30,
    z0: 6,
    x1: -16,
    z1: 18,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'e', at: 12 },
    back: { side: 'w', at: 12 },
    windows: { e: [9, 15], s: [-26, -20] },
  },
  {
    id: 'hogs-head',
    source: "Hog's Head",
    kind: 'pub',
    x0: -58,
    z0: 8,
    x1: -42,
    z1: 22,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 'e', at: 15 },
    back: { side: 'w', at: 15 },
    windows: { e: [12, 18], s: [-52, -46] },
  },
  {
    id: 'gladrags',
    source: 'Gladrags Wizardwear',
    kind: 'shop',
    x0: -2,
    z0: -24,
    x1: 12,
    z1: -12,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: 5 },
    // East back door — the north face drops toward the river.
    back: { side: 'e', at: -18 },
    windows: { s: [2, 8], e: [-20, -16] },
  },
  {
    id: 'snelling',
    source: "Madam Snelling's Tress Emporium",
    kind: 'shop',
    x0: -16,
    z0: -24,
    x1: -6,
    z1: -14,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'e', at: -19 },
    back: { side: 'w', at: -19 },
    windows: { e: [-22, -16] },
  },
  {
    id: 'honeydukes',
    source: 'Honeydukes',
    kind: 'shop',
    x0: 38,
    z0: -22,
    x1: 54,
    z1: -6,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'w', at: -14 },
    back: { side: 'e', at: -14 },
    windows: { w: [-18, -10], s: [42, 50] },
  },
  {
    id: 'steepley',
    source: 'Steepley and Sons',
    kind: 'shop',
    x0: 40,
    z0: -2,
    x1: 52,
    z1: 10,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'w', at: 4 },
    back: { side: 'e', at: 4 },
    windows: { w: [1, 7] },
  },
  {
    id: 'brood',
    source: 'Brood and Peck',
    kind: 'shop',
    // Kept north of the north-bridge deck so the south door is not under the span.
    x0: 6,
    z0: -60,
    x1: 18,
    z1: -48,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 's', at: 12 },
    back: { side: 'n', at: 12 },
    windows: { s: [9, 15] },
  },
  {
    id: 'magic-neep',
    source: 'The Magic Neep',
    kind: 'outskirt',
    // Kept south of the river arc so the stoop is not in the water.
    x0: -56,
    z0: -58,
    x1: -42,
    z1: -44,
    floors: 1,
    wall: 'timber',
    roof: 'clay',
    door: { side: 'e', at: -51 },
    back: { side: 's', at: -49 },
    windows: { e: [-54, -48] },
  },
  {
    id: 'dogweed',
    source: 'Dogweed and Deathcap',
    kind: 'outskirt',
    x0: 8,
    z0: -92,
    x1: 22,
    z1: -78,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 's', at: 15 },
    back: { side: 'n', at: 15 },
    windows: { s: [12, 18] },
  },
  {
    id: 'old-fool',
    source: 'The Old Fool',
    kind: 'landmark',
    x0: -74,
    z0: -62,
    x1: -60,
    z1: -48,
    floors: 1,
    wall: 'stone',
    roof: 'slate',
    door: { side: 'e', at: -55 },
    back: { side: 's', at: -67 },
    windows: { e: [-58, -52] },
  },
  {
    id: 'quill',
    source: "Scrivenshaft's Quill Shop",
    kind: 'shop',
    x0: 24,
    z0: -8,
    x1: 34,
    z1: 2,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'w', at: -3 },
    back: { side: 'e', at: -3 },
    windows: { w: [-6, 0] },
  },
  {
    id: 'post',
    source: 'Hogsmeade Post Office',
    kind: 'shop',
    x0: 24,
    z0: 4,
    x1: 34,
    z1: 14,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'w', at: 9 },
    back: { side: 'e', at: 9 },
    windows: { w: [6, 12] },
  },
  {
    id: 'cauldrons',
    source: "Ceridwen's Precarious Cauldrons",
    kind: 'shop',
    x0: -14,
    z0: 22,
    x1: -4,
    z1: 32,
    floors: 1,
    wall: 'timber',
    roof: 'clay',
    door: { side: 'e', at: 27 },
    back: { side: 'w', at: 27 },
    windows: { e: [24, 30] },
  },
  {
    id: 'square-house-a',
    source: 'Hogsmeade Square cottage',
    kind: 'house',
    x0: 28,
    z0: -28,
    x1: 36,
    z1: -18,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: 32 },
    back: { side: 'n', at: 32 },
  },
  {
    id: 'square-house-b',
    source: 'Hogsmeade Square cottage',
    kind: 'house',
    x0: 30,
    z0: 16,
    x1: 38,
    z1: 26,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'w', at: 21 },
    back: { side: 'e', at: 21 },
  },
  {
    id: 'west-cottage',
    source: 'West lane cottage',
    kind: 'house',
    x0: -40,
    z0: -6,
    x1: -30,
    z1: 6,
    floors: 1,
    wall: 'timber',
    roof: 'clay',
    door: { side: 'e', at: 0 },
    back: { side: 'w', at: 0 },
  },
  {
    id: 'south-cottage',
    source: 'South gate cottage',
    kind: 'house',
    x0: -6,
    z0: 36,
    x1: 4,
    z1: 46,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'e', at: 41 },
    back: { side: 'w', at: 41 },
  },
]

/** River arc north of the village, then west past the Hog's Head docks. */
export const VILLAGE_RIVER: Array<[number, number]> = [
  [90, -100],
  [70, -70],
  [48, -48],
  [20, -36],
  [-10, -34],
  [-40, -30],
  [-62, -10],
  [-70, 16],
  [-66, 48],
  [-50, 80],
  [-30, 110],
]

export const VILLAGE_FORD = { x: -70, z: 16, r: 8 }

/** Streets that meet at the inn, matching the Hogsmeade Y. */
export const VILLAGE_ROADS: Array<Array<[number, number]>> = [
  // South gate → inn west door
  [
    [12, 70],
    [12, 54],
    [8, 40],
    [6, 28],
    [5.5, 13],
  ],
  // Inn west face north to Zonko / Gladrags, then east onto the north bridge
  [
    [5.5, 13],
    [5, 2],
    [5, -12],
    [5, -28],
    [12, -28],
    [12, -38],
  ],
  // Across the north bridge to Brood and Peck, then Dogweed
  [
    [12, -38],
    [12, -48],
    [12, -70],
    [15, -85],
  ],
  // West to Pippin's and the Hog's Head
  [
    [5.5, 13],
    [-8, 12],
    [-22, 12],
    [-40, 14],
    [-50, 15],
  ],
  // Northeast to the square and Honeydukes
  [
    [22, 10],
    [30, 4],
    [36, -8],
    [42, -14],
    [48, -14],
  ],
  // East spur to Steepley
  [
    [30, 4],
    [36, 4],
    [42, 4],
  ],
  // West bridge to Magic Neep — ride the long deck west, then south on dry ground
  [
    [-22, 2],
    [-36, -12],
    [-48, -18],
    [-58, -18],
    [-60, -32],
    [-55, -48],
    [-49, -51],
  ],
  // Square loop
  [
    [36, -8],
    [32, -18],
    [28, -22],
  ],
]

export const VILLAGE_BRIDGES: Array<{ id: string; x: number; z: number; yaw: number }> = [
  { id: 'north', x: 12, z: -38, yaw: 0 },
  // Shifted west so the deck clears the river bend before the Magic Neep road turns south.
  { id: 'west', x: -48, z: -18, yaw: Math.PI / 2 },
  // West of the Hog's Head so the deck does not clip the pub shell.
  { id: 'docks', x: -70, z: 16, yaw: Math.PI / 2 },
]

/**
 * Hills inside the village so lots sit on different shelves.
 * Heights are added on top of the valley floor (~1.7 m).
 * Honeydukes / the square sit highest; the south gate stays lowest.
 */
export const VILLAGE_HILLS: Array<{ id: string; x: number; z: number; r: number; h: number }> = [
  { id: 'honeydukes', x: 44, z: -14, r: 24, h: 5.4 },
  { id: 'square-shelf', x: 30, z: -8, r: 16, h: 3.8 },
  { id: 'steepley', x: 48, z: 4, r: 14, h: 3.2 },
  { id: 'gladrags', x: 2, z: -18, r: 15, h: 3.5 },
  { id: 'zonkos', x: 14, z: -8, r: 12, h: 2.8 },
  { id: 'inn-shelf', x: 14, z: 14, r: 16, h: 2.4 },
  { id: 'pippin', x: -24, z: 10, r: 14, h: 2.1 },
  { id: 'hogs-head', x: -50, z: 14, r: 18, h: 1.6 },
  { id: 'north-bank', x: 12, z: -52, r: 26, h: 4.6 },
  { id: 'dogweed', x: 15, z: -86, r: 22, h: 7.2 },
  { id: 'magic-neep', x: -50, z: -52, r: 20, h: 3.6 },
  { id: 'old-fool', x: -68, z: -56, r: 16, h: 4.2 },
  { id: 'south-gate', x: 12, z: 52, r: 18, h: 1.1 },
  { id: 'spintwitches', x: 14, z: 32, r: 12, h: 1.8 },
  { id: 'east-heights', x: 82, z: -50, r: 28, h: 5.5 },
]

/** Tight side lanes — narrower than the main roads, often steeper between shelves. */
export const VILLAGE_ALLEYS: Array<Array<[number, number]>> = [
  // Behind the inn, climbing north toward Zonko
  [
    [20, 16],
    [20, 6],
    [20, -2],
    [18, -8],
  ],
  // East climb from the post spur up onto Honeydukes
  [
    [36, 2],
    [40, -4],
    [44, -10],
    [48, -14],
  ],
  // Between Gladrags and the riverbank
  [
    [4, -16],
    [0, -22],
    [-6, -26],
  ],
  // South gate cottage lane
  [
    [2, 40],
    [-2, 42],
    [-4, 48],
  ],
  // West lane up behind Pippin's toward the cottage
  [
    [-28, 8],
    [-34, 4],
    [-38, 0],
  ],
]

/** Dense forest stands (Forbidden Forest edge and village fringe). */
export const VILLAGE_FORESTS: Array<{ x: number; z: number; r: number; count: number }> = [
  { x: 40, z: -80, r: 30, count: 38 },
  { x: -20, z: -95, r: 26, count: 30 },
  { x: 80, z: -40, r: 24, count: 26 },
  { x: -90, z: -40, r: 22, count: 24 },
  { x: 70, z: 40, r: 20, count: 18 },
  { x: -70, z: 55, r: 18, count: 16 },
  { x: 10, z: -105, r: 22, count: 20 },
  { x: 95, z: -70, r: 20, count: 16 },
  { x: -55, z: -80, r: 18, count: 14 },
]

/** Rocky high ground west and northwest of the village. */
export const VILLAGE_RIDGES: Array<{ x: number; z: number; w: number; d: number; h: number }> = [
  { x: -90, z: -70, w: 28, d: 22, h: 9 },
  { x: -95, z: -20, w: 18, d: 30, h: 7 },
  { x: -85, z: 40, w: 16, d: 20, h: 6 },
  { x: 95, z: -90, w: 20, d: 18, h: 8 },
  { x: 20, z: -110, w: 40, d: 12, h: 10 },
]

/** Hand-placed boulders — clear of main doors, used as cover and silhouette. */
export const VILLAGE_BOULDERS: Array<{ x: number; z: number; w: number; d: number; h: number }> = [
  { x: 26, z: -32, w: 3.4, d: 2.6, h: 2.4 },
  { x: 56, z: 10, w: 2.8, d: 2.2, h: 1.9 },
  { x: -18, z: -30, w: 3.0, d: 2.4, h: 2.1 },
  { x: -38, z: -8, w: 2.4, d: 2.0, h: 1.7 },
  { x: 2, z: 2, w: 2.2, d: 1.8, h: 1.5 },
  { x: 22, z: 44, w: 2.6, d: 2.2, h: 1.8 },
  { x: -12, z: 52, w: 2.4, d: 2.0, h: 1.6 },
  { x: 68, z: -28, w: 3.6, d: 2.8, h: 2.6 },
  { x: 88, z: -58, w: 4.2, d: 3.2, h: 3.0 },
  { x: -78, z: -28, w: 3.8, d: 3.0, h: 2.8 },
  { x: -62, z: -68, w: 3.2, d: 2.6, h: 2.4 },
  { x: 8, z: -72, w: 2.8, d: 2.4, h: 2.0 },
  { x: 36, z: 68, w: 3.0, d: 2.4, h: 2.1 },
  { x: -28, z: 68, w: 2.6, d: 2.2, h: 1.8 },
  { x: 52, z: -48, w: 2.4, d: 2.0, h: 1.7 },
  { x: -8, z: -52, w: 14, d: 12, h: 10 },
  { x: 28, z: -56, w: 12, d: 10, h: 10 },
]

export const VILLAGE_SQUARE = { x: 34, z: -12, r: 8 }

/** Outdoor props that are not buildings — fountains, wells, pumps. */
export const VILLAGE_LANDMARKS: Array<{
  id: string
  kind: 'fountain' | 'well' | 'pump' | 'notice' | 'hitch'
  x: number
  z: number
}> = [
  { id: 'square-fountain', kind: 'fountain', x: 34, z: -12 },
  { id: 'inn-well', kind: 'well', x: 3.5, z: 18 },
  { id: 'south-well', kind: 'well', x: 8, z: 48 },
  { id: 'docks-pump', kind: 'pump', x: -72, z: 20 },
  { id: 'gate-notice', kind: 'notice', x: 9, z: 62 },
  { id: 'square-hitch', kind: 'hitch', x: 28, z: -16 },
  { id: 'west-hitch', kind: 'hitch', x: -36, z: 14 },
]

export function lotById(id: string) {
  return VILLAGE_LOTS.find((lot) => lot.id === id)
}

export function lotBySource(source: string) {
  return VILLAGE_LOTS.find((lot) => lot.source === source)
}
