import { hot, hazard } from './parts.js'
import * as T from 'three'
import { random } from './surfaces.js'
import { furnish } from './rooms.js'

const gunmetal = 0x403d39,
  steel = 0x97938b,
  black = 0x1f1c1c,
  brass = 0xbc8444
const tau = Math.PI * 2
const wallTop = 0.84
function block(b, x, y, k, r) {
  const shade = new T.Color(0xa29e97).multiplyScalar(0.74 + 0.43 * r())
  b.put('box', 'iron', 0x353332, x, y, 0.32, 1, 1, 0.86)
  b.put('bevel', 'wall', shade, x, y, 0.592, 0.953, 0.952, 0.496, (Math.floor(r() * 4) * Math.PI) / 2)
  if (k === 'T' || k === 'M') return
  const v = r()
  if (v < 0.26) {
    const sign = r() < 0.5 ? 1 : -1
    b.put('box', 'iron', 0x58534f, x, y + 0.37 * sign, 0.847, 0.76, 0.11, 0.026)
    for (const a of [-1, 1])
      b.put('pipe', 'iron', steel, x + a * 0.31, y + 0.37 * sign, 0.868, 0.068, 0.068, 0.023)
  } else if (v < 0.312) hazard(b, x, y + 0.27, 0.852, 0.69)
}
function door(b, x, y, vertical) {
  b.local(x, y, 0, vertical ? Math.PI / 2 : 0, () => {
    b.put('box', 'iron', black, 0, 0, 0.31, 1, 0.83, 0.63)
    for (const side of [-1, 1]) {
      b.put('bevel', 'prop', 0x91623e, side * 0.211, 0, 0.58, 0.39, 0.66, 0.21)
      b.put('box', 'iron', steel, side * 0.44, 0, 0.4, 0.12, 0.93, 0.75)
      b.put('box', 'iron', 0x483425, side * 0.23, 0, 0.69, 0.064, 0.61, 0.03)
    }
    for (const v of [-0.224, 0.19]) {
      b.put('box', 'iron', 0xbd9257, 0, v, 0.716, 0.714, 0.061, 0.062)
      for (const u of [-0.29, 0.29]) b.put('pipe', 'iron', steel, u, v, 0.759, 0.062, 0.062, 0.04)
    }
    hazard(b, 0, 0.31, 0.705, 0.74)
  })
}

function generator(b, x, y) {
  b.local(x, y, 0, 0, () => {
    b.put('drum', 'iron', 0x562f21, 0, 0, 0.19, 2.96, 2.96, 0.38)
    for (const s of [-1, 1]) {
      for (const v of [-0.24, 0.24]) {
        b.line('iron', 0xb97249, s * 1.1, v, 0.58, s * 1.76, v, 0.58, 0.148)
        b.line('iron', 0xcd855a, s * 1.76, v, 0.58, s * 1.76, v, 0.06, 0.148)
        b.line('iron', steel, s * 1.56, v, 0.58, s * 1.68, v, 0.58, 0.19)
      }
    }
    b.put('drum', 'iron', black, 0, 0, 0.39, 2.83, 2.83, 0.44)
    for (let i = 0; i < 8; i++)
      b.local(0, 0, 0, (i * tau) / 8, () => {
        const d = i % 2 ? 1.39 : 1.19
        b.put('bevel', 'iron', 0x6b4531, d, 0, 0.48, 0.55, 0.659, 0.54)
        for (const j of [-1, 1]) {
          b.line('iron', 0xd78c59, 0.78, j * 0.16, 0.807, d + 0.22, j * 0.16, 0.807, 0.28)
          b.line('iron', gunmetal, d + 0.14, j * 0.16, 0.81, d + 0.25, j * 0.16, 0.81, 0.293)
          b.put('pipe', 'iron', steel, d + 0.16, j * 0.16, 0.943, 0.089, 0.089, 0.07)
        }
        b.put('box', 'iron', brass, d - 0.08, 0, 0.935, 0.086, 0.59, 0.108)
      })
    for (const [z, d, c] of [
      [0.64, 2.22, 0x604032],
      [0.76, 2.03, 0xb7683a],
      [0.88, 1.76, gunmetal],
      [0.95, 1.55, 0xe39955],
      [1, 1.36, 0x71301d],
    ])
      b.put('drum', 'iron', c, 0, 0, z, d, d, 0.22)
    for (let i = 0; i < 16; i++)
      b.put(
        'pipe',
        'iron',
        i % 2 ? 0xe4b571 : steel,
        0.91 * Math.cos((i * tau) / 16),
        0.91 * Math.sin((i * tau) / 16),
        0.91,
        0.108,
        0.108,
        0.142,
      )
    for (let i = -2; i <= 2; i++)
      b.put('box', 'iron', 0x43211b, i * 0.237, 0, 1.185, 0.105, Math.sqrt(1.6 - (i * 0.474) ** 2), 0.092)
  })
}
function lever(b, x, y, down) {
  b.local(x, y, 0, 0, () => {
    b.put('bevel', 'iron', black, 0, 0, 0.14, 1.45, 1.4, 0.28)
    for (const sign of [-1, 1]) hazard(b, sign * 0.61, 0, 0.31, 1.2, Math.PI / 2)
    for (const [d, z, c] of [
      [1.12, 0.28, brass],
      [0.97, 0.39, gunmetal],
      [0.64, 0.46, steel],
      [0.48, 0.55, black],
    ])
      b.put('drum', 'iron', c, 0, 0, z, d, d, 0.15)
    const y1 = down ? 0.68 : -0.79,
      z = down ? 0.83 : 1.32
    b.line('iron', 0xe1d1bd, 0, 0, 0.61, 0.31, y1, z, 0.147)
    b.line('iron', black, 0.26, y1 * 0.84, z - 0.045, 0.31, y1, z, 0.19)
    b.put('ball', 'fur', 0xed4632, 0.31, y1, z, 0.31, 0.31, 0.31)
  })
}

