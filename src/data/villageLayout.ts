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
  /**
   * Extra rectangles sharing the lot pad — L / T annexes for pubs and big shops.
   * Party-wall faces should omit doors and windows on the shared side.
   */
  wings?: Array<{ x0: number; z0: number; x1: number; z1: number }>
}

/** Inn centre on the Three Broomsticks lot. */
export const VILLAGE_ORIGIN = { x: 15, z: 13 }

/**
 * Named lots. Footprints are in world metres. The inn footprint is unchanged.
 *
 * Placement rules against the valley shelves:
 * - Terrace rows share a party wall (~0.2 m) where Hogsmeade shops abut.
 * - Alleys (~2–3 m) separate the inn from its neighbours.
 * - Outskirts (Dogweed, Magic Neep, Old Fool, Brood, Hog's Head) stand free.
 * - Footprints stay narrow on steep shelves; L-wings mark the big pub / sweets shop.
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
  // --- West High Street terrace: stacked N–S so every shop can face the street ---
  {
    id: 'apothecary',
    source: "J. Pippin's Potions",
    kind: 'shop',
    x0: -8,
    z0: 2,
    x1: 0,
    z1: 9.8,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'e', at: 6 },
    back: { side: 'w', at: 6 },
    windows: { e: [4, 8] },
  },
  {
    id: 'ollivanders',
    source: 'Ollivanders',
    kind: 'shop',
    x0: -8,
    z0: 10,
    x1: 0,
    z1: 17,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'e', at: 13.5 },
    back: { side: 'w', at: 13.5 },
    windows: { e: [12, 15] },
  },
  {
    id: 'cauldrons',
    source: "Ceridwen's Precarious Cauldrons",
    kind: 'shop',
    // Party wall with Ollivanders' north face.
    x0: -8,
    z0: 17.2,
    x1: 0,
    z1: 25,
    floors: 1,
    wall: 'timber',
    roof: 'clay',
    door: { side: 'e', at: 21 },
    back: { side: 'w', at: 21 },
    windows: { e: [19, 23] },
  },
  // --- Behind / north of the inn (alley, not attached) ---
  {
    id: 'zonkos',
    source: "Zonko's Joke Shop",
    kind: 'shop',
    x0: 10,
    z0: -6,
    x1: 18,
    z1: 2,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: 14 },
    back: { side: 'n', at: 14 },
    windows: { s: [12, 16], e: [-2, 0] },
  },
  // --- Riverbank terrace (party wall at x = -5), doors face the road south ---
  {
    id: 'snelling',
    source: "Madam Snelling's Tress Emporium",
    kind: 'shop',
    x0: -13,
    z0: -22,
    x1: -5.2,
    z1: -15,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: -9 },
    back: { side: 'w', at: -18.5 },
    windows: { s: [-11, -7] },
  },
  {
    id: 'gladrags',
    source: 'Gladrags Wizardwear',
    kind: 'shop',
    x0: -5,
    z0: -22,
    x1: 7,
    z1: -15,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: 1 },
    back: { side: 'e', at: -18.5 },
    windows: { s: [-2, 4], e: [-20, -17] },
  },
  // --- East High Street climb (post + quill terrace, then uphill shops) ---
  {
    id: 'post',
    source: 'Hogsmeade Post Office',
    kind: 'shop',
    x0: 24,
    z0: 7,
    x1: 32,
    z1: 15,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'w', at: 11 },
    back: { side: 'e', at: 11 },
    windows: { w: [9, 13] },
  },
  {
    id: 'quill',
    source: "Scrivenshaft's Quill Shop",
    kind: 'shop',
    // Party wall with the post office north face — climbs toward the square.
    x0: 24,
    z0: -1,
    x1: 32,
    z1: 6.8,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'w', at: 3 },
    back: { side: 'e', at: 3 },
    windows: { w: [1, 5] },
  },
  {
    id: 'steepley',
    source: 'Steepley and Sons',
    kind: 'shop',
    // Narrow deep shop on the east shelf — not attached to Honeydukes.
    x0: 42,
    z0: -2,
    x1: 50,
    z1: 6,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'w', at: 2 },
    back: { side: 'e', at: 2 },
    windows: { w: [0, 4] },
  },
  {
    id: 'honeydukes',
    source: 'Honeydukes',
    kind: 'shop',
    // Flatter NE shelf pad; west door free to the square; L-wing east for stock.
    x0: 38,
    z0: -16,
    x1: 50,
    z1: -7,
    floors: 2,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'w', at: -11.5 },
    back: { side: 'n', at: 44 },
    windows: { w: [-14, -9], s: [40, 46] },
    wings: [{ x0: 50, z0: -14, x1: 56, z1: -8 }],
  },
  {
    id: 'square-house-a',
    source: 'Hogsmeade Square cottage',
    kind: 'house',
    // Party wall with Honeydukes' south (+Z) face — west door and north back stay clear.
    x0: 40,
    z0: -6.8,
    x1: 50,
    z1: 1,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'w', at: -3 },
    back: { side: 'e', at: -3 },
  },
  {
    id: 'square-house-b',
    source: 'Hogsmeade Square cottage',
    kind: 'house',
    x0: 34,
    z0: 14,
    x1: 42,
    z1: 22,
    floors: 1,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'w', at: 18 },
    back: { side: 'e', at: 18 },
  },
  // --- South gate spine ---
  {
    id: 'spintwitches',
    source: 'Spintwitches Sporting Needs',
    kind: 'shop',
    x0: 9,
    z0: 26,
    x1: 17,
    z1: 34,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 'w', at: 30 },
    back: { side: 'e', at: 30 },
    windows: { w: [28, 32] },
  },
  {
    id: 'south-cottage',
    source: 'South gate cottage',
    kind: 'house',
    x0: -1,
    z0: 36,
    x1: 7,
    z1: 44,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'e', at: 40 },
    back: { side: 'w', at: 40 },
  },
  {
    id: 'tomes',
    source: 'Tomes and Scrolls',
    kind: 'shop',
    x0: 7,
    z0: 50,
    x1: 17,
    z1: 58,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'n', at: 12 },
    back: { side: 's', at: 12 },
    windows: { n: [9, 15] },
  },
  // --- West lane + Hog's Head (detached pub with docks wing) ---
  {
    id: 'west-cottage',
    source: 'West lane cottage',
    kind: 'house',
    x0: -34,
    z0: 9,
    x1: -26,
    z1: 17,
    floors: 1,
    wall: 'timber',
    roof: 'clay',
    door: { side: 'e', at: 13 },
    back: { side: 'w', at: 13 },
  },
  {
    id: 'hogs-head',
    source: "Hog's Head",
    kind: 'pub',
    x0: -62,
    z0: 10,
    x1: -50,
    z1: 20,
    floors: 2,
    wall: 'timber',
    roof: 'slate',
    door: { side: 'e', at: 15 },
    back: { side: 's', at: -56 },
    windows: { e: [12, 18], s: [-58, -54] },
    wings: [{ x0: -68, z0: 12, x1: -62, z1: 18 }],
  },
  // --- North of the bridge (free-standing) ---
  {
    id: 'brood',
    source: 'Brood and Peck',
    kind: 'shop',
    x0: 8,
    z0: -66,
    x1: 16,
    z1: -58,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 's', at: 12 },
    back: { side: 'n', at: 12 },
    windows: { s: [10, 14] },
  },
  {
    id: 'dogweed',
    source: 'Dogweed and Deathcap',
    kind: 'outskirt',
    x0: 8,
    z0: -90,
    x1: 18,
    z1: -82,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 's', at: 13 },
    back: { side: 'n', at: 13 },
    windows: { s: [10, 16] },
  },
  // --- Northwest outskirts (detached from each other) ---
  {
    id: 'magic-neep',
    source: 'The Magic Neep',
    kind: 'outskirt',
    x0: -54,
    z0: -60,
    x1: -45,
    z1: -52,
    floors: 1,
    wall: 'timber',
    roof: 'clay',
    door: { side: 'e', at: -56 },
    back: { side: 's', at: -49 },
    windows: { e: [-58, -54] },
  },
  {
    id: 'old-fool',
    source: 'The Old Fool',
    kind: 'landmark',
    x0: -72,
    z0: -64,
    x1: -63,
    z1: -55,
    floors: 1,
    wall: 'stone',
    roof: 'slate',
    door: { side: 'e', at: -59.5 },
    back: { side: 's', at: -67.5 },
    windows: { e: [-62, -57] },
  },
]

/**
 * River course: spring high in the NE mountains, through the village arc,
 * then out a SW gorge that merges into the rim cliffs.
 */
