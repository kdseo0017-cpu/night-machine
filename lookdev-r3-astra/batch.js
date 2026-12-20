import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const upright = (g) => g.rotateX(Math.PI / 2)
// Turned steel with a rolled lip instead of a razor edge.
const profile = [
  [0, -0.5],
  [0.44, -0.5],
  [0.5, -0.39],
  [0.5, 0.36],
  [0.475, 0.466],
  [0.415, 0.5],
  [0, 0.5],
]
const shapes = {
  box: new T.BoxGeometry(),
  bevel: new RoundedBoxGeometry(1, 1, 1, 1, 0.086),
  ball: new T.SphereGeometry(0.5, 12, 8),
  knot: new T.IcosahedronGeometry(0.5, 0),
  rock: new T.DodecahedronGeometry(0.5, 0),
  drum: upright(
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      16,
    ),
  ),
  pipe: upright(new T.CylinderGeometry(0.5, 0.5, 1, 8)),
  claw: upright(new T.CylinderGeometry(0.06, 0.5, 1, 5, 1, true)),
  quad: new T.PlaneGeometry(),
}
const p = new T.Vector3(),
  q = new T.Quaternion(),
  s = new T.Vector3(),
  matrix = new T.Matrix4()
const axis = new T.Vector3(0, 0, 1),
  direction = new T.Vector3(),
  color = new T.Color()
const identity = new T.Matrix4()

// Static groups are uploaded once. Moving parts overwrite a dense prefix of each buffer.
export class Batch {
  constructor(scene, materials, label) {
    this.scene = scene
    this.materials = materials
    this.label = label
    this.bins = new Map()
    this.frame = identity
  }
  reset() {
    for (const bin of this.bins.values()) bin.count = 0
  }
  local(x, y, z, a, draw, scale = 1) {
    const parent = this.frame
    this.frame = new T.Matrix4()
      .makeRotationZ(-a)
      .scale(s.setScalar(scale))
      .setPosition(x, -y, z)
      .premultiply(parent)
    draw()
    this.frame = parent
  }
  put(shape, material, c, x, y, z, w, d, h, a = 0) {
    p.set(x, -y, z)
    s.set(w, d, h)
    if (typeof a === 'number') q.setFromAxisAngle(axis, -a)
    else q.copy(a)
    matrix.compose(p, q, s)
    if (this.frame !== identity) matrix.premultiply(this.frame)
    const key = shape + '/' + material
    let bin = this.bins.get(key)
    if (!bin || bin.count === bin.instanceMatrix.count) {
      const prev = bin
      const mat = this.materials[material]
      if (!mat) throw Error('Unknown material ' + material)
      bin = new T.InstancedMesh(shapes[shape], mat, prev ? prev.count * 2 : 64)
      bin.name = this.label + ' / ' + key
      bin.frustumCulled = false
      bin.receiveShadow = !!mat.isMeshStandardMaterial
      bin.castShadow = bin.receiveShadow && mat.userData.cast !== false
      bin.count = 0
      bin.setColorAt(0, color)
      if (prev) {
        bin.instanceMatrix.array.set(prev.instanceMatrix.array)
        bin.instanceColor.array.set(prev.instanceColor.array)
        bin.count = prev.count
        this.scene.remove(prev)
        prev.dispose()
      }
      this.bins.set(key, bin)
      this.scene.add(bin)
    }
    bin.setMatrixAt(bin.count, matrix)
    bin.setColorAt(bin.count++, color.set(c))
  }
  line(material, c, x, y, z, X, Y, Z, r, shape = 'pipe') {
    direction.set(X - x, y - Y, Z - z)
    const len = direction.length()
    if (len < 0.00001) return
    q.setFromUnitVectors(axis, direction.normalize())
    this.put(shape, material, c, (x + X) / 2, (y + Y) / 2, (z + Z) / 2, r, r, len, q)
  }
  upload() {
    for (const bin of this.bins.values()) {
      bin.visible = bin.count > 0
      for (const attr of [bin.instanceMatrix, bin.instanceColor]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, bin.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}
