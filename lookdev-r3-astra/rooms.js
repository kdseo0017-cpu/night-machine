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
    if(k==='b'){
      for(const u of [-.29,.29]){
        box(0xa88a5e,u,.811,.607,.053,1.03,.021)
        for(const v of [-.42,1.423])box(0xd8ab76,u,v,.702,.106,.105,.12,'pipe')
      }
      box(0xbda377,0,1.079,.61,.83,.062,.023)
      box(0x624630,0,1.198,.61,.83,.04,.023)
    }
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
    box(0x867b6f,0,0,.89,.887,.98,.18,'bevel')
    for(const s of [-1,1]){
      box(steel,s*.361,0,.969,.041,.873,.029)
      box(0xc4ad86,-.32,s*.356,1,.117,.066,.069)
    }
    box(dark,0,.332,.989,.426,.058,.027)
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
    for(const v of [-.31,.31])for(const u of [-.267,.267])box(0xb79f7a,u,v,.731,.135,.086,.042)
    box(0xd7bc85,0,-.18,.69,.246,.136,.035)
  }
  if(k==='t'){
    box(0x714224,0,0,.31,1,.94,.51,'bevel')
    for(let i=-1;i<=1;i++)box(0xb27b48,0,i*.287,.594,1,.266,.12)
    box(linen,0,.09,.68,.435,.435,.084,'drum')
    box(steel,-.313,.098,.693,.038,.387,.037)
    for(let j=0;j<3;j++)box(j===1?0xe7c26d:0x6d932b,.088*Math.sin(j*2),.09+.103*Math.cos(j*2),.772,.093,.09,.063,'knot')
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
      b.put('drum',layout.leverDown?'prop':'ember',layout.leverDown?0x6f3721:0xbc5420,x,y,.95,.525,.525,.05)
      for(let i=0;i<5;i++)box(i%2?0x69943e:0xe69234,.134*Math.sin(i*5),.132*Math.cos(i*5),.999,.125,.12,.054,'knot')
      box(steel,.36,.12,.94,.26,.078,.06)
    }else{
      box(dark,0,-.08,.65,.84,.6,.12)
      box(k==='r'?0x257b9c:0x514640,0,-.08,.729,.76,.5,.05)
      for(let i=0;i<4;i++)box(k==='r'?0x7bdbeb:steel,rand()*.126-.14,i*.107-.25,.769,.14+rand()*.39,.04,.03)
      if(k==='r'&&!layout.leverDown)b.put('box','ember',0x318ea4,x,y-.08,.757,.73,.43,.022)
      if(k==='w'){
        b.line('iron',steel,x-.19,y+.262,.84,x+.186,y-.187,.84,.066)
        b.put('bevel','iron',0xb3a683,x+.186,y-.187,.842,.29,.12,.125,.77)
      }
      box(linen,0,.31,.676,.54,.14,.05)
    }
  }
}

// Small fixtures bolted to the perimeter or let into the floor.
export function trim(b,{decor,leverDown}){
  for(const {x,y,a,kind} of decor)b.local(x,y,0,a,()=>{
    const panel=(c,u,v,z,w,d,h,shape='box')=>b.put(shape,'prop',c,u,v,z,w,d,h)
    if(kind==='shelf'){
      panel(dark,0,0,.27,1.68,.424,.52,'bevel')
      panel(oak,0,0,.54,1.61,.4,.096)
      for(let j=0;j<8;j++){
        const c=[0x998469,0xac5839,0x525c4d,0x797d63][j%4]
        if(j<5){
          panel(c,j*.147-.69,0,.66,.13,.317,.12)
          panel(linen,j*.147-.69,.086,.724,.082,.047,.023)
        }else{
          panel(c,j*.234-.96,0,.672,.189,.189,.27,'pipe')
          panel(steel,j*.234-.96,0,.826,.119,.119,.065,'pipe')
        }
      }
    }else if(kind==='vent'){
      panel(0x947a60,0,0,.027,.88,.85,.051,'bevel')
      panel(0x302720,0,0,.051,.748,.72,.031)
      for(let i=-3;i<=3;i++)panel(steel,0,i*.094,.075,.71,.039,.044)
      for(const s of [-1,1])panel(dark,s*.278,0,.096,.037,.71,.028)
    }else if(kind==='pipes'){
      for(let i=0;i<3;i++){
        const v=i*.108
        b.line('iron',i===1?0x8e4d30:0x9e8263,-1.42,v,.36,1.42,v,.36,.106)
      }
      for(const u of [-1.31,-.49,.49,1.31])panel(steel,u,.108,.42,.094,.351,.075)
    }else if(kind==='console'){
      panel(0x50616b,0,0,.35,.63,1.48,.67,'bevel')
      panel(0x232830,0,0,.7,.546,1.334,.11)
      for(let i=0;i<3;i++){
        panel(steel,0,-.436+i*.4,.766,.45,.334,.021)
        b.put('box',leverDown?'prop':'ember',leverDown?0x264552:0x52bcd2,0,-.436+i*.4,.784,.374,.26,.023)
        panel(dark,.133,-.432+i*.4,.794,.027,.251,.025)
      }
    }else if(kind==='stripe'){
      hazard(b,0,0,.023,1.61)
    }
  })
}
