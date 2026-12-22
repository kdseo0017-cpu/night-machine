// How surfaces and particles get their light. Three sources, all cheap when they are off:
//
//   1. Real three.js lights (sky, sun, up to four spot lamps). The rig switches lamps that are off invisible,
//      so the shaders are built without them: a lamp that is off costs nothing (see lights.js).
//   2. The room light map: per tile map, baked on the CPU when the map changes (lightmap.js). A texel knows how
//      much lamp light reaches it and from which direction; the colour of each room comes per frame from a small
//      uniform array. Rooms therefore cost three texture reads, however many lamps they have.
//   3. The shared dynamic light array: muzzle flashes, blasts and the shell in flight (up to 12 points) and the
//      searchlight / headlight cones (up to 4). One set of uniforms, read by the opaque materials AND by the
//      dust, smoke, mote and beam shaders. The loops run only over the lights that are on.
import * as THREE from 'three';
import { RELIEF_PARS, RELIEF_MAIN } from './relief.js';

export const MAX_FLASH = 12, MAX_CONE = 4, MAX_ROOM = 16, MAX_BALL = 10;

const v4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());
const v3s = (n) => Array.from({ length: n }, () => new THREE.Vector3());

/** One object per uniform, shared by reference between every material that reads it. */
export const shared = {
  uFlashN: { value: 0 }, // lights that reach surfaces and particles
  uGlowN: { value: 0 }, // uFlashN plus lights that only particles see (lamps that are already in the light maps)
  uFlashPos: { value: v4s(MAX_FLASH) }, // xyz, reach
  uFlashCol: { value: v3s(MAX_FLASH) }, // linear rgb x intensity
  uConeN: { value: 0 },
  uConeApex: { value: v4s(MAX_CONE) }, // xyz, reach
  uConeAxis: { value: v4s(MAX_CONE) }, // unit axis, cos(half angle)
  uConeCol: { value: v4s(MAX_CONE) }, // linear rgb x intensity, cos(inner angle)
  uConeDecay: { value: 1.4 },
  uRoomMap: { value: null }, // r: lamp light, gb: direction to the lamps, a: how far inside the hull
  uRoomId: { value: null }, // r, g: room indices, b: share of the second room
  uGenMap: { value: null }, // r: generator light (with the shadows of walls and pylons), gb: direction
  uMapRect: { value: new THREE.Vector4(0, 0, 1, 1) }, // x0, z0, 1 / width, 1 / depth
  uGenRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uRoomA: { value: v4s(MAX_ROOM) }, // lamp colour x level, a = how much the pool is narrowed
  uRoomB: { value: v4s(MAX_ROOM) }, // soft fill colour x level, a = how much of this room's light shows outside the hull
  uGenCol: { value: new THREE.Vector3() },
  uSkyIn: { value: 1 }, // share of the sky light that reaches a room floor
  uSpill: { value: 1 }, // how much of the rooms' light shows outside the hull (little under the sun)
  // for particles (they do not go through three.js lights)
  uAmbient: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Vector3() },
  uTime: { value: 0 },
  // round 7: the one strong directional light of the moment (sun, or the far flash) in the same units as the lamps,
  // for the baked clouds; and where the big smoke hangs, as a few soft balls that dim that light behind them
  uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
  uKeyCol: { value: new THREE.Vector3() },
  uRelief: { value: null }, uReliefK: { value: new THREE.Vector4(0, 0, 0, 1) }, // the relief of the outside ground (relief.js)
  uGustA: { value: new THREE.Vector4(0, 0, 0, 0) }, // the near wave: centre (x, z), how far it has run, strength (what it does to grass)
  uGustB: { value: new THREE.Vector4(1, 0, 0, 0) }, // the late front: direction (x, z), its line, strength
  uBallN: { value: 0 },
  uBallP: { value: v4s(MAX_BALL) }, // xyz, radius
  uBallK: { value: new Float32Array(MAX_BALL) }, // extinction at the middle, per tile
  // background events (round 6): the edge of a vast shadow that takes the light of the sky away (not the base's own
  // lights), the lean of smoke in a gust, the clock the hanging dust runs on, and sky light for the motes
  uShadeA: { value: new THREE.Vector4(0, 0, 1, 1) }, // centre x, centre z of the shadow's disc, its radius, softness of its edge
  uShadeK: { value: 0 }, // how dark (0 = no shadow: the sky is multiplied by exactly 1)
  uWind: { value: new THREE.Vector2() }, // tiles of lean per tile of height
  uAir: { value: 0 },
  uMoteSky: { value: new THREE.Vector3() },
  // camera axes in world space (billboards, beams) and pixels per tile (point sizes)
  uCamRight: { value: new THREE.Vector3(1, 0, 0) },
  uCamUp: { value: new THREE.Vector3(0, 0, -1) },
  uCamFwd: { value: new THREE.Vector3(0, -1, 0) },
  uPx: { value: 36 },
  // the shallow gaze of the dark era: up to four bands of sheen sliding over the ground
  uGazeN: { value: 0 },
  uGazeA: { value: v4s(4) }, // centre x, centre z, radius, width of the core
  uGazeB: { value: v4s(4) }, // middle angle, half span (radians), strength, offset of the ghost line
  uGazeCol: { value: new THREE.Vector3() },
};

