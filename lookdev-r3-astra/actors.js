import { hot } from './parts.js'

export function otter(b, { x, y, z, a, job, flash = 0, stride = 0 }) {
  const armed = job === 'defend',
    coat = armed ? 0x48605d : 0x417c80
  const pelt = 0xb57142,
    chin = 0xffd699
  b.local(x, y, z, a, () => {
    function oval(c, u, v, h, w, d, r, rot = 0) {
      b.put('ball', 'fur', c, u, v, h, w, d, r, rot)
    }
    b.line('fur', 0x77452b, -0.15, 0, 0.21, -0.55, 0.084, 0.08, 0.234, 'claw')
    for (const s of [-1, 1]) {
      oval(0x573422, -0.12, s * 0.224, 0.09, 0.31, 0.22, 0.18, s * 0.1)
      oval(coat, -0.125, s * 0.258, 0.33, 0.384, 0.21, 0.325)
      oval(armed ? 0x65533c : chin, 0.175 + stride * 0.036, s * 0.256, 0.35, 0.172, 0.146, 0.153)
    }
    oval(coat, -0.163, 0, 0.384, 0.578, 0.667, 0.517)
    if (armed) {
      b.put('bevel', 'iron', 0x665945, -0.329, 0, 0.481, 0.2, 0.522, 0.32)
      for (const s of [-1, 1]) b.put('box', 'iron', 0xaf9167, -0.335, s * 0.116, 0.644, 0.21, 0.062, 0.036)
    } else oval(0xd49142, -0.283, 0, 0.515, 0.198, 0.581, 0.255)
    if (!armed) {
      const bob = 0.06 * stride
      if (job === 'water') {
        b.put('drum', 'iron', 0x8eaaa9, 0.511, 0.21, 0.42 + bob, 0.305, 0.305, 0.34)
        b.line('iron', 0x90aab2, 0.51, 0.21, 0.47 + bob, 0.896, 0.23, 0.61 + bob, 0.079)
        for (let i = -1; i < 2; i++)
          b.line('fur', 0x91d9ef, 0.896, 0.23, 0.61 + bob, 1.12, 0.21 + i * 0.103, 0.51, 0.022)
      } else {
        const reach = job === 'eat' ? 0.48 - 0.14 * stride : 0.62 + 0.08 * stride
        const h = job === 'cook' ? 0.97 : 0.774
        b.line('fur', 0xd4a371, 0.135, 0.249, 0.37, reach, 0.228, h, 0.115)
        oval(chin, reach, 0.228, h, 0.14, 0.13, 0.15)
        if (job !== 'research')
          b.line('iron', 0xe8d4a8, reach, 0.228, h, reach + 0.27, 0.129 + stride * 0.11, h + 0.046, 0.044)
      }
    }
    const nod = armed ? 0 : 0.035 * stride
    oval(pelt, 0.087 + nod, 0, 0.604, 0.604, 0.637, 0.532)
    for (const s of [-1, 1]) {
      oval(0x653a23, -0.058, s * 0.27, 0.749, 0.193, 0.186, 0.162)
      oval(0xe29a63, -0.04, s * 0.265, 0.813, 0.107, 0.118, 0.079)
      oval(chin, 0.312 + nod, s * 0.085, 0.725, 0.276, 0.243, 0.254)
      oval(0x1b1410, 0.219 + nod, s * 0.175, 0.829, 0.097, 0.098, 0.115)
      oval(0xfff4d1, 0.237 + nod, s * 0.176, 0.878, 0.036, 0.037, 0.031)
      for (let i = 0; i < 2; i++)
        b.line(
          'fur',
          chin,
          0.354 + nod,
          s * 0.121,
          0.781,
          0.433 + nod,
          s * (0.242 + i * 0.056),
          0.762,
          0.017,
        )
    }
    oval(0x211718, 0.402 + nod, 0, 0.82, 0.126, 0.145, 0.119)
    if (armed) {
      oval(0x232928, -0.081, 0, 0.77, 0.494, 0.706, 0.263)
      oval(0x808770, -0.099, 0, 0.823, 0.458, 0.636, 0.279)
      b.put('box', 'iron', 0xc5b688, -0.092, 0, 0.96, 0.104, 0.35, 0.032)
      for (const side of [-1, 1]) oval(0x544a38, -0.16, 0.287 * side, 0.807, 0.145, 0.145, 0.15)
      const recoil = flash * 0.08
      b.put('bevel', 'iron', 0x3f3832, 0.423 - recoil, 0.234, 0.548, 0.72, 0.155, 0.163)
      b.put('box', 'iron', 0xc69352, 0.36 - recoil, 0.234, 0.64, 0.305, 0.056, 0.065)
      b.line('iron', 0xbdb9a8, 0.54 - recoil, 0.234, 0.534, 0.867 - recoil, 0.234, 0.534, 0.092)
      b.put('box', 'iron', 0x242322, 0.818 - recoil, 0.234, 0.54, 0.129, 0.138, 0.124)
      muzzle(b, 0.868 - recoil, 0.234, 0.54, flash)
    }
  })
}

