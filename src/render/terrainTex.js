import * as THREE from 'three';
import { WORLD } from '../defs.js';
import { clamp } from '../util.js';
import { world, renderHeightAt } from '../sim/world.js';

// Power-of-two size so the canvas uploads on WebGL1 and WebGL2 alike.
const TEX_W = 1024;
const TEX_H = 1024;

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0);
  const b = hash2(x0 + 1, y0);
  const c = hash2(x0, y0 + 1);
  const d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x, y) {
  return valueNoise(x, y) * 0.55 + valueNoise(x * 2.1, y * 2.1) * 0.28 + valueNoise(x * 4.3, y * 4.3) * 0.17;
}

function mix(a, b, t) { return a + (b - a) * t; }

function sampleHeightField() {
  const h = new Float32Array(TEX_W * TEX_H);
  for (let py = 0; py < TEX_H; py++) {
    const wy = (py + 0.5) / TEX_H * WORLD.h;
    for (let px = 0; px < TEX_W; px++) {
      const wx = (px + 0.5) / TEX_W * WORLD.w;
      h[py * TEX_W + px] = renderHeightAt(wx, wy);
    }
  }
  return h;
}

function heightAtPix(field, px, py) {
  const x = clamp(px, 0, TEX_W - 1);
  const y = clamp(py, 0, TEX_H - 1);
  return field[y * TEX_W + x];
}

