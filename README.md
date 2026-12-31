# Iron Divide — Overwatch 1.1

## Latest playable build — Overwatch 1.1

[**Download Get-Overwatch.zip**](https://github.com/cardiobrad/ta-remake/raw/refs/heads/titan-arsenal/Get-Overwatch.zip), extract it, open `Get-Overwatch.html` and select **Download game**. It verifies and saves the original `Iron-Divide-Overwatch-1.1.html` (100,245,749 bytes). The game itself is one self-contained HTML file and runs offline after download. If you have a repository ZIP, select all 21 files from `Overwatch-1.1-playable/data` in the helper instead.

SHA-256: `71710ceb41706b5a7be4df5c00243ec4f2ed396c22426725ec2de463cff1511b`.

## Previous release — Stormbreak

A real-time strategy game in a single HTML file, built with Three.js as an homage to the 1997 game Total Annihilation. Lead Vanguard or Foundry across nine battlefields, from highlands and frozen ridges to volcanic ground and island archipelagos. Build your economy, raise an army, and destroy the enemy Commander before yours falls.

## Play offline

1. [Download Get-Stormbreak.zip](https://github.com/cardiobrad/ta-remake/raw/refs/heads/titan-arsenal/Get-Stormbreak.zip) and extract it.
2. Open `Get-Stormbreak.html` in your desktop browser and click **Download Game**. The page fetches 99.4 MB from GitHub, verifies the game and saves a single HTML file.
3. Open `Iron-Divide-Stormbreak.html`, choose Vanguard or Foundry, pick a battlefield and select **Deploy**.

If you already have a local copy of this branch, open `Get-Stormbreak.html` and expand **Already downloaded the repository ZIP?** Select all ten files in `Stormbreak-playable/data` to assemble the game offline. Each part is a fragment of the original file. The downloader checks the complete game against its SHA-256 before saving.

The game runs offline once downloaded, with no installation or build step.

Stormbreak adds rolling nuclear clouds, heavier weapon effects, ship wakes and reflections, and more detail across all nine battlefields. To carry over a Forgelight match, export its save as JSON and import it in Stormbreak’s match menu.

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

## Rebuild Stormbreak

[Download the source kit](https://github.com/cardiobrad/ta-remake/raw/refs/heads/titan-arsenal/Iron-Divide-Stormbreak-Source.zip) and extract it beside the downloaded HTML. The kit reuses the assets in that file. With Python 3 and Node.js installed, run `python3 workflow.py` inside the extracted `Stormbreak` folder. Its README covers testing, artwork generation and recording.

## Other versions

- [Iron Divide — Warfront](https://github.com/cardiobrad/ta-remake/blob/titan-arsenal/Iron-Divide-Warfront.html) is the earlier standalone build.
- [Iron Divide: Titan Arsenal](https://github.com/cardiobrad/ta-remake/blob/main/Iron-Divide-Titan-Arsenal.html) is an earlier standalone build. Its editable development source is in [Iron-Divide-Titan-Arsenal-Source.zip](https://github.com/cardiobrad/ta-remake/blob/main/Iron-Divide-Titan-Arsenal-Source.zip).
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
