import { WORLD, MAPS, FOGC, NAVC, BDEF } from '../defs.js';
import { clamp, hyp, segDist } from '../util.js';

export const world = {
  mapIdx: 0,
  hills: [],
  metalSpots: [],
  ridges: [],
  craters: [],
  heightGrid: null,
  hgW: 0,
  hgH: 0,
  HGC: 5,
  fogW: 0,
  fogH: 0,
  fogSeen: null,
  fogVis: null,
  fogDirty: true,
  navW: 0,
  navH: 0,
  navClear: null,
  navHard: null,
  navHalo: null,
  ridgeBase: null,
  navVersion: 0,
  dents: null,
  terrainDirty: false,
  water: null,
  lakes: []
};

function startFlatten(m, x, y) {
  const d = Math.min(hyp(x - m.player.x, y - m.player.y), hyp(x - m.enemy.x, y - m.enemy.y));
  let f = clamp((d - 190) / 340, 0, 1);
  f = f * f * (3 - 2 * f);
  return 0.2 + 0.8 * f;
}

function makeHills(m, sr) {
  const out = [];
  for (let i = 0; i < m.hillN / 2; i++) {
    const hl = { x: sr() * WORLD.w, y: sr() * WORLD.h, r: 180 + sr() * 340, h: (0.35 + sr() * 0.65) * m.hillH };
    out.push(hl);
    out.push({ x: WORLD.w - hl.x, y: WORLD.h - hl.y, r: hl.r, h: hl.h });
  }
  if (m.plateau) out.push({ x: 1300, y: 850, r: 540, h: 0.55 });
  return out;
}

function makeCraters(m, sr) {
  const out = [];
  const n = m.id === 'plains' ? 3 : 5;
  for (let i = 0; i < n; i++) {
    const c = { x: 280 + sr() * (WORLD.w - 560), y: 220 + sr() * (WORLD.h - 440), r: 46 + sr() * 70, d: 0.10 + sr() * 0.12 };
    if (hyp(c.x - m.player.x, c.y - m.player.y) < 260 || hyp(c.x - m.enemy.x, c.y - m.enemy.y) < 260) continue;
    out.push(c);
    out.push({ x: WORLD.w - c.x, y: WORLD.h - c.y, r: c.r, d: c.d });
  }
  return out;
}

export function ridgeClear(x, y) {
  let best = 999;
  for (let i = 0; i < world.ridges.length; i++) {
    const r = world.ridges[i];
    const d = segDist(x, y, r.x1, r.y1, r.x2, r.y2) - r.r;
    if (d < best) best = d;
  }
  return best;
}

function ridgeLift(x, y) {
  let lift = 0;
  for (let i = 0; i < world.ridges.length; i++) {
    const r = world.ridges[i];
    const d = segDist(x, y, r.x1, r.y1, r.x2, r.y2);
    const edge = r.r + 58;
    if (d < edge) {
      const t = 1 - d / edge;
      const s = t * t * (3 - 2 * t);
      lift = Math.max(lift, s * (0.38 + t * 0.98));
    }
  }
  return lift;
}

function makeLakes(m, sr) {
  if (m.metal) return [];
  const out = [];
  const pushLake = (x, y, rx, ry, d) => {
    if (hyp(x - m.player.x, y - m.player.y) < 300 || hyp(x - m.enemy.x, y - m.enemy.y) < 300) return;
    out.push({ x, y, rx, ry, d });
    out.push({ x: WORLD.w - x, y: WORLD.h - y, rx, ry, d });
  };
  // Shore lakes sit just outside each start so valleys read as water without flooding the base.
  pushLake(m.player.x + 310, m.player.y - 250, 148, 108, 0.5);
  const n = m.id === 'plains' ? 3 : 4;
  for (let i = 0; i < n; i++) {
    pushLake(
      480 + sr() * (WORLD.w - 960),
      300 + sr() * (WORLD.h - 600),
      118 + sr() * 86,
      86 + sr() * 62,
      0.7 + sr() * 0.08
    );
  }
  return out;
}

