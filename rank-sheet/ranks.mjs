import { createRequire } from 'node:module';
const { chromium } = createRequire(process.cwd() + '/rank/')('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [f,x,w] of [['a',4.5,820],['b',4.6,820]]) {
  const page = await browser.newPage({ viewport: { width: w, height: 700 }, deviceScaleFactor: 1 });
  page.on('pageerror', e=>console.log('ERR', e.message)); page.on('console', m=>{ if(['error'].includes(m.type())) console.log(m.text().slice(0,300)); });
  await page.goto(`file://${process.cwd()}/rank/dist/forms-ranks.html#film`);
  await page.evaluate(()=>{document.getElementById('panel').hidden=true});
  for (const sky of ['day','night']) {
    await page.evaluate(([f,x,sky])=>{ globalThis.NIGHT=sky==='night'; range.set({form:f,sky,count:1,crowd:0,quality:'high'}); range.start(); range.look(8.1,x,1.0); for(let i=0;i<75;i++){ for(const m of range.show().mounts.values()){m.angle=-Math.PI/2;m.turning=0;m.idle=0} range.film(1/600+(i<72?1/30:0),i<72);} },[f,x,sky]);
    await page.screenshot({path:`rk-${f}-${sky}.png`});
  }
}
await browser.close();
