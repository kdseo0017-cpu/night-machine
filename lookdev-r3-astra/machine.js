import * as T from 'three'
import {random} from './surfaces.js'
import {furnish} from './rooms.js'

const gunmetal=0x403d39,steel=0x97938b,black=0x1f1c1c,brass=0xbc8444
const tau=Math.PI*2
export const hot=(c,power)=>new T.Color(c).multiplyScalar(power)
export const wallTop=.84
export function hazard(b,x,y,z,width,angle=0){
  b.local(x,y,z,angle,()=>{
    b.put('box','iron',black,0,0,0,width,.146,.025)
    for(let i=.11;i<width-.05;i+=.21)b.put('box','iron',0xe8ac47,i-width/2,0,.017,.103,.144,.016,.55)
  })
}
function block(b,x,y,k,r){
  const shade=new T.Color(0xa29e97).multiplyScalar(.74+.43*r())
  b.put('box','iron',0x353332,x,y,.32,1,1,.86)
  b.put('bevel','wall',shade,x,y,.66,.963,.965,.36,Math.floor(r()*4)*Math.PI/2)
  if(k==='T'||k==='M')return
  const v=r()
  if(v<.26){
    const sign=r()<.5?1:-1
    b.put('box','iron',0x605d59,x,y+.37*sign,.847,.76,.11,.026)
    for(const a of [-1,1])b.put('pipe','iron',steel,x+a*.31,y+.37*sign,.868,.068,.068,.023)
  }else if(v<.25)hazard(b,x,y+.27,.852,.69)
}
function door(b,x,y,vertical){
  b.local(x,y,0,vertical?Math.PI/2:0,()=>{
    b.put('box','iron',black,0,0,.31,1,.83,.63)
    for(const side of [-1,1]){
      b.put('bevel','prop',0x91623e,side*.211,0,.58,.39,.66,.21)
      b.put('box','iron',steel,side*.44,0,.4,.12,.93,.75)
      b.put('box','iron',0x483425,side*.23,0,.69,.064,.61,.03)
    }
    hazard(b,0,.31,.705,.74)
  })
}

function generator(b,x,y){
  b.local(x,y,0,0,()=>{
    b.put('drum','iron',0x562f21,0,0,.19,2.96,2.96,.38)
    for(const s of [-1,1]){
      for(const v of [-.24,.24]){
        b.line('iron',0xb97249,s*1.1,v,.58,s*1.76,v,.58,.148)
        b.line('iron',0xcd855a,s*1.76,v,.58,s*1.76,v,.06,.148)
        b.line('iron',steel,s*1.56,v,.58,s*1.68,v,.58,.19)
      }
    }
    b.put('drum','iron',black,0,0,.39,2.83,2.83,.44)
    for(let i=0;i<8;i++)b.local(0,0,0,i*tau/8,()=>{
      const d=i%2?1.39:1.19
      b.put('bevel','iron',0x6b4531,d,0,.48,.55,.659,.54)
      for(const j of [-1,1]){
        b.line('iron',0xd78c59,.78,j*.16,.807,d+.22,j*.16,.807,.28)
        b.line('iron',gunmetal,d+.14,j*.16,.81,d+.25,j*.16,.81,.293)
        b.put('pipe','iron',steel,d+.16,j*.16,.943,.089,.089,.07)
      }
      b.put('box','iron',brass,d-.08,0,.935,.086,.59,.108)
    })
    for(const [z,d,c] of [[.64,2.22,0x604032],[.76,2.03,0xb7683a],[.88,1.76,gunmetal],[.95,1.55,0xe39955],[1,1.36,0x71301d]])
      b.put('drum','iron',c,0,0,z,d,d,.22)
    for(let i=0;i<16;i++)
      b.put('pipe','iron',i%2?0xe4b571:steel,.91*Math.cos(i*tau/16),.91*Math.sin(i*tau/16),.91,.108,.108,.142)
    for(let i=-2;i<=2;i++)b.put('box','iron',0x43211b,i*.237,0,1.185,.105,Math.sqrt(1.6-(i*.474)**2),.092)
  })
}
function lever(b,x,y,down){
  b.local(x,y,0,0,()=>{
    b.put('bevel','iron',black,0,0,.14,1.45,1.4,.28)
    for(const sign of [-1,1])hazard(b,sign*.61,0,.31,1.2,Math.PI/2)
    for(const [d,z,c] of [[1.12,.28,brass],[.97,.39,gunmetal],[.64,.46,steel],[.48,.55,black]])
      b.put('drum','iron',c,0,0,z,d,d,.15)
    const y1=down?.68:-.79,z=down?.83:1.32
    b.line('iron',0xe1d1bd,0,0,.61,.31,y1,z,.147)
    b.line('iron',black,.26,y1*.84,z-.045,.31,y1,z,.19)
    b.put('ball','fur',0xed4632,.31,y1,z,.31,.31,.31)
  })
}