function lakeDip(x, y) {
  let dip = 0;
  for (let i = 0; i < world.lakes.length; i++) {
    const L = world.lakes[i];
    const nx = (x - L.x) / L.rx;
    const ny = (y - L.y) / L.ry;
    const d = nx * nx + ny * ny;
    if (d < 1) {
      const t = 1 - d;
      dip = Math.max(dip, L.d * t * t);
    }
  }
  return dip;
}

function craterDip(x, y) {
  let dip = 0;
  for (let i = 0; i < world.craters.length; i++) {
    const c = world.craters[i];
    const d = hyp(x - c.x, y - c.y);
    if (d < c.r) {
      const t = d / c.r;
      const lip = MAPS[world.mapIdx] && MAPS[world.mapIdx].ice ? 0.03 : 0.18;
      const bowl = t < 0.72 ? (1 - t / 0.72) : -lip * (1 - (t - 0.72) / 0.28);
      dip = Math.max(dip, c.d * bowl);
    }
  }
  return dip;
}

export function heightExact(x, y) {
  const m = MAPS[world.mapIdx];
  let h = 0;
  for (let i = 0; i < world.hills.length; i++) {
    const hill = world.hills[i];
    const dx = x - hill.x, dy = y - hill.y, r = hill.r, d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      const t = 1 - Math.sqrt(d2) / r;
      h += hill.h * t * t * (3 - 2 * t);
    }
  }
  h = Math.min(1.35, h) * startFlatten(m, x, y);
  h += ridgeLift(x, y);
  if (m.metal) {
    const gx = Math.abs((x / 460) - Math.round(x / 460));
    const gy = Math.abs((y / 460) - Math.round(y / 460));
    if (gx < 0.01 || gy < 0.01) h += 0.01;
    const trench = Math.abs(Math.sin(x * 0.0042 + y * 0.0031));
    if (trench > 0.9972 && h < 0.7) h -= 0.2;
  }
  h -= craterDip(x, y);
  if (!m.metal) {
    const water = m.ice ? 0.042 : 0.038;
    const dip = lakeDip(x, y);
    const startD = Math.min(hyp(x - m.player.x, y - m.player.y), hyp(x - m.enemy.x, y - m.enemy.y));
    if (dip > 0.004 && !m.ice) {
      const t = clamp(dip / 0.22, 0, 1);
      const s = t * t * (3 - 2 * t);
      const floor = water - 0.05 - Math.min(0.2, dip * 0.28);
      h = h + (Math.min(h - dip * 0.28, floor) - h) * s;
    } else if (m.ice) {
      const k = clamp((startD - 210) / 150, 0, 1);
      const blend = k * k * (3 - 2 * k);
      h = Math.max(h, 0.072 + (0.05 - 0.072) * blend);
    } else if (startD < 270) h = Math.max(h, 0.072);
    else h = Math.max(h, 0.05);
  }
  return h;
}

function dentAt(x, y) {
  if (!world.dents) return 0;
  const gx = clamp(x / world.HGC, 0, world.hgW - 1.001);
  const gy = clamp(y / world.HGC, 0, world.hgH - 1.001);
  const x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0;
  const i = y0 * world.hgW + x0;
  const a = world.dents[i], b = world.dents[i + 1];
  const c = world.dents[i + world.hgW], d = world.dents[i + world.hgW + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function dentTerrain(x, y, radius, depth) {
  if (!world.dents) return;
  const r = Math.max(12, radius || 24);
  const dep = Math.max(0.02, depth || 0.06);
  const x0 = Math.max(0, Math.floor((x - r) / world.HGC));
  const x1 = Math.min(world.hgW - 1, Math.ceil((x + r) / world.HGC));
  const y0 = Math.max(0, Math.floor((y - r) / world.HGC));
  const y1 = Math.min(world.hgH - 1, Math.ceil((y + r) / world.HGC));
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const wx = gx * world.HGC, wy = gy * world.HGC;
      const d = hyp(wx - x, wy - y);
      if (d >= r) continue;
      const t = d / r;
      const bowl = t < 0.7 ? (1 - t / 0.7) : -0.22 * (1 - (t - 0.7) / 0.3);
      const i = gy * world.hgW + gx;
      world.dents[i] = Math.max(-0.46, world.dents[i] - dep * bowl);
    }
  }
  world.terrainDirty = true;
}

