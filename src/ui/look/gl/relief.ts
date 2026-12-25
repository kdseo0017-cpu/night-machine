// The relief of the outside ground. Not a photograph and not a pattern of grains: a height field
// written as code, made once on the graphics card when the page starts (nothing is downloaded or stored).
//
// Everything the size of a monster (about one tile) is left out or kept faint, so a crowd still stands out against it.
//
//   cracks   the ground dried and broke into big plates with deep joints between them
//   scarps   layers of the crust have come off here and there and left low, wide steps with broken edges
//   gullies  shallow grooves that water and wind have dragged out
//   gravel   small angular stones in a few drifts, never spread evenly
//
// The field is 16 x 16 tiles and repeats; the shader reads it twice at different scales so the repeat does not show.
// Heights are in tiles. Only lamps make it visible: it bends the light on a surface that stays completely matte.
import * as THREE from 'three';
import { GROUND_Y } from '../dims';

export const RELIEF_SPAN = 16; // tiles one copy covers

export const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const HEIGHT = /* glsl */ `
  varying vec2 vUv;
  float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.137); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  vec2 h2(vec2 p) { return vec2(h1(p), h1(p + 57.31)); }
  // value noise and cells that repeat after n steps
  float vn(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h1(mod(i, n)), h1(mod(i + vec2(1, 0), n)), f.x), mix(h1(mod(i + vec2(0, 1), n)), h1(mod(i + 1.0, n)), f.x), f.y); }
  float fb(vec2 p, float n) { return vn(p, n) * 0.55 + vn(p * 2.0 + 3.0, n * 2.0) * 0.28 + vn(p * 4.0 + 7.0, n * 4.0) * 0.17; }
  // distance to the nearest joint between two plates (x), a number for the plate (y), the way to its middle (z, w)
  vec4 plates(vec2 p, float n, float keep) {
    vec2 i = floor(p), f = fract(p), mr = vec2(0.0), mg = vec2(0.0); float md = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + 0.5 + (h2(mod(i + g, n)) - 0.5) * keep - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
    md = 9.0;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = mg + vec2(x, y), r = g + 0.5 + (h2(mod(i + g, n)) - 0.5) * keep - f; vec2 q = r - mr; if (dot(q, q) > 1e-4) md = min(md, dot(0.5 * (mr + r), normalize(q))); }
    return vec4(md, h1(mod(i + mg, n) + 11.0), mr);
  }
  // one stone per cell at most: a flat-topped lump with straight sides
  float stones(vec2 p, float n, float share) {
    vec2 i = floor(p), f = fract(p); float top = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y), c = mod(i + g, n), o = h2(c); float k = h1(c + 91.0); if (k > share) continue;
      vec2 r = f - g - 0.25 - 0.5 * o; float a = k * 40.0, ca = cos(a), sa = sin(a); r = vec2(ca * r.x - sa * r.y, sa * r.x + ca * r.y);
      float s = 0.2 + 0.24 * o.x, e = max(max(abs(r.x), abs(r.y) * (1.0 + 0.5 * o.y)), (abs(r.x) + abs(r.y)) * 0.78);
      top = max(top, clamp((s - e) / (s * 0.55), 0.0, 1.0) * s * (1.0 + 0.5 * r.x / s));
    }
    return top;
  }
  void main() {
    vec2 g = vUv * 16.0; // tiles
    vec2 w = vec2(fb(g * 0.5, 8.0), fb(g * 0.5 + 21.0, 8.0)) - 0.5, w2 = vec2(vn(g * 3.0, 48.0), vn(g * 3.0 + 19.0, 48.0)) - 0.5;
    float broad = fb(g * 0.25 + 5.0, 4.0), dry = smoothstep(0.52, 0.68, fb(g * 0.25 + 40.0, 4.0));
    // plates about four tiles across; the pieces a layer comes off in are nearly three
    vec4 A = plates((g + w * 0.9 + w2 * 0.12) * 0.25, 4.0, 0.95), C = plates((g + w * 0.3 + w2 * 0.12) * 0.375 + 0.4, 6.0, 1.0);
    float jA = A.x / 0.25, open = smoothstep(0.38, 0.78, fb(g * 0.375 + 60.0, 6.0));
    float h = 0.0;
    h += (A.y - 0.5) * 0.03 * smoothstep(0.0, 0.25, jA);                                       // plates sit a little higher or lower
    h -= mix(0.004, 0.09, open) * (1.0 - smoothstep(0.015, 0.03 + 0.09 * open, jA));            // the joints themselves
    // scarps: a layer has come off piece by piece, so its edge runs along the breaks between pieces, never in a curve
    float s = fb((g + C.zw / 0.375) * 0.375 + 80.0, 6.0) + (C.y - 0.5) * 0.05, edge = smoothstep(0.0, 0.02, C.x);
    h += (0.03 * step(0.56, s) + 0.02 * step(0.66, s)) * mix(0.55, 1.0, edge);
    // gullies, dragged along one direction
    vec2 q = vec2(g.x * 0.25 + g.y * 0.25, g.y * 0.75 - g.x * 0.75); float u = abs(fb(q + w * 0.8, 1e4) - 0.5); // (this one is faded out toward the seam)
    vec2 e = min(vUv, 1.0 - vUv); float rim = smoothstep(0.0, 0.12, min(e.x, e.y));
    h -= 0.008 * (1.0 - smoothstep(0.0, 0.13, u)) * rim * (1.0 - dry);
    // gravel in drifts, most of it where the ground is low
    float drift = smoothstep(0.54, 0.7, fb(g * 0.5 + 120.0, 8.0) + (0.5 - broad) * 0.25);
    h += 0.2 * stones(g * 3.0 + w2, 48.0, 0.15 * drift);
    h += (broad - 0.5) * 0.06;
    gl_FragColor = vec4(clamp(0.5 + h / 0.4, 0.0, 1.0), 0.0, 0.0, 1.0);
  }`;
