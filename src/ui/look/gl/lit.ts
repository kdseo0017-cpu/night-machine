/**
 * How surfaces and particles get their light. Three sources, all cheap while they are off:
 *
 *   1. Real three.js lights: sky, sun, two searchlights that throw shadows, one low lamp for a blast (lights.ts).
 *   2. The room light map (lightmap.ts), baked on the CPU when a wall changes. The strips along the walls are grouped
 *      into eight zones, in the order in which the lever switches them; a texel knows how much light of each zone
 *      reaches it and from where. The colour of each zone comes per frame from a small uniform array, so switching or
 *      dimming a room costs nothing.
 *   3. The shared light arrays: muzzle flashes, blasts, shells in flight (12 points) and all searchlights and
 *      headlights (8 cones). Read by the opaque materials AND by dust, smoke and beams.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { LEAN_VERT, leanFragment } from './lean';
import { RELIEF_MAIN, RELIEF_PARS } from './relief';
import { ROCK_FULL, ROCK_MAIN, ROCK_VERT, ROCK_VERT_PARS } from './rock';

export const MAX_FLASH = 12;
export const MAX_CONE = 6;
/** Lights as long as a line: the path of a slug, a beam, molten ground (fx/). */
export const MAX_LINE = 8;
/** Share of the night's light in a raid that the upright faces of walls and doors take on top. [Claude, for testing] */
const UPRIGHT = 0.8;
/** Set by the painter: surfaces take their light the cheap way (lean.ts). */
export const style = { lean: false };
/** Rectangles that make up the deck, for what must know where it ends (hull.ts). */
export const MAX_HULL = 4;
export const ZONES = 8;

const v4s = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4());
const v3s = (n: number): THREE.Vector3[] => Array.from({ length: n }, () => new THREE.Vector3());

/** One object per uniform, shared by reference between every material that reads it. */
export const shared = {
  /** Lights that reach surfaces and particles. */
  uFlashN: { value: 0 },
  /** uFlashN plus lights that only particles see (lamps that are already in the light map). */
  uGlowN: { value: 0 },
  /** xyz, reach */
  uFlashPos: { value: v4s(MAX_FLASH) },
  uFlashCol: { value: v3s(MAX_FLASH) },
  uConeN: { value: 0 },
  /** Lines of light: both ends (the first one's w = reach), and colour. */
  uLineN: { value: 0 },
  uLineA: { value: v4s(MAX_LINE) },
  uLineB: { value: v3s(MAX_LINE) },
  uLineCol: { value: v3s(MAX_LINE) },
  /** The first cones are real spot lamps with shadows; from this one on the surfaces read the array. */
  uConeFrom: { value: 0 },
  /** xyz, reach */
  uConeApex: { value: v4s(MAX_CONE) },
  /** Unit axis, cos(half angle) */
  uConeAxis: { value: v4s(MAX_CONE) },
  /** Colour x intensity, cos(inner angle) */
  uConeCol: { value: v4s(MAX_CONE) },
  uConeDecay: { value: 1.4 },
  /** 1 = a low lamp like that of a car: a long wedge on the ground, straight from the lamp. */
  uConeLow: { value: new Array<number>(MAX_CONE).fill(0) },
  /** How much of each cone the dust in the air throws back. */
  uConeAir: { value: new Array<number>(MAX_CONE).fill(0) },
  uZoneA: { value: null as THREE.Texture | null },
  uZoneB: { value: null as THREE.Texture | null },
  /** rg: direction to the lamps, b: how far inside the hull, a: light of the heart */
  uZoneDir: { value: null as THREE.Texture | null },
  /** x0, z0, 1 / width, 1 / depth of the maps, in tiles */
  uMapRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** Lamp colour x level, a = how much the pool is narrowed */
  uLamp: { value: v4s(ZONES) },
  /** Soft fill colour x level, a = how much of this zone's light shows outside the hull */
  uFill: { value: v4s(ZONES) },
  /** xz: middle of the heart, y: its light's height */
  uHeart: { value: new THREE.Vector3() },
  uHeartCol: { value: new THREE.Vector3() },
  /** Share of the sky light that reaches a room's floor. */
  uSkyIn: { value: 1 },
  /** How much of the rooms' light shows outside the hull (little under the sun). */
  uSpill: { value: 1 },
  /** The rectangles of the deck: middle, half sizes. Those that are not needed repeat the last one. */
  uHull: { value: v4s(MAX_HULL) },
  /** The dark era: how strongly the dark eats the light around the hull. */
  uEat: { value: 0 },
  /** 0-1: how far the light of a lamp keeps the dark away from the ground it falls on. */
  uEatThrough: { value: 0 },
  /** Tiles from the hull at which the dark begins to eat the ground and the dust over it, and has eaten all of it. */
  uEatBand: { value: new THREE.Vector2(0.8, 4.6) },
  uEatCol: { value: new THREE.Vector3() },
  uEatPale: { value: new THREE.Vector3() },
  /**
   * A low cold light that only the hull and what is on it takes, never the ground outside: with the rooms on emergency
   * light the walls and the guns must still show. The way to it, and its colour; a = its share close to the floor.
   */
  uKeepDir: { value: new THREE.Vector3(0, 1, 0) },
  uKeepCol: { value: new THREE.Vector4() },
  /** The share of the sun and the sky that the hull and what is on it still take: less while the lever is down. The ground outside keeps all of it. */
  uShade: { value: 1 },
  /** The faint light on the edges of the guns: none by day. */
  uEdge: { value: new THREE.Vector3() },
  /** The monsters' stone: how much light it gives back; and the pale edge that tells it from the floor of a room. */
  uShard: { value: new THREE.Vector4(1, 0, 0, 0) },
  // for particles, which do not go through three.js lights
  uAmbient: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Vector3() },
  // for the cheap way: what three.js otherwise hands over itself
  /** The light of the ground under the sky's. */
  uSkyLow: { value: new THREE.Vector3() },
  uSunMap: { value: null as THREE.Texture | null },
  uSunMat: { value: new THREE.Matrix4() },
  /** The lamp of a blast: xyz, reach (0 = none). */
  uBurst: { value: new THREE.Vector4() },
  uBurstCol: { value: new THREE.Vector3() },
  uRock: { value: null as THREE.Texture | null },
  uTime: { value: 0 },
  uRelief: { value: null as THREE.Texture | null },
  /** World offset of the ground (x, z), strength, how far a shadow is followed. */
  uReliefK: { value: new THREE.Vector4(0, 0, 0, 0.9) },
  // camera axes in world space (billboards, beams) and pixels per tile (point sizes)
  uCamRight: { value: new THREE.Vector3(1, 0, 0) },
  uCamUp: { value: new THREE.Vector3(0, 0, -1) },
  uCamFwd: { value: new THREE.Vector3(0, -1, 0) },
  uPx: { value: 36 },
  // the gaze of the dark era: up to four bands of sheen that slide over the ground
  uGazeN: { value: 0 },
  /** Centre x, centre z, radius, width of the core. */
  uGazeA: { value: v4s(4) },
  /** Middle angle, half span (radians), strength, offset of the second line. */
  uGazeB: { value: v4s(4) },
  uGazeCol: { value: new THREE.Vector3() },
};

