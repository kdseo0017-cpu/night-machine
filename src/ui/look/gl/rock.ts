/**
 * The face of rough rock and of soil, from the shader: there are no textures, and near by the corners of a mesh are too
 * far apart to tell stone from cloth. Rock breaks in planes: large quiet ones, each leaning a little its own way, with a
 * shallow step where two of them meet, and here and there a chip of fresh stone. Hardly any grain: an even fuzz all over
 * reads as felt. Whatever would be smaller than a pixel fades out, so nothing flickers when the picture moves.
 *
 * A roughness of 0.93 is smooth poured concrete; dressed stone and the iron that holds it have numbers of their own.
 *
 * Only paints with a roughness of 1 have the rock: iron and steel on the same thing stay plain. On hewn pieces (NM_HEWN)
 * every other number is what it always is, a roughness: cloth lies on them.
 */
export const ROCK_VERT_PARS = 'varying vec3 vRock;';
export const ROCK_VERT = 'vRock = position;';
/** Hewn pieces of one shape are each cut from another place of the rock: by the tile a copy stands on, which a jolt does not change. Its planes are a little smaller than those of a wall, or a bar would show none. */
export const ROCK_VERT_CUT = 'vRock = 1.5 * position + 1.37 * floor( instanceMatrix[ 3 ].xyz + 0.25 );';

const HASH = 'float rkHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) + 0.071 ); p += dot( p, p.yx + 19.19 ); return fract( ( p.x + p.y ) * p.x * 7.13 ); }';
export const ROCK_PARS = /* glsl */ `
varying vec3 vRock;
${HASH}
float rkNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( rkHash( i ), rkHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( rkHash( i + vec2( 0.0, 1.0 ) ), rkHash( i + 1.0 ), f.x ), f.y );
}
// the plane this place lies in (xy), how far it is to the next one (z), and which of the two lies higher (w)
vec4 rkPlanes( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ), a = vec2( 0.0 ), b = vec2( 0.0 ), ra = vec2( 0.0 ), rb = vec2( 0.0 );
  float da = 9.0, db = 9.0;
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    vec2 g = vec2( x, y ), c = i + g, r = g + vec2( rkHash( c ), rkHash( c + 41.3 ) ) - f;
    float d = dot( r, r );
    if ( d < da ) { db = da; b = a; rb = ra; da = d; a = c; ra = r; } else if ( d < db ) { db = d; b = c; rb = r; }
  }
  return vec4( a, dot( 0.5 * ( ra + rb ), normalize( rb - ra + 1e-5 ) ), rkHash( a + 7.7 ) - rkHash( b + 7.7 ) );
}
`;

/** Squared slabs along a wall, dressed smooth: long and short ones, a fine joint and a narrow margin cut along it. `w` = tiles to a pixel. */
const SLABS = /* glsl */ `
float rkSlabs( float at, float w, float see ) {
  float q = at / 1.7, i = floor( q ), f = q - i, a = 0.42 * rkHash( vec2( i, 5.0 ) );
  if ( f < a ) { i -= 1.0; f += 1.0; a = 0.42 * rkHash( vec2( i, 5.0 ) ); }
  float s = min( f - a, 1.0 + 0.42 * rkHash( vec2( i + 1.0, 5.0 ) ) - f ) * 1.7;
  return ( 0.9 + 0.2 * rkHash( vec2( i, 9.0 ) ) ) * ( 1.0 - 0.55 * min( 1.0, 0.02 / w ) * ( 1.0 - smoothstep( 0.007, 0.01 + w, s ) ) )
    * ( 1.0 + 0.1 * see * smoothstep( 0.01, 0.016, s ) * ( 1.0 - smoothstep( 0.045, 0.055, s ) ) );
}
`;

/** All that ROCK_MAIN calls. */
export const ROCK_FULL = ROCK_PARS + SLABS;
/** What the light version (lean.ts) needs of it. */
export const SLABS_LEAN = HASH + SLABS;