function heightGridAt(x, y) {
  const gx = clamp(x / world.HGC, 0, world.hgW - 1.001);
  const gy = clamp(y / world.HGC, 0, world.hgH - 1.001);
  const x0 = gx | 0, y0 = gy | 0, fx = gx - x0, fy = gy - y0;
  const i = y0 * world.hgW + x0;
  const a = world.heightGrid[i], b = world.heightGrid[i + 1];
  const c = world.heightGrid[i + world.hgW], d = world.heightGrid[i + world.hgW + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function heightAt(x, y) {
  if (!world.heightGrid) return 0;
  return (heightGridAt(x, y) + heightGridAt(WORLD.w - x, WORLD.h - y)) * 0.5 + dentAt(x, y);
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function bicubicGrid(x, y) {
  const gx = clamp(x / world.HGC, 0, world.hgW - 1.001);
  const gy = clamp(y / world.HGC, 0, world.hgH - 1.001);
  const x1 = gx | 0;
  const y1 = gy | 0;
  const fx = gx - x1;
  const fy = gy - y1;
  const at = (ix, iy) => world.heightGrid[clamp(iy, 0, world.hgH - 1) * world.hgW + clamp(ix, 0, world.hgW - 1)];
  const col = (iy) => catmull(at(x1 - 1, iy), at(x1, iy), at(x1 + 1, iy), at(x1 + 2, iy), fx);
  return catmull(col(y1 - 1), col(y1), col(y1 + 1), col(y1 + 2), fy);
}

function rawRenderHeight(x, y) {
  const h = (bicubicGrid(x, y) + bicubicGrid(WORLD.w - x, WORLD.h - y)) * 0.5 + dentAt(x, y);
  return clamp(h, -0.2, 2.2);
}

// Visual terrain uses a smooth mirrored surface so cliff faces do not show
// the bilinear height-grid diamonds that read as a square mesh overlay.
function lakeBankWeight(x, y) {
  let w = 0;
  for (let i = 0; i < world.lakes.length; i++) {
    const L = world.lakes[i];
    const nx = (x - L.x) / L.rx;
    const ny = (y - L.y) / L.ry;
    const d = Math.sqrt(nx * nx + ny * ny);
    if (d > 0.58 && d < 1.48) {
      const t = 1 - Math.abs(d - 1.01) / 0.46;
      if (t > w) w = t;
    }
  }
  return w;
}

export function renderHeightAt(x, y) {
  if (!world.heightGrid) return 0;
  let h = rawRenderHeight(x, y);
  const m = MAPS[world.mapIdx];
  if (world.water != null && m && !m.ice && !m.metal) {
    const dw = h - world.water;
    const bank = lakeBankWeight(x, y);
    if ((dw < 0.11 && dw > -0.09) || (bank > 0.05 && dw < 0.46 && dw > -0.14)) {
      const e = bank > 0.05 ? 22 : 14;
      const avg = (
        h
        + rawRenderHeight(x + e, y)
        + rawRenderHeight(x - e, y)
        + rawRenderHeight(x, y + e)
        + rawRenderHeight(x, y - e)
        + rawRenderHeight(x + e * 0.7, y + e * 0.7)
        + rawRenderHeight(x - e * 0.7, y - e * 0.7)
        + rawRenderHeight(x + e * 0.7, y - e * 0.7)
        + rawRenderHeight(x - e * 0.7, y + e * 0.7)
      ) / 9;
      const k = Math.max(
        dw < 0.11 && dw > -0.09 ? 1 - Math.min(1, Math.abs(dw) / 0.11) : 0,
        bank
      );
      h = h + (avg - h) * ((0.82 + bank * 0.14) * k * k);
      if (bank > 0.06) {
        const e2 = 11;
        const avg2 = (
          h
          + rawRenderHeight(x + e2, y)
          + rawRenderHeight(x - e2, y)
          + rawRenderHeight(x, y + e2)
          + rawRenderHeight(x, y - e2)
        ) / 5;
        h = h + (avg2 - h) * (0.46 * bank);
      }
      if (bank > 0.08 && dw > -0.02 && dw < 0.42) {
        const t = (1 - Math.max(0, dw) / 0.42) * bank;
        const ramp = world.water + Math.max(0.004, dw) * 0.32;
        h += (ramp - h) * (0.74 * t * t);
      }
    }
  }
  return h;
}

export function slopeAt(x, y) {
  const e = 8;
  const hx = heightAt(x + e, y) - heightAt(x - e, y);
  const hy = heightAt(x, y + e) - heightAt(x, y - e);
  return { hx, hy, mag: hyp(hx, hy) / (e * 2) };
}

export function loadMap(idx) {
  world.mapIdx = clamp(idx | 0, 0, MAPS.length - 1);
  const m = MAPS[world.mapIdx];
  let seed = m.seed;
  const sr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  world.hills = makeHills(m, sr);
  world.craters = makeCraters(m, sr);
  world.lakes = makeLakes(m, sr);
  world.metalSpots = m.spots.map((s) => ({ x: s[0], y: s[1], q: s[2], zone: s[3], occupied: null }));
  world.ridges = (m.ridges || []).map((r) => ({ x1: r[0], y1: r[1], x2: r[2], y2: r[3], r: r[4] }));
  world.hgW = Math.ceil(WORLD.w / world.HGC) + 1;
  world.hgH = Math.ceil(WORLD.h / world.HGC) + 1;
  world.heightGrid = new Float32Array(world.hgW * world.hgH);
  world.dents = new Float32Array(world.hgW * world.hgH);
  world.terrainDirty = false;
  for (let gy = 0; gy < world.hgH; gy++) {
    for (let gx = 0; gx < world.hgW; gx++) {
      world.heightGrid[gy * world.hgW + gx] = heightExact(gx * world.HGC, gy * world.HGC);
    }
  }
  world.water = m.metal ? null : (m.ice ? 0.042 : 0.038);
  world.fogW = Math.ceil(WORLD.w / FOGC);
  world.fogH = Math.ceil(WORLD.h / FOGC);
  world.navW = Math.ceil(WORLD.w / NAVC);
  world.navH = Math.ceil(WORLD.h / NAVC);
  world.ridgeBase = new Float32Array(world.navW * world.navH);
  for (let ry = 0; ry < world.navH; ry++) {
    for (let rx = 0; rx < world.navW; rx++) {
      world.ridgeBase[ry * world.navW + rx] = Math.min(90, ridgeClear((rx + 0.5) * NAVC, (ry + 0.5) * NAVC));
    }
  }
  world.navClear = new Float32Array(world.navW * world.navH);
  world.navHard = new Uint8Array(world.navW * world.navH);
  world.navHalo = new Float32Array(world.navW * world.navH);
  rebuildNav(null);
  return m;
}

export function fogInit() {
  world.fogSeen = new Uint8Array(world.fogW * world.fogH);
  world.fogVis = new Uint8Array(world.fogW * world.fogH);
  world.fogDirty = true;
}

export function fogUpdate(G, UDEF) {
  if (!G || !world.fogVis) return;
  world.fogVis.fill(0);
  world.fogDirty = true;
  for (let i = 0; i < G.ents.length; i++) {
    const e = G.ents[i];
    if (e.team !== 0 || e.dead) continue;
    let los = e.kind === 'b' ? 300 : ((UDEF[e.type] && UDEF[e.type].los) || 280);
    if (e.type === 'radar') los = (!e.constructing && e.powered !== false) ? 520 : 0;
    if (e.constructing) los = 140;
    if (!los) continue;
    const cx = Math.floor(e.x / FOGC), cy = Math.floor(e.y / FOGC), cr = Math.ceil(los / FOGC), cr2 = cr * cr;
    for (let y = cy - cr; y <= cy + cr; y++) {
      const dy = y - cy;
      for (let x = cx - cr; x <= cx + cr; x++) {
        if (x < 0 || y < 0 || x >= world.fogW || y >= world.fogH) continue;
        const dx = x - cx;
        if (dx * dx + dy * dy <= cr2) {
          const idx = y * world.fogW + x;
          world.fogVis[idx] = 1;
          world.fogSeen[idx] = 1;
        }
      }
    }
  }
}

export function visibleAt(G, x, y) {
  if (!G || !G.fog) return true;
  const cx = clamp(Math.floor(x / FOGC), 0, world.fogW - 1);
  const cy = clamp(Math.floor(y / FOGC), 0, world.fogH - 1);
  return !!world.fogVis[cy * world.fogW + cx];
}

export function seenAt(G, x, y) {
  if (!G || !G.fog) return true;
  const cx = clamp(Math.floor(x / FOGC), 0, world.fogW - 1);
  const cy = clamp(Math.floor(y / FOGC), 0, world.fogH - 1);
  return !!world.fogSeen[cy * world.fogW + cx];
}

export function radarOn(G) {
  return G.ents.some((e) => e.team === 0 && !e.dead && ((e.type === 'radar' && !e.constructing && e.powered !== false) || e.type === 'seer'));
}

export function rebuildNav(G) {
  if (!world.navClear) return;
  world.navClear.set(world.ridgeBase);
  if (G) {
    for (let i = 0; i < G.ents.length; i++) {
      const b = G.ents[i];
      if (b.kind !== 'b' || b.dead) continue;
      const R = b.r + 92;
      const x0 = Math.max(0, Math.floor((b.x - R) / NAVC)), x1 = Math.min(world.navW - 1, Math.floor((b.x + R) / NAVC));
      const y0 = Math.max(0, Math.floor((b.y - R) / NAVC)), y1 = Math.min(world.navH - 1, Math.floor((b.y + R) / NAVC));
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const d = hyp((cx + 0.5) * NAVC - b.x, (cy + 0.5) * NAVC - b.y) - b.r;
          const idx = cy * world.navW + cx;
          if (d < world.navClear[idx]) world.navClear[idx] = d;
        }
      }
    }
  }
  for (let i = 0; i < world.navClear.length; i++) {
    world.navHard[i] = world.navClear[i] < 13 ? 1 : 0;
    const cl = world.navClear[i];
    if (cl < 50) {
      let tt = (50 - cl) / 37;
      if (tt > 1.4) tt = 1.4;
      world.navHalo[i] = tt * tt * 3.4;
    } else world.navHalo[i] = 0;
  }
  world.navVersion++;
}

const NAV_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

let pathBudget = 3;
let pathGen = 1;
let aG = null, aF = null, aFrom = null, aSeen = null, aClosed = null;
const pathHeap = [];

export function beginPathTick(max) {
  pathBudget = max == null ? 3 : max;
}

export function pathBudgetLeft() {
  return pathBudget;
}

function ensurePathScratch(n) {
  if (aG && aG.length === n) return;
  aG = new Float32Array(n);
  aF = new Float32Array(n);
  aFrom = new Int32Array(n);
  aSeen = new Uint32Array(n);
  aClosed = new Uint32Array(n);
}

function bumpPathGen() {
  pathGen++;
  if (pathGen > 0xfffffff0) {
    if (aSeen) aSeen.fill(0);
    if (aClosed) aClosed.fill(0);
    pathGen = 1;
  }
}

export function findPath(sx, sy, tx, ty, force) {
  if (!force) {
    if (pathBudget <= 0) return null;
    pathBudget--;
  }
  const navW = world.navW, navH = world.navH;
  let scx = clamp(Math.floor(sx / NAVC), 0, navW - 1), scy = clamp(Math.floor(sy / NAVC), 0, navH - 1);
  let gcx = clamp(Math.floor(tx / NAVC), 0, navW - 1), gcy = clamp(Math.floor(ty / NAVC), 0, navH - 1);
  if (world.navHard[gcy * navW + gcx]) {
    let found = null;
    for (let r = 1; r < 16 && !found; r++) {
      for (let dy = -r; dy <= r && !found; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = gcx + dx, ny = gcy + dy;
          if (nx < 0 || ny < 0 || nx >= navW || ny >= navH || world.navHard[ny * navW + nx]) continue;
          found = { x: nx, y: ny };
          break;
        }
      }
    }
    if (found) { gcx = found.x; gcy = found.y; tx = (gcx + 0.5) * NAVC; ty = (gcy + 0.5) * NAVC; }
  }
  const start = scy * navW + scx, goal = gcy * navW + gcx;
  if (start === goal) return { pts: [{ x: tx, y: ty }], reached: true };

  const n = navW * navH;
  ensurePathScratch(n);
  bumpPathGen();
  const gen = pathGen;
  const seen = (i) => aSeen[i] === gen;
  const closed = (i) => aClosed[i] === gen;
  const heur = (cx, cy) => {
    const dx = Math.abs(cx - gcx), dy = Math.abs(cy - gcy);
    return NAVC * (Math.max(dx, dy) + 0.4142 * Math.min(dx, dy)) * 1.35;
  };
  const heap = pathHeap;
  heap.length = 0;
  heap.push(start);
  aG[start] = 0; aF[start] = heur(scx, scy); aFrom[start] = -1; aSeen[start] = gen;
  let best = start, bestH = aF[start], reached = false, iter = 0;
  const hpush = (v) => {
    heap.push(v);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (aF[heap[p]] <= aF[heap[i]]) break;
      const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p;
    }
  };
  const hpop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r2 = l + 1;
        let m = i;
        if (l < heap.length && aF[heap[l]] < aF[heap[m]]) m = l;
        if (r2 < heap.length && aF[heap[r2]] < aF[heap[m]]) m = r2;
        if (m === i) break;
        const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m;
      }
    }
    return top;
  };
  while (heap.length && iter++ < 9000) {
    const cur = hpop();
    if (closed(cur)) continue;
    aClosed[cur] = gen;
    if (cur === goal) { reached = true; break; }
    const cx = cur % navW, cy = (cur / navW) | 0;
    for (let di = 0; di < 8; di++) {
      const dx = NAV_DIRS[di][0], dy = NAV_DIRS[di][1];
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= navW || ny >= navH) continue;
      const ni = ny * navW + nx;
      if (closed(ni)) continue;
      if (world.navHard[ni] && ni !== start) continue;
      if (dx && dy && cur !== start && (world.navHard[cy * navW + nx] || world.navHard[ny * navW + cx])) continue;
      let step = NAVC * ((dx && dy) ? 1.4142 : 1);
      if (world.navHalo[ni]) step *= 1 + world.navHalo[ni];
      const ng = aG[cur] + step;
      if (!seen(ni) || ng < aG[ni]) {
        aG[ni] = ng; aFrom[ni] = cur;
        const h = heur(nx, ny);
        aF[ni] = ng + h; aSeen[ni] = gen; hpush(ni);
        if (h < bestH || (h === bestH && ng < aG[best])) { bestH = h; best = ni; }
      }
    }
  }
  const end = reached ? goal : best;
  const pts = [];
  let node = end, guard = 0;
  while (node !== -1 && guard++ < 4000) {
    pts.push({ x: ((node % navW) + 0.5) * NAVC, y: (((node / navW) | 0) + 0.5) * NAVC });
    node = aFrom[node];
  }
  pts.reverse();
  if (!pts.length) pts.push({ x: sx, y: sy });
  if (reached && pts.length) pts[pts.length - 1] = { x: tx, y: ty };
  return { pts, reached };
}

