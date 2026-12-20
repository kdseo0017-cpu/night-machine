import * as T from '../node_modules/three/build/three.module.js'
export function render(ctx,{ox,oy}){
 const camera=new T.OrthographicCamera(-ox,1920-ox,oy,oy-1080,1,2000)
 camera.position.z=1000
}
