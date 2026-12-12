/**
 * Bellhollow village lots, traced from the Hogwarts Legacy Hogsmeade map
 * (https://game-maps.com/HL/Map-Hogsmeade-Village.asp).
 *
 * Human map doc (authority for agents): docs/bellhollow/VILLAGE-MAP.md
 * Building art packs: docs/bellhollow/BUILDING-PIPELINE.md
 *
 * North is −Z. East is +X. The playable square stays −120..+120.
 * The Three Broomsticks lot is our inn; its footprint does not move without
 * updating VILLAGE-MAP + tests. Every other lot is relative to that centre.
 * Exact numbers here win if a markdown table drifts.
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
  /**
   * Yaw in radians around the footprint centre. 0 keeps the AABB axis-aligned;
   * non-zero builds a twisted shell so the village is not a card-grid.
   */
  yaw?: number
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
    // Temporary isolation gap south of Ollivanders for facade testing.
    z1: 7.5,
    floors: 2,
    wall: 'plaster',
    roof: 'slate',
    // Doors sit in the north clear half; stair well owns the SW corner.
    door: { side: 'e', at: 3.5 },
    back: { side: 'w', at: 3.5 },
    // Window south of the door lane; keep clear of the E–W door bay.
    windows: { e: [6.0] },
  },
  {
    id: 'ollivanders',
    source: 'Ollivanders',
    kind: 'shop',
    x0: -8,
    z0: 10,
    x1: 0,
    z1: 17,
    floors: 2,
    wall: 'plaster',
    roof: 'slate',
    // Doors sit in the north clear half; stair well owns the SW corner.
    door: { side: 'e', at: 11.2 },
    back: { side: 'w', at: 11.2 },
    // Window south of the door lane; keep clear of the E–W door bay.
    windows: { e: [14.5] },
  },
  {
    id: 'cauldrons',
    source: "Ceridwen's Precarious Cauldrons",
    kind: 'shop',
    // Temporary isolation gap north of Ollivanders for facade testing (~2.5 m).
    x0: -8,
    z0: 19.5,
    x1: 0,
    z1: 27.3,
    floors: 2,
    wall: 'timber',
    roof: 'clay',
    // Doors sit in the north clear half; stair well owns the SW corner.
    door: { side: 'e', at: 21.2 },
    back: { side: 'w', at: 21.2 },
    windows: { e: [20.2, 23.0] },
  },
  // --- Behind / north of the inn (sideways E–W court shop) ---
  {
    id: 'zonkos',
    source: "Zonko's Joke Shop",
    kind: 'shop',
    x0: 8,
    z0: -6,
    x1: 20,
    z1: 0,
    floors: 3,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: 14 },
    back: { side: 'n', at: 14 },
    windows: { s: [11, 17], n: [11, 17] },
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
    floors: 2,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: -9 },
    // West back door clears the NW stair well (stair owns ~-21.1..-17.3).
    back: { side: 'w', at: -16.2 },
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
    floors: 3,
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
    floors: 2,
    wall: 'plaster',
    roof: 'slate',
    // North clear half; SW stair well on 2-storey shells.
    door: { side: 'w', at: 8.7 },
    back: { side: 'e', at: 8.7 },
    windows: { w: [7.5, 10] },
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
    floors: 2,
    wall: 'plaster',
    roof: 'clay',
    // North clear half; SW stair well on 2-storey shells.
    door: { side: 'w', at: 0.6 },
    back: { side: 'e', at: 0.6 },
    windows: { w: [-0.4, 2] },
  },
  {
    id: 'steepley',
    source: 'Steepley and Sons',
    kind: 'shop',
    // East rim of the plaza terrace — door opens onto the green.
    x0: 46,
    z0: -3,
    x1: 54,
    z1: 5,
    floors: 2,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'w', at: 0 },
    back: { side: 'e', at: 0 },
    windows: { w: [-2, 2] },
    yaw: 0.18,
  },
  {
    id: 'honeydukes',
    source: 'Honeydukes',
    kind: 'shop',
    // North rim of the same terrace as the fountain — south doors onto the green.
    x0: 28,
    z0: -28,
    x1: 40,
    z1: -20,
    floors: 2,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 's', at: 34 },
    back: { side: 'n', at: 34 },
    windows: { s: [30, 38], e: [-26, -22] },
    wings: [{ x0: 40, z0: -26, x1: 46, z1: -20 }],
  },
  {
    id: 'square-house-a',
    source: 'Hogsmeade Square cottage',
    kind: 'house',
    // Northwest rim — clear of Zonko's shell, door faces the fountain.
    x0: 16,
    z0: -20,
    x1: 23,
    z1: -12,
    floors: 2,
    wall: 'plaster',
    roof: 'clay',
    // North clear half; SW stair well on 2-storey shells.
    door: { side: 'e', at: -18.3 },
    back: { side: 'w', at: -18.3 },
    windows: { e: [-19.5, -17] },
  },
  {
    id: 'square-house-b',
    source: 'Hogsmeade Square cottage',
    kind: 'house',
    // South rim east of Post/Quill — door faces the fountain.
    x0: 34,
    z0: 5,
    x1: 43,
    z1: 12,
    floors: 2,
    wall: 'plaster',
    roof: 'clay',
    door: { side: 'n', at: 38.5 },
    back: { side: 's', at: 38.5 },
    windows: { n: [36, 41] },
  },
  {
    id: 'square-house-c',
    source: 'Hogsmeade Square cottage',
    kind: 'house',
    // East rim — door faces the fountain.
    x0: 44,
    z0: -16,
    x1: 52,
    z1: -8,
    floors: 2,
    wall: 'timber',
    roof: 'clay',
    // North clear half; SW stair well on 2-storey shells.
    door: { side: 'w', at: -14.3 },
    back: { side: 'e', at: -14.3 },
    windows: { w: [-15.5, -13] },
  },
  {
    id: 'square-house-d',
    source: 'Hogsmeade Square cottage',
    kind: 'house',
    // Southeast corner — clear of Steepley, slight twist toward the green.
    x0: 48,
    z0: 7,
    x1: 56,
    z1: 14,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'w', at: 0 },
    back: { side: 'e', at: 0 },
    yaw: -0.28,
  },
  // --- South gate spine ---
  {
    id: 'spintwitches',
    source: 'Spintwitches Sporting Needs',
    kind: 'shop',
    // East of the south-gate road so the spine stays clear.
    x0: 16,
    z0: 28,
    x1: 26,
    z1: 34,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 'w', at: 0 },
    back: { side: 'e', at: 0 },
    windows: { w: [-2, 2] },
    yaw: 0.18,
  },
  {
    id: 'south-cottage',
    source: 'South gate cottage',
    kind: 'house',
    // West of the south-gate road.
    x0: -12,
    z0: 38,
    x1: -2,
    z1: 46,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'e', at: 0 },
    back: { side: 'w', at: 0 },
    yaw: -0.35,
  },
  {
    id: 'tomes',
    source: 'Tomes and Scrolls',
    kind: 'shop',
    // East of the south spine, door facing the road.
    x0: 18,
    z0: 50,
    x1: 30,
    z1: 58,
    floors: 1,
    wall: 'plaster',
    roof: 'slate',
    door: { side: 'w', at: 0 },
    back: { side: 'e', at: 0 },
    windows: { w: [-3, 3] },
    yaw: 0.16,
  },
  // --- West lane cottage (village bank) ---
  {
    id: 'west-cottage',
    source: 'West lane cottage',
    kind: 'house',
    x0: -36,
    z0: 8,
    x1: -28,
    z1: 16,
    floors: 1,
    wall: 'timber',
    roof: 'clay',
    door: { side: 'e', at: 0 },
    back: { side: 'w', at: 0 },
    yaw: 0.35,
  },
  {
    id: 'hogs-head',
    source: "Hog's Head",
    kind: 'pub',
    // Far bank west of the docks bridge — door faces the deck with a clear approach.
    x0: -94,
    z0: 10,
    x1: -82,
    z1: 20,
    floors: 2,
    wall: 'timber',
    roof: 'slate',
    door: { side: 'e', at: 15 },
    back: { side: 's', at: -88 },
    windows: { e: [12, 18], s: [-90, -86] },
    wings: [{ x0: -98, z0: 12, x1: -94, z1: 18 }],
  },
  // --- NE hill hideout: small timber shell north of the river, veiled by trees ---
  {
    id: 'ne-overlook',
    source: 'Overlook Cottage',
    kind: 'house',
    // High NE shelf — west windows look down on the square; trees cloak the approach.
    x0: 88,
    z0: -52,
    x1: 93,
    z1: -47,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 'e', at: -49.5 },
    back: { side: 's', at: 90.5 },
    windows: { w: [-51, -48] },
  },
  // --- North of the bridge: Brood sits east of the road, twisted sideways ---
  {
    id: 'brood',
    source: 'Brood and Peck',
    kind: 'shop',
    // East of the north-bridge spur, south of the whisperwood LOS veil rock.
    x0: 24,
    z0: -72,
    x1: 36,
    z1: -62,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 'w', at: 0 },
    back: { side: 'e', at: 0 },
    windows: { w: [-2, 2] },
    yaw: 0.22,
  },
  {
    id: 'dogweed',
    source: 'Dogweed and Deathcap',
    kind: 'outskirt',
    x0: 6,
    z0: -92,
    x1: 18,
    z1: -84,
    floors: 1,
    wall: 'timber',
    roof: 'slate',
    door: { side: 's', at: 0 },
    back: { side: 'n', at: 0 },
    windows: { s: [-3, 3] },
    yaw: -0.35,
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
    door: { side: 'e', at: 0 },
    back: { side: 's', at: 0 },
    windows: { e: [-2, 2] },
    yaw: -0.5,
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
    door: { side: 'e', at: 0 },
    back: { side: 's', at: 0 },
    windows: { e: [-2, 2] },
    yaw: 0.35,
  },
]

