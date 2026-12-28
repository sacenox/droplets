# Droplets

![Droplets concept art](docs/concepts/01-gameplay.png)

A browser puzzle game inspired by classic Amiga Lemmings. Guide a crowd of blood droplets through a glass-cased plaster diorama using a 3D aged-brass desk console with no 2D web overlays.

## Status

The repository implements Stages 1 through 4:

- Assembled 3D diorama in WebGL2: plaster tank, antique brass desk lamp, interactive brass console with live readouts, articulated optical loupe cursor, drip-chamber spawner, exit glass vial, three traps (pin bed, spirit burner, brass press), and a 120-drawer wall specimen cabinet with a rolling brass ladder.
- Full classic droplet rig and animation set in `web/models/droplet.glb`.
- 60 Hz integer simulation, destructible cutaway plaster terrain with indestructible steel, traps, and scene/camera/console/cabinet/loupe/picking/crumb controllers compiled from Blood to WebAssembly (`game/`).
- All eight classic skills in canonical order (Climber, Floater, Bomber, Blocker, Builder, Basher, Miner, Digger), 12 playable levels selectable from the 3D specimen cabinet, release-rate control, pause, fast-forward, two-step nuke, restart, win/loss transitions, and camera panning.

Next stages in `AGENTS.md`: Stage 5 (Lemmings mechanics parity against Lemmini), Stage 6 (audio), and Stage 7 (intro film and polish).

## Run locally

Building `web/droplets.wasm` requires the Blood compiler (`blood`). Serving the app requires Python 3 and a WebGL2-capable browser.

```sh
./scripts/build.sh
./scripts/serve.sh
```

Open `http://127.0.0.1:4188` (pass `?level=1` through `?level=12` to start on a specific level).

Run the Blood test suites:

```sh
cd game && blood test
cd tools && blood test
```

## Controls

Interact directly with the 3D brass console, specimen cabinet, and optical loupe, or use keyboard shortcuts:

| Input | Action |
| --- | --- |
| Click tank | Assign selected skill to the droplet under the loupe |
| Click ampoule / `1`–`8` | Select skill slot (or focus cabinet bay `1`–`4` in cabinet view) |
| Rate knobs / `-` `+` | Decrease or increase spawn release rate |
| Pause button / `P` / `Space` | Pause simulation (or continue after level end) |
| Fast-forward button / `F` | Toggle fast-forward |
| Nuke button / `N` | Arm nuke, then press again to detonate all droplets |
| Restart button / `Backspace` | Restart current level |
| Cabinet button / `C` / `Tab` | Toggle specimen cabinet view (`Esc` or `Enter` closes) |
| Audio button / `M` | Toggle mute state |
| Drag / `W` `A` `S` `D` / Arrow keys | Pan camera across the tank or cabinet |
| `Shift`+drag / Wheel / `R` or double-click | Orbit camera, zoom, and reset view |
| `[` `]` | Switch between levels |
| `L` | Lock or unlock the optical loupe |

## Layout

- `game/` — 60 Hz simulation, destructible terrain mask, cutaway plaster mesh, traps, rig, scene/camera/console/cabinet/loupe controllers, and WebAssembly exports written in Blood
- `web/` — Thin WebGL2 browser shell: renderer, shaders, GLB loader, WASM bridge, and exported `.glb` models
- `tools/` — Blood asset pipeline tools for GLB pivot baking, cabinet layout generation, and texture optimization
- `art/` — Baku (Blood) and Blender (`droplet`) asset pipelines for `environment`, `lamp`, `console`, `props`, `traps`, `cabinet`, and `droplet`
- `docs/concepts/` — Concept art and visual targets for gameplay, console, specimen cabinet, intro sequence, and droplet animations
- `scripts/` — Build (`build.sh`), static server (`serve.sh`), Baku wrapper (`baku.sh`), Blood tool runner (`tool.sh`), droplet renders (`droplet.sh`), screenshots (`shots.sh`), and art delegation (`art.sh`)
