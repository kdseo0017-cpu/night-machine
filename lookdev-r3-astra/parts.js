import * as T from 'three'

export const hot = (c, power) => new T.Color(c).multiplyScalar(power)
export function hazard(b, x, y, z, width, angle = 0) {
  b.local(x, y, z, angle, () => {
    b.put('box', 'iron', 0x1f1c1c, 0, 0, 0, width, 0.146, 0.025)
    for (let i = 0.11; i < width - 0.05; i += 0.21)
      b.put('box', 'iron', 0xe8ac47, i - width / 2, 0, 0.017, 0.103, 0.144, 0.016, 0.55)
  })
}
