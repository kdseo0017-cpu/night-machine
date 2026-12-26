# The great beam as its own session shows it (code: claude/weapons-light at 5bf1c01 (round 7))

- `../baked/light-07/` is the computed sheet `surge` of this round (384-pixel pictures): the strike and then an uneven stirring, no beats. It belongs to code from f189eb1 on.
  `../baked/light-06/` is the one with three great blows, for code from 8613dbf to 5ce2575.
  `../baked/light/` is the older one with thirteen like blows, for code up to b8161d8.
- `beam.html` is the built page with that sheet inside. It draws nothing by itself; drive it from Playwright through `dev`:
  `dev.open('high')`, `dev.set({ w: 1, f: 1, n: 3, swarm: 260, hour: 22 })`, `dev.look(27, 6, -5)`, wait for `dev.ready()`,
  then `dev.step(1 / 30)` per picture. `f` 1 = one tower, 2 = two towers. `hour` 22 = night, 12 = day. `calm: true` = reduced flashes. `nth: '1'` = the number of the shot: every shot has another course of its output (1 is shown when it is left out).
  The light leaves the gun at about 5.9 s, strikes at 6 s and is cut at 11 s.
- Sources of that page: `dev.ts`, `field.ts`, `page.html`, `build.mjs`. Stills: `shoot.mjs`. Clips: `parf.mjs`.
  Put your own folders in place of `@REPO@` (a checkout), `@HERE@` (this folder; it needs `shots`, `tmp` and `out`) and `@BAKED@` (the sheet).
- The clips of beam 7: `parf.mjs NAME 1,2,3,260,22 17 5.8,6.2 40,1,-11 800x1000` (two towers, night) and
  the same with `1,2,3,260,12` (two towers, day), the first 3 seconds cut off.

## Computing the sheet again

From `tools/range/bake` of the branch, with `open.txt` and `packround.py` from here (`open.txt` says: no base stands in the way):

    g++ -O3 -march=native -ffast-math -fopenmp surge.cpp -o surge
    OMP_WAIT_POLICY=passive ./surge live7 open.txt cell=0.125 pic=768
    python3 packround.py live7 surge --out=pack-p7 --q=60 --pic=384

## Comparing

`reference-one-tower-night-7s.jpg` is `shoot.mjs p "1,1,3,260,22" 7 26,6,-5 640x640`, built from this folder. Two runs with the same
steps differ only in small sparks (mean 0.05 of 255). Other steps before the picture move the shake and with it the whole picture, so compare with the same times.
