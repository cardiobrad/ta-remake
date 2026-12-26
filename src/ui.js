import { BDEF, UDEF, BUILD_MENU, FACTORY_UNITS, MAPS, mapFairness, unitInfoText } from './defs.js';
import {
  G, newGame, selectedEnts, byId, isBuilder, commander, issueMove, issueAttack,
  issueReclaim, issueRepair, issueAssist, stopUnits, holdUnits, tryPlace, queueFactory,
  cancelQueue, fireDgun, issueFormation
} from './sim/game.js';
import { placementError, snapBuild, world } from './sim/world.js';
import { SFX } from './audio/sfx.js';
import { audio, toggleMute, setVolume, isMuted, getVolume } from './audio/engine.js';
import {
  toggleMusic, setMusicVolume, getMusicVolume, isMusicOn, musicState,
  loadMusicFile, bindMusicDrop, unlockMusic
} from './audio/music.js';
import {
  view, screenToGround, pickEntity, entitiesInScreenRect, setGhost, cameraPanBasis, resize, clampCam, updateCamCorners
} from './render/view.js';
import { drawMinimap, minimapToWorld } from './render/minimap.js';
import { quality, cycleQuality } from './render/quality.js';

export const ui = {
  mapIdx: 0,
  diff: 1,
  edge: true,
  keys: Object.create(null),
  pointer: { x: 0, y: 0, inside: false },
  drag: null,
  form: null,
  started: false
};

const els = Object.create(null);
const $ = (id) => els[id] || (els[id] = document.getElementById(id));
const hudPrev = Object.create(null);
let mmTick = 0;

function setText(id, value) {
  const node = $(id);
  if (!node) return;
  const s = String(value);
  if (hudPrev[id] === s) return;
  hudPrev[id] = s;
  node.textContent = s;
}

function setStyle(id, prop, value) {
  const key = id + ':' + prop;
  if (hudPrev[key] === value) return;
  hudPrev[key] = value;
  $(id).style[prop] = value;
}

export function buildMenu() {
  const grid = $('mapgrid');
  grid.innerHTML = '';
  MAPS.forEach((m, i) => {
    const f = mapFairness(m);
    const b = document.createElement('button');
    b.className = 'mapbtn' + (i === ui.mapIdx ? ' on' : '');
    b.innerHTML = '<span class="mn">' + m.name + '</span><span class="mb">' + m.blurb + '</span><span class="mb">Home metal ' + f.homeP.toFixed(1) + '/s · contested ' + f.contested.toFixed(1) + '/s</span>';
    b.onclick = () => { ui.mapIdx = i; SFX.click(); buildMenu(); };
    grid.appendChild(b);
  });
}

