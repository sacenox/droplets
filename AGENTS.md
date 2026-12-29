# Droplets agent guide

A browser puzzle game: guide a crowd of blood droplets through a glass-cased plaster diorama. It borrows the mechanics of Lemmings.

## Guardrails

- NO Web panels, or web uis. Match the concept art with 3d controls.
- **Blood for everything:** Write all game rules, simulation, destructible terrain, camera state/navigation, console/UI state, specimen cabinet state/picking/ladder physics, loupe kinematics, particle physics, level metadata, rigid 3D modeling (via Baku), and pipeline/asset tooling in Blood (`.blood`).
- **Python ONLY for Blender animations:** Python runs exclusively inside Blender for skeletal rigging and animation (`art/droplet/build.py`) where Blood/Baku lacks animation export. Never write Python for static/rigid geometry, plaster/clay sculpts, GLB post-processing, layout generation, or texture optimization.
- **JavaScript ONLY as a thin browser shell:** `web/*.js` handles only WebGL2 rendering/shaders, GLB/WASM loading, WASM memory/FFI bridging, raw DOM input forwarding, canvas text/texture uploads from Blood data, and Web Audio playback. Never put game state, camera controllers, console state, cabinet state, raypicking, kinematics, level metadata, or particle simulation in JS.
- **Faithful implementation of the lemmings core gameplay and mechanics** Do not add or invent mechanics. Do not port their visuals, we own those with the dropplet theme.
- **Inspect live gameplay screenshots and recordings before declaring done:** Never rely solely on headless tests, code inspection, or offline asset renders to validate visual, animation, camera, collision, or UI changes. Capture and visually inspect close-up screenshots and motion recordings/frame sequences of the running browser game exercising the changed mechanics (spawning, skills, transitions, wall/prop alignment, and clipping) before committing.

## Reference projects

| Project | Useful for |
| --- | --- |
| `../made-with-bloodshot-anim`, `../year-in-blood-anim` | Films made with Blood and Bloodshot |
| https://github.com/andynu/blood-tris | A friend's game with rules in Blood and WebAssembly. `tools/build.ts` shows the build. |
| https://lemmini.de/ | Apache 2.0 licensed implementation with a faithful core loop and mechanics for us to use as an oracle. |
| https://www.neolemmix.com/download.php?program=33 | NeoLemmix zip archive of all 120 Original Lemmings levels (Fun, Tricky, Taxing, Mayhem) in plain-text `.nxlv` format (plus rendered maps at `https://www.neolemmix.com/levelimg/orig/0101.png`–`0430.png`) for adapting level layouts, skill inventories, and pacing to Droplets' scale. |

## 3D art workflow

Run `scripts/art.sh <asset> --brief "<task>" [--contract <file>] [--model <name>]` to delegate 3D modeling, rigging, animation, and Baku lookdev to `claude -p` inside an isolated staging directory. The wrapper excludes `game/`, `web/*.js`, and `.git/`, mounts `docs/concepts/` read-only, and syncs back only `art/<asset>/`, `web/models/<asset>*.glb`, and `build/`.

## Implementation plan

Droplets faithfully reproduces classic Amiga Lemmings mechanics inside a photographed glass-and-plaster diorama. Never invent blood-pooling ground or non-Lemmings skills. Build visuals first so every scene and character matches `docs/concepts/` (INSPECT THEM!) before gameplay logic lands.

