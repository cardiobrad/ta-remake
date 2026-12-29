# Iron Divide: Warfront

A real-time strategy game in a single HTML file, built with Three.js as an homage to the 1997 game Total Annihilation. Lead Vanguard or Foundry across nine battlefields, from highlands and frozen ridges to volcanic ground and island archipelagos. Build your economy, raise an army, and destroy the enemy Commander before yours falls.

## Play offline

1. Open [Iron Divide: Warfront](https://github.com/cardiobrad/ta-remake/blob/titan-arsenal/Iron-Divide-Warfront.html) on GitHub. GitHub cannot display this 63 MB file in the page itself.
2. Use the **Download raw file** button at the top right of the file panel.
3. Open the downloaded `Iron-Divide-Warfront.html` in a desktop web browser. Choose Vanguard or Foundry and a battlefield, then select **Deploy**.

The game runs offline once downloaded, with no installation or build step.

## Getting started

- Open the **Armoury** from the title screen to inspect the units of both armies.
- In **Skirmish**, start by building up metal and energy. In **Frontline**, both sides begin with experimental forces.
- **Tidefall** and **Frost Sound** include naval warfare.
- Press **Esc** during a match to open the menu, where you can save or load a match.

## Controls

| Control | Action |
| --- | --- |
| Left click / drag | Select a unit or squad |
| Double-click | Select matching units in view |
| Right click / drag | Move, attack, assist or form ranks |
| Shift | Add to selection or queue orders |
| Arrows / middle drag | Pan the battlefield |
| Mouse wheel / minimap | Zoom / jump to position |
| A / S / H | Attack-move / stop / hold |
| Space / Tab | Select Commander / cycle factories |
| Ctrl + 1-9 / 1-9 | Save / recall a group |
| D / R | D-gun / reclaim a wreck |
| E | Toggle elevation contours |
| J | Jump to the latest attack |
| N on a silo | Arm a nuclear strike |
| F10 or Pause / Esc | Pause / cancel or open menu |

Open **Controls** in the game for the full field manual.

## Other versions

- [Iron Divide: Titan Arsenal](https://github.com/cardiobrad/ta-remake/blob/main/Iron-Divide-Titan-Arsenal.html) is the previous standalone build. Its editable development source is in [Iron-Divide-Titan-Arsenal-Source.zip](https://github.com/cardiobrad/ta-remake/blob/main/Iron-Divide-Titan-Arsenal-Source.zip).
- The code in the repository's `src` folder belongs to the earlier Hybrid 3D version.

## Earlier Hybrid 3D version

A 1997 Total Annihilation-style real-time strategy game in the browser. The battlefield is a true 3D heightmap with procedural hard-edged units, a tilted RTS camera, streaming metal and energy, layered CC0 plus procedural sound, and an optional local soundtrack.

This is an original fan homage. It is not the original game and uses no original Cavedog, Steam, or BAR assets. See `CREDITS.md` for the CC0 sound files vendored into `public/assets/sfx/`.

### Run

```bash
npm install
npm run dev
```

Open the local URL Vite prints, then deploy your Commander.

### Controls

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

### Quality

The top-bar quality control cycles `AUTO`, `HIGH`, `MED`, and `LOW`. Pixel ratio never drops below 0.85, and there is no temporal blur.

### Sound

Weapon, impact, explosion, and construction cues layer verified CC0 samples with the procedural Web Audio synth. Pitch and gain vary per shot, voices are stereo-panned, and a master limiter sits on the mix. If a sample is missing, that cue falls back to the synth.

The SOUND button and volume slider unlock audio on the first gesture.

### Music

The MUSIC button opens the local soundtrack slots, and the slider beside it sets music volume. Right-click MUSIC to mute the soundtrack. Drop `.mp3`, `.ogg`, or `.wav` files into the Build and Battle slots, or place files named `build` / `battle` (also `calm`, `combat`, `theme`, `music`, or `track`) in `public/music/build/` and `public/music/battle/`. The mixer crossfades toward the battle track while shots and explosions are active. With no files loaded, music stays silent.
