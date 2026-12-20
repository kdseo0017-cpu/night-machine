import { hazard } from './parts.js'
const steel = 0x928f84,
  oak = 0x895936,
  dark = 0x392e25,
  linen = 0xf3dbb7
export function furnish(b, k, x, y, layout, rand) {
  const { map } = layout
  const box = (c, u, v, z, w, d, h, shape = 'box') => b.put(shape, 'prop', c, x + u, y + v, z, w, d, h)
  if ((k === 'b' || k === 'm') && map[y - 1][x] !== k) {
    box(dark, 0, 0.5, 0.21, 0.95, 1.98, 0.42, 'bevel')
    box(linen, 0, 0.49, 0.41, 0.81, 1.88, 0.19, 'bevel')
    box(0xffefda, 0, -0.15, 0.55, 0.67, 0.41, 0.19, 'bevel')
    box(
      k === 'm' ? 0x71a6bd : [0xaf5e45, 0x928651, 0x777960, 0x9b6140][x / 2 - 1],
      0,
      0.8,
      0.51,
      0.84,
      1.24,
      0.18,
      'bevel',
    )
    box(linen, 0, 0.28, 0.61, 0.84, 0.14, 0.055, 'bevel')
    if (k === 'b') {
      for (const u of [-0.29, 0.29]) {
        box(0xa88a5e, u, 0.811, 0.607, 0.053, 1.03, 0.021)
        for (const v of [-0.42, 1.423]) box(0xd8ab76, u, v, 0.702, 0.106, 0.105, 0.12, 'pipe')
      }
      box(0xbda377, 0, 1.079, 0.61, 0.83, 0.062, 0.023)
      box(0x624630, 0, 1.198, 0.61, 0.83, 0.04, 0.023)
    }
    if (k === 'm') {
      box(0xb43829, 0, 0.8, 0.61, 0.37, 0.098, 0.04)
      box(0xb43829, 0, 0.8, 0.613, 0.098, 0.37, 0.04)
    }
    for (const v of [-0.43, 1.43]) box(steel, 0, v, 0.59, 0.96, 0.096, 0.13)
  }
  if (k === 'f') {
    box(0x534028, 0, 0, 0.21, 1, 0.91, 0.42)
    for (const v of [-0.394, 0.394]) box(steel, 0, v, 0.45, 1, 0.073, 0.12)
    for (let j = 0; j < 2; j++) {
      const u = j * 0.49 - 0.25
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + rand() * 0.56
        b.put(
          'rock',
          'matte',
          i < 4 ? 0x4d852f : 0x9db93b,
          x + u + 0.144 * Math.cos(a),
          y + 0.19 * Math.sin(a),
          0.55 + 0.015 * i,
          0.31,
          0.18,
          0.165,
          a,
        )
      }
      box(0xc9d85e, u, 0, 0.67, 0.15, 0.17, 0.13, 'rock')
    }
  }
  if (k === 'R') {
    box(0x382f27, 0, 0, 0.45, 1, 1, 0.9)
    box(0x867b6f, 0, 0, 0.89, 0.887, 0.98, 0.18, 'bevel')
    for (const s of [-1, 1]) {
      box(steel, s * 0.361, 0, 0.969, 0.041, 0.873, 0.029)
      box(0xc4ad86, -0.32, s * 0.356, 1, 0.117, 0.066, 0.069)
    }
    box(dark, 0, 0.332, 0.989, 0.426, 0.058, 0.027)
    for (let i = -1; i <= 1; i++) box(dark, 0, i * 0.083 - 0.22, 0.989, 0.48, 0.047, 0.024)
    box(dark, 0.28, 0.18, 1, 0.145, 0.26, 0.038)
    box(0xe6ac5c, 0.28, 0.19, 1.03, 0.08, 0.16, 0.045)
    box(linen, -0.15, 0.22, 0.994, 0.24, 0.09, 0.03)
  }
  if (k === 'x') {
    const a = rand()
    box(dark, 0, 0, 0.31, 0.92, 0.918, 0.61, 'bevel')
    box(a > 0.65 ? 0x727052 : a > 0.35 ? oak : 0x90563c, 0, 0, 0.61, 0.8, 0.82, 0.14, 'bevel')
    for (const u of [-0.268, 0.268]) box(a > 0.5 ? steel : dark, u, 0, 0.68, 0.084, 0.88, 0.064)
    for (const v of [-0.31, 0.31])
      for (const u of [-0.267, 0.267]) box(0xb79f7a, u, v, 0.731, 0.135, 0.086, 0.042)
    box(0xd7bc85, 0, -0.18, 0.69, 0.246, 0.136, 0.035)
  }
  if (k === 't') {
    box(0x714224, 0, 0, 0.31, 1, 0.94, 0.51, 'bevel')
    for (let i = -1; i <= 1; i++) box(0xb27b48, 0, i * 0.287, 0.594, 1, 0.266, 0.12)
    box(linen, 0, 0.09, 0.68, 0.435, 0.435, 0.084, 'drum')
    box(steel, -0.313, 0.098, 0.693, 0.038, 0.387, 0.037)
    for (let j = 0; j < 3; j++)
      box(
        j === 1 ? 0xe7c26d : 0x6d932b,
        0.088 * Math.sin(j * 2),
        0.09 + 0.103 * Math.cos(j * 2),
        0.772,
        0.093,
        0.09,
        0.063,
        'knot',
      )
    box(0xb8662e, 0, 0.09, 0.734, 0.294, 0.294, 0.066, 'rock')
    box(steel, 0.31, -0.198, 0.741, 0.181, 0.181, 0.198, 'pipe')
    box(dark, 0.31, -0.198, 0.84, 0.13, 0.13, 0.022, 'pipe')
  }
  if (k === 'r' || k === 'w' || k === 'k') {
    box(k === 'r' ? 0x83aeb8 : oak, 0, 0, 0.31, 0.98, 0.92, 0.62, 'bevel')
    if (k === 'k') {
      box(0x403831, 0, 0, 0.65, 0.93, 0.88, 0.11)
      box(steel, 0, 0, 0.77, 0.72, 0.72, 0.29, 'drum')
      box(dark, 0, 0, 0.921, 0.61, 0.61, 0.06, 'drum')
      b.put(
        'drum',
        layout.leverDown ? 'prop' : 'ember',
        layout.leverDown ? 0x6f3721 : 0xbc5420,
        x,
        y,
        0.95,
        0.525,
        0.525,
        0.05,
      )
      for (let i = 0; i < 5; i++)
        box(
          i % 2 ? 0x69943e : 0xe69234,
          0.134 * Math.sin(i * 5),
          0.132 * Math.cos(i * 5),
          0.999,
          0.125,
          0.12,
          0.054,
          'knot',
        )
      box(steel, 0.36, 0.12, 0.94, 0.26, 0.078, 0.06)
    } else {
      box(dark, 0, -0.08, 0.65, 0.84, 0.6, 0.12)
      box(k === 'r' ? 0x257b9c : 0x514640, 0, -0.08, 0.729, 0.76, 0.5, 0.05)
      for (let i = 0; i < 4; i++)
        box(
          k === 'r' ? 0x7bdbeb : steel,
          rand() * 0.126 - 0.14,
          i * 0.107 - 0.25,
          0.769,
          0.14 + rand() * 0.39,
          0.04,
          0.03,
        )
      if (k === 'r' && !layout.leverDown)
        b.put('box', 'ember', 0x318ea4, x, y - 0.08, 0.757, 0.73, 0.43, 0.022)
      if (k === 'w') {
        b.line('iron', steel, x - 0.19, y + 0.262, 0.84, x + 0.186, y - 0.187, 0.84, 0.066)
        b.put('bevel', 'iron', 0xb3a683, x + 0.186, y - 0.187, 0.842, 0.29, 0.12, 0.125, 0.77)
      }
      box(linen, 0, 0.31, 0.676, 0.54, 0.14, 0.05)
    }
  }
}