export type SharedName = keyof typeof shared;
export function sharedUniforms(...names: SharedName[]): Record<string, THREE.IUniform> {
  return Object.fromEntries(names.map((n) => [n, shared[n]]));
}

/** GLSL of every shader that must know where the hull ends. */
export const HULL_PARS = /* glsl */ `
uniform vec4 uHull[${MAX_HULL}];
// tiles to the hull, 0 on it
float nmAway(vec2 p) {
  float best = 1e9;
  for (int i = 0; i < ${MAX_HULL}; i++) { vec2 q = max(abs(p - uHull[i].xy) - uHull[i].zw, 0.0); best = min(best, dot(q, q)); }
  return sqrt(best);
}
// the same along the nearer axis only, and below 0 on the hull
float nmBeside(vec2 p) {
  float best = 1e9;
  for (int i = 0; i < ${MAX_HULL}; i++) { vec2 q = abs(p - uHull[i].xy) - uHull[i].zw; best = min(best, max(q.x, q.y)); }
  return best;
}
`;

/** GLSL of the lines of light. */
export const LINE_PARS = /* glsl */ `
uniform int uLineN;
uniform vec4 uLineA[${MAX_LINE}];
uniform vec3 uLineB[${MAX_LINE}];
uniform vec3 uLineCol[${MAX_LINE}];
// from here to the nearest point of a line of light, and how much of it arrives: a long light dies away with the distance, not with its square
float nmLineAtt(vec3 p, int i, out vec3 toLight) {
  vec3 ab = uLineB[i] - uLineA[i].xyz;
  vec3 v = uLineA[i].xyz + ab * clamp(dot(p - uLineA[i].xyz, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0) - p;
  float d = length(v), w = clamp(1.0 - (d * d) / (uLineA[i].w * uLineA[i].w), 0.0, 1.0);
  toLight = v / max(d, 1e-3);
  return w * w / (0.35 + d);
}
`;

