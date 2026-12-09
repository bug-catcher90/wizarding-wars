import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { Matrix4, Vector3 } from 'three'
import { composeInstance, fitScale, type FitItem } from './scene/instanceFit.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

type Gltf = {
  nodes?: Array<{ name?: string; mesh?: number }>
  meshes?: Array<{ name?: string; primitives: Array<{ attributes: { POSITION?: number } }> }>
  accessors?: Array<{ min?: number[]; max?: number[] }>
}

function gltfOf(file: string): Gltf {
  const buf = readFileSync(join(root, file))
  const length = buf.readUInt32LE(12)
  return JSON.parse(buf.subarray(20, 20 + length).toString('utf8')) as Gltf
}

function bounds(doc: Gltf, name: string) {
  const node = doc.nodes?.find((item) => item.name === name)
  const mesh = doc.meshes?.[node?.mesh ?? -1] ?? doc.meshes?.find((item) => item.name === name)
  assert.ok(mesh, `missing mesh ${name}`)
  let min = [Infinity, Infinity, Infinity]
  let max = [-Infinity, -Infinity, -Infinity]
  for (const prim of mesh.primitives) {
    const acc = doc.accessors?.[prim.attributes.POSITION ?? -1]
    assert.ok(acc?.min && acc.max, `${name} has no position bounds`)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], acc.min[i])
      max[i] = Math.max(max[i], acc.max[i])
    }
  }
  return { min, max }
}

function union(doc: Gltf, names: string[]) {
  const parts = names.map((name) => bounds(doc, name))
  const min = [0, 1, 2].map((i) => Math.min(...parts.map((part) => part.min[i])))
  const max = [0, 1, 2].map((i) => Math.max(...parts.map((part) => part.max[i])))
  return { min, max }
}

function worldBox(item: FitItem, box: { min: number[]; max: number[] }) {
  const matrix = new Matrix4()
  composeInstance(item, matrix)
  const corner = new Vector3()
  let min = [Infinity, Infinity, Infinity]
  let max = [-Infinity, -Infinity, -Infinity]
  for (const x of [box.min[0], box.max[0]]) {
    for (const y of [box.min[1], box.max[1]]) {
      for (const z of [box.min[2], box.max[2]]) {
        corner.set(x, y, z).applyMatrix4(matrix)
        min = min.map((value, i) => Math.min(value, corner.getComponent(i)))
        max = max.map((value, i) => Math.max(value, corner.getComponent(i)))
      }
    }
  }
  return {
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    base: min[1],
  }
}

function close(actual: number[], expected: number[], slack = 0.03) {
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(actual[i] - expected[i]) <= slack, `${actual.map((n) => n.toFixed(3))} vs ${expected}`)
}

const dress = gltfOf('public/models/dress.glb')
const kit = gltfOf('public/models/kit.glb')

test('native dress meshes keep their exported meters through the instance matrix', () => {
  const counter = union(dress, ['counter__wood', 'counter__panel'])
  const bottle = union(dress, ['bottle_a__glass', 'bottle_a__cork'])
  const grass = bounds(dress, 'grass')
  const native = (box: { min: number[]; max: number[] }) => box.max.map((value, i) => value - box.min[i])
  close(native(counter), [2.24, 0.92, 0.68])
  close(native(bottle), [0.18, 0.436, 0.18])
  close(native(grass), [0.42, 0.56, 0.42])

  const seated = (asset: string, box: { min: number[]; max: number[] }, size: number[]) => {
    const item: FitItem = { asset, x: 4, y: size[1] / 2, z: -2, sx: size[0], sy: size[1], sz: size[2] }
    const world = worldBox(item, box)
    close(world.size, size)
    assert.ok(Math.abs(world.base - 0) <= 0.03, `base ${world.base}`)
  }
  seated('counter', counter, [2.24, 0.92, 0.68])
  seated('bottle_a', bottle, [0.18, 0.436, 0.18])
  seated('grass', grass, [0.42, 0.56, 0.42])
})

test('a rotated shelf, a resized bottle, and a multipart counter share one fit', () => {
  const shelf = bounds(kit, 'shelf')
  const shelfSize = shelf.max.map((value, i) => value - shelf.min[i])
  const turned = worldBox(
    { asset: 'shelf', x: 0, y: shelfSize[1] / 2, z: 0, sx: shelfSize[0], sy: shelfSize[1], sz: shelfSize[2], ry: Math.PI / 2 },
    shelf,
  )
  close(turned.size, [shelfSize[2], shelfSize[1], shelfSize[0]])
  assert.ok(Math.abs(turned.base) <= 0.03, `shelf base ${turned.base}`)

  const bottle = union(dress, ['bottle_a__glass', 'bottle_a__cork'])
  const wide = worldBox({ asset: 'bottle_a', x: 1, y: 0.218, z: 2, sx: 0.36, sy: 0.436, sz: 0.18 }, bottle)
  close(wide.size, [0.36, 0.436, 0.18])
  assert.ok(Math.abs(wide.base - 0) <= 0.03, `resized base ${wide.base}`)

  const wood = bounds(dress, 'counter__wood')
  const panel = bounds(dress, 'counter__panel')
  const item: FitItem = { asset: 'counter', x: 0, y: 0.46, z: 0, sx: 2.24, sy: 0.92, sz: 0.68 }
  const a = worldBox(item, wood)
  const b = worldBox(item, panel)
  const combined = worldBox(item, union(dress, ['counter__wood', 'counter__panel']))
  close(combined.size, [2.24, 0.92, 0.68])
  assert.ok(a.size[0] < combined.size[0] + 0.001)
  assert.ok(b.size[1] <= combined.size[1] + 0.001)
  assert.deepEqual(fitScale('counter', 2.24, 0.92, 0.68), [1, 1, 1])
  assert.deepEqual(fitScale('bottle_a', 0.36, 0.436, 0.18).map((n) => Math.round(n * 100) / 100), [2, 1, 1])
})