export function bindUI(hooks) {
  buildMenu();
  $('diffseg').onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    ui.diff = +b.dataset.d;
    [...$('diffseg').children].forEach((x) => x.classList.toggle('on', x === b));
    SFX.click();
  };
  $('startbtn').onclick = () => { audio(); startMatch(hooks); };
  $('againbtn').onclick = () => { audio(); startMatch(hooks); };
  $('menubtn').onclick = () => {
    $('endcard').classList.add('hidden');
    $('menu').classList.remove('hidden');
    ui.started = false;
    if (G) G.running = false;
  };
  $('helpbtn').onclick = () => { $('help').classList.remove('hidden'); SFX.click(); };
  $('helpclose').onclick = () => $('help').classList.add('hidden');
  $('fogbtn').onclick = () => { if (G) { G.fog = !G.fog; $('fogbtn').classList.toggle('on', G.fog); view.fogDirty = true; } SFX.click(); };
  $('fogbtn').classList.add('on');
  $('mutebtn').onclick = () => { audio(); const m = toggleMute(); $('mutebtn').textContent = m ? 'MUTED' : 'SOUND'; $('mutebtn').classList.toggle('on', m); if (!m) SFX.click(); };
  $('volslider').addEventListener('input', () => { audio(); setVolume(+$('volslider').value / 100); });
  $('musicbtn').onclick = () => {
    audio();
    unlockMusic();
    $('musicpanel').classList.toggle('hidden');
    SFX.click();
  };
  $('musicbtn').oncontextmenu = (ev) => {
    ev.preventDefault();
    audio();
    const on = toggleMusic();
    $('musicbtn').textContent = on ? 'MUSIC' : 'MUSIC OFF';
    $('musicbtn').classList.toggle('on', on);
  };
  $('musicslider').addEventListener('input', () => {
    audio();
    unlockMusic();
    setMusicVolume(+$('musicslider').value / 100);
  });
  bindMusicDrop($('slot-build'), 'build');
  bindMusicDrop($('slot-battle'), 'battle');
  $('buildpick').onclick = () => $('buildfile').click();
  $('battlepick').onclick = () => $('battlefile').click();
  $('buildfile').onchange = () => { if ($('buildfile').files[0]) loadMusicFile('build', $('buildfile').files[0]); unlockMusic(); };
  $('battlefile').onchange = () => { if ($('battlefile').files[0]) loadMusicFile('battle', $('battlefile').files[0]); unlockMusic(); };
  $('edgebtn').onclick = () => { ui.edge = !ui.edge; $('edgebtn').classList.toggle('on', ui.edge); SFX.click(); };
  $('pausebtn').onclick = () => togglePause();
  $('speedbtn').onclick = () => { if (!G) return; G.speed = G.speed === 1 ? 2 : 1; $('speedbtn').textContent = G.speed + '×'; SFX.click(); };
  $('qbtn').onclick = () => { const mode = cycleQuality(); $('qbtn').textContent = 'Q·' + mode; hooks.onQuality(); SFX.click(); };
  $('homebtn').onclick = () => { const c = commander(0); if (c && G) { G.cam.x = c.x; G.cam.y = c.y; } SFX.click(); };

  const canvas = $('game');
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', (e) => { ui.keys[e.key.toLowerCase()] = false; });

  const mm = $('minimap');
  mm.addEventListener('pointerdown', (e) => {
    if (!G) return;
    const w = minimapToWorld(mm, e);
    if (e.button === 2) {
      const units = selectedEnts().filter((u) => u.kind === 'u');
      if (units.length) issueMove(units, w.x, w.y, G.mode === 'attack', e.shiftKey);
    } else {
      G.cam.x = w.x; G.cam.y = w.y; clampCam();
    }
  });
  mm.addEventListener('contextmenu', (e) => e.preventDefault());
}

function startMatch(hooks) {
  $('menu').classList.add('hidden');
  $('endcard').classList.add('hidden');
  $('help').classList.add('hidden');
  newGame(ui.diff, ui.mapIdx);
  ui.started = true;
  G.mode = null;
  G.placeType = null;
  hooks.onMatch();
  refreshPanel(true);
  SFX.click();
}

function togglePause() {
  if (!G || G.over) return;
  G.paused = !G.paused;
  $('pausedchip').classList.toggle('hidden', !G.paused);
  SFX.click();
}