export const VILLAGE_RIVER: Array<[number, number]> = [
  [108, -112],
  [100, -104],
  [90, -96],
  [78, -78],
  [62, -62],
  [48, -48],
  [20, -36],
  [-10, -34],
  [-40, -30],
  [-62, -10],
  [-70, 16],
  [-74, 40],
  [-88, 68],
  [-100, 88],
  [-110, 104],
]

/** Quiet mill site on the west bank, south of the Magic Neep / away from the High Street. */
export const VILLAGE_WINDMILL = { x: -52, z: 58, yaw: 0.35 }

export const VILLAGE_FORD = { x: -70, z: 16, r: 8 }

/** Streets that meet at the inn, matching the Hogsmeade Y. */
export const VILLAGE_ROADS: Array<Array<[number, number]>> = [
  // South gate → inn west door
  [
    [12, 70],
    [12, 54],
    [8, 40],
    [6, 30],
    [5.5, 13],
  ],
  // Inn west face north past Zonko to the Gladrags terrace, then east onto the north bridge
  [
    [5.5, 13],
    [5, 2],
    [5, -12],
    [4, -18],
    [5, -28],
    [12, -28],
    [12, -38],
  ],
  // Across the north bridge to Brood and Peck, then Dogweed
  [
    [12, -38],
    [12, -48],
    [12, -62],
    [13, -86],
  ],
  // West High Street past Ollivanders / Pippin's to the Hog's Head
  [
    [5.5, 13],
    [2, 13.5],
    [-4, 13.5],
    [-14, 13.5],
    [-28, 14],
    [-48, 15],
  ],
  // Northeast climb: post / quill → square → Honeydukes
  [
    [22, 11],
    [23, 4],
    [30, 0],
    [34, -8],
    [36, -12],
    [40, -12],
  ],
  // East spur to Steepley
  [
    [30, 2],
    [36, 2],
    [41, 2],
  ],
  // West bridge to Magic Neep — ride the long deck west, then south on dry ground
  [
    [-22, 2],
    [-36, -12],
    [-48, -18],
    [-58, -18],
    [-60, -32],
    [-55, -48],
    [-49, -56],
  ],
  // Square loop under Honeydukes / cottage-a
  [
    [36, -8],
    [34, -12],
    [32, -16],
  ],
]

