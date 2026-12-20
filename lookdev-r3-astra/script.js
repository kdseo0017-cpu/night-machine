// All coordinates are cell centres. x east, y south, z up. One unit = one cell.
const fortress = [
  '          #####         ',
  'T##########x..#########T',
  '#.b.b.b.b.#...#m.srr.#.#',
  '#.b.b.b.b.#.L.#m.....#s#',
  '#.........#...#......#.#',
  '#...tt....#..x#.....x#.#',
  '#.........#...#......#.#',
  '#########D##D##......#s#',
  '#.......#.....##D#####.#',
  '#.fffff.#...GGG......D.#',
  '#s......D...GGG..##D##.#',
  '#.fffff.#...GGG..#x.x#s#',
  '#.......#........#x..#.#',
  '###########M....########',
  '#xxx..k.ww.#....#......#',
  '#..........#....#.RRRR.#',
  '#..tt......D....D.....s#',
  '#.......xx.#....#x.....#',
  '#.......xx.#.s..#x...xx#',
  'T######################T'
]
const starter = [
  'T#######T','#L......#','#.RRRR..#','#......s#','#s.GGG..#',
  '#..GGG.s#','#..GGG..#','#.......#','T#######T'
]

export const chapters = {day:'낮 습격',night:'밤 습격',dark:'암흑기',small:'시작 갑판',placeA:'설치 가능',placeB:'설치 불가',chase:'밤 추격'}

export function script(name, breach, count) {
  const small=name==='small', chase=name==='chase', preview=name.startsWith('place')
  const leverDown=small||name==='day'||name==='night'
  const light=preview||name==='day'?'day':name==='dark'?'dark':'night'
  const map=(small?starter:fortress).slice()
  const hole=breach&&name==='night'?[23,9]:null
  if(hole)map[9]=map[9].slice(0,-1)+'%'
  const cx=(map[0].length-1)/2,cy=(map.length-1)/2
  const generator=small?[4,5]:[13,10]
  const tracks=(small?[-1.5,9.5]:[-1.5,24.5]).map(x=>({x,start:small?0:1,end:map.length-1}))
  const lines=small?[
    [[4,5],[4,3],[8,3],[8,0]],[[4,3],[0,3],[0,0]],
    [[4,5],[4,8],[8,8]],[[4,8],[0,8]]
  ]:[
    [[13,9],[13,7],[10,7],[10,1],[0,1]],[[13,7],[14,7],[14,1],[23,1]],
    [[12,10],[10,10],[10,13],[11,13],[11,19],[0,19]],
    [[14,10],[16,10],[16,19],[23,19]]
  ]
  const layout={map,light,leverDown,cx,cy,focusX:cx+(small?0:leverDown?3.5:0),
    floors:floors(map,small),tracks,generator,lines,hole}
  const plan=raidPlan(small,chase)
  const entering=hole?2:0
  const extra=count===200&&name==='night'?200-plan.length-entering:small?6:chase?14:13
  const emplacements=[]
  map.forEach((row,y)=>[...row].forEach((k,x)=>{
    if(k==='T'||k==='M')emplacements.push({kind:k,x,y})
  }))
  const steps=small?[[7,3],[7,5],[1,4]]:[[22,3],[22,7],[22,11],[22,16]]
  return t=>{
    const monsters=leverDown||chase?crowd(plan,t,extra,chase,small):[]
    if(hole){
      // Two nearby attackers take the gap. Other groups retain their targets.
      for(const s of [-1,1]){
        const path=Math.min(4,Math.max(0,t-(s<0?0:.55))*2.56)
        const inside=path>=3
        const wait=t-(s<0?0:.55)-4/2.56
        monsters.push({x:25-Math.min(path,3),y:9+s*Math.max(0,path-3),stride:Math.sin(t*12+s),
          a:inside?s*Math.PI/2:Math.PI,state:wait>=0?'strike':'walk',push:0,
          hit:wait>=.3?pulse(wait-.3,.86,.19):0})
      }
    }
    for(const m of monsters)m.z=m.x<=map[0].length-.5&&m.y<map.length-.5?.105:tracks.some(({x,start,end})=>Math.abs(x-m.x)<=1&&m.y>=start-.5&&m.y<=end+.5)?.36:-.398
    const crew=monsters.length?steps.map(([x,y],i)=>({
      x,y,z:.54,job:'defend',a:x===1?Math.PI:0,
      flash:x===1?0:pulse(t-12+[.026,.21,.003,.05][i],.58+i*.023,.103),
    })):[]
    const guns=emplacements.map(({kind,x,y})=>{
      const fire=x>cx&&leverDown
      const track=fire?monsters.filter(m=>m.state==='walk'&&Math.abs(m.y-y)<=5&&m.x>x).sort((a,b)=>a.x-b.x)[0]:null
      const a=kind==='M'?-.18:track?Math.atan2(track.y-y,track.x-x):x===0?Math.PI:0
      return {kind,x,y,a,active:leverDown,beam:fire,flash:fire?pulse(t-12+(y<cy?.018:.051),.41,.1):0}
    })
    const mortar=leverDown&&!small?{from:[11,13],to:[26,10],age:((t+ .115)%3)}:null
    return {layout,t,travel:leverDown?0:t*1.5,monsters,crew,guns,mortar,
      pulse:1+.125*Math.sin(t*4.8)+.035*Math.sin(t*10)}
  }
}

