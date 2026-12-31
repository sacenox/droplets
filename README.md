# Droplets

![Droplets live WebGL2 gameplay diorama](assets/gameplay-diorama.png)

A Lemmings-inspired puzzle game for Web (WebAssembly + WebGL2) and native Linux and Windows desktops (Wayland, X11, Win32, and headless GLES 3.0 / OpenGL 3.3 Core). Guide a crowd of blood droplets through a glass-cased plaster diorama using a 3D aged-brass desk console with no 2D UI overlays.

**Play:** [https://droplets.xonecas.io](https://droplets.xonecas.io)

Built in Blood using [gota](https://github.com/sacenox/gota) `v0.9.2` (`gota.math`, `gota.camera`, `gota.audio`, `gota.rig`, `gota.gltf`, `gota.glb_tools`, `gota.window`, `gota.gl`, `gota.audio_out`, and `gota.native_host`) with single-sourced GLSL ES 3.00 shaders and shared pure-Blood text rasterization across WebGL2, native Linux, and native Windows.

## Run locally

Building `web/droplets.wasm`, `build/droplets-native`, or `build\droplets.exe` requires the Blood compiler (`blood`). Serving the web build locally requires `caddy` and a WebGL2-capable browser.

On Linux (builds both WebAssembly and native Linux):

```sh
./scripts/build.sh
./build/droplets-native
```

On Windows (builds `build\droplets.exe` with Win32, WGL, and WASAPI):

```powershell
pwsh -NoProfile -File scripts\build-windows.ps1
.\build\droplets.exe
```

Useful native flags: `--display auto|wayland|x11|win32|headless`, `--windowed|--borderless|--fullscreen|--mode windowed|borderless|fullscreen`, `--audio auto|pulse|alsa|wasapi|null`, `--level 1..120`, `--view gameplay|cabinet|manual`, `--frames N`, `--dump-png <path>`.

Or serve the web build locally:

```sh
./scripts/serve.sh
```

Open `http://127.0.0.1:4188` (query options: `?level=1`–`120`, `?view=cabinet`, `?view=manual`, `?intro=0` or `?intro=1`).

Run the Blood test suite across the workspace:

```sh
blood test
```

## Controls

Interact directly with the 3D brass console, minimap panel, desk manual, specimen cabinet, and optical loupe, or use keyboard shortcuts:

| Input | Action |
| --- | --- |
| Intro video: `M` / Unmute, click or any key / Skip | Toggle intro audio or skip intro to gameplay |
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

![Droplets 120-level specimen cabinet](assets/gameplay-cabinet.png)

## Layout

- `game/`: 60 Hz simulation, destructible terrain mask, cutaway plaster mesh, traps, rig, scene/camera/console/minimap/cabinet/loupe controllers, SDF text rasterization, and WebAssembly exports written in pure `caps: []` Blood
- `native/`: Native Linux and Windows desktop host (`droplets-native` / `droplets.exe`) running the Blood core in-process on `gota.window`, `gota.gl`, `gota.gltf`, `gota.audio_out`, and `gota.native_host`
- `shaders/`: Canonical GLSL ES 3.00 shader source (`scene.glsl`) synced into both `web/scene-shaders.js` and `native/shaders.blood` via `./scripts/tool.sh sync-shaders`
- `web/`: Thin WebGL2 browser shell (renderer, shaders, GLB loader, WASM bridge), intro video (`intro.mp4`), synthesized SFX (`audio/`), manual page textures (`textures/manual/`), compiled level pack (`levels.bin`), and exported `.glb` models
- `tools/`: Blood asset pipeline tools for compiling the 120-level pack, synthesizing SFX, baking SDF font glyphs, syncing shaders, GLB pivot baking, cabinet layout generation, and texture optimization
- `art/`: Baku (Blood) asset pipelines for `environment`, `lamp`, `console`, `minimap`, `manual`, `props`, `traps`, `cabinet`, `droplet`, and `intro`
- `docs/concepts/`: Concept art and visual targets for gameplay, console, specimen cabinet, intro sequence, and droplet animations
- `scripts/`: Build (`build.sh`, `build-windows.ps1`), static server (`serve.sh`), Baku wrapper targeting the temporary `../Baku` fork (`baku.sh`), Blood tool runner (`tool.sh`), droplet build and renders (`droplet.sh`), screenshots (`shots.sh`), 120-level tier contact sheets (`tier-sheets.sh`), Intel UHD 770 iGPU browser benchmark (`bench.sh`), and art delegation (`art.sh`)

## License

MIT. See [LICENSE](LICENSE).
