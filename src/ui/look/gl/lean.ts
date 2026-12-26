/**
 * The light version of the surfaces' shader, for a computer without a graphics card of its own (quality 'light').
 *
 * It takes the same light from the same places as lit.ts and looks alike, but it does far less for every pixel:
 *
 *   - no physical material: plain matte light, and one cheap gloss for what the settlers built
 *   - one read of the sun's shadow (the card itself mixes the four corners) instead of seventeen
 *   - only the sun throws a shadow. Searchlights and the lamp of a blast light surfaces without one
 *   - the relief of the ground and the face of the rock are read from two small pictures that are drawn once at the start
 *   - three.js's own lamps are not read at all: one program per material, whatever lamps are on
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { SUN_DIR } from '../tiers';
import { bakeOnce, HEIGHT, RELIEF_SPAN, VS } from './relief';
import { ROCK_PARS, SLABS_LEAN } from './rock';

/** Rock units one copy of its picture covers, and the most of the shared flashes that light a surface. [Claude, for testing] */
const ROCK_SPAN = 8;
export const LEAN_FLASH = 8;

// ---- the two pictures

/** Slope (rg), how far the sun is not hidden by the relief itself (b), how deep a place lies among its neighbours (a). */
const RELIEF = /* glsl */ `
  uniform sampler2D tH; uniform float uT; uniform vec3 uSun; varying vec2 vUv;
  float H(vec2 o) { return (texture2D(tH, vUv + o * uT).r - 0.5) * 0.4; }
  void main() {
    float px = ${RELIEF_SPAN.toFixed(1)} * uT;
    vec2 d = vec2(H(vec2(1, 0)) - H(vec2(-1, 0)), H(vec2(0, 1)) - H(vec2(0, -1))) / (2.0 * px);
    float h = H(vec2(0.0)), m = 0.0;
    for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 16.0) * 0.28 / px; m += H(vec2(cos(a), sin(a)) * r); }
    vec2 dir = normalize(uSun.xz); float rise = uSun.y / length(uSun.xz), hide = 0.0;
    for (int i = 1; i <= 16; i++) { float s = 0.9 * float(i) * float(i) / 256.0; hide = max(hide, (H(dir * s / px) - h - s * rise) / (0.012 + 0.03 * s)); }
    gl_FragColor = vec4(clamp(d / 3.0, -1.0, 1.0) * 0.5 + 0.5, 1.0 - clamp(hide, 0.0, 1.0), clamp(0.5 + (h - m / 16.0) * 6.0, 0.0, 1.0));
  }`;

/** The planes, steps and chips of rock.ts: which way a place leans (rg), how pale it is (b), and the crumbs of soil (a). */
const ROCK = /* glsl */ `
  varying vec2 vUv;
  ${ROCK_PARS.replace('varying vec3 vRock;', '').replace('float rkHash( vec2 p ) {', 'float rkEvery = 1.0;\nfloat rkHash( vec2 p ) { p = mod( p, 1000.0 );').replace('c = i + g,', 'c = mod( i + g, rkEvery ),')}
  float wrapped(vec2 p, float n) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(rkHash(mod(i, n)), rkHash(mod(i + vec2(1, 0), n)), f.x), mix(rkHash(mod(i + vec2(0, 1), n)), rkHash(mod(i + 1.0, n)), f.x), f.y);
  }
  void main() {
    vec2 p = vUv * ${ROCK_SPAN.toFixed(1)};
    vec2 bent = vec2(wrapped(p * 2.25, 18.0), wrapped(p * 2.25 + 50.0, 18.0)) - 0.5, ragged = vec2(wrapped(p * 9.0, 72.0), wrapped(p * 9.0 + 5.0, 72.0)) - 0.5;
    rkEvery = 15.0;
    vec4 A = rkPlanes((p + bent * 0.34 + ragged * 0.07) * 1.875);
    vec2 lean = vec2(rkHash(A.xy + 3.1), rkHash(A.xy + 23.9)) - 0.5;
    float tone = 1.0 + 0.11 * (rkHash(A.xy + 57.0) - 0.5), step1 = smoothstep(0.34, 0.62, abs(A.w)), line = 1.0 - smoothstep(0.012, 0.05, A.z);
    tone *= 1.0 - 0.3 * step1 * line;
    tone *= 1.0 + 0.13 * step1 * (1.0 - smoothstep(0.03, 0.12, A.z)) * (1.0 - line) * step(0.0, A.w);
    rkEvery = 52.0;
    vec4 C = rkPlanes((p + ragged * 0.05) * 6.5);
    float chip = step(0.93, rkHash(C.xy + 77.0)) * smoothstep(0.0, 0.05, C.z);
    lean += chip * 1.5 * (vec2(rkHash(C.xy + 1.0), rkHash(C.xy + 2.0)) - 0.5);
    tone *= (1.0 + 0.16 * chip) * (1.0 + 0.08 * (wrapped(p * 15.0, 120.0) - 0.5));
    float crumbs = 0.5 + 0.55 * (wrapped(p * 34.0, 272.0) - 0.5) + 0.4 * (wrapped(p * 13.0, 104.0) - 0.5);
    gl_FragColor = vec4(clamp(lean * 0.4 + 0.5, 0.0, 1.0), clamp((tone - 0.5) , 0.0, 1.0), clamp(crumbs, 0.0, 1.0));
  }`;