export function nearestSpot(x, y, maxd) {
  let best = null, bd = maxd || 1e9;
  world.metalSpots.forEach((s) => {
    const d = hyp(s.x - x, s.y - y);
    if (d < bd) { bd = d; best = s; }
  });
  return best;
}

export function placementError(G, type, x, y, ignoreId) {
  const d = BDEF[type];
  if (!d) return 'Unknown structure';
  if (x < d.r + 8 || y < d.r + 8 || x > WORLD.w - d.r - 8 || y > WORLD.h - d.r - 8) return 'Off the map';
  if (ridgeClear(x, y) < d.r + 6) return 'Ridge rock';
  if (type === 'mex') {
    const s = nearestSpot(x, y, 70);
    if (s && s.occupied && s.occupied !== ignoreId) return 'Deposit occupied';
  }
  for (let i = 0; i < G.ents.length; i++) {
    const e = G.ents[i];
    if (e.dead || e.id === ignoreId) continue;
    const pad = e.kind === 'b' ? e.r + d.r + 6 : e.r + d.r * 0.35;
    if (hyp(e.x - x, e.y - y) < pad && e.kind === 'b') return 'Blocked';
  }
  return null;
}

export function snapBuild(type, x, y) {
  if (type === 'mex') {
    const s = nearestSpot(x, y, 78);
    if (s && !s.occupied) return { x: s.x, y: s.y, spot: s };
  }
  return { x, y, spot: null };
}
