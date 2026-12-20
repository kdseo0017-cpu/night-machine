# Night Machine · Astra

A standalone Canvas 2D art study of a 9×9 tracked fortress. Open **index.html** directly in a modern desktop browser. Keep the JavaScript files beside it. No build, server, or package installation is required.

![The eastern breach](frames/siege.png)

| Key | Scene |
| --- | --- |
| 1 | [Overcast](frames/overcast.png) · Drive under warm cabin lamps. |
| 2 | [Transfer](frames/transfer.png) · Follow the alarm, lever, room shutdown and rack change through [anchoring](frames/anchored.png). Allow nine seconds. |
| 3 | [Siege](frames/siege.png) · The east wall is open. |
| 4 | [Breach on the move](frames/breach.png) · A creature gets aboard before [totality](frames/eclipse.png) at seven seconds. |

Press the same key to replay. The bottom controls select scenes, and the lever replays the transition outside scene 4. **Space** pauses time. **H** hides or restores the interface. During totality, hold **S** to stop. Release before 15 seconds to get moving again.

## Rendering

- `paint.js` provides drawing primitives, sprite baking and seeded surface variation.
- `waste.js` generates a scrolling height field and projects body and leg shadows separately into each searchlight.
- `bastion.js` paints the chassis, cabin, treads, weapon mounts and generator.
- `cast.js` builds otter heads, equipment and articulated creature poses. The pose cache pairs each lit sprite with its opaque shadow version.
- `light.js` composites material wear, cabin lighting, flashes, airborne dust and fragments.
- `console.js` draws the lettering, lever and power display. `show.js` drives the shots and input.

All artwork is procedural. The six 1280×720 Chromium captures in `frames/` are output only. The fixed staging and time-based cues are local to the prototype. A production renderer would read deck geometry, equipment, movement, visibility and raid events from the simulation.
