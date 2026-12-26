import { WORLD, BDEF, UDEF, MAPS, DIFFS, FACTORY_UNITS } from '../defs.js';
import { clamp, hyp, dist, rnd, approachAngle } from '../util.js';
import {
  world, loadMap, fogInit, fogUpdate, visibleAt, rebuildNav, findPath, beginPathTick,
  nearestSpot, placementError, snapBuild, heightAt, slopeAt, dentTerrain
} from './world.js';
import { SFX } from '../audio/sfx.js';

export let G = null;
let nextId = 1;
const entById = Object.create(null);

export function byId(id) { return entById[id] || null; }
export function def(e) { return e.kind === 'b' ? BDEF[e.type] : UDEF[e.type]; }
export function isBuilder(e) { return !!(e && e.kind === 'u' && UDEF[e.type] && UDEF[e.type].builder); }
export function commander(team) {
  if (!G) return null;
  for (let i = 0; i < G.ents.length; i++) {
    const e = G.ents[i];
    if (e.type === 'commander' && e.team === team && !e.dead) return e;
  }
  return null;
}

function alertMsg(txt) {
  if (!G) return;
  G.alert = txt;
  G.alertT = 3.4;
}

function floatText(x, y, txt, col) {
  G.floats.push({ x, y, txt, col: col || '#fff', t: 0 });
  if (G.floats.length > 24) G.floats.splice(0, G.floats.length - 24);
}

export function spawn(type, team, x, y) {
  const d = UDEF[type];
  const e = {
    id: nextId++, type, kind: 'u', team, x, y, hp: d.hp, maxhp: d.hp, r: d.r,
    angle: team ? 2.4 : -0.7, turret: team ? 2.4 : -0.7, barrel: 0,
    order: { type: 'idle' }, orderQueue: [], queue: [], cool: rnd(0, 0.4),
    targetId: null, buildTarget: null, buildQueue: [], guardId: null,
    flash: 0, dgunCool: 0, walkPh: rnd(0, 9), vx: 0, vy: 0,
    path: null, pathI: 0, needRepath: false, fly: !!d.fly,
    stance: 'will', dead: false, recoil: 0, beam: null
  };
  G.ents.push(e);
  entById[e.id] = e;
  return e;
}

export function placeBuilding(team, type, x, y, instant) {
  const snap = snapBuild(type, x, y);
  const d = BDEF[type];
  const e = {
    id: nextId++, type, kind: 'b', team, x: snap.x, y: snap.y,
    hp: instant ? d.hp : d.hp * 0.08, maxhp: d.hp, r: d.r,
    angle: 0, turret: -0.8, barrel: 0,
    order: { type: 'idle' }, orderQueue: [], queue: [], cool: 0, targetId: null,
    constructing: !instant, progress: instant ? 1 : 0,
    rally: { x: snap.x + (team ? -90 : 90), y: snap.y + 90 },
    flash: 0, spin: rnd(0, 9), prod: 0, repeat: false,
    makerOn: true, makerAutoOff: false, makerActive: false, powered: true,
    dead: false, stance: 'will', recoil: 0
  };
  if (type === 'mex') {
    const s = nearestSpot(e.x, e.y, 70);
    if (s && !s.occupied) { e.x = s.x; e.y = s.y; e.spot = s; s.occupied = e.id; }
  }
  G.ents.push(e);
  entById[e.id] = e;
  rebuildNav(G);
  G.navDirty = false;
  invalidateCrossingPaths(e);
  return e;
}

function pathCrossesBuilding(u, b) {
  const pad = (b.r || 20) + 96;
  if (hyp(u.x - b.x, u.y - b.y) < pad) return true;
  if (!u.path || !u.path.length) return false;
  for (let i = 0; i < u.path.length; i++) {
    const p = u.path[i];
    if (hyp(p.x - b.x, p.y - b.y) < pad) return true;
    if (i > 0) {
      const q = u.path[i - 1];
      const vx = p.x - q.x, vy = p.y - q.y;
      const len2 = vx * vx + vy * vy || 1;
      let t = ((b.x - q.x) * vx + (b.y - q.y) * vy) / len2;
      t = clamp(t, 0, 1);
      if (hyp(q.x + vx * t - b.x, q.y + vy * t - b.y) < pad) return true;
    }
  }
  return false;
}

function invalidateCrossingPaths(b) {
  if (!G) return;
  for (let i = 0; i < G.ents.length; i++) {
    const u = G.ents[i];
    if (u.kind !== 'u' || u.dead || u.fly) continue;
    if (pathCrossesBuilding(u, b)) u.needRepath = true;
  }
}

export function newGame(diff, map) {
  const m = loadMap(map === undefined ? 0 : map);
  nextId = 1;
  for (const k of Object.keys(entById)) delete entById[k];
  G = {
    t: 0, running: true, over: false, paused: false, won: false,
    diff: diff | 0, map: world.mapIdx,
    ents: [], projs: [], wrecks: [], parts: [], floats: [], decals: [], beams: [],
    metal: 520, energy: 1100,
    aiMetal: diff === 2 ? 850 : 520, aiEnergy: diff === 2 ? 1700 : 1100,
    econ: null, aiEcon: null, energyStall: false, defenceFactor: 1,
    wind: 14, windT: 0,
    selected: [], groups: {},
    kills: 0, losses: 0, built: 0,
    cam: { x: m.player.x + 40, y: m.player.y - 30, z: 1.05, yaw: 0.55 },
    mode: null, placeType: null, fog: true,
    alert: '', alertT: 0, alertCmdT: -99, alertBaseT: -99,
    flowM: 0, flowE: 0, stall: 1, shake: 0, fogT: 0, frame: 0, speed: 1,
    navDirty: false, navChanges: [], lowMetalT: -99, lowEnergyT: -99,
    stats: { unitsBuilt: 0, unitsLost: 0, unitsKilled: 0, bldBuilt: 0, metalMined: 0, energyProduced: 0, peakArmy: 0 },
    ai: null
  };
  spawn('commander', 0, m.player.x, m.player.y);
  spawn('commander', 1, m.enemy.x, m.enemy.y);
  if (diff === 2) {
    const ex = m.enemy.x, ey = m.enemy.y;
    const layout = [
      ['solar', -120, -100], ['solar', 120, 80], ['wind', -190, 120],
      ['kbotlab', -120, 30], ['vehplant', 60, -140],
      ['laser', -210, 160], ['laser', -70, 220], ['missile', -140, -200], ['radar', 0, -100]
    ];
    const home = world.metalSpots.filter((s) => s.zone === 1)
      .sort((a, b) => hyp(a.x - ex, a.y - ey) - hyp(b.x - ex, b.y - ey));
    let placed = 0;
    home.forEach((s) => {
      if (placed >= 3) return;
      const clear = layout.every((L) => hyp(s.x - (ex + L[1]), s.y - (ey + L[2])) > BDEF[L[0]].r + BDEF.mex.r + 18)
        && hyp(s.x - ex, s.y - ey) > 86;
      if (clear) { placeBuilding(1, 'mex', s.x, s.y, true); placed++; }
    });
    layout.forEach((L) => placeBuilding(1, L[0], ex + L[1], ey + L[2], true));
    ['hammer', 'hammer', 'picket', 'tank'].forEach((u, i) => {
      const e = spawn(u, 1, ex - 120 + (i % 2) * 90, ey + 140 + Math.floor(i / 2) * 80);
      e.order = { type: 'guard', x: e.x, y: e.y };
    });
  }
  rebuildNav(G);
  fogInit();
  fogUpdate(G, UDEF);
  aiInit();
  G.selected = [commander(0).id];
  return G;
}

function mexYield(e) { return e.spot ? 2.4 * e.spot.q : 0.7; }

