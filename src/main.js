import { G, update, newGame, commander, selectedEnts, spawn, issueAttack } from './sim/game.js';
import { initView, buildWorldMeshes, renderFrame, applyQuality, view } from './render/view.js';
import { bindUI, updateHUD, updateCameraInput, tickPanHolds, ui } from './ui.js';
import { bindUnlock, setListener, audio } from './audio/engine.js';
import { loadSamples, sampleStats } from './audio/samples.js';
import { autodetectMusic, tickMusic, unlockMusic, musicState } from './audio/music.js';
import { placeBuilding } from './sim/game.js';
import { tickAuto, quality, setQualityMode } from './render/quality.js';
import { updateCamCorners } from './render/view.js';
import { placementError, snapBuild, world, dentTerrain } from './sim/world.js';
import { tryPlace } from './sim/game.js';

const canvas = document.getElementById('game');
initView(canvas);
bindUnlock();
loadSamples();
autodetectMusic();

bindUI({
  onMatch() {
    buildWorldMeshes();
    applyQuality();
  },
  onQuality() { applyQuality(); }
});

let last = performance.now();
let acc = 0;
let hudT = 0;
let fpsFrames = 0;
let fpsTime = 0;

function frame(now) {
  const raw = Math.min(0.05, (now - last) / 1000);
  last = now;
  const frameMs = raw * 1000;
  fpsFrames++;
  fpsTime += raw;
  if (fpsTime >= 0.4) {
    view.fps = fpsFrames / fpsTime;
    fpsFrames = 0;
    fpsTime = 0;
  }
  if (tickAuto(frameMs)) applyQuality();

  tickPanHolds(raw);
  updateCameraInput(raw);

  if (G && ui.started && G.running && !G.paused && !G.over) {
    acc += raw * (G.speed || 1);
    const step = 1 / 30;
    const maxTicks = (G.speed || 1) >= 2 ? 2 : 1;
    let guard = 0;
    while (acc >= step && guard++ < maxTicks) {
      update(step);
      acc -= step;
    }
    if (acc >= step) acc = 0;
  }

  if (G && ui.started) {
    setListener(G.cam, viewWidth());
    renderFrame(raw);
    tickMusic(raw, combatIntensity());
  }

  hudT -= raw;
  if (hudT <= 0) {
    hudT = 0.12;
    if (ui.started) updateHUD();
  }
  requestAnimationFrame(frame);
}

function viewWidth() {
  return canvas.parentElement ? canvas.parentElement.clientWidth : 1100;
}

function combatIntensity() {
  if (!G) return 0;
  let heat = G.projs.length * 0.12;
  for (let i = 0; i < G.parts.length; i++) {
    const k = G.parts[i].kind;
    if (k === 'blast' || k === 'core' || k === 'muzzle' || k === 'shock') heat += 0.08;
  }
  return Math.max(0, Math.min(1, heat));
}

requestAnimationFrame(frame);

