# Railgun: pictures, clips and bakes

Files for the branch `claude/weapons-rail`; no code here. Every picture and clip carries its round and its time (Korean).

- `baked/rail/`: the computed dust under the line (`furrow`), the vapour at the mouth (`muzzle`), the ground hit (`earth`) and the torn air (`torn`). Copy it to `tools/range/baked/rail/`, then `node tools/range/rail/build.mjs`.
- `round1/`: `rail-01-night-*.mp4` = eight seconds at true speed with sound, 960 x 720, distance of the game, two shots at 1.73 and 5.27 s; `rail-01-sheet-*.jpg` = six moments by night and day, near and at the distance of the game, and the gun pointing out, along the wall and back; `range-page.html` = the range itself, to open in a browser.
- `round2/`: the same machine with a harder shot, after notes on round 1: `rail-02-night-*.mp4` (shots at 1.73 and 5.27 s), `rail-02-sheet-*.jpg`, `range-page.html`. The bakes are the same.
- `round3/`: the shot anew, the machine unchanged: `rail-03-night-*.mp4` and `rail-03-day-*.mp4` = eight seconds at true speed with sound, shots at 1.53 s (into the crowd) and 5.07 s (through the big one); `rail-03-slow-*.mp4` = the shot through the big one at a tenth of the speed, by night, then by day, no sound; `rail-03-frames-*.jpg` = every picture of the first 0.3 s; `range-page.html`. Of the bakes it uses only `furrow` and `earth`.
- `round3/rail-03-body-*.jpg`: the new body beside that of round 2 and beside the other great guns (autocannon 01380ac, rockets c433b67, thermite 17abd9f), and the trial with six rounds. `body-sheet/` holds the page and the script that made it: they belong into a checkout of claude/build-3-heart2 with those models and `rail/guns.js`, `rail/slot.ts` of claude/weapons-rail, and the old gun as `rail/guns-2.js` (2cc0461).
