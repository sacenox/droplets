# Droplets agent guide

A browser puzzle game: guide a crowd of blood droplets through a glass-cased plaster diorama. It borrows the mechanics of Lemmings.

## Guardrails

NO Web panels, or web uis. Match the concept art with 3d controls.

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

## Temporary: Firefox performance investigation (Stage 3 paused)

Firefox Profiler (`162.0.2`, `1280×720`) showed 35.4% of frames exceeding 16.67 ms (`p95 29.91 ms`), with `CanvasRenderer` saturating ~50% of a CPU core via out-of-process WebGL IPC (~2,500 calls/frame, 532 draw calls/frame).

- **Draw calls & shadows:** Collapse the 158 terrain chunk VAOs into a single VBO/IBO (316 draws/frame across shadow + main passes), stop rebuilding static shadow casters (79 draws, 151k tris) every tick, cull closed `cabinet.glb` draws during gameplay (65 prims, 87k tris), skip `burst`/`bubble` draws when unused, and cache texture/material binds (442/frame).
- **Shaders & MSAA:** Simplify `plaster.fragment` (81 3D Voronoi + 21 `noise3` + 16 PCF taps/pixel) and Blocker `droplet.fragment` (108 Voronoi + 32 PCF taps), cap `devicePixelRatio`, and tune 4× MSAA / dual full-screen `blitFramebuffer` resolves.
- **Textures:** Downscale/compress the ~858 MB of uncompressed NPOT RGBA8+mipmap GLB textures (`4096×2816`, `3072×1732`, `2560×2798`) to power-of-two 1K–2K max.
- **CPU/WASM churn:** Gate `syncDirtyChunks()` on `droplets_advance() > 0` (avoids 189 calls/tick to `droplets_terrain_chunk_dirty`, each running a 100-droplet FFI validation loop) and skip idle `setNode()`/`composeTrs()` allocations in `applyCabinet()` and `applyConsole()`.
