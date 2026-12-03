import { ExtrudeGeometry, Shape } from 'three'

export function pointedArch(w: number, h: number, reverse = false): Shape {
  const hw = w / 2
  const pts: [number, number][] = [
    [-hw, 0],
    [-hw, h * 0.56],
    [-hw * 0.42, h * 0.82],
    [0, h],
    [hw * 0.42, h * 0.82],
    [hw, h * 0.56],
    [hw, 0],
  ]
  const seq = reverse ? [...pts].reverse() : pts
  const s = new Shape()
  s.moveTo(seq[0][0], seq[0][1])
  for (let i = 1; i < seq.length; i++) s.lineTo(seq[i][0], seq[i][1])
  s.closePath()
  return s
}

export function archFrameGeo(w: number, h: number, depth: number, thickness = 0.38) {
  const outer = pointedArch(w + thickness * 2, h + thickness * 0.45)
  const inner = pointedArch(w, h, true)
  outer.holes.push(inner)
  const geo = new ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 1,
  })
  geo.translate(0, 0, -depth / 2)
  return geo
}

export function archFillGeo(w: number, h: number, depth: number) {
  const geo = new ExtrudeGeometry(pointedArch(w, h), {
    depth,
    bevelEnabled: false,
  })
  geo.translate(0, 0, -depth / 2)
  return geo
}
