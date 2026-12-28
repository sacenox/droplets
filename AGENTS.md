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

## Hard freeze — finish Blood cleanup first

**STOP: Do not work on Stage 4, Stage 5, new levels, audio, or any other feature until every item below lands cleanly in Blood.**

All non-animation Python scripts and non-shell JS logic came out of the repo. Rebuild the following strictly in Blood (with `web/*.js` acting only as a thin WebGL2/WASM shell):

### Runtime systems to redo in Blood (`game/`, exported over WASM)

- [ ] **Camera controller & unified scene navigation:** hero pan/orbit/zoom, cabinet bay focus/pan/zoom, fluid crane transition between tank and 120-drawer wall, and view/projection/lamp matrices.
- [ ] **Raypicking & input router:** pointer ray unprojection against tank play plane, console controls, and cabinet drawers; keyboard/pointer/wheel event dispatch.
- [ ] **Console state & animations:** selected skill, ampoule lift/glow, release-rate knobs, rolling digit counters, button press states (Pause, Fast-Forward, two-step Nuke, Restart, Cabinet, Audio mute), win/loss auto-advance timers, and formatted strings for OUT / IN / TIME readouts (JS only rasterizes Blood strings into textures).
- [ ] **Loupe arm inverse kinematics:** sliding hinge mount, 5-stage telescoping arm transforms, lock/unlock state, and target reticle state.
- [ ] **120-drawer specimen cabinet controller:** drawer slide/bulb/vial fill state, completion/best-save-% tracking, bay lighting, rolling ladder cursor-dodge physics, level titles, studio wall/floor geometry, and packed instance buffer output for WebGL2 instanced draws.
- [ ] **Plaster crumb particles:** simulate falling plaster chunks and emit vertex/index buffers from `Terrain.events` in Blood.

### Art & pipeline tools to redo in Blood / Baku

- [ ] **GLB pivot & bufferView packer** (replacing deleted `art/*/pivots.py`): write node rest translations from Baku inspection JSON and deduplicate GLB bufferViews.
- [ ] **Cabinet layout generator** (replacing deleted `art/cabinet/layout.py`): read Baku inspection JSON + `cabinet-drawer.glb` to emit `layout.json` or compile drawer coordinates directly into `game/`.
- [ ] **Procedural plaster & clay sculpts in Baku/Blood** (replacing deleted `art/cabinet/plaster.py` and `art/environment/clay.py`): author the 12 drawer plaster reliefs and environment clay sculpt directly in Baku/Blood.
- [ ] **GLB texture downscaler** (replacing deleted `scripts/optimize-textures.py`): Blood or ImageMagick shell step for power-of-two GLB textures.

## Remaining pre-Stage-4 pause items (after cleanup)

Resume these only after the Blood cleanup checklist above finishes:

- Verify the floor-to-cornice 120-drawer wall specimen cabinet (4 bays `I`–`IV` × 3 columns × 10 rows, no bottom cupboard; concepts `docs/concepts/09-wall-cabinet-frontal.jpg` and `docs/concepts/08-wall-cabinet-unified.jpg`):
  - **Label plate:** displays the level name.
  - **Glass vial:** tracks completion (blood fill indicates completion and best save %).
  - **Interior bulb:** marks active and focus state only (lights the currently loaded level and the hovered or open drawer).
  - **Rolling ladder:** glides along the brass rail to dodge the mouse cursor so it never gets in the way.
- Verify refined camera controls and fluid gameplay-to-cabinet transitions in the unified scene.
- Fix terrain clipping across droplet animations.
