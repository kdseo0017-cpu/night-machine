// Build a local viewer containing only the generated stills. The private image
// is chosen later in the browser, never read by this build or written to Git.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const scenes = [
  ['day', '낮 습격', 0],
  ['night', '밤 습격', 1],
  ['night-breach', '밤 습격 · 벽 파손', 2],
  ['dark', '암흑기', 3],
  ['night-200', '밤 습격 · 200마리', 1],
  ['small', '시작 갑판', 1],
  ['placeA', '벽 위 설치', 0],
  ['placeB', '방 안 설치', 0],
  ['night-tilt75', '밤 습격 · 75°', 1],
  ['chase', '밤 추격', 1],
]
for (const row of scenes) {
  const bytes = await readFile('screenshots/' + row[0] + '.png')
  row.push('data:image/png;base64,' + bytes.toString('base64'))
}
const html = await readFile('comparison.template.html', 'utf8')
await mkdir('.local', { recursive: true })
await writeFile(
  '.local/compare.html',
  html.replace('/* stills */ []', () => JSON.stringify(scenes)),
)