function canvasPoint(e) {
  const r = view.canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function onDown(e) {
  if (!G || !ui.started) return;
  audio();
  const p = canvasPoint(e);
  ui.pointer.x = p.x; ui.pointer.y = p.y;
  view.canvas.setPointerCapture?.(e.pointerId);
  if (e.button === 0) {
    if (G.mode === 'dgun') {
      const hit = pickEntity(p.x, p.y);
      const gnd = screenToGround(p.x, p.y);
      const cmd = commander(0);
      if (cmd && hit && hit.team === 1) fireDgun(cmd, hit);
      else if (cmd && gnd) fireDgun(cmd, gnd);
      G.mode = null;
      return;
    }
    if (G.placeType) {
      const gnd = screenToGround(p.x, p.y);
      if (!gnd) return;
      const builders = selectedEnts().filter(isBuilder);
      const res = tryPlace(builders, G.placeType, gnd.x, gnd.y, e.shiftKey);
      if (res.ok) SFX.place(res.site.x, res.site.y);
      if (!e.shiftKey) { G.placeType = null; setGhost(null); }
      refreshPanel(true);
      return;
    }
    if (G.mode === 'attack') {
      const hit = pickEntity(p.x, p.y);
      const gnd = screenToGround(p.x, p.y);
      const units = selectedEnts().filter((u) => u.kind === 'u');
      if (hit && hit.team === 1) issueAttack(units, hit, e.shiftKey);
      else if (gnd) issueMove(units, gnd.x, gnd.y, true, e.shiftKey);
      G.attackOnce = true;
      if (!e.shiftKey) G.mode = null;
      return;
    }
    ui.drag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, shift: e.shiftKey, moved: false };
  } else if (e.button === 2) {
    const gnd = screenToGround(p.x, p.y);
    ui.form = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, wx: gnd ? gnd.x : 0, wy: gnd ? gnd.y : 0, shift: e.shiftKey, moved: false };
  }
}

function onMove(e) {
  const p = canvasPoint(e);
  ui.pointer.x = p.x; ui.pointer.y = p.y; ui.pointer.inside = true;
  if (ui.drag) {
    ui.drag.x1 = p.x; ui.drag.y1 = p.y;
    if (Math.hypot(p.x - ui.drag.x0, p.y - ui.drag.y0) > 5) ui.drag.moved = true;
    const box = $('dragbox');
    if (ui.drag.moved) {
      box.classList.remove('hidden');
      const x = Math.min(ui.drag.x0, ui.drag.x1), y = Math.min(ui.drag.y0, ui.drag.y1);
      box.style.left = x + 'px'; box.style.top = y + 'px';
      box.style.width = Math.abs(ui.drag.x1 - ui.drag.x0) + 'px';
      box.style.height = Math.abs(ui.drag.y1 - ui.drag.y0) + 'px';
    }
  }
  if (ui.form) {
    ui.form.x1 = p.x; ui.form.y1 = p.y;
    if (Math.hypot(p.x - ui.form.x0, p.y - ui.form.y0) > 8) ui.form.moved = true;
    const hint = $('formhint');
    if (ui.form.moved) {
      hint.classList.remove('hidden');
      hint.style.left = p.x + 12 + 'px';
      hint.style.top = p.y + 12 + 'px';
      hint.textContent = 'Formation line';
    }
  }
  if (G && G.placeType) updateGhost(p.x, p.y);
}

