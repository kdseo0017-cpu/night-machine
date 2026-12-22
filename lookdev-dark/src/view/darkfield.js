// Where the dark is, and what shape it has there. One set of numbers and one piece of shader code, read by the sheet that
// is drawn, by its shadow, by the shade under its edge, by the eyes that sit on it and by every surface that loses the
// light of the sky when the edge passes over it.
//
// The dark is a sheet with an edge. Everything follows from ONE number per place: s, how many tiles behind the edge the
// place lies (negative: still free). Two things make the edge:
//   the front   a line that crosses the land (it comes, or it leaves again)
//   the hull    a machine that moves keeps the edge off itself; the slower it is, the nearer the edge comes. When it is
//               lost, the edge climbs the walls and closes over the deck like an iris, over the heart last ("lid").
// The edge is never a clean line: it hangs back where it is caught (on rocks, and on points of the ground), and bellies
// forward between them.
import * as THREE from 'three';

export const HULL_IN = 10; // the way from the hull's outline to the heart counts as this many tiles, whatever the ray
const v4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);

export const DK = {
  uDkOn: { value: 0 }, // 0: there is no dark in the picture at all
  uDkFront: { value: v4(1, 0, 0, 0) }, // travel direction (x, z), where the edge stands along it, +1 dark behind the line / -1 dark ahead of it / 0 dark everywhere
  uDkMid: { value: v4() }, // the middle of the base (x, z), how far the world has slid under the machine (x, z)
  uDkHold: { value: v4(5, 3, 2.6, 0) }, // how far the edge is kept off: ahead, beside, behind; how far the lid is closed (0..1)
  uDkLip: { value: v4(3, 0.7, 1, 0) }, // height of the wave at the front, round the hull; how deep the edge is scalloped; how far the swallowed shape has sunk
  uDkDrive: { value: v4(0, -1, 0, 0) }, // the way the machine drives (x, z)
  uDkHull: { value: null }, uDkHullR: { value: v4(0, 0, 1, 1) }, // distance to the hull, way out
  uDkSnag: { value: null }, // points that hold the edge back (repeats after 64 tiles)
  uDkUnder: { value: null }, uDkUnderR: { value: v4(0, 0, 1, 1) }, // what lies under the sheet: its height, spread into tents
  uDkFold: { value: null }, uDkLie: { value: null }, // baked: the folds of the edge, the creases of the sheet far behind it
  uDkFoldK: { value: v4(1, 1, 1, 1) }, uDkLieK: { value: v4(1, 1, 1, 1) }, // what a stored 1.0 stands for: height, slope along, slope across
  // the light that is left where the dark lies
  uDkSky: { value: new THREE.Vector3() }, uDkGnd: { value: new THREE.Vector3() },
  uDkWay: { value: v4(0, 0, 0, 0) }, // the try: 0 sheet, 1 plates
};
export const FOLD_L = 32, FOLD_S = 24, LIE_L = 32, SNAG_L = 64;

/** For smoke, dust and beams: 1 where the land is free, 0 where the dark lies. Needs DARK_SKY and DARK_PARS. */
export const DARK_FREE = /* glsl */ `
float nmDkFree( vec2 p, float soft ) { return uDkOn < 0.5 ? 1.0 : 1.0 - smoothstep( - soft, soft * 0.5, nmDk( p ).s ); }
`;

/** How much of the sky is gone at a place (0..1): for every surface, from the line of the front alone. */
export const DARK_SKY = /* glsl */ `
uniform float uDkOn; uniform vec4 uDkFront; uniform vec4 uDkMid; uniform vec3 uDkSky; uniform vec3 uDkGnd;
float nmDkSky( vec2 p ) {
  if ( uDkOn < 0.5 ) return 0.0;
  if ( uDkFront.w == 0.0 ) return 1.0;
  return smoothstep( -1.0, 6.0, uDkFront.w * ( uDkFront.z - dot( p - uDkMid.xy, uDkFront.xy ) ) );
}
`;

