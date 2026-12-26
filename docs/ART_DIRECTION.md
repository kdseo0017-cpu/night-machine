# Art direction (v0.6, 2026-12-23)

The top-level visual grammar of Night Machine. Look-dev briefs and all later art work follow it.

- The director wrote the draft with an outside assistant. v0.1 is that draft in English, with the director's answers of 2026-12-20 and Claude's edits. Claude's edits are marked *[Claude's edit]*; values Claude set for testing are marked *[Claude, for testing]*.
- v0.2 (2026-12-21) adds the director's answers after look-dev round 4: traces of life on the start terrain, room light strips, dim emergency light, the basic monster's look and corner track pods. The matching entry in `docs/DECISIONS.md` is "2026-12-21 — modules and corner track pods; ground, room light strips, monster look; look-dev round 5".
- v0.3 (2026-12-22) turns the start terrain brown with a cracked relief and stops outside smoke and dust at the base. The matching entry in `docs/DECISIONS.md` is "2026-12-22 (after the second playtest) — turret power by switching on and off; brown waste, smoke stops at the base; look-dev round 7 result".
- v0.4 (2026-12-23) adds section 8, the director's eye, and loosens the dim emergency light. The matching entry in `docs/DECISIONS.md` is "2026-12-23 (addendum 11) — the director's eye: too many colours aboard; who checks the pictures".
- v0.5 (2026-12-23) adds points 9 to 11 to section 8: the colours inside the base, one colour for things of one kind, and every object chosen by the director. The matching entry in `docs/DECISIONS.md` is "2026-12-23 (addendum 13) — the colours of the base, every object chosen by the director".
- v0.6 (2026-12-23) adds to section 8 what the director has said about single objects. The matching entry in `docs/DECISIONS.md` is "2026-12-23 (addendum 14) — build 2 played, stone from the drill, first answers on objects".
- Game rules are decided in `docs/DECISIONS.md`. This document decides how things look. Where the two disagree, the rules win and this document is fixed.
- *[Claude's reading]* This is the standard for look-dev and for the later art overhaul. The MVP game itself keeps minimal graphics ("2026-12-18 — concept" in `docs/DECISIONS.md`).
- Reference pictures are in `docs/art/ref/` (section 7).

## 1. Core identity

"A finely cut, chunky miniature fortress lives and breathes in the middle of a rough, hostile waste, in the light and dust of cinematic real-time lighting."

The game's identity comes from the clash between extreme restraint in shape and extreme detail in light and air.

- **Simple geometry.** The settlers' base and equipment use no fine photo textures and no busy machine parts. They are unified as simple, rounded chunky low-poly, with thick bevels and clear fields of colour.
- **Light and air pushed to the limit.** The GPU budget and visual density saved on geometry go entirely into light, shadow, reflection, atmosphere, and the dust, smoke and debris that react to light. The shapes are as tidy as board-game miniatures, but once the lights come on the screen must read like a cinematic from a high-end 3D engine.

## 2. Two shape and material languages

Every 3D object on screen belongs to one of two camps, without exception. Everything the settlers build and use, from the indoor furniture to the outer walls, tracks and turrets, shares one consistent tone, set squarely against the whole hostile world outside the base.

**Detail size is shared; form and material are opposite** (director, 2026-12-20). Both camps are built from big, chunky units of detail, with no fine photo noise, so the screen reads as one diorama. But the hostile world must not drift into cute, smooth low-poly (as in Astroneer); its form and material turn the other way:

- **Settler camp:** rounded bevels, clean fields of colour, moderate reflection, lively saturation. *(Changed 2026-12-23: section 8 goes before this.)*
- **Hostile world (waste and monsters):** sharply broken, angular bedrock and fracture faces, fully matte (very high roughness), deep shadow in the cracks, extremely low saturation.

### Settler camp (the whole base)
- **Includes:** otters; indoor furniture such as beds, crops and crates; floor tiles; outer wall blocks; doors; corner track pods; room light strips; the heart generator; power lines; basic turrets; the mortar; firing steps.
- **Shape:** simple, thick, rounded chunky polygons. Every right-angled edge carries a thick bevel (chamfer). Blunt, sturdy silhouettes, like toys or crafted miniatures.
- **Bevel rule** (director, 2026-12-20): the bevel radius is one fixed size in world units, the same for every settler object, not a share of the object's size.
  - Radius 0.05–0.07 tile; start at 0.07 *[Claude, for testing]*: at about 36 pixels per tile on a 1080p screen, smaller bevels shrink below 2 pixels and their highlights blur or flicker.
  - Thin plates and tiny parts are clamped so the shape never turns inside out: radius = min(fixed radius, 30% of the shortest side).
  - So small things come out round by themselves and big things heavy: on a 0.3-tile otter or crop the bevel takes about a quarter of the width, on a 1-tile wall block 7%, on a 2-tile body 3.5%.
  - *[Claude's edit]* A bed (about 1 × 2 tiles) counts as a big object: its frame gets a crisp bevel, and its small parts (pillow, blanket) read round. If big furniture looks too angular, a one-step larger radius for big furniture only may be tried later; v0.1 tests the single rule first.
- **Surface:** clean colour fields with suppressed noise and large divisions of surface. No hairline cracks and no busy photo-real stains. Materials differ through roughness, metalness and the reflection on bevelled edges, not through pixel noise.
- **Colour:** lively, clear colour fields: warm wood, vivid crop green, bedding colours, clean lab tiles, plus heavy but orderly steel, brass and the orange core.
- **Role:** the one tidy, warm, man-made order to be protected in the dark and the hostile world.
- **Corner track pods** (director, 2026-12-21): the machine moves on chunky track units at the corners of its outline, not on long side tracks. Each pod sits half hidden under a corner of the hull (director, 2026-12-21): about half a tile of thick bevelled track plates shows past the side, and a little past the front or back, rolling as the machine runs. There is no mount on the deck, so the corners stay clear for the wall turrets. The pods are heavy gunmetal, not yellow, about 3.4 tiles long and 1.5 wide (director, during look-dev round 5). While the machine anchors (5 s), hydraulic jacks at the corners press down and the hull lifts slightly *[Claude, for testing]*.
- **Room light strips** (director, 2026-12-21): room light comes from a slim strip along the top inner edge of each room's walls, built in rather than placed. No lamp fixtures or bulbs are dotted over the rooms. The strip is warm in peacetime, dims with home power (3.4), and turns dim blue-grey when the lever goes down. *(Changed 2026-12-23: brighter and less blue-grey, see section 8.)*
- Reference: chunky bevelled wall blocks with clear joints, crates with a deep X cut, hydroponic crops in clustered beads, round otters (`r3_wip_day_preview.webp`). *[Claude's edit: the draft pointed to "the first image"; that picture is now in the repository and described here in words.]*

### Hostile world (environment and monsters)
- **Includes:** the waste ground, rocks and craters, low grass and moss, any outside terrain features and obstacles added later, every monster.
- **Shape:** sharp, irregular, angular rough polygons. Sharp ridges, asymmetric fracture faces, crumpled polyhedra, pointed spikes and claws.
- **Surface:** heavy, rough rock and chitin. Coarse relief and deep shading, a matte, dry feel (high roughness).
  - *[Claude's edit]* The draft allowed a little wet shine at monster joints and eyes. The director's later "fully matte" wins: no shine. Small glowing points (eyes) stay, because they are light, not surface shine.
  - *(Changed 2026-12-21, director: monsters may show faint glints on a few sharp ridges, never wet shine. The ground stays fully matte.)*
- **Colour:** extremely low saturation: neutral greys, dark browns, dark blue-greys. Ash-grey waste, obsidian and dark mud tones. The background never outshines the base's colours.
  - Traces of hardy life (director, 2026-12-21): low grass and moss in desaturated olive and khaki, sparse, never brighter or more saturated than the base.
- **Role:** the rough, alien wild and chaos that presses on the base and tries to eat into it.
- *[Claude's edit]* This sets the direction of the monster's look, which `docs/DECISIONS.md` left open; the MVP monster stays one tile, about the size of an otter.

### Start terrain (director, 2026-12-21)
- Not a dead waste: a brown waste with sparse traces of hardy, post-apocalyptic life, low grass and moss.
- Grass and moss follow the hostile-world grammar: big chunky clumps and patches at the base's detail size, never fine photo-real blades; matte; desaturated.
- Wide, shallow rock steps, sparse, big angular rocks, and a cracked relief of big plates (director, 2026-12-22; this replaces "no network of dark cracks"). The relief shows only through light and shadow, never as drawn dark lines. Joints and pieces about the size of a monster stay few, so that a swarm never drowns in them.
- Separate the ground from the base by warmth and value, not saturation: the steel is a cool, lighter grey; the ground a darker, warm brown. The brown also sets the ground apart from the grey monsters (director, 2026-12-22).
- The passing rocks are what tells the eye the machine is moving (3.2), so they must read clearly against the ground.
- *[Claude's edit]* Round 4's cracked rock ground is kept as a candidate for a later terrain theme.

### The basic monster (director, 2026-12-21)
- A physical, asymmetric, angular shard creature. It acts like an insect swarm (beats on walls, clings to the hull, bursts when hit), but looks like something foreign.
- Body: a broken slate or obsidian shape, asymmetric and spiky, with three to five bent spikes or claws of different lengths. No tidy head, thorax, abdomen and six legs.
- Surface: matte charcoal and dark brown; faint glints on only a few sharp ridges, so a searchlight sweep or a blast makes a whole crowd flash at once. Small glowing eye points.
- Motion: jerky, stop-motion tics: a pause, a snap to a new angle, a dart. Strikes against walls tremble.
- Death: it crumbles into a few angular fragments and a puff of black ash that takes the light. No body fluids.
- Solid, never translucent or ghostly. Ghost-like formless shapes are kept for later: dark-era presences and a special variant.

**Unity check:** turrets, outer walls and tracks must not be pulled toward the waste's style (rough, dirty, photo-real). Outer walls and tracks are also built from big bevelled blocks and thick track plates, so they look like parts from the same diorama set as the beds, crops and otters.

## 3. Cinematic lighting and reactive media (the hero pillar)

The main battleground of look-dev round 4 is relentless detail in everything to do with light. Light must not pass through the air untouched: it should feel as if it physically strikes airborne dust, gun smoke, debris and bevelled edges.

### 3.1 Edge catch on bevels and PBR response
What makes simple polygons read as a high-end miniature rather than budget low-poly is the highlight caught on thick bevelled edges.

- On outer wall blocks, turret barrels, tracks and metal furniture, the edges must catch a sharp specular rim that follows the light's direction and colour (searchlight white-yellow, explosion orange, emergency blue-grey). Design the roughness and metalness contrast precisely for this. *(Changed 2026-12-23: brighter and less blue-grey, see section 8.)*
- Every object has contact shadow (ground AO) underneath so it never looks like it floats.

### 3.2 Dust, smoke and debris that react to light (lit VFX; no unlit shortcuts)
The four kinds of moving media below must not be drawn as plain transparent round sprites that ignore light (unlit). They react directly to the colour, direction and falloff of real-time lights: searchlights, muzzle flashes, explosion light, headlights and sunlight.

- **Muzzle dust and gun smoke.** When a turret, an otter or the mortar fires, 3D volume puffs (low-poly cloud lumps or soft particles with spherical normals) burst in front of the muzzle and under the turret. At the moment of the muzzle flash (0.08–0.15 s) the inside of the smoke glows strongly orange and white-yellow by forward scattering. When the flash dies, the smoke takes only the faint light of nearby searchlights or emergency lights and scatters into the dark.
- **Ruts and passing ground** (2026-12-21). From straight above, motion is sold by the world, not by the wheels. Each corner pod leaves a pair of ruts that stay in the ground and fall behind; rocks and grass patches pass by; dust and exhaust trail back.
- **Swarm and track dust.** When the swarm closes in or beats on the walls, and when the machine runs (dark era, night chase), a low layer of dust hugs the ground. The key effect: almost invisible in the dark, but the dust that a searchlight cone or an explosion flash sweeps over rises up in full 3D brightness and wraps the monsters' silhouettes.
- **Lit debris and cooling embers.** When a mortar shell lands or a wall is wrecked, angular 3D fragments fly in arcs and bounce on the ground. Each fragment has real face normals, so it flashes as it turns in the explosion light and searchlights. Hot fragments fade their glow over the first 0.4–0.8 s along black-body colours (white-yellow → orange → dark red → cooled ash grey).
- **Exhaust smoke and core haze.** The exhaust smoke at the rear and the heat haze above the heart generator take rim light from room lights, headlights and explosions, so they keep their volume. *[Claude's edit: the draft said "the south exhaust"; directions here follow the machine (front, rear), not a test map.]*
- **Outside smoke and dust stop at the base** (director, 2026-12-22). The base counts as a wall of any height: smoke and dust from outside hit the outer walls and spread along them or fade, and never cover the rooms, the walls or the otters on them. They must not end in a hard cut line.

### 3.3 Volumetric beams
The dark era's headlights and the night raid's searchlights are not drawn as flat, single-colour transparent triangles.

- Use a 3D volumetric light shader that combines distance falloff, a soft Fresnel fade at the cone's edges, and fine dust motes slowly drifting inside the beam (animated dust motes), to show the thickness of the air.
- *[Claude's edit]* Rules from `docs/DECISIONS.md`: light is for looks only, with no rule effect. In the dark era the headlights are eaten by the dark after about 3–4 tiles; there the beam should sink into the dark-era grey (3.4) rather than run off the screen. Searchlights are one per turret and follow its target.

### 3.4 Light states and their palettes

**Light era, day (raids and peacetime): a thin sun** (director, 2026-12-20). The sky stays overcast and dim, as the day tier in `docs/DECISIONS.md` says, but a weak sun comes from one side: the bevels catch light and soft-edged shadows fall. The base's colour fields stay clear and saturated; the waste stays desaturated. Explosions and gun smoke rise in 3D through the thin sun and shadows.
- *[Claude's edit]* The draft asked for bright, dry, raking sunlight with sharp, heavy shadows. The director chose the thin sun instead, which keeps the decided "weak day" while giving the bevels a direction of light. The day must still not die into dusk-dark murk.

**Light era, night (raids): healthy pitch black** (director, 2026-12-20).
- Outside: near-pure black. The parent planet's glow is almost invisible (start about `#010204`). The darkness is clean and physical, like a country night with no street lamps: no noise, no grain. Inside that clean dark, searchlights, muzzle flashes, explosion light and lit dust burst out at full sharpness. Monsters outside a light show only as their small glowing eyes and the dust they raise into the light. Reference: the outside of `r3_wip_night_contrast.png`.
- Inside, when the lever goes down: the rooms change from warm light to cold blue-grey CIC emergency light, with the heart generator and the orange power lines burning. No black crush: a room on emergency light must still show its walls, its layout and its key furniture silhouettes. *[Claude's edit: in the reference picture the west rooms are pure black; that part is not the target.]* *(Changed 2026-12-23: brighter and less blue-grey, see section 8.)* *(Section 8 goes before this line.)* *(Changed 2026-12-23, DECISIONS addendum 15: power lines stay dark and light up only at the foot of a gun.)*
- **The emergency light is dim** (director, 2026-12-21): narrow blue-grey pools from the room light strips, about 6–8% of the day-peace room brightness on average (round 4 had an even 13%). Room centres fall dark; the heart and the orange power lines stand out like veins. The layout and key furniture stay readable where the pools reach. Seen alone, one frame must read as combat at once. *(Changed 2026-12-23, director: the inside must not look dead in a fight; brighter and less blue-grey. The amount is open. See section 8.)* *(Changed 2026-12-23, DECISIONS addendum 15: power lines stay dark and light up only at the foot of a gun.)*
- The rooms change one by one, from the farthest toward the heart, over about 2 s *[Claude, for testing; recorded in `docs/DECISIONS.md`]*.
- The drama: the complementary contrast of the cold steel CIC interior and the hot orange power lines, and the extreme light and shadow of the fight at the outer wall. *(Changed 2026-12-23: brighter and less blue-grey, see section 8.)* *(Section 8 goes before this line.)* *(Changed 2026-12-23, DECISIONS addendum 15: power lines stay dark and light up only at the foot of a gun.)*

**Dark era (running, domestic life): a darkness that is watched** (director, 2026-12-20).
- The feel: the machine has entered the sphere of influence of something. Now and then, for an instant, a shallow gaze passes over it: a lower level of awareness than a gaze. It is not TV static or any noise filter.
- Outside: a very dark, matte, graphite grey, set apart from the night's pure black (start about `#0d0f13`–`#14171c`). It must stop at matte graphite and never turn into grey fog.
- The passing gaze: the dark stays completely still for long stretches. Then, somewhere, a long, sharp, curved sheen sweeps across part of the outer dark and is gone, like light on a thick clear plastic (PET) sheet when it is bent under tension. Cold silver-blue and achromatic, never a rainbow; low brightness. It must not ripple like water.
- Rhythm, tied to the machine's speed and the 15-s grace *[Claude, for testing]*: at full speed, rare and far off (about every 20–40 s); slowing, every 6–10 s; standing still (the grace running), more and more often and closing in around the hull. The rhythm follows actual speed and the grace timer, not the fuel level, so every cause of slowing gives the same warning.
- Inside the hull: no sheen. Warm, clean amber rooms: the vivid green of the farm, the cool cyan of the lab and the orange core live together. The steel hull shields the inside; the miniature mood peaks here.
- Headlights: two volumetric beams at the front, eaten after about 3–4 tiles, sinking into the grey.
- The astronomical explanations discussed with the director are temporary and are not part of this document.

**Room light follows home power** (director, 2026-12-20). Whenever home power falls short (for example while the engine takes power first as the machine runs), room lights dim like incandescent bulbs:
- brightness falls only to a floor of 35–40% *[the exact floor: Claude, for testing]*;
- the pool of light narrows slightly;
- the colour sinks to a deeper, warmer amber and orange, so the rooms never die grey but curl up small and snug like a hearth fire.
- No flicker in normal dimming. A very slow, faint voltage wobble below 20% home power is left as a possibility, not used now.
- *[Claude's reading]* While the lever is down the rooms are on emergency light instead, so this dimming does not apply then.

## 4. Readable graphic signs (diegetic indicators)

Signs that show play information in the world, such as the placement preview (wall and turret sight), the mortar's arc and range areas, are not stuck on as flat 2D UI stickers.

- **Same material as the base:** treat them as restrained graphic signs projected and glowing in 3D space, like the base's optical instruments, laser projection or power pulses.
- **Mortar arc:** the dotted arc itself glows faintly, and its end flows naturally into the explosion light at impact.
- **Sight and placement preview:** tiles stay exactly readable, in a translucent optical-projection tone that respects terrain and wall heights; avoid harsh white clipping.
- **Scope** (director, 2026-12-20): this section covers only signs drawn on the ground of the world. Numbers, text and menus stay clean screen UI, because they must be read fast and exactly.

**Screen UI: leaning** (director approved ops' handling, 2026-12-20). Not a decision yet; recorded in `docs/DECISIONS.md`.
- The default screen has almost no permanent UI. The player acts by clicking objects in the base, such as the lever, the gear rack and the otters, and a small popover opens beside the object. Numbers appear on hover or when they matter. *(Changed 2026-12-25: the screen has the baseline of addendum 39. See DECISIONS "2026-12-25 (addendum 39) — the baseline for the whole screen".)*
- The MVP uses plain popovers, the cheapest way.
- Look-dev round 4 draws no screen UI, except one shot of the lever's hover outline in the projected-light tone.

## 5. Real-time guardrails (WebGL / three.js budget)

"Unreal-level" lighting, dust and debris are to be reached with engineering that respects the structure limits.

- **Hard limits (with 200 monsters):** draw calls ≤ 300, triangles ≤ 1,000,000, three.js scene lights ≤ 16, shadow-casting lights ≤ 4.
- **Frame rate** (director, 2026-12-20): measured each round on the director's low-end test PC (late-2010s CPU) and recorded as a yardstick for comparing rounds, not as a pass mark. Normal Steam PCs should cope, and optimization debt is accepted. *[Claude's edit: the draft said "never break 60 FPS on real devices".]*
- *[Claude's edit]* Lights that are off must cost nothing. Look-dev round 3 showed the cost of keeping every light in every pixel's math even when dark.
- **Shared dynamic light array:**
  - To make dust and debris react to muzzle flashes, explosions and searchlights, do not create piles of point lights.
  - Each frame the renderer binds the active dynamic lights into one shared uniform array: up to 8–12 flashes and explosions (position, colour, intensity) and up to 4 searchlight cones (axis, angle, range). The custom shaders for dust, smoke and volumetric beams read this array directly and compute per-pixel scattering (analytic volumetric and particle lighting).
- **Instancing is required:**
  - Dust and smoke puffs: one or two `InstancedMesh` objects with spherical normals and a forward-scattering custom shader handle the whole field (gun smoke, swarm dust, track dust).
  - Explosion debris: one `InstancedMesh` of angular low-poly fragments (a pool of 128–256), with PBR reflection and glow decay.
  - The 200 monsters, outer wall blocks, floor tiles and rocks also stay as `InstancedMesh` or static merged geometry.
- **Selective HDR bloom and tone mapping:** use AgX or ACES Filmic tone mapping, and apply restrained bloom only to emitters above luminance 1.0 (the core, power lines, muzzle flashes, explosions, hot debris), so the clean colour fields of the chunky furniture are not smeared.

## 6. Hard don'ts

- **No mixed styles:** do not lay busy photo-real noise textures on the base's floors, outer walls or turrets and then set chunky furniture on top. The settler camp is clean, heavy chunky grammar from floor to turret.
- **No cute smooth low-poly outside:** the waste and the monsters share the base's detail size, never its smooth roundness. *[Claude's edit, from the director's answer.]*
- **No unlit dust or smoke:** 2D smoke or dust sprites that ignore light and float pale and alone in the dark are banned. With no light they are dark; with light they come alive.
- **No black crush in night rooms:** even a room whose lights are off must show its layout and key furniture silhouettes under the cold blue-grey CIC emergency light. *(Changed 2026-12-23: brighter and less blue-grey, see section 8.)*
- **No dead day or dead dark-era interior:** the day must not look dusk-dark, and the dark-era interior must not die grey like an abandoned warehouse.
- **No noise at night, no TV static in the dark era:** the night is clean black; the dark era's strangeness is the passing sheen, not a noise filter. *[Claude's edit, from the director's answers.]*
- **No 2D shortcuts:** no pre-drawn 2D pictures stuck on boards, and no shadows or light painted over in 2D.
- **No lamp fixtures dotted over the rooms** (2026-12-21): room light comes from the built-in strips.
- **No dead or busy start terrain** (2026-12-21, changed 2026-12-22): sparse traces of life, and no fine cracks in which monsters get lost.
- **No tidy insects** (2026-12-21): the basic monster is an asymmetric shard creature, not a six-legged bug.

## 7. Reference pictures (`docs/art/ref/`)

All three are work-in-progress pictures from Fable's entry in look-dev round 3 (the director remembers them as its first pass). They are not among the entry's committed stills.

- `r3_wip_day_preview.webp`: peacetime with the placement preview. The chunky settler look: bevelled wall blocks with clear joints, crates with a deep X, clustered crops, round otters, the stepped white edge of the preview fading inward.
- `r3_wip_night_contrast.png`: a night raid with the lever down. The director's favourite: the light and contrast this document asks for, and the night outside it wants (near-pure black, lit only by real lights). Its west rooms are blacker than allowed; rooms must stay readable under emergency light (3.4).
- `r3_wip_night_dim.webp`: the same frame with more base light. Kept for comparison: the director preferred the high-contrast version.

## 8. Restraint: the director's eye (2026-12-23)

This section holds what the director has said about pictures of the game. It is the measure for every check of a picture. Where sections 1 to 3 ask for more light, detail or colour than this section allows, this section wins *[Claude's reading]*. The verdicts are in `docs/DECISIONS.md`, "2026-12-23 (addendum 11)".

**Too much, in the director's words**
1. **Colours that clash inside the base.** This is the first thing to look for. Many complementary colours side by side are unpleasant to look at, and more so on a small base where everything stands close together.
2. **Strong light around the base** in the dark era.
3. **A generator that shines strongly** on a small base (a little too much).

**Too plain**
4. **A base that looks dead in a fight:** dark and blue-grey all over. Even in a raid the inside stays alive.

**Good, keep**
5. The calm day of look-dev round 5: large, quiet floors, few things in each room, a neutral wall around them.
   *[Claude's reading of why it is good; the director only said that it is.]*
6. The blast of look-dev round 7: heavy, with black smoke. It may be large and loud, because it is short.
7. The brown ground with its cracked relief.
8. Smoke and dust from outside that stop at the base.

**Decided from the pictures that followed (director, 2026-12-23)**
9. The inside of the base uses the earlier colours at about half strength (scheme c).
10. Things of exactly the same kind have the same colour. No six beds in six colours.
11. The shape and colours of every object are chosen by the director, one object after the other. What an earlier model looks like is not a decision.

**How to work with it** *[Claude, from the above]*
- Before adding a colour to the base, take one away. The smaller the base, the fewer colours.
- Strong colour is kept for what lives or needs attention: otters, crops, status lights, the core.
- Headlights and searchlights read as two different lights. Nothing glows evenly around the hull.
- When in doubt between more and less, choose less, but never so little that the inside of the base looks dead.
- A check names what breaks a numbered point above. "It could have more" is not a finding, unless something cannot be seen that the player needs.

### What the director has said about single objects
- Things whose content will change with upgrades are closed: nothing of the gear is seen on the combat rack.
- Things of one use look like one family: all grow racks share the stepped shelf; the freezer is the material rack in white, with power.
- Beds were found too finished: less processed, as if made by hand in an apocalypse; RimWorld is the reference.
- Known things from real life go before inventions: real generators for the generator, a road case and a bin with compartments for the racks.
- The basic turret has one barrel and carries its searchlight on the other side.
