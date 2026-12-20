import assert from 'node:assert/strict'
import { script, chapters, strikePhase } from './script.js'

assert.equal(strikePhase(0, 0.299), 0)
assert.equal(strikePhase(0, 0.3), 1)
// A pusher stepping up has either the rest of the delay, or no delay.
assert.equal(strikePhase(0, 0.9, 0.48), 0)
assert.equal(strikePhase(0, 1.16, 0.48), 1)
assert.equal(strikePhase(0, 1 + 1 / 3, 1), 1)
for (const name of Object.keys(chapters)) {
  const at = script(name, false, 0)
  const frame = at(12)
  assert.deepEqual(frame, script(name, false, 0)(12))
  const { map, leverDown, preview } = frame.layout
  assert(map.every((row) => row.length === (name === 'small' ? 9 : 24)))
  assert.equal(frame.crew.length, name === 'small' ? 3 : 4)
  for (const gun of frame.guns) {
    assert.equal(map[gun.y][gun.x], gun.kind)
    if (!leverDown) assert(!gun.beam && !gun.flash && !gun.active)
  }
  for (const actor of frame.crew) {
    if (actor.job === 'defend') assert.equal(map[actor.y][actor.x], 's')
    else assert(!leverDown && !actor.flash)
  }
  if (preview) {
    assert.equal(preview.allowed, name === 'placeA')
    assert(preview.cells.some((c) => c.visible))
    assert(preview.cells.some((c) => !c.visible))
    if (name === 'placeB')
      assert(preview.cells.every((c) => !c.visible || (c.x > 0 && c.x < 10 && c.y > 1 && c.y < 7)))
    if (name === 'placeA') assert(preview.cells.every((c) => !c.visible || c.x >= 22))
  }
}
for (const settings of [
  ['day'],
  ['night'],
  ['night', true],
  ['night', false, 200],
  ['night', true, 200],
  ['small'],
  ['chase'],
]) {
  const at = script(...settings)
  for (let tick = 0; tick <= 900; tick++) {
    const {
      monsters,
      layout: { map },
      crew,
    } = at(tick / 30)
    if (settings[2]) assert.equal(monsters.length, 200)
    const occupied = new Set()
    for (const { x, y, state, hit } of monsters) {
      const cell = Math.round(x) + ',' + Math.round(y)
      assert(!occupied.has(cell), settings + ' tick ' + tick + ' overlap ' + cell)
      occupied.add(cell)
      if (hit > 0) assert.equal(state, 'strike')
      if (state === 'strike')
        assert(
          [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].some(
            ([i, j]) =>
              '#TD'.includes(map[y + j]?.[x + i]) || crew.some((c) => c.x === x + i && c.y === y + j),
          ),
        )
    }
  }
}
console.log('Scene, placement, strike and occupancy checks passed.')
