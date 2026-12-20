import * as T from 'three'

export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
const clamp = (n) => Math.max(0, Math.min(255, n))
const fade = (t) => t * t * (3 - 2 * t)

// Periodic stone and metal stock. Store pigment and relief, never a light direction.
function stock(kind) {
  const rand = random(7011)
  const earth = kind === 'earth',
    wall = kind === 'wall',
    plate = kind === 'plate',
    wood = kind === 'wood'
  const size = earth ? 1024 : 256,
    mask = size - 1,
    N = size * size
  const height = new Float32Array(N),
    base = new Float32Array(N)
  const idx = (x, y) => (x & mask) + (y & mask) * size
  function noise(step, amplitude, tint, sy = step) {
    const field = Float32Array.from({ length: N }, () => rand() - 0.5)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const a = x - (x % step),
          b = y - (y % sy),
          u = fade((x - a) / step),
          v = fade((y - b) / sy)
        const n =
          (1 - v) * ((1 - u) * field[idx(a, b)] + u * field[idx(a + step, b)]) +
          v * ((1 - u) * field[idx(a, b + sy)] + u * field[idx(a + step, b + sy)])
        height[x + y * size] += n * amplitude
        base[x + y * size] += n * tint
      }
  }
  function dent(cx, cy, r, h, t, aspect = 1) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const w = 1 - ((x - cx) ** 2 + ((y - cy) / aspect) ** 2) / (r * r)
        if (w <= 0) continue
        const i = idx(x, y)
        height[i] += w * h
        base[i] += Math.min(1, w * 3) * t
      }
  }
  base.fill(earth ? 176 : 201)
  if (earth) {
    noise(128, 29, 94)
    noise(32, 12, 53)
    noise(16, 6, 32)
    noise(4, 2.1, 24)
    noise(2, 1, 21)
    for (let k = 0; k < 32; k++) {
      const x = rand() * size,
        y = rand() * size,
        r = 5 + rand() ** 2 * 36
      dent(x, y, r * 1.26, 0.28 * r, 12, 0.87)
      dent(x, y, r, -0.77 * r, -56, 0.85)
      for (let j = 0; j < 70; j++) {
        const a = rand() * 6.28,
          d = r * (0.83 + rand() * 0.45)
        dent(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85, rand() * 3, rand() * 1.8, rand() * 64 - 31)
      }
    }
    // Gravel banks with a broad distribution of stone sizes.
    for (let bank = 0; bank < 590; bank++) {
      const x = rand() * size,
        y = rand() * size
      for (let j = 0; j < 64; j++) {
        const a = rand() * 6.28,
          d = rand() ** 0.65 * 42,
          r = 0.55 + rand() ** 6 * 4.7
        dent(
          x + Math.cos(a) * d,
          y + Math.sin(a) * d,
          r,
          r * (0.25 + rand()),
          rand() * 104 - 47,
          0.5 + rand() * 0.5,
        )
      }
    }
  } else {
    noise(32, 0.7, 43)
    noise(8, 0.47, 38)
    noise(2, wall ? 0.57 : 0.23, wall ? 55 : 28)
    if (wood) noise(32, 0.22, 55, 2)
    for (let n = 0; n < (wall ? 950 : 370); n++)
      dent(
        rand() * size,
        rand() * size,
        0.55 + rand() ** 3 * 4,
        -rand() * 0.72,
        rand() * 83 - 58,
        wood ? 0.22 : 0.8,
      )
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const a = x % 64,
          b = y % 64,
          i = idx(x, y)
        const edge = Math.min(a, b, 63 - a, 63 - b)
        if (plate || wall) {
          if (edge < 2) {
            height[i] -= 0.7
            base[i] -= 28
          }
          if (edge < 5 && rand() < 0.66) base[i] += 80
          if (plate) {
            const r = Math.hypot(Math.min(a, 63 - a) - 5, Math.min(b, 63 - b) - 5)
            if (r < 3.1) {
              base[i] -= 94
              height[i] -= 1
            }
            if (r < 1.92) {
              base[i] += 145
              height[i] += 2.1
            }
          }
        }
        if (wood && (y % 16 < 2 || (x + Math.floor(y / 16) * 43) % 96 < 2)) {
          base[i] -= 97
          height[i] -= 0.88
        }
      }
    if (wall)
      for (let j = 0; j < 11; j++) {
        let x = (((j * 7) % 16) % 4) * 64 + 9 + rand() * 46,
          y = Math.floor(((j * 7) % 16) / 4) * 64
        const sign = rand() < 0.5 ? 1 : -1
        for (let k = 0; k < 4; k++) {
          const vx = rand() - 0.5 + sign * 0.24
          for (let l = 0; l < 7; l++) {
            dent(x, y, 1.24, -0.85, -105)
            x += vx + (rand() - 0.5) * 1.9
            y++
          }
        }
      }
  }
  const rgb = new Uint8Array(N * 4),
    normal = new Uint8Array(N * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = idx(x, y),
        j = i * 4
      const v = base[i] + (rand() - 0.5) * (earth ? 48 : 39)
      const rust = earth ? 0 : Math.max(0, 175 - base[i]) * 0.65
      rgb[j] = clamp(v + rust * 0.8)
      rgb[j + 1] = clamp(v)
      rgb[j + 2] = clamp(v - rust)
      rgb[j + 3] = 255
      const u = height[idx(x - 1, y)] - height[idx(x + 1, y)],
        w = height[idx(x, y - 1)] - height[idx(x, y + 1)]
      const k = 127 / Math.hypot(u, w, 2)
      normal[j] = 128 + u * k
      normal[j + 1] = 128 + w * k
      normal[j + 2] = 128 + 2 * k
      normal[j + 3] = 255
    }
  function texture(data) {
    const m = new T.DataTexture(data, size, size)
    m.wrapS = m.wrapT = T.RepeatWrapping
    m.magFilter = T.LinearFilter
    m.minFilter = T.LinearMipmapLinearFilter
    m.generateMipmaps = true
    m.needsUpdate = true
    return m
  }
  const map = texture(rgb)
  map.colorSpace = T.SRGBColorSpace
  return { map, normalMap: texture(normal) }
}

