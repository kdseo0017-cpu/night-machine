import {hazard} from './machine.js'
const steel=0x928f84,oak=0x895936,dark=0x392e25,linen=0xf3dbb7
export function furnish(b,k,x,y,layout,rand){
  const {map}=layout
  const box=(c,u,v,z,w,d,h,shape='box')=>b.put(shape,'prop',c,x+u,y+v,z,w,d,h)
  if((k==='b'||k==='m')&&map[y-1][x]!==k){
    box(dark,0,.5,.21,.95,1.98,.42,'bevel')
    box(linen,0,.49,.41,.81,1.88,.19,'bevel')
    box(0xffefda,0,-.15,.55,.67,.41,.19,'bevel')
    box(k==='m'?0x71a6bd:[0xaf5e45,0x928651,0x777960,0x9b6140][x/2-1],0,.8,.51,.84,1.24,.18,'bevel')
    box(linen,0,.28,.61,.84,.14,.055,'bevel')
    if(k==='m'){
      box(0xb43829,0,.8,.61,.37,.098,.04)
      box(0xb43829,0,.8,.613,.098,.37,.04)
    }
    for(const v of [-.43,1.43])box(steel,0,v,.59,.96,.096,.13)
  }
  if(k==='f'){
    box(0x534028,0,0,.21,1,.91,.42)
    for(const v of [-.394,.394])box(steel,0,v,.45,1,.073,.12)
    for(let j=0;j<2;j++){
      const u=j*.49-.25
      for(let i=0;i<7;i++){
        const a=i*2.4+rand()*.56
        b.put('rock','matte',i<4?0x4d852f:0x9db93b,x+u+.144*Math.cos(a),y+.19*Math.sin(a),.55+.015*i,.31,.18,.165,a)
      }
      box(0xc9d85e,u,0,.67,.15,.17,.13,'rock')
    }
  }
  if(k==='R'){
    box(0x382f27,0,0,.45,1,1,.9)
    box(0x988575,0,0,.89,.93,.97,.18,'bevel')
    for(let i=-1;i<=1;i++)box(dark,0,i*.083-.22,.989,.48,.047,.024)
    box(dark,.28,.18,1,.145,.26,.038)
    box(0xe6ac5c,.28,.19,1.03,.08,.16,.045)
    box(linen,-.15,.22,.994,.24,.09,.03)
  }
  if(k==='x'){
    const a=rand()
    box(dark,0,0,.31,.92,.918,.61,'bevel')
    box(a>.65?0x727052:a>.35?oak:0x90563c,0,0,.61,.8,.82,.14,'bevel')
    for(const u of [-.268,.268])box(a>.5?steel:dark,u,0,.68,.084,.88,.064)
    box(0xd7bc85,0,-.18,.69,.246,.136,.035)
  }
  if(k==='t'){
    box(0x714224,0,0,.31,1,.94,.51,'bevel')
    for(let i=-1;i<=1;i++)box(0xb27b48,0,i*.287,.594,1,.266,.12)
    box(linen,0,.09,.68,.435,.435,.084,'drum')
    box(0xb8662e,0,.09,.734,.294,.294,.066,'rock')
    box(steel,.31,-.198,.741,.181,.181,.198,'pipe')
    box(dark,.31,-.198,.84,.13,.13,.022,'pipe')
  }
  if(k==='r'||k==='w'||k==='k'){
    box(k==='r'?0x83aeb8:oak,0,0,.31,.98,.92,.62,'bevel')
    if(k==='k'){
      box(0x403831,0,0,.65,.93,.88,.11)
      box(steel,0,0,.77,.72,.72,.29,'drum')
      box(dark,0,0,.921,.61,.61,.06,'drum')
      box(0xa95027,0,0,.95,.525,.525,.05,'drum')
      box(steel,.36,.12,.94,.26,.078,.06)
    }else{
      box(dark,0,-.08,.65,.84,.6,.12)
      box(k==='r'?0x257b9c:0x514640,0,-.08,.729,.76,.5,.05)
      for(let i=0;i<4;i++)box(k==='r'?0x7bdbeb:steel,rand()*.126-.14,i*.107-.25,.769,.14+rand()*.39,.04,.03)
      box(linen,0,.31,.676,.54,.14,.05)
    }
  }
}