/** GLSL shared by every shader that reads the light arrays. */
export const LIGHT_PARS = /* glsl */ `
uniform int uFlashN;
uniform int uGlowN;
uniform vec4 uFlashPos[${MAX_FLASH}];
uniform vec3 uFlashCol[${MAX_FLASH}];
uniform int uConeN;
uniform vec4 uConeApex[${MAX_CONE}];
uniform vec4 uConeAxis[${MAX_CONE}];
uniform vec4 uConeCol[${MAX_CONE}];
uniform float uConeDecay;
uniform float uConeLow[${MAX_CONE}];
float nmFlashAtt(float d, float reach) {
  float w = clamp(1.0 - (d * d) / (reach * reach), 0.0, 1.0);
  return w * w / (0.3 + d * d);
}
// the same falloff as the three.js spot lamps, so that particles and surfaces agree
float nmConeAtt(vec3 p, int i, out vec3 toLight) {
  vec3 v = p - uConeApex[i].xyz;
  if (uConeLow[i] > 0.5) {
    vec2 ax = normalize(uConeAxis[i].xz);
    float c = uConeAxis[i].w, ahead = dot(v.xz, ax), side = abs(dot(v.xz, vec2(-ax.y, ax.x)));
    float x = clamp(ahead / uConeApex[i].w, 0.0, 1.0);
    toLight = normalize(vec3(-ax.x, 0.8, -ax.y));
    return (1.0 - smoothstep(0.2, 1.0, side / (0.24 + max(ahead, 0.0) * sqrt(1.0 - c * c) / c)))
      * smoothstep(-0.3, 0.1, ahead) * (1.0 - smoothstep(0.0, 1.0, x)) * (1.0 - smoothstep(0.7, 1.0, p.y));
  }
  float d = max(length(v), 1e-3);
  toLight = -v / d;
  float c = dot(v, uConeAxis[i].xyz) / d;
  float spot = smoothstep(uConeAxis[i].w, uConeCol[i].a, c);
  float x = d / uConeApex[i].w;
  float win = clamp(1.0 - x * x * x * x, 0.0, 1.0);
  return spot * win * win / max(pow(d, uConeDecay), 0.01);
}
// Most places lie beside, behind or beyond a searchlight, where it gives exactly nothing: they are out before the dear part begins.
bool nmConeMiss(vec3 p, int i) {
  vec3 v = p - uConeApex[i].xyz;
  float ahead = dot(v, uConeAxis[i].xyz);
  if (ahead < -1.5 || ahead > uConeApex[i].w + 1.5) return true;
  return uConeLow[i] < 0.5 && (ahead <= 0.0 || ahead * ahead < uConeAxis[i].w * uConeAxis[i].w * dot(v, v));
}
// Smoke and dust stand close before the lamps: nearer than about four tiles they get no brighter, or they would be white tufts.
float nmConeSoft(vec3 p, int i, out vec3 toLight) { return min(nmConeAtt(p, i, toLight), 0.1); }
`;