1. **Stage 1 — Full 3D assets and assembled scene (no gameplay):** Model and bake every static scene asset in shared `art/environment/` world coordinates (table surface `Z = -5.6`, tank frame `X ∈ [-9.05, 9.05]`, `Y ∈ [-3.55, 3.55]`, `Z ∈ [-3.75, 3.82]`, droplet height `1.0`): antique brass desk lamp, aged-brass Lemmings control console (separate interactive nodes for knobs, eight ampoules, switches, readouts, and 2x2 engraved brass menu keys), in-tank and cursor props (drip-chamber spawner with tube, exit glass vial, brass optical loupe, plaster builder brick), and antique wooden specimen-cabinet level select (`docs/concepts/03-cabinet.png`). Assemble the full static 3D scene in WebGL2 with matched lighting, glass, and framing before adding gameplay.
2. **Stage 2 — All droplet animations and showcase:** Extend `art/droplet/` with every classic Lemmings action and state (Climber, Floater in bubble, Bomber, Blocker with hardened cracked finish, Builder, Basher, Miner, Digger, plus Fall, Splat, and Exit) and build a browser test scene displaying all animation permutations.
3. **Stage 3 — Levels 1 & 2 geometry, destruction, and vertical slice:** Replace the static clay sculpt with a 60 Hz integer destructible terrain mask and dynamic 3D cutaway plaster mesh; implement Levels 1 ("Just Dig!") and 2 ("Only Floaters") with drip-chamber spawning, exit vial accounting, droplet picking, Digger and Floater skills, Pause, Nuke, horizontal camera pan.
4. **Stage 4 — Full classic skill set, level pack, and cabinet select:** Wire all eight classic skills in canonical order, indestructible steel terrain, traps/hazards, and 8 to 12 original levels selectable from the 3D specimen cabinet.
5. **Stage 5 — Ensure core gameplay and game mechanics match the Lemmings game** (use our oracle reference). Do not change art direction, this is simluation work/gameplay not redesigning the game. 
6. **Stage 6 — Audio:** Tactile miniature sound effects.
7. **Stage 7 — Polish:** Performance tuning and blind playtest polish.
8. **Stage 8 — All 120 Original Lemmings maps:** Implement all 120 classic maps across Fun, Tricky, Taxing, and Mayhem using 1:1 Lemmings proportions inside a sliding plaster specimen aperture, wired 1:1 to the 120 cabinet drawers and verified by headless solution replays (see **120-map architecture** below).
9. **Stage 9 — Intro film:** Baku/Bloodshot animated opening sequence matching `docs/concepts/04-intro-drip.png`, `05-intro-chasm.png`, and `06-intro-title.png`.
10. **Stage 10 — Drop Blender/Python droplet rig via temporary Baku fork (`../Baku`):** Fix the remaining Baku rig/morph/GLB export bugs and Blood SDK gaps in our temporary fork at `../Baku`, port `art/droplet/build.py` to Blood so both `web/models/droplet.glb` and `build/droplet-film.blend` build natively via `ba run`, remove Blender/Python from the repo, and report validated untracked bugs upstream (see **Stage 10: Baku fork & Python removal** below).

## 120-map architecture

- **1:1 Lemmings scale and sliding aperture:** Calibrate in-tank simulation and props to classic Lemmings proportions inside the fixed glass tank (`160` vertical cells at `0.042` world units per cell = `6.72` units tall, `~16` droplet heights with droplet height `~0.42` units; `400` visible horizontal cells = `16.80` units wide). Auto-crop empty outer margins so compact levels (`≤ 400` px) sit with zero scrolling. Wider levels (`401–1600` px) scroll horizontally behind the tank glass and clip flush against the inner left and right brass posts while the desk, lamp, console, magnifying loupe, and tank frame remain fixed.
- **Required classic mechanics:** Add 1–4 drip-chamber spawners fed by a horizontal brass manifold rail along the tank roof (using verified Lemmini/Original Lemmings release order), 1–4 glass exit vials sharing the saved count (including drops landing directly on an exit floor), directional one-way terrain cells (`OneWayLeft`, `OneWayRight`) shaded as inlaid brass chevron arrows pressed into the plaster face, variable-width recessed dark liquid hazard troughs for water/lava/acid pits, `MAX_TRAPS = 32` with Lemmini single-victim cooldown behavior on triggered traps, per-level time limits (`1–9` minutes), and `100`-droplet readout support.
- **Data-driven Blood level pack:** Build a Blood tool (`tools/levels.blood`) that reads the NeoLemmix Original Lemmings `.nxlv` structural masks and metadata, deduplicates the `80` unique terrains across `120` level records (with per-level overrides for steel/objects, backwall sculpture niches, trap mappings, and cabinet brass-plate titles), and writes a compact RLE-compressed `web/levels.bin` loaded by `web/engine.js` into `game/`. Import collision geometry and coordinates only—render every surface exclusively in Droplets' plaster, riveted steel, glass, and brass aesthetic.
- **Tier-by-tier verification and cabinet wiring:** Set `LEVEL_COUNT = 120` so cabinet bays I–IV map 1:1 to Fun, Tricky, Taxing, and Mayhem. Verify each 30-level tier with headless Blood structural invariant checks (clearance, flush floors, unattended-loss checks), deterministic solution replays proving all 120 puzzles solve by their intended classic strategies, and WebGL2 contact-sheet visual inspection.