/**
 * River course: spring high in the NE mountains, through the village arc,
 * then downhill into a south rim lake (the water never climbs again).
 */
export const VILLAGE_RIVER: Array<[number, number]> = [
  [108, -112],
  [100, -104],
  [90, -96],
  [78, -78],
  [62, -62],
  [52, -54],
  [28, -44],
  [4, -40],
  [-22, -36],
  [-40, -28],
  [-48, -18],
  [-58, -2],
  [-68, 10],
  [-70, 16],
  // Swing west of the farm district, then south past the windmill into the lake.
  [-80, 36],
  [-74, 58],
  [-52, 76],
  [-22, 88],
  [8, 92],
]

/** Terminal lake where the river ends against the south rim. */
export const VILLAGE_LAKE = { x: 12, z: 94, r: 17 }

/** Quiet mill site on the west bank, south of the Magic Neep / away from the High Street. */
export const VILLAGE_WINDMILL = { x: -52, z: 58, yaw: 0.35 }

export const VILLAGE_FORD = { x: -70, z: 16, r: 8 }

/**
 * Connected village streets — every polyline meets another at a junction.
 * No dead runs to the lake; west bridge ties into High Street.
 */
export const VILLAGE_ROADS: Array<Array<[number, number]>> = [
  // South gate notice → Tomes west door → inn (no dead-end spur)
  [
    [12, 58],
    [12, 54],
    [17.5, 53],
  ],
  [
    [12, 54],
    [12, 48],
    [8, 36],
    [6, 24],
    [5.5, 13],
  ],
  // Inn north through the Zonko/Gladrags courtyard onto the north bridge south bank
  [
    [5.5, 13],
    [5, 2],
    [5, -12],
    [4, -18],
    [5, -28],
    [12, -28],
    [12, -30],
  ],
  // North bridge far bank → Brood spur → Dogweed (crossing is the stone bridge deck)
  [
    [12, -46],
    [12, -48],
    [12, -56],
    [13, -86],
  ],
  [
    [12, -56],
    [18, -60],
    [24, -66],
    [28, -67],
  ],
  // West High Street: inn → Pippin's / Ollivanders → west cottage junction
  [
    [5.5, 13],
    [2, 13.2],
    [-4, 13.2],
    [-14, 13.5],
    [-28, 14],
  ],
  // Junction → NW west-bridge east bank (meets the deck end)
  [
    [-28, 14],
    [-30, 4],
    [-34, -6],
    [-40, -14],
    [-36, -18],
  ],
  // West bridge far bank → Magic Neep (crossing is the stone bridge deck)
  [
    [-60.5, -18],
    [-58, -22],
    [-58, -26],
    [-56, -36],
    [-54, -46],
    [-50, -54],
    [-46, -56],
  ],
  // Junction → docks-bridge east bank (meets the deck end)
  [
    [-28, 14],
    [-42, 15],
    [-58, 16],
    [-63.5, 16],
  ],
  // Docks bridge far bank → Hog's Head (crossing is the stone bridge deck)
  [
    [-84.5, 16],
    [-82, 15],
  ],
  // Inn climb to the plaza west apron
  [
    [5.5, 13],
    [16, 12],
    [22, 6],
    [26, 0],
    [28, -6],
    [30, -8],
  ],
  // Plaza ring — passes the fountain and the cottage doors
  [
    [30, -8],
    [34, -8],
    [34, -16],
    [42, -12],
    [44, -4],
    [40, 2],
    [32, 4],
    [26, 0],
    [26, -8],
    [30, -8],
  ],
  // Short stub from the ring to Honeydukes' south door
  [
    [34, -16],
    [34, -20],
  ],
  // Short stub from the ring to Steepley
  [
    [44, -4],
    [48, 0],
  ],
]