function econScan(team) {
  let capM = 600, capE = 1200, m = 0, eInc = 0, mex = 0, hasCmd = false;
  for (let i = 0; i < G.ents.length; i++) {
    const x = G.ents[i];
    if (x.team !== team || x.dead) continue;
    if (x.type === 'commander') hasCmd = true;
    if (x.kind !== 'b' || x.constructing) continue;
    const d = BDEF[x.type];
    if (x.type === 'mex') { capM += 60; const y = mexYield(x); m += y; mex += y; }
    else if (x.type === 'solar') { capE += 120; eInc += 22; }
    else if (x.type === 'wind') { capE += 120; eInc += G.wind; }
    if (d.storeM) capM += d.storeM;
    if (d.storeE) capE += d.storeE;
  }
  if (hasCmd) { m += 1; eInc += 25; }
  if (team === 1) {
    const mult = DIFFS[G.diff].inc;
    m *= mult; eInc *= mult; mex *= mult;
  }
  return { cap: { m: capM, e: capE }, inc: { m, e: eInc, mex } };
}

function builderPower(u) { return UDEF[u.type].builder || 0; }

function assistPower(target) {
  let p = 0;
  for (let i = 0; i < G.ents.length; i++) {
    const u = G.ents[i];
    if (u.dead || u.kind !== 'u' || u.team !== target.team || !isBuilder(u)) continue;
    const helping = u.buildTarget === target.id || (u.order.type === 'assist' && u.order.targetId === target.id);
    if (helping && dist(u, target) < target.r + 95) p += builderPower(u);
  }
  return p;
}

function teamEconomy(team, dt) {
  let stockM = team ? G.aiMetal : G.metal;
  let stockE = team ? G.aiEnergy : G.energy;
  const scan = econScan(team);
  const cap = scan.cap, inc = scan.inc;
  const jobs = [];
  const reclaimJobs = [];
  let radarDemand = 0;
  const makers = [];
  const radars = [];

  for (let i = 0; i < G.ents.length; i++) {
    const e = G.ents[i];
    if (e.team !== team || e.dead) continue;
    if (e.kind === 'b' && e.constructing) {
      const p = assistPower(e);
      if (p > 0) jobs.push({ kind: 'site', ent: e, d: BDEF[e.type], power: p });
    } else if (e.kind === 'b' && BDEF[e.type].factory && e.queue.length) {
      jobs.push({ kind: 'factory', ent: e, d: UDEF[e.queue[0]], power: 1 + assistPower(e) });
    } else if (e.kind === 'b' && BDEF[e.type].maker) makers.push(e);
    else if (e.kind === 'b' && e.type === 'radar') { radarDemand += 8; radars.push(e); }
  }

  const repairBy = Object.create(null);
  const reclaimBy = Object.create(null);
  for (let i = 0; i < G.ents.length; i++) {
    const u = G.ents[i];
    if (u.team !== team || u.kind !== 'u' || u.dead || !isBuilder(u)) continue;
    if (u.order.type === 'repair') {
      const rt = byId(u.order.targetId);
      if (rt && rt.team === team && !rt.dead && rt.hp < rt.maxhp && dist(u, rt) < rt.r + 82) {
        const rj = repairBy[rt.id] || (repairBy[rt.id] = { kind: 'repair', ent: rt, power: 0 });
        rj.power += builderPower(u);
      }
    } else if (u.order.type === 'reclaim') {
      const wr = u.order.wreck;
      const tgt = u.order.targetId ? byId(u.order.targetId) : null;
      if (wr && wr.metal > 0 && hyp(u.x - wr.x, u.y - wr.y) < 86) {
        const key = 'w' + wr.id;
        const wj = reclaimBy[key] || (reclaimBy[key] = { wreck: wr, power: 0 });
        wj.power += builderPower(u);
      } else if (tgt && !tgt.dead && tgt.type !== 'commander' && dist(u, tgt) < tgt.r + 86) {
        const ej = reclaimBy['e' + tgt.id] || (reclaimBy['e' + tgt.id] = { ent: tgt, power: 0 });
        ej.power += builderPower(u);
      }
    }
  }
  Object.keys(repairBy).forEach((k) => {
    const j = repairBy[k];
    j.mRate = 2.2 * j.power; j.eRate = 6 * j.power;
    jobs.push(j);
  });
  let reclaimRate = 0;
  Object.keys(reclaimBy).forEach((k) => {
    const j = reclaimBy[k];
    let remaining;
    if (j.wreck) remaining = j.wreck.metal;
    else {
      const d = def(j.ent);
      remaining = j.ent.constructing ? 0.8 * (d.m || 0) * j.ent.progress : 0.8 * (d.m || 0) * (j.ent.hp / j.ent.maxhp);
    }
    j.rate = Math.min(14 * j.power, remaining / Math.max(dt, 0.001));
    if (j.rate > 0) { reclaimJobs.push(j); reclaimRate += j.rate; }
  });

  let expM = 0, expE = 0;
  jobs.forEach((j) => {
    if (j.kind !== 'repair') { j.mRate = j.d.m / j.d.bt * j.power; j.eRate = j.d.e / j.d.bt * j.power; }
    expM += j.mRate; expE += j.eRate;
  });

  let surplusE = inc.e - radarDemand - expE;
  let makerDemandE = 0;
  makers.forEach((mk) => {
    if (!mk.makerOn) { mk.makerActive = false; return; }
    if (mk.makerAutoOff) {
      if (stockE >= cap.e * 0.25 || surplusE >= 60) mk.makerAutoOff = false;
      else { mk.makerActive = false; return; }
    }
    if (stockE <= 1 && surplusE < 60) { mk.makerAutoOff = true; mk.makerActive = false; return; }
    makerDemandE += 60; surplusE -= 60;
  });

  const availE = inc.e + stockE / Math.max(dt, 0.001);
  const radarActual = Math.min(radarDemand, Math.max(0, availE));
  const afterRadar = Math.max(0, availE - radarActual);
  const makerActualE = Math.min(makerDemandE, Math.max(0, afterRadar - expE));
  const makerActualM = makerActualE / 60;
  const availM = inc.m + reclaimRate + makerActualM + stockM / Math.max(dt, 0.001);
  const scaleM = expM > 0 ? clamp(availM / expM, 0, 1) : 1;
  const scaleE = expE > 0 ? clamp((afterRadar - makerActualE) / expE, 0, 1) : 1;
  const scale = Math.min(scaleM, scaleE);
  const totalIncM = inc.m + reclaimRate + makerActualM;
  const totalExpM = expM * scale;
  const totalExpE = expE * scale + radarActual + makerActualE;
  const netM = totalIncM - totalExpM;
  const netE = inc.e - totalExpE;
  let newM = stockM + netM * dt, newE = stockE + netE * dt;
  let wasteM = 0, wasteE = 0;
  if (newM > cap.m) { wasteM = (newM - cap.m) / dt; newM = cap.m; }
  if (newE > cap.e) { wasteE = (newE - cap.e) / dt; newE = cap.e; }
  if (newM < 0) newM = 0;
  if (newE < 0) newE = 0;
  if (team) { G.aiMetal = newM; G.aiEnergy = newE; }
  else {
    G.metal = newM; G.energy = newE;
    G.stats.metalMined += inc.mex * dt;
    G.stats.energyProduced += inc.e * dt;
  }
  makers.forEach((mk) => { mk.makerActive = !!(mk.makerOn && !mk.makerAutoOff && makerActualE > 0.01); });
  radars.forEach((e) => { if (!e.constructing) e.powered = radarDemand ? radarActual / radarDemand > 0.5 : true; });

  reclaimJobs.forEach((j) => {
    const got = j.rate * dt;
    if (j.wreck) {
      j.wreck.metal -= got;
      if (team === 0 && visibleAt(G, j.wreck.x, j.wreck.y)) SFX.nano('reclaim', j.wreck.x, j.wreck.y);
      nanoSpray(j.wreck.x, j.wreck.y);
      if (j.wreck.metal <= 0.01) {
        j.wreck.metal = 0;
        if (team === 0) { SFX.reclaimed(j.wreck.x, j.wreck.y); floatText(j.wreck.x, j.wreck.y - 24, 'Reclaimed', '#b0bec5'); }
      }
    } else {
      const d = def(j.ent);
      const perHp = d.m ? 0.8 * d.m / j.ent.maxhp : 0;
      if (perHp > 0) j.ent.hp -= got / perHp;
      if (team === 0 && visibleAt(G, j.ent.x, j.ent.y)) SFX.nano('reclaim', j.ent.x, j.ent.y);
      if (j.ent.hp <= 0.5) {
        j.ent.noWreck = true;
        kill(j.ent, team);
      }
    }
  });

  jobs.forEach((j) => {
    if (j.kind === 'site') {
      const site = j.ent;
      site.progress += dt / j.d.bt * j.power * scale;
      site.hp = Math.min(site.maxhp, site.maxhp * (0.08 + 0.92 * Math.min(1, site.progress)));
      if (team === 0 && visibleAt(G, site.x, site.y)) SFX.nano('build', site.x, site.y);
      nanoSpray(site.x, site.y);
      if (site.progress >= 1) {
        site.constructing = false; site.progress = 1; site.hp = site.maxhp;
        if (team === 0) {
          G.built++; G.stats.bldBuilt++;
          SFX.built(site.x, site.y);
          floatText(site.x, site.y - 40, BDEF[site.type].name + ' online', '#ffe082');
        }
        G.ents.forEach((b) => {
          if (b.buildTarget === site.id) {
            b.buildTarget = null;
            advanceBuildQueue(b);
            if (!b.buildTarget && b.order.type === 'build') advanceOrderQueue(b);
          }
        });
      }
    } else if (j.kind === 'factory') {
      const f = j.ent;
      f.prod = (f.prod || 0) + dt / j.d.bt * j.power * scale;
      if (f.prod >= 1) {
        f.prod = 0;
        const type = f.queue.shift();
        if (f.repeat) f.queue.push(type);
        const ex = exitPoint(f);
        const u = spawn(type, team, ex.x, ex.y);
        if (team === 0) {
          G.stats.unitsBuilt++;
          issueMove([u], f.rally.x, f.rally.y, false, false, true);
          SFX.ready(f.x, f.y);
          floatText(f.x, f.y - f.r - 14, UDEF[type].name + ' ready', '#a5d6a7');
        } else {
          u.order = { type: 'move', x: f.rally.x + rnd(-40, 40), y: f.rally.y + rnd(-30, 30) };
          u.needRepath = true;
        }
      }
    } else if (j.kind === 'repair') {
      const was = j.ent.hp < j.ent.maxhp;
      j.ent.hp = Math.min(j.ent.maxhp, j.ent.hp + 50 * j.power * scale * dt);
      if (team === 0 && visibleAt(G, j.ent.x, j.ent.y)) SFX.nano('repair', j.ent.x, j.ent.y);
      nanoSpray(j.ent.x, j.ent.y);
      if (was && j.ent.hp >= j.ent.maxhp && team === 0) SFX.repairDone(j.ent.x, j.ent.y);
    }
  });

  const econ = {
    m: { inc: totalIncM, exp: totalExpM, net: netM, waste: wasteM, stall: scaleM < 0.99, cap: cap.m, stock: newM },
    e: { inc: inc.e, exp: totalExpE, net: netE, waste: wasteE, stall: scaleE < 0.99, cap: cap.e, stock: newE },
    scale
  };
  if (team === 0) {
    G.econ = econ; G.flowM = netM; G.flowE = netE; G.stall = scale;
    G.energyStall = econ.e.stall;
    G.defenceFactor = G.energyStall ? clamp(inc.e / Math.max(1, expE + radarDemand), 0.3, 1) : 1;
    if (G.running && G.t > 8) {
      if (G.metal < 40 && G.t - G.lowMetalT > 22) { G.lowMetalT = G.t; SFX.lowMetal(); alertMsg('LOW METAL'); }
      if ((G.energy < 80 || econ.e.stall) && G.t - G.lowEnergyT > 22) { G.lowEnergyT = G.t; SFX.lowEnergy(); alertMsg('LOW ENERGY — BUILD SOLAR / WIND'); }
    }
  } else G.aiEcon = econ;
}