const VERT_PARS = /* glsl */ `
varying vec3 vNmW;
#if NM_VMAT == 1
attribute vec4 aMat;
varying vec4 vNmMat;
#endif
#if NM_HEAT == 1
attribute float iHeat;
varying float vNmHeat;
#endif
#if NM_RIG == 1
varying vec3 vNmGlow;
#endif
#if NM_HOT == 1
varying vec2 vNmHot;
varying vec3 vNmHotAt;
#endif
`;
/** The models' moving parts (models/kit/rig.js): every copy has one row in a small table; three texels are one part's matrix. */
export const RIG_PARS = /* glsl */ `
attribute float aBone;
uniform highp sampler2D uRigTex;
uniform vec2 uRigAt; // the row's first glow level, its first tint
vec4 nmR0, nmR1, nmR2;
void nmRigFetch() {
  int b = int( aBone + 0.5 ) * 3;
  nmR0 = texelFetch( uRigTex, ivec2( b, gl_InstanceID ), 0 );
  nmR1 = texelFetch( uRigTex, ivec2( b + 1, gl_InstanceID ), 0 );
  nmR2 = texelFetch( uRigTex, ivec2( b + 2, gl_InstanceID ), 0 );
}
`;
export const RIG_MOVE = /* glsl */ `{ vec4 nmP = vec4( position, 1.0 ); transformed = vec3( dot( nmR0, nmP ), dot( nmR1, nmP ), dot( nmR2, nmP ) ); }`;
export const RIG_NORMAL = /* glsl */ `nmRigFetch(); objectNormal = vec3( dot( nmR0.xyz, objectNormal ), dot( nmR1.xyz, objectNormal ), dot( nmR2.xyz, objectNormal ) );`;
export const RIG_COLOR = /* glsl */ `
#ifndef NM_HOT
#define NM_HOT 0
#endif
{
  // a glowing vertex is dark glass plus its colour times the level of its channel; a tinted one takes its thing's colour
  int nmG = int( aMat.z + 0.5 ), nmT = int( aMat.w + 0.5 ), nmA0 = int( uRigAt.x + 0.5 ), nmA1 = int( uRigAt.y + 0.5 );
  vec3 nmTint = texelFetch( uRigTex, ivec2( nmA1 + nmT, gl_InstanceID ), 0 ).rgb;
  vNmGlow = vec3( 0.0 );
  #if NM_HOT == 1
    // Stone in fire: channel 2 is no light of its own but how hot the whole thing is, and what the paint has over 2 is how
    // late this corner begins to glow. All other stone glows late.
    vNmHot = vec2( texelFetch( uRigTex, ivec2( nmA0, gl_InstanceID ), 0 ).y, nmG == 2 ? ( aMat.z - 2.0 ) / 0.45 : nmG == 0 ? 0.7 : 9.0 );
    vNmHotAt = position + vec3( aBone, 0.0, float( gl_InstanceID ) );
    if ( nmG == 2 ) nmG = 0;
  #endif
  if ( nmG > 0 ) {
    vec4 nmLv = texelFetch( uRigTex, ivec2( nmA0 + ( nmG - 1 ) / 4, gl_InstanceID ), 0 );
    vNmGlow = color * nmTint * nmLv[ ( nmG - 1 ) - ( ( nmG - 1 ) / 4 ) * 4 ];
    vColor.rgb = min( color, vec3( 1.0 ) ) * 0.07 + 0.014;
  }
  vColor.rgb *= nmTint;
}
`;
const VERT_MAIN = /* glsl */ `
{
  vec4 nmWp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    nmWp = instanceMatrix * nmWp;
  #endif
  vNmW = ( modelMatrix * nmWp ).xyz;
  #if NM_VMAT == 1
    vNmMat = aMat;
  #endif
  #if NM_HEAT == 1
    vNmHeat = iHeat;
  #endif
}
`;
/** How stone glows with its heat (0-1): how far its heat reaches, how much later the last corners begin, how grainy it is, from where on it shows, how bright it gets. [Claude, for testing] */
const HOT = { reach: 1.06, late: 0.58, grain: 0.16, from: 0.3, light: 1.25 };
const FRAG_PARS = /* glsl */ `
varying vec3 vNmW;
#if NM_VMAT == 1
varying vec4 vNmMat;
#endif
#if NM_HEAT == 1
varying float vNmHeat;
#endif
#if NM_RIG == 1
varying vec3 vNmGlow;
#endif
#if NM_HOT == 1
varying vec2 vNmHot;
varying vec3 vNmHotAt;
float nmGrain( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  vec4 h = vec4( 0.0, 157.0, 113.0, 270.0 ) + dot( i, vec3( 1.0, 157.0, 113.0 ) );
  vec4 a = fract( sin( h ) * 43758.5453 ), b = fract( sin( h + 1.0 ) * 43758.5453 );
  vec4 x = mix( a, b, f.x );
  vec2 y = mix( x.xz, x.yw, f.y );
  return mix( y.x, y.y, f.z );
}
#endif
uniform sampler2D uZoneA;
uniform sampler2D uZoneB;
uniform sampler2D uZoneDir;
uniform vec4 uMapRect;
uniform vec4 uLamp[${ZONES}];
uniform vec4 uFill[${ZONES}];
uniform vec3 uHeart;
uniform vec3 uHeartCol;
uniform float uSkyIn;
uniform float uSpill;
uniform float uEat;
uniform float uEatThrough;
uniform vec2 uEatBand;
uniform vec3 uEatCol;
uniform vec3 uEatPale;
uniform int uConeFrom;
float nmLit = 0.0; // how much the searchlights give here, for the dark
#if NM_VMAT == 1
uniform vec3 uKeepDir;
uniform vec4 uKeepCol;
uniform vec3 uKeepMine; // its share high over the deck, that of its ruins, and that of its upright faces
#endif
#if NM_EDGE == 1
uniform vec3 uEdge;
#endif
#if NM_SHARD == 1
uniform vec4 uShard;
#endif
#if NM_VMAT == 1
// A searchlight that swings along the wall must not burn its top white: the lamp stands right on it.
float nmOverWall() { return mix( 1.0, 0.07, smoothstep( 0.55, 0.9, vNmW.y ) ); }
#else
float nmOverWall() { return 1.0; }
#endif
${HULL_PARS}
// 1 on the hull, 0 a quarter of a tile beside it
float nmAboard() { return 1.0 - smoothstep( 0.02, 0.25, nmAway( vNmW.xz ) ); }
uniform float uShade;
float nmShade() { return uShade < 1.0 ? mix( 1.0, uShade, nmAboard() ) : 1.0; }
#if NM_GAZE == 1
uniform int uGazeN;
uniform vec4 uGazeA[4];
uniform vec4 uGazeB[4];
uniform vec3 uGazeCol;
vec3 nmSheen = vec3( 0.0 );
#endif
${LIGHT_PARS}
${LINE_PARS}
// a wall keeps what lies low behind it from a light outside, unless that goes high over it
float nmBehind( int i ) { return mix( 1.0, 0.16, nmAboard() * ( 1.0 - smoothstep( 0.4, 0.95, vNmW.y ) ) * ( 1.0 - smoothstep( 1.6, 2.4, max( uLineA[ i ].y, uLineB[ i ].y ) ) ) ); }
`;
const FRAG_MAT = /* glsl */ `
#if NM_VMAT == 1
  roughnessFactor = vNmMat.x;
  metalnessFactor = vNmMat.y;
#endif
#if NM_SHARD == 1
  diffuseColor.rgb *= mix( uShard.x, min( uShard.x, 0.3 ), nmAboard() );
#endif
`;
const FRAG_HEAT = /* glsl */ `
#if NM_RIG == 1
  totalEmissiveRadiance += vNmGlow;
#endif
#if NM_HOT == 1
  if ( vNmHot.x > 0.15 && vNmHot.y < 2.0 ) {
    // glowing stone: orange from the very first, never the red of the eyes; yellow at its hottest
    float nmAt = clamp( ( vNmHot.x * ${HOT.reach.toFixed(2)} - vNmHot.y * ${HOT.late.toFixed(2)} - ${HOT.grain.toFixed(2)} * nmGrain( vNmHotAt * 11.0 ) - ${HOT.from.toFixed(2)} ) / ${(1 - HOT.from).toFixed(2)}, 0.0, 1.0 );
    vec3 nmEmber = mix( mix( vec3( 1.0, 0.24, 0.025 ), vec3( 1.0, 0.36, 0.05 ), smoothstep( 0.0, 0.5, nmAt ) ), vec3( 1.0, 0.56, 0.13 ), smoothstep( 0.5, 1.0, nmAt ) );
    totalEmissiveRadiance += nmEmber * ( ${HOT.light.toFixed(2)} * nmAt * sqrt( nmAt ) );
    // and the fire blackens it
    diffuseColor.rgb *= 1.0 - 0.88 * smoothstep( 0.15, 0.6, vNmHot.x );
  }
#endif
#if NM_SHARD == 1
  {
    // faces that turn away from the eye catch a thin light: the outline of the thing
    float nmRim = 1.0 - clamp( normal.z, 0.0, 1.0 );
    totalEmissiveRadiance += uShard.yzw * nmRim * nmRim * nmAboard();
  }
#endif
#if NM_EDGE == 1
  {
    // a dark gun on the dark wall: what turns away from the eye has a thin cold edge all round, more on the side of the night's light
    float nmTurn = 1.0 - clamp( normal.z, 0.0, 1.0 );
    totalEmissiveRadiance += uEdge * ( nmTurn * nmTurn * ( 0.6 + 0.4 * dot( normalize( normal.xy + 1e-4 ), vec2( -0.7, 0.7 ) ) ) );
  }
#endif
#if NM_HEAT == 1
  {
    // hot fragments cool along black-body colours: white-yellow, orange, dark red, nothing
    float h = clamp( vNmHeat, 0.0, 1.0 );
    vec3 bb = mix( vec3( 1.0, 0.07, 0.0 ), vec3( 1.0, 0.36, 0.05 ), smoothstep( 0.1, 0.5, h ) );
    bb = mix( bb, vec3( 1.0, 0.86, 0.55 ), smoothstep( 0.55, 1.0, h ) );
    totalEmissiveRadiance += bb * ( 9.0 * h * h );
  }
#endif
#if NM_GAZE == 1
  {
    // A sheen, not a light: a long sharp curved band with a soft trailing side and a faint second line, like a
    // highlight sliding over a thick sheet. It follows the facets of the rock.
    vec3 nmGn = inverseTransformDirection( normal, viewMatrix );
    for ( int i = 0; i < 4; i ++ ) {
      if ( i >= uGazeN ) break;
      vec2 nmGd = vNmW.xz - uGazeA[ i ].xy;
      float nmGr = length( nmGd );
      float nmGa = atan( nmGd.y, nmGd.x ) - uGazeB[ i ].x;
      nmGa = abs( atan( sin( nmGa ), cos( nmGa ) ) );
      float nmSpan = 1.0 - smoothstep( uGazeB[ i ].y * 0.45, uGazeB[ i ].y, nmGa );
      float nmX = nmGr - uGazeA[ i ].z, nmW = uGazeA[ i ].w, nmG = uGazeB[ i ].w;
      float nmBand = exp( - nmX * nmX / ( nmW * nmW ) )
        + 0.16 * exp( - max( nmX, 0.0 ) / ( nmW * 14.0 ) ) * step( 0.0, nmX )
        + 0.3 * exp( - ( nmX - nmG ) * ( nmX - nmG ) / ( nmW * nmW * 0.5 ) );
      float nmFacet = clamp( 0.6 + dot( nmGn.xz, nmGd / max( nmGr, 1e-3 ) ) * 3.5, 0.15, 1.35 );
      nmSheen += uGazeCol * ( uGazeB[ i ].z * nmSpan * nmBand * nmFacet );
    }
  }
#endif
`;
const zones = (f: (i: number, tex: string, ch: string) => string): string => Array.from({ length: ZONES }, (_, i) => f(i, i < 4 ? 'nmZa' : 'nmZb', 'xyzw'[i % 4] as string)).join('\n    ');
const LEAN_ZONES = zones((i, tex, ch) => `nmLampC += uLamp[ ${i} ] * ${tex}.${ch}; nmFillC += uFill[ ${i} ] * ${tex}.${ch};`);
const FRAG_LIGHT = /* glsl */ `
#define nmAdd( l ) if ( dot( geometryNormal, l.direction ) > 0.0 && l.color != vec3( 0.0 ) ) RE_Direct( l, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight )
{
  IncidentLight nmL;
  nmL.visible = true;
  irradiance *= nmShade();
  {
    vec3 nmNw = inverseTransformDirection( geometryNormal, viewMatrix );
    vec2 nmUv = ( vNmW.xz + nmNw.xz * 0.3 - uMapRect.xy ) * uMapRect.zw;
    // The rooms' light ends before the edge of its map does: beside the map there is none (lightmap.ts).
    vec2 nmIn = abs( nmUv - 0.5 );
    if ( max( nmIn.x, nmIn.y ) < 0.5 ) {
    vec4 nmZa = textureLod( uZoneA, nmUv, 0.0 ), nmZb = textureLod( uZoneB, nmUv, 0.0 ), nmZd = textureLod( uZoneDir, nmUv, 0.0 );
    nmZa *= nmZa; nmZb *= nmZb; // stored as square roots: the faint end stays smooth in 8 bits
    float nmE = dot( nmZa + nmZb, vec4( 1.0 ) ) + 1e-4;
    vec3 nmLampC = vec3( 0.0 ), nmFillC = vec3( 0.0 );
    float nmNarrow = 0.0, nmOut = 0.0;
    ${zones((i, tex, ch) => `nmLampC += uLamp[ ${i} ].rgb * ${tex}.${ch}; nmFillC += uFill[ ${i} ].rgb * ${tex}.${ch}; nmNarrow += uLamp[ ${i} ].a * ${tex}.${ch}; nmOut += uFill[ ${i} ].a * ${tex}.${ch};`)}
    nmFillC /= nmE; nmNarrow /= nmE; nmOut /= nmE;
    // rooms are deep boxes: less sky reaches the floor than the wall tops; the soft fill keeps a dark room readable
    float nmUp = clamp( vNmW.y, 0.0, 1.0 );
    irradiance = irradiance * mix( 1.0, mix( uSkyIn, 1.0, nmUp * nmUp ), smoothstep( 0.3, 0.9, nmZd.b ) ) + nmFillC * nmZd.b;
    vec2 nmD = nmZd.rg * 2.0 - 1.0;
    vec3 nmLw = vec3( nmD.x, sqrt( max( 0.0, 1.0 - dot( nmD, nmD ) ) ), nmD.y );
    nmL.direction = normalize( ( viewMatrix * vec4( nmLw, 0.0 ) ).xyz );
    nmL.color = nmLampC * pow( min( nmE, 1.0 ), nmNarrow - 1.0 ) * mix( uSpill * nmOut, 1.0, smoothstep( 0.0, 0.4, nmZd.b ) );
    nmAdd( nmL );
    // the heart: one strong low light, with the shadows of the walls in the map
    vec3 nmTo = uHeart - vNmW;
    nmL.direction = normalize( ( viewMatrix * vec4( normalize( nmTo ), 0.0 ) ).xyz );
    nmL.color = uHeartCol * nmZd.a * nmZd.a;
    nmAdd( nmL );
    }
  }
  for ( int i = 0; i < ${MAX_FLASH}; i ++ ) {
    if ( i >= uFlashN ) break;
    vec3 nmV = ( viewMatrix * vec4( uFlashPos[ i ].xyz, 1.0 ) ).xyz - geometryPosition;
    if ( dot( nmV, nmV ) >= uFlashPos[ i ].w * uFlashPos[ i ].w || dot( nmV, geometryNormal ) <= 0.0 ) continue;
    float nmDist = length( nmV );
    float nmAtt = nmFlashAtt( nmDist, uFlashPos[ i ].w );
    if ( nmAtt > 0.0 ) {
      nmL.direction = nmV / max( nmDist, 1e-4 );
      nmL.color = uFlashCol[ i ] * nmAtt;
      nmAdd( nmL );
    }
  }
  for ( int i = 0; i < ${MAX_LINE}; i ++ ) {
    if ( i >= uLineN ) break;
    vec3 nmToL;
    float nmAtt = nmLineAtt( vNmW, i, nmToL );
    if ( nmAtt <= 0.0 ) continue;
    nmL.direction = normalize( ( viewMatrix * vec4( nmToL, 0.0 ) ).xyz );
    nmL.color = uLineCol[ i ] * ( nmAtt * nmBehind( i ) );
    nmAdd( nmL );
  }
  for ( int i = 0; i < ${MAX_CONE}; i ++ ) {
    if ( i >= uConeN ) break;
    // the lamps with shadows have lit this place already; the dark asks for all of them (FRAG_EAT)
    bool nmMine = i >= uConeFrom || uConeLow[ i ] > 0.5;
    if ( ( ! nmMine && uEatThrough <= 0.0 ) || nmConeMiss( vNmW, i ) ) continue;
    vec3 nmToL;
    float nmAtt = nmConeAtt( vNmW, i, nmToL );
    nmLit += nmAtt * uConeCol[ i ].g;
    if ( nmMine && nmAtt > 0.001 ) {
      nmL.direction = normalize( ( viewMatrix * vec4( nmToL, 0.0 ) ).xyz );
      nmL.color = uConeCol[ i ].rgb * ( nmAtt * nmOverWall() );
      nmAdd( nmL );
    }
  }
  #if NM_VMAT == 1
    if ( uKeepCol.b > 0.0 ) {
      float nmShare = uKeepMine.x * mix( uKeepCol.a, 1.0, smoothstep( 0.12, 0.6, vNmW.y ) );
      nmShare = max( nmShare, uKeepMine.y * smoothstep( 0.02, 0.16, vNmW.y ) * ( 1.0 - smoothstep( 0.6, 0.9, vNmW.y ) ) );
      vec3 nmKeep = uKeepCol.rgb * ( nmShare * nmAboard() );
      irradiance += nmKeep * 0.3 + uKeepCol.rgb * ( uKeepMine.z * nmAboard() * ( 1.0 - smoothstep( 0.3, 0.8, inverseTransformDirection( geometryNormal, viewMatrix ).y ) ) );
      nmL.direction = normalize( ( viewMatrix * vec4( uKeepDir, 0.0 ) ).xyz );
      nmL.color = nmKeep;
      nmAdd( nmL );
    }
  #endif
  // no environment map: smooth and metal surfaces mirror the plain ambient light, so that they never die black
  radiance += irradiance * RECIPROCAL_PI;
}
`;
/** The dark eats colour and light a few tiles from the hull: what is left is matte graphite with a hint of shape. */
const FRAG_EAT = /* glsl */ `
if ( uEat > 0.0 ) {
  float nmQ = nmAway( vNmW.xz );
  #if NM_VMAT == 1
    // what lies flat on the ground goes with the ground, and black shale there is no hole in it
    bool nmFlat = vNmW.y < ${(GROUND_Y + 0.14).toFixed(2)};
    float nmK = uEat * ( nmFlat ? smoothstep( uEatBand.x, uEatBand.y, nmQ ) : smoothstep( 0.8, 4.6, nmQ ) );
  #else
    float nmK = uEat * smoothstep( uEatBand.x, uEatBand.y, nmQ );
  #endif
  if ( uEatThrough > 0.0 ) nmK *= 1.0 - uEatThrough * ( 1.0 - exp( -0.7 * nmLit ) );
  float nmLum = dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) );
  float nmPale = smoothstep( 0.0, 0.05, nmLum );
  #if NM_VMAT == 1
    if ( nmFlat ) nmPale = max( nmPale, 0.6 );
  #endif
  outgoingLight = mix( outgoingLight, mix( uEatCol, uEatPale, nmPale ), nmK );
}
// the sheen lies on the dark, not under it
#if NM_GAZE == 1
outgoingLight += nmSheen;
#endif
`;