export const DARK_PARS = /* glsl */ `
uniform vec4 uDkHold; uniform vec4 uDkLip; uniform vec4 uDkDrive;
uniform sampler2D uDkHull; uniform vec4 uDkHullR; uniform sampler2D uDkSnag; uniform sampler2D uDkUnder; uniform vec4 uDkUnderR;
uniform sampler2D uDkFold; uniform sampler2D uDkLie; uniform vec4 uDkFoldK; uniform vec4 uDkLieK; uniform vec4 uDkWay;
struct Dk { float s, wf, tent, hull; vec2 out2; }; // tiles behind the edge, share of the front (1) or the hull (0), height of what lies under, distance to the hull, the way out from it
Dk nmDkAt( vec2 p ) {
  Dk d; vec2 w = p + uDkMid.zw;
  vec3 sn = texture2D( uDkSnag, w * ${(1 / SNAG_L).toFixed(6)} ).rgb;
  d.tent = texture2D( uDkUnder, ( p - uDkUnderR.xy ) * uDkUnderR.zw ).r;
  vec4 h = texture2D( uDkHull, ( p - uDkHullR.xy ) * uDkHullR.zw );
  d.out2 = h.yz; d.hull = h.x;
  float a = dot( h.yz, uDkDrive.xy ), fw = max( a, 0.0 ), bk = max( - a, 0.0 ); fw *= fw; bk *= bk;
  float keep = mix( uDkHold.y, uDkHold.x, fw ); keep = mix( keep, uDkHold.z, bk );
  // the closer the edge is let in, the tighter it is drawn
  float lag = sn.r * 1.5 + sn.g * 0.4 + sn.b * 0.9, close = clamp( keep / 3.0, 0.25, 1.0 );
  keep = mix( keep, - ${(HULL_IN + 1.6).toFixed(1)}, uDkHold.w );
  float dH = h.x - keep - lag * uDkLip.z * close * step( 0.0, h.x + 0.5 ) - d.tent * 0.35;
  if ( uDkFront.w == 0.0 ) { d.s = dH; d.wf = 0.0; return d; }
  float dF = uDkFront.w * ( uDkFront.z - dot( p - uDkMid.xy, uDkFront.xy ) ) - ( lag * 1.5 - 1.6 ) * uDkLip.z - d.tent * 0.9;
  float k = 2.0, f = clamp( 0.5 + 0.5 * ( dH - dF ) / k, 0.0, 1.0 );
  d.s = mix( dH, dF, f ) - k * f * ( 1.0 - f ); d.wf = f;
  return d;
}
#if NM_WAY == 1
// a way that was tried: slabs of slate. Every slab lies in one piece, before or behind the edge.
vec2 nmHash2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.xx + q.yz ) * q.zy ); }
vec4 nmSlab( vec2 p ) { // centre (x, z), distance to the crack, seed
  vec2 w = ( p + uDkMid.zw ) / 2.4, i = floor( w ), best = vec2( 0.0 ); float a = 9.0, b = 9.0, seed = 0.0;
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) { vec2 c = i + vec2( float( x ), float( y ) ); c += 0.12 + 0.76 * nmHash2( c ); float l = length( w - c ); if ( l < a ) { b = a; a = l; best = c; seed = nmHash2( c + 7.0 ).x; } else b = min( b, l ); }
  return vec4( best * 2.4 - uDkMid.zw, ( b - a ) * 1.2, seed );
}
Dk nmDk( vec2 p ) { vec4 c = nmSlab( p ); Dk d = nmDkAt( c.xy ), e = nmDkAt( p ); d.hull = e.hull; d.out2 = e.out2; d.tent = e.tent; return d; }
#else
#define nmDk nmDkAt
#endif
// the smooth shape: steep out of the hem, a rounded crest, a long back; and tents over whatever stands under it
float nmDkBody( Dk d ) {
  float s = max( d.s, 0.0 ), H = mix( uDkLip.y, uDkLip.x, d.wf ), L = mix( 2.1, 4.2, d.wf ), x = s / L;
  float body = H * ( 1.0 - exp( - 2.6 * x ) ) * mix( 0.16, 1.0, exp( - x * x * 0.32 ) );
  float t = d.tent * ( 1.0 - uDkLip.w ) * min( 1.0, 0.35 + s * 0.9 ), hem = 0.07 * min( 1.0, s * 6.0 );
  return hem + body + ( 1.1 + 0.8 * uDkHold.w * smoothstep( 2.5, 0.5, d.hull ) ) * t; // what is caught shows through the wave as well
}
// baked folds: x relief, yz slope in the picture's plane (x, z)
vec3 nmDkFoldAt( float u, float s, vec2 along, vec2 inward, float size ) {
  vec3 f = texture2D( uDkFold, vec2( u / ( ${FOLD_L.toFixed(1)} * size ), clamp( s / ( ${FOLD_S.toFixed(1)} * size ), 0.003, 0.985 ) ) ).rgb * 2.0 - 1.0;
  f.yz = f.yz * abs( f.yz ) * uDkFoldK.yz;
  f *= 1.0 - smoothstep( 0.22, 0.72, s / ( ${FOLD_S.toFixed(1)} * size ) ); // the folds run out before the picture ends
  return vec3( f.x * uDkFoldK.x * size, along * f.y + inward * f.z );
}
vec3 nmDkFolds( Dk d, vec2 p ) {
#if NM_WAY == 1
  { vec4 c = nmSlab( p ); vec2 a = nmHash2( c.xy + uDkMid.zw ) - 0.5, way = mix( - d.out2, - uDkFront.xy * uDkFront.w, d.wf );
    vec2 g = a * 0.35 - way * 1.5 * exp( - max( d.s, 0.0 ) * 0.35 ) * ( 0.4 + c.w ); float crack = smoothstep( 0.0, 0.16, c.z );
    return vec3( dot( g, p - c.xy ) + 0.25 * c.w - 0.5 * ( 1.0 - crack ), g ); }
#elif NM_WAY == 2
  return vec3( 0.0 );
#endif
  vec2 w = p + uDkMid.zw; vec3 r = vec3( 0.0 );
  float s = max( d.s, 0.0 );
  if ( d.wf > 0.02 ) {
    vec2 al = vec2( - uDkFront.y, uDkFront.x );
    r += d.wf * nmDkFoldAt( dot( w, al ), s, al, - uDkFront.xy * uDkFront.w, 1.0 ) * ( uDkLip.x / 3.0 );
  }
  if ( d.wf < 0.98 ) {
    // round the hull the folds run away from it on every side: two directions, blended at the corners
    float zz = smoothstep( 0.25, 0.75, d.out2.y * d.out2.y ), size = 0.62; vec3 q = vec3( 0.0 );
    if ( zz > 0.02 ) q += zz * nmDkFoldAt( w.x + 5.0, s, vec2( 1.0, 0.0 ), vec2( 0.0, sign( d.out2.y ) ), size );
    if ( zz < 0.98 ) q += ( 1.0 - zz ) * nmDkFoldAt( w.y, s, vec2( 0.0, 1.0 ), vec2( sign( d.out2.x ), 0.0 ), size );
    r += ( 1.0 - d.wf ) * q * min( 1.4, uDkLip.y / 1.1 + 0.15 ) * ( 1.0 - 0.7 * uDkLip.w );
  }
  // far behind the edge the sheet lies on the land: long bends, sharp ridges
  float far = smoothstep( 1.0, 8.0, s ) * ( 1.0 - 0.5 * uDkHold.w );
  vec3 l = texture2D( uDkLie, w * ${(1 / LIE_L).toFixed(6)} ).rgb * 2.0 - 1.0, l2 = texture2D( uDkLie, vec2( 0.7986 * w.x + 0.6018 * w.y, 0.7986 * w.y - 0.6018 * w.x ) * ${(0.41 / LIE_L).toFixed(6)} + 0.3 ).rgb * 2.0 - 1.0;
  l.yz = l.yz * abs( l.yz ) * uDkLieK.yz; l2.yz = l2.yz * abs( l2.yz ) * uDkLieK.yz;
  r *= 1.0 - 0.45 * far;
  r += far * ( vec3( l.x * uDkLieK.x, l.yz ) * 0.45 + vec3( l2.x * uDkLieK.x * 2.4, 0.7986 * l2.y - 0.6018 * l2.z, 0.6018 * l2.y + 0.7986 * l2.z ) * 0.55 );
  return r;
}
`;