function exitPoint(f) {
  return { x: f.x, y: f.y + f.r + 28 };
}

function clearPath(u) {
  u.path = null; u.pathI = 0; u.needRepath = true;
}

export function setPath(e, tx, ty) {
  if (e.fly) { e.needRepath = false; e.path = [{ x: tx, y: ty }]; e.pathI = 0; return; }
  const res = findPath(e.x, e.y, tx, ty);
  if (!res) { e.needRepath = true; return; }
  e.needRepath = false;
  e.path = res.pts;
  e.pathI = 0;
}

function follow(e, dest, arrive, dt) {
  if (!e.path || e.needRepath || !e.path.length) setPath(e, dest.x, dest.y);
  if (!e.path || !e.path.length) {
    e.vx = 0; e.vy = 0;
    return false;
  }
  const wp = e.path[Math.min(e.pathI, e.path.length - 1)];
  const last = e.pathI >= e.path.length - 1;
  const tx = last ? dest.x : wp.x;
  const ty = last ? dest.y : wp.y;
  const dx = tx - e.x, dy = ty - e.y;
  const d = hyp(dx, dy);
  if (d < (last ? arrive : 16)) {
    if (!last) { e.pathI++; return false; }
    e.vx = 0; e.vy = 0;
    return true;
  }
  const sl = slopeAt(e.x, e.y);
  const slow = e.fly ? 1 : clamp(1 - heightAt(e.x, e.y) * 0.22 - sl.mag * 0.35, 0.55, 1);
  const spd = UDEF[e.type].speed * slow;
  e.vx = dx / d * spd;
  e.vy = dy / d * spd;
  e.angle = Math.atan2(dy, dx);
  e.x = clamp(e.x + e.vx * dt, 12, WORLD.w - 12);
  e.y = clamp(e.y + e.vy * dt, 12, WORLD.h - 12);
  e.walkPh += dt * (e.fly ? 8 : spd * 0.12);
  return false;
}

