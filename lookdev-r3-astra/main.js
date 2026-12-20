import {optics} from './optics.js'
import * as T from 'three'
import {chapters,script} from './script.js'
import {createWorld} from './world.js'

const query=new URLSearchParams(location.search)
const names=Object.keys(chapters)
const name=names.includes(query.get('scene'))?query.get('scene'):'night'
const frozen=query.has('t'), breach=query.get('breach')==='1'
const tilt=T.MathUtils.degToRad(query.get('tilt')==='75'?75:90)
const at=script(name,breach,Number(query.get('count')))
const {layout}=at(0)
const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
const {focusX,centerY:cy}=layout
camera.position.set(focusX,-cy-45*Math.cos(tilt),45*Math.sin(tilt))
camera.lookAt(focusX,-cy,0)
const renderer=new T.WebGLRenderer({antialias:false})
renderer.info.autoReset=false
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
const render=optics(renderer)
document.body.append(renderer.domElement)
function resize(){
  const h=Math.max(14.8,22*innerHeight/innerWidth),w=h*innerWidth/innerHeight
  Object.assign(camera,{top:h,bottom:-h,left:-w,right:w})
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(query.get('ss')==='2'?2:1)
  renderer.setSize(innerWidth,innerHeight)
}
addEventListener('resize',()=>{resize();if(frozen)draw(0)})
resize()
const update=createWorld(scene,layout)
function info(){
  const {render,memory,programs}=renderer.info
  let lights=0,shadowLights=0
  scene.traverse(o=>{if(o.isLight){lights++;if(o.castShadow)shadowLights++}})
  return {drawCalls:render.calls,triangles:render.triangles,lights,shadowLights,textures:memory.textures,programs:programs.length}
}
const api=window.__lookdev={renderer,scene,camera,info,ready:false}
const select=s=>document.querySelector(s)
const stats=select('output'),nav=select('nav')
stats.hidden=query.get('fps')!=='1'
function go(options){
  for(const [k,v] of Object.entries(options))v==null?query.delete(k):query.set(k,v)
  location.search=query.toString()
}
select('#next').textContent=chapters[name]+'   ›'
select('#next').onclick=()=>go({scene:names[(names.indexOf(name)+1)%names.length],breach:null})
select('#breach').hidden=name!=='night'
select('#breach').setAttribute('aria-pressed',breach)
select('#breach').onclick=()=>go({breach:breach?null:1})
select('#play').textContent=frozen?'재생':'정지'
select('#play').onclick=()=>go({t:frozen?null:time.toFixed(3)})
nav.classList.toggle('quiet',frozen)
let start,last,frames=0,time=0
function draw(ms){
  start??=ms
  last??=ms
  time=frozen?Math.max(0,Number(query.get('t'))||0):(ms-start)/1000
  update(at(time))
  renderer.info.reset()
  render(scene,camera)
  api.ready=true
  frames++
  if(!stats.hidden&&(ms-last>=500||ms===start)){
    stats.textContent=(frozen?'정지':Math.round(frames*1000/Math.max(1,ms-last))+' fps')+'\n'+
      Object.entries(info()).map(([k,v])=>k+'  '+v).join('\n')
    frames=0
    last=ms
  }
  if(!frozen)requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