const take = (...names) => Object.fromEntries(names.map((n) => [n, shared[n]]));

/** GLSL shared by every shader that reads the dynamic light array. */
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
float nmFlashAtt(float d, float reach) {
  float w = clamp(1.0 - (d * d) / (reach * reach), 0.0, 1.0);
  return w * w / (0.3 + d * d);
}
// same falloff as the three.js spot lamps, so particles and surfaces agree
float nmConeAtt(vec3 p, int i, out vec3 toLight) {
  vec3 v = p - uConeApex[i].xyz;
  float d = max(length(v), 1e-3);
  toLight = -v / d;
  float c = dot(v, uConeAxis[i].xyz) / d;
  float spot = smoothstep(uConeAxis[i].w, uConeCol[i].a, c);
  float x = d / uConeApex[i].w;
  float win = clamp(1.0 - x * x * x * x, 0.0, 1.0);
  return spot * win * win / max(pow(d, uConeDecay), 0.01);
}
`;

const VERT_PARS = /* glsl */ `
varying vec3 vNmW;
#if NM_BEND == 1
uniform vec4 uGustA; uniform vec4 uGustB; uniform float uGrassFoot;
#endif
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
`;
/** Moving parts of the look kit (kit/rig.js): every copy has one row in a small table; three texels are one part's matrix. */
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
const RIG_NORMAL = /* glsl */ `nmRigFetch(); objectNormal = vec3( dot( nmR0.xyz, objectNormal ), dot( nmR1.xyz, objectNormal ), dot( nmR2.xyz, objectNormal ) );`;
const RIG_COLOR = /* glsl */ `
{
  // a glowing vertex is dark glass plus its colour times the level of its channel; a tinted one takes its thing's colour
  int nmG = int( aMat.z + 0.5 ), nmT = int( aMat.w + 0.5 ), nmA0 = int( uRigAt.x + 0.5 ), nmA1 = int( uRigAt.y + 0.5 );
  vec3 nmTint = texelFetch( uRigTex, ivec2( nmA1 + nmT, gl_InstanceID ), 0 ).rgb;
  vNmGlow = vec3( 0.0 );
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
  #if NM_BEND == 1
  // grass leans away from a shock front and springs back; stones (they are greyer) stand still
  if ( uGustA.w + uGustB.w > 0.0 && color.b < color.r * 0.6 ) {
    float tip = max( 0.0, transformed.y - uGrassFoot ), each = fract( sin( dot( floor( vNmW.xz * 1.5 ), vec2( 12.98, 78.23 ) ) ) * 437.58 );
    vec2 v = vNmW.xz - uGustA.xy; float r = max( length( v ), 0.1 ), q = ( uGustA.z - r ) / 27.0;
    vec2 lean = vec2( 0.0 );
    if ( q > 0.0 ) lean += v / r * uGustA.w * min( 1.0, 9.0 / r ) * ( 1.0 - exp( - q * 40.0 ) ) * exp( - q / 0.35 ) * ( 1.0 + 0.5 * sin( q * 23.0 + each * 6.0 ) );
    q = ( uGustB.z - dot( vNmW.xz, uGustB.xy ) ) / 24.0;
    if ( q > 0.0 ) lean += uGustB.xy * uGustB.w * ( 1.0 - exp( - q * 14.0 ) ) * exp( - q / 0.9 ) * ( 0.8 + 0.35 * sin( q * 17.0 + each * 6.0 ) );
    vec3 by = vec3( lean.x * tip, - dot( lean, lean ) * tip * 0.18, lean.y * tip );
    vNmW += by; gl_Position = projectionMatrix * ( viewMatrix * vec4( vNmW, 1.0 ) );
  }
  #endif
  #if NM_VMAT == 1
    vNmMat = aMat;
  #endif
  #if NM_HEAT == 1
    vNmHeat = iHeat;
  #endif
}
`;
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
#if NM_ROOM == 1
uniform sampler2D uRoomMap;
uniform sampler2D uRoomId;
uniform sampler2D uGenMap;
uniform vec4 uMapRect;
uniform vec4 uGenRect;
uniform vec4 uRoomA[${MAX_ROOM}];
uniform vec4 uRoomB[${MAX_ROOM}];
uniform vec3 uGenCol;
uniform float uSkyIn;
uniform float uSpill;
#endif
uniform vec4 uShadeA;
uniform float uShadeK;
uniform int uBallN;
uniform vec4 uBallP[${MAX_BALL}];
uniform float uBallK[${MAX_BALL}];
uniform vec3 uKeyDir;
// how much light gets through the smoke on its way from the direction uKeyDir to the point p
float nmSmokeShade( vec3 p ) {
  float tau = 0.0;
  for ( int i = 0; i < ${MAX_BALL}; i ++ ) {
    if ( i >= uBallN ) break;
    vec3 v = uBallP[ i ].xyz - p; float r = uBallP[ i ].w, a = dot( v, uKeyDir );
    float d2 = max( dot( v, v ) - a * a, 0.0 ) / ( r * r );
    tau += uBallK[ i ] * r * 2.5066 * exp( - 0.5 * d2 ) * smoothstep( - 1.2, 1.2, a / r );
  }
  return exp( - tau );
}
#if NM_GAZE == 1
uniform int uGazeN;
uniform vec4 uGazeA[4];
uniform vec4 uGazeB[4];
uniform vec3 uGazeCol;
#endif
${LIGHT_PARS}
`;
const FRAG_MAT = /* glsl */ `
#if NM_VMAT == 1
  roughnessFactor = vNmMat.x;
  metalnessFactor = vNmMat.y;
#endif
`;
const FRAG_HEAT = /* glsl */ `
#if NM_RIG == 1
  totalEmissiveRadiance += vNmGlow;
#endif
#if NM_HEAT == 1
  {
    // hot fragments cool along black-body colours: white-yellow -> orange -> dark red -> nothing
    float h = clamp( vNmHeat, 0.0, 1.0 );
    vec3 bb = mix( vec3( 1.0, 0.07, 0.0 ), vec3( 1.0, 0.36, 0.05 ), smoothstep( 0.1, 0.5, h ) );
    bb = mix( bb, vec3( 1.0, 0.86, 0.55 ), smoothstep( 0.55, 1.0, h ) );
    totalEmissiveRadiance += bb * ( 9.0 * h * h );
  }
#endif
#if NM_GAZE == 1
  {
    // A sheen, not a light: a long sharp curved band with a soft trailing side and a faint second line,
    // like a highlight sliding over a thick sheet. It follows the facets of the rock.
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
      totalEmissiveRadiance += uGazeCol * ( uGazeB[ i ].z * nmSpan * nmBand * nmFacet );
    }
  }
#endif
`;
const FRAG_LIGHT = /* glsl */ `
{
  IncidentLight nmL;
  nmL.visible = true;
  irradiance *= nmSky; // under a vast shadow the sky gives less; the base's own lights below are untouched
  #if NM_ROOM == 1
  {
    vec3 nmNw = inverseTransformDirection( geometryNormal, viewMatrix );
    vec2 nmUv = ( vNmW.xz + nmNw.xz * 0.3 - uMapRect.xy ) * uMapRect.zw;
    vec4 nmRm = texture2D( uRoomMap, nmUv );
    vec4 nmId = texture2D( uRoomId, nmUv );
    int nmRi = int( nmId.r * 255.0 + 0.5 ), nmRj = int( nmId.g * 255.0 + 0.5 );
    vec4 nmA = mix( uRoomA[ nmRi ], uRoomA[ nmRj ], nmId.b );
    vec3 nmB = mix( uRoomB[ nmRi ].rgb, uRoomB[ nmRj ].rgb, nmId.b );
    // rooms are deep boxes: less sky reaches the floor than the wall tops; the soft fill keeps a dark room readable
    float nmUp = clamp( vNmW.y, 0.0, 1.0 );
    irradiance = irradiance * mix( 1.0, mix( uSkyIn, 1.0, nmUp * nmUp ), smoothstep( 0.3, 0.9, nmRm.a ) ) + nmB * nmRm.a;
    vec2 nmD = nmRm.gb * 2.0 - 1.0;
    vec3 nmLw = vec3( nmD.x, sqrt( max( 0.0, 1.0 - dot( nmD, nmD ) ) ), nmD.y );
    nmL.direction = normalize( ( viewMatrix * vec4( nmLw, 0.0 ) ).xyz );
    float nmSp = uSpill * mix( uRoomB[ nmRi ].a, uRoomB[ nmRj ].a, nmId.b );
    nmL.color = nmA.rgb * pow( nmRm.r * nmRm.r, nmA.a ) * mix( nmSp, 1.0, smoothstep( 0.0, 0.4, nmRm.a ) );
    RE_Direct( nmL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    vec4 nmG = texture2D( uGenMap, ( vNmW.xz + nmNw.xz * 0.3 - uGenRect.xy ) * uGenRect.zw );
    nmD = nmG.gb * 2.0 - 1.0;
    nmLw = vec3( nmD.x, sqrt( max( 0.0, 1.0 - dot( nmD, nmD ) ) ), nmD.y );
    nmL.direction = normalize( ( viewMatrix * vec4( nmLw, 0.0 ) ).xyz );
    nmL.color = uGenCol * nmG.r * nmG.r;
    RE_Direct( nmL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
  #endif
  for ( int i = 0; i < ${MAX_FLASH}; i ++ ) {
    if ( i >= uFlashN ) break;
    vec3 nmV = ( viewMatrix * vec4( uFlashPos[ i ].xyz, 1.0 ) ).xyz - geometryPosition;
    float nmDist = length( nmV );
    float nmAtt = nmFlashAtt( nmDist, uFlashPos[ i ].w );
    if ( nmAtt > 0.0 ) {
      nmL.direction = nmV / max( nmDist, 1e-4 );
      nmL.color = uFlashCol[ i ] * nmAtt;
      RE_Direct( nmL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
  // no environment map: let smooth and metal surfaces mirror the plain ambient light, so they never die black
  radiance += irradiance * RECIPROCAL_PI;
}
`;