export const VILLAGE_BRIDGES: Array<{ id: string; x: number; z: number; yaw: number }> = [
  { id: 'north', x: 12, z: -38, yaw: 0 },
  // Shifted west so the deck clears the river bend before the Magic Neep road turns south.
  { id: 'west', x: -48, z: -18, yaw: Math.PI / 2 },
  // West of the Hog's Head so the deck does not clip the pub shell.
  { id: 'docks', x: -70, z: 16, yaw: Math.PI / 2 },
]

/** Tight side lanes — narrower than the main roads, often steeper between shelves. */
export const VILLAGE_ALLEYS: Array<Array<[number, number]>> = [
  // East of the inn, climbing past Post / Quill toward the square
  [
    [22.5, 16],
    [22.5, 8],
    [22.5, 2],
    [23, -2],
  ],
  // East climb from Steepley up onto Honeydukes
  [
    [40, 2],
    [42, -4],
    [44, -8],
    [40, -12],
  ],
  // Between Gladrags terrace and the riverbank
  [
    [4, -14],
    [2, -18],
    [-2, -24],
  ],
  // South gate cottage lane
  [
    [4, 38],
    [0, 40],
    [2, 48],
  ],
  // West lane behind Pippin's toward the west cottage
  [
    [-22, 10],
    [-28, 12],
    [-32, 13],
  ],
  // Inn north alley to Zonko
  [
    [14, 5.5],
    [14, 2],
    [14, -1],
  ],
]