function after(chunk: string, mark: string, more: string): string {
  if (!chunk.includes(mark)) throw new Error(`three.js changed its light code; it needs a new hook at: ${mark}`);
  return chunk.replaceAll(mark, `${mark}\n${more}`);
}
const SPOT = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
const DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
/** A lamp that does not reach this place, or shines on its back, adds exactly nothing: its shadows are not asked for, nor is the rest. */
const BACK = 'if ( dot( geometryNormal, directLight.direction ) <= 0.0 ) { directLight.visible = false; directLight.color = vec3( 0.0 ); }';
const SUN = 'getDirectionalLightInfo( directionalLight, directLight );';
const LIGHTS = after(
  // the narrow ones are searchlights and headlights; the wide one is a blast
  after(THREE.ShaderChunk.lights_fragment_begin, SPOT, `if ( spotLight.coneCos > 0.5 ) directLight.color *= nmOverWall();\n${BACK}`),
  // the sun is the only light of this kind
  SUN, `directLight.color *= nmShade();\n${BACK}`,
).replaceAll(DIRECT, `if ( directLight.visible && directLight.color != vec3( 0.0 ) ) {
#if NM_RELIEF == 1
  directLight.color *= nmReliefShade( inverseTransformDirection( directLight.direction, viewMatrix ) );
#endif
  ${DIRECT}
}`);