function conduit(b, { map, leverDown, lines }) {
  for (const path of lines) {
    for (let i = 1; i < path.length; i++) {
      const [x, y] = path[i - 1],
        [X, Y] = path[i]
      const d = Math.hypot(X - x, Y - y),
        a = Math.atan2(Y - y, X - x),
        n = Math.ceil(d * 2)
      let last
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n,
          u = x + (X - x) * t,
          v = y + (Y - y) * t
        const cell = map[Math.round(v)]?.[Math.round(u)]
        const top = '#TM'.includes(cell) ? wallTop : cell === 'D' ? 0.79 : 0.012
        if (last !== undefined && top !== last) {
          const h = Math.abs(last - top)
          b.local(x + ((X - x) * j) / n, y + ((Y - y) * j) / n, (last + top) * 0.5, a, () => {
            b.put('box', 'iron', 0x423833, 0, 0, 0, 0.092, 0.215, h + 0.061)
            b.put(
              'box',
              leverDown ? 'ember' : 'iron',
              leverDown ? hot(0xff812e, 0.96) : black,
              0,
              0,
              0.031,
              0.099,
              0.057,
              h + 0.061,
            )
          })
        }
        last = top
        b.local(u, v, top, a, () => {
          b.put('box', 'iron', 0x211b19, 0, 0, 0.012, d / n + 0.03, 0.21, 0.043)
          for (const side of [-1, 1])
            b.put('box', 'iron', 0x826449, 0, side * 0.092, 0.042, d / n + 0.02, 0.037, 0.052)
          b.put(
            'box',
            leverDown ? 'ember' : 'iron',
            leverDown ? hot(0xff812e, 1.01) : 0x473329,
            0,
            0,
            0.04,
            d / n + 0.01,
            0.057,
            0.026,
          )
          if (leverDown) b.put('quad', 'halo', hot(0xff761d, 0.084), 0, 0, 0.11, 0.85, 0.54, 1)
          if (j % 2 === 0) b.put('box', 'iron', steel, 0, 0, 0.073, 0.076, 0.207, 0.032)
        })
      }
    }
  }
}