// slope (two channels), height, and how deep a place lies among its neighbours
const DERIVE = /* glsl */ `
  uniform sampler2D tH; uniform float uT; varying vec2 vUv;
  float H(vec2 o) { return (texture2D(tH, vUv + o * uT).r - 0.5) * 0.4; }
  void main() {
    float px = 16.0 * uT; // one texel in tiles
    vec2 d = vec2(H(vec2(1, 0)) - H(vec2(-1, 0)), H(vec2(0, 1)) - H(vec2(0, -1))) / (2.0 * px);
    float h = H(vec2(0.0)), m = 0.0;
    for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 16.0) * 0.28 / px; m += H(vec2(cos(a), sin(a)) * r); }
    gl_FragColor = vec4(clamp(d / 3.0, -1.0, 1.0) * 0.5 + 0.5, clamp(h / 0.4 + 0.5, 0.0, 1.0), clamp(0.5 + (h - m / 16.0) * 6.0, 0.0, 1.0));
  }`;

/** Draws a picture that repeats, once: each step reads the one before it as `tH`. The caller disposes of the target. */
export function bakeOnce(renderer: THREE.WebGLRenderer, size: number, steps: readonly { fs: string; uniforms: Record<string, THREE.IUniform> }[]): THREE.WebGLRenderTarget {
  const quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(2, 2)), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  const opt = { depthBuffer: false, generateMipmaps: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping } as const;
  const a = new THREE.WebGLRenderTarget(size, size, { ...opt, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const b = new THREE.WebGLRenderTarget(size, size, { ...opt, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
  b.texture.anisotropy = 2;
  steps.forEach(({ fs, uniforms }, i) => {
    quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: { ...uniforms, tH: { value: i > 0 ? a.texture : null } }, depthTest: false, depthWrite: false });
    renderer.setRenderTarget(i === steps.length - 1 ? b : a);
    renderer.render(quad, cam);
    quad.material.dispose();
  });
  renderer.setRenderTarget(null);
  a.dispose(); quad.geometry.dispose();
  return b;
}

/** Makes the field (about a tenth of a second on a graphics card). The caller disposes of the target. */
export const makeRelief = (renderer: THREE.WebGLRenderer, size: number): THREE.WebGLRenderTarget =>
  bakeOnce(renderer, size, [{ fs: HEIGHT, uniforms: {} }, { fs: DERIVE, uniforms: { uT: { value: 1 / size } } }]);

// ---- the part inside the ground's material (lit.ts)
/** Copies to a tile: the two that are seen, and the two wide readings that share the ground out between them. */
const COPY_A = 1 / RELIEF_SPAN, COPY_B = 0.77 / RELIEF_SPAN, WIDE_1 = 1 / (RELIEF_SPAN * 4), WIDE_2 = 1 / (RELIEF_SPAN * 2.7);
export const RELIEF_PARS = /* glsl */ `
uniform sampler2D uRelief; uniform vec4 uReliefK; // world offset of the ground (x, z), strength, how far a shadow is followed
vec3 nmRn; vec2 nmRu; float nmRh = 0.0, nmRa = 0.0, nmRl = 0.0, nmRm = 0.0;
// Every reading names its level (nmRl: texels of a copy one tile wide to a pixel, as a power of two): only so may it stand in
// a branch, and one reading is one reading; by itself the card takes two or four for ground that is seen a little aslant.
// two copies at different scale and turn, shared out by a third, very wide reading
float nmShare( vec2 g ) {
  return smoothstep( 0.42, 0.58, textureLod( uRelief, g * ${WIDE_1.toFixed(6)} + 0.37, nmRl + ${(Math.log2(WIDE_1) + 2).toFixed(4)} ).b * 0.6 + textureLod( uRelief, g.yx * ${WIDE_2.toFixed(6)} + 0.11, nmRl + ${(Math.log2(WIDE_2) + 3).toFixed(4)} ).b * 0.4 );
}
// Most of the ground shows one copy alone; the other is not read there.
vec4 nmCopyA( vec2 g ) { return textureLod( uRelief, g * ${COPY_A.toFixed(6)}, nmRl + ${Math.log2(COPY_A).toFixed(4)} ); }
vec4 nmCopyB( vec2 g ) { return textureLod( uRelief, vec2( g.y, - g.x ) * ${COPY_B.toFixed(6)} + 0.43, nmRl + ${Math.log2(COPY_B).toFixed(4)} ); }
vec4 nmField( vec2 g ) {
  nmRm = nmShare( g );
  vec4 a = vec4( 0.0 ), b = vec4( 0.0 );
  if ( nmRm < 1.0 ) { a = nmCopyA( g ); a.xy = ( a.xy * 2.0 - 1.0 ) * 3.0; }
  if ( nmRm > 0.0 ) { b = nmCopyB( g ); b.xy = ( b.xy * 2.0 - 1.0 ) * 3.0; b.xy = vec2( - b.y, b.x ); }
  return mix( a, b, nmRm );
}
// is the light blocked by the relief itself? toL: direction to the light (world)
float nmReliefShade( vec3 toL ) {
  if ( nmRa <= 0.01 || nmRn.y < 0.6 ) return 1.0;
  float up = max( toL.y, 0.03 ); vec2 dir = toL.xz / max( length( toL.xz ), 1e-3 ); float rise = up / max( length( toL.xz ), 1e-3 );
  float hide = 0.0, far = nmShare( nmRu + dir * uReliefK.w ); // the share between here and there runs evenly
  for ( int i = 1; i <= 5; i ++ ) {
    float k = float( i * i ) * 0.04, s = uReliefK.w * k;
    // nothing is high enough to reach the light from here on, or it is hidden already
    if ( hide >= 1.0 || ( 1.0 - nmRh ) * 0.4 * uReliefK.z <= s * rise ) break;
    vec2 g = nmRu + dir * s;
    float m = mix( nmRm, far, k ), h = 0.0;
    if ( m < 1.0 ) h = nmCopyA( g ).z * ( 1.0 - m );
    if ( m > 0.0 ) h += nmCopyB( g ).z * m;
    hide = max( hide, ( ( h - nmRh ) * 0.4 * uReliefK.z - s * rise ) / ( 0.012 + 0.03 * s ) );
  }
  return 1.0 - clamp( hide, 0.0, 1.0 ) * nmRa * 0.92;
}
`;
export const RELIEF_MAIN = /* glsl */ `
vec3 nmDx = dFdx( vNmW ), nmDy = dFdy( vNmW );
if ( uReliefK.z > 0.0 ) {
  nmRn = inverseTransformDirection( normal, viewMatrix );
  // grass keeps its own shape; earth, stone and (half) moss carry the relief
  // (told apart by colour: earth and rock are brown, green / red well below 0.8; grass and moss are near 1, straw 0.86)
  nmRa = max( smoothstep( 0.55, 0.64, vColor.b / max( vColor.r, 1e-4 ) ), 1.0 - smoothstep( 0.72, 0.84, vColor.g / max( vColor.r, 1e-4 ) ) );
  nmRa *= 1.0 - 0.6 * smoothstep( ${GROUND_Y.toFixed(3)}, ${(GROUND_Y + 0.15).toFixed(3)}, vNmW.y ); // standing rocks are harder than the crust: finer marks
  if ( nmRa > 0.0 ) {
    vec3 an = abs( nmRn ), Ua, Va; bool top = an.y > 0.5; vec3 wp = vNmW; wp.xz += uReliefK.xy;
    if ( top ) { nmRu = wp.xz; nmRl = max( length( nmDx.xz ), length( nmDy.xz ) ); Ua = vec3( 1, 0, 0 ); Va = vec3( 0, 0, 1 ); }
    else if ( an.x > an.z ) { nmRu = wp.zy * 1.7; nmRl = 1.7 * max( length( nmDx.zy ), length( nmDy.zy ) ); Ua = vec3( 0, 0, 1 ); Va = vec3( 0, 1, 0 ); }
    else { nmRu = wp.xy * 1.7; nmRl = 1.7 * max( length( nmDx.xy ), length( nmDy.xy ) ); Ua = vec3( 1, 0, 0 ); Va = vec3( 0, 1, 0 ); }
    nmRl = log2( max( nmRl, 1e-6 ) * float( textureSize( uRelief, 0 ).x ) );
    vec4 f = nmField( nmRu ); nmRh = f.z;
    vec3 n2 = normalize( nmRn - ( Ua * f.x + Va * f.y ) * uReliefK.z * nmRa );
    normal = normalize( ( viewMatrix * vec4( n2, 0.0 ) ).xyz );
    // what lies deep gets less light from everywhere and holds darker dust
    diffuseColor.rgb *= mix( 1.0, clamp( 0.42 + f.w * 1.16, 0.35, 1.18 ), nmRa * min( 1.0, uReliefK.z ) );
  }
}
`;