function onUp(e) {
  $('dragbox').classList.add('hidden');
  $('formhint').classList.add('hidden');
  if (!G || !ui.started) { ui.drag = null; ui.form = null; return; }
  if (ui.drag && e.button === 0) {
    const d = ui.drag;
    ui.drag = null;
    if (d.moved) {
      const picked = entitiesInScreenRect(d.x0, d.y0, d.x1, d.y1);
      if (d.shift) {
        const set = new Set(G.selected);
        picked.forEach((u) => set.add(u.id));
        G.selected = [...set];
      } else G.selected = picked.map((u) => u.id);
      if (picked.length) SFX.select(picked.some((u) => u.type === 'commander'));
    } else {
      const hit = pickEntity(d.x0, d.y0);
      if (hit && hit.wreck) {
        /* click wreck selects nothing new */
      } else if (hit && hit.team === 0) {
        if (d.shift) {
          if (G.selected.includes(hit.id)) G.selected = G.selected.filter((id) => id !== hit.id);
          else G.selected.push(hit.id);
        } else G.selected = [hit.id];
        SFX.select(hit.type === 'commander');
      } else if (!d.shift) {
        G.selected = [];
      }
    }
    refreshPanel(true);
  }
  if (ui.form && (e.button === 2 || e.button === 0)) {
    const f = ui.form;
    ui.form = null;
    if (e.button !== 2 && e.type === 'pointerup' && !f) return;
    if (e.button !== 2) return;
    const units = selectedEnts().filter((u) => u.kind === 'u');
    const factories = selectedEnts().filter((u) => u.kind === 'b' && BDEF[u.type] && BDEF[u.type].factory);
    const g1 = screenToGround(f.x1, f.y1);
    const hit = pickEntity(f.x1, f.y1);
    if (factories.length && g1 && !units.length) {
      factories.forEach((fac) => { fac.rally = { x: g1.x, y: g1.y }; });
      SFX.ack();
      return;
    }
    if (!units.length) return;
    if (f.moved && g1) {
      const g0 = screenToGround(f.x0, f.y0) || { x: f.wx, y: f.wy };
      issueFormation(units, g0.x, g0.y, g1.x, g1.y, G.mode === 'attack', f.shift);
      if (G.mode === 'attack') G.attackOnce = true;
      return;
    }
    if (hit && hit.wreck) {
      const builders = units.filter(isBuilder);
      if (builders.length) issueReclaim(builders, hit.wreck, f.shift);
      return;
    }
    if (hit && hit.team === 1) { issueAttack(units, hit, f.shift); return; }
    if (hit && hit.team === 0) {
      const builders = units.filter(isBuilder);
      if (builders.length && hit.hp < hit.maxhp) { issueRepair(builders, hit); return; }
      if (builders.length && (hit.constructing || (hit.kind === 'b' && BDEF[hit.type].factory))) { issueAssist(builders, hit); return; }
    }
    if (g1) issueMove(units, g1.x, g1.y, G.mode === 'attack', f.shift);
  }
}

function onWheel(e) {
  if (!G) return;
  e.preventDefault();
  const before = screenToGround(ui.pointer.x, ui.pointer.y);
  G.cam.z = Math.max(0.45, Math.min(2.4, G.cam.z * (e.deltaY > 0 ? 0.9 : 1.11)));
  const after = screenToGround(ui.pointer.x, ui.pointer.y);
  if (before && after) {
    G.cam.x += before.x - after.x;
    G.cam.y += before.y - after.y;
    clampCam();
  }
}

function onKey(e) {
  const k = e.key.toLowerCase();
  ui.keys[k] = true;
  if (k === 'm') { audio(); const m = toggleMute(); $('mutebtn').textContent = m ? 'MUTED' : 'SOUND'; }
  if (!G || !ui.started) return;
  if (k === 'escape') {
    if (G.placeType || G.mode) { G.placeType = null; G.mode = null; setGhost(null); }
    else if (G.selected.length) G.selected = [];
    else togglePause();
    refreshPanel(true);
  }
  if (k === 'a') { G.mode = 'attack'; SFX.click(); }
  if (k === 's' && !e.metaKey && !e.ctrlKey) stopUnits(selectedEnts().filter((u) => u.kind === 'u'));
  if (k === 'h') holdUnits(selectedEnts().filter((u) => u.kind === 'u'));
  if (k === 'd') { G.mode = 'dgun'; SFX.click(); }
  if (k === 'c') { const c = commander(0); if (c) { G.selected = [c.id]; G.cam.x = c.x; G.cam.y = c.y; SFX.select(true); refreshPanel(true); } }
  if (k === 'backspace') { G.cam.yaw = 0.35; G.cam.z = 1; }
  if (k === ' ') { e.preventDefault(); togglePause(); }
  if (k === 'q' && e.shiftKey) { /* reserved */ }
}

