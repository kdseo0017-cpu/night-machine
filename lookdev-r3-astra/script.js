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
  if(breach&&name==='night')map[9]=map[9].slice(0,-1)+'%'
  const cx=(map[0].length-1)/2,cy=(map.length-1)/2
  const layout={map,light,leverDown,cx,cy,focusX:cx+(small?0:leverDown?3.5:0)}
  return t=>({layout,t,travel:leverDown?0:t*1.5,monsters:[],crew:[],guns:[]})
}