// The lights of the sky (hemisphere, sun, the far flash of an event) pass through the sky mask; lamps do not.
const SKY_MARK = 'getDirectionalLightInfo( directionalLight, directLight );';
if (!THREE.ShaderChunk.lights_fragment_begin.includes(SKY_MARK)) throw new Error('lit.js: three.js changed its directional light code; the sky mask needs a new hook');
const SPOT_MARK = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
if (!THREE.ShaderChunk.lights_fragment_begin.includes(SPOT_MARK)) throw new Error('lit.js: three.js changed its spot light code; the relief needs a new hook');
const SELF = '\n#if NM_RELIEF == 1\n\t\tif ( directLight.visible ) directLight.color *= nmReliefShade( inverseTransformDirection( directLight.direction, viewMatrix ) );\n#endif\n';
const SKY_LIGHTS = /* glsl */ `
float nmSky = 1.0 - uShadeK * ( 1.0 - smoothstep( uShadeA.z - uShadeA.w, uShadeA.z + uShadeA.w, distance( vNmW.xz, uShadeA.xy ) ) );
${THREE.ShaderChunk.lights_fragment_begin.replace(SKY_MARK, `${SKY_MARK}\n\t\tdirectLight.color *= nmSky;\n\t\tif ( uBallN > 0 ) directLight.color *= nmSmokeShade( vNmW );${SELF}`).replace(SPOT_MARK, `${SPOT_MARK}${SELF}`)}
`;

