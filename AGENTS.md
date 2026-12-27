# Droplets agent guide

A browser puzzle game: guide a crowd of blood droplets through a glass-cased plaster diorama. It borrows the mechanics of Lemmings.

## Reference projects

| Project | Useful for |
| --- | --- |
| `../made-with-bloodshot-anim`, `../year-in-blood-anim` | Films made with Blood and Bloodshot |
| https://github.com/andynu/blood-tris | A friend's game with rules in Blood and WebAssembly. `tools/build.ts` shows the build. |

## 3D art workflow

Run `scripts/art.sh <asset> --brief "<task>" [--contract <file>] [--model <name>]` to delegate 3D modeling, rigging, animation, and Baku lookdev to `claude -p` inside an isolated staging directory. The wrapper excludes `game/`, `web/*.js`, and `.git/`, mounts `docs/concepts/` read-only, and syncs back only `art/<asset>/`, `web/models/<asset>*.glb`, and `build/`.

## Implementation plan

Droplets faithfully reproduces classic Amiga Lemmings mechanics inside a photographed glass-and-plaster diorama. Never invent blood-pooling ground or non-Lemmings skills.

1. **Phase 1 — Playable vertical slice:** Levels 1 ("Just Dig!") and 2 ("Only Floaters") with Digger and Floater skills, a 60 Hz integer destructible terrain mask, dynamic 3D cutaway plaster mesh generation, drip-chamber spawning, exit vial accounting, Pause, Nuke, horizontal camera pan, droplet picking, minimap readout, rigid diorama props, and an aged-brass control strip.
2. **Phase 2 — Full classic skill set:** All eight classic Lemmings skills in canonical order (Climber, Floater, Bomber, Blocker, Builder, Basher, Miner, Digger) plus indestructible steel terrain and traps/hazards.
3. **Phase 3 — Diegetic console and lookdev:** Photographed 3D aged-brass control bar, glass skill ampoules holding posed droplets, brass optical loupe, warm desk-lamp shadow lookdev, and thick specimen glass matching `docs/concepts/02-interface.png`.
4. **Phase 4 — Level pack, cabinet select, and audio:** 8 to 12 original puzzle levels across difficulty tiers, antique wooden specimen-cabinet level selection matching `docs/concepts/03-cabinet.png`, and tactile mechanical/miniature sound effects.
5. **Phase 5 — Intro film and polish:** Baku/Bloodshot animated opening sequence matching `docs/concepts/04-intro-drip.png`, `05-intro-chasm.png`, and `06-intro-title.png`, performance tuning, and blind playtest polish.