/**
 * three.js reads the shadow map seventeen times for every soft edge, everywhere. Here the nine of its rim and middle go
 * first, and where they agree there is no edge. (The level is named, so that the rest may stand in a branch.)
 */
const SHADOWS = ((chunk: string): string => {
  const read = 'texture2D( depths, uv )';
  const from = chunk.indexOf('shadow = (', chunk.indexOf('defined( SHADOWMAP_TYPE_PCF )'));
  const end = '( 1.0 / 17.0 );';
  const to = chunk.indexOf(end, from) + end.length;
  if (from < 0 || to < end.length || !chunk.includes(read)) throw new Error('three.js changed how it reads its shadow maps');
  const at = (list: string): string => list.split(' ').map((o) => `texture2DCompare( shadowMap, shadowCoord.xy + vec2( ${o} ), shadowCoord.z )`).join(' + ');
  const some = `shadow = ${at('dx0,dy0 0.0,dy0 dx1,dy0 dx0,0.0 0.0,0.0 dx1,0.0 dx0,dy1 0.0,dy1 dx1,dy1')};
    if ( shadow == 0.0 || shadow == 9.0 ) shadow /= 9.0;
    else shadow = ( shadow + ${at('dx2,dy2 0.0,dy2 dx3,dy2 dx2,0.0 dx3,0.0 dx2,dy3 0.0,dy3 dx3,dy3')} ) * ( 1.0 / 17.0 );`;
  return (chunk.slice(0, from) + some + chunk.slice(to)).replace(read, 'textureLod( depths, uv, 0.0 )');
})(THREE.ShaderChunk.shadowmap_pars_fragment);