/**
 * Turn a MeshStandardMaterial into a "lit" material of this renderer.
 *   room: reads the room light map (everything that can stand on the deck)
 *   vmat: roughness and metalness come per vertex (attribute aMat) instead of from the material
 *   heat: per-instance glow of hot debris (attribute iHeat)
 *   rig: { uRigTex, uRigAt }: the uniforms of a thing of the look kit whose parts move (kit/rig.js)
 */
export function lit(mat, { room = true, vmat = true, heat = false, gaze = false, relief = false, bend = null, rig = null } = {}) {
  mat.defines = { ...(mat.defines || {}), NM_ROOM: room ? 1 : 0, NM_VMAT: vmat ? 1 : 0, NM_HEAT: heat ? 1 : 0, NM_GAZE: gaze ? 1 : 0, NM_RELIEF: relief ? 1 : 0, NM_BEND: bend !== null ? 1 : 0, NM_RIG: rig ? 1 : 0 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, take('uFlashN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay'));
    Object.assign(sh.uniforms, take('uGlowN'));
    if (room) Object.assign(sh.uniforms, take('uRoomMap', 'uRoomId', 'uGenMap', 'uMapRect', 'uGenRect', 'uRoomA', 'uRoomB', 'uGenCol', 'uSkyIn', 'uSpill'));
    if (gaze) Object.assign(sh.uniforms, take('uGazeN', 'uGazeA', 'uGazeB', 'uGazeCol'));
    Object.assign(sh.uniforms, take('uShadeA', 'uShadeK', 'uBallN', 'uBallP', 'uBallK', 'uKeyDir'));
    if (relief) Object.assign(sh.uniforms, take('uRelief', 'uReliefK'));
    if (bend !== null) Object.assign(sh.uniforms, take('uGustA', 'uGustB'), { uGrassFoot: { value: bend } });
    if (rig) {
      Object.assign(sh.uniforms, rig);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${RIG_PARS}`)
        .replace('#include <color_vertex>', `#include <color_vertex>\n${RIG_COLOR}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${RIG_NORMAL}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${RIG_MOVE}`);
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_MAIN}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}\n${relief ? RELIEF_PARS : ''}`)
      .replace('#include <lights_fragment_begin>', SKY_LIGHTS)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${relief ? RELIEF_MAIN : ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${FRAG_MAT}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_HEAT}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${FRAG_LIGHT}`);
  };
  mat.customProgramCacheKey = () => `nm:${room ? 1 : 0}${vmat ? 1 : 0}${heat ? 1 : 0}${gaze ? 1 : 0}${relief ? 1 : 0}${bend !== null ? 1 : 0}${rig ? 1 : 0}`;
  return mat;
}

export const sharedUniforms = take;
