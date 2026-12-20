import * as T from 'three'
import { hot } from './parts.js'
import { random } from './surfaces.js'

export function haze(fragment) {
  return new T.ShaderMaterial({
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 p;
      varying vec3 tint;
      void main(){
        p=uv;
        tint=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 tint;
      void main(){
        ${fragment}
        gl_FragColor=vec4(tint*intensity,1.);
      }`,
  })
}
export const halo = haze('float intensity=pow(max(0.,1.-length(p-.5)*2.),3.);')
export const beam = haze(`
  float edge=abs(p.y-.5)*2./(.075+p.x);
  float intensity=(1.-smoothstep(.34,1.,edge))*(1.-smoothstep(.0,1.,p.x))*(.6+.4*(1.-edge));
`)

export function shell(b, { from: [x, y], to: [X, Y], age }) {
  // Vertical ballistic arc, with a small lateral bend so the wake reads at 90 degrees.
  const t = age < 0.8 ? age : age - 3
  if (t < -1.43) return
  const trajectory = (u) => [
    x + (X - x) * u,
    y + (Y - y) * u - 6 * u * (1 - u),
    1.67 * (1 - u) + 0.42 * u + 21 * u * (1 - u),
  ]
  const progress = Math.min(1, 1 + t / 1.43)
  for (let i = 0; i < 50; i++) {
    const u = progress - i * 0.019
    if (u <= 0) break
    const fade = (1 - i / 52) * (1 - Math.max(0, t) * 1.25)
    const p = trajectory(u),
      q = trajectory(Math.max(0, u - 0.019))
    b.line('ember', hot(0xffa447, fade * 2), ...p, ...q, 0.012 + 0.044 * fade, 'claw')
    b.put('quad', 'halo', hot(0xff963e, 0.196 * fade), ...p, 0.39, 0.39, 1)
  }
  if (t < 0) {
    b.put('ball', 'ember', hot(0xffeba5, 7), ...trajectory(progress), 0.23, 0.23, 0.23)
    b.put('quad', 'halo', hot(0xff963e, 3), ...trajectory(progress), 1.49, 1.49, 1)
    return
  }
  const r = random(87),
    power = (1 - t * 1.25) ** 3
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28,
      d = (0.52 + t * 4.53) * r()
    b.put(
      'quad',
      'dust',
      hot(0xff8027, power * 0.33),
      X + Math.cos(a) * d,
      Y + Math.sin(a) * d,
      1.38,
      0.85,
      0.73,
      1,
      a + t,
    )
  }
  for (let i = 0; i < 19; i++) {
    const a = r() * 6.28,
      d = (0.36 + t * 3.74) * r(),
      w = (0.31 + r() * 0.62) * Math.sqrt(power)
    b.put(
      'rock',
      'ember',
      hot(i % 4 ? 0xff6d1a : 0xffe897, power * (1 + r() * 6)),
      X + Math.cos(a) * d,
      Y + Math.sin(a) * d,
      0.71 + r() * 0.47,
      w,
      w * 0.81,
      w,
    )
  }
  b.put('quad', 'halo', hot(0xff7517, 3 * power), X, Y, 1.69, 4.8, 4.8, 1)
  for (let i = 0; i < 55; i++) {
    const a = r() * 6.28,
      d = (0.63 + t * 14) * (0.46 + r() * 0.82)
    const dx = Math.cos(a) * d,
      dy = Math.sin(a) * d,
      k = 0.63 + 0.341 * r()
    b.line(
      'ember',
      hot(0xffb641, power * (0.62 + r() * 5)),
      X + dx * k,
      Y + dy * k,
      1.46,
      X + dx,
      Y + dy,
      1.49,
      0.014 + r() * 0.047,
      'claw',
    )
  }
}

// Small, world-space particles. Noise stays attached to each expanding eddy.
export const dust = haze(`
  vec2 v=(p-.5)*2.;
  float r=length(v);
  float f=.74+.21*sin(v.x*9.+v.y*3.)*cos(v.y*8.-v.x*5.)+.16*sin(v.y*17.+v.x*11.);
  float intensity=f*(1.-smoothstep(.04,.94,r+.08*sin(v.x*18.)*cos(v.y*14.)));
`)
export function breachDust(b, x, y, t) {
  for (let i = 0; i < 22; i++) {
    const u = (t * 0.47 + i * 0.619) % 1,
      a = i * 1.68
    b.put(
      'quad',
      'dust',
      hot(0xb6c2d1, 0.054 * (1 - u)),
      x + Math.cos(a) * u * 0.99,
      y + Math.sin(a) * u * 1.24,
      0.56 + u,
      0.36 + u,
      0.43 + u,
      1,
      a + u,
    )
  }
}

export function exhaust(b, { layout, t }) {
  for (const x of layout.vents) {
    for (let i = 0; i < 19; i++) {
      const u = (t * 0.57 + i / 19) % 1
      const w = 0.42 + u * 1.38
      const y = layout.cy * 2 + 0.5 + u * 4.22
      b.put(
        'quad',
        'dust',
        hot(0xbcc2c9, 0.034 * (1 - u) ** 1.5),
        x + (0.087 + 0.27 * u) * Math.sin(17 * u + x + t) + u * 0.13,
        y,
        0.68 + u,
        w,
        w * 1.31,
        1,
        i + t * 0.43,
      )
    }
  }
}
