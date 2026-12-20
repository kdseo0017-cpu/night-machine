import * as T from 'three'
import { random } from './surfaces.js'
import { Batch } from './batch.js'

export function ground(scene, materials, { cx, cy, leverDown }) {
  const rand = random(885)
  const geo = new T.PlaneGeometry(84, 56, 210, 140)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i)
    pos.setZ(i, 0.038 * Math.sin(x * 2 + y) * Math.cos(y * 2) + rand() * 0.061)
  }
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, materials.earth)
  materials.earth.map.repeat.set(3, 2)
  materials.earth.normalMap.repeat.set(3, 2)
  mesh.position.set(cx, -cy, -0.54)
  mesh.receiveShadow = true
  scene.add(mesh)
  const belt = new T.Group()
  scene.add(belt)
  const stones = new Batch(belt, materials, 'shale')
  materials.grit = materials.earth.clone()
  materials.grit.map = null
  materials.grit.normalMap = null
  materials.grit.onBeforeCompile = materials.earth.onBeforeCompile
  materials.grit.customProgramCacheKey = materials.earth.customProgramCacheKey
  materials.grit.userData.cast = false
  for (let j = 0; j < 380; j++) {
    const x = rand() * 65 - 29,
      y = rand() * 42 - 21
    for (let k = 0; k < 8; k++) {
      const a = rand() * 6.28,
        d = rand() * 1.6,
        r = 0.044 + rand() ** 4 * 0.4
      const c = new T.Color(0x544941).multiplyScalar(0.47 + rand() * 1.5)
      for (let i = 0; i <= (leverDown ? 0 : 1); i++)
        stones.put(
          'knot',
          'grit',
          c,
          x + d * Math.cos(a),
          y + d * Math.sin(a) + 42 * i,
          -0.51,
          r,
          r * 0.73,
          r * 0.64,
          a,
        )
    }
  }
  stones.upload()
  return (travel) => {
    materials.earth.map.offset.y = materials.earth.normalMap.offset.y = (travel % 28) / 28
    belt.position.set(cx, -cy - (travel % 42), 0)
  }
}
