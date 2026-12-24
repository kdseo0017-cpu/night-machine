/**
 * The face of rough rock and of soil, from the shader: there are no textures, and near by the corners of a mesh are too
 * far apart to tell stone from cloth. Rock breaks in planes: large quiet ones, each leaning a little its own way, with a
 * shallow step where two of them meet, and here and there a chip of fresh stone. Hardly any grain: an even fuzz all over
 * reads as felt. Whatever would be smaller than a pixel fades out, so nothing flickers when the picture moves.
 *
 * Roughnesses of 0.93 and 0.95 are poured concrete, whose boards ran along x or along z: in some places the boards have left
 * their marks, in others it is full of pores, and wet has run down it.
 *
 * Only paints with a roughness of 1 have the rock: iron and steel on the same thing stay plain.
 */
export const ROCK_VERT_PARS = 'varying vec3 vRock;';
export const ROCK_VERT = 'vRock = position;';

export const ROCK_PARS = /* glsl */ `
varying vec3 vRock;
float rkHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) + 0.071 ); p += dot( p, p.yx + 19.19 ); return fract( ( p.x + p.y ) * p.x * 7.13 ); }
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

/** `NM_ROCK` 1 = rock, 2 = soil: only its crumbs. */
export const ROCK_MAIN = /* glsl */ `
if ( vNmMat.x > 0.97 ) {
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
#if NM_ROCK == 1
else if ( vNmMat.x > 0.92 ) {
  vec2 rkP = vec2( vRock.x + vRock.y * 0.31, vRock.z + vRock.y * 0.7 );
  if ( vNmMat.x > 0.94 ) rkP = rkP.yx;
  float rkW = max( length( dFdx( rkP ) ), length( dFdy( rkP ) ) ), rkSee = clamp( 1.7 - rkW * 22.0, 0.0, 1.0 ), rkFine = clamp( 1.5 - rkW * 40.0, 0.0, 1.0 );
  float rkBig = rkNoise( rkP * 0.9 + 31.0 ) * 0.65 + rkNoise( rkP * 2.7 + 11.0 ) * 0.35;
  float rkTone = 1.0;
  // boards: only here and there a short piece of a joint, never a whole plank
  float rkMark = smoothstep( 0.6, 0.68, rkNoise( rkP * 1.1 + 71.0 ) ) * smoothstep( 0.42, 0.55, rkNoise( rkP * vec2( 3.1, 5.0 ) + 5.0 ) );
  float rkIn = fract( rkP.y * 3.7 + 0.1 * rkNoise( rkP * 3.0 ) );
  rkTone *= 1.0 - 0.2 * rkMark * rkSee * ( 1.0 - smoothstep( 0.0, 0.05 + rkW * 3.7, min( rkIn, 1.0 - rkIn ) ) );
  // pourings: large patches of another grey, each with a dark, crooked border
  float rkPour = rkNoise( rkP * 0.8 + 91.0 ) * 0.7 + rkNoise( rkP * 2.6 + 61.0 ) * 0.22 + rkNoise( rkP * 9.0 + 13.0 ) * 0.08;
  rkTone *= 0.94 + 0.09 * smoothstep( 0.485 - rkW, 0.5 + rkW, rkPour );
  rkTone *= 1.0 - 0.09 * rkSee * ( 1.0 - smoothstep( 0.0, 0.012 + rkW, abs( rkPour - 0.49 ) ) );
  // pores in the paler pourings: large and small
  float rkRaw = 1.0 - smoothstep( 0.44, 0.58, rkBig );
  vec2 rkQ = rkP * 15.0 + 1.3 * vec2( rkNoise( rkP * 5.0 ), rkNoise( rkP * 5.0 + 9.0 ) ), rkC = floor( rkQ );
  float rkSize = 0.3 * pow( rkHash( rkC + 77.0 ), 5.0 ) - 0.02;
  rkTone *= 1.0 - 0.28 * rkRaw * clamp( 1.45 - rkW * 45.0, 0.0, 1.0 ) * ( 1.0 - smoothstep( rkSize, rkSize + 0.05 + rkW * 13.0, length( rkQ - rkC - 0.3 - 0.4 * vec2( rkHash( rkC ), rkHash( rkC + 19.0 ) ) ) ) );
  // the holes of the rods that held the boards: two and two, a good way apart, and hardly to be seen
  vec2 rkH = vNmMat.x > 0.94 ? vRock.zx : vRock.xz;
  rkH = vec2( ( fract( rkH.x / 1.5 + 0.31 ) - 0.5 ) * 1.5, abs( fract( rkH.y ) - 0.5 ) - 0.19 );
  rkTone *= 1.0 - 0.3 * rkSee * step( 0.9, vRock.y ) * ( 1.0 - smoothstep( 0.02, 0.028 + rkW, length( rkH ) ) );
  // stains, and a rough skin all over
  rkTone *= 1.0 + 0.14 * ( rkNoise( rkP * 2.1 + 53.0 ) - 0.5 );
  rkTone *= 1.0 - 0.13 * smoothstep( 0.58, 0.8, rkNoise( rkP * 1.7 + 23.0 ) * 0.7 + rkNoise( rkP * 6.0 + 2.0 ) * 0.3 );
  rkTone *= 1.0 + 0.09 * ( rkNoise( rkP * 9.0 ) - 0.5 ) * rkSee + 0.12 * ( rkNoise( rkP * 38.0 ) - 0.5 ) * rkFine;
  diffuseColor.rgb *= rkTone;
  vec2 rkLean = vec2( rkNoise( rkP * 7.0 + 3.0 ), rkNoise( rkP * 7.0 + 21.0 ) ) - 0.5;
  normal = normalize( normal + ( viewMatrix * vec4( rkLean.x, 0.0, rkLean.y, 0.0 ) ).xyz * 0.12 * rkSee );
}
#endif
`;