// Small fixtures bolted to the perimeter or let into the floor.
export function trim(b, { decor, leverDown }) {
  for (const { x, y, a, kind } of decor)
    b.local(x, y, 0, a, () => {
      const panel = (c, u, v, z, w, d, h, shape = 'box') => b.put(shape, 'prop', c, u, v, z, w, d, h)
      if (kind === 'shelf') {
        panel(dark, 0, 0, 0.27, 1.68, 0.424, 0.52, 'bevel')
        panel(oak, 0, 0, 0.54, 1.61, 0.4, 0.096)
        for (let j = 0; j < 8; j++) {
          const c = [0x998469, 0xac5839, 0x525c4d, 0x797d63][j % 4]
          if (j < 5) {
            panel(c, j * 0.147 - 0.69, 0, 0.66, 0.13, 0.317, 0.12)
            panel(linen, j * 0.147 - 0.69, 0.086, 0.724, 0.082, 0.047, 0.023)
          } else {
            panel(c, j * 0.234 - 0.96, 0, 0.672, 0.189, 0.189, 0.27, 'pipe')
            panel(steel, j * 0.234 - 0.96, 0, 0.826, 0.119, 0.119, 0.065, 'pipe')
          }
        }
      } else if (kind === 'vent') {
        panel(0x947a60, 0, 0, 0.027, 0.88, 0.85, 0.051, 'bevel')
        panel(0x302720, 0, 0, 0.051, 0.748, 0.72, 0.031)
        for (let i = -3; i <= 3; i++) panel(steel, 0, i * 0.094, 0.075, 0.71, 0.039, 0.044)
        for (const s of [-1, 1]) panel(dark, s * 0.278, 0, 0.096, 0.037, 0.71, 0.028)
      } else if (kind === 'pipes') {
        for (let i = 0; i < 3; i++) {
          const v = i * 0.108
          b.line('iron', i === 1 ? 0x8e4d30 : 0x9e8263, -1.42, v, 0.36, 1.42, v, 0.36, 0.106)
        }
        for (const u of [-1.31, -0.49, 0.49, 1.31]) panel(steel, u, 0.108, 0.42, 0.094, 0.351, 0.075)
      } else if (kind === 'console') {
        panel(0x50616b, 0, 0, 0.35, 0.63, 1.48, 0.67, 'bevel')
        panel(0x232830, 0, 0, 0.7, 0.546, 1.334, 0.11)
        for (let i = 0; i < 3; i++) {
          panel(steel, 0, -0.436 + i * 0.4, 0.766, 0.45, 0.334, 0.021)
          b.put(
            'box',
            leverDown ? 'prop' : 'ember',
            leverDown ? 0x264552 : 0x52bcd2,
            0,
            -0.436 + i * 0.4,
            0.784,
            0.374,
            0.26,
            0.023,
          )
          panel(dark, 0.133, -0.432 + i * 0.4, 0.794, 0.027, 0.251, 0.025)
        }
      } else if (kind === 'stripe') {
        hazard(b, 0, 0, 0.023, 1.61)
      }
    })
}
