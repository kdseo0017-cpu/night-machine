import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const scenes = [
  ['day'],
  ['night'],
  ['night-breach', 'night&breach=1'],
  ['dark'],
  ['night-200', 'night&count=200'],
  ['small'],
  ['placeA'],
  ['placeB'],
  ['night-tilt75', 'night&tilt=75'],
  ['chase'],
]
const body = await readFile('dist/index.html')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: process.env.SOFTWARE ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : [],
})
try {
  await mkdir('screenshots', { recursive: true })
  for (const [key, scene = key] of scenes) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    // Fulfil in memory. Any request after the single document fails the check.
    let requests = 0
    await page.route('**/*', (route) => {
      if (++requests !== 1) return route.abort()
      return route.fulfill({ contentType: 'text/html', body })
    })
    await page.goto('http://local.invalid/?scene=' + scene + '&t=12')
    await page.waitForFunction(() => window.__lookdev?.ready, null, { timeout: 60000 })
    const info = await page.evaluate(() => window.__lookdev.info())
    assert(info.lights <= 16 && info.shadowLights <= 4 && info.triangles <= 1e6 && info.drawCalls <= 300)
    await page.screenshot({ path: 'screenshots/' + key + '.png', timeout: 60000 })
    assert.deepEqual(errors, [])
    assert.equal(requests, 1)
    console.log(key, JSON.stringify(info))
    await page.close()
  }
} finally {
  await browser.close()
}