/** Draws both pictures. The caller disposes of the targets. */
export function makeLean(renderer: THREE.WebGLRenderer, size: number): { relief: THREE.WebGLRenderTarget; rock: THREE.WebGLRenderTarget } {
  const relief = bakeOnce(renderer, size, [{ fs: HEIGHT, uniforms: {} }, { fs: RELIEF, uniforms: { uT: { value: 1 / size }, uSun: { value: SUN_DIR } } }]);
  const rock = bakeOnce(renderer, size, [{ fs: ROCK, uniforms: {} }]);
  return { relief, rock };
}

// ---- the shaders. The names are those of lit.ts, so that both share their pieces.

export const LEAN_VERT = /* glsl */ `
#include <common>
#include <color_pars_vertex>
varying vec3 vNmN;
varying vec3 vNmSun;
uniform mat4 uSunMat;
void main() {
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  vNmN = inverseTransformDirection( transformedNormal, viewMatrix );
  vNmSun = ( uSunMat * vec4( vNmW + vNmN * 0.03, 1.0 ) ).xyz;
}
`;

const RELIEF_LEAN = /* glsl */ `
float nmHid = 1.0; // how much of the sun the relief lets through
#if NM_RELIEF == 1
if ( uReliefK.z > 0.0 ) {
  // which paints carry it, and where: as in relief.ts
  float nmRa = max( smoothstep( 0.55, 0.64, vColor.b / max( vColor.r, 1e-4 ) ), 1.0 - smoothstep( 0.72, 0.84, vColor.g / max( vColor.r, 1e-4 ) ) );
  nmRa *= 1.0 - 0.6 * smoothstep( ${GROUND_Y.toFixed(3)}, ${(GROUND_Y + 0.15).toFixed(3)}, vNmW.y );
  vec4 f = texture2D( uRelief, ( vNmW.xz + uReliefK.xy ) * ${(1 / RELIEF_SPAN).toFixed(6)} );
  nmRa *= smoothstep( 0.3, 0.6, nmN.y );
  nmN = normalize( nmN - vec3( f.x * 2.0 - 1.0, 0.0, f.y * 2.0 - 1.0 ) * ( 3.0 * nmRa ) );
  diffuseColor.rgb *= mix( 1.0, clamp( 0.42 + f.w * 1.16, 0.35, 1.18 ), nmRa );
  nmHid = 1.0 - ( 1.0 - f.z ) * nmRa * 0.92;
}
#endif
#if NM_ROCK > 0
if ( vNmMat.x > 0.97 ) {
  vec4 rk = texture2D( uRock, vec2( vRock.x + vRock.y * 0.31, vRock.z + vRock.y * 0.7 ) * ${(1 / ROCK_SPAN).toFixed(6)} );
  #if NM_ROCK == 1
    diffuseColor.rgb *= rk.b + 0.5;
    nmN = normalize( nmN + vec3( rk.r - 0.5, 0.0, rk.g - 0.5 ) * 0.65 );
  #else
    diffuseColor.rgb *= 0.75 + 0.5 * rk.a;
  #endif
}
#if NM_ROCK == 1
else if ( vNmMat.x > 0.825 && vNmMat.x < 0.845 && nmN.y > 0.6 ) {
  float rkAt = vNmMat.x > 0.835 ? vRock.z : vRock.x, rkW = max( length( dFdx( vRock.xz ) ), length( dFdy( vRock.xz ) ) );
  diffuseColor.rgb *= rkSlabs( rkAt, rkW, 0.0 );
}
#endif
#endif
`;