export function updateCameraInput(dt) {
  if (!G || !ui.started) return;
  const pan = 520 / G.cam.z * dt;
  const basis = cameraPanBasis();
  let mx = 0, my = 0;
  if (ui.keys.arrowleft || ui.keys.a && ui.keys.shift) mx -= 1;
  // Plain A is attack-move; pan with arrows, edge, or when A is not the latest order key.
  if (ui.keys.arrowright) mx += 1;
  if (ui.keys.arrowup) my -= 1;
  if (ui.keys.arrowdown) my += 1;
  if (ui.keys.w) my -= 1;
  if (ui.keys.s && ui.keys.shift) my += 1;
  // Hold-to-pan: WASD pans only while the key stays down and no order letter was a tap.
  // Use dedicated pan: arrows always, WASD pans when held with camera intent via edge too.
  if (ui.keys.a && !G.mode) { /* A sets attack mode on keydown; do not pan */ }
  if (ui.edge && ui.pointer.inside) {
    const m = 14;
    if (ui.pointer.x < m) mx -= 1;
    if (ui.pointer.x > view.width - m) mx += 1;
    if (ui.pointer.y < m) my -= 1;
    if (ui.pointer.y > view.height - m) my += 1;
  }
  if (ui.keys.d && G.mode !== 'dgun') { /* D arms dgun on keydown */ }
  // WASD pan, matching the prototype hold behaviour, except A/S/D taps already issued orders.
  if (ui.keys.w) my -= 1;
  if (ui.keys.a && ui.panA) mx -= 1;
  if (ui.keys.s && ui.panS) my += 1;
  if (ui.keys.d && ui.panD) mx += 1;
  if (ui.keys.q) G.cam.yaw -= dt * 1.3;
  if (ui.keys.e) G.cam.yaw += dt * 1.3;
  if (mx || my) {
    const len = Math.hypot(mx, my) || 1;
    mx /= len; my /= len;
    G.cam.x += (basis.rx * mx + basis.fx * -my) * pan;
    G.cam.y += (basis.ry * mx + basis.fy * -my) * pan;
    clampCam();
  }
}

// Hold WASD to pan after a short delay so taps can still mean orders.
const hold = { a: 0, s: 0, d: 0, w: 0 };
export function tickPanHolds(dt) {
  ['a', 's', 'd'].forEach((k) => {
    if (ui.keys[k]) hold[k] += dt; else hold[k] = 0;
  });
  ui.panA = hold.a > 0.18;
  ui.panS = hold.s > 0.18;
  ui.panD = hold.d > 0.18;
  if (ui.panA && G) G.mode = null;
}

function updateGhost(sx, sy) {
  const gnd = screenToGround(sx, sy);
  if (!gnd || !G.placeType) { setGhost(null); return; }
  const snap = snapBuild(G.placeType, gnd.x, gnd.y);
  const err = placementError(G, G.placeType, snap.x, snap.y);
  setGhost(G.placeType, snap.x, snap.y, !err);
}