function separate() {
  const units = G.ents.filter((e) => e.kind === 'u' && !e.dead && !e.fly);
  for (let i = 0; i < units.length; i++) {
    const a = units[i];
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = hyp(dx, dy) || 0.001;
      const min = a.r + b.r + 2;
      if (d < min) {
        const push = (min - d) * 0.5;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

export function issueMove(units, x, y, attackMove, queue, quiet) {
  const movers = [];
  units.forEach((u, i) => {
    if (!u || u.dead || u.kind !== 'u') return;
    const ox = ((i % 4) - 1.5) * 22;
    const oy = (Math.floor(i / 4) - 0.5) * 22;
    const ord = { type: attackMove ? 'attackmove' : 'move', x: clamp(x + ox, 20, WORLD.w - 20), y: clamp(y + oy, 20, WORLD.h - 20) };
    if (queue && u.order.type !== 'idle') u.orderQueue.push(ord);
    else {
      u.order = ord; u.orderQueue = []; u.targetId = null; u.buildTarget = null; u.guardId = null;
      clearPath(u);
      movers.push({ u, ox, oy, ord });
    }
  });
  const ground = movers.filter((m) => !m.u.fly);
  if (ground.length > 1) {
    let cx = 0, cy = 0;
    ground.forEach((m) => { cx += m.u.x; cy += m.u.y; });
    cx /= ground.length; cy /= ground.length;
    const shared = findPath(cx, cy, x, y, true);
    if (shared) {
      ground.forEach((m) => {
        m.u.path = shared.pts.map((p, idx) => {
          const last = idx === shared.pts.length - 1;
          return {
            x: clamp((last ? m.ord.x : p.x + m.ox), 12, WORLD.w - 12),
            y: clamp((last ? m.ord.y : p.y + m.oy), 12, WORLD.h - 12)
          };
        });
        m.u.pathI = 0;
        m.u.needRepath = false;
      });
    }
  }
  if (!quiet && units.length) {
    if (attackMove) SFX.attack();
    else SFX.ack();
  }
}

export function issueFormation(units, ax, ay, bx, by, attackMove, queue) {
  const n = units.length;
  if (n < 2) { issueMove(units, bx, by, attackMove, queue); return; }
  const dx = bx - ax, dy = by - ay;
  const len = hyp(dx, dy) || 1;
  const nx = dx / len, ny = dy / len;
  const spacing = Math.max(28, len / Math.max(1, n - 1));
  const face = Math.atan2(ny, nx) + Math.PI / 2;
  units.forEach((u, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const px = ax + nx * spacing * (n - 1) * t;
    const py = ay + ny * spacing * (n - 1) * t;
    const ord = { type: attackMove ? 'attackmove' : 'move', x: px, y: py, face };
    if (queue && u.order.type !== 'idle') u.orderQueue.push(ord);
    else { u.order = ord; u.orderQueue = []; u.targetId = null; clearPath(u); }
  });
  if (attackMove) SFX.attack(); else SFX.ack();
}

export function issueAttack(units, target, queue) {
  units.forEach((u) => {
    if (!u || u.dead) return;
    const w = def(u).weapon;
    if (!w && u.kind === 'u') return;
    const ord = { type: 'attack', targetId: target.id, x: target.x, y: target.y };
    if (queue && u.order && u.order.type !== 'idle') u.orderQueue.push(ord);
    else { u.order = ord; u.targetId = target.id; u.orderQueue = []; clearPath(u); }
  });
  SFX.attack();
}

export function issueReclaim(units, wreck, queue) {
  units.forEach((u) => {
    if (!isBuilder(u)) return;
    const ord = { type: 'reclaim', wreck, x: wreck.x, y: wreck.y };
    if (queue) u.orderQueue.push(ord);
    else { u.order = ord; u.orderQueue = []; clearPath(u); }
  });
  SFX.ack();
}

export function issueRepair(units, target) {
  units.forEach((u) => {
    if (!isBuilder(u)) return;
    u.order = { type: 'repair', targetId: target.id, x: target.x, y: target.y };
    u.orderQueue = [];
    clearPath(u);
  });
  SFX.ack();
}

export function issueAssist(units, target) {
  units.forEach((u) => {
    if (!isBuilder(u)) return;
    u.order = { type: 'assist', targetId: target.id, x: target.x, y: target.y };
    u.buildTarget = target.constructing ? target.id : null;
    clearPath(u);
  });
  SFX.ack();
}

export function stopUnits(units) {
  units.forEach((u) => {
    u.order = { type: 'idle' }; u.orderQueue = []; u.targetId = null; u.guardId = null;
    u.buildTarget = null; u.path = null; u.vx = 0; u.vy = 0;
  });
  SFX.stop();
}

export function holdUnits(units) {
  units.forEach((u) => {
    u.order = { type: 'hold' }; u.orderQueue = []; u.guardId = null; u.path = null; u.vx = 0; u.vy = 0;
  });
  SFX.hold();
}

function advanceOrderQueue(e) {
  if (e.orderQueue && e.orderQueue.length) {
    e.order = e.orderQueue.shift();
    e.targetId = e.order.targetId || null;
    clearPath(e);
  } else {
    e.order = { type: 'idle' };
    e.targetId = null;
  }
}

function advanceBuildQueue(b) {
  if (!b.buildQueue || !b.buildQueue.length) return;
  const id = b.buildQueue.shift();
  const site = byId(id);
  if (site && site.constructing) {
    b.buildTarget = site.id;
    b.order = { type: 'build', targetId: site.id, x: site.x, y: site.y };
    clearPath(b);
  }
}

export function tryPlace(builders, type, x, y, queue) {
  const snap = snapBuild(type, x, y);
  const err = placementError(G, type, snap.x, snap.y);
  if (err) { SFX.error(); return { ok: false, err }; }
  const site = placeBuilding(0, type, snap.x, snap.y, false);
  SFX.buildStart(site.x, site.y);
  const crew = builders.filter(isBuilder);
  crew.forEach((b, i) => {
    if (queue && (b.buildTarget || b.order.type === 'build')) b.buildQueue.push(site.id);
    else if (i === 0 || !queue) {
      b.buildTarget = site.id;
      b.order = { type: 'build', targetId: site.id, x: site.x, y: site.y };
      b.orderQueue = [];
      clearPath(b);
    }
  });
  return { ok: true, site };
}

export function queueFactory(f, type, n) {
  if (!f || f.constructing || !BDEF[f.type].factory) return;
  const list = FACTORY_UNITS[f.type] || [];
  if (list.indexOf(type) < 0) return;
  const count = n || 1;
  for (let i = 0; i < count; i++) {
    if (f.queue.length >= 40) break;
    f.queue.push(type);
  }
  SFX.click();
}

export function cancelQueue(f, index) {
  if (!f || index < 0 || index >= f.queue.length) return;
  if (index === 0 && f.prod > 0) {
    const d = UDEF[f.queue[0]];
    const cap = econScan(f.team).cap;
    if (f.team === 0) {
      G.metal = Math.min(cap.m, G.metal + d.m * f.prod);
      G.energy = Math.min(cap.e, G.energy + d.e * f.prod);
    }
    f.prod = 0;
  }
  f.queue.splice(index, 1);
  SFX.click();
}

function airFactor(w, o) { return o.fly ? (w.air !== undefined ? w.air : 0.4) : 1; }

function canEngage(e, o) {
  const w = def(e).weapon;
  if (!w) return false;
  if (e.type === 'arty' && o.fly) return false;
  return true;
}

function acquire(e) {
  const w = def(e).weapon;
  if (!w || e.constructing) return null;
  let best = null, bestScore = 1e18;
  const range = Math.max(w.range, (UDEF[e.type] && UDEF[e.type].los) || w.range);
  for (let i = 0; i < G.ents.length; i++) {
    const o = G.ents[i];
    if (o.dead || o.team === e.team || o.hp <= 0) continue;
    if (!canEngage(e, o)) continue;
    if (e.team === 0 && G.fog && !visibleAt(G, o.x, o.y) && !(o.kind === 'u' && radarSees(o))) continue;
    const d = dist(e, o);
    if (d > range) continue;
    if (w.minRange && d < w.minRange) continue;
    let score = d;
    if (o.type === 'wall') score += 400;
    if (e.type === 'flak' && o.fly) score -= 180;
    if (e.type === 'arty' && o.kind === 'b') score -= 80;
    if (score < bestScore) { bestScore = score; best = o; }
  }
  return best;
}

function radarSees(o) {
  if (!radarOnLocal()) return false;
  return o.kind === 'u';
}
function radarOnLocal() {
  return G.ents.some((e) => e.team === 0 && !e.dead && ((e.type === 'radar' && !e.constructing && e.powered !== false) || e.type === 'seer'));
}

function weaponCool(e, w) {
  if (e.kind === 'b' && (e.type === 'laser' || e.type === 'missile')) return w.rate / Math.max(0.15, G.defenceFactor);
  return w.rate;
}

function muzzlePoint(e) {
  const a = e.turret || e.angle;
  return { x: e.x + Math.cos(a) * (e.r * 0.8), y: e.y + Math.sin(a) * (e.r * 0.8) };
}

function fire(e, target) {
  const w = def(e).weapon;
  e.cool = weaponCool(e, w);
  e.recoil = 1;
  let dmg = w.dmg * airFactor(w, target);
  if (target.kind === 'b' && w.vsBuilding) dmg *= w.vsBuilding;
  const m = muzzlePoint(e);
  const tx = target.x, ty = target.y;
  addProj({
    x: m.x, y: m.y, team: e.team, srcId: e.id, srcType: e.type,
    targetId: target.id, dmg, kind: w.kind, splash: w.splash || 0,
    life: 3.4, tx, ty, speed: w.speed
  });
  if (visibleAt(G, e.x, e.y) || e.team === 0) SFX.weapon(e);
  G.parts.push({ kind: 'muzzle', x: m.x, y: m.y, t: 0, life: 0.11, team: e.team, weapon: w.kind, a: e.turret || e.angle || 0 });
}

export function fireDgun(cmd, target) {
  if (!cmd || cmd.type !== 'commander' || cmd.dgunCool > 0) return false;
  if (G.energy < 400 && cmd.team === 0) { SFX.error(); alertMsg('D-GUN NEEDS 400 ENERGY'); return false; }
  if (cmd.team === 0) G.energy -= 400;
  else G.aiEnergy = Math.max(0, G.aiEnergy - 400);
  cmd.dgunCool = 1.4;
  cmd.recoil = 1;
  const tx = target.x, ty = target.y;
  addProj({
    x: cmd.x, y: cmd.y, team: cmd.team, srcId: cmd.id, srcType: 'commander',
    targetId: target.id || null, dmg: 99999, kind: 'dgun', splash: 95,
    life: 0.7, tx, ty, speed: 1400
  });
  SFX.dgun(cmd.x, cmd.y);
  G.shake = Math.max(G.shake, 10);
  return true;
}

function addProj(p) {
  const dx = p.tx - p.x, dy = p.ty - p.y;
  const d = hyp(dx, dy) || 1;
  p.vx = dx / d * p.speed;
  p.vy = dy / d * p.speed;
  p.z = 18;
  const flight = d / p.speed;
  if (p.kind === 'shell' || p.kind === 'plasma' || p.kind === 'arty' || p.kind === 'rocket') {
    const peak = p.kind === 'arty' ? 90 : p.kind === 'plasma' ? 28 : 36;
    p.vz = (peak * 4) / Math.max(0.15, flight);
    p.grav = (peak * 8) / Math.max(0.05, flight * flight);
    p.ballistic = true;
  } else {
    p.vz = 0; p.grav = 0; p.ballistic = false;
  }
  G.projs.push(p);
  if (G.projs.length > 700) G.projs.shift();
}

function addWreck(x, y, val, r, angle, type) {
  G.wrecks.push({ id: nextId++, x, y, metal: val, max: val, r, angle, type, t0: G.t });
  if (G.wrecks.length > 220) {
    const old = G.wrecks.shift();
    if (old && G.wrecks.length) G.wrecks[0].metal += old.metal;
  }
}

function nanoSpray(x, y) {
  if (!G || G.parts.length > 400) return;
  for (let i = 0; i < 2; i++) {
    G.parts.push({
      kind: 'nano',
      x: x + rnd(-8, 8), y: y + rnd(-8, 8), z: rnd(8, 18),
      vx: rnd(-10, 10), vy: rnd(-10, 10), vz: rnd(4, 12),
      t: 0, life: 0.35
    });
  }
}

function addDecal(x, y, r) {
  G.decals.push({ x, y, r, t: 0, slag: 1 });
  if (G.decals.length > 96) G.decals.shift();
}

function explode(x, y, scale) {
  G.parts.push({ kind: 'core', x, y, t: 0, life: 0.16 + scale * 0.04, scale });
  G.parts.push({ kind: 'blast', x, y, t: 0, life: 0.45 + scale * 0.15, scale });
  G.parts.push({ kind: 'shock', x, y, t: 0, life: 0.48, scale });
  const n = Math.min(18, 4 + (scale * 5) | 0);
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2);
    G.parts.push({
      kind: 'debris', x, y, z: 8,
      vx: Math.cos(a) * rnd(30, 90) * scale, vy: Math.sin(a) * rnd(30, 90) * scale, vz: rnd(40, 110) * scale,
      t: 0, life: rnd(0.5, 1.1), scale: rnd(0.6, 1.4)
    });
  }
  const sparks = Math.min(14, 5 + (scale * 4) | 0);
  for (let i = 0; i < sparks; i++) {
    const a = rnd(0, Math.PI * 2);
    G.parts.push({
      kind: 'spark', x, y, z: 10,
      vx: Math.cos(a) * rnd(40, 120) * scale, vy: Math.sin(a) * rnd(40, 120) * scale, vz: rnd(30, 90),
      t: 0, life: rnd(0.25, 0.55)
    });
  }
  const puffs = Math.min(6, 2 + (scale * 2) | 0);
  for (let i = 0; i < puffs; i++) {
    G.parts.push({
      kind: 'smoke', x: x + rnd(-6, 6), y: y + rnd(-6, 6), z: 8,
      vx: rnd(-8, 8), vy: rnd(-8, 8), vz: rnd(12, 22),
      t: 0, life: rnd(0.9, 1.5), dark: true
    });
  }
  addDecal(x, y, 8 + scale * 10);
  if (scale >= 1.05) dentTerrain(x, y, 18 + scale * 14, 0.07 + scale * 0.04);
  G.shake = Math.max(G.shake, 2 + scale * 2);
}

function damage(e, dmg, srcTeam) {
  if (!e || e.dead || e.hp <= 0) return;
  e.hp -= dmg;
  e.flash = 0.12;
  if (e.team === 0 && srcTeam === 1 && G.running && !G.over) {
    if (e.type === 'commander') {
      if (G.t - G.alertCmdT > 9) { G.alertCmdT = G.t; alertMsg('COMMANDER UNDER ATTACK'); SFX.cmdAlert(); }
    } else if (e.kind === 'b' && e.type !== 'wall') {
      if (G.t - G.alertBaseT > 14) { G.alertBaseT = G.t; alertMsg('BASE UNDER ATTACK'); SFX.baseAlert(); }
    }
  }
  if (e.hp <= 0) kill(e, srcTeam);
}

function kill(e, srcTeam) {
  if (e.dead) return;
  e.dead = true;
  e.hp = 0;
  const boom = e.type === 'commander' ? 3.4 : e.type === 'wall' ? 0.7 : e.kind === 'b' ? 1.2 + e.r / 30 : 0.6 + e.r / 28;
  explode(e.x, e.y, boom);
  const size = e.type === 'commander' ? 2 : e.kind === 'b' ? 1 : 0;
  if (visibleAt(G, e.x, e.y) || e.team === 0) SFX.boom(size, e.x, e.y);
  if (e.type === 'commander') SFX.cmdDeath(e.x, e.y);
  if (!e.noWreck) {
    const d = def(e);
    const val = e.kind === 'b'
      ? (e.constructing ? 0.55 * (d.m || 0) * e.progress : 0.55 * (d.m || 0))
      : 0.55 * (d.m || 40);
    addWreck(e.x, e.y, Math.max(8, val), e.r, e.angle, e.type);
  }
  if (e.spot) e.spot.occupied = null;
  if (e.kind === 'b') {
    G.navDirty = true;
    if (!G.navChanges) G.navChanges = [];
    G.navChanges.push({ x: e.x, y: e.y, r: e.r });
  }
  if (e.team === 0 && e.kind === 'u') G.losses++;
  if (e.team === 1 && e.kind === 'u') G.kills++;
  if (srcTeam === 0 && e.team === 1) G.stats.unitsKilled += e.kind === 'u' ? 1 : 0;
  if (e.team === 0 && e.kind === 'u') G.stats.unitsLost++;
  G.selected = G.selected.filter((id) => id !== e.id);
  if (e.type === 'commander') {
    G.over = true;
    G.won = e.team === 1;
    G.running = false;
    if (G.won) SFX.victory(); else SFX.defeat();
  }
}

function resolveProj(p) {
  const t = p.targetId ? byId(p.targetId) : null;
  if (t && !t.dead) { p.tx = t.x; p.ty = t.y; }
  if (p.kind === 'dgun') {
    explode(p.tx, p.ty, 2.6);
    SFX.boom(2, p.tx, p.ty);
    G.ents.slice().forEach((o) => {
      if (!o.dead && o.team !== p.team && hyp(o.x - p.tx, o.y - p.ty) < 95) damage(o, 99999, p.team);
    });
    return;
  }
  if (p.splash) {
    explode(p.tx, p.ty, 0.85 + p.splash / 90);
    if (visibleAt(G, p.tx, p.ty)) SFX.boom(0, p.tx, p.ty);
    G.ents.slice().forEach((o) => {
      if (o.dead || o.team === p.team) return;
      const od = hyp(o.x - p.tx, o.y - p.ty);
      if (od < p.splash + o.r) damage(o, p.dmg * (1 - od / (p.splash + o.r) * 0.6), p.team);
    });
    return;
  }
  if (visibleAt(G, p.tx, p.ty)) SFX.impact(p);
  G.parts.push({ kind: 'hit', x: p.tx, y: p.ty, t: 0, life: 0.16, weapon: p.kind, team: p.team });
  if (t && !t.dead) damage(t, p.dmg, p.team);
}

function stepProjs(dt) {
  const keep = [];
  for (let i = 0; i < G.projs.length; i++) {
    const p = G.projs[i];
    p.life -= dt;
    const tgt = p.targetId ? byId(p.targetId) : null;
    if (tgt && !tgt.dead && (p.kind === 'missile' || p.kind === 'laser' || p.kind === 'dgun' || p.kind === 'rocket')) {
      p.tx = tgt.x; p.ty = tgt.y;
      const dx = p.tx - p.x, dy = p.ty - p.y, d = hyp(dx, dy) || 1;
      p.vx = dx / d * p.speed; p.vy = dy / d * p.speed;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.ballistic) {
      p.z += p.vz * dt;
      p.vz -= p.grav * dt;
    }
    if (p.kind === 'missile' || p.kind === 'rocket') {
      const curl = Math.sin(p.life * 18) * 7;
      G.parts.push({
        kind: 'smoke', x: p.x, y: p.y, z: p.z,
        vx: -p.vx * 0.04 + curl, vy: -p.vy * 0.04 - curl * 0.4, vz: 4,
        t: 0, life: 0.7
      });
    }
    const d = hyp(p.tx - p.x, p.ty - p.y);
    if (d < 14 || p.life <= 0 || (p.ballistic && p.z <= 2 && d < 28)) {
      resolveProj(p);
    } else keep.push(p);
  }
  G.projs = keep;
}

function stepParts(dt) {
  const keep = [];
  for (let i = 0; i < G.parts.length; i++) {
    const p = G.parts[i];
    p.t += dt;
    if (p.kind === 'debris' || p.kind === 'spark') {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vz -= (p.kind === 'spark' ? 90 : 180) * dt;
      if (p.z < 0) { p.z = 0; p.vz *= -0.25; p.vx *= 0.6; p.vy *= 0.6; }
    } else if (p.kind === 'smoke' || p.kind === 'nano') {
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
      p.z = (p.z || 12) + (p.vz || 6) * dt;
    }
    if (p.t < p.life) keep.push(p);
  }
  G.parts = keep;
  if (G.parts.length > 460) G.parts.splice(0, G.parts.length - 460);
  for (let i = 0; i < G.decals.length; i++) G.decals[i].t += dt;
  G.floats.forEach((f) => { f.t += dt; });
  G.floats = G.floats.filter((f) => f.t < 1.6);
  G.wrecks = G.wrecks.filter((w) => w.metal > 0.05);
}

function aimAndFire(e, dt) {
  const w = def(e).weapon;
  if (!w || e.constructing || e.dead) return;
  let target = e.targetId ? byId(e.targetId) : null;
  if (target && (target.dead || target.hp <= 0)) { target = null; e.targetId = null; }
  const order = e.order.type;
  const mayAuto = e.kind === 'b' || order === 'idle' || order === 'hold' || order === 'guard' || order === 'attack' || order === 'attackmove' || order === 'patrol';
  if (!target && mayAuto && ((G.frame + e.id) % 4) === 0) {
    target = acquire(e);
    if (target && order !== 'move') e.targetId = target.id;
    else if (order === 'move') target = null;
  }
  if (order === 'attack' && e.targetId && !target) advanceOrderQueue(e);
  if (!target) {
    e.turret = approachAngle(e.turret, e.angle + Math.sin(G.t * 0.6 + e.id) * 0.4, dt * 1.4);
    e.barrel = approachAngle(e.barrel || 0, 0, dt * 1.5);
    return;
  }
  const dx = target.x - e.x, dy = target.y - e.y;
  const d = hyp(dx, dy);
  const want = Math.atan2(dy, dx);
  e.turret = approachAngle(e.turret, want, dt * 4.2);
  const h0 = heightAt(e.x, e.y), h1 = heightAt(target.x, target.y);
  e.barrel = approachAngle(e.barrel || 0, Math.atan2((h1 - h0) * 118 + 8, d), dt * 3);
  if (w.minRange && d < w.minRange && e.kind === 'u' && order !== 'hold') {
    const away = Math.atan2(e.y - target.y, e.x - target.x);
    follow(e, { x: e.x + Math.cos(away) * 80, y: e.y + Math.sin(away) * 80 }, 12, dt);
    return;
  }
  const chasing = e.kind === 'u' && d > w.range * 0.92 && (order === 'attack' || order === 'attackmove' || order === 'guard');
  if (chasing) follow(e, target, w.range * 0.86, dt);
  const aligned = Math.abs(((e.turret - want + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.28;
  if (d <= w.range && (!w.minRange || d >= w.minRange) && e.cool <= 0 && aligned) fire(e, target);
}

function updateUnit(e, dt) {
  const ord = e.order;
  if (ord.type === 'move' || ord.type === 'attackmove') {
    if (ord.type === 'attackmove' && e.targetId) {
      const t = byId(e.targetId);
      if (t && !t.dead && def(e).weapon && dist(e, t) > def(e).weapon.range * 0.9) return;
    }
    if (follow(e, ord, 18, dt)) advanceOrderQueue(e);
  } else if (ord.type === 'attack') {
    const t = byId(ord.targetId);
    if (!t || t.dead) advanceOrderQueue(e);
    else if (def(e).weapon && dist(e, t) > def(e).weapon.range * 0.9) follow(e, t, def(e).weapon.range * 0.85, dt);
  } else if (ord.type === 'build' || ord.type === 'assist' || ord.type === 'repair') {
    const t = byId(ord.targetId);
    if (!t || t.dead) { e.buildTarget = null; advanceOrderQueue(e); return; }
    if (dist(e, t) > t.r + 70) follow(e, t, t.r + 58, dt);
    else {
      e.vx = 0; e.vy = 0;
      e.beam = { x: t.x, y: t.y, kind: ord.type === 'repair' ? 'repair' : 'build' };
      if (ord.type === 'build') e.buildTarget = t.id;
      if (ord.type === 'repair' && t.hp >= t.maxhp) advanceOrderQueue(e);
      if (ord.type === 'assist' && !t.constructing && !(BDEF[t.type] && BDEF[t.type].factory && t.queue.length)) advanceOrderQueue(e);
      if (ord.type === 'build' && !t.constructing) { e.buildTarget = null; advanceBuildQueue(e); if (!e.buildTarget) advanceOrderQueue(e); }
    }
  } else if (ord.type === 'reclaim') {
    const wr = ord.wreck;
    const tgt = ord.targetId ? byId(ord.targetId) : null;
    const tx = wr ? wr.x : tgt ? tgt.x : e.x;
    const ty = wr ? wr.y : tgt ? tgt.y : e.y;
    if ((wr && wr.metal <= 0) || (tgt && tgt.dead) || (!wr && !tgt)) { advanceOrderQueue(e); return; }
    if (hyp(e.x - tx, e.y - ty) > 70) follow(e, { x: tx, y: ty }, 58, dt);
    else { e.vx = 0; e.vy = 0; e.beam = { x: tx, y: ty, kind: 'reclaim' }; }
  } else if (ord.type === 'guard') {
    const g = ord.guardId ? byId(ord.guardId) : null;
    const gx = g ? g.x : ord.x, gy = g ? g.y : ord.y;
    if (hyp(e.x - gx, e.y - gy) > 70 && !e.targetId) follow(e, { x: gx, y: gy }, 48, dt);
  } else if (ord.type === 'patrol') {
    if (follow(e, ord, 20, dt)) {
      const b = e.patrolB || { x: e.x, y: e.y };
      e.patrolB = { x: ord.x, y: ord.y };
      e.order = { type: 'patrol', x: b.x, y: b.y };
      clearPath(e);
    }
  } else {
    e.vx *= 0.8; e.vy *= 0.8;
  }
}

/* ---------------- AI ---------------- */

function aiInit() {
  const m = MAPS[world.mapIdx];
  const ex = m.enemy.x, ey = m.enemy.y;
  G.ai = {
    anchor: { x: ex, y: ey },
    home: { x: ex - 40, y: ey + 70 },
    staging: { x: ex - 180, y: ey + 220 },
    tBuild: 0.2, tProd: 0.6, tSquad: 1, tScout: 0.4, tSafe: 0.3,
    nextLaunch: DIFFS[G.diff].firstAt,
    scoutI: 0,
    knownCmd: null
  };
}

function aiUnits() { return G.ents.filter((e) => e.team === 1 && e.kind === 'u' && !e.dead); }
function aiBuilders() { return aiUnits().filter(isBuilder); }
function aiCount(type) { return G.ents.filter((e) => e.team === 1 && !e.dead && e.type === type).length; }
function aiFree(b) {
  const t = b.order.type;
  return t === 'idle' || t === 'move' || t === 'guard' || t === 'assist';
}

function aiFindSite(type, x, y) {
  const d = BDEF[type];
  for (let r = 40; r < 280; r += 28) {
    for (let a = 0; a < 10; a++) {
      const ang = a / 10 * Math.PI * 2 + r * 0.01;
      const px = x + Math.cos(ang) * r, py = y + Math.sin(ang) * r;
      if (!placementError({ ents: G.ents }, type, px, py)) return { x: px, y: py };
    }
  }
  return null;
}

function aiStartBuild(type, site, builder) {
  if (placementError(G, type, site.x, site.y)) return false;
  const bld = placeBuilding(1, type, site.x, site.y, false);
  builder.buildTarget = bld.id;
  builder.order = { type: 'build', targetId: bld.id, x: bld.x, y: bld.y };
  clearPath(builder);
  return true;
}

function aiProjectList() {
  const ai = G.ai;
  const list = [];
  const home = world.metalSpots.filter((s) => s.zone === 1 && !s.occupied)
    .sort((a, b) => hyp(a.x - ai.anchor.x, a.y - ai.anchor.y) - hyp(b.x - ai.anchor.x, b.y - ai.anchor.y));
  home.forEach((s) => list.push({ type: 'mex', x: s.x, y: s.y }));
  if (aiCount('solar') + aiCount('wind') < 2 + Math.floor(G.t / 90)) {
    list.push({ type: G.wind > 16 ? 'wind' : 'solar', x: ai.anchor.x + 80, y: ai.anchor.y - 40 });
  }
  if (!aiCount('kbotlab')) list.push({ type: 'kbotlab', x: ai.anchor.x - 90, y: ai.anchor.y + 40 });
  const contested = world.metalSpots.filter((s) => s.zone === 2 && !s.occupied)
    .sort((a, b) => hyp(a.x - ai.anchor.x, a.y - ai.anchor.y) - hyp(b.x - ai.anchor.x, b.y - ai.anchor.y));
  if (aiCount('mex') >= 3 && contested[0] && G.t > 70) list.push({ type: 'mex', x: contested[0].x, y: contested[0].y, expand: true });
  if (aiCount('kbotlab') && !aiCount('vehplant') && G.t > 50) list.push({ type: 'vehplant', x: ai.anchor.x + 70, y: ai.anchor.y + 90 });
  if (aiCount('solar') + aiCount('wind') < 5) list.push({ type: 'solar', x: ai.anchor.x - 40, y: ai.anchor.y - 110 });
  if (!aiCount('radar') && G.t > 40) list.push({ type: 'radar', x: ai.anchor.x + 20, y: ai.anchor.y - 80 });
  if (aiCount('laser') < 2 && G.t > 60) list.push({ type: 'laser', x: ai.anchor.x - 150, y: ai.anchor.y + 120 });
  if (!aiCount('missile') && G.t > 140) list.push({ type: 'missile', x: ai.anchor.x - 80, y: ai.anchor.y + 160 });
  if (!aiCount('airplant') && G.t > DIFFS[G.diff].airAt - 40) list.push({ type: 'airplant', x: ai.anchor.x + 140, y: ai.anchor.y - 70 });
  if (G.aiEnergy > 900 && !aiCount('estorage')) list.push({ type: 'estorage', x: ai.anchor.x + 40, y: ai.anchor.y + 40 });
  if (G.t > 200 && !aiCount('metalmaker') && G.aiEnergy > 700) list.push({ type: 'metalmaker', x: ai.anchor.x - 20, y: ai.anchor.y + 130 });
  return list;
}

function aiBuildTick() {
  const ai = G.ai;
  const cmd = commander(1);
  if (!cmd) return;
  const sites = G.ents.filter((e) => e.team === 1 && e.kind === 'b' && e.constructing && !e.dead);
  const builders = aiBuilders();
  sites.forEach((site) => {
    if (builders.some((b) => b.buildTarget === site.id)) return;
    const cand = builders.filter(aiFree).sort((a, b) => dist(a, site) - dist(b, site))[0];
    if (cand) {
      cand.buildTarget = site.id;
      cand.order = { type: 'build', targetId: site.id, x: site.x, y: site.y };
      clearPath(cand);
    }
  });
  if (sites.length < 2) {
    const projects = aiProjectList();
    for (let i = 0; i < projects.length; i++) {
      const proj = projects[i];
      const free = builders.filter(aiFree);
      free.sort((a, b) => dist(a, proj) - dist(b, proj));
      const builder = free[0];
      if (!builder) break;
      const site = proj.type === 'mex' ? { x: proj.x, y: proj.y } : aiFindSite(proj.type, proj.x, proj.y);
      if (site && aiStartBuild(proj.type, site, builder)) break;
    }
  }
  builders.forEach((b) => {
    if (!aiFree(b) || b.order.type === 'build') return;
    const wreck = G.wrecks.find((w) => w.metal > 30 && hyp(w.x - ai.anchor.x, w.y - ai.anchor.y) < 520);
    if (wreck && b.order.type === 'idle') {
      b.order = { type: 'reclaim', wreck, x: wreck.x, y: wreck.y };
      clearPath(b);
      return;
    }
    if (b.type === 'commander' && b.order.type === 'idle' && hyp(b.x - ai.home.x, b.y - ai.home.y) > 140) {
      b.order = { type: 'move', x: ai.home.x, y: ai.home.y };
      clearPath(b);
    }
  });
}

function aiPickUnit(f) {
  const opts = FACTORY_UNITS[f.type] || [];
  if (!opts.length) return null;
  if (f.type === 'kbotlab') {
    if (aiCount('constructor') < (G.t > 180 ? 2 : 1)) return 'constructor';
    if (aiCount('picket') < 2) return 'picket';
    if (!aiCount('seer') && G.t > 80) return 'seer';
    return Math.random() < 0.7 ? 'hammer' : 'picket';
  }
  if (f.type === 'vehplant') {
    if (G.t > DIFFS[G.diff].artyAt && aiCount('arty') < 2 && Math.random() < 0.35) return 'arty';
    if (aiCount('flak') < 1 && Math.random() < 0.25) return 'flak';
    return 'tank';
  }
  return 'gunship';
}

function aiProductionTick() {
  G.ents.forEach((f) => {
    if (f.team !== 1 || f.kind !== 'b' || f.dead || f.constructing || !BDEF[f.type].factory) return;
    if (f.queue.length >= 3) return;
    if (G.aiMetal < 80) return;
    const u = aiPickUnit(f);
    if (u) f.queue.push(u);
  });
}

function aiScoutTick() {
  const ai = G.ai;
  const scouts = aiUnits().filter((u) => u.type === 'picket' || u.type === 'seer');
  const spots = world.metalSpots.filter((s) => s.zone === 2);
  scouts.forEach((s, i) => {
    if (s.order.type !== 'idle' && s.order.type !== 'guard' && s.order.type !== 'move') return;
    if (s.order.type === 'move' && hyp(s.x - s.order.x, s.y - s.order.y) > 40) return;
    const spot = spots[(ai.scoutI + i) % Math.max(1, spots.length)];
    if (!spot) return;
    s.order = { type: 'attackmove', x: spot.x, y: spot.y };
    clearPath(s);
  });
  ai.scoutI++;
}

function aiSafetyTick() {
  const cmd = commander(1);
  if (!cmd) return;
  let threat = null, bd = 280;
  G.ents.forEach((e) => {
    if (e.team !== 0 || e.dead || e.kind !== 'u') return;
    const d = dist(cmd, e);
    if (d < bd) { bd = d; threat = e; }
  });
  if (threat && cmd.hp < cmd.maxhp * 0.72) {
    cmd.order = { type: 'move', x: G.ai.home.x, y: G.ai.home.y };
    clearPath(cmd);
  } else if (threat && DIFFS[G.diff].dgun && G.aiEnergy > 500 && bd < 200 && cmd.dgunCool <= 0) {
    fireDgun(cmd, threat);
  }
  const pc = commander(0);
  if (pc && visibleAt(G, pc.x, pc.y)) G.ai.knownCmd = { x: pc.x, y: pc.y };
  // AI does not use player fog; it sees units near its own sensors
  G.ents.forEach((e) => {
    if (e.team !== 0 || e.dead || e.type !== 'commander') return;
    const seen = G.ents.some((s) => s.team === 1 && !s.dead && dist(s, e) < ((UDEF[s.type] && UDEF[s.type].los) || 300));
    if (seen) G.ai.knownCmd = { x: e.x, y: e.y };
  });
}

function aiSquadTick() {
  const ai = G.ai;
  const diff = DIFFS[G.diff];
  if (G.t < ai.nextLaunch) return;
  const army = aiUnits().filter((u) => UDEF[u.type].weapon && u.type !== 'commander' && u.type !== 'picket');
  const need = Math.min(diff.cap, diff.squad + Math.floor((G.t / 120) * diff.growth));
  if (army.length < Math.max(3, need - 1)) return;
  const dest = ai.knownCmd || MAPS[world.mapIdx].player;
  army.slice(0, need).forEach((u, i) => {
    u.order = { type: 'attackmove', x: dest.x + (i % 3) * 30, y: dest.y + Math.floor(i / 3) * 30 };
    clearPath(u);
  });
  ai.nextLaunch = G.t + Math.max(diff.intervalMin, diff.interval - G.t * 0.01);
  if (commander(0)) {
    // inbound warning only if player can reasonably know; still fair as a radio cue once scouts exist
  }
}

function aiTick(dt) {
  if (!G.ai || !commander(1)) return;
  const react = DIFFS[G.diff].react;
  const ai = G.ai;
  ai.tBuild -= dt; ai.tProd -= dt; ai.tSquad -= dt; ai.tScout -= dt; ai.tSafe -= dt;
  if (ai.tSafe <= 0) { ai.tSafe = 0.45 * react; aiSafetyTick(); }
  if (ai.tScout <= 0) { ai.tScout = 3.2 * react; aiScoutTick(); }
  if (ai.tSquad <= 0) { ai.tSquad = 1.2 * react; aiSquadTick(); }
  if (ai.tProd <= 0) { ai.tProd = 2.2 * react; aiProductionTick(); }
  if (ai.tBuild <= 0) { ai.tBuild = 2.0 * react; aiBuildTick(); }
}

export function update(dt) {
  if (!G || !G.running || G.paused || G.over) return;
  G.t += dt;
  G.frame++;
  beginPathTick(3);
  if (G.navDirty) {
    G.navDirty = false;
    rebuildNav(G);
    const changes = G.navChanges;
    G.navChanges = [];
    if (changes && changes.length) {
      changes.forEach((b) => invalidateCrossingPaths(b));
    } else {
      G.ents.forEach((u) => { if (u.kind === 'u' && !u.dead) u.needRepath = true; });
    }
  }
  G.windT -= dt;
  if (G.windT <= 0) { G.windT = rnd(6, 14); G.wind = clamp(G.wind + rnd(-7, 7), 5, 30); }
  teamEconomy(0, dt);
  teamEconomy(1, dt);
  aiTick(dt);
  G.fogT -= dt;
  if (G.fogT <= 0) { G.fogT = 0.22; fogUpdate(G, UDEF); }

  for (let i = 0; i < G.ents.length; i++) {
    const e = G.ents[i];
    if (e.dead) continue;
    e.flash = Math.max(0, e.flash - dt);
    e.recoil = Math.max(0, (e.recoil || 0) - dt * 6);
    e.cool -= dt;
    e.dgunCool = Math.max(0, (e.dgunCool || 0) - dt);
    e.beam = null;
    if (e.kind === 'b') e.spin = (e.spin || 0) + dt * (e.type === 'wind' ? 0.6 + G.wind * 0.08 : 1.4);
    aimAndFire(e, dt);
    if (e.kind === 'u') updateUnit(e, dt);
  }
  separate();
  stepProjs(dt);
  stepParts(dt);
  if (G.alertT > 0) G.alertT -= dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 18);

  const army = G.ents.filter((e) => e.team === 0 && e.kind === 'u' && !e.dead && UDEF[e.type].weapon && e.type !== 'commander').length;
  if (army > G.stats.peakArmy) G.stats.peakArmy = army;

  // compact dead entities occasionally
  if ((G.frame & 31) === 0) {
    G.ents = G.ents.filter((e) => {
      if (!e.dead) return true;
      delete entById[e.id];
      return false;
    });
  }
}

export function selectedEnts() {
  if (!G) return [];
  return G.selected.map(byId).filter((e) => e && !e.dead);
}

export function entityVisible(e) {
  if (!e || e.dead) return false;
  if (e.team === 0) return true;
  if (!G.fog) return true;
  if (visibleAt(G, e.x, e.y)) return true;
  if (e.kind === 'u' && radarOnLocal() && seenAtSafe(e)) return false;
  return false;
}

function seenAtSafe(e) {
  return visibleAt(G, e.x, e.y);
}

export function wreckVisible(w) {
  if (!G.fog) return true;
  return visibleAt(G, w.x, w.y) || seenAtFog(w.x, w.y);
}
function seenAtFog(x, y) {
  return world.fogSeen && world.fogSeen[clamp(Math.floor(y / 42), 0, world.fogH - 1) * world.fogW + clamp(Math.floor(x / 42), 0, world.fogW - 1)];
}

export { visibleAt, heightAt };
