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
  // boards: no two of them alike, and none quite straight
  float rkAcross = rkP.y * 5.2 + 0.18 * rkNoise( vec2( rkP.x * 1.6, 3.0 ) ), rkBoard = floor( rkAcross ), rkIn = fract( rkAcross );
  float rkLong = floor( rkP.x * 0.55 + rkHash( vec2( rkBoard, 5.0 ) ) * 7.0 ), rkMark = smoothstep( 0.4, 0.56, rkBig );
  float rkTone = 1.0 + 0.2 * rkMark * ( rkHash( vec2( rkBoard, rkLong ) ) - 0.5 );
  rkTone *= 1.0 - 0.2 * rkMark * rkSee * ( 1.0 - smoothstep( 0.0, 0.06 + rkW * 5.2, min( rkIn, 1.0 - rkIn ) ) );
  rkTone *= 1.0 + 0.09 * rkMark * rkSee * ( rkNoise( vec2( rkP.x * 5.0, rkP.y * 48.0 ) ) - 0.5 );
  // pores, where no boards show: large and small
  float rkRaw = 1.0 - smoothstep( 0.36, 0.52, rkBig );
  vec2 rkQ = rkP * 15.0 + 1.3 * vec2( rkNoise( rkP * 5.0 ), rkNoise( rkP * 5.0 + 9.0 ) ), rkC = floor( rkQ );
  float rkSize = 0.3 * pow( rkHash( rkC + 77.0 ), 5.0 ) - 0.02;
  rkTone *= 1.0 - 0.34 * rkRaw * rkSee * ( 1.0 - smoothstep( rkSize, rkSize + 0.05 + rkW * 13.0, length( rkQ - rkC - 0.3 - 0.4 * vec2( rkHash( rkC ), rkHash( rkC + 19.0 ) ) ) ) );
  // the holes of the rods that held the boards: two and two, a good way apart, and hardly to be seen
  vec2 rkH = vNmMat.x > 0.94 ? vRock.zx : vRock.xz;
  rkH = vec2( ( fract( rkH.x / 1.5 + 0.31 ) - 0.5 ) * 1.5, abs( fract( rkH.y ) - 0.5 ) - 0.19 );
  rkTone *= 1.0 - 0.3 * rkSee * step( 0.9, vRock.y ) * ( 1.0 - smoothstep( 0.02, 0.028 + rkW, length( rkH ) ) );
  // stains, and a rough skin all over
  rkTone *= 1.0 + 0.24 * ( rkNoise( rkP * vec2( 1.4, 3.1 ) + 53.0 ) - 0.5 );
  rkTone *= 1.0 + 0.16 * ( rkNoise( rkP * 9.0 ) - 0.5 ) * rkSee + 0.16 * ( rkNoise( rkP * 38.0 ) - 0.5 ) * rkFine;
  diffuseColor.rgb *= rkTone;
  vec2 rkLean = vec2( rkNoise( rkP * 7.0 + 3.0 ), rkNoise( rkP * 7.0 + 21.0 ) ) - 0.5;
  normal = normalize( normal + ( viewMatrix * vec4( rkLean.x, 0.0, rkLean.y, 0.0 ) ).xyz * 0.22 * rkSee );
}
#endif
`;
