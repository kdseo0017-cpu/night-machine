import * as T from 'three'
import { gun } from './actors.js'
import { hot } from './parts.js'

// A single instanced overlay made of cells. Edge distances fade only on the visible side.
export function preview(scene, b, { x, y, allowed, cells }) {
  const visible = new Set(cells.filter((c) => c.visible).map((c) => c.x + ',' + c.y))
  const geom = new T.PlaneGeometry()
  const edges = [],
    corners = [],
    hatched = []
  for (const c of cells) {
    const outside = (i, j) => (visible.has(c.x + i + ',' + (c.y + j)) ? 0 : 1)
    edges.push(outside(-1, 0), outside(1, 0), outside(0, 1), outside(0, -1))
    corners.push(outside(-1, 1), outside(1, 1), outside(-1, -1), outside(1, -1))
    hatched.push(c.visible ? 0 : 1)
  }
  geom.setAttribute('edges', new T.InstancedBufferAttribute(new Float32Array(edges), 4))
  geom.setAttribute('corners', new T.InstancedBufferAttribute(new Float32Array(corners), 4))
  geom.setAttribute('hiddenCell', new T.InstancedBufferAttribute(new Float32Array(hatched), 1))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      attribute vec4 edges,corners;
      attribute float hiddenCell;
      varying vec4 sides,diag;
      varying float hatch;
      varying vec2 p;
      void main(){
        sides=edges;diag=corners;p=uv;hatch=hiddenCell;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec4 sides,diag;
      varying float hatch;
      varying vec2 p;
      void main(){
        if(hatch>.5){
          float stripe=abs(fract((p.x-p.y)*4.)-.5);
          gl_FragColor=vec4(.65,.65,.63,.211*(1.-smoothstep(.046,.125,stripe)));
        }else{
          vec4 v=vec4(p.x,1.-p.x,p.y,1.-p.y);
          vec4 corners=vec4(length(v.xz),length(v.yz),length(v.xw),length(v.yw));
          vec4 d=min(v+1.-sides,corners+1.-diag);
          float dist=min(min(d.x,d.y),min(d.z,d.w));
          float edge=1.-smoothstep(.026,.066,dist);
          float fade=pow(max(0.,1.-dist),3.);
          gl_FragColor=vec4(vec3(1.18),.023+.73*edge+.212*fade);
        }
      }`,
  })
  const overlay = new T.InstancedMesh(geom, mat, cells.length)
  overlay.renderOrder = 10
  cells.forEach((c, i) => overlay.setMatrixAt(i, new T.Matrix4().makeTranslation(c.x, -c.y, 1.8)))
  scene.add(overlay)
  const z = allowed ? 0.859 : 0.076
  b.put('box', 'ember', hot(allowed ? 0x25f675 : 0xff3031, 1.04), x, y, z, 0.994, 0.994, 0.045)
  b.local(
    x,
    y,
    z + 0.032,
    0,
    () => {
      gun(b, { x: 0, y: 0, kind: 'T', a: 0, active: false, flash: 0, preview: true })
    },
    0.755,
  )
}