let snagData = null;
const SN = 384;
/** The same numbers for the processor: how far the edge hangs back at a place of the world (tiles). */
export function snagAt(x, z) {
  const w = (v) => ((Math.floor((v * SN) / SNAG_L) % SN) + SN) % SN, k = (w(z) * SN + w(x)) * 4;
  return (snagData[k] * 1.5 + snagData[k + 1] * 0.4 + snagData[k + 2] * 0.9) / 255;
}
/** The points that hold the edge back: r many tiles apart, g close together; b a slow swell. Repeats after 64 tiles. */
export function snagTexture(hash2, fbm) {
  const N = SN, a = (snagData = new Uint8Array(N * N * 4)), field = (x, z, cell, seed, reach) => {
    const n = SNAG_L / cell, i = Math.floor(x / cell), j = Math.floor(z / cell); let best = 0;
    for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const u = ((i + c) % n + n) % n, v = ((j + b) % n + n) % n;
      const d = Math.hypot((i + c + 0.1 + 0.8 * hash2(u, v, seed)) * cell - x, (j + b + 0.1 + 0.8 * hash2(u, v, seed + 1)) * cell - z);
      best = Math.max(best, (0.55 + 0.45 * hash2(u, v, seed + 2)) * Math.exp(-d / reach));
    }
    return best;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) * SNAG_L) / N, z = ((j + 0.5) * SNAG_L) / N, k = (j * N + i) * 4;
    a[k] = 255 * field(x, z, SNAG_L / 10, 401, 2.0); a[k + 1] = 255 * field(x, z, SNAG_L / 32, 411, 0.6); a[k + 2] = 255 * fbm(x / 8, z / 8, 421, 2, 8); a[k + 3] = 255;
  }
  const t = new THREE.DataTexture(a, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

const HPX = 6, HM = 14; // texels per tile, tiles around the map
/** The hull seen from the dark: how far a place lies outside it (or, inside, how far still to the heart, negative), and the way out. */
export class HullField {
  constructor() { this.tex = null; this.data = null; }
  build(map, gen) {
    if (this.tex) this.tex.dispose();
    const W = (map.w + 2 * HM) * HPX, H = (map.h + 2 * HM) * HPX, a = new Float32Array(W * H * 4), deck = (x, y) => y >= 0 && y < map.h && x >= 0 && x < map.w && map.rows[y][x] !== ' ';
    const rim = [];
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (deck(x, y) && !(deck(x - 1, y) && deck(x + 1, y) && deck(x, y - 1) && deck(x, y + 1))) rim.push([x, y]);
    const g = gen || { x: map.w / 2, z: map.h / 2 };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = -HM + (i + 0.5) / HPX, z = -HM + (j + 0.5) / HPX, k = (j * W + i) * 4;
      if (deck(Math.floor(x), Math.floor(z))) {
        const dx = x - g.x, dz = z - g.z, r = Math.hypot(dx, dz) || 1e-3, ux = dx / r, uz = dz / r; let e = r;
        while (deck(Math.floor(g.x + ux * e), Math.floor(g.z + uz * e))) e += 0.12;
        a[k] = -(1 - r / e) * HULL_IN; a[k + 1] = ux; a[k + 2] = uz;
      } else {
        let best = 1e9, bx = 0, bz = 0;
        for (const [rx, ry] of rim) { const qx = x - Math.max(rx, Math.min(x, rx + 1)), qz = z - Math.max(ry, Math.min(z, ry + 1)), d = qx * qx + qz * qz; if (d < best) { best = d; bx = qx; bz = qz; } }
        const d = Math.sqrt(best); a[k] = d; a[k + 1] = bx / (d || 1); a[k + 2] = bz / (d || 1);
      }
    }
    // the way out changes in one jump where the inside meets the outside: soften it
    const half = new Uint16Array(a.length);
    for (let i = 0; i < a.length; i++) half[i] = THREE.DataUtils.toHalfFloat(a[i]);
    this.data = a; this.w = W; this.h = H;
    const t = (this.tex = new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType));
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    DK.uDkHull.value = t; DK.uDkHullR.value.set(-HM, -HM, 1 / (map.w + 2 * HM), 1 / (map.h + 2 * HM));
  }
  /** Distance outside the hull (negative: inside, toward the heart) at a place: the same numbers the shader reads. */
  at(x, z) {
    const i = Math.min(this.w - 1, Math.max(0, Math.floor((x + HM) * HPX))), j = Math.min(this.h - 1, Math.max(0, Math.floor((z + HM) * HPX)));
    return this.data[(j * this.w + i) * 4];
  }
}