/** `NM_ROCK` 1 = rock, 2 = soil: only its crumbs. */
export const ROCK_MAIN = /* glsl */ `
if ( vNmMat.x > 1.4 ) totalEmissiveRadiance += diffuseColor.rgb * ( vNmMat.x > 1.7 ? 6.0 : 0.9 );
else if ( vNmMat.x > 0.97 ) {
  vec2 rkP = vec2( vRock.x + vRock.y * 0.31, vRock.z + vRock.y * 0.7 );
  float rkW = max( length( dFdx( rkP ) ), length( dFdy( rkP ) ) );
  #if NM_ROCK == 1
    vec2 rkBent = vec2( rkNoise( rkP * 2.3 ), rkNoise( rkP * 2.3 + 19.0 ) ) - 0.5, rkRagged = vec2( rkNoise( rkP * 9.0 ), rkNoise( rkP * 9.0 + 5.0 ) ) - 0.5;
    vec4 rkA = rkPlanes( ( rkP + rkBent * 0.34 + rkRagged * 0.07 ) * 1.9 );
    vec2 rkLean = vec2( rkHash( rkA.xy + 3.1 ), rkHash( rkA.xy + 23.9 ) ) - 0.5;
    float rkTone = 1.0 + 0.11 * ( rkHash( rkA.xy + 57.0 ) - 0.5 );
    // the step between two planes: a thin shadow under the higher one, where they differ much
    float rkSee = clamp( 1.7 - rkW * 22.0, 0.0, 1.0 ), rkStep = smoothstep( 0.34, 0.62, abs( rkA.w ) ) * rkSee;
    float rkLine = 1.0 - smoothstep( 0.008, 0.02 + rkW * 1.9, rkA.z );
    rkTone *= 1.0 - 0.3 * rkStep * rkLine;
    rkTone *= 1.0 + 0.13 * rkStep * ( 1.0 - smoothstep( 0.03, 0.12, rkA.z ) ) * ( 1.0 - rkLine ) * step( 0.0, rkA.w );
    // chips: a few small planes have come off and show fresh stone
    vec4 rkC = rkPlanes( ( rkP + rkRagged * 0.05 ) * 6.5 );
    float rkChip = step( 0.93, rkHash( rkC.xy + 77.0 ) ) * smoothstep( 0.0, 0.05, rkC.z ) * clamp( 1.6 - rkW * 13.0, 0.0, 1.0 );
    rkLean += rkChip * 1.5 * ( vec2( rkHash( rkC.xy + 1.0 ), rkHash( rkC.xy + 2.0 ) ) - 0.5 );
    rkTone *= 1.0 + 0.16 * rkChip;
    // close by, the crystals of the stone, faint
    float rkFine = clamp( 1.5 - rkW * 60.0, 0.0, 1.0 );
    rkTone *= 1.0 + 0.10 * ( rkNoise( rkP * 46.0 ) - 0.5 ) * rkFine + 0.05 * ( rkNoise( rkP * 15.0 ) - 0.5 ) * rkSee;
    diffuseColor.rgb *= rkTone;
    normal = normalize( normal + ( viewMatrix * vec4( rkLean.x, 0.0, rkLean.y, 0.0 ) ).xyz * 0.26 );
  #else
    float rkFine = clamp( 1.6 - rkW * 30.0, 0.0, 1.0 );
    diffuseColor.rgb *= 1.0 + 0.3 * ( rkNoise( rkP * 34.0 ) - 0.5 ) * rkFine + 0.22 * ( rkNoise( rkP * 13.0 ) - 0.5 ) * clamp( 1.5 - rkW * 14.0, 0.0, 1.0 );
  #endif
}
#if NM_ROCK == 1 && NM_HEWN == 0
else if ( vNmMat.x > 0.92 ) {
  // Poured concrete, clean and straight: soft clouds in its grey, a fine grain, a few pores, and barely the edges of the
  // large forms it was poured in. Its skin is a little closed, so light that grazes it glides.
  vec2 rkP = vec2( vRock.x + vRock.y * 0.31, vRock.z + vRock.y * 0.7 );
  float rkW = max( length( dFdx( rkP ) ), length( dFdy( rkP ) ) ), rkFine = clamp( 1.5 - rkW * 45.0, 0.0, 1.0 ), rkSee = clamp( 1.6 - rkW * 20.0, 0.0, 1.0 );
  float rkCloud = rkNoise( rkP * 0.9 + 91.0 ) * 0.5 + rkNoise( rkP * 2.6 + 53.0 ) * 0.3 + rkNoise( rkP * 7.0 + 17.0 ) * 0.2;
  float rkTone = 1.0 + 0.3 * ( rkCloud - 0.5 );
  float rkGrain = rkNoise( rkP * 34.0 ) * 0.5 + rkNoise( rkP * 71.0 + 5.0 ) * 0.5;
  rkTone *= 1.0 + 0.16 * ( rkGrain - 0.5 ) * rkFine + 0.1 * ( rkNoise( rkP * 15.0 + 31.0 ) - 0.5 ) * rkSee;
  vec2 rkQ = rkP * 11.0, rkC = floor( rkQ );
  float rkSize = 0.2 * pow( rkHash( rkC + 77.0 ), 20.0 ) - 0.03;
  rkTone *= 1.0 - 0.3 * rkFine * ( 1.0 - smoothstep( rkSize, rkSize + 0.05 + rkW * 9.0, length( rkQ - rkC - 0.3 - 0.4 * vec2( rkHash( rkC ), rkHash( rkC + 19.0 ) ) ) ) );
  vec2 rkForm = abs( fract( vRock.xz / 2.4 + 0.5 ) - 0.5 ) * 2.4;
  rkTone *= 1.0 - 0.1 * min( 1.0, 0.02 / rkW ) * ( 1.0 - smoothstep( 0.006, 0.01 + rkW, min( rkForm.x, rkForm.y ) ) );
  rkTone *= 0.985 + 0.03 * rkHash( floor( vRock.xz / 2.4 ) + 3.0 );
  diffuseColor.rgb *= rkTone;
  roughnessFactor = 0.62 + 0.24 * rkCloud + 0.1 * rkGrain;
  vec2 rkLean = vec2( rkNoise( rkP * 30.0 + 3.0 ), rkNoise( rkP * 30.0 + 21.0 ) ) - 0.5;
  normal = normalize( normal + ( viewMatrix * vec4( rkLean.x, 0.0, rkLean.y, 0.0 ) ).xyz * 0.1 * rkFine );
}
// Dressed stone and the flat iron that holds it (kit/ladder.js), by their number: 83, 84 slabs along x, along z; 85 one
// block; 46 iron.
else if ( ( vNmMat.x > 0.825 && vNmMat.x < 0.855 ) || ( vNmMat.x > 0.455 && vNmMat.x < 0.465 ) ) {
  int rkId = int( floor( vNmMat.x * 100.0 + 0.5 ) );
  vec2 rkP = vec2( vRock.x + vRock.y * 0.31, vRock.z + vRock.y * 0.7 );
  // The front takes its light as an upright face, also where it is laid back on the rim.
  bool rkFront = ( vec4( normal, 0.0 ) * viewMatrix ).z > 0.8;
  float rkW = max( length( dFdx( rkP ) ), length( dFdy( rkP ) ) ), rkSee = clamp( 1.7 - rkW * 22.0, 0.0, 1.0 ), rkFine = clamp( 1.5 - rkW * 40.0, 0.0, 1.0 );
  float rkBig = rkNoise( rkP * 0.7 + 5.0 ) * 0.6 + rkNoise( rkP * 2.1 + 15.0 ) * 0.28 + rkNoise( rkP * 7.0 ) * 0.12;
  diffuseColor.rgb *= 0.86 + 0.28 * rkBig;
  // rain has run down its face
  if ( rkFront ) diffuseColor.rgb *= 1.0 - 0.22 * smoothstep( 0.5, 0.8, rkNoise( vec2( vRock.x * 7.0, 3.0 ) ) );
  if ( rkId == 46 ) {
    float rkDust = smoothstep( 0.45, 0.85, rkNoise( rkP * 1.1 + 43.0 ) * 0.7 + rkNoise( rkP * 4.0 + 9.0 ) * 0.3 );
    float rkBare = smoothstep( 0.62, 0.72, rkNoise( rkP * 5.0 + 63.0 ) * 0.6 + rkNoise( rkP * 19.0 + 3.0 ) * 0.4 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.045, 0.026, 0.016 ), 0.3 * rkDust );
    diffuseColor.rgb *= 1.0 + 0.5 * rkBare * rkSee;
  } else {
    roughnessFactor = 0.92;
    if ( ! rkFront && rkId != 85 ) diffuseColor.rgb *= rkSlabs( rkId == 84 ? vRock.z : vRock.x, rkW, rkSee );
    diffuseColor.rgb *= 1.0 + 0.16 * ( rkNoise( rkP * vec2( 46.0, 60.0 ) ) - 0.5 ) * rkFine + 0.1 * ( rkNoise( rkP * 13.0 ) - 0.5 ) * rkSee;
  }
}
#endif
`;
