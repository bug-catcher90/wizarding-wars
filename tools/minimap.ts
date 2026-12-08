import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { PROPS, propColor, sampleColor } from '../src/data/valley.ts'

const W = 2048
const H = 2048
const rgb = Buffer.alloc(W * H * 3)

function put(x: number, z: number, color: [number, number, number]) {
  const u = (x + 120) / 240
  const v = (z + 120) / 240
  const px = Math.round(u * (W - 1))
  const py = Math.round(v * (H - 1))
  if (px < 0 || py < 0 || px >= W || py >= H) return
  const i = (py * W + px) * 3
  rgb[i] = color[0]
  rgb[i + 1] = color[1]
  rgb[i + 2] = color[2]
}

for (let y = 0; y < H; y++) {
  const z = (y / (H - 1)) * 240 - 120
  for (let x = 0; x < W; x++) {
    const worldX = (x / (W - 1)) * 240 - 120
    const color = sampleColor(worldX, z)
    const i = (y * W + x) * 3
    rgb[i] = color[0]
    rgb[i + 1] = color[1]
    rgb[i + 2] = color[2]
  }
}

for (const prop of PROPS) {
  if (prop.k === 'arch' || prop.sy < 0.35) continue
  const color = propColor(prop.k)
  const x0 = prop.x - prop.sx / 2
  const x1 = prop.x + prop.sx / 2
  const z0 = prop.z - prop.sz / 2
  const z1 = prop.z + prop.sz / 2
  const steps = Math.max(1, Math.ceil(Math.max(prop.sx, prop.sz) * (W / 240)))
  for (let iz = 0; iz <= steps; iz++) {
    for (let ix = 0; ix <= steps; ix++) {
      put(x0 + ((x1 - x0) * ix) / steps, z0 + ((z1 - z0) * iz) / steps, color)
    }
  }
}

function chunk(type: string, data: Buffer) {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 4, 'ascii')
  const body = Buffer.concat([head.subarray(4), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body) >>> 0, 0)
  return Buffer.concat([head, data, crc])
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(W, 0)
ihdr.writeUInt32BE(H, 4)
ihdr[8] = 8
ihdr[9] = 2
const stride = W * 3 + 1
const raw = Buffer.alloc(stride * H)
for (let y = 0; y < H; y++) {
  raw[y * stride] = 0
  rgb.copy(raw, y * stride + 1, y * W * 3, (y + 1) * W * 3)
}
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
])
writeFileSync(new URL('../public/minimap.png', import.meta.url), png)
console.log('wrote', png.length)
