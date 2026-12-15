/** Hinged door leaves. The mesh and the collider both rotate about the hinge, not the leaf center. */

export type DoorSpec = {
  id: string
  building: string
  floor: number
  hx: number
  hy: number
  hz: number
  /** Yaw when the leaf lies in the opening. Local +X runs from the hinge across the clear width. */
  closed: number
  /** Yaw when the leaf has swung about 95 degrees into a free side of the frame. */
  open: number
  /** The other swing, so the leaf can open inward or outward. */
  openAlt?: number
  width: number
  height: number
  thick: number
}

export type DoorBody = { x: number; z: number; feet: number; body: number; r: number; alive: boolean }

export type DoorState = {
  spec: DoorSpec
  angle: number
  target: number
  moving: boolean
  blocked: boolean
}

export type DoorCue = { id: string; x: number; z: number; kind: 'hinge' | 'latch' | 'shut' }

const OPEN_ARC = (95 * Math.PI) / 180
const SWING_TIME = 0.45

let doors: DoorState[] = []

export function resetDoors(specs: DoorSpec[]) {
  doors = specs.map((spec) => ({
    spec,
    angle: spec.closed,
    target: spec.closed,
    moving: false,
    blocked: false,
  }))
}

export function doorStates() {
  return doors
}

export function doorById(id: string) {
  return doors.find((door) => door.spec.id === id) ?? null
}

/** Leave every leaf open. Traversal tests use this so a closed leaf is not a surprise wall. */
export function openAllDoors() {
  for (const door of doors) {
    door.angle = door.spec.open
    door.target = door.spec.open
    door.moving = false
    door.blocked = false
  }
}

export function toggleDoor(id: string) {
  const door = doorById(id)
  if (!door) return
  const towardOpen = Math.abs(door.target - door.spec.open) <= Math.abs(door.target - door.spec.closed)
  door.target = towardOpen ? door.spec.closed : door.spec.open
}

/** Shut a door, or swing it away from the person standing at (x, z). */
export function openAway(id: string, x: number, z: number) {
  const door = doorById(id)
  if (!door || door.spec.openAlt == null) {
    toggleDoor(id)
    return
  }
  const shut = Math.abs(door.target - door.spec.closed) < 0.12
  if (!shut) {
    door.target = door.spec.closed
    return
  }
  const reach = door.spec.width * 0.5
  const score = (yaw: number) => {
    const cx = door.spec.hx + Math.cos(yaw) * reach
    const cz = door.spec.hz - Math.sin(yaw) * reach
    return Math.hypot(cx - x, cz - z)
  }
  door.target = score(door.spec.open) >= score(door.spec.openAlt) ? door.spec.open : door.spec.openAlt
}

export function requestOpen(id: string) {
  const door = doorById(id)
  if (!door) return
  door.target = door.spec.open
}

export function doorCenter(door: DoorState) {
  const yaw = door.angle
  const reach = door.spec.width * 0.5
  return {
    x: door.spec.hx + Math.cos(yaw) * reach,
    z: door.spec.hz - Math.sin(yaw) * reach,
    y: door.spec.hy + door.spec.height * 0.5,
  }
}

export function doorIsOpen(door: DoorState) {
  return Math.abs(door.angle - door.spec.open) < 0.12 && Math.abs(door.target - door.spec.open) < 0.08
}

function toLocal(x: number, z: number, spec: DoorSpec, yaw: number) {
  const dx = x - spec.hx
  const dz = z - spec.hz
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return { lx: dx * c - dz * s, lz: dx * s + dz * c, c, s }
}

function verticalOverlap(feet: number, body: number, spec: DoorSpec) {
  const top = feet + body
  return top > spec.hy + 0.08 && feet < spec.hy + spec.height - 0.05
}

/** Circle against the leaf's oriented rectangle, expanded by radius. */
export function circleHitsLeaf(x: number, z: number, r: number, spec: DoorSpec, yaw: number) {
  const { lx, lz } = toLocal(x, z, spec, yaw)
  const minX = -r
  const maxX = spec.width + r
  const minZ = -spec.thick / 2 - r
  const maxZ = spec.thick / 2 + r
  return lx >= minX && lx <= maxX && lz >= minZ && lz <= maxZ
}

function pushLeaf(x: number, z: number, r: number, spec: DoorSpec, yaw: number) {
  const local = toLocal(x, z, spec, yaw)
  const { lx, lz, c, s } = local
  const minX = -r
  const maxX = spec.width + r
  const minZ = -spec.thick / 2 - r
  const maxZ = spec.thick / 2 + r
  if (lx < minX || lx > maxX || lz < minZ || lz > maxZ) return null
  const px = Math.min(lx - minX, maxX - lx)
  const pz = Math.min(lz - minZ, maxZ - lz)
  let nlx = lx
  let nlz = lz
  if (px < pz) nlx = lx < spec.width * 0.5 ? minX : maxX
  else nlz = lz < 0 ? minZ : maxZ
  const dlx = nlx - lx
  const dlz = nlz - lz
  return { x: x + dlx * c + dlz * s, z: z - dlx * s + dlz * c, pen: Math.min(px, pz) }
}