let panelSig = '';
export function refreshPanel(force) {
  if (!G) return;
  const sel = selectedEnts();
  const sig = sel.map((e) => e.id + ':' + e.hp.toFixed(0) + ':' + (e.queue ? e.queue.join(',') : '') + ':' + (G.placeType || '') + ':' + (G.mode || '')).join('|');
  if (!force && sig === panelSig) return;
  panelSig = sig;
  const name = $('selname'), desc = $('seldesc'), orders = $('orders'), grid = $('buildgrid'), queue = $('queue');
  orders.innerHTML = '';
  grid.innerHTML = '';
  queue.innerHTML = '';
  if (!sel.length) {
    name.textContent = 'No selection';
    desc.textContent = 'Select your Commander to build. Drag a box to select an army.';
    $('selhpfill').style.transform = 'scaleX(0)';
    $('buildtitle').textContent = 'BUILD';
    return;
  }
  const e = sel[0];
  const d = e.kind === 'b' ? BDEF[e.type] : UDEF[e.type];
  name.textContent = sel.length > 1 ? sel.length + ' units' : d.name;
  desc.textContent = sel.length > 1 ? 'Right-click to move. Right-drag to set a formation line.' : (e.kind === 'u' ? unitInfoText(e.type) : d.desc);
  const hp = sel.reduce((s, x) => s + x.hp, 0) / sel.reduce((s, x) => s + x.maxhp, 0);
  $('selhpfill').style.transform = 'scaleX(' + Math.max(0, hp) + ')';

  const units = sel.filter((x) => x.kind === 'u');
  if (units.length) {
    [['Attack', () => { G.mode = 'attack'; }], ['Stop', () => stopUnits(units)], ['Hold', () => holdUnits(units)]].forEach(([lab, fn]) => {
      const b = document.createElement('button');
      b.className = 'obtn' + (lab === 'Attack' && G.mode === 'attack' ? ' armed' : '');
      b.textContent = lab;
      b.onclick = () => { fn(); SFX.click(); refreshPanel(true); };
      orders.appendChild(b);
    });
  }
  if (sel.some((x) => x.type === 'commander')) {
    const b = document.createElement('button');
    b.className = 'obtn dgun' + (G.mode === 'dgun' ? ' armed' : '');
    b.textContent = 'D-gun';
    b.onclick = () => { G.mode = 'dgun'; refreshPanel(true); };
    orders.appendChild(b);
  }

  const builders = sel.filter(isBuilder);
  const factory = sel.length === 1 && e.kind === 'b' && BDEF[e.type].factory && !e.constructing ? e : null;
  if (builders.length) {
    $('buildtitle').textContent = 'BUILD — click, then place';
    BUILD_MENU.forEach((type) => {
      const bd = BDEF[type];
      const b = document.createElement('button');
      b.className = 'bbtn' + (G.placeType === type ? ' armed' : '');
      b.innerHTML = '<span class="bn">' + bd.name + '</span><span class="bc"><span class="m">' + bd.m + ' metal</span> · <span class="e">' + bd.e + ' energy</span> · ' + bd.bt + 's</span>';
      b.onclick = () => { G.placeType = type; G.mode = null; SFX.click(); refreshPanel(true); };
      grid.appendChild(b);
    });
  } else if (factory) {
    $('buildtitle').textContent = 'PRODUCE — click to queue';
    (FACTORY_UNITS[factory.type] || []).forEach((type) => {
      const ud = UDEF[type];
      const b = document.createElement('button');
      b.className = 'bbtn';
      b.innerHTML = '<span class="bn">' + ud.name + '</span><span class="bc"><span class="m">' + ud.m + ' metal</span> · <span class="e">' + ud.e + ' energy</span> · ' + ud.bt + 's</span>';
      b.onclick = (ev) => { queueFactory(factory, type, ev.shiftKey ? 5 : 1); refreshPanel(true); };
      grid.appendChild(b);
    });
    factory.queue.forEach((type, i) => {
      const chip = document.createElement('button');
      chip.className = 'qchip';
      chip.textContent = UDEF[type].name + (i === 0 && factory.prod ? ' ' + Math.round(factory.prod * 100) + '%' : '');
      chip.onclick = () => { cancelQueue(factory, i); refreshPanel(true); };
      queue.appendChild(chip);
    });
  } else $('buildtitle').textContent = 'BUILD';
}