/** Dense forest stands (Forbidden Forest edge and village fringe). */
export const VILLAGE_FORESTS: Array<{ x: number; z: number; r: number; count: number }> = [
  { x: 40, z: -80, r: 32, count: 52 },
  { x: -20, z: -95, r: 30, count: 48 },
  { x: 80, z: -40, r: 28, count: 44 },
  { x: -90, z: -40, r: 28, count: 42 },
  { x: 78, z: 48, r: 26, count: 40 },
  { x: -78, z: 58, r: 26, count: 38 },
  { x: 10, z: -105, r: 26, count: 36 },
  { x: 98, z: -72, r: 24, count: 34 },
  { x: -58, z: -85, r: 24, count: 32 },
  { x: 95, z: 20, r: 22, count: 30 },
  { x: -100, z: 10, r: 22, count: 28 },
  { x: 55, z: 95, r: 24, count: 34 },
  { x: -40, z: 98, r: 24, count: 32 },
  { x: 100, z: 85, r: 20, count: 26 },
  { x: -95, z: 90, r: 20, count: 26 },
]

/** Rocky high ground on the map rim. */
export const VILLAGE_RIDGES: Array<{ x: number; z: number; w: number; d: number; h: number }> = [
  { x: -90, z: -70, w: 30, d: 24, h: 11 },
  { x: -98, z: -20, w: 20, d: 32, h: 9 },
  { x: -88, z: 42, w: 18, d: 22, h: 8 },
  { x: 96, z: -88, w: 22, d: 20, h: 10 },
  { x: 20, z: -108, w: 44, d: 14, h: 12 },
  { x: 100, z: 30, w: 16, d: 28, h: 9 },
  { x: -100, z: 75, w: 18, d: 22, h: 8 },
  { x: 70, z: 100, w: 28, d: 16, h: 9 },
  { x: -30, z: 105, w: 26, d: 14, h: 8 },
  { x: 105, z: -30, w: 14, d: 24, h: 8 },
]

/** Hand-placed boulders — cover and silhouette, denser on the rim. */
export const VILLAGE_BOULDERS: Array<{ x: number; z: number; w: number; d: number; h: number }> = [
  { x: 26, z: -32, w: 3.4, d: 2.6, h: 2.4 },
  { x: 56, z: 10, w: 2.8, d: 2.2, h: 1.9 },
  { x: -18, z: -30, w: 3.0, d: 2.4, h: 2.1 },
  { x: -38, z: -8, w: 2.4, d: 2.0, h: 1.7 },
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
  // Rim cover clusters
  { x: 92, z: -20, w: 3.4, d: 2.8, h: 2.6 },
  { x: 98, z: 55, w: 4.0, d: 3.2, h: 3.1 },
  { x: 72, z: 88, w: 3.2, d: 2.6, h: 2.4 },
  { x: 40, z: 100, w: 3.6, d: 2.8, h: 2.8 },
  { x: -55, z: 95, w: 3.4, d: 2.8, h: 2.5 },
  { x: -92, z: 60, w: 3.8, d: 3.0, h: 2.9 },
  { x: -105, z: 25, w: 3.2, d: 2.6, h: 2.4 },
  { x: -96, z: -55, w: 4.2, d: 3.4, h: 3.2 },
  { x: -70, z: -98, w: 3.0, d: 2.4, h: 2.2 },
  { x: 15, z: -100, w: 3.4, d: 2.8, h: 2.6 },
  { x: 60, z: -95, w: 3.6, d: 2.8, h: 2.7 },
  { x: 105, z: -45, w: 3.2, d: 2.6, h: 2.5 },
  { x: 85, z: 12, w: 2.8, d: 2.4, h: 2.1 },
  { x: -85, z: 5, w: 3.0, d: 2.4, h: 2.2 },
]