export interface LitOptions {
  /** Roughness and metalness come per vertex (attribute aMat) instead of from the material. */
  vmat?: boolean;
  /** Per-instance glow of hot debris (attribute iHeat). */
  heat?: boolean;
  /** Shows the sheen of the dark era. */
  gaze?: boolean;
  /** Carries the cracked relief of the ground. */
  relief?: boolean;
  /** The broken stone of a monster. */
  shard?: boolean;
  /** Stone that glows when it is hot: channel 2 of its model says how hot. */
  hot?: boolean;
  /** How many times the usual share of the hull's cold night light it takes. */
  keep?: number;
  /** How many times that share its ruins take, low over the deck. */
  ruins?: number;
  /** Its edges catch a faint light by night: it is as dark as what it stands on. */
  edge?: boolean;
  /** Its paints of roughness 1 are rough rock, or soil (rock.ts). */
  rock?: 'rock' | 'soil' | null;
  /** The uniforms of a model whose parts move. */
  rig?: Record<string, THREE.IUniform> | null;
}

/** Turns a MeshStandardMaterial into one that takes the light of this renderer. */
export function lit<T extends THREE.MeshStandardMaterial>(mat: T, { vmat = true, heat = false, gaze = false, relief = false, shard = false, hot = false, keep = 1, ruins = 0, edge = false, rock = null, rig = null }: LitOptions = {}): T {
  const bit = (on: boolean): number => (on ? 1 : 0);
  const ground = rock === 'rock' ? 1 : rock === 'soil' ? 2 : 0;
  const own = mat as { defines?: Record<string, unknown> };
  own.defines = { ...own.defines, NM_VMAT: bit(vmat), NM_HEAT: bit(heat), NM_GAZE: bit(gaze), NM_RELIEF: bit(relief), NM_SHARD: bit(shard), NM_RIG: bit(rig !== null), NM_ROCK: ground, NM_EDGE: bit(edge), NM_HOT: bit(hot && rig !== null) };
  mat.userData.lit = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, { uKeepMine: { value: new THREE.Vector3(keep, ruins, rock === 'rock' ? UPRIGHT : 0) } }, rig);
    if (style.lean) sh.vertexShader = LEAN_VERT;
    if (rig) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${RIG_PARS}`)
        .replace('#include <color_vertex>', `#include <color_vertex>\n${RIG_COLOR}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${RIG_NORMAL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${RIG_MOVE}`);
    }
    if (rock) sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${ROCK_VERT_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${ROCK_VERT}`);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_MAIN}`);
    if (style.lean) sh.fragmentShader = leanFragment({ pars: FRAG_PARS, mat: FRAG_MAT, heat: FRAG_HEAT, eat: FRAG_EAT, zones: LEAN_ZONES, cones: MAX_CONE, lines: MAX_LINE, relief, rock: rock !== null });
    else sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}\n${relief ? RELIEF_PARS : ''}\n${rock ? ROCK_FULL : ''}`)
      .replace('#include <shadowmap_pars_fragment>', SHADOWS)
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${relief ? RELIEF_MAIN : ''}\n${rock ? ROCK_MAIN : ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${FRAG_MAT}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_HEAT}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${FRAG_LIGHT}`)
      .replace('#include <opaque_fragment>', `${FRAG_EAT}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `${style.lean ? 'lean' : 'nm'}:${bit(vmat)}${bit(heat)}${bit(gaze)}${bit(relief)}${bit(shard)}${bit(rig !== null)}${ground}${bit(edge)}${bit(hot)}`;
  return mat;
}