export function pushOutOfDoors(x: number, z: number, r: number, feet: number, body: number) {
  let nx = x
  let nz = z
  let worst = 0
  for (const door of doors) {
    if (!verticalOverlap(feet, body, door.spec)) continue
    const pushed = pushLeaf(nx, nz, r, door.spec, door.angle)
    if (!pushed) continue
    if (pushed.pen > worst) worst = pushed.pen
    nx = pushed.x
    nz = pushed.z
  }
  return { x: nx, z: nz, hit: worst > 0 }
}

export function pointInDoor(x: number, y: number, z: number) {
  for (const door of doors) {
    if (y < door.spec.hy - 0.02 || y > door.spec.hy + door.spec.height + 0.02) continue
    if (circleHitsLeaf(x, z, 0.02, door.spec, door.angle)) return true
  }
  return false
}

function slab(p0: number, p1: number, min: number, max: number, tmin: number, tmax: number) {
  const d = p1 - p0
  if (Math.abs(d) < 1e-8) {
    if (p0 < min || p0 > max) return null
    return { tmin, tmax }
  }
  let a = (min - p0) / d
  let b = (max - p0) / d
  if (a > b) {
    const swap = a
    a = b
    b = swap
  }
  const nextMin = Math.max(tmin, a)
  const nextMax = Math.min(tmax, b)
  if (nextMin > nextMax) return null
  return { tmin: nextMin, tmax: nextMax }
}

/** Earliest leaf hit along a world segment, as a 0–1 fraction. */
export function sweepDoors(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  let best: number | null = null
  for (const door of doors) {
    const a = toLocal(x0, z0, door.spec, door.angle)
    const b = toLocal(x1, z1, door.spec, door.angle)
    let span = slab(a.lx, b.lx, 0, door.spec.width, 0, 1)
    if (!span) continue
    span = slab(y0, y1, door.spec.hy, door.spec.hy + door.spec.height, span.tmin, span.tmax)
    if (!span) continue
    span = slab(a.lz, b.lz, -door.spec.thick / 2, door.spec.thick / 2, span.tmin, span.tmax)
    if (!span) continue
    if (span.tmin < 0 || span.tmin > 1) continue
    if (best == null || span.tmin < best) best = span.tmin
  }
  return best
}

function ease(along: number) {
  return 0.42 + Math.sin(Math.min(1, Math.max(0, along)) * Math.PI) * 0.95
}

function actorBlocks(door: DoorState, next: number, actors: DoorBody[]) {
  for (const actor of actors) {
    if (!actor.alive) continue
    if (!verticalOverlap(actor.feet, actor.body, door.spec)) continue
    if (circleHitsLeaf(actor.x, actor.z, actor.r, door.spec, next)) return true
  }
  return false
}

export function tickDoors(dt: number, actors: DoorBody[]): DoorCue[] {
  const cues: DoorCue[] = []
  const speed = OPEN_ARC / SWING_TIME
  for (const door of doors) {
    const remaining = door.target - door.angle
    if (Math.abs(remaining) < 0.004) {
      const arrived = door.moving
      door.angle = door.target
      door.moving = false
      door.blocked = false
      if (arrived) {
        const shut = Math.abs(door.angle - door.spec.closed) < 0.05
        cues.push({ id: door.spec.id, x: door.spec.hx, z: door.spec.hz, kind: shut ? 'shut' : 'latch' })
      }
      continue
    }
    const full = Math.abs(door.spec.open - door.spec.closed) || OPEN_ARC
    const along = Math.abs(door.angle - door.spec.closed) / full
    const step = Math.sign(remaining) * Math.min(Math.abs(remaining), speed * ease(along) * dt)
    const next = door.angle + step
    if (actorBlocks(door, next, actors)) {
      door.blocked = true
      door.moving = false
      continue
    }
    if (!door.moving) cues.push({ id: door.spec.id, x: door.spec.hx, z: door.spec.hz, kind: 'hinge' })
    door.blocked = false
    door.moving = true
    door.angle = next
  }
  return cues
}

/** A closed or closing leaf on the way from (x,z) toward (tx,tz). */
export function doorOnPath(x: number, z: number, tx: number, tz: number) {
  let best: DoorState | null = null
  let bestD = 1.85
  for (const door of doors) {
    if (doorIsOpen(door)) continue
    const center = doorCenter(door)
    const d = Math.hypot(center.x - x, center.z - z)
    if (d > bestD) continue
    const toward = (center.x - x) * (tx - x) + (center.z - z) * (tz - z)
    if (toward <= 0) continue
    best = door
    bestD = d
  }
  return best
}