export function hull(b, layout) {
  const rand = random(123)
  const { map, leverDown } = layout
  map.forEach((row, y) =>
    [...row].forEach((k, x) => {
      if (k === ' ') return
      if ('#TM'.includes(k)) return block(b, x, y, k, rand)
      if (k === 'D') return door(b, x, y, '#M'.includes(map[y - 1]?.[x]))
      if (k === '%') {
        b.put('box', 'iron', 0x333139, x, y, -0.12, 1, 1, 0.24)
        for (let i = 0; i < 37; i++) {
          const a = rand() * tau,
            d = rand() * 0.81,
            r = 0.12 + rand() * 0.32
          b.put(
            'rock',
            'wall',
            rand() < 0.5 ? 0xada59c : 0x8b8280,
            x + Math.cos(a) * d,
            y + Math.sin(a) * d,
            0.08 + rand() * 0.192,
            r,
            r * 0.72,
            r * 0.71,
            a,
          )
        }
        for (const s of [-1, 1])
          b.line('iron', steel, x - 0.27, y + s * 0.6, 0.6, x + 0.23, y + s * 0.34, 0.18, 0.073)
        return
      }
      const [stock, c] = layout.floors[y][x]
      b.put(
        'box',
        stock,
        new T.Color(c).multiplyScalar(0.86 + 0.24 * rand()),
        x,
        y,
        -0.14,
        0.997,
        0.997,
        0.28,
      )
      if (
        k === 'G' &&
        row[x - 1] === 'G' &&
        row[x + 1] === 'G' &&
        map[y - 1]?.[x] === 'G' &&
        map[y + 1]?.[x] === 'G'
      )
        generator(b, x, y)
      if (k === 'L') lever(b, x, y, leverDown)
      if (k === 's') {
        b.put('bevel', 'iron', 0x272928, x, y, 0.24, 0.96, 0.96, 0.48)
        for (let j = -2; j <= 2; j++)
          b.put('box', 'iron', steel, x, y + j * 0.145, 0.49, 0.81, 0.096, 0.047)
        hazard(b, x, y + 0.374, 0.523, 0.82)
      }
      furnish(b, k, x, y, layout, rand)
    }),
  )
  conduit(b, layout)
  for (const { x, start, end } of layout.tracks) {
    const y = (end + start) / 2,
      d = end - start + 1
    b.put('bevel', 'iron', black, x, y, -0.16, 1.89, d, 0.62)
    for (const side of [-1, 1]) {
      b.line(
        'iron',
        gunmetal,
        x - 0.88,
        y + side * (d / 2 - 0.13),
        -0.17,
        x + 0.88,
        y + side * (d / 2 - 0.13),
        -0.17,
        0.733,
      )
      for (const v of [-1, 1])
        b.line(
          'iron',
          steel,
          x + 0.68 * v,
          y + side * (d / 2 - 0.13),
          -0.17,
          x + 0.8 * v,
          y + side * (d / 2 - 0.13),
          -0.17,
          0.747,
        )
    }
    for (const s of [-0.87, -0.56, 0, 0.56, 0.87])
      b.put('box', 'iron', 0x514f4b, x + s, y, 0.17, 0.09, d, 0.07)
  }
}
export function tracks(b, { layout, travel }) {
  for (const { x, start, end } of layout.tracks) {
    const d = end - start + 1,
      n = d * 2
    for (let i = 0; i < n; i++) {
      const v = (i * 0.5 + travel) % d,
        y = start - 0.5 + v,
        z = 0.21 - 0.24 * Math.max(0, 1 - Math.min(v, d - v) * 1.6) ** 2
      b.put('bevel', 'iron', 0x524d4b, x, y, z, 1.76, 0.435, 0.233)
      b.line('iron', 0x91897f, x - 0.82, y - 0.111, z + 0.113, x + 0.82, y - 0.111, z + 0.113, 0.108)
      b.put('box', 'iron', 0x302e2c, x, y + 0.084, z + 0.123, 1.26, 0.085, 0.035)
      for (const s of [-1, 1]) {
        b.put('box', 'iron', 0x7f7d73, x + s * 0.65, y, z + 0.115, 0.228, 0.418, 0.132)
        b.put('pipe', 'iron', 0x3f3831, x + s * 0.65, y, z + 0.181, 0.113, 0.113, 0.057)
      }
    }
  }
}

export function fittings(b, { bulbs, leverDown, vents, cy, headlights }) {
  for (const [x, y, tone] of bulbs) {
    b.put('bevel', 'iron', black, x, y, 0.328, 0.47, 0.446, 0.644)
    b.put('drum', 'iron', 0x9e6c37, x, y, 0.636, 0.34, 0.34, 0.27)
    for (const side of [-1, 1]) b.put('box', 'iron', steel, x + side * 0.146, y, 0.74, 0.041, 0.129, 0.36)
    b.put('drum', 'iron', brass, x, y, 0.826, 0.28, 0.28, 0.098)
    b.put(
      'ball',
      leverDown ? 'iron' : 'ember',
      leverDown ? steel : hot(tone, 10),
      x,
      y,
      0.906,
      0.164,
      0.164,
      0.185,
    )
    if (!leverDown) b.put('quad', 'halo', hot(tone, 0.75), x, y, 1.15, 1.97, 1.97, 1)
  }
  for (const x of vents) {
    b.put('bevel', 'iron', gunmetal, x, cy * 2 + 0.332, 0.05, 1.31, 0.75, 0.61)
    for (let i = -2; i <= 2; i++)
      b.line(
        'iron',
        i % 2 ? 0x524231 : steel,
        x + i * 0.199,
        cy * 2 + 0.453,
        0.36,
        x + i * 0.199,
        cy * 2 + 0.862,
        0.34,
        0.174,
      )
  }
  for (const x of headlights) {
    b.put('bevel', 'iron', black, x, 0.78, 0.848, 0.79, 0.564, 0.38)
    b.put('box', 'ember', hot(0xffecbf, 5), x, 0.516, 0.965, 0.43, 0.117, 0.18)
    b.put('quad', 'halo', hot(0xffdd8c, 2.1), x, 0.48, 1.22, 1.78, 1.78, 1)
    b.put('quad', 'beam', hot(0xffdf98, 0.286), x, -1.432, 1.116, 3.87, 2.75, 1, -Math.PI / 2)
  }
}
