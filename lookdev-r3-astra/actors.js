import {hot} from './machine.js'

export function otter(b,{x,y,z,a,job,flash=0,stride=0}){
  const armed=job==='defend',coat=armed?0x526058:0x417c80
  const pelt=0xb06b3f,chin=0xffd699
  b.local(x,y,z,a,()=>{
    function oval(c,u,v,h,w,d,r,rot=0){
      b.put('ball','fur',c,u,v,h,w,d,r,rot)
    }
    b.line('fur',0x77452b,-.15,0,.21,-.55,.084,.08,.234,'claw')
    for(const s of [-1,1]){
      oval(0x573422,-.12,s*.224,.09,.31,.22,.18,s*.1)
      oval(coat,-.125,s*.258,.33,.384,.21,.325)
      oval(armed?0x65533c:chin,.175+stride*.036,s*.256,.35,.172,.146,.153)
    }
    oval(coat,-.163,0,.384,.578,.667,.517)
    if(armed){
      b.put('bevel','iron',0x665945,-.329,0,.481,.2,.522,.32)
      for(const s of [-1,1])b.put('box','iron',0xaf9167,-.335,s*.116,.644,.21,.062,.036)
    }else oval(0xd49142,-.283,0,.515,.198,.581,.255)
    if(!armed){
      const bob=.06*stride
      if(job==='water'){
        b.put('drum','iron',0x8eaaa9,.511,.21,.42+bob,.305,.305,.34)
        b.line('iron',0x90aab2,.51,.21,.47+bob,.896,.23,.61+bob,.079)
        for(let i=-1;i<2;i++)
          b.line('fur',0x91d9ef,.896,.23,.61+bob,1.12,.21+i*.103,.51,.022)
      }else{
        const reach=job==='eat'?.48-.14*stride:.62+.08*stride
        const h=job==='cook'?.97:.774
        b.line('fur',0xd4a371,.135,.249,.37,reach,.228,h,.115)
        oval(chin,reach,.228,h,.14,.13,.15)
        if(job!=='research')b.line('iron',0xe8d4a8,reach,.228,h,reach+.27,.129+stride*.11,h+.046,.044)
      }
    }
    const nod=armed?0:.035*stride
    oval(pelt,.087+nod,0,.604,.582,.598,.532)
    for(const s of [-1,1]){
      oval(0x653a23,-.058,s*.27,.749,.193,.186,.162)
      oval(0xe29a63,-.04,s*.265,.813,.107,.118,.079)
      oval(chin,.312+nod,s*.075,.699,.265,.234,.241)
      oval(0x231617,.249+nod,s*.161,.797,.094,.095,.11)
      oval(0xfff4d1,.265+nod,s*.164,.85,.029,.026,.024)
      for(let i=0;i<2;i++)
        b.line('fur',chin,.365+nod,s*.121,.69,.424+nod,s*(.22+i*.048),.72,.013)
    }
    oval(0x231816,.409+nod,0,.782,.113,.126,.092)
    if(armed){
      oval(0x232928,-.081,0,.77,.494,.706,.263)
      oval(0x808770,-.099,0,.823,.458,.636,.279)
      b.put('box','iron',0xc5b688,-.073,0,.96,.077,.28,.032)
      const recoil=flash*.08
      b.put('bevel','iron',0x302d27,.423-recoil,.234,.528,.72,.142,.15)
      b.line('iron',0xbdb9a8,.54-recoil,.234,.534,.867-recoil,.234,.534,.092)
      b.put('box','iron',0x242322,.818-recoil,.234,.54,.129,.138,.124)
      muzzle(b,.868-recoil,.234,.54,flash)
    }
  })
}

