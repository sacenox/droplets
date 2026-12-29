# Droplets agent guide

A browser puzzle game: guide a crowd of blood droplets through a glass-cased plaster diorama. It borrows the mechanics of Lemmings.

## Guardrails

- NO Web panels, or web uis. Match the concept art with 3d controls.
- **Blood for everything:** Write all game rules, simulation, destructible terrain, camera state/navigation, console/UI state, specimen cabinet state/picking/ladder physics, loupe kinematics, particle physics, level metadata, 3D modeling/rigging/animation (via Baku), and pipeline/asset tooling in Blood (`.blood`). Never use Python or Blender for 3D art or asset pipelines.
- **JavaScript ONLY as a thin browser shell:** `web/*.js` handles only WebGL2 rendering/shaders, GLB/WASM loading, WASM memory/FFI bridging, raw DOM input forwarding, canvas text/texture uploads from Blood data, and Web Audio playback. Never put game state, camera controllers, console state, cabinet state, raypicking, kinematics, level metadata, or particle simulation in JS.
- **Faithful implementation of the lemmings core gameplay and mechanics** Do not add or invent mechanics. Do not port their visuals, we own those with the dropplet theme.
- **Inspect live gameplay screenshots and recordings before declaring done:** Never rely solely on headless tests, code inspection, or offline asset renders to validate visual, animation, camera, collision, or UI changes. Capture and visually inspect close-up screenshots and motion recordings/frame sequences of the running browser game exercising the changed mechanics (spawning, skills, transitions, wall/prop alignment, and clipping) before committing.
- **Temporary Baku fork (`../Baku`):** `../Baku` (`sacenox/baku`, forked from `anomalyco/baku` `dev`) is a temporary working fork invoked via `./scripts/baku.sh`, not a long-term maintained fork (upstream moves too fast for long-lived forks or PRs). Blood needs no fork. Fix and validate Baku bugs or SDK gaps in `../Baku` as needed, then file only validated untracked bugs on `anomalyco/baku` with concise reproduction steps and a brief note that we temporarily fixed it in our fork—no PRs, no suggested fixes, no priorities, and almost never feature requests, needs the user's sign-off before creating github issues.

## Reference projects

| Project | Useful for |
| --- | --- |
| `../made-with-bloodshot-anim`, `../year-in-blood-anim` | Films made with Blood and Bloodshot |
| https://github.com/andynu/blood-tris | A friend's game with rules in Blood and WebAssembly. `tools/build.ts` shows the build. |
| https://lemmini.de/ | Apache 2.0 licensed implementation with a faithful core loop and mechanics for us to use as an oracle. |
| https://www.neolemmix.com/download.php?program=33 | NeoLemmix zip archive of all 120 Original Lemmings levels (Fun, Tricky, Taxing, Mayhem) in plain-text `.nxlv` format (plus rendered maps at `https://www.neolemmix.com/levelimg/orig/0101.png`–`0430.png`) for adapting level layouts, skill inventories, and pacing to Droplets' scale. |

## 3D art workflow

Run `scripts/art.sh <asset> --brief "<task>" [--contract <file>] [--model <name>]` to delegate 3D modeling, rigging, animation, and Baku lookdev to `claude -p` inside an isolated staging directory. The wrapper excludes `game/`, `web/*.js`, and `.git/`, mounts `docs/concepts/` read-only, and syncs back only `art/<asset>/`, `web/models/<asset>*.glb`, and `build/`.

## Issues/Todo

Use the art agent to fix art related issues and then apply the updated art.

- **Intro film:** Baku/Bloodshot animated opening sequence matching `docs/concepts/04-intro-drip.png`, `05-intro-chasm.png`, and `06-intro-title.png`.
- To the right on the tank, add a notebook with a manual on how to play. Clicking on it focus the camera on it, tactile buttons to flip pages, hand written notes with sketches style of manual.
- Ensure 60fps in firefox/chromium
