# Droplets agent guide

A browser puzzle game: guide a crowd of blood droplets through a glass-cased plaster diorama. It borrows the mechanics of Lemmings.

## Guardrails

- NO Web panels, or web uis. Match the concept art with 3d controls.
- **Blood for everything:** Write all game rules, simulation, destructible terrain, camera state/navigation, console/UI state, specimen cabinet state/picking/ladder physics, loupe kinematics, particle physics, level metadata, rigid 3D modeling (via Baku), and pipeline/asset tooling in Blood (`.blood`).
- **Python ONLY for Blender animations:** Python runs exclusively inside Blender for skeletal rigging and animation (`art/droplet/build.py`) where Blood/Baku lacks animation export. Never write Python for static/rigid geometry, plaster/clay sculpts, GLB post-processing, layout generation, or texture optimization.
- **JavaScript ONLY as a thin browser shell:** `web/*.js` handles only WebGL2 rendering/shaders, GLB/WASM loading, WASM memory/FFI bridging, raw DOM input forwarding, canvas text/texture uploads from Blood data, and Web Audio playback. Never put game state, camera controllers, console state, cabinet state, raypicking, kinematics, level metadata, or particle simulation in JS.

## Reference projects

| Project | Useful for |
| --- | --- |
| `../made-with-bloodshot-anim`, `../year-in-blood-anim` | Films made with Blood and Bloodshot |
| https://github.com/andynu/blood-tris | A friend's game with rules in Blood and WebAssembly. `tools/build.ts` shows the build. |

## 3D art workflow

Run `scripts/art.sh <asset> --brief "<task>" [--contract <file>] [--model <name>]` to delegate 3D modeling, rigging, animation, and Baku lookdev to `claude -p` inside an isolated staging directory. The wrapper excludes `game/`, `web/*.js`, and `.git/`, mounts `docs/concepts/` read-only, and syncs back only `art/<asset>/`, `web/models/<asset>*.glb`, and `build/`.

## Implementation plan

Droplets faithfully reproduces classic Amiga Lemmings mechanics inside a photographed glass-and-plaster diorama. Never invent blood-pooling ground or non-Lemmings skills. Build visuals first so every scene and character matches `docs/concepts/` before gameplay logic lands.

1. **Stage 1 — Full 3D assets and assembled scene (no gameplay):** Model and bake every static scene asset in shared `art/environment/` world coordinates (table surface `Z = -5.6`, tank frame `X ∈ [-9.05, 9.05]`, `Y ∈ [-3.55, 3.55]`, `Z ∈ [-3.75, 3.82]`, droplet height `1.0`): antique brass desk lamp, aged-brass Lemmings control console (separate interactive nodes for knobs, eight ampoules, switches, readouts, and 2x2 engraved brass menu keys), in-tank and cursor props (drip-chamber spawner with tube, exit glass vial, brass optical loupe, plaster builder brick), and antique wooden specimen-cabinet level select (`docs/concepts/03-cabinet.png`). Assemble the full static 3D scene in WebGL2 with matched lighting, glass, and framing before adding gameplay.
2. **Stage 2 — All droplet animations and showcase:** Extend `art/droplet/` with every classic Lemmings action and state (Climber, Floater in bubble, Bomber, Blocker with hardened cracked finish, Builder, Basher, Miner, Digger, plus Fall, Splat, and Exit) and build a browser test scene displaying all animation permutations.
3. **Stage 3 — Levels 1 & 2 geometry, destruction, and vertical slice:** Replace the static clay sculpt with a 60 Hz integer destructible terrain mask and dynamic 3D cutaway plaster mesh; implement Levels 1 ("Just Dig!") and 2 ("Only Floaters") with drip-chamber spawning, exit vial accounting, droplet picking, Digger and Floater skills, Pause, Nuke, horizontal camera pan.
4. **Stage 4 — Full classic skill set, level pack, cabinet select, and audio:** Wire all eight classic skills in canonical order, indestructible steel terrain, traps/hazards, 8 to 12 original levels selectable from the 3D specimen cabinet, and tactile miniature sound effects.
5. **Stage 5 — Intro film and polish:** Baku/Bloodshot animated opening sequence matching `docs/concepts/04-intro-drip.png`, `05-intro-chasm.png`, and `06-intro-title.png`, performance tuning, and blind playtest polish.

