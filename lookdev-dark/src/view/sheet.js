// The dark itself: a heavy matte sheet drawn over the land, lit live by whatever light is left (the low sun, the
// headlights, the rooms of the base). darkfield.js says where it lies and how high it stands; here it becomes a surface.
//
//   sheet   a grid pinned to the ground, lifted by the vertex shader; the finer folds come per pixel from the bakes
//   hem     the shade under its edge, on the ground in front of it
//   shadow  the same grid once more in the sun's shadow map (only when there is a sun)
//   lumps   what is caught under it: round heights drawn into the "under" picture (monsters, the host)
//   eyes    the host: pairs of small lights that sit on the sheet
import * as THREE from 'three';
import { lit, shared } from './lit.js';
import { DK, DARK_PARS, DARK_SKY } from './darkfield.js';
import { UNDER } from './under.js';
import { GROUND_Y } from './dims.js';
import { hash2 } from '../core/rng.js';

const NX = 216, NZ = 126; // cells of the grid
const PLACE = /* glsl */ `
uniform vec4 uGrid; // corner (x, z) and size of the grid
uniform float uLift;
vec3 nmSheetPlace( vec2 q, out Dk d ) {
  vec2 p = uGrid.xy + q * uGrid.zw;
  d = nmDk( p );
  float y = nmDkBody( d ) + nmDkFolds( d, p ).x * min( 1.0, max( d.s, 0.0 ) * 1.4 );
  return vec3( p.x, ${GROUND_Y.toFixed(3)} + uLift + max( y, 0.02 ), p.y );
}
`;