export const VILLAGE_BRIDGES: Array<{ id: string; x: number; z: number; yaw: number }> = [
  { id: 'north', x: 12, z: -38, yaw: 0 },
  // Shifted west so the deck clears the river bend before the Magic Neep road turns south.
  { id: 'west', x: -48, z: -18, yaw: Math.PI / 2 },
  // Long deck from the east bank onto the Hog's Head door approach.
  { id: 'docks', x: -74, z: 16, yaw: Math.PI / 2 },
]

/** Tight side lanes — narrower than the main roads, often steeper between shelves. */
export const VILLAGE_ALLEYS: Array<Array<[number, number]>> = [
  // East of the inn, climbing past Post / Quill onto the plaza ring
  [
    [22.5, 16],
    [22.5, 8],
    [24, 2],
    [26, -4],
    [28, -6],
  ],
  // Between Gladrags terrace and the riverbank
  [
    [4, -14],
    [2, -18],
    [-2, -24],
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
    [14, 3],
    [14, 1],
  ],
]

/** Dense forest stands (Forbidden Forest edge and village fringe). */
export const VILLAGE_FORESTS: Array<{ x: number; z: number; r: number; count: number }> = [
  { x: 40, z: -80, r: 36, count: 78 },
  { x: -20, z: -95, r: 34, count: 72 },
  { x: 80, z: -40, r: 32, count: 70 },
  { x: 90, z: -55, r: 18, count: 42 },
  { x: -90, z: -40, r: 32, count: 64 },
  { x: 78, z: 48, r: 30, count: 58 },
  { x: -78, z: 58, r: 30, count: 56 },
  { x: 10, z: -105, r: 30, count: 54 },
  { x: 98, z: -72, r: 28, count: 52 },
  { x: -58, z: -85, r: 28, count: 50 },
  { x: 95, z: 20, r: 26, count: 46 },
  { x: -100, z: 10, r: 26, count: 44 },
  { x: 55, z: 95, r: 28, count: 50 },
  { x: -40, z: 98, r: 28, count: 48 },
  { x: 100, z: 85, r: 24, count: 40 },
  { x: -95, z: 90, r: 24, count: 40 },
  { x: 60, z: -60, r: 22, count: 46 },
  { x: -70, z: -70, r: 22, count: 44 },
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
  // Keep heavy rock off the plaza / High Street — cover lives on the fringe.
  { x: 56, z: 18, w: 2.8, d: 2.2, h: 1.9 },
  { x: -38, z: -8, w: 2.4, d: 2.0, h: 1.7 },
  { x: 22, z: 48, w: 2.6, d: 2.2, h: 1.8 },
  { x: -16, z: 56, w: 2.4, d: 2.0, h: 1.6 },
  { x: 68, z: -28, w: 3.6, d: 2.8, h: 2.6 },
  { x: 96, z: -62, w: 4.2, d: 3.2, h: 3.0 },
  { x: -78, z: -28, w: 3.8, d: 3.0, h: 2.8 },
  { x: -62, z: -68, w: 3.2, d: 2.6, h: 2.4 },
  { x: 8, z: -72, w: 2.8, d: 2.4, h: 2.0 },
  { x: 36, z: 72, w: 3.0, d: 2.4, h: 2.1 },
  { x: -28, z: 72, w: 2.6, d: 2.2, h: 1.8 },
  { x: 52, z: -52, w: 2.4, d: 2.0, h: 1.7 },
  { x: -8, z: -52, w: 14, d: 12, h: 10 },
  { x: 44, z: -52, w: 10, d: 8, h: 8 },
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
  { id: 's-shack', kind: 'shack', x: 62, z: 102, yaw: -1.1 },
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
  { id: 's-well', kind: 'well', x: 68, z: 100, yaw: 0 },
  { id: 'w-well', kind: 'well', x: -92, z: 48, yaw: 0 },
]

/** Village green — one terrace shared with the ring of shops around it. */
export const VILLAGE_SQUARE = { x: 34, z: -8, r: 11 }

/** Outdoor props that are not buildings — fountains, wells, pumps. */
export const VILLAGE_LANDMARKS: Array<{
  id: string
  kind: 'fountain' | 'well' | 'pump' | 'notice' | 'hitch'
  x: number
  z: number
}> = [
  { id: 'square-fountain', kind: 'fountain', x: 34, z: -8 },
  { id: 'inn-well', kind: 'well', x: 3.5, z: 18 },
  { id: 'south-well', kind: 'well', x: 8, z: 48 },
  { id: 'docks-pump', kind: 'pump', x: -80, z: 19 },
  { id: 'gate-notice', kind: 'notice', x: 10, z: 56 },
  { id: 'square-hitch', kind: 'hitch', x: 28, z: -18 },
  { id: 'west-hitch', kind: 'hitch', x: -22, z: 12 },
]

export function lotById(id: string) {
  return VILLAGE_LOTS.find((lot) => lot.id === id)
}

export function lotBySource(source: string) {
  return VILLAGE_LOTS.find((lot) => lot.source === source)
}