// Attenuate only the sky contribution inside the cutaway. Local lights remain physical.
function finish(options, sky = 1, atlas = false, shield = false) {
  const mat = new T.MeshStandardMaterial(options)
  mat.customProgramCacheKey = () => sky + '_' + atlas + '_' + shield
  mat.onBeforeCompile = (shader) => {
    if (atlas)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vec2 off=floor(fract(instanceMatrix[3].xy*vec2(.324,.637)+instanceMatrix[3].yx*.112)*4.);
      vMapUv=(uv*.994+.003+off)*.25;
      vNormalMapUv=vMapUv;`,
      )
    const direct = T.ShaderChunk.lights_fragment_begin
      .replace('NUM_POINT_LIGHTS > 0', shield ? '0' : 'NUM_POINT_LIGHTS > 0')
      .replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= ' +
          sky.toFixed(4) +
          ';',
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_begin>',
      direct + '\n#if defined( RE_IndirectDiffuse )\nirradiance *= ' + sky.toFixed(4) + ';\n#endif\n',
    )
  }
  return mat
}
export function surfaces({ light, leverDown }) {
  const sky = leverDown ? (light === 'day' ? 0.52 : 0.405) : light === 'night' ? 2.5 : 1
  const daylight = light !== 'night'
  const wear = stock('wear')
  const mats = {
    earth: finish(
      { ...stock('earth'), color: daylight ? 0x83756b : 0x7c777a, roughness: 0.94 },
      light === 'dark' ? 0 : 1,
      false,
      !leverDown,
    ),
    wall: finish({ ...stock('wall'), roughness: 0.52, metalness: 0.21 }, 1, true),
    plate: finish({ ...stock('plate'), roughness: 0.69, metalness: 0.27 }, sky, true),
    wood: finish({ ...stock('wood'), roughness: 0.86 }, sky, true),
    iron: finish({ ...wear, roughness: 0.41, metalness: 0.33 }, daylight ? 1 : 1.82),
    prop: finish({ ...wear, roughness: 0.51, metalness: 0.18 }, sky * 1.14),
    matte: finish({ roughness: 0.87 }, sky),
    fur: finish({ roughness: 0.68 }, daylight ? 1.2 : 3.55),
    shell: finish({ roughness: 0.415, metalness: 0.16 }, daylight ? 1 : 4.6),
    ember: new T.MeshBasicMaterial(),
  }
  mats.plate.userData.cast = mats.wood.userData.cast = false
  return mats
}