function conduit(b,{map,leverDown,lines}){
  for(const path of lines){
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1],[X,Y]=path[i]
      const d=Math.hypot(X-x,Y-y),a=Math.atan2(Y-y,X-x),n=Math.ceil(d*2)
      for(let j=0;j<n;j++){
        const t=(j+.5)/n,u=x+(X-x)*t,v=y+(Y-y)*t
        const cell=map[Math.round(v)]?.[Math.round(u)]
        const top='#TM'.includes(cell)?wallTop:cell==='D'?.79:.012
        b.local(u,v,top,a,()=>{
          b.put('box','iron',0x211b19,0,0,.012,d/n+.03,.21,.043)
          for(const side of [-1,1])b.put('box','iron',0x826449,0,side*.092,.042,d/n+.02,.037,.052)
          b.put('box',leverDown?'ember':'iron',leverDown?hot(0xff812e,1.01):0x473329,0,0,.04,d/n+.01,.057,.026)
          if(leverDown)b.put('quad','halo',hot(0xff761d,.056),0,0,.11,.85,.54,1)
          if(j%2===0)b.put('box','iron',steel,0,0,.073,.076,.207,.032)
        })
      }
    }
  }
}

export function hull(b,layout){
  const rand=random(123)
  const {map,leverDown}=layout
  map.forEach((row,y)=>[...row].forEach((k,x)=>{
    if(k===' ')return
    if('#TM'.includes(k))return block(b,x,y,k,rand)
    if(k==='D')return door(b,x,y,'#M'.includes(map[y-1]?.[x]))
    if(k==='%'){
      b.put('box','iron',0x333139,x,y,-.12,1,1,.24)
      for(let i=0;i<37;i++){
        const a=rand()*tau,d=rand()*.81,r=.12+rand()*.32
        b.put('rock','wall',rand()<.5?0xada59c:0x8b8280,x+Math.cos(a)*d,y+Math.sin(a)*d,.08+rand()*.192,r,r*.72,r*.71,a)
      }
      for(const s of [-1,1])b.line('iron',steel,x-.27,y+s*.6,.6,x+.23,y+s*.34,.18,.073)
      return
    }
    const [stock,c]=layout.floors[y][x]
    b.put('box',stock,new T.Color(c).multiplyScalar(.86+.24*rand()),x,y,-.14,.997,.997,.28)
    if(k==='G'&&row[x-1]==='G'&&row[x+1]==='G'&&map[y-1]?.[x]==='G'&&map[y+1]?.[x]==='G')generator(b,x,y)
    if(k==='L')lever(b,x,y,leverDown)
    if(k==='s'){
      b.put('bevel','iron',0x272928,x,y,.24,.96,.96,.48)
      for(let j=-2;j<=2;j++)b.put('box','iron',steel,x,y+j*.145,.49,.81,.096,.047)
      hazard(b,x,y+.374,.523,.82)
    }
    furnish(b,k,x,y,layout,rand)
  }))
  conduit(b,layout)
  for(const {x,start,end} of layout.tracks){
    const y=(end+start)/2,d=end-start+1
    b.put('bevel','iron',black,x,y,-.16,1.89,d,.62)
    for(const s of [-.87,-.56,0,.56,.87])b.put('box','iron',0x514f4b,x+s,y,.17,.09,d,.07)
  }
}
export function tracks(b,{layout,travel}){
  for(const {x,start,end} of layout.tracks){
    const d=end-start+1,n=d*2
    for(let i=0;i<n;i++){
      const v=(i*.5+travel)%d,y=start-.5+v,z=.21-.24*Math.max(0,1-Math.min(v,d-v)*1.6)**2
      b.put('bevel','iron',0x524d4b,x,y,z,1.76,.435,.233)
      b.put('box','iron',0xb3aba2,x,y-.091,z+.134,1.51,.071,.065)
      for(const s of [-1,1]){
        b.put('box','iron',0x7f7d73,x+s*.65,y,z+.115,.24,.41,.084)
        b.put('box','iron',0x282423,x+s*.65,y,z+.171,.112,.12,.042)
      }
    }
  }
}

export function fittings(b,{bulbs,leverDown,vents,cy,headlights}){
  for(const [x,y,tone] of bulbs){
    b.put('bevel','iron',black,x,y,.328,.47,.446,.644)
    b.put('drum','iron',0x9e6c37,x,y,.636,.34,.34,.27)
    for(const side of [-1,1])b.put('box','iron',steel,x+side*.146,y,.74,.041,.129,.36)
    b.put('drum','iron',brass,x,y,.826,.28,.28,.098)
    b.put('ball',leverDown?'iron':'ember',leverDown?steel:hot(tone,10),x,y,.906,.164,.164,.185)
    if(!leverDown)b.put('quad','halo',hot(tone,.75),x,y,1.15,1.97,1.97,1)
  }
  for(const x of vents){
    b.put('bevel','iron',gunmetal,x,cy*2+.332,.05,1.31,.75,.61)
    for(let i=-2;i<=2;i++)b.line('iron',i%2?0x524231:steel,x+i*.199,cy*2+.453,.36,x+i*.199,cy*2+.862,.34,.174)
  }
  for(const x of headlights){
    b.put('bevel','iron',black,x,.78,.848,.79,.564,.38)
    b.put('box','ember',hot(0xffecbf,5),x,.516,.965,.43,.117,.18)
    b.put('quad','halo',hot(0xffdd8c,2.1),x,.48,1.22,1.78,1.78,1)
    b.put('quad','beam',hot(0xffdf98,.286),x,-1.432,1.116,3.87,2.75,1,-Math.PI/2)
  }
}
