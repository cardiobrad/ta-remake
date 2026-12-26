import * as THREE from 'three';

const SIZE = 512;

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function texFrom(data) {
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.anisotropy = 4;
  return tex;
}

function bumpFrom(data) {
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function bakeArmour(kind) {
  const diff = new Uint8Array(SIZE * SIZE * 4);
  const bump = new Uint8Array(SIZE * SIZE * 4);
  const foundation = kind === 'foundation';
  // Two large welded plates across each UV tile. Model UVs cover one tile
  // every 32 world units, so a hull reads as a few bold steel panels.
  const plates = foundation ? 1 : 2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE, v = y / SIZE;
      const pu = (u * plates) % 1;
      const pv = (v * plates) % 1;
      const edge = Math.min(pu, 1 - pu, pv, 1 - pv);
      const seam = edge < 0.036;
      const weld = edge < 0.068;
      const bevel = edge < 0.13;
      const rivetD = Math.hypot(pu < 0.5 ? pu - 0.13 : pu - 0.87, pv < 0.5 ? pv - 0.13 : pv - 0.87);
      const rivet = rivetD < 0.046;
      const rivetCore = rivetD < 0.02;
      const brush = Math.sin((pv * 38 + noise(pu * 1.4, pv * 2.1) * 0.35) * Math.PI) * 0.5 + 0.5;
      const grain = noise(pu * 2.2, pv * 16) * 0.14 + brush * 0.16 + noise(pu * 6, pv * 1.6) * 0.05;
      const wear = noise(pu * 2.1, pv * 1.7);
      const scratch = Math.abs(Math.sin((pu * 2.2 + pv * 0.3) * 5.2 + grain));
      let r, g, b;
      if (foundation) {
        r = 0.44 + grain * 0.03;
        g = 0.48 + grain * 0.028;
        b = 0.52 + grain * 0.026;
        if (v > 0.9 || v < 0.07) {
          r = 0.78; g = 0.62; b = 0.16;
        }
        if (bevel) { r += 0.04; g += 0.034; b += 0.028; }
        if (weld) { r *= 0.8; g *= 0.78; b *= 0.74; }
        if (seam) { r *= 0.58; g *= 0.54; b *= 0.48; }
        if (rivet) { r = 0.66; g = 0.62; b = 0.54; }
      } else if (kind === 'arm') {
        r = 0.40 + grain * 0.035;
        g = 0.50 + grain * 0.03;
        b = 0.60 + grain * 0.035;
        if (bevel) { r += 0.07; g += 0.075; b += 0.08; }
        if (weld) { r *= 0.74; g *= 0.78; b *= 0.84; }
        if (seam) { r *= 0.46; g *= 0.52; b *= 0.60; }
        if (rivet) { r = 0.70; g = 0.82; b = 0.92; }
        if (rivetCore) { r = 0.88; g = 0.95; b = 1; }
        if (edge < 0.16 && wear > 0.62) {
          r = Math.min(1, r + 0.05); g = Math.min(1, g + 0.055); b = Math.min(1, b + 0.05);
        }
      } else {
        r = 0.27 + grain * 0.028;
        g = 0.23 + grain * 0.022;
        b = 0.22 + grain * 0.02;
        if (bevel) { r += 0.07; g += 0.038; b += 0.028; }
        if (weld) { r *= 0.72; g *= 0.68; b *= 0.66; }
        if (seam) { r *= 0.46; g *= 0.42; b *= 0.40; }
        if (rivet) { r = 0.50; g = 0.34; b = 0.28; }
        if (rivetCore) { r = 0.66; g = 0.42; b = 0.32; }
        if (edge < 0.14 && wear > 0.58) {
          r = Math.min(1, r + 0.055); g = Math.min(1, g + 0.02); b = Math.min(1, b + 0.014);
        }
      }
      if (wear > 0.86) {
        const k = (wear - 0.86) * 0.4;
        r *= 1 - k * 0.08; g *= 1 - k * 0.06; b *= 1 - k * 0.05;
      }
      if (scratch > 0.985) {
        r = Math.min(1, r + 0.06); g = Math.min(1, g + 0.06); b = Math.min(1, b + 0.05);
      }
      const i = (y * SIZE + x) * 4;
      diff[i] = (r * 255) | 0;
      diff[i + 1] = (g * 255) | 0;
      diff[i + 2] = (b * 255) | 0;
      diff[i + 3] = 255;
      let h = 138 + (grain - 0.35) * 18;
      if (bevel) h += 6;
      if (weld) h += 4;
      if (seam) h -= 16;
      if (rivet) h += 22;
      if (rivetCore) h += 8;
      if (scratch > 0.985) h += 5;
      h = Math.max(0, Math.min(255, h));
      bump[i] = bump[i + 1] = bump[i + 2] = h;
      bump[i + 3] = 255;
    }
  }
  return { map: texFrom(diff), bumpMap: bumpFrom(bump) };
}

let cache = null;

export function armourMaps() {
  if (!cache) {
    cache = {
      arm: bakeArmour('arm'),
      core: bakeArmour('core'),
      foundation: bakeArmour('foundation')
    };
  }
  return cache;
}
