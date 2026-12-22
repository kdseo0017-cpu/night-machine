# Models

`kit/`, `core/rng.js` and `view/dims.js` are copied **unchanged** from `look-kit/src/` on the branch `claude/look-kit`,
where the models are made and shown in a page of their own. Do not edit them here. To take newer ones:

```bash
git fetch origin claude/look-kit
git archive origin/claude/look-kit look-kit/src/kit look-kit/src/core/rng.js look-kit/src/view/dims.js \
  | tar -x --strip-components=2 -C src/ui/look/models
```

The rest belongs to the game: `index.js` names the models in use, `index.d.ts` gives them types, `view/lit.js` and
`view/fx.js` stand in for the showroom's light and effects. Which model stands for which def id, and how the game's state
reads in a model's words, is in `../kit/`.
