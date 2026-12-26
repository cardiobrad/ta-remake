# Credits and asset licenses

This project is an original fan homage. Gameplay code, unit and building meshes, terrain textures, battlefield decals, and the procedural Web Audio synth are original work in this repository.

No Cavedog, Steam, or Beyond All Reason assets are used. No BAR content under the BAR Content License Agreement is used.

## External 3D models

Quaternius Animated Tanks Pack and Animated Mech Pack were inspected and **not vendored**. Both packs are published as CC0 / public domain, but the preview models are rounded, toy-like, and painted in a cartoon style. They do not match the hard-edged 1997 military silhouette this build is aiming for, and mixing them with the procedural units would break visual cohesion. Every unit and building in the game is procedural Three.js geometry written for this project.

- Animated Tanks Pack, Quaternius, CC0: https://quaternius.com/packs/animatedtanks.html and https://poly.pizza/bundle/Animated-Tank-Pack-0tfvbeAJkU
- Animated Mech Pack, Quaternius: https://quaternius.com/packs/animatedmech.html

## Sound effects

Samples are layered with the procedural synth. If a file is missing or fails to decode, that cue falls back to the synth with no error.

### Kenney — Sci-Fi Sounds

- Source: https://opengameart.org/content/sci-fi-sounds
- Download: https://opengameart.org/sites/default/files/sci-fi_sounds.zip
- Author: Kenney (www.kenney.nl)
- License: Creative Commons Zero, CC0 1.0 — http://creativecommons.org/publicdomain/zero/1.0/
- Pack license file vendored at `public/assets/sfx/kenney/License.txt`
- Credit "Kenney.nl" is requested by the author and is not mandatory. It is given here.

Vendored files, copied unmodified from the pack's `Audio/` folder:

- `public/assets/sfx/kenney/laserSmall_000.ogg`
- `public/assets/sfx/kenney/laserSmall_001.ogg`
- `public/assets/sfx/kenney/laserSmall_002.ogg`
- `public/assets/sfx/kenney/laserSmall_003.ogg`
- `public/assets/sfx/kenney/laserSmall_004.ogg`
- `public/assets/sfx/kenney/laserRetro_000.ogg`
- `public/assets/sfx/kenney/laserRetro_001.ogg`
- `public/assets/sfx/kenney/laserRetro_002.ogg`
- `public/assets/sfx/kenney/laserRetro_003.ogg`
- `public/assets/sfx/kenney/laserRetro_004.ogg`
- `public/assets/sfx/kenney/laserLarge_000.ogg`
- `public/assets/sfx/kenney/laserLarge_001.ogg`
- `public/assets/sfx/kenney/laserLarge_002.ogg`
- `public/assets/sfx/kenney/explosionCrunch_000.ogg`
- `public/assets/sfx/kenney/explosionCrunch_001.ogg`
- `public/assets/sfx/kenney/explosionCrunch_002.ogg`
- `public/assets/sfx/kenney/explosionCrunch_003.ogg`
- `public/assets/sfx/kenney/explosionCrunch_004.ogg`
- `public/assets/sfx/kenney/lowFrequency_explosion_000.ogg`
- `public/assets/sfx/kenney/lowFrequency_explosion_001.ogg`
- `public/assets/sfx/kenney/impactMetal_000.ogg`
- `public/assets/sfx/kenney/impactMetal_001.ogg`
- `public/assets/sfx/kenney/impactMetal_002.ogg`
- `public/assets/sfx/kenney/impactMetal_003.ogg`
- `public/assets/sfx/kenney/impactMetal_004.ogg`
- `public/assets/sfx/kenney/forceField_000.ogg`
- `public/assets/sfx/kenney/forceField_001.ogg`
- `public/assets/sfx/kenney/forceField_002.ogg`

### rubberduck — 50 CC0 Sci-Fi SFX

- Source: https://opengameart.org/content/50-cc0-sci-fi-sfx
- Download: https://opengameart.org/sites/default/files/sci-fi-sfx.zip
- Author: rubberduck
- License: Creative Commons Zero, CC0 1.0 — http://creativecommons.org/publicdomain/zero/1.0/

Vendored files, copied unmodified:

- `public/assets/sfx/rubberduck/explosion_01.ogg`
- `public/assets/sfx/rubberduck/explosion_02.ogg`
- `public/assets/sfx/rubberduck/retro_explosion.ogg`
- `public/assets/sfx/rubberduck/retro_laser_01.ogg`
- `public/assets/sfx/rubberduck/retro_laser_02.ogg`
- `public/assets/sfx/rubberduck/rocket_01.ogg`
- `public/assets/sfx/rubberduck/shoot_01.ogg`
- `public/assets/sfx/rubberduck/shoot_02.ogg`
- `public/assets/sfx/rubberduck/beep_01.ogg`
- `public/assets/sfx/rubberduck/terminal_01.ogg`
- `public/assets/sfx/rubberduck/terminal_02.ogg`

### qubodup — Sci-Fi RTS War Unit Sounds

- Source: https://opengameart.org/content/sci-fi-rts-war-unit-sounds
- Download: https://opengameart.org/sites/default/files/qubodup-rts_warsounds_v2.7z
- License: CC0 as of 2024-08-28 (the pack page and the included `info.txt` both state CC0)
- **Not vendored.** The archive contains radio and voice acknowledgement lines (`*.select`, `*.ready`, `*.action`, `*.die`) plus voice templates. Those clips are not weapon, impact, or construction effects, so they were left out of the mixer.

## Music

No soundtrack is bundled. The Music control plays local `.mp3`, `.ogg`, or `.wav` files that the player drops into the Build and Battle slots, or files placed in `public/music/build/` and `public/music/battle/`. With no files loaded, music stays silent.