## Stage 10: Baku fork & Python removal

- **Approach and upstream etiquette:** `../Baku` (`sacenox/baku`, forked from `anomalyco/baku` `dev`) is a temporary working fork, not a long-term maintained fork (upstream moves too fast for long-lived forks or PRs). Blood needs no fork. Spend our own time and tokens in `../Baku` to make the Blood droplet pipeline work and validate every bug with certainty. Afterward, file only untracked bugs on `anomalyco/baku` without adding cognitive load: reproduction steps plus a brief note that we temporarily fixed it in our fork. No PRs, no suggested fixes, no priorities, and almost never feature requests (we don't know their roadmap).
- **Bugs to fix and verify in `../Baku`:**
  - Multi-target morph animation export fails in `crates/ba-commands/src/native_assets_ops/animation.rs` (`emit_morph` packs `frames * target_count` floats into `add_channel` with `width = 1`, tripping the `values.len() != times.len() * width` check whenever a mesh animates ≥2 shape keys).
  - glTF skin export in `crates/ba-commands/src/native_assets_ops/gltf_rig.rs` ignores bone roll / `Bone.arm_mat` and fabricates an arbitrary basis from `(head, tail)`, breaking `inverseBindMatrices` and `rest_local` for vertical or rolled bones.
  - Shape key slider bounds are hardcoded to `[0.0, 1.0]` (`crates/ba-core/src/dom/authoring.rs`) and clamped during evaluation (`crates/ba-anim/src/shape.rs`), whereas Droplets needs `Squash ∈ [-1.5, 3.5]` and `Swell ∈ [0.0, 1.5]`.
- **Blood FFI/SDK gaps to wire in `../Baku` (over existing `ba-core` DOM):**
  - Expose Empty/Armature object creation (`ba_scene_add_empty` / `ba_scene_add_armature`) so `Scene.armature_put` (from upstream PR #692) can be called from Blood.
  - Add optional bone `scale` keying to `ba_armature_key_bones` (`crates/ba-ffi/src/armature.rs`) for `spawn`'s `root` scale curve (`animation.rs` already exports bone scale channels).
  - Allow `upsert_nla_layer` (`crates/ba-core/src/dom/animation.rs`) on `Key` datablocks and expose shape-key NLA layer keying in FFI/Blood so `NLA_TRACKS` merges armature and morph clips cleanly.
  - Make NLA strip extrapolation configurable (currently hardcoded to `HOLD_FORWARD`) so staggered film clips in `build/droplet-film.blend` can use `NOTHING`.
- **Droplets port & cleanup:** Port `art/droplet/build.py` (procedural mesh, rig, weights, shape keys, clips, and geometry/contact QA checks) to Blood using `ba run` against `../Baku`, update `scripts/droplet.sh`, `art/traps/build.sh`, and `scripts/art-prompt.txt` to remove Blender/Python, and verify `web/models/droplet.glb` and `build/droplet-film.blend` visually in live gameplay and Baku lookdev renders.

## Issues/Todo

Use the art agent to fix art related issues and then apply the updated art.

- Levels with detailed geometries like 05's pyramid or 09's floor decorations break colision with the droplets.
- All animations need to be redone to the new scale and gamespeed. Add all missing transition animations.
- Fix the hitbox on the skill ampules so they are only clickable in the middle section, so they don't interfere with the loupe clicking on droplets on lower surfaces in the tank.
- To the right on the tank, add a notebook with a manual on how to play. Clicking on it focus the camera on it, tactile buttons to flip pages, hand written notes with sketches style of manual.
- There is a leftover "double clict to reset the view" dev keybind that needs to be removed.
- Ensure 60fps in firefox/chromium