export function crawler(b, { x, y, z, a, stride, push, hit, state }) {
  const ink = 0x171a21,
    ridge = 0x514953
  b.local(x - push * Math.cos(a), y - push * Math.sin(a), z, a + stride * 0.048, () => {
    const lift = 0.21 + stride * 0.024 + hit * 0.054
    if (hit > 0.12) {
      for (let i = 0; i < 3; i++) {
        const k = i - 1
        b.line(
          'ember',
          hot(0xffb248, hit * 2),
          0.42,
          0.031 * k,
          0.54,
          0.38 - 0.14 * (1 - hit),
          k * 0.167,
          0.58,
          0.032,
          'claw',
        )
      }
    }
    for (const side of [-1, 1]) {
      for (let j = -1; j <= 1; j++) {
        const step = stride * 0.049 * (j === 0 ? 1 : -1) * side
        const u = j * 0.196 + step,
          v = side * (j === 0 ? 0.318 : 0.268)
        b.line('shell', ridge, j * 0.11, side * 0.096, lift, u, v, lift + 0.054, 0.105, 'claw')
        b.line('shell', ink, u, v, lift + 0.054, u + j * 0.109 - 0.036, v * 1.39, 0.025, 0.106, 'claw')
      }
      if (state === 'strike') {
        const swing = 0.224 + 0.178 * hit
        const h = lift + 0.147 - hit * 0.079
        b.line('shell', ridge, 0.126, side * 0.136, lift, 0.257, side * 0.265, h, 0.099)
        b.line('shell', 0x9c806d, 0.257, side * 0.265, h, swing, side * 0.168, h - 0.126, 0.081, 'claw')
      }
      b.line('shell', 0x756155, 0.204, side * 0.124, lift, 0.389, side * 0.083, lift - 0.053, 0.082, 'claw')
    }
    b.put('rock', 'shell', ink, -0.097, 0, lift, 0.51, 0.396, 0.32)
    b.put('rock', 'shell', 0x40343b, 0.14, 0, lift + 0.038, 0.316, 0.367, 0.275)
    for (const side of [-1, 1]) {
      b.put('knot', 'shell', ridge, -0.138, side * 0.092, lift + 0.116, 0.385, 0.14, 0.151, -side * 0.18)
      b.put('knot', 'ember', hot(0xffc785, 2.1), 0.241, side * 0.09, lift + 0.138, 0.061, 0.065, 0.059)
    }
  })
}

function muzzle(b, x, y, z, p) {
  if (p <= 0) return
  const c = hot(0xffae40, p * 8),
    white = hot(0xffe8ab, p * 12)
  for (let i = -2; i <= 2; i++) {
    const r = i === 0 ? 1.1 : 0.54 - 0.08 * Math.abs(i)
    b.line(
      'ember',
      i === 0 ? white : c,
      x,
      y,
      z,
      x + r * p,
      y + i * 0.137 * p,
      z + 0.013,
      0.088 * p,
      'claw',
    )
  }
  b.put('ball', 'ember', white, x, y, z, 0.29 * p, 0.19 * p, 0.142 * p)
  b.put('quad', 'halo', hot(0xff8e2c, p * 1.8), x + 0.1, y, z + 0.22, 1.65, 1.65, 1)
  b.line('ember', c, x + 0.73, y, z, x + 1.3 + 0.8 * p, y, z, 0.022)
}
export function gun(b, { x, y, a, kind, active, flash, preview = false }) {
  b.local(x, y, preview ? 0 : 0.844, a, () => {
    const mortar = kind === 'M'
    b.put('drum', 'iron', 0x282326, 0, 0, 0.06, 0.988, 0.988, 0.121)
    b.put('drum', 'iron', 0xd2a66c, 0, 0, 0.13, 0.886, 0.886, 0.075)
    b.put('drum', 'iron', 0x575557, 0, 0, 0.213, 0.778, 0.778, 0.149)
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4
      b.put(
        'pipe',
        'iron',
        0xb8b8ac,
        0.33 * Math.cos(angle),
        0.33 * Math.sin(angle),
        0.309,
        0.073,
        0.073,
        0.081,
      )
    }
    for (const s of [-1, 1]) {
      b.put('bevel', 'iron', 0xaaa59b, -0.067, s * 0.225, 0.356, 0.457, 0.162, 0.236)
      b.put(
        'box',
        active ? 'ember' : 'iron',
        active ? hot(0xff852b, 1.25) : 0x302a28,
        -0.073,
        s * 0.235,
        0.48,
        0.163,
        0.045,
        0.038,
      )
    }
    if (mortar) {
      for (const [r, c, t] of [
        [0.425, 0x383129, 0.88],
        [0.447, 0xf7c477, 0.985],
        [0.304, 0x100e0d, 1.022],
      ]) {
        b.line(
          'iron',
          c,
          -0.23 + 0.46 * t - 0.077,
          0,
          0.36 + 0.57 * t - 0.11,
          -0.23 + 0.46 * t,
          0,
          0.36 + 0.57 * t,
          r,
          'drum',
        )
      }
      b.line('iron', 0xb0aaa4, -0.23, 0, 0.36, 0.114, 0, 0.78, 0.341)
      b.line('iron', 0x514539, -0.14, 0, 0.47, -0.061, 0, 0.569, 0.398)
    } else {
      const l = 0.493 - 0.073 * flash
      b.put('bevel', 'iron', 0x4f504f, -0.15, 0, 0.414, 0.467, 0.373, 0.261)
      for (const s of [-1, 1]) {
        b.line('iron', 0xe2d9c7, -0.181, s * 0.094, 0.556, l, s * 0.094, 0.556, 0.134)
        b.line('iron', 0x887250, 0.03, s * 0.094, 0.556, 0.127, s * 0.094, 0.556, 0.168)
        b.put('box', 'iron', 0xbfb6a8, -0.29, s * 0.103, 0.57, 0.09, 0.187, 0.083)
        b.line('iron', 0x62594e, l - 0.135, s * 0.094, 0.556, l, s * 0.094, 0.556, 0.172)
      }
      if (active) b.put('ball', 'ember', hot(0xffcd73, 1.87), 0.275, 0, 0.615, 0.127, 0.117, 0.12)
      muzzle(b, l, 0, 0.556, flash)
    }
  })
}