/**
 * Fringe POIs — shacks and wells on the approachable rim; caves punched into ridge rock;
 * only a couple of abandoned camps. Dressing only (not combat shells).
 */
export const VILLAGE_EDGE_SITES: Array<{
  id: string
  kind: 'shack' | 'cave' | 'camp' | 'well'
  x: number
  z: number
  yaw: number
}> = [
  // Shacks — scattered foothill pockets inside the rim.
  { id: 'ne-shack', kind: 'shack', x: 86, z: -58, yaw: -0.7 },
  { id: 'ne-shack-b', kind: 'shack', x: 98, z: -38, yaw: -1.2 },
  { id: 'n-shack', kind: 'shack', x: -28, z: -96, yaw: 0.25 },
  { id: 'n-shack-b', kind: 'shack', x: 22, z: -98, yaw: -0.4 },
  { id: 'nw-shack', kind: 'shack', x: -82, z: -88, yaw: 1.0 },
  { id: 'w-shack', kind: 'shack', x: -96, z: -8, yaw: 1.4 },
  { id: 'sw-shack', kind: 'shack', x: -96, z: 48, yaw: -0.2 },
  { id: 's-shack', kind: 'shack', x: 48, z: 92, yaw: -1.1 },
  { id: 'se-shack', kind: 'shack', x: 88, z: 78, yaw: 2.2 },
  // Caves — mouths face inward; builders nest them into the ridge rock.
  { id: 'nw-cave', kind: 'cave', x: -90, z: -70, yaw: 0.9 },
  { id: 'n-cave', kind: 'cave', x: 18, z: -108, yaw: 0.05 },
  { id: 'ne-cave', kind: 'cave', x: 96, z: -88, yaw: -2.2 },
  { id: 'e-cave', kind: 'cave', x: 105, z: 28, yaw: Math.PI },
  { id: 'se-cave', kind: 'cave', x: 100, z: 70, yaw: -2.5 },
  { id: 'sw-cave', kind: 'cave', x: -105, z: 55, yaw: 0.55 },
  // Sparse camps.
  { id: 'sw-camp', kind: 'camp', x: -70, z: 88, yaw: -0.35 },
  { id: 'ne-camp', kind: 'camp', x: 68, z: -88, yaw: 0.55 },
  // Fringe wells.
  { id: 'ne-well', kind: 'well', x: 78, z: -48, yaw: 0 },
  { id: 'nw-well', kind: 'well', x: -72, z: -78, yaw: 0 },
  { id: 's-well', kind: 'well', x: 28, z: 88, yaw: 0 },
  { id: 'w-well', kind: 'well', x: -92, z: 48, yaw: 0 },
]

export const VILLAGE_SQUARE = { x: 34, z: -11, r: 7.5 }

/** Outdoor props that are not buildings — fountains, wells, pumps. */
export const VILLAGE_LANDMARKS: Array<{
  id: string
  kind: 'fountain' | 'well' | 'pump' | 'notice' | 'hitch'
  x: number
  z: number
}> = [
  { id: 'square-fountain', kind: 'fountain', x: 34, z: -11 },
  { id: 'inn-well', kind: 'well', x: 3.5, z: 18 },
  { id: 'south-well', kind: 'well', x: 8, z: 48 },
  { id: 'docks-pump', kind: 'pump', x: -72, z: 20 },
  { id: 'gate-notice', kind: 'notice', x: 9, z: 62 },
  { id: 'square-hitch', kind: 'hitch', x: 28, z: -15 },
  { id: 'west-hitch', kind: 'hitch', x: -30, z: 14 },
]

export function lotById(id: string) {
  return VILLAGE_LOTS.find((lot) => lot.id === id)
}

export function lotBySource(source: string) {
  return VILLAGE_LOTS.find((lot) => lot.source === source)
}