function floors(map,small){
  return map.map((row,y)=>[...row].map((_,x)=>{
    if(!small){
      if(x<10&&y<7)return ['wood',0xae774a]
      if(x>=15&&x<=20&&y<8)return ['plate',0x8cb5c6]
      if(x<8&&y>7&&y<13)return ['plate',0x747951]
      if(x<11&&y>13)return ['plate',0x90694c]
      if(x>16&&y>13)return ['plate',0x746757]
    }
    if(map[y][x]==='G')return ['plate',0xb16b38]
    return ['plate',0x746e65]
  }))
}
function raidPlan(small,chase){
  const group=[],occupied=new Set()
  function pack(x,y,south,limit){
    let n=0
    for(let depth=0;depth<=2;depth++)for(const j of [0,1,-1,2,-2]){
      if(Math.abs(j)>depth||n>=limit)continue
      const u=x+(south?j:depth),v=y+(south?depth:j)
      if(occupied.has(u+','+v))continue
      occupied.add(u+','+v)
      group.push({x:u,y:v,south,depth,arrival:.58+((y+x)*.137)%1.12+depth*.45+n*.037})
      n++
    }
  }
  if(small){
    pack(9,3,false,7)
    pack(9,6,false,6)
  }else{
    for(const [y,n] of [[3,7],[7,6],[11,8],[16,6],[19,4]])pack(24,y,false,n)
    pack(23,20,true,4)
    if(chase)for(const x of [4,9,15,19])pack(x,20,true,7)
  }
  return group
}

const fract=x=>x-Math.floor(x)
const pulse=(t,period,width)=>Math.max(0,1-fract(t/period)*period/width)
function crowd(plan,t,extra,chase,small){
  const members=plan.map(({x,y,south,arrival,depth},i)=>{
    const before=Math.max(0,arrival-t)
    const hit=depth===0&&t>=arrival+.3?pulse(t-arrival-.3,.86,.21):0
    const stride=Math.sin(t*13+i*2.13)
    const offset=before*2.7
    const push=before>0?0:depth?.076*Math.sin(t*6.7+i):-.103*hit
    return {x:x+(south?0:offset),y:y+(south?offset:0),a:(south?-Math.PI/2:Math.PI)+Math.sin(i*9)*depth*.19,
      state:before?'walk':depth?'push':'strike',stride,hit,push}
  })
  for(let i=0;i<extra;i++){
    const lane=i%21,rank=Math.floor(i/21),n=Math.ceil((extra-lane)/21)
    const offset=fract(.013+lane*.618+Math.sin(lane*93.8)*.373+rank/n-(t-12)*(chase?.53:.198))
    const stride=Math.sin(t*14+lane*1.3+rank*2.5)
    const drift=.222*Math.sin(i*147.77+t*2.3)
    const stagger=n>1?.249*Math.sin(rank*28.13+lane*6.33+t*1.4):0
    const y=small?lane:((lane*8+4)%21)
    members.push({x:chase?y+1:(small?12:27)+offset*(n>1?13:10)+stagger+Math.max(0,2.96-t)*2.7,
      y:chase?23+offset*2.8:y+drift,a:(chase?-Math.PI/2:Math.PI)+drift*1.24,state:'walk',stride,hit:0,push:0})
  }
  return members
}