## Next tasks — Droplet and level clearance/collision fixes

Pause new stage work until these clearance and collision fixes land across `game/`, `art/droplet/`, and level layouts:

- [x] **Full-body and full-height collision probes (`game/droplet.blood`):** Add horizontal body radius (`±0.30 m`) and full-height headroom checks (`0..1.05 m`, 21 cells) to `step_walk`, `step_fall`, and `step_float` so droplets stop before walls instead of burying half their body, never step up into curved/overhanging walls, and account for floater bubble clearance (`radius 0.72 m`).
- [ ] **Align visual plaster mesh with simulation bounds (`game/terrain_mesh.blood`):** Remove or zero out `out_push` on flat floors (and reconcile wall/ceiling contour push against collision bounds) so droplets, traps, and the exit vial sit flush on plaster instead of sinking `~4.3 cm`, and eliminate the `~4.3 cm` floor step and marching-squares rounding gap at plaster–steel/brick seams.
- [ ] **Fix Spawn cling floor clip and Exit leap ceiling/wall crashes (`game/droplet.blood`, `art/droplet/build.py`, `game/terrain.blood`, `game/game.blood`):** Align `SPAWN_CLING_FOOT` and the `spawn` clip so droplets do not stretch `39 cm` through the `y = 0.63` floor on Levels 1, 2, 3, 4, 7, and 11; clear exit ceilings (`+3.35 m` leap apex) across Levels 1, 3, 4 (steel), 5, 6, 7, 9 (steel), 10, and 12; guarantee `>= 1.30 m` right-side clearance on Levels 6, 8, 9, 10, 11, and 12 (or adjust exit leap/trigger) and prevent walkers from passing through the exit vial mesh.
- [ ] **Fix skill carving, building, climbing, and blocking geometry (`game/terrain.blood`, `game/droplet.blood`, `game/game.blood`):** Raise Basher (`17` cells → full walker clearance + forward stroke reach) and Miner tunnel heights and align Miner/Digger cut floors to foot height; widen Digger shafts for visual clearance; align `stamp_brick` to `BUILD_RISER_X = 0.21 m` symmetrically for left/right builders, check full build headroom (`1.18 m`), and stop before stepping into ceilings; fix `step_climb` overhead/rear/thin-wall probes and verify ledge headroom before stepping onto a ledge; make Blockers stop active skills/fallers and prevent snap-back teleports into walls or off ledges.
- [ ] **Fix trap active-phase collision, hitboxes, and pit/ceiling fits (`game/traps.blood`, `game/terrain.blood`, `game/level.blood`):** Keep Press hazardous or solid throughout descent, floor hold (`ticks 8..26`), and low lift, and check resting hammer clearance (`+1.14 m`) against walkers/bombers/builders; align Pins (`±1.05 m`, `h = 0.56 m`) and Burner (`±1.15 m`, `h = 0.34 m`) hitboxes to their meshes; widen tight pits on Levels 3, 7, and 12 so burners clear plaster walls, and raise gallery/slab clearance around both Presses on Level 8.
- [ ] **Increase tight room headroom and add automated clearance checks (`game/terrain.blood`, `game/level_tests.blood`):** Raise low headroom in Level 4 upper terrace (`1.15 m`), Level 11 tier 2 (`1.15 m`), Level 1 lower corridor (`1.35 m`), Level 5 bulkhead overhangs (`0.45 m` pockets), and Level 9 bridge apex (`1.12 m`), and extend `game/level_tests.blood` to verify full-body, exit-arc (`+3.35 m`), spawner-cling, and trap-AABB clearances on all 12 maps.
