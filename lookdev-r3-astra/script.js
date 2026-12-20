import { placement } from './visibility.js'
// All coordinates are cell centres. x east, y south, z up. One unit = one cell.
const fortress = [
  '          #####         ',
  'T##########x..#########T',
  '#.b.b.b.b.#...#m.srr.#.#',
  '#.b.b.b.b.#.L.#m.....#s#',
  '#.........#...#......#.#',
  '#...tt....#..x#.....x#.#',
  '#.........#...#......#.#',
  '#########D##D##......#s#',
  '#.......#.....##D#####.#',
  '#.fffff.#...GGG......D.#',
  '#s......D...GGG..##D##.#',
  '#.fffff.#...GGG..#x.x#s#',
  '#.......#........#x..#.#',
  '###########M....########',
  '#xxx..k.ww.#....#......#',
  '#..........#....#.RRRR.#',
  '#..tt......D....D.....s#',
  '#.......xx.#....#x.....#',
  '#.......xx.#.s..#x...xx#',
  'T######################T',
]
const starter = [
  'T#######T',
  '#L......#',
  '#.RRRR..#',
  '#......s#',
  '#s.GGG..#',
  '#..GGG.s#',
  '#..GGG..#',
  '#.......#',
  'T#######T',
]

export const chapters = {
  day: '낮 습격',
  night: '밤 습격',
  dark: '암흑기',
  small: '시작 갑판',
  placeA: '설치 가능',
  placeB: '설치 불가',
  chase: '밤 추격',
}