const LIGHT_LEAN = (lamps: string): string => /* glsl */ `
vec3 nmAlbedo = diffuseColor.rgb * ( 1.0 - metalnessFactor ), nmF0 = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );
float nmA2 = roughnessFactor * roughnessFactor; nmA2 *= nmA2;
vec3 nmV = - uCamFwd, nmDiff = vec3( 0.0 ), nmSpec = vec3( 0.0 );
#if NM_VMAT == 1
  #define NM_SHINE( dir, irr ) { vec3 h = normalize( dir + nmV ); float nh = max( dot( nmN, h ), 0.0 ), lh = max( dot( dir, h ), 0.3 ), q = nh * nh * ( nmA2 - 1.0 ) + 1.0; nmSpec += irr * ( nmA2 / ( q * q * lh * lh ) ); }
#else
  #define NM_SHINE( dir, irr )
#endif
#define NM_ADD( dir, col ) { float nl = dot( nmN, dir ); if ( nl > 0.0 ) { vec3 irr = ( col ) * nl; nmDiff += irr; NM_SHINE( dir, irr ) } }
float nmDay = nmShade();
vec3 nmSky = mix( uSkyLow, uAmbient, 0.5 + 0.5 * nmN.y ) * nmDay;
if ( uSunCol.r > 0.01 ) {
  vec3 q = vNmSun;
  float nmLit = q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ? texture( uSunMap, vec3( q.xy, q.z - 0.0006 ) ) : 1.0;
  NM_ADD( uSunDir, uSunCol * ( nmLit * nmHid * nmDay ) )
}
{
  vec2 nmUv = ( vNmW.xz + nmN.xz * 0.3 - uMapRect.xy ) * uMapRect.zw;
  if ( nmUv.x > 0.0 && nmUv.x < 1.0 && nmUv.y > 0.0 && nmUv.y < 1.0 ) {
${lamps}
  }
}
if ( uBurst.w > 0.0 ) {
  vec3 v = uBurst.xyz - vNmW; float d = max( length( v ), 1e-3 ), x = d / uBurst.w, win = clamp( 1.0 - x * x * x * x, 0.0, 1.0 );
  v /= d;
  NM_ADD( v, uBurstCol * ( win * win * pow( d, -1.25 ) * smoothstep( 0.13, 0.27, v.y ) ) )
}
for ( int i = 0; i < ${LEAN_FLASH}; i ++ ) {
  if ( i >= uFlashN ) break;
  vec3 v = uFlashPos[ i ].xyz - vNmW; float d2 = dot( v, v ), w = 1.0 - d2 / ( uFlashPos[ i ].w * uFlashPos[ i ].w );
  if ( w > 0.0 ) { v *= inversesqrt( d2 + 1e-6 ); NM_ADD( v, uFlashCol[ i ] * ( w * w / ( 0.3 + d2 ) ) ) }
}
// <lines>
for ( int i = 0; i < MAX_LINES; i ++ ) {
  if ( i >= uLineN ) break;
  vec3 toL;
  float att = nmLineAtt( vNmW, i, toL );
  if ( att > 0.0 ) NM_ADD( toL, uLineCol[ i ] * ( att * nmBehind( i ) ) )
}
// </lines>
for ( int i = 0; i < MAX_CONES; i ++ ) {
  if ( i >= uConeN ) break;
  // Most places lie beside, behind or beyond a searchlight: they are out before the dear part begins.
  vec3 v = vNmW - uConeApex[ i ].xyz; float ahead = dot( v, uConeAxis[ i ].xyz );
  if ( ahead < -1.5 || ahead > uConeApex[ i ].w + 1.5 ) continue;
  if ( uConeLow[ i ] < 0.5 && ( ahead <= 0.0 || ahead * ahead < uConeAxis[ i ].w * uConeAxis[ i ].w * dot( v, v ) ) ) continue;
  vec3 toL;
  float att = nmConeAtt( vNmW, i, toL );
  if ( att > 0.001 ) NM_ADD( toL, uConeCol[ i ].rgb * ( att * nmOverWall() ) )
}
#if NM_VMAT == 1
  if ( uKeepCol.b > 0.0 ) {
    float nmShare = uKeepMine.x * mix( uKeepCol.a, 1.0, smoothstep( 0.12, 0.6, vNmW.y ) );
    nmShare = max( nmShare, uKeepMine.y * smoothstep( 0.02, 0.16, vNmW.y ) * ( 1.0 - smoothstep( 0.6, 0.9, vNmW.y ) ) );
    vec3 nmKeep = uKeepCol.rgb * ( nmShare * nmAboard() );
    nmSky += nmKeep * 0.3 + uKeepCol.rgb * ( uKeepMine.z * nmAboard() * ( 1.0 - smoothstep( 0.3, 0.8, nmN.y ) ) );
    NM_ADD( uKeepDir, nmKeep )
  }
  // no picture of the surroundings to mirror: metal mirrors the plain ambient light, so that it never dies black
  vec4 nmR = roughnessFactor * vec4( -1.0, -0.0275, -0.572, 0.022 ) + vec4( 1.0, 0.0425, 1.04, -0.04 );
  vec2 nmAB = vec2( -1.04, 1.04 ) * ( min( nmR.x * nmR.x, exp2( -9.28 * clamp( dot( nmN, nmV ), 0.0, 1.0 ) ) ) * nmR.x + nmR.y ) + nmR.zw;
  vec3 nmMirror = nmF0 * nmAB.x + nmAB.y;
  vec3 outgoingLight = ( nmAlbedo * ( nmDiff + nmSky ) + nmF0 * nmSpec / ( 4.0 * nmA2S + 2.0 ) + nmMirror * nmSky ) * RECIPROCAL_PI + totalEmissiveRadiance;
#else
  vec3 outgoingLight = nmAlbedo * ( nmDiff + nmSky ) * RECIPROCAL_PI + totalEmissiveRadiance;
#endif
`;

