import { optics } from './optics.js'
import * as T from 'three'
import { chapters, script } from './script.js'
import { createWorld } from './world.js'

const query = new URLSearchParams(location.search)
const names = Object.keys(chapters)
const name = names.includes(query.get('scene')) ? query.get('scene') : 'night'
let frozen = query.has('t')
const breach = query.get('breach') === '1'
const tilt = T.MathUtils.degToRad(query.get('tilt') === '75' ? 75 : 90)
const at = script(name, breach, Number(query.get('count')))
const { layout } = at(0)
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
const { focusX, centerY: cy } = layout
camera.position.set(focusX, -cy - 45 * Math.cos(tilt), 45 * Math.sin(tilt))
camera.lookAt(focusX, -cy, 0)
const renderer = new T.WebGLRenderer({ antialias: false })
renderer.info.autoReset = false
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const render = optics(renderer)
document.body.append(renderer.domElement)
function resize() {
  const h = Math.max(14.8, (22 * innerHeight) / innerWidth),
    w = (h * innerWidth) / innerHeight
  Object.assign(camera, { top: h, bottom: -h, left: -w, right: w })
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(query.get('ss') === '2' ? 2 : 1)
  renderer.setSize(innerWidth, innerHeight)
}
addEventListener('resize', () => {
  resize()
  if (frozen) draw(0)
})
resize()
const update = createWorld(scene, layout)
function info() {
  const { render, memory, programs } = renderer.info
  let lights = 0,
    shadowLights = 0
  scene.traverse((o) => {
    if (o.isLight) {
      lights++
      if (o.castShadow) shadowLights++
    }
  })
  return {
    drawCalls: render.calls,
    triangles: render.triangles,
    lights,
    shadowLights,
    textures: memory.textures,
    programs: programs.length,
  }
}
const api = (window.__lookdev = { renderer, scene, camera, info, ready: false })
const select = (s) => document.querySelector(s)
const stats = select('output'),
  nav = select('nav')
stats.hidden = query.get('fps') !== '1'
function go(options) {
  for (const [k, v] of Object.entries(options)) v == null ? query.delete(k) : query.set(k, v)
  location.search = query.toString()
}
select('#next').textContent = chapters[name] + '   ›'
select('#next').onclick = () => go({ scene: names[(names.indexOf(name) + 1) % names.length], breach: null })
select('#breach').hidden = name !== 'night'
select('#breach').setAttribute('aria-pressed', breach)
select('#breach').onclick = () => go({ breach: breach ? null : 1 })
let start,
  last,
  frames = 0,
  time = 0,
  baseTime = Math.max(0, Number(query.get('t')) || 0),
  request
function playback() {
  select('#play').textContent = frozen ? '재생' : '정지'
  nav.classList.toggle('quiet', frozen)
}
playback()
select('#play').onclick = () => {
  cancelAnimationFrame(request)
  frozen = !frozen
  if (frozen) query.set('t', time.toFixed(3))
  else query.delete('t')
  baseTime = Number(query.get('t') ?? time)
  start = last = undefined
  frames = 0
  playback()
  request = requestAnimationFrame(draw)
  history.replaceState(null, '', '?' + query)
}
function draw(ms) {
  start ??= ms
  last ??= ms
  time = baseTime + (frozen ? 0 : (ms - start) / 1000)
  update(at(time))
  renderer.info.reset()
  render(scene, camera)
  api.ready = true
  frames++
  if (!stats.hidden && (ms - last >= 500 || ms === start)) {
    stats.textContent =
      (frozen
        ? '정지'
        : ms === start
          ? '측정 중'
          : Math.round((frames * 1000) / Math.max(1, ms - last)) + ' fps') +
      '\n' +
      Object.entries(info())
        .map(([k, v]) => k + '  ' + v)
        .join('\n')
    frames = 0
    last = ms
  }
  if (!frozen) request = requestAnimationFrame(draw)
}
request = requestAnimationFrame(draw)
