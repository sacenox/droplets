# Droplets

![Droplets concept art](docs/concepts/01-gameplay.png)

A browser puzzle game inspired by classic Amiga Lemmings. Guide a crowd of blood droplets through a glass-cased plaster diorama using a 3D aged-brass desk console with no 2D web overlays.

## Run locally

Building `web/droplets.wasm` requires the Blood compiler (`blood`). Serving the app locally requires `caddy` and a WebGL2-capable browser.

```sh
./scripts/build.sh
./scripts/serve.sh
```

Open `http://127.0.0.1:4188` (pass `?level=1` through `?level=120` to start on a specific level).

Run the Blood test suites:

```sh
cd game && blood test
cd tools && blood test
```

## Controls

Interact directly with the 3D brass console, minimap panel, desk manual, specimen cabinet, and optical loupe, or use keyboard shortcuts:

| Input | Action |
| --- | --- |
| Click tank | Assign selected skill to the droplet under the loupe |
| Click ampoule / `1`–`8` | Select skill slot (or focus cabinet bay `1`–`4` in cabinet view) |
| Rate knobs / `-` `+` | Decrease or increase spawn release rate (double-click knob for min/max) |
| Pause button / `P` / `Space` | Pause simulation (`P`, `Space`, or `Enter` continues after level end) |
| Fast-forward button / `F` | Toggle fast-forward |
| Nuke button / `N` | Arm nuke, then press again to detonate all droplets |
| Restart button / `Backspace` | Restart current level |
| Cabinet button / `C` / `Tab` | Toggle specimen cabinet view (`Esc` resets view first, then closes; `Enter` closes) |
| Click manual / `H` | Focus or close the desk manual (`◄` `►` / `←` `→` flip pages, `↩` / `Esc` closes) |
| Audio button / `M` | Toggle mute state |
| Drag / Minimap / `W` `A` `S` `D` / Arrow keys | Pan camera across the tank or cabinet |
| Right-, middle-, or `Shift`+drag / Wheel or `Q` `E` / `R` | Orbit camera, zoom, and reset view |
| `[` `]` | Switch between levels |
| `L` | Lock or unlock the optical loupe |

## Layout

- `game/` — 60 Hz simulation, destructible terrain mask, cutaway plaster mesh, traps, rig, scene/camera/console/minimap/cabinet/loupe controllers, and WebAssembly exports written in Blood
- `web/` — Thin WebGL2 browser shell: renderer, shaders, GLB loader, WASM bridge, and exported `.glb` models
- `tools/` — Blood asset pipeline tools for compiling the 120-level pack, synthesizing SFX, GLB pivot baking, cabinet layout generation, and texture optimization
- `art/` — Baku (Blood) asset pipelines for `environment`, `lamp`, `console`, `minimap`, `manual`, `props`, `traps`, `cabinet`, and `droplet`
- `docs/concepts/` — Concept art and visual targets for gameplay, console, specimen cabinet, intro sequence, and droplet animations
- `scripts/` — Build (`build.sh`), static server (`serve.sh`), Baku wrapper targeting the temporary `../Baku` fork (`baku.sh`), Blood tool runner (`tool.sh`), droplet build and renders (`droplet.sh`), screenshots (`shots.sh`), 120-level tier contact sheets (`tier-sheets.sh`), and art delegation (`art.sh`)
