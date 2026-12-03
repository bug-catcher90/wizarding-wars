import {
  Color,
  DoubleSide,
  LatheGeometry,
  MeshPhysicalMaterial,
  Vector2,
  type Texture,
} from 'three'

export function displaceFolds(geo: LatheGeometry, folds: number, amount: number, hemBias = 1) {
  const pos = geo.attributes.position
  const v = pos.count
  let yMin = Infinity
  let yMax = -Infinity
  for (let i = 0; i < v; i++) {
    const y = pos.getY(i)
    if (y < yMin) yMin = y
    if (y > yMax) yMax = y
  }
  const span = Math.max(0.001, yMax - yMin)
  for (let i = 0; i < v; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const theta = Math.atan2(z, x)
    const t = (y - yMin) / span
    const hem = Math.pow(1 - t, hemBias)
    const r = Math.hypot(x, z) || 0.0001
    const wave = Math.sin(theta * folds) * amount * hem
    const drape = Math.sin(theta * 3.2 + y * 5.5) * amount * 0.45 * hem
    const n = 1 + (wave + drape) / r
    pos.setXYZ(i, x * n, y, z * n)
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

/** Floor-length academic gown, origin at the hips. Closed so a missing Mixamo torso cannot show through. */
export function makeGownGeometry(openFront = false) {
  const pts = [
    new Vector2(0.09, 0.54),
    new Vector2(0.13, 0.48),
    new Vector2(0.16, 0.4),
    new Vector2(0.17, 0.28),
    new Vector2(0.175, 0.12),
    new Vector2(0.185, -0.04),
    new Vector2(0.21, -0.22),
    new Vector2(0.25, -0.44),
    new Vector2(0.29, -0.66),
    new Vector2(0.325, -0.86),
    new Vector2(0.345, -1.02),
  ]
  const geo = openFront
    ? new LatheGeometry(pts, 48, Math.PI * 0.05, Math.PI * 1.9)
    : new LatheGeometry(pts, 56)
  return displaceFolds(geo, 12, 0.014, 1.35)
}

/** Closed inner cassock so the open robe does not show Mixamo skin. */
export function makeTunicGeometry() {
  const pts = [
    new Vector2(0.08, 0.5),
    new Vector2(0.12, 0.42),
    new Vector2(0.135, 0.28),
    new Vector2(0.14, 0.1),
    new Vector2(0.15, -0.1),
    new Vector2(0.16, -0.32),
    new Vector2(0.17, -0.5),
  ]
  const geo = new LatheGeometry(pts, 28)
  return displaceFolds(geo, 8, 0.006, 1.1)
}

/** Shoulder yoke that covers the upper back and collarbones. */
export function makeYokeGeometry() {
  const pts = [
    new Vector2(0.07, 0.1),
    new Vector2(0.14, 0.08),
    new Vector2(0.2, 0.02),
    new Vector2(0.21, -0.06),
    new Vector2(0.16, -0.14),
    new Vector2(0.1, -0.16),
  ]
  const geo = new LatheGeometry(pts, 28)
  return displaceFolds(geo, 6, 0.008, 0.7)
}

/** Shoulder cloak hanging down the back. */
export function makeCloakGeometry() {
  const pts = [
    new Vector2(0.18, 0.04),
    new Vector2(0.22, -0.1),
    new Vector2(0.26, -0.32),
    new Vector2(0.31, -0.58),
    new Vector2(0.36, -0.84),
    new Vector2(0.39, -1.05),
  ]
  const geo = new LatheGeometry(pts, 40, Math.PI * 0.62, Math.PI * 0.76)
  return displaceFolds(geo, 8, 0.022, 1.1)
}

export function makeHoodGeometry() {
  const pts = [
    new Vector2(0.11, 0.02),
    new Vector2(0.13, 0.08),
    new Vector2(0.14, 0.16),
    new Vector2(0.12, 0.22),
    new Vector2(0.08, 0.2),
    new Vector2(0.07, 0.08),
  ]
  const geo = new LatheGeometry(pts, 28, Math.PI * 0.7, Math.PI * 0.85)
  return displaceFolds(geo, 6, 0.01, 0.8)
}

export function makeSleeveGeometry() {
  const pts = [
    new Vector2(0.055, 0.0),
    new Vector2(0.07, 0.08),
    new Vector2(0.08, 0.16),
    new Vector2(0.1, 0.26),
    new Vector2(0.12, 0.34),
    new Vector2(0.13, 0.46),
    new Vector2(0.132, 0.5),
  ]
  const geo = new LatheGeometry(pts, 20)
  return displaceFolds(geo, 7, 0.012, 0.6)
}

export function makeHatGeometry() {
  const pts = [
    new Vector2(0.0, 0.0),
    new Vector2(0.2, 0.0),
    new Vector2(0.2, 0.02),
    new Vector2(0.09, 0.028),
    new Vector2(0.085, 0.055),
    new Vector2(0.078, 0.12),
    new Vector2(0.06, 0.24),
    new Vector2(0.04, 0.36),
    new Vector2(0.02, 0.46),
    new Vector2(0.006, 0.54),
    new Vector2(0.0, 0.55),
  ]
  const geo = new LatheGeometry(pts, 32)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y > 0.28) {
      const k = (y - 0.28) / 0.27
      pos.setZ(i, pos.getZ(i) + k * k * 0.11)
      pos.setX(i, pos.getX(i) * (1 - k * 0.15))
    }
  }
  pos.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

/** Back-only cloak in spine2-local space. Top is the shoulders; it only hangs down. */
export function makeShoulderCloak() {
  const pts = [
    new Vector2(0.15, 0.04),
    new Vector2(0.19, -0.12),
    new Vector2(0.23, -0.34),
    new Vector2(0.28, -0.58),
    new Vector2(0.32, -0.82),
    new Vector2(0.345, -1.05),
  ]
  const geo = new LatheGeometry(pts, 36, Math.PI * 0.72, Math.PI * 0.56)
  return displaceFolds(geo, 8, 0.016, 1.15)
}

/** Folded hood resting on the back of the neck, not over the face. */
export function makeRestingHood() {
  const pts = [
    new Vector2(0.07, -0.02),
    new Vector2(0.11, 0.02),
    new Vector2(0.125, 0.08),
    new Vector2(0.11, 0.12),
    new Vector2(0.08, 0.1),
    new Vector2(0.07, 0.04),
  ]
  const geo = new LatheGeometry(pts, 24, Math.PI * 0.78, Math.PI * 0.44)
  return displaceFolds(geo, 5, 0.008, 0.7)
}

export function makeCollarGeometry() {
  const pts = [
    new Vector2(0.07, 0.0),
    new Vector2(0.11, 0.01),
    new Vector2(0.12, 0.05),
    new Vector2(0.1, 0.08),
    new Vector2(0.075, 0.07),
  ]
  return new LatheGeometry(pts, 28, 0.35, Math.PI * 1.7)
}

export function clothMaterial(
  color: string,
  fabricNor?: Texture,
  fabricRough?: Texture,
  opts?: { sheen?: number; lining?: boolean },
) {
  const c = new Color(color)
  return new MeshPhysicalMaterial({
    color: c,
    roughness: opts?.lining ? 0.42 : 0.52,
    metalness: 0.03,
    sheen: opts?.sheen ?? 0.72,
    sheenColor: c.clone().lerp(new Color('#fff4d8'), 0.18),
    sheenRoughness: 0.4,
    side: DoubleSide,
    normalMap: fabricNor,
    roughnessMap: fabricRough,
    envMapIntensity: 0.75,
    clearcoat: opts?.lining ? 0.12 : 0.04,
    clearcoatRoughness: 0.55,
  })
}
