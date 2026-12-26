import { WORLD, MAP_PAL, MAPS } from '../defs.js';
import { world, heightAt, visibleAt, radarOn } from '../sim/world.js';
import { G, entityVisible } from '../sim/game.js';

let base = null;
let baseMap = -1;
let fogCanvas = null;
let fogCtx = null;
let fogImg = null;

function bake() {
  const c = document.createElement('canvas');
  c.width = 202; c.height = 132;
  const ctx = c.getContext('2d');
  const pal = MAP_PAL[MAPS[world.mapIdx].id];
  const img = ctx.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const wx = (x + 0.5) / c.width * WORLD.w;
      const wy = (y + 0.5) / c.height * WORLD.h;
      const h = heightAt(wx, wy);
      const hx = heightAt(wx + 18, wy) - heightAt(wx - 18, wy);
      const shade = Math.max(0.45, Math.min(1.25, 0.78 - hx * 0.55 + h * 0.18));
      const t = Math.max(0, Math.min(1, h / 1.3));
      const src = t < 0.45 ? pal.low : t < 0.8 ? pal.mid : pal.high;
      const i = (y * c.width + x) * 4;
      img.data[i] = Math.min(255, src[0] * 255 * shade);
      img.data[i + 1] = Math.min(255, src[1] * 255 * shade);
      img.data[i + 2] = Math.min(255, src[2] * 255 * shade);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  world.metalSpots.forEach((s) => {
    const x = s.x / WORLD.w * c.width, y = s.y / WORLD.h * c.height;
    ctx.fillStyle = '#d7e3ea';
    ctx.beginPath();
    ctx.moveTo(x, y - 3); ctx.lineTo(x + 3, y); ctx.lineTo(x, y + 3); ctx.lineTo(x - 3, y);
    ctx.fill();
  });
  base = c;
  baseMap = world.mapIdx;
}

function ensureFogOverlay() {
  const w = world.fogW, h = world.fogH;
  if (fogCanvas && fogCanvas.width === w && fogCanvas.height === h) return;
  fogCanvas = document.createElement('canvas');
  fogCanvas.width = w;
  fogCanvas.height = h;
  fogCtx = fogCanvas.getContext('2d');
  fogImg = fogCtx.createImageData(w, h);
}

export function drawMinimap(canvas, camCorners) {
  if (!G || !canvas) return;
  if (!base || baseMap !== world.mapIdx) bake();
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, w, h);
  if (G.fog) {
    ensureFogOverlay();
    const data = fogImg.data;
    for (let y = 0; y < world.fogH; y++) {
      for (let x = 0; x < world.fogW; x++) {
        const i = y * world.fogW + x;
        const o = i * 4;
        data[o] = 2;
        data[o + 1] = 6;
        data[o + 2] = 4;
        if (world.fogVis[i]) data[o + 3] = 0;
        else data[o + 3] = world.fogSeen[i] ? 115 : 209;
      }
    }
    fogCtx.putImageData(fogImg, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(fogCanvas, 0, 0, w, h);
  }
  const radar = radarOn(G);
  G.ents.forEach((e) => {
    if (e.dead) return;
    if (e.team === 1 && !entityVisible(e) && !(radar && e.kind === 'u')) return;
    if (e.team === 1 && G.fog && !visibleAt(G, e.x, e.y) && !(radar && e.kind === 'u')) return;
    const x = e.x / WORLD.w * w, y = e.y / WORLD.h * h;
    ctx.fillStyle = e.team ? '#ff5a45' : '#7fe7ff';
    const s = e.kind === 'b' ? 3.2 : 2.2;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  });
  if (camCorners && camCorners.length === 4) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    camCorners.forEach((p, i) => {
      const x = p.x / WORLD.w * w, y = p.y / WORLD.h * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }
}

export function minimapToWorld(canvas, ev) {
  const r = canvas.getBoundingClientRect();
  const x = (ev.clientX - r.left) / r.width * WORLD.w;
  const y = (ev.clientY - r.top) / r.height * WORLD.h;
  return { x, y };
}
