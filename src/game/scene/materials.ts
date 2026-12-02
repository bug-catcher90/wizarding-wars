import { useLayoutEffect } from 'react'
import { useTexture } from '@react-three/drei'
import { RepeatWrapping, SRGBColorSpace, type Texture } from 'three'

function tile(tex: Texture | undefined, rx: number, ry: number, srgb = false) {
  if (!tex) return
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(rx, ry)
  tex.anisotropy = 8
  if (srgb) tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
}

export function useWorldTextures() {
  const maps = useTexture({
    cobbleDiff: '/textures/cobble_diff.jpg',
    cobbleNor: '/textures/cobble_nor.jpg',
    cobbleRough: '/textures/cobble_rough.jpg',
    stoneDiff: '/textures/stone_diff.jpg',
    stoneNor: '/textures/stone_nor.jpg',
    stoneRough: '/textures/stone_rough.jpg',
    slateDiff: '/textures/slate_diff.jpg',
    slateNor: '/textures/slate_nor.jpg',
    leatherDiff: '/textures/leather_diff.jpg',
    leatherNor: '/textures/leather_nor.jpg',
    leatherRough: '/textures/leather_rough.jpg',
    fabricNor: '/textures/fabric_nor.jpg',
    fabricRough: '/textures/fabric_rough.jpg',
  })

  useLayoutEffect(() => {
    tile(maps.cobbleDiff, 22, 22, true)
    tile(maps.cobbleNor, 22, 22)
    tile(maps.cobbleRough, 22, 22)
    tile(maps.stoneDiff, 4, 3, true)
    tile(maps.stoneNor, 4, 3)
    tile(maps.stoneRough, 4, 3)
    tile(maps.slateDiff, 3, 3, true)
    tile(maps.slateNor, 3, 3)
    tile(maps.leatherDiff, 2, 2, true)
    tile(maps.leatherNor, 2, 2)
    tile(maps.leatherRough, 2, 2)
    tile(maps.fabricNor, 3, 3)
    tile(maps.fabricRough, 3, 3)
  }, [maps])

  return maps
}

export type WorldTextures = ReturnType<typeof useWorldTextures>
