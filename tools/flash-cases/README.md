# Cases for the flash count

Two saved games of a raid by night on day 27 (save version 44), played from day 1 by a bot with the browser. Nothing in the
build or in a test reads them.

| File | Guns, as tiles from the corner of the base |
|---|---|
| `day27-two-guns.json` | autocannons at 7,4 and 7,7; one mortar at 2,0 |
| `day27-three-guns.json` | autocannons at 7,1, 7,4 and 7,7; mortars at 2,0, 8,3 and 8,6 (the third gun and two mortars were set by hand) |

After `node tools/build.mjs game`, each with `--quality=high` and with `--quality=light`:

```bash
node tools/flash-check.mjs 40 14 --from=24 --slot=tools/flash-cases/day27-two-guns.json --lever=1 --jobs=1
node tools/flash-check.mjs 40 14 --from=26 --slot=tools/flash-cases/day27-three-guns.json --lever=1 --jobs=1
node tools/flash-check.mjs 60 13 --from=4 --guns=2 --jobs=1
node tools/flash-check.mjs 60 9 --from=4 --guns=2 --view=11 --jobs=1
```

The guns fire from the first of these seconds on. A run that begins at another moment can differ by one flash. A game with
another save version refuses the two files: make them anew, and see that the weapons fire before you believe a low number.
