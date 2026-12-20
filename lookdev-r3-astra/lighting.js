import * as T from 'three'
import { hot } from './parts.js'

export function rig(scene, layout) {
  const {
    cx,
    cy,
    light,
    leverDown,
    generator: [gx, gy],
  } = layout
  const day = light === 'day',
    dark = light === 'dark'
  function add(l, x, y, z) {
    scene.add(l)
    l.position.set(x, -y, z)
    if (l.target) scene.add(l.target)
    return l
  }
  function point(color, power, x, y, z, d) {
    return add(new T.PointLight(color, power, d), x, y, z)
  }
  const sky = add(
    new T.DirectionalLight(day ? 0xffeee0 : dark ? 0xfff5ee : 0xaccdfb, day ? 2.55 : dark ? 1.08 : 0.34),
    cx - 12,
    cy - 16,
    28,
  )
  sky.target.position.set(cx, -cy, 0)
  sky.castShadow = true
  sky.shadow.mapSize.set(2048, 2048)
  Object.assign(sky.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 0.2, far: 62 })
  sky.shadow.normalBias = 0.025
  sky.shadow.bias = -0.00024
  sky.shadow.intensity = 0.84
  add(
    new T.HemisphereLight(
      day ? 0xc4d6fb : dark ? 0xdbdaf5 : 0x719bd5,
      0x705c55,
      day ? 0.62 : dark ? 0.48 : 0.133,
    ),
    cx,
    cy,
    5,
  )
  // A low, raking reflection catches the chamfers and the backs of the swarm.
  const rim = add(
    new T.DirectionalLight(day ? 0xdbeaf9 : dark ? 0xd9def5 : 0x9bbded, day ? 1.35 : dark ? 1.5 : 0.42),
    cx + 9,
    cy - 18,
    4.3,
  )
  rim.target.position.set(cx, -cy, 0)
  const core = add(new T.SpotLight(0xff9445, 20, 5, 1.18, 0.43, 2), gx, gy, 2.97)
  core.target.position.set(gx, -gy, 0)
  core.castShadow = true
  core.shadow.mapSize.set(512, 512)
  core.shadow.camera.near = 0.5
  core.shadow.normalBias = 0.029
  core.shadow.bias = -0.0005
  core.shadow.intensity = 0.63
  if (!leverDown)
    layout.bulbs.slice(0, layout.armed ? 8 : 10).forEach(([x, y, c], i) => {
      point(c, i === 3 ? 40 : 31, x, y, 2.57, 5.76)
    })
  for (const x of layout.headlights) {
    const head = add(new T.SpotLight(0xffe4ac, 52, 4.25, 0.335, 0.66, 1.55), x, 0.46, 1.16)
    head.target.position.set(x, 2.16, -0.45)
  }
  const shots = Array.from({ length: layout.armed ? 4 : 0 }, () => point(0xffb04e, 0, 0, 0, 1, 2.46))
  const lamps = Array.from({ length: leverDown ? 2 : 0 }, () =>
    add(new T.SpotLight(0xffd185, 0, 10, 0.34, 0.48, 1.5), 0, 0, 1.56),
  )
  const impact = leverDown ? point(0xff6919, 0, 0, 0, 1.76, 4.2) : null
  return (b, { pulse, crew, guns, mortar }) => {
    core.intensity = pulse * 31
    b.put('drum', 'ember', hot(0xff932d, 2.6 * pulse), gx, gy, 1.109, 1.206, 1.206, 0.033)
    b.put('quad', 'halo', hot(0xff641a, 0.31 * pulse), gx, gy, 1.3, 3.7, 3.7, 1)
    shots.forEach((l, i) => {
      const otter = crew[i]
      l.intensity = (otter?.flash || 0) * 5
      if (l.intensity) l.position.set(otter.x + 0.932, -otter.y - 0.232, 1.6)
    })
    const active = guns.filter((g) => g.beam)
    lamps.forEach((l, i) => {
      const g = active[i]
      if (!g) return
      const { x, y, a } = g,
        dx = Math.cos(a),
        dy = Math.sin(a)
      l.position.set(x + 0.366 * dx, -y - 0.366 * dy, 1.64)
      l.target.position.set(x + 5 * dx, -y - 5 * dy, 0)
      l.intensity = 46
      b.put(
        'quad',
        'beam',
        hot(0xffc477, day ? 0.16 : 0.158),
        x + 4.4 * dx,
        y + 4.4 * dy,
        1.53,
        8,
        4.47,
        1,
        a,
      )
    })
    if (impact) impact.intensity = 0
    if (mortar && mortar.age < 0.8) {
      impact.position.set(mortar.to[0], -mortar.to[1], 2.07)
      impact.intensity = 65 * (1 - mortar.age / 0.8) ** 3
    }
  }
}