window.TA = {
  start(diff, map) {
    audio();
    unlockMusic();
    document.getElementById('menu').classList.add('hidden');
    newGame(diff == null ? 1 : diff, map == null ? 0 : map);
    ui.started = true;
    ui.diff = diff == null ? 1 : diff;
    ui.mapIdx = map == null ? 0 : map;
    buildWorldMeshes();
    applyQuality();
  },
  state() {
    if (!G) return null;
    return {
      t: G.t,
      metal: G.metal,
      energy: G.energy,
      ents: G.ents.filter((e) => !e.dead).length,
      selected: G.selected.slice(),
      over: G.over,
      map: G.map,
      commander: commander(0) ? { x: commander(0).x, y: commander(0).y, hp: commander(0).hp } : null,
      buildings: G.ents.filter((e) => e.team === 0 && e.kind === 'b' && !e.dead).map((e) => e.type),
      enemy: G.ents.filter((e) => e.team === 1 && !e.dead).length,
      projs: G.projs.length,
      decals: G.decals.length,
      parts: G.parts.length,
      quality: quality.tier,
      samples: sampleStats.loaded,
      music: musicState(),
      perf: {
        fps: view.fps,
        draws: view.perf.draws,
        tris: view.perf.tris,
        tier: quality.tier,
        pr: view.perf.pr
      }
    };
  },
  selectCommander() {
    const c = commander(0);
    if (c) G.selected = [c.id];
    return !!c;
  },
  placeNearCommander(type) {
    const c = commander(0);
    if (!c) return { ok: false, err: 'no commander' };
    G.selected = [c.id];
    let x = c.x + 70, y = c.y - 40;
    if (type === 'mex') {
      const spot = world.metalSpots.find((s) => s.zone === 0 && !s.occupied);
      if (spot) { x = spot.x; y = spot.y; }
    }
    const snap = snapBuild(type, x, y);
    const err = placementError(G, type, snap.x, snap.y);
    if (err) return { ok: false, err };
    return tryPlace([c], type, snap.x, snap.y, false);
  },
  orderAttackMove(x, y) {
    const units = selectedEnts().filter((u) => u.kind === 'u');
    units.forEach((u) => { u.order = { type: 'attackmove', x, y }; u.needRepath = true; });
    G.attackOnce = true;
  },
  stageFight() {
    const c = commander(0);
    if (!c || !G) return null;
    const ours = [];
    const foes = [];
    [['tank', -70, 40], ['hammer', -40, 70], ['hammer', -90, 10], ['picket', -20, 90], ['arty', -120, 60]].forEach((u) => {
      ours.push(spawn(u[0], 0, c.x + u[1], c.y + u[2]));
    });
    [['tank', 150, -40], ['hammer', 180, -10], ['hammer', 140, -80], ['tank', 200, -60], ['flak', 170, 10]].forEach((u) => {
      foes.push(spawn(u[0], 1, c.x + u[1], c.y + u[2]));
    });
    ours.forEach((u, i) => issueAttack([u], foes[i % foes.length], false));
    foes.forEach((u, i) => issueAttack([u], ours[i % ours.length], false));
    G.selected = ours.map((u) => u.id);
    G.cam.x = c.x + 40;
    G.cam.y = c.y;
    G.cam.z = 1.55;
    G.fog = false;
    return { ours: ours.length, foes: foes.length };
  },
  stageStress() {
    const c = commander(0);
    if (!c || !G) return null;
    const ours = [];
    const foes = [];
    const kinds = ['tank', 'hammer', 'picket', 'arty', 'flak', 'tank', 'hammer', 'picket'];
    for (let i = 0; i < 22; i++) {
      const col = i % 6, row = (i / 6) | 0;
      ours.push(spawn(kinds[i % kinds.length], 0, c.x - 40 - col * 28, c.y + 30 + row * 26));
      foes.push(spawn(kinds[(i + 3) % kinds.length], 1, c.x + 130 + col * 28, c.y - 20 - row * 26));
    }
    ours.forEach((u, i) => issueAttack([u], foes[i % foes.length], false));
    foes.forEach((u, i) => issueAttack([u], ours[i % ours.length], false));
    G.selected = ours.slice(0, 8).map((u) => u.id);
    G.cam.x = c.x + 50;
    G.cam.y = c.y;
    G.cam.z = 1.2;
    G.fog = false;
    return {
      ours: ours.length,
      foes: foes.length,
      units: G.ents.filter((e) => e.kind === 'u' && !e.dead).length
    };
  },
  perf() {
    return {
      fps: view.fps,
      draws: view.perf.draws,
      tris: view.perf.tris,
      tier: quality.tier,
      pr: view.perf.pr,
      ents: G ? G.ents.filter((e) => !e.dead).length : 0,
      units: G ? G.ents.filter((e) => e.kind === 'u' && !e.dead).length : 0
    };
  },
  stageBase() {
    const c = commander(0);
    if (!c || !G) return null;
    const spots = [
      ['mex', c.x - 80, c.y + 20],
      ['solar', c.x + 70, c.y + 30],
      ['wind', c.x + 20, c.y + 90],
      ['radar', c.x - 20, c.y - 80],
      ['kbotlab', c.x + 110, c.y - 40],
      ['laser', c.x - 120, c.y - 30]
    ];
    const placed = [];
    spots.forEach((s) => {
      const b = placeBuilding(0, s[0], s[1], s[2], s[0] !== 'kbotlab');
      if (s[0] === 'kbotlab') {
        b.constructing = true;
        b.progress = 0.45;
        b.queue = ['picket'];
      } else if (s[0] === 'mex' || s[0] === 'radar' || s[0] === 'solar' || s[0] === 'wind') {
        b.queue = b.queue || [];
      }
      placed.push(b.type);
    });
    const lab = G.ents.find((e) => e.team === 0 && e.type === 'kbotlab' && !e.dead);
    if (lab) {
      c.beam = { x: lab.x, y: lab.y, kind: 'build' };
      lab.constructing = true;
      lab.progress = 0.5;
    }
    G.fog = false;
    G.cam.x = c.x + 10;
    G.cam.y = c.y;
    G.cam.z = 1.35;
    G.cam.yaw = 0.4;
    G.paused = true;
    view.fogDirty = true;
    return { placed };
  },
  primeCombatFx() {
    const c = commander(0);
    if (!c || !G) return null;
    const x = c.x + 88;
    const y = c.y - 28;
    const ours = G.ents.filter((e) => e.team === 0 && e.kind === 'u' && !e.dead);
    ours.slice(0, 4).forEach((u, i) => {
      const a = u.turret || u.angle || 0;
      G.parts.push({
        kind: 'muzzle',
        x: u.x + Math.cos(a) * 18,
        y: u.y + Math.sin(a) * 18,
        t: 0,
        life: 0.22,
        weapon: i % 2 ? 'laser' : 'shell',
        a
      });
    });
    G.projs.push({ kind: 'laser', team: 0, x: c.x + 28, y: c.y + 16, z: 20, vx: 70, vy: -48, vz: 0, ballistic: false, life: 2, tx: x, ty: y });
    G.projs.push({ kind: 'plasma', team: 0, x: c.x + 8, y: c.y + 42, z: 22, vx: 54, vy: -36, vz: 8, ballistic: true, life: 2, tx: x + 10, ty: y - 8 });
    G.projs.push({ kind: 'shell', team: 1, x: c.x + 120, y: c.y - 8, z: 24, vx: -62, vy: 18, vz: 6, ballistic: true, life: 2, tx: c.x + 40, ty: c.y + 10 });
    G.projs.push({ kind: 'missile', team: 1, x: c.x + 108, y: c.y + 36, z: 28, vx: -48, vy: -10, vz: 0, ballistic: false, life: 2, tx: c.x + 20, ty: c.y + 20 });
    for (let i = 0; i < 6; i++) {
      G.parts.push({
        kind: 'smoke',
        x: c.x + 108 - i * 8,
        y: c.y + 36 + i * 2,
        z: 26 + i,
        vx: 0, vy: 0, vz: 2,
        t: 0.08 * i,
        life: 2.2,
        dark: true
      });
    }
    G.parts.push({ kind: 'hit', x, y, t: 0.02, life: 0.16, scale: 0.7, a: 0.4 });
    G.parts.push({ kind: 'shock', x, y, t: 0.12, life: 0.42, scale: 0.62 });
    for (let i = 0; i < 6; i++) {
      const a = -0.4 + i * 0.28;
      G.parts.push({ kind: 'spark', x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, z: 12, vx: Math.cos(a) * 36, vy: Math.sin(a) * 36, t: 0.02, life: 0.35 });
      G.parts.push({ kind: 'debris', x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 6, z: 8, vx: Math.cos(a) * 28, vy: Math.sin(a) * 28, vz: 30, t: 0.04, life: 0.7, scale: 0.8 });
      G.parts.push({ kind: 'smoke', x: x + Math.cos(a) * 10, y: y + Math.sin(a) * 10, z: 16 + (i % 3) * 5, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, vz: 8, t: 0.08, life: 2.6, dark: true });
    }
    for (let i = 0; i < 6; i++) {
      G.parts.push({ kind: 'smoke', x: x - 8 + i * 3, y: y + 6, z: 20 + i * 8, vx: 0.4, vy: -0.2, vz: 5, t: 0.05 * i, life: 2.8, dark: true });
    }
    G.decals.push({ x, y, r: 22, t: 0.15, slag: 1, crater: 1 });
    G.decals.push({ x: x - 78, y: y + 62, r: 18, t: 0.4, slag: 0, crater: 1 });
    G.decals.push({ x: c.x - 36, y: c.y + 108, r: 16, t: 0.22, slag: 1, crater: 1 });
    G.decals.push({ x: c.x + 150, y: c.y + 70, r: 18, t: 0.18, slag: 1, crater: 1 });
    dentTerrain(x, y, 24, 0.14);
    dentTerrain(x - 78, y + 62, 20, 0.12);
    dentTerrain(c.x - 36, c.y + 108, 18, 0.1);
    dentTerrain(x - 46, y + 30, 16, 0.09);
    G.decals.push({ x: x - 46, y: y + 30, r: 14, t: 1.1, slag: 1 });
    G.decals.push({ x: c.x + 36, y: c.y + 52, r: 12, t: 2.2, slag: 0 });
    if (!G.wrecks.some((w) => w.id === 91001)) {
      G.wrecks.push({ id: 91001, x: c.x + 52, y: c.y - 46, metal: 48, max: 48, r: 14, angle: 0.7, type: 'tank', t0: G.t });
    }
    for (let i = 0; i < 4; i++) {
      G.parts.push({ kind: 'smoke', x: c.x + 52, y: c.y - 46, z: 10 + i * 5, vx: 1, vy: -1, vz: 6, t: 0.1 * i, life: 1.8, dark: true });
    }
    G.paused = true;
    return { x, y, parts: G.parts.length, decals: G.decals.length, projs: G.projs.length, wrecks: G.wrecks.length };
  },
  frameShot(kind) {
    const c = commander(0);
    if (!c || !G) return null;
    G.fog = false;
    view.fogDirty = true;
    view.camElev = 0.78;
    if (kind === 'combat') {
      G.fog = false;
      G.cam.x = c.x + 168;
      G.cam.y = c.y - 108;
      G.cam.z = 1.42;
      G.cam.yaw = -0.38;
      view.camElev = 0.38;
    } else if (kind === 'base') {
      G.fog = false;
      G.cam.x = c.x + 8;
      G.cam.y = c.y + 36;
      G.cam.z = 1.42;
      G.cam.yaw = 0.22;
      view.camElev = 0.28;
      const hurt = G.ents.find((e) => e.team === 0 && e.type === 'wind' && !e.dead)
        || G.ents.find((e) => e.team === 0 && e.type === 'solar' && !e.dead);
      if (hurt) {
        hurt.hp = hurt.maxhp * 0.34;
        for (let i = 0; i < 9; i++) {
          G.parts.push({
            kind: 'smoke',
            x: hurt.x + (i % 3) * 5 - 5,
            y: hurt.y + ((i % 2) * 4 - 2),
            z: 24 + i * 8,
            vx: 0.8 + i * 0.14,
            vy: -0.35,
            vz: 5,
            t: 0.04 * i,
            life: 3.6,
            dark: true
          });
        }
        G.parts.push({ kind: 'spark', x: hurt.x + 2, y: hurt.y, z: 18, vx: 14, vy: -6, t: 0, life: 0.6 });
        G.parts.push({ kind: 'spark', x: hurt.x - 2, y: hurt.y + 1, z: 16, vx: -10, vy: 8, t: 0.1, life: 0.55 });
      }
    } else if (kind === 'metal') {
      G.fog = false;
      G.cam.x = c.x + 36;
      G.cam.y = c.y + 8;
      G.cam.z = 1.28;
      G.cam.yaw = -0.48;
      view.camElev = 0.42;
    } else if (kind === 'glacier') {
      G.fog = false;
      G.cam.x = c.x + 150;
      G.cam.y = c.y - 96;
      G.cam.z = 1.08;
      G.cam.yaw = -0.62;
      view.camElev = 0.4;
      G.decals.push({ x: c.x + 18, y: c.y + 78, r: 12, t: 0.04, slag: 1, crater: 1 });
      G.decals.push({ x: c.x - 70, y: c.y + 42, r: 10, t: 0.16, slag: 0, crater: 1 });
      G.decals.push({ x: c.x + 108, y: c.y - 18, r: 9, t: 0.1, slag: 1, crater: 1 });
      G.decals.push({ x: c.x + 36, y: c.y - 64, r: 8, t: 0.22, slag: 0, crater: 1 });
      dentTerrain(c.x + 18, c.y + 78, 14, 0.09);
      dentTerrain(c.x - 70, c.y + 42, 12, 0.07);
      dentTerrain(c.x + 108, c.y - 18, 11, 0.06);
      dentTerrain(c.x + 36, c.y - 64, 10, 0.05);
    } else {
      G.fog = true;
      G.cam.x = c.x + 180;
      G.cam.y = c.y - 120;
      G.cam.z = 0.5;
      G.cam.yaw = 0.78;
      view.camElev = 0.76;
      if (view.scene && view.scene.fog) {
        view.scene.fog.near = 1280;
        view.scene.fog.far = 3100;
      }
    }
    G.paused = true;
    return { x: G.cam.x, y: G.cam.y, z: G.cam.z };
  },
  advance(seconds) {
    if (!G) return null;
    const step = 1 / 30;
    let left = Math.max(0, seconds || 0);
    while (left > 0) {
      update(Math.min(step, left));
      left -= step;
    }
    return this.state();
  },
  setQuality(mode) {
    setQualityMode(mode);
    applyQuality();
    return quality.tier;
  },
  errors: []
};

window.addEventListener('error', (e) => {
  window.TA.errors.push(String(e.message || e.error));
});
window.addEventListener('unhandledrejection', (e) => {
  window.TA.errors.push(String(e.reason));
});