export function crawler(b,{x,y,z,a,stride,push,hit}){
  const ink=0x171a21,ridge=0x514953
  b.local(x-push*Math.cos(a),y-push*Math.sin(a),z,a+stride*.048,()=>{
    const lift=.21+stride*.024+hit*.054
    if(hit>.12){
      for(let i=0;i<3;i++){
        const k=i-1
        b.line('ember',hot(0xffb248,hit*2),.42,.031*k,.54,.38-.14*(1-hit),k*.167,.58,.032,'claw')
      }
    }
    for(const side of [-1,1]){
      for(let j=-1;j<=1;j++){
        const step=stride*.049*(j===0?1:-1)*side
        const u=j*.196+step,v=side*(j===0?.318:.268)
        b.line('shell',ridge,j*.11,side*.096,lift,u,v,lift+.054,.105,'claw')
        b.line('shell',ink,u,v,lift+.054,u+j*.109-.036,v*1.39,.025,.106,'claw')
      }
      b.line('shell',0x756155,.204,side*.124,lift,.389,side*.083,lift-.053,.082,'claw')
    }
    b.put('rock','shell',ink,-.097,0,lift,.51,.396,.32)
    b.put('rock','shell',0x40343b,.14,0,lift+.038,.316,.367,.275)
    for(const side of [-1,1]){
      b.put('knot','shell',ridge,-.138,side*.092,lift+.116,.385,.14,.151,-side*.18)
      b.put('knot','ember',hot(0xffc785,2.1),.241,side*.09,lift+.138,.061,.065,.059)
    }
  })
}

function muzzle(b,x,y,z,p){
  if(p<=0)return
  const c=hot(0xffae40,p*8),white=hot(0xffe8ab,p*12)
  for(let i=-2;i<=2;i++){
    const r=i===0?1.1:.54-.08*Math.abs(i)
    b.line('ember',i===0?white:c,x,y,z,x+r*p,y+i*.137*p,z+.013,.088*p,'claw')
  }
  b.put('ball','ember',white,x,y,z,.29*p,.19*p,.142*p)
  b.put('quad','halo',hot(0xff8e2c,p*1.8),x+.1,y,z+.22,1.65,1.65,1)
  b.line('ember',c,x+.73,y,z,x+1.3+.8*p,y,z,.022)
}
export function gun(b,{x,y,a,kind,active,flash,preview=false}){
  b.local(x,y,preview?0:.844,a,()=>{
    const mortar=kind==='M'
    b.put('drum','iron',0x282326,0,0,.06,.988,.988,.121)
    b.put('drum','iron',0xbe925e,0,0,.13,.886,.886,.075)
    b.put('drum','iron',0x575557,0,0,.213,.778,.778,.149)
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4
      b.put('pipe','iron',0xb8b8ac,.33*Math.cos(angle),.33*Math.sin(angle),.309,.073,.073,.081)
    }
    for(const s of [-1,1]){
      b.put('bevel','iron',0x8d867b,-.067,s*.225,.356,.406,.162,.236)
      b.put('box',active?'ember':'iron',active?hot(0xff852b,1.25):0x302a28,-.073,s*.235,.48,.163,.045,.038)
    }
    if(mortar){
      for(const [r,c,t] of [[.36,0x242a2e,1],[.397,0xbd9158,.983],[.29,0x201d19,1.04]]){
        b.line('iron',c,-.23+.46*t-.077,0,.36+.57*t-.11,-.23+.46*t,0,.36+.57*t,r,'drum')
      }
      b.line('iron',0x89827c,-.23,0,.36,.114,0,.78,.341)
    }else{
      const l=.493-.073*flash
      b.put('bevel','iron',0x333937,-.15,0,.414,.467,.373,.261)
      for(const s of [-1,1]){
        b.line('iron',0xb5aaa1,-.14,s*.089,.496,l,s*.089,.496,.132)
        b.line('iron',0x484345,l-.122,s*.089,.496,l,s*.089,.496,.154)
      }
      if(active)b.put('ball','ember',hot(0xffcd73,1.87),.272,0,.573,.11,.117,.12)
      muzzle(b,l,0,.5,flash)
    }
  })
}
