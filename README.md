# Droplets

![Droplets concept art](docs/concepts/01-gameplay.png)

A browser puzzle game inspired by classic Amiga Lemmings. Guide a crowd of blood droplets through a glass-cased plaster diorama using a 3D aged-brass desk console with no 2D web overlays.

## Status

The repository currently implements the vertical slice through Stage 3:

- Assembled 3D diorama in WebGL2: plaster tank, antique brass desk lamp, interactive brass console with live readouts, articulated optical loupe cursor, drip-chamber spawner, exit glass vial, and wooden specimen cabinet.
- Full classic droplet rig and animation set in `web/models/droplet.glb`.
- 60 Hz integer simulation and destructible cutaway plaster terrain compiled from Blood to WebAssembly (`game/`).
- Playable Levels 1 ("Just Dig!") and 2 ("Only Floaters") with Digger and Floater skills, release-rate control, pause, fast-forward, two-step nuke, win/loss transitions, and horizontal camera panning.

## Run locally

Building `web/droplets.wasm` requires the Blood compiler (`blood`). Serving the app requires Python 3 and a WebGL2-capable browser.

```sh
./scripts/build.sh
./scripts/serve.sh
```

Open `http://127.0.0.1:4188` (pass `?level=1` or `?level=2` to start on a specific level).

Run the simulation tests:

```sh
cd game && blood test
```

## Controls

Interact directly with the 3D brass console and optical loupe, or use keyboard shortcuts:

| Input | Action |
| --- | --- |
| Click tank | Assign selected skill to the droplet under the loupe |
| Click ampoule / `1`–`8` | Select skill slot |
| Rate knobs / `-` `+` | Decrease or increase spawn release rate |
| Pause button / `P` / `Space` | Pause simulation (or continue after level end) |
| Fast-forward button / `F` | Toggle fast-forward |
| Nuke button / `N` | Arm nuke, then press again to detonate all droplets |
| Restart button / `Backspace` | Restart current level |
| Cabinet button / `C` | Toggle specimen cabinet view (`Esc` or `Enter` closes) |
| Audio button / `M` | Toggle mute |
| Drag / `A` `D` / `Left` `Right` | Pan camera horizontally across the tank |
| `Shift`+drag / Wheel / `R` or double-click | Orbit camera, zoom, and reset view |
| `[` `]` | Switch between levels |
| `L` | Lock or unlock the optical loupe |

## Layout

- `game/` — 60 Hz simulation, destructible terrain mask, cutaway plaster mesh, rig, and WebAssembly exports written in Blood
- `web/` — WebGL2 renderer, shaders, GLB loader, scene controller, and exported `.glb` models
- `art/` — Blender and Baku asset pipelines for `environment`, `lamp`, `console`, `props`, `cabinet`, and `droplet`
- `docs/concepts/` — Concept art and visual targets for gameplay, console, specimen cabinet, intro sequence, and droplet animations
- `scripts/` — Build (`build.sh`), static server (`serve.sh`), droplet renders (`droplet.sh`), texture downscaling (`optimize-textures.py`), and art delegation (`art.sh`)
