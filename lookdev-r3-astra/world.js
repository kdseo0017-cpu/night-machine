import { preview } from './preview.js'
import { trim } from './rooms.js'
import { Batch } from './batch.js'
import { surfaces } from './surfaces.js'
import { ground } from './terrain.js'
import { hull, fittings, tracks } from './machine.js'
import { otter, crawler, gun } from './actors.js'
import { halo, beam, dust, exhaust, breachDust, shell } from './effects.js'
import { rig } from './lighting.js'

export function createWorld(scene, layout) {
  const materials = { ...surfaces(layout), halo, beam, dust }
  const deck = new Batch(scene, materials, 'deck')
  const motion = new Batch(scene, materials, 'motion')
  const move = ground(scene, materials, layout)
  const light = rig(scene, layout)
  hull(deck, layout)
  fittings(deck, layout)
  trim(deck, layout)
  if (layout.leverDown) tracks(deck, { layout, travel: 0 })
  if (layout.preview) preview(scene, deck, layout.preview)
  deck.upload()
  return function update(frame) {
    motion.reset()
    move(frame.travel)
    if (!layout.leverDown) {
      tracks(motion, frame)
      exhaust(motion, frame)
    }
    for (const m of frame.monsters) crawler(motion, m)
    for (const o of frame.crew) otter(motion, o)
    for (const g of frame.guns) gun(motion, g)
    if (frame.mortar) shell(motion, frame.mortar)
    if (layout.hole) breachDust(motion, ...layout.hole, frame.t)
    light(motion, frame)
    motion.upload()
  }
}