export function updateHUD() {
  if (!G) return;
  const econ = G.econ;
  const capM = econ ? econ.m.cap : 600;
  const capE = econ ? econ.e.cap : 1200;
  setText('mnum', Math.round(G.metal) + '/' + capM);
  setText('enum', Math.round(G.energy) + '/' + capE);
  setStyle('mbar', 'transform', 'scaleX(' + Math.max(0, Math.min(1, G.metal / capM)) + ')');
  setStyle('ebar', 'transform', 'scaleX(' + Math.max(0, Math.min(1, G.energy / capE)) + ')');
  if (econ) {
    setText('mflow', fmt(econ.m.inc) + ' − ' + fmt(econ.m.exp) + ' = ' + fmt(econ.m.net) + '/s');
    setText('eflow', fmt(econ.e.inc) + ' − ' + fmt(econ.e.exp) + ' = ' + fmt(econ.e.net) + '/s');
    const mcls = 'flow ' + (econ.m.net >= 0 ? 'pos' : 'neg');
    const ecls = 'flow ' + (econ.e.net >= 0 ? 'pos' : 'neg');
    if (hudPrev.mflowCls !== mcls) { hudPrev.mflowCls = mcls; $('mflow').className = mcls; }
    if (hudPrev.eflowCls !== ecls) { hudPrev.eflowCls = ecls; $('eflow').className = ecls; }
    $('resM').classList.toggle('stalled', econ.m.stall);
    $('resE').classList.toggle('stalled', econ.e.stall);
  }
  setText('wind', 'wind ' + Math.round(G.wind));
  const t = G.t | 0;
  const clock = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  setText('clock', clock);
  const army = G.ents.filter((e) => e.team === 0 && e.kind === 'u' && !e.dead).length;
  setText('livestats', clock + ' · Army ' + army + ' · Kills ' + G.kills + ' · Lost ' + G.losses + (quality.mode === 'AUTO' ? ' · Q:' + quality.tier : ''));
  const fps = Math.round(view.fps || 0);
  const draws = (view.perf && view.perf.draws) || 0;
  const tris = (view.perf && view.perf.tris) || 0;
  const pr = ((view.perf && view.perf.pr) || 1).toFixed(2);
  setText('perfhud', fps + ' FPS · ' + draws + ' draws · ' + tris + ' tris · ' + quality.tier + ' · PR ' + pr);
  const alert = $('alert');
  if (G.alertT > 0) { setText('alert', G.alert); setStyle('alert', 'opacity', '1'); }
  else setStyle('alert', 'opacity', '0');

  const done = {
    mex: G.ents.some((e) => e.team === 0 && e.type === 'mex' && !e.dead),
    energy: G.ents.some((e) => e.team === 0 && (e.type === 'solar' || e.type === 'wind') && !e.dead),
    factory: G.ents.some((e) => e.team === 0 && e.kind === 'b' && BDEF[e.type].factory && !e.dead),
    army: G.stats.unitsBuilt >= 5,
    attack: !!G.attackOnce
  };
  let n = 0, cur = true;
  $('objlist').querySelectorAll('li').forEach((li) => {
    const ok = done[li.dataset.obj];
    li.classList.toggle('done', ok);
    li.classList.toggle('cur', !ok && cur);
    const tick = li.querySelector('.tick');
    const mark = ok ? '✓' : '○';
    if (tick.textContent !== mark) tick.textContent = mark;
    if (ok) n++;
    else cur = false;
  });
  setText('objcount', n + '/5');

  if (G.over) {
    $('endcard').classList.remove('hidden');
    setText('endkick', G.won ? 'MISSION COMPLETE' : 'COMMANDER LOST');
    setText('endtitle', G.won ? 'Victory' : 'Defeat');
    setText('endtext', (G.won ? 'The enemy Commander is scrap.' : 'Your Commander was destroyed.') + ' Time ' + clock + '. Kills ' + G.kills + ', losses ' + G.losses + '.');
  }
  updateCamCorners();
  mmTick++;
  if (mmTick === 1 || mmTick % 2 === 0) drawMinimap($('minimap'), view.camCorners);
  refreshPanel(false);
  setText('mutebtn', isMuted() ? 'MUTED' : 'SOUND');
  if (+$('volslider').value !== Math.round(getVolume() * 100)) $('volslider').value = Math.round(getVolume() * 100);
  const ms = musicState();
  setText('musicbtn', isMusicOn() ? 'MUSIC' : 'MUSIC OFF');
  $('musicbtn').classList.toggle('on', isMusicOn());
  if (+$('musicslider').value !== Math.round(getMusicVolume() * 100)) $('musicslider').value = Math.round(getMusicVolume() * 100);
  setText('buildtrack', ms.build || 'No calm track');
  setText('battletrack', ms.battle || 'No combat track');
}

function fmt(v) { return (v >= 0 ? '+' : '') + v.toFixed(1); }

export function onResize() { resize(); }