export function script(name, breach, count) {
  const small = name === 'small',
    chase = name === 'chase',
    preview = name.startsWith('place')
  const leverDown = small || name === 'day' || name === 'night'
  const light = preview || name === 'day' ? 'day' : name === 'dark' ? 'dark' : 'night'
  const map = (small ? starter : fortress).slice()
  const hole = breach && name === 'night' ? [23, 9] : null
  if (hole) map[9] = map[9].slice(0, -1) + '%'
  const cx = (map[0].length - 1) / 2,
    cy = (map.length - 1) / 2
  const generator = small ? [4, 5] : [13, 10]
  const tracks = (small ? [-1.5, 9.5] : [-1.5, 24.5]).map((x) => ({
    x,
    start: small ? 0 : 1,
    end: map.length - 1,
  }))
  const lines = small
    ? [
        [
          [4, 5],
          [4, 3],
          [8, 3],
          [8, 0],
        ],
        [
          [4, 3],
          [0, 3],
          [0, 0],
        ],
        [
          [4, 5],
          [4, 8],
          [8, 8],
        ],
        [
          [4, 8],
          [0, 8],
        ],
      ]
    : [
        [
          [13, 9],
          [13, 7],
          [10, 7],
          [10, 1],
          [0, 1],
        ],
        [
          [13, 7],
          [14, 7],
          [14, 1],
          [23, 1],
        ],
        [
          [12, 10],
          [10, 10],
          [10, 13],
          [11, 13],
          [11, 19],
          [0, 19],
        ],
        [
          [14, 10],
          [16, 10],
          [16, 19],
          [23, 19],
        ],
      ]
  const amber = 0xffb65e
  const bulbs = small
    ? []
    : [
        [1.19, 1.82, amber],
        [6.35, 6.32, amber],
        [11, 5.92, amber],
        [19.79, 2.91, 0x9fdbff],
        [6.84, 9.81, 0xffe68c],
        [5.08, 13.84, amber],
        [17.28, 14.82, amber],
        [15.17, 12.36, amber],
        [1.16, 16.81, amber],
        [9.81, 14.31, amber],
        [20.08, 6.87, 0xbacff3],
        [1.12, 6.12, amber],
        [9, 8.86, amber],
        [10, 12, amber],
        [18.94, 11.93, amber],
        [20, 18, amber],
        [22.32, 5.05, amber],
        [22.32, 12, amber],
        [2.21, 8.09, 0xfbe5a9],
      ]
  const decor = small
    ? []
    : [
        ['shelf', 2.67, 6.23],
        ['shelf', 8.31, 6.23],
        ['shelf', 12.24, 0.796],
        ['shelf', 6.56, 18.2],
        ['shelf', 2.17, 18.2],
        ['shelf', 19.21, 17.26],
        ['console', 20.33, 4],
        ['console', 15.12, 5.87],
        ['pipes', 4.9, 7.71],
        ['pipes', 3.5, 12.06],
        ['pipes', 0.84, 4.14, 1],
        ['pipes', 12, 15.39, 1],
        ['pipes', 15.39, 15.39, 1],
        ['pipes', 18.2, 7.05],
        ['pipes', 19.97, 13.78],
        ['pipes', 9.77, 16.41, 1],
        ['stripe', 11.28, 9.08, 1],
        ['stripe', 14.95, 11.24, 1],
        ['stripe', 13.33, 17.15],
        ['vent', 13.77, 14.28],
        ['vent', 12.09, 18],
        ['vent', 9.21, 11.63],
        ['vent', 2.21, 15.31],
      ].map(([kind, x, y, q = 0]) => ({ kind, x, y, a: (q * Math.PI) / 2 }))
  const layout = {
    map,
    bulbs,
    decor,
    headlights: light === 'dark' ? [3, 20] : [],
    vents: small ? [] : [3, 20],
    centerY: cy + (chase ? 1.64 : 0),
    armed: leverDown || chase,
    light,
    leverDown,
    cx,
    cy,
    focusX: cx + (small ? 0 : leverDown ? 3.5 : 0),
    floors: floors(map, small),
    tracks,
    generator,
    lines,
    hole,
  }
  if (preview) layout.preview = name === 'placeA' ? placement(map, 23, 9, 8) : placement(map, 5, 4, 8)
  const plan = raidPlan(small, chase)
  const entering = hole ? 2 : 0
  const extra =
    count === 200 && name === 'night' ? 200 - plan.length - entering : small ? 6 : chase ? 14 : 13
  const emplacements = []
  map.forEach((row, y) =>
    [...row].forEach((k, x) => {
      if (k === 'T' || k === 'M') emplacements.push({ kind: k, x, y })
    }),
  )
  const steps = small
    ? [
        [7, 3],
        [7, 5],
        [1, 4],
      ]
    : [
        [22, 3],
        [22, 7],
        [22, 11],
        [22, 16],
      ]
  return (t) => {
    const monsters = leverDown || chase ? crowd(plan, t, extra, chase, small) : []
    if (hole) {
      // Two nearby attackers take the gap. Other groups retain their targets.
      for (const s of [-1, 1]) {
        const path = Math.min(4, (t - (s < 0 ? 0 : 0.55)) * 2.56)
        const inside = path >= 3
        const wait = t - (s < 0 ? 0 : 0.55) - 4 / 2.56
        monsters.push({
          x: 25 - Math.min(path, 3),
          y: 9 + s * Math.max(0, path - 3),
          stride: Math.sin(t * 12 + s),
          a: inside ? (s * Math.PI) / 2 : Math.PI,
          state: wait >= 0 ? 'strike' : 'walk',
          push: 0,
          hit: wait >= 0.3 ? pulse(wait - 0.3, 0.86, 0.19) : 0,
        })
      }
    }
    for (const m of monsters)
      m.z =
        m.x <= map[0].length - 0.5 && m.y < map.length - 0.5
          ? 0.105
          : tracks.some(
                ({ x, start, end }) => Math.abs(x - m.x) <= 1 && m.y >= start - 0.5 && m.y <= end + 0.5,
              )
            ? 0.36
            : -0.398
    const crew = monsters.length
      ? steps.map(([x, y], i) => ({
          x,
          y,
          z: 0.54,
          job: 'defend',
          a: x === 1 ? Math.PI : 0,
          flash: x === 1 ? 0 : pulse(t - 12 + [0.026, 0.21, 0.003, 0.05][i], 0.58 + i * 0.023, 0.103),
        }))
      : domestic(t)
    const guns = emplacements.map(({ kind, x, y }) => {
      const fire = x > cx && leverDown
      const track = fire
        ? monsters
            .filter((m) => m.state === 'walk' && Math.abs(m.y - y) <= 5 && m.x > x)
            .sort((a, b) => a.x - b.x)[0]
        : null
      const a = kind === 'M' ? -0.18 : track ? Math.atan2(track.y - y, track.x - x) : x === 0 ? Math.PI : 0
      return {
        kind,
        x,
        y,
        a,
        active: leverDown,
        beam: fire,
        flash: fire ? pulse(t - 12 + (y < cy ? 0.018 : 0.051), 0.41, 0.1) : 0,
      }
    })
    const mortar = leverDown && !small ? { from: [11, 13], to: [26, 10], age: (t + 0.115) % 3 } : null
    return {
      layout,
      t,
      travel: leverDown ? 0 : t * 1.5,
      monsters,
      crew,
      guns,
      mortar,
      pulse: 1 + 0.125 * Math.sin(t * 4.8) + 0.035 * Math.sin(t * 10),
    }
  }
}