export class Sheet {
  constructor(scene, quality, way = 0) {
    this.scene = scene; this.way = way;
    const g = new THREE.BufferGeometry(), pos = new Float32Array((NX + 1) * (NZ + 1) * 3), idx = new Uint32Array(NX * NZ * 6);
    let n = 0;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { pos[n++] = i / NX; pos[n++] = 0; pos[n++] = j / NZ; }
    n = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
      // the diagonal turns from cell to cell, so that no direction shows
      if ((i + j) & 1) { idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; } else { idx[n++] = a; idx[n++] = c; idx[n++] = d; idx[n++] = a; idx[n++] = d; idx[n++] = b; }
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.U = { uGrid: { value: new THREE.Vector4() }, uLift: { value: 0 }, uTone: { value: new THREE.Vector4(1, 1, 1, 1) } };
    const all = { ...DK, ...this.U }, defines = { NM_WAY: way };

    // ---- the surface
    const m = new THREE.MeshStandardMaterial({ name: 'sheet', color: 0xffffff, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    m.alphaToCoverage = true;
    lit(m, { room: true, vmat: false });
    m.defines.NM_WAY = way;
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (sh) => {
      before(sh);
      Object.assign(sh.uniforms, all, { uGazeN: shared.uGazeN, uGazeA: shared.uGazeA, uGazeB: shared.uGazeB, uGazeCol: shared.uGazeCol });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${DARK_SKY}\n${DARK_PARS}\n${PLACE}`)
        .replace('#include <begin_vertex>', 'Dk nmD0; vec3 transformed = nmSheetPlace( position.xz, nmD0 );')
        // it hides whatever is under it, also where a sharp rock would poke through between two corners of the grid: for the
        // depth test the sheet counts as standing 0.9 tiles higher
        .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z += projectionMatrix[ 2 ][ 2 ] * 0.9 * min( 1.0, max( nmD0.s, 0.0 ) * 2.0 );');
      const put = (at, code) => { if (!sh.fragmentShader.includes(at)) throw new Error(`sheet: the material has no ${at}`); sh.fragmentShader = sh.fragmentShader.replace(at, code); };
      put(DARK_SKY, `${DARK_SKY}\n${DARK_PARS}\nuniform vec4 uTone; uniform int uGazeN; uniform vec4 uGazeA[4]; uniform vec4 uGazeB[4]; uniform vec3 uGazeCol;\nDk nmD; vec3 nmFold; vec3 nmShN; vec2 nmSheen;`);
      put('#include <map_fragment>', /* glsl */ `
        nmD = nmDk( vNmW.xz );
        float nmAA = max( fwidth( nmD.s ), 1e-4 );
        if ( nmD.s < - nmAA ) discard;
        diffuseColor.a = clamp( nmD.s / nmAA + 0.5, 0.0, 1.0 );
        {
          vec2 p = vNmW.xz; const float E = 0.14;
          float h0 = nmDkBody( nmD ), hx = nmDkBody( nmDk( p + vec2( E, 0.0 ) ) ), hz = nmDkBody( nmDk( p + vec2( 0.0, E ) ) );
          nmFold = nmDkFolds( nmD, p );
          vec2 g = vec2( hx - h0, hz - h0 ) / E + nmFold.yz * min( 1.0, 0.25 + nmD.s * 1.1 );
          float gl = length( g ); g *= min( 1.0, 3.5 / max( gl, 1e-4 ) );
          nmShN = normalize( vec3( - g.x, 1.0, - g.y ) );
          nmSheen = - g / ( 1.0 + length( g ) );
          // what lies deep between two folds sees less of everything
          float deep = clamp( 0.72 + nmFold.x * 1.5, 0.34, 1.15 );
          diffuseColor.rgb = vec3( 0.055, 0.0575, 0.062 ) * uTone.x * deep * mix( 1.7, 1.0, smoothstep( 0.0, 5.0, nmD.s ) );
        }`);
      put('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( ( viewMatrix * vec4( nmShN, 0.0 ) ).xyz );');
      put('#include <emissivemap_fragment>', /* glsl */ `
        // the passing gaze: a sheen that slides over the bends of the sheet like a light over a bent clear foil. The line is
        // looked up where the bent surface would mirror it, so it jumps and tears at every ridge.
        for ( int i = 0; i < 4; i ++ ) {
          if ( i >= uGazeN ) break;
          vec2 q = vNmW.xz + nmSheen * 0.5 - uGazeA[ i ].xy; float r = length( q ), a = atan( q.y, q.x ) - uGazeB[ i ].x;
          a = abs( atan( sin( a ), cos( a ) ) );
          float span = 1.0 - smoothstep( uGazeB[ i ].y * 0.35, uGazeB[ i ].y, a ), x = r - uGazeA[ i ].z, w = uGazeA[ i ].w;
          float y2 = x - uGazeB[ i ].w;
          // bright where a bend turns the right way, almost gone in the hollows
          float face = clamp( dot( nmShN, normalize( vec3( q.x / max( r, 0.1 ) * 0.8, 1.0, q.y / max( r, 0.1 ) * 0.8 ) ) ), 0.0, 1.0 ); face *= face; face *= face;
          float band = ( 0.8 * exp( - x * x / ( w * w * 1.7 ) ) + 0.3 * exp( - y2 * y2 / ( w * w * 0.4 ) ) + 0.2 * exp( - abs( x ) / ( w * 7.0 ) ) ) * ( 0.12 + 1.35 * face );
          totalEmissiveRadiance += uGazeCol * ( uGazeB[ i ].z * span * band * smoothstep( 0.0, 0.8, nmD.s ) );
        }`);
      // the light of the home on the folds that face it: over the wall tops it reaches the raised edge far better than the ground
      put('/*NM_MORE_LIGHT*/', /* glsl */ `
        {
          vec2 way = nmD.out2; float dist = max( nmD.hull, 0.0 );
          if ( dist < 9.0 && nmD.hull > -0.5 ) {
            vec3 c = vec3( 0.0 ); vec2 side = vec2( - way.y, way.x );
            for ( int i = - 3; i <= 3; i ++ ) {
              vec2 q = vNmW.xz - way * ( dist + 1.7 ) + side * ( ( float( i ) + nmD.tent * 0.2 ) * ( 0.55 + 0.22 * dist ) );
              vec4 id = texture2D( uRoomId, ( q - uMapRect.xy ) * uMapRect.zw );
              c += uRoomB[ int( id.r * 255.0 + 0.5 ) ].rgb * ( 4.0 - abs( float( i ) ) ) * 0.0625;
            }
            float up = clamp( ( vNmW.y + 0.3 ) * 0.9, 0.12, 1.0 );
            vec3 L = normalize( vec3( - way.x, 0.45, - way.y ) );
            nmL.direction = normalize( ( viewMatrix * vec4( L, 0.0 ) ).xyz );
            nmL.color = c * uTone.y * up / ( 1.0 + dist * dist * 0.1 ) * smoothstep( 9.0, 5.0, dist );
            RE_Direct( nmL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
          }
          // while the lid closes, what light is left in the heart falls on the folds round the last gap
          if ( uDkHold.w > 0.0 ) {
            float in2 = max( 0.0, nmD.hull + ${'10.0'} ); // 0 at the heart
            nmL.direction = normalize( ( viewMatrix * vec4( normalize( vec3( - way.x, 0.5, - way.y ) ), 0.0 ) ).xyz );
            nmL.color = uGenCol * uTone.z * exp( - max( nmD.s, 0.0 ) * 0.55 ) / ( 1.0 + in2 * in2 * 0.05 );
            RE_Direct( nmL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
          }
          // a last trace of light from one side, so that graphite is never a hole: it shows the bends
          float rim = dot( nmShN, normalize( vec3( - 0.6, 0.62, - 0.5 ) ) );
          irradiance += uDkSky * uTone.w * nmDkM * ( 0.15 + 1.5 * max( rim, 0.0 ) * max( rim, 0.0 ) );
        }`);
      // how far the sky is gone counts from the edge of the sheet itself, scallops and all
      sh.fragmentShader = sh.fragmentShader.replace('float nmDkM = nmDkSky( vNmW.xz );', 'float nmDkM = uDkFront.w == 0.0 ? 1.0 : smoothstep( 0.5, 9.0, nmD.s );');
    };
    const key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => `${key}:sheet`;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'sheet'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = true;
    this.mesh.renderOrder = -4; // first: what it hides is never drawn
    this.mesh.customDepthMaterial = new THREE.ShaderMaterial({
      uniforms: all, defines, side: THREE.DoubleSide,
      vertexShader: `${DARK_SKY}\n${DARK_PARS}\n${PLACE}\nvarying float vS; varying vec2 vHighPrecisionZW; void main() { Dk d; vec3 p = nmSheetPlace( position.xz, d ); vS = d.s; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); vHighPrecisionZW = gl_Position.zw; }`,
      fragmentShader: '#include <packing>\nvarying float vS; varying vec2 vHighPrecisionZW; void main() { if ( vS < 0.0 ) discard; gl_FragColor = packDepthToRGBA( 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5 ); }',
    });
    scene.add(this.mesh);

    // ---- the shade under its edge
    this.hem = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'hem', uniforms: all, defines, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      vertexShader: `${DARK_SKY}\n${DARK_PARS}\nuniform vec4 uGrid; uniform float uLift; varying vec2 vP; void main() { vP = uGrid.xy + position.xz * uGrid.zw; gl_Position = projectionMatrix * viewMatrix * vec4( vP.x, ${(GROUND_Y + 0.05).toFixed(3)} + uLift, vP.y, 1.0 ); }`,
      fragmentShader: `${DARK_SKY}\n${DARK_PARS}\nvarying vec2 vP; void main() { Dk d = nmDk( vP ); if ( d.s > 0.4 || d.s < - 4.5 || ( d.hull < 0.0 && uDkHold.w <= 0.0 ) ) discard;
        float H = mix( uDkLip.y, uDkLip.x, d.wf ), k = 0.75 * exp( d.s * 3.4 / ( 0.35 + H * 0.4 ) ) + 0.22 * exp( d.s * 1.2 / ( 0.3 + H * 0.4 ) );
        gl_FragColor = vec4( vec3( 1.0 - clamp( k, 0.0, 0.9 ) ), 1.0 ); }`,
    }));
    this.hem.name = 'hem'; this.hem.frustumCulled = false; this.hem.renderOrder = 1;
    scene.add(this.hem);

    this.makeLumps();
    this.makeHost(all);
  }

  // ---- lumps: monsters caught under the sheet
  makeLumps() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    this.lumpA = new THREE.InstancedBufferAttribute(new Float32Array(64 * 4), 4); this.lumpA.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iL', this.lumpA); g.instanceCount = 0;
    const m = (this.lumpMat = new THREE.ShaderMaterial({
      vertexShader: 'attribute vec4 iL; varying vec2 vQ; varying float vK; void main() { vQ = position.xz; vK = iL.w; gl_Position = projectionMatrix * viewMatrix * vec4( iL.x + position.x * iL.z, 1.0, iL.y + position.z * iL.z, 1.0 ); }',
      fragmentShader: 'varying vec2 vQ; varying float vK; void main() { float r = max( abs( vQ.x ) * 0.9 + abs( vQ.y ) * 0.35, abs( vQ.y ) * 0.95 ); gl_FragColor = vec4( vK * max( 0.0, 1.0 - r * r ), 0.0, 0.0, 1.0 ); }',
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    }));
    this.lumps = new THREE.Mesh(g, m); this.lumps.frustumCulled = false; this.lumps.name = 'lumps';
  }

  // ---- the host: many small bodies that come from all sides, and the eyes on them. Both read the same motion.
  makeHost(all) {
    const N = 900, a = new Float32Array(N * 4), b = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N;
      a[i * 4] = hash2(i, 1, 881) * Math.PI * 2; a[i * 4 + 1] = Math.sqrt(0.02 + 0.98 * u); a[i * 4 + 2] = hash2(i, 2, 881); a[i * 4 + 3] = hash2(i, 3, 881);
      b[i * 4] = hash2(i, 4, 881); b[i * 4 + 1] = hash2(i, 5, 881); b[i * 4 + 2] = hash2(i, 6, 881); b[i * 4 + 3] = hash2(i, 7, 881);
    }
    // where body i stands: it waits in a ring round the hull, then goes for the heart, each in its own time
    const MOTION = /* glsl */ `
      attribute vec4 iA; attribute vec4 iB; uniform vec4 uHost; uniform vec4 uHostAt; // how open the eyes are, how far they have come, time, how far the lid is closed; middle, half size of the hull
      vec3 hostAt() { // x, z and how high the body stands
        vec2 dir = vec2( cos( iA.x ), sin( iA.x ) );
        float rim = min( uHostAt.z / max( abs( dir.x ), 1e-3 ), uHostAt.w / max( abs( dir.y ), 1e-3 ) );
        float go = clamp( uHost.y * 1.55 - iA.y * 0.42 - iA.z * 0.13, 0.0, 1.0 ); go = go * go * ( 3.0 - 2.0 * go );
        float r0 = rim + 1.0 + iA.y * 19.0, r = mix( r0, rim * ( 0.06 + 0.5 * iB.y ), go );
        // they push the edge before them: none gets ahead of it
        r = max( r, rim * max( 0.0, 1.0 - uHost.w * 1.16 ) + 0.5 + 6.5 * iA.w * ( 1.0 - 0.75 * uHost.w ) );
        float w = sin( uHost.z * ( 3.0 + 3.0 * iB.x ) + iA.w * 40.0 ) * 0.02 * sin( go * 3.1416 );
        dir = vec2( cos( iA.x + w + ( iB.z - 0.5 ) * 0.5 * go ), sin( iA.x + w + ( iB.z - 0.5 ) * 0.5 * go ) );
        return vec3( uHostAt.xy + dir * r, 0.35 + 0.4 * iB.w + 0.25 * sin( go * 3.1416 ) );
      }`;
    this.uHost = { uHost: { value: new THREE.Vector4(0, 0, 0, 20) }, uHostAt: { value: new THREE.Vector4() } };
    const inst = (verts, index) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); g.setIndex(index); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = N; return g; };
    this.hostLumps = new THREE.Mesh(inst([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], [0, 2, 1, 0, 3, 2]), new THREE.ShaderMaterial({
      ...{ depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, uniforms: this.uHost,
      vertexShader: `${MOTION} varying vec2 vQ; varying float vK; void main() { vec3 h = hostAt(); vQ = position.xz; vK = h.z * smoothstep( 0.0, 0.06, uHost.y ); float R = 0.6 + 0.5 * iB.w; gl_Position = projectionMatrix * viewMatrix * vec4( h.x + position.x * R, 1.0, h.y + position.z * R, 1.0 ); }`,
      fragmentShader: this.lumpMat.fragmentShader,
    }));
    this.hostLumps.frustumCulled = false; this.hostLumps.name = 'hostLumps';
    // a pair of eyes: two flat lens shapes. Opening is a lid that lifts: from a slit to an almond.
    const eye = [], idx = [];
    for (const s of [-1, 1]) { const o = eye.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) eye.push(x, y, s); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    this.eyes = new THREE.Mesh(inst(eye, idx), new THREE.ShaderMaterial({
      name: 'eyes', defines: { NM_WAY: this.way }, uniforms: { ...all, ...this.uHost, uCamRight: shared.uCamRight, uCamUp: shared.uCamUp, uEye: { value: new THREE.Vector4(1, 1, 1, 1) } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `${DARK_SKY}\n${DARK_PARS}\n${MOTION}
        uniform float uLift; uniform vec3 uCamRight; uniform vec3 uCamUp; varying vec2 vQ; varying float vO; varying float vK;
        void main() {
          vec3 h = hostAt(); Dk d = nmDk( h.xy ); float y = nmDkBody( d ) + nmDkFolds( d, h.xy ).x;
          // each opens in its own moment, blinks once in a while, and is gone where the sheet has not come yet
          float open = clamp( uHost.x * 2.2 - iA.z * 0.9 - iA.w * 0.3, 0.0, 1.0 );
          float bl = fract( uHost.z * ( 0.11 + 0.13 * iB.x ) + iB.y ); open *= 1.0 - smoothstep( 0.03, 0.0, abs( bl - 0.5 ) );
          open *= smoothstep( - 0.3, 0.8, d.s );
          // where they crowd, most of them are behind the others
          open *= 1.0 - smoothstep( 0.25, 0.6, uHost.y - 0.35 * iB.y ) * step( 0.36, iB.z );
          vO = open; vK = 0.1 + 1.0 * iB.x * iB.x * iB.x; vQ = position.xy;
          float S = 0.07 + 0.11 * iB.w * iB.w * iB.w, turn = ( iB.z - 0.5 ) * 1.1, gap = S * 2.1;
          vec2 e = vec2( position.z * gap + position.x * S * 1.25, position.y * S );
          e = vec2( e.x * cos( turn ) - e.y * sin( turn ), e.x * sin( turn ) + e.y * cos( turn ) );
          vec3 P = vec3( h.x, ${GROUND_Y.toFixed(3)} + uLift + y + 0.5, h.y ) + uCamRight * e.x + uCamUp * e.y;
          gl_Position = open < 0.02 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( P, 1.0 );
        }`,
      fragmentShader: `varying vec2 vQ; varying float vO; varying float vK; uniform vec4 uEye;
        void main() { float lid = vO * ( 1.0 - vQ.x * vQ.x ), a = smoothstep( lid, lid * 0.35, abs( vQ.y ) ) * step( 0.001, lid );
          float slit = 1.0 - 0.75 * exp( - vQ.x * vQ.x * 60.0 ); // a narrow pupil
          gl_FragColor = vec4( uEye.rgb * ( a * slit * vK * vO * uEye.w ), 1.0 ); }`,
    }));
    this.eyes.frustumCulled = false; this.eyes.name = 'eyes'; this.eyes.renderOrder = 6; this.eyes.visible = false;
    this.scene.add(this.eyes);
  }

  /** list.dark as the stage says it; half: half the picture in tiles; lift: how far the ground is lowered (an anchored hull) */
  sync(list, half, lift, look) {
    const D = list.dark, on = !!D && D.on;
    DK.uDkOn.value = on ? 1 : 0;
    this.mesh.visible = this.hem.visible = on;
    this.eyes.visible = this.hostLumps.visible = on && D.host.open > 0.001;
    this.lumpA.needsUpdate = true;
    if (!on) { this.lumps.geometry.instanceCount = 0; return; }
    const F = D.front, H = D.hold, O = list.machine.offset;
    DK.uDkFront.value.set(F.x, F.z, F.pos, F.side);
    DK.uDkMid.value.set(D.mid.x, D.mid.z, O.x, O.y);
    DK.uDkHold.value.set(H.ahead, H.beside, H.behind, D.lid);
    DK.uDkLip.value.set(D.wave, D.rear, D.scallop, D.sink);
    DK.uDkDrive.value.set(list.machine.dir.x, list.machine.dir.y, 0, 0);
    this.U.uTone.value.set(look.albedo, look.home * (1 + (list.safe ? 0.4 : 1.5) * D.surge), look.heart, look.trace * (1 + 0.35 * D.lid * (1 - 0.6 * D.sink))); // a little more of the trace while a shape stands under it: one has to see what was lost
    // the grid covers the view and is pinned to the ground
    const w = (half.x + 2.5) * 2, h = (half.y + 3) * 2, sx = w / NX, sz = h / NZ, snap = (v, o, s) => Math.round((v + o) / (2 * s)) * 2 * s - o;
    this.U.uGrid.value.set(snap(list.camera.x - w / 2, O.x, sx), snap(list.camera.y - h / 2, O.y, sz), w, h);
    this.U.uLift.value = lift;
    const A = this.lumpA.array, n = Math.min(64, D.lumps.length);
    for (let i = 0; i < n; i++) { const l = D.lumps[i]; A[i * 4] = l.x; A[i * 4 + 1] = l.y; A[i * 4 + 2] = l.r; A[i * 4 + 3] = l.h; }
    this.lumps.geometry.instanceCount = n;
    this.uHost.uHost.value.set(D.host.open, D.host.close, list.time, D.lid);
    this.uHost.uHostAt.value.set(D.mid.x, D.mid.z, list.map.w / 2, list.map.h / 2);
    const E = this.eyes.material.uniforms.uEye.value; E.set(look.eye.r, look.eye.g, look.eye.b, list.safe ? 0.6 : 1);
  }
  /** What only the "under" picture draws: a scene of its own. */
  addUnder(scene) { for (const o of [this.lumps, this.hostLumps]) { o.layers.set(UNDER); scene.add(o); } }
}
