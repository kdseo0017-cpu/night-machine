import * as T from 'three'
import {Batch} from './batch.js'

export function createWorld(scene,layout){
  const {map,light,cx,cy}=layout
  const materials={iron:new T.MeshStandardMaterial({metalness:.2,roughness:.7})}
  const deck=new Batch(scene,materials,'deck')
  const motion=new Batch(scene,materials,'motion')
  scene.add(new T.HemisphereLight(0xb9cdee,0x433832,light==='day'?1:.2))
  const sun=new T.DirectionalLight(0xffeed0,light==='day'?2:.2)
  sun.position.set(-10,6,13)
  scene.add(sun)
  map.forEach((row,y)=>[...row].forEach((k,x)=>{
    if(k===' ')return
    if('#TDM'.includes(k))deck.put('bevel','iron',0x89827d,x,y,.4,.965,.965,.8)
    else deck.put('box','iron',0x594840,x,y,-.1,.98,.98,.2)
  }))
  deck.upload()
  return function update({t}){
    motion.reset()
    motion.put('drum','iron',0xd58440,cx,cy,.6,2,2,1,t)
    motion.upload()
  }
}