export function bakeTerrainMaps(pal, metalWorld, iceWorld) {
  const field = sampleHeightField();
  const dd = new Uint8Array(TEX_W * TEX_H * 4);
  const bd = new Uint8Array(TEX_W * TEX_H * 4);
  const ed = new Uint8Array(TEX_W * TEX_H * 4);
  const sd = (!metalWorld && !iceWorld && world.water != null) ? new Uint8Array(TEX_W * TEX_H * 4) : null;

  const spots = world.metalSpots || [];

  for (let py = 0; py < TEX_H; py++) {
    const wy = (py + 0.5) / TEX_H * WORLD.h;
    for (let px = 0; px < TEX_W; px++) {
      const wx = (px + 0.5) / TEX_W * WORLD.w;
      const h = field[py * TEX_W + px];
      const hx = heightAtPix(field, px + 1, py) - heightAtPix(field, px - 1, py);
      const hy = heightAtPix(field, px, py + 1) - heightAtPix(field, px, py - 1);
      const slope = Math.hypot(hx, hy) * 18;
      const n = fbm(wx * 0.035, wy * 0.035);
      const grain = fbm(wx * 0.18, wy * 0.18);
      const grit = hash2(px * 0.37, py * 0.41);

      let r, g, b;
      let er = 0, eg = 0, eb = 0;
      const t = clamp(h / 1.25, 0, 1);
      if (metalWorld) {
        const plateW = 118;
        const plate = ((Math.floor(wx / plateW) + Math.floor(wy / plateW)) & 1) ? 0.74 : 1.16;
        const seamX = Math.abs(wx / plateW - Math.round(wx / plateW));
        const seamY = Math.abs(wy / plateW - Math.round(wy / plateW));
        const lx = ((wx % plateW) + plateW) % plateW;
        const ly = ((wy % plateW) + plateW) % plateW;
        const rivetR = 8.4;
        const rivetD = Math.min(
          Math.hypot(lx - 18, ly - 18),
          Math.hypot(lx - (plateW - 18), ly - 18),
          Math.hypot(lx - 18, ly - (plateW - 18)),
          Math.hypot(lx - (plateW - 18), ly - (plateW - 18))
        );
        const grime = fbm(wx * 0.024, wy * 0.022);
        const brush = Math.sin(wx * 0.22 + grain * 1.4) * 0.028;
        r = 0.19 * plate + grain * 0.03 + brush - grime * 0.05;
        g = 0.205 * plate + grain * 0.026 + brush - grime * 0.042;
        b = 0.225 * plate + grain * 0.028 + brush - grime * 0.034;
        if (seamX < 0.028 || seamY < 0.028) { r *= 0.42; g *= 0.43; b *= 0.46; }
        if (rivetD < rivetR) {
          const shine = rivetD < rivetR * 0.42 ? 0.58 + grit * 0.08 : 0.34;
          r = shine; g = shine + 0.014; b = shine + 0.024;
        }
        const hazard = Math.abs(((wx * 0.62 + wy * 0.9) * 0.042) % 1 - 0.5);
        const trenchNear = Math.abs(Math.sin(wx * 0.0042 + wy * 0.0031)) > 0.992;
        if ((trenchNear || seamX < 0.1 || seamY < 0.1) && hazard < 0.22 && hash2(Math.floor(wx / 96), Math.floor(wy / 96)) > 0.38) {
          const stripe = hazard < 0.11;
          r = mix(r, stripe ? 0.62 : 0.08, 0.62);
          g = mix(g, stripe ? 0.46 : 0.07, 0.58);
          b = mix(b, stripe ? 0.08 : 0.05, 0.5);
        }
        if (slope > 0.34 || h > 0.95) {
          r = mix(r, 0.34, 0.42);
          g = mix(g, 0.35, 0.4);
          b = mix(b, 0.37, 0.38);
        }
        const trench = Math.abs(Math.sin(wx * 0.0042 + wy * 0.0031));
        const crack = Math.abs(Math.sin(wx * 0.028 + n * 2.2) * Math.cos(wy * 0.024 - n * 1.6));
        let glow = 0;
        const vein = Math.abs(Math.sin(wx * 0.0064 + wy * 0.0048) * Math.cos(wx * 0.0031 - wy * 0.0052));
        if (trench > 0.9974) glow = Math.max(glow, (trench - 0.9974) / 0.0026);
        if (vein > 0.985 && crack > 0.94) glow = Math.max(glow, (vein - 0.985) / 0.015 * 0.55);
        const cellX = Math.floor(wx / 140), cellY = Math.floor(wy / 140);
        if (hash2(cellX + 3, cellY + 7) > 0.86) {
          const vd = Math.hypot(wx - (cellX * 140 + 70), wy - (cellY * 140 + 70));
          if (vd < 9) glow = Math.max(glow, (1 - vd / 9) * 0.8);
        }
        if (glow > 0) {
          r = mix(r, 0.62, glow * 0.85);
          g = mix(g, 0.26, glow * 0.7);
          b = mix(b, 0.05, glow);
          er = glow * 0.55; eg = glow * 0.2; eb = glow * 0.03;
        }
      } else if (iceWorld) {
        const wind = fbm(wx * 0.016 + wy * 0.004, wy * 0.058);
        const drift = fbm(wx * 0.038 + wind * 1.4, wy * 0.092);
        const snow = 0.86 + (wind - 0.5) * 0.16 + (drift - 0.5) * 0.12 + (grain - 0.5) * 0.06;
        const snowR = mix(pal.low[0], pal.high[0], clamp(t * 0.8 + 0.15, 0, 1)) * snow;
        const snowG = mix(pal.low[1], pal.high[1], clamp(t * 0.8 + 0.15, 0, 1)) * snow;
        const snowB = mix(pal.low[2], pal.high[2], clamp(t * 0.8 + 0.15, 0, 1)) * snow;
        const rockK = clamp((slope - 0.24) / 0.14, 0, 1);
        const strata = 0.9 + Math.sin(h * 16.2 + n * 2.8) * 0.12 + grain * 0.07;
        const rockR = 0.2 * (0.88 + grain * 0.12) * strata;
        const rockG = 0.22 * (0.9 + grain * 0.1) * strata;
        const rockB = 0.25 * (0.94 + grain * 0.08) * strata;
        r = mix(snowR, rockR, rockK);
        g = mix(snowG, rockG, rockK);
        b = mix(snowB, rockB, rockK);
        if (rockK > 0.12 && rockK < 0.7 && wind > 0.5) {
          r = mix(r, snowR, 0.22); g = mix(g, snowG, 0.22); b = mix(b, snowB, 0.22);
        }
        const icePatch = fbm(wx * 0.027, wy * 0.024);
        if (slope < 0.2 && icePatch > 0.58) {
          const sheen = 0.03 + icePatch * 0.05;
          const k = clamp((icePatch - 0.58) / 0.28, 0, 1) * 0.22;
          r = mix(r, 0.76 + sheen, k);
          g = mix(g, 0.84 + sheen, k);
          b = mix(b, 0.9 + sheen * 0.4, k * 1.08);
        }
      } else if (slope > 0.38 || h > 1.12) {
        const band = Math.sin(h * 9 + n * 2.1) * 0.28 + 0.5;
        const crack = Math.abs(Math.sin(wx * 0.045 + n * 2.4));
        r = mix(pal.rock[0] * 0.82, pal.rock[0] * 1.08, band);
        g = mix(pal.rock[1] * 0.82, pal.rock[1] * 1.04, band);
        b = mix(pal.rock[2] * 0.8, pal.rock[2] * 1.02, band);
        r *= 0.92 + crack * 0.1;
        g *= 0.92 + crack * 0.09;
        b *= 0.9 + crack * 0.08;
      } else if (t < 0.4) {
        const k = t / 0.4;
        r = mix(pal.low[0], pal.mid[0], k);
        g = mix(pal.low[1], pal.mid[1], k);
        b = mix(pal.low[2], pal.mid[2], k);
      } else {
        const k = (t - 0.4) / 0.6;
        r = mix(pal.mid[0], pal.high[0], k);
        g = mix(pal.mid[1], pal.high[1], k);
        b = mix(pal.mid[2], pal.high[2], k);
      }
      if (!metalWorld && !iceWorld && slope < 0.36 && h < 1.1) {
        const meadow = fbm(wx * 0.011, wy * 0.01);
        const patch = fbm(wx * 0.028, wy * 0.024);
        const moss = fbm(wx * 0.052 + 8, wy * 0.046);
        const blade = fbm(wx * 0.19, wy * 0.16);
        const tuft = fbm(wx * 0.31 + 5, wy * 0.27);
        const earth = fbm(wx * 0.023 + 3, wy * 0.02);
        const scar = fbm(wx * 0.0074 + 19, wy * 0.0066);
        const shade = 0.5 + meadow * 0.5 + patch * 0.34 + blade * 0.28 + tuft * 0.16;
        r *= shade * 0.84;
        g *= shade;
        b *= shade * 0.66;
        if (meadow > 0.5 && slope < 0.26) {
          r = mix(r, 0.14, 0.62); g = mix(g, 0.46, 0.66); b = mix(b, 0.09, 0.42);
        } else if (meadow < 0.48 && slope < 0.26) {
          r = mix(r, 0.5, 0.54); g = mix(g, 0.34, 0.42); b = mix(b, 0.13, 0.34);
        }
        if (earth > 0.5 && slope < 0.24) {
          r = mix(r, 0.52, 0.58); g = mix(g, 0.34, 0.46); b = mix(b, 0.14, 0.36);
        }
        if (scar > 0.58 && slope < 0.2) {
          r = mix(r, 0.34, 0.4); g = mix(g, 0.26, 0.3); b = mix(b, 0.13, 0.22);
        }
        if (moss > 0.54 && slope < 0.22) {
          r = mix(r, 0.12, 0.36); g = mix(g, 0.36, 0.38); b = mix(b, 0.11, 0.22);
        }
        if (blade > 0.55 && slope < 0.18) {
          r = mix(r, 0.15, 0.34); g = mix(g, 0.4, 0.36); b = mix(b, 0.09, 0.2);
        }
        if (tuft > 0.62 && slope < 0.16) {
          r = mix(r, 0.2, 0.22); g = mix(g, 0.42, 0.24); b = mix(b, 0.1, 0.14);
        }
      }
      if (!metalWorld && !iceWorld && slope > 0.1 && slope < 0.58) {
        const strata = Math.sin(h * 42 + n * 4.2) * 0.5 + 0.5;
        const gritBand = Math.abs(Math.sin(wx * 0.08 + wy * 0.05 + n));
        const rockMix = clamp((slope - 0.1) / 0.24, 0, 1) * 0.8;
        r = mix(r, pal.rock[0] * (0.62 + strata * 0.46 + gritBand * 0.16), rockMix);
        g = mix(g, pal.rock[1] * (0.62 + strata * 0.38 + gritBand * 0.14), rockMix);
        b = mix(b, pal.rock[2] * (0.6 + strata * 0.32), rockMix * 0.94);
      }

      if (!metalWorld && !iceWorld && world.water != null && h < world.water + 0.034) {
        const shore = clamp(1 - Math.abs(h - world.water) / 0.034, 0, 1);
        const pebble = hash2(px * 0.21, py * 0.19);
        const foam = clamp(1 - Math.abs(h - world.water) / 0.014, 0, 1);
        r = mix(r, 0.52 + pebble * 0.06, shore * 0.56);
        g = mix(g, 0.5 + pebble * 0.04, shore * 0.5);
        b = mix(b, 0.38 + pebble * 0.03, shore * 0.42);
        r = mix(r, 0.8, foam * 0.4);
        g = mix(g, 0.84, foam * 0.38);
        b = mix(b, 0.78, foam * 0.32);
        if (h < world.water + 0.012) {
          const shallow = clamp((world.water + 0.012 - h) / 0.034, 0, 1);
          r = mix(r, 0.16, shallow * 0.54); g = mix(g, 0.42, shallow * 0.56); b = mix(b, 0.46, shallow * 0.58);
        }
      }
      if (!metalWorld && !iceWorld && world.water != null && h < world.water - 0.008) {
        const deep = clamp((world.water - h) / 0.12, 0, 1);
        r = mix(r, 0.05, 0.45 + deep * 0.35);
        g = mix(g, 0.16, 0.45 + deep * 0.3);
        b = mix(b, 0.24, 0.5 + deep * 0.3);
      }

      // soil / grass / gravel grain on the flats
      if (iceWorld) {
        const frost = (grain - 0.5) * 0.035 + (grit - 0.5) * 0.012;
        r = clamp(r + frost, 0, 1);
        g = clamp(g + frost, 0, 1);
        b = clamp(b + frost * 1.05, 0, 1);
      } else {
        const soil = (grain - 0.5) * 0.16 + (grit - 0.5) * 0.04;
        r = clamp(r + soil * 0.95, 0, 1);
        g = clamp(g + soil, 0, 1);
        b = clamp(b + soil * 0.55, 0, 1);
        if (!metalWorld && slope < 0.24 && grit > 0.9) {
          r = clamp(r + 0.035, 0, 1);
          g = clamp(g + 0.028, 0, 1);
          b = clamp(b + 0.016, 0, 1);
        }
      }

      // Soft contour only — no survey grid, which read as repeating tiles.
      const contour = Math.abs(h * 14 - Math.round(h * 14));
      if (!iceWorld && contour < 0.025) {
        r *= 0.96; g *= 0.965; b *= 0.95;
      }

      // metal deposit rings and glowing veins
      let metal = 0;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const dx = wx - s.x, dy = wy - s.y;
        const d = Math.hypot(dx, dy);
        const rad = 24 + s.q * 8;
        if (d > rad + 6) continue;
        const ring = Math.abs(d - rad * 0.82);
        if (ring < 1.35) metal = Math.max(metal, 1 - ring / 1.35);
        const ang = Math.atan2(dy, dx);
        const vein = Math.abs(Math.sin(ang * 3.1 + s.q * 2.4 + d * 0.16));
        if (d < rad * 0.72 && vein > 0.9) metal = Math.max(metal, (vein - 0.9) / 0.1 * (1 - d / rad) * 0.78);
        if (d < 8) metal = Math.max(metal, 0.5);
      }
      if (metal > 0) {
        const silver = metal > 0.7 ? 0.22 : 0;
        r = mix(r, 0.18 + silver, metal * 0.84);
        g = mix(g, 0.19 + silver, metal * 0.84);
        b = mix(b, 0.2 + silver * 0.94, metal * 0.82);
      }

      const i = (py * TEX_W + px) * 4;
      if (sd) {
        const s = clamp(0.5 + (h - world.water) / 0.07, 0, 1);
        const sv = (s * 255) | 0;
        sd[i] = sd[i + 1] = sd[i + 2] = sv;
        sd[i + 3] = 255;
      }
      dd[i] = (r * 255) | 0;
      dd[i + 1] = (g * 255) | 0;
      dd[i + 2] = (b * 255) | 0;
      dd[i + 3] = 255;
      ed[i] = (er * 255) | 0;
      ed[i + 1] = (eg * 255) | 0;
      ed[i + 2] = (eb * 255) | 0;
      ed[i + 3] = 255;

      let bh = 124 + (grain - 0.5) * 16 + (grit - 0.5) * 3;
      if (slope > 0.34) bh += Math.sin(h * 18) * (iceWorld ? 4 : 12) + slope * (iceWorld ? 6 : 18);
      if (!iceWorld && contour < 0.04) bh -= 8;
      if (metal > 0.2) bh += metal * 22;
      bh = clamp(bh, 0, 255);
      bd[i] = bd[i + 1] = bd[i + 2] = bh;
      bd[i + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(dd, TEX_W, TEX_H, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.flipY = true;
  map.needsUpdate = true;
  map.anisotropy = 4;

  const bumpMap = new THREE.DataTexture(bd, TEX_W, TEX_H, THREE.RGBAFormat);
  bumpMap.wrapS = bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.generateMipmaps = true;
  bumpMap.flipY = true;
  bumpMap.needsUpdate = true;

  const emissiveMap = new THREE.DataTexture(ed, TEX_W, TEX_H, THREE.RGBAFormat);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.magFilter = THREE.LinearFilter;
  emissiveMap.minFilter = THREE.LinearFilter;
  emissiveMap.flipY = true;
  emissiveMap.needsUpdate = true;

  let shoreTex = null;
  if (sd) {
    shoreTex = new THREE.DataTexture(sd, TEX_W, TEX_H, THREE.RGBAFormat);
    shoreTex.wrapS = shoreTex.wrapT = THREE.ClampToEdgeWrapping;
    shoreTex.magFilter = THREE.LinearFilter;
    shoreTex.minFilter = THREE.LinearFilter;
    shoreTex.flipY = true;
    shoreTex.needsUpdate = true;
  }

  return { map, bumpMap, emissiveMap, shoreTex, pixels: dd, width: TEX_W, height: TEX_H };
}

export function refreshShoreMask(shoreTex) {
  if (!shoreTex || world.water == null) return;
  const data = shoreTex.image.data;
  for (let py = 0; py < TEX_H; py++) {
    const wy = (py + 0.5) / TEX_H * WORLD.h;
    for (let px = 0; px < TEX_W; px++) {
      const wx = (px + 0.5) / TEX_W * WORLD.w;
      const h = renderHeightAt(wx, wy);
      const s = clamp(0.5 + (h - world.water) / 0.07, 0, 1);
      const i = (py * TEX_W + px) * 4;
      const sv = (s * 255) | 0;
      data[i] = data[i + 1] = data[i + 2] = sv;
      data[i + 3] = 255;
    }
  }
  shoreTex.needsUpdate = true;
}

function radialTexture(size, stops) {
  const data = new Uint8Array(size * size * 4);
  const mid = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - mid, y - mid) / mid;
      let r = 0, g = 0, b = 0, a = 0;
      for (let i = 0; i < stops.length - 1; i++) {
        const a0 = stops[i], a1 = stops[i + 1];
        if (d >= a0[0] && d <= a1[0]) {
          const t = (d - a0[0]) / Math.max(0.0001, a1[0] - a0[0]);
          r = a0[1] + (a1[1] - a0[1]) * t;
          g = a0[2] + (a1[2] - a0[2]) * t;
          b = a0[3] + (a1[3] - a0[3]) * t;
          a = a0[4] + (a1[4] - a0[4]) * t;
          break;
        }
      }
      const i = (y * size + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

export function makeScorchTexture() {
  return radialTexture(128, [
    [0, 12, 9, 7, 255],
    [0.18, 22, 16, 11, 245],
    [0.3, 52, 40, 28, 200],
    [0.38, 78, 62, 44, 165],
    [0.46, 48, 38, 28, 80],
    [0.54, 22, 18, 14, 0],
    [1, 12, 10, 8, 0]
  ]);
}

export function makeSlagTexture() {
  return radialTexture(64, [
    [0, 255, 176, 64, 240],
    [0.4, 220, 70, 20, 150],
    [1, 40, 10, 4, 0]
  ]);
}