function floors(map, small) {
  return map.map((row, y) =>
    [...row].map((_, x) => {
      if (!small) {
        if (x < 10 && y < 7) return ['wood', 0xae774a]
        if (x >= 15 && x <= 20 && y < 8) return ['plate', 0x8cb5c6]
        if (x < 8 && y > 7 && y < 13) return ['plate', 0x747951]
        if (x < 11 && y > 13) return ['plate', 0x90694c]
        if (x > 16 && y > 13) return ['plate', 0x746757]
      }
      if (map[y][x] === 'G') return ['plate', 0xb16b38]
      return ['plate', 0x746e65]
    }),
  )
}
function raidPlan(small, chase) {
  const group = [],
    occupied = new Set()
  function pack(x, y, south, limit) {
    let n = 0
    for (let depth = 0; depth <= 2; depth++)
      for (const j of [0, 1, -1, 2, -2]) {
        if (Math.abs(j) > depth || n >= limit) continue
        const u = x + (south ? j : depth),
          v = y + (south ? depth : j)
        if (occupied.has(u + ',' + v)) continue
        occupied.add(u + ',' + v)
        group.push({
          x: u,
          y: v,
          south,
          depth,
          arrival: 0.58 + (((y + x) * 0.137) % 1.12) + depth * 0.45 + n * 0.037,
        })
        n++
      }
  }
  if (small) {
    pack(9, 3, false, 7)
    pack(9, 6, false, 6)
  } else {
    for (const [y, n] of [
      [3, 7],
      [7, 6],
      [11, 8],
      [16, 6],
      [19, 4],
    ])
      pack(24, y, false, n)
    pack(23, 20, true, 4)
    if (chase) for (const x of [4, 9, 15, 19]) pack(x, 20, true, 7)
  }
  return group
}

const fract = (x) => x - Math.floor(x)
const pulse = (t, period, width) => Math.max(0, 1 - (fract(t / period) * period) / width)
const lanePhase = (lane) => 0.013 + lane * 0.618 + Math.sin(lane * 93.8) * 0.373
// When lane 3 (row 7) reaches the back of the fan, the leader falls.
// Three move up together. The strike clock belongs to the spot.
const handoff = 12 + (fract(lanePhase(3)) - 2) / 0.198
export function strikePhase(arrival, t, takeover = null) {
  const first = arrival + 0.3
  if (t < first) return 0
  if (takeover === null || t < takeover) return pulse(t - first, 0.86, 0.21)
  const due = first + Math.ceil((takeover - first) / 0.86) * 0.86
  const next = Math.max(due, takeover + 1 / 3)
  return t < next ? 0 : pulse(t - next, 0.86, 0.21)
}
function crowd(plan, t, extra, chase, small) {
  const members = plan.map(({ x, y, south, arrival, depth }, i) => {
    const relay = !small && !chase && y === 7
    const advance = relay && t >= handoff ? Math.max(0, 1 - (t - handoff) * 3) : 0
    const before = chase ? 0 : Math.max(0, arrival - t)
    const hit = depth === 0 ? strikePhase(chase ? 0 : arrival, t, relay ? handoff : null) : 0
    const stride = Math.sin(t * 13 + i * 2.13)
    const offset = before * 2.7 + advance
    const push = before > 0 ? 0 : depth ? 0.076 * Math.sin(t * 6.7 + i) : -0.103 * hit
    return {
      x: x + (south ? 0 : offset),
      y: y + (south ? offset : 0),
      a: (south ? -Math.PI / 2 : Math.PI) + Math.sin(i * 9) * depth * 0.19,
      state: before || advance ? 'walk' : depth ? 'push' : 'strike',
      stride,
      hit,
      push,
    }
  })
  for (let i = 0; i < extra; i++) {
    const lane = i % 21,
      rank = Math.floor(i / 21),
      n = Math.ceil((extra - lane) / 21)
    const offset = fract(lanePhase(lane) + rank / n - (t - 12) * (chase ? 0.59 : 0.198))
    const stride = Math.sin(t * 14 + lane * 1.3 + rank * 2.5)
    const drift = 0.222 * Math.sin(i * 147.77 + t * 2.3)
    const stagger =
      n > 1 ? 0.238 * Math.sin(rank * 28.13 + lane * 6.33 + t * 1.4) * Math.sin(offset * Math.PI) : 0
    const y = small ? lane : (lane * 8 + 4) % 21
    members.push({
      x: chase
        ? y + 1
        : (small ? 12 : 27) + offset * (n > 1 ? 13 : 10) + stagger + Math.max(0, 2.96 - t) * 2.7,
      y: chase ? 23 + offset * 2.52 : y + drift,
      a: (chase ? -Math.PI / 2 : Math.PI) + drift * 1.24,
      state: 'walk',
      stride,
      hit: 0,
      push: 0,
    })
  }
  return members
}

function domestic(t) {
  return [
    ['eat', 3.09, 4.96, 0.16],
    ['water', 4.87 + 0.31 * Math.sin(t * 0.77), 10, Math.PI / 2],
    ['research', 17.75, 2.94, -1.03],
    ['cook', 6.42, 14.93, -1.98],
  ].map(([job, x, y, a], i) => ({
    job,
    x,
    y,
    a: a + 0.119 * Math.sin(t * 2 + i),
    z: 0.027,
    stride: Math.sin(t * 3.5 + i * 1.84),
  }))
}