/** Every zone's lamps and soft fill as they lie in the light map (lightmap.ts), the heart, and the share of the sky that reaches a floor. */
const LAMPS = (zones: string): string => /* glsl */ `
    vec4 nmZa = texture2D( uZoneA, nmUv ), nmZb = texture2D( uZoneB, nmUv ), nmZd = texture2D( uZoneDir, nmUv );
    nmZa *= nmZa; nmZb *= nmZb;
    float nmE = dot( nmZa + nmZb, vec4( 1.0 ) ) + 1e-4;
    vec4 nmLampC = vec4( 0.0 ), nmFillC = vec4( 0.0 );
    ${zones}
    nmFillC /= nmE;
    float nmUp = clamp( vNmW.y, 0.0, 1.0 );
    nmSky = nmSky * mix( 1.0, mix( uSkyIn, 1.0, nmUp * nmUp ), smoothstep( 0.3, 0.9, nmZd.b ) ) + nmFillC.rgb * nmZd.b;
    vec2 nmD = nmZd.rg * 2.0 - 1.0;
    vec3 nmLw = normalize( vec3( nmD.x, sqrt( max( 0.0, 1.0 - dot( nmD, nmD ) ) ), nmD.y ) );
    NM_ADD( nmLw, nmLampC.rgb * ( pow( min( nmE, 1.0 ), nmLampC.a / nmE - 1.0 ) * mix( uSpill * nmFillC.a, 1.0, smoothstep( 0.0, 0.4, nmZd.b ) ) ) )
    vec3 nmTo = normalize( uHeart - vNmW );
    NM_ADD( nmTo, uHeartCol * nmZd.a * nmZd.a )
`;

/** The pieces that both versions share, handed over by lit.ts. */
export interface Pieces {
  pars: string;
  mat: string;
  heat: string;
  eat: string;
  zones: string;
  cones: number;
  lines: number;
  relief: boolean;
  rock: boolean;
}

export function leanFragment(p: Pieces): string {
  return /* glsl */ `
uniform vec3 diffuse;
uniform float opacity;
uniform float roughness;
uniform float metalness;
#include <common>
${p.pars}
#include <color_pars_fragment>
varying vec3 vNmN;
varying vec3 vNmSun;
uniform highp sampler2DShadow uSunMap;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmbient;
uniform vec3 uSkyLow;
uniform vec3 uCamFwd;
uniform vec4 uBurst;
uniform vec3 uBurstCol;
${p.relief ? 'uniform sampler2D uRelief; uniform vec4 uReliefK;' : ''}
${p.rock ? 'uniform sampler2D uRock; varying vec3 vRock;' : ''}
${p.rock ? SLABS_LEAN : ''}
void main() {
  vec4 diffuseColor = vec4( diffuse, opacity );
  #include <color_fragment>
  float roughnessFactor = roughness, metalnessFactor = metalness;
  ${p.mat}
  vec3 nmN = normalize( vNmN );
  ${RELIEF_LEAN}
  vec3 normal = ( viewMatrix * vec4( nmN, 0.0 ) ).xyz, totalEmissiveRadiance = vec3( 0.0 );
  ${p.heat}
  ${LIGHT_LEAN(LAMPS(p.zones)).replaceAll('MAX_CONES', String(p.cones)).replaceAll('MAX_LINES', String(p.lines)).replaceAll('nmA2S', 'sqrt( nmA2 )')}
  ${p.eat}
  gl_FragColor = vec4( outgoingLight, diffuseColor.a );
}
`;
}
