# Annihilation — Hybrid 3D

A 1997 Total Annihilation-style real-time strategy game in the browser. The battlefield is a true 3D heightmap with procedural hard-edged units, a tilted RTS camera, streaming metal and energy, layered CC0 plus procedural sound, and an optional local soundtrack.

This is an original fan homage. It is not the original game and uses no original Cavedog, Steam, or BAR assets. See `CREDITS.md` for the CC0 sound files vendored into `public/assets/sfx/`.

## Run

```bash
npm install
npm run dev
```

Open the local URL Vite prints, then deploy your Commander.

## Controls

- WASD, arrows, or screen edge: pan
- Scroll: zoom
- Q / E: rotate camera
- Backspace: reset camera angle and zoom
- Left click / drag: select
- Right click: move, attack, repair, reclaim, assist
- Right drag: formation line
- A: attack-move
- D: Commander D-gun
- Build buttons: ghost placement on the terrain

## Quality

The top-bar quality control cycles `AUTO`, `HIGH`, `MED`, and `LOW`. Pixel ratio never drops below 0.85, and there is no temporal blur.

## Sound

Weapon, impact, explosion, and construction cues layer verified CC0 samples with the procedural Web Audio synth. Pitch and gain vary per shot, voices are stereo-panned, and a master limiter sits on the mix. If a sample is missing, that cue falls back to the synth.

The SOUND button and volume slider unlock audio on the first gesture.

## Music

The MUSIC button opens the local soundtrack slots, and the slider beside it sets music volume. Right-click MUSIC to mute the soundtrack. Drop `.mp3`, `.ogg`, or `.wav` files into the Build and Battle slots, or place files named `build` / `battle` (also `calm`, `combat`, `theme`, `music`, or `track`) in `public/music/build/` and `public/music/battle/`. The mixer crossfades toward the battle track while shots and explosions are active. With no files loaded, music stays silent.
