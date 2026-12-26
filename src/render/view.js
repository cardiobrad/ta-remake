import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD, HEIGHT_SCALE, MAPS, MAP_PAL, TEAM } from '../defs.js';
import { clamp, hyp } from '../util.js';
import { world, heightAt, renderHeightAt, slopeAt, visibleAt, ridgeClear } from '../sim/world.js';
import { G, entityVisible, wreckVisible, byId } from '../sim/game.js';
import { makeUnitModel, makeBuildingModel, makeWreckModel, sharedGeometries, lambert, ensureBuildingWire, disposeBuildingWire } from './models.js';
import { settings, pixelRatio, quality, perfLowHW } from './quality.js';
import { bakeTerrainMaps, refreshShoreMask, makeScorchTexture, makeSlagTexture } from './terrainTex.js';

const SEG_X = 196;
const SEG_Z = 128;
const MODEL_SCALE = 1.85;

export const view = {
  renderer: null,
  scene: null,
  camera: null,
  canvas: null,
  terrain: null,
  sun: null,
  hemi: null,
  raycaster: new THREE.Raycaster(),
  pointer: new THREE.Vector2(),
  groundPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
  ents: new Map(),
  wrecks: new Map(),
  fx: null,
  ghost: null,
  selectMarks: null,
  crystals: null,
  trees: null,
  fogDirty: true,
  baseColors: null,
  terrainMaps: null,
  scorchTex: null,
  slagTex: null,
  wreckSmokeT: 0,
  damageFxT: 0,
  water: null,
  foam: null,
  rocks: null,
  pines: null,
  props: null,
  sky: null,
  skirtFog: null,
  smokeTex: null,
  pineBases: null,
  shadows: null,
  rim: null,
  camElev: 0.78,
  camCorners: [],
  width: 1,
  height: 1,
  fogTex: null,
  fogData: null,
  fogUniforms: null,
  fogMats: [],
  shadowT: 0,
  waterT: 0,
  pineT: 0,
  fogTexT: 0,
  lastLow: null,
  perf: { draws: 0, tris: 0, pr: 1 },
  fps: 60
};

function worldToThree(x, y, h) {
  return new THREE.Vector3(x, (h == null ? heightAt(x, y) : h) * HEIGHT_SCALE, y);
}

export function initView(canvas) {
  view.canvas = canvas;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !perfLowHW, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x8eaea6, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  view.renderer = renderer;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x8eaea6, 1700, 4000);
  view.scene = scene;

  const camera = new THREE.PerspectiveCamera(42, 1, 8, 6000);
  view.camera = camera;

  const hemi = new THREE.HemisphereLight(0xc5ddf2, 0x3a4030, 0.58);
  scene.add(hemi);
  view.hemi = hemi;

  const sun = new THREE.DirectionalLight(0xffe6c2, 2.05);
  sun.position.set(-700, 980, -420);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 40;
  sun.shadow.camera.far = 2800;
  sun.shadow.camera.left = -900;
  sun.shadow.camera.right = 900;
  sun.shadow.camera.top = 900;
  sun.shadow.camera.bottom = -900;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  scene.add(sun.target);
  view.sun = sun;

  const rim = new THREE.DirectionalLight(0xff8a4a, 0.0);
  rim.position.set(520, 280, 640);
  scene.add(rim);
  view.rim = rim;

  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTexture(), color: 0x030403, transparent: true, opacity: 0.84, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8
  });
  view.shadows = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), shadowMat, 128);
  view.shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  view.shadows.count = 0;
  view.shadows.frustumCulled = false;
  view.shadows.renderOrder = 1;
  view.shadows.matrixAutoUpdate = false;
  scene.add(view.shadows);

  view.fx = new THREE.Group();
  scene.add(view.fx);

  const markGeo = new THREE.RingGeometry(10, 13, 20);
  const markMat = new THREE.MeshBasicMaterial({ color: 0x9dffb0, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  view.selectMarks = new THREE.InstancedMesh(markGeo, markMat, 80);
  view.selectMarks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  view.selectMarks.count = 0;
  view.selectMarks.frustumCulled = false;
  scene.add(view.selectMarks);

  resize();
  window.addEventListener('resize', resize);
  return view;
}

export function resize() {
  if (!view.renderer || !view.canvas) return;
  const parent = view.canvas.parentElement;
  const w = Math.max(1, parent.clientWidth);
  const h = Math.max(1, parent.clientHeight);
  view.width = w;
  view.height = h;
  view.renderer.setPixelRatio(pixelRatio());
  view.renderer.setSize(w, h, false);
  view.camera.aspect = w / h;
  view.camera.updateProjectionMatrix();
}

function isLow() {
  return quality.tier === 'LOW';
}

function syncSkyAndRim() {
  if (!view.scene) return;
  const low = isLow();
  const mapDef = MAPS[world.mapIdx] || {};
  if (view.rim) {
    if (low) {
      if (view.rim.parent) view.scene.remove(view.rim);
    } else {
      if (!view.rim.parent) view.scene.add(view.rim);
      view.rim.intensity = mapDef.metal ? 0.72 : mapDef.ice ? 0.22 : 0.14;
    }
  }
  if (low) {
    if (view.sky && view.sky.parent) view.scene.remove(view.sky);
    if (view.scene.fog) view.scene.background = view.scene.fog.color;
  } else {
    view.scene.background = null;
    if (!view.sky) buildSky(!!mapDef.metal, !!mapDef.ice);
    else if (!view.sky.parent) view.scene.add(view.sky);
  }
}

export function applyQuality() {
  const q = settings();
  view.renderer.setPixelRatio(pixelRatio());
  view.renderer.shadowMap.enabled = q.shadows;
  view.sun.castShadow = q.shadows;
  if (view.sun.shadow.mapSize.x !== q.shadowSize) {
    view.sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
    if (view.sun.shadow.map) {
      view.sun.shadow.map.dispose();
      view.sun.shadow.map = null;
    }
  }
  const low = isLow();
  if (view.terrain && view.lastLow !== null && view.lastLow !== low) {
    buildSkirt();
    if (view.water) {
      view.scene.remove(view.water);
      view.water.geometry.dispose();
      view.water.material.dispose();
      view.water = null;
    }
    if (view.foam) {
      view.scene.remove(view.foam);
      view.foam.geometry.dispose();
      if (view.foam.material) view.foam.material.dispose();
      view.foam = null;
    }
    buildWater();
  }
  view.lastLow = low;
  syncSkyAndRim();
  resize();
}

function terrainColor(x, y, h, slope, pal) {
  const t = clamp(h / 1.25, 0, 1);
  let r, g, b;
  if (slope > 0.42 || h > 1.15) {
    r = pal.rock[0]; g = pal.rock[1]; b = pal.rock[2];
  } else if (t < 0.38) {
    const k = t / 0.38;
    r = pal.low[0] + (pal.mid[0] - pal.low[0]) * k;
    g = pal.low[1] + (pal.mid[1] - pal.low[1]) * k;
    b = pal.low[2] + (pal.mid[2] - pal.low[2]) * k;
  } else {
    const k = (t - 0.38) / 0.62;
    r = pal.mid[0] + (pal.high[0] - pal.mid[0]) * k;
    g = pal.mid[1] + (pal.high[1] - pal.mid[1]) * k;
    b = pal.mid[2] + (pal.high[2] - pal.mid[2]) * k;
  }
  // metal-ish cool flecks near deposits are added as meshes; keep ground readable
  const n = ((Math.sin(x * 0.037) + Math.cos(y * 0.041)) * 0.5) * 0.04;
  return [clamp(r + n, 0, 1), clamp(g + n, 0, 1), clamp(b + n * 0.6, 0, 1)];
}

export function buildWorldMeshes() {
  if (view.terrain) {
    view.scene.remove(view.terrain);
    view.terrain.geometry.dispose();
    view.terrain.material.dispose();
    view.terrain = null;
  }
  if (view.skirt) {
    view.scene.remove(view.skirt);
    view.skirt.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    view.skirt = null;
  }
  view.skirtFog = null;
  if (view.terrainMaps) {
    if (view.terrainMaps.map) view.terrainMaps.map.dispose();
    if (view.terrainMaps.bumpMap) view.terrainMaps.bumpMap.dispose();
    if (view.terrainMaps.emissiveMap) view.terrainMaps.emissiveMap.dispose();
    if (view.terrainMaps.shoreTex) view.terrainMaps.shoreTex.dispose();
    view.terrainMaps = null;
  }
  if (view.crystals) { view.scene.remove(view.crystals); view.crystals = null; }
  if (view.trees) { view.scene.remove(view.trees); view.trees = null; }
  if (view.pines) { view.scene.remove(view.pines); view.pines = null; }
  if (view.rocks) { view.scene.remove(view.rocks); view.rocks = null; }
  if (view.props) { view.scene.remove(view.props); view.props = null; }
  if (view.water) { view.scene.remove(view.water); view.water.geometry.dispose(); view.water.material.dispose(); view.water = null; }
  if (view.foam) {
    view.scene.remove(view.foam);
    view.foam.geometry.dispose();
    if (view.foam.material) view.foam.material.dispose();
    view.foam = null;
  }
  clearEntMeshes();
  view.fogMats = [];

  const mapDef = MAPS[world.mapIdx];
  const pal = MAP_PAL[mapDef.id];
  const metalWorld = !!mapDef.metal;
  const iceWorld = !!mapDef.ice;
  const fogHex = metalWorld ? 0x5a3424 : iceWorld ? 0xc5d8e6 : 0xb7c6c4;
  view.scene.fog.color.setHex(fogHex);
  view.scene.fog.near = iceWorld ? 1480 : 1180;
  view.scene.fog.far = iceWorld ? 3600 : 3200;
  view.renderer.setClearColor(fogHex, 1);
  view.scene.background = null;
  view.sun.color.setHex(metalWorld ? 0xffd4a4 : iceWorld ? 0xe7f2ff : 0xffe6c2);
  view.sun.intensity = metalWorld ? 1.85 : iceWorld ? 2.2 : 2.05;
  view.hemi.color.setHex(metalWorld ? 0xd0c0b4 : iceWorld ? 0xd8ecf8 : 0xc5ddf2);
  view.hemi.groundColor.setHex(metalWorld ? 0x3a2418 : iceWorld ? 0x8aa0b4 : 0x3a4030);
  view.hemi.intensity = metalWorld ? 0.62 : iceWorld ? 1.02 : 0.58;
  if (view.rim) view.rim.intensity = metalWorld ? 0.72 : iceWorld ? 0.22 : 0.14;
  if (!isLow()) buildSky(metalWorld, iceWorld);
  else if (view.sky) {
    if (view.sky.parent) view.scene.remove(view.sky);
  }

  const geo = new THREE.PlaneGeometry(WORLD.w, WORLD.h, SEG_X, SEG_Z);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + WORLD.w / 2;
    const z = pos.getZ(i) + WORLD.h / 2;
    const h = renderHeightAt(x, z);
    pos.setY(i, h * HEIGHT_SCALE);
    pos.setX(i, x);
    pos.setZ(i, z);
    uv.setXY(i, x / WORLD.w, 1 - z / WORLD.h);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  const maps = bakeTerrainMaps(pal, metalWorld, iceWorld);
  view.terrainMaps = maps;
  ensureFogTexture();
  const mat = new THREE.MeshLambertMaterial({
    map: maps.map,
    bumpMap: maps.bumpMap,
    bumpScale: iceWorld ? 0.045 : metalWorld ? 0.2 : 0.52,
    emissive: metalWorld ? 0xffffff : 0x000000,
    emissiveMap: metalWorld ? maps.emissiveMap : null,
    emissiveIntensity: metalWorld ? 0.28 : 0
  });
  applyFogShader(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  view.scene.add(mesh);
  view.terrain = mesh;
  view.baseColors = null;
  view.fogDirty = true;

  const shared = sharedGeometries();
  const cryMat = new THREE.MeshPhongMaterial({
    color: 0xffffff, vertexColors: true, specular: 0xd5dee4, shininess: 72, flatShading: true
  });
  const crystals = new THREE.InstancedMesh(shared.vent, cryMat, Math.max(1, world.metalSpots.length));
  const dummy = new THREE.Object3D();
  let ci = 0;
  world.metalSpots.forEach((s) => {
    dummy.position.set(s.x, heightAt(s.x, s.y) * HEIGHT_SCALE, s.y);
    dummy.rotation.set(0, s.q * 1.7, 0);
    dummy.scale.setScalar(1.62 + s.q * 0.36);
    dummy.updateMatrix();
    crystals.setMatrixAt(ci++, dummy.matrix);
  });
  crystals.count = ci;
  crystals.castShadow = true;
  crystals.instanceMatrix.needsUpdate = true;
  crystals.matrixAutoUpdate = false;
  crystals.updateMatrix();
  view.scene.add(crystals);
  view.crystals = crystals;

  buildSkirt();
  if (metalWorld) buildMetalProps();
  else buildTrees();
  buildRocks();
  buildWater();
  applyFogColors(true);
  syncSkyAndRim();
  view.lastLow = isLow();
}

function biomeTone() {
  const m = MAPS[world.mapIdx];
  if (m.metal) return { ground: 0x3a2c26, wall: 0x2a221e, fog: 0x5a3424 };
  if (m.ice) return { ground: 0xb7c6d0, wall: 0x8ea0ae, fog: 0xc5d8e6 };
  return { ground: 0x3d5340, wall: 0x2c3c30, fog: 0x9eb4bc };
}

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function buildSky(metalWorld, iceWorld) {
  if (view.sky) {
    view.scene.remove(view.sky);
    view.sky.geometry.dispose();
    view.sky.material.dispose();
  }
  const geo = new THREE.SphereGeometry(4600, 48, 28);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const top = metalWorld ? [0.08, 0.06, 0.055] : iceWorld ? [0.26, 0.44, 0.62] : [0.28, 0.4, 0.52];
  const hor = metalWorld ? [0.36, 0.20, 0.13] : iceWorld ? [0.8, 0.9, 0.96] : [0.76, 0.82, 0.8];
  for (let i = 0; i < pos.count; i++) {
    const t = clamp((pos.getY(i) / 4600 + 0.015) / 0.42, 0, 1);
    const k = t * t * (3 - 2 * t);
    colors[i * 3] = srgbToLinear(hor[0] + (top[0] - hor[0]) * k);
    colors[i * 3 + 1] = srgbToLinear(hor[1] + (top[1] - hor[1]) * k);
    colors[i * 3 + 2] = srgbToLinear(hor[2] + (top[2] - hor[2]) * k);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(geo, mat);
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  view.scene.add(sky);
  view.sky = sky;
}

function foldAxis(v, max, band) {
  if (v >= 0 && v <= max) return v;
  const outward = v < 0 ? -v : v - max;
  const period = band * 2;
  let m = outward % period;
  if (m > band) m = period - m;
  return v < 0 ? m : max - m;
}

function skirtY(x, z) {
  const cx = clamp(x, 0, WORLD.w);
  const cz = clamp(z, 0, WORLD.h);
  const dist = Math.hypot(x - cx, z - cz);
  if (dist < 0.001) return renderHeightAt(x, z) * HEIGHT_SCALE - 0.45;
  const edge = renderHeightAt(cx, cz) * HEIGHT_SCALE;
  const t = clamp(dist / 2400, 0, 1);
  const roll = (Math.sin(x * 0.0016 + z * 0.0013) * 3.4 + Math.cos(z * 0.0014 - x * 0.0011) * 2.2) * t;
  return edge + roll - t * t * 16;
}

function pushSkirtStrip(positions, uvs, fades, indices, inner, outer, segs, rings) {
  const band = 980;
  const base = positions.length / 3;
  const cols = segs + 1;
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const fade = clamp((v * 4800 - 280) / 1600, 0, 1);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ix = inner.x0 + (inner.x1 - inner.x0) * t;
      const iz = inner.z0 + (inner.z1 - inner.z0) * t;
      const ox = outer.x0 + (outer.x1 - outer.x0) * t;
      const oz = outer.z0 + (outer.z1 - outer.z0) * t;
      const x = ix + (ox - ix) * v;
      const z = iz + (oz - iz) * v;
      positions.push(x, skirtY(x, z), z);
      const sx = foldAxis(x, WORLD.w, band);
      const sz = foldAxis(z, WORLD.h, band);
      uvs.push(sx / WORLD.w, 1 - sz / WORLD.h);
      fades.push(r === 0 ? 0 : fade);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < segs; i++) {
      const a = base + r * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
}

function buildSkirt() {
  if (view.skirt) {
    view.scene.remove(view.skirt);
    view.skirt.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
  const mapDef = MAPS[world.mapIdx];
  const maps = view.terrainMaps;
  const R = 4800;
  const positions = [];
  const uvs = [];
  const fades = [];
  const indices = [];
  const nx = 64;
  const nz = 42;
  const rings = 28;
  const tuck = 10;
  pushSkirtStrip(positions, uvs, fades, indices,
    { x0: 0, z0: tuck, x1: WORLD.w, z1: tuck },
    { x0: -R, z0: -R, x1: WORLD.w + R, z1: -R }, nx, rings);
  pushSkirtStrip(positions, uvs, fades, indices,
    { x0: WORLD.w - tuck, z0: 0, x1: WORLD.w - tuck, z1: WORLD.h },
    { x0: WORLD.w + R, z0: -R, x1: WORLD.w + R, z1: WORLD.h + R }, nz, rings);
  pushSkirtStrip(positions, uvs, fades, indices,
    { x0: WORLD.w, z0: WORLD.h - tuck, x1: 0, z1: WORLD.h - tuck },
    { x0: WORLD.w + R, z0: WORLD.h + R, x1: -R, z1: WORLD.h + R }, nx, rings);
  pushSkirtStrip(positions, uvs, fades, indices,
    { x0: tuck, z0: WORLD.h, x1: tuck, z1: 0 },
    { x0: -R, z0: WORLD.h + R, x1: -R, z1: -R }, nz, rings);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('fade', new THREE.Float32BufferAttribute(fades, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < nrm.count; i++) {
    if (nrm.getY(i) < 0) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
  }
  nrm.needsUpdate = true;
  const iceSkirt = !!mapDef.ice;
  const low = isLow();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
    color: iceSkirt ? 0xd5e4ee : 0xffffff,
    map: iceSkirt ? null : (maps ? maps.map : null),
    bumpMap: low || iceSkirt ? null : (maps ? maps.bumpMap : null),
    bumpScale: low || iceSkirt ? 0 : 0.16,
    emissive: mapDef.metal ? 0xffffff : 0x000000,
    emissiveMap: mapDef.metal && maps ? maps.emissiveMap : null,
    emissiveIntensity: mapDef.metal ? 0.22 : 0,
    side: THREE.FrontSide
  }));
  applyFogShader(mesh.material, true);
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  view.scene.add(mesh);
  view.skirt = mesh;
  view.skirtFog = null;
}

function applySkirtFog() {
  // Fog is sampled in the skirt shader.
}

function fogSample(x, y) {
  if (!G || !G.fog) return 1;
  const fx = clamp(x / 42 - 0.5, 0, world.fogW - 1.001);
  const fy = clamp(y / 42 - 0.5, 0, world.fogH - 1.001);
  const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
  const at = (ix, iy, arr) => arr[clamp(iy, 0, world.fogH - 1) * world.fogW + clamp(ix, 0, world.fogW - 1)];
  const bil = (arr) => {
    const a = at(x0, y0, arr), b = at(x0 + 1, y0, arr), c = at(x0, y0 + 1, arr), d = at(x0 + 1, y0 + 1, arr);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  const vis = bil(world.fogVis);
  const seen = bil(world.fogSeen);
  if (vis > 0.92) return 1;
  const lit = 0.16 + seen * 0.30;
  return lit + (1 - lit) * vis;
}

function ensureFogTexture() {
  const w = world.fogW || 62;
  const h = world.fogH || 41;
  if (view.fogTex && view.fogTex.image.width === w && view.fogTex.image.height === h) return view.fogTex;
  if (view.fogTex) view.fogTex.dispose();
  view.fogMats = [];
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  tex.flipY = false;
  view.fogTex = tex;
  view.fogData = data;
  return tex;
}

function uploadFogTexture() {
  ensureFogTexture();
  const data = view.fogData;
  const w = world.fogW, h = world.fogH;
  if (!G || !G.fog || !world.fogVis) {
    data.fill(255);
  } else {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const vis = world.fogVis[i];
        const seen = world.fogSeen[i];
        let shade = 1;
        if (!vis) {
          const lit = 0.16 + seen * 0.30;
          shade = lit;
        }
        const v = (shade * 255) | 0;
        data[i * 4] = v;
        data[i * 4 + 1] = v;
        data[i * 4 + 2] = v;
        data[i * 4 + 3] = 255;
      }
    }
  }
  view.fogTex.needsUpdate = true;
  const on = G && G.fog ? 1 : 0;
  (view.fogMats || []).forEach((mat) => {
    const u = mat.userData.fogUniforms;
    if (!u) return;
    u.uFogMap.value = view.fogTex;
    u.uFogOn.value = on;
  });
}

function applyFogShader(mat, skirt) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFogMap = { value: view.fogTex || ensureFogTexture() };
    shader.uniforms.uFogOn = { value: 1 };
    shader.uniforms.uWorldSize = { value: new THREE.Vector2(WORLD.w, WORLD.h) };
    view.fogUniforms = shader.uniforms;
    mat.userData.fogUniforms = shader.uniforms;
    if (!view.fogMats) view.fogMats = [];
    if (view.fogMats.indexOf(mat) < 0) view.fogMats.push(mat);
    shader.vertexShader = 'varying vec2 vFogXZ;\n' + (skirt ? 'attribute float fade;\nvarying float vFade;\n' : '') + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vFogXZ = vec2(transformed.x, transformed.z);
       ${skirt ? 'vFade = fade;' : ''}`
    );
    shader.fragmentShader = 'uniform sampler2D uFogMap;\nuniform float uFogOn;\nuniform vec2 uWorldSize;\nvarying vec2 vFogXZ;\n'
      + (skirt ? 'varying float vFade;\n' : '')
      + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         if (uFogOn > 0.5) {
           vec2 fogUv = vec2(clamp(vFogXZ.x / uWorldSize.x, 0.0, 1.0), clamp(vFogXZ.y / uWorldSize.y, 0.0, 1.0));
           float fogS = texture2D(uFogMap, fogUv).r;
           ${skirt ? 'fogS *= (1.0 - vFade * 0.62);' : ''}
           diffuseColor.rgb *= fogS;
         }${skirt ? ' else { diffuseColor.rgb *= (1.0 - vFade * 0.62); }' : ''}`
      );
  };
  mat.customProgramCacheKey = () => (skirt ? 'skirt-fog' : 'terrain-fog');
}

function pineGeometry() {
  const trunk = new THREE.CylinderGeometry(1.5, 2.3, 11, 5);
  trunk.translate(0, 5.5, 0);
  const c1 = new THREE.ConeGeometry(11.5, 16, 6);
  c1.translate(0, 16, 0);
  const c2 = new THREE.ConeGeometry(8.6, 14, 6);
  c2.translate(0, 24, 0);
  const c3 = new THREE.ConeGeometry(5.2, 12, 6);
  c3.translate(0, 32, 0);
  const crown = mergeGeometries([c1, c2, c3], false);
  c1.dispose();
  c2.dispose();
  c3.dispose();
  return { trunk, crown };
}

function buildMetalProps() {
  const q = settings();
  const count = Math.floor(28 * Math.max(0.55, q.trees));
  const steel = new THREE.MeshPhongMaterial({ color: 0xc5d0d6, specular: 0xd8e6ee, shininess: 48, flatShading: true });
  const dark = new THREE.MeshPhongMaterial({ color: 0x4a555c, specular: 0x8aa0aa, shininess: 28, flatShading: true });
  const glow = new THREE.MeshLambertMaterial({ color: 0xffc46a, emissive: 0xff9a30, emissiveIntensity: 1.15, flatShading: true });
  const pylonGeo = new THREE.CylinderGeometry(6.4, 9.2, 58, 6);
  pylonGeo.translate(0, 29, 0);
  const stackGeo = new THREE.CylinderGeometry(8.4, 11.2, 52, 8);
  stackGeo.translate(0, 26, 0);
  const capGeo = new THREE.CylinderGeometry(10.2, 8.8, 8, 8);
  capGeo.translate(0, 54, 0);
  const mastGeo = new THREE.CylinderGeometry(1.6, 2.6, 78, 5);
  mastGeo.translate(0, 39, 0);
  const dishGeo = new THREE.BoxGeometry(14, 1.8, 9);
  dishGeo.translate(0, 72, 0);
  const girderGeo = new THREE.BoxGeometry(46, 4.2, 4.2);
  girderGeo.translate(0, 34, 0);
  const legGeo = new THREE.BoxGeometry(4.2, 36, 4.2);
  legGeo.translate(0, 18, 0);
  const pylons = new THREE.InstancedMesh(pylonGeo, steel, count);
  const stacks = new THREE.InstancedMesh(stackGeo, dark, count);
  const caps = new THREE.InstancedMesh(capGeo, glow, count);
  const masts = new THREE.InstancedMesh(mastGeo, steel, count);
  const dishes = new THREE.InstancedMesh(dishGeo, steel, count);
  const girders = new THREE.InstancedMesh(girderGeo, steel, count);
  const legs = new THREE.InstancedMesh(legGeo, dark, count * 2);
  const dummy = new THREE.Object3D();
  let n = 0;
  let seed = MAPS[world.mapIdx].seed * 41;
  const sr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let guard = 0;
  const m = MAPS[world.mapIdx];
  while (n < count && guard++ < count * 14) {
    const x = 70 + sr() * (WORLD.w - 140);
    const y = 70 + sr() * (WORLD.h - 140);
    if (hyp(x - m.player.x, y - m.player.y) < 130 || hyp(x - m.enemy.x, y - m.enemy.y) < 130) continue;
    if (slopeAt(x, y).mag > 0.36) continue;
    const gy = heightAt(x, y) * HEIGHT_SCALE;
    const s = 1.05 + sr() * 0.45;
    const yaw = sr() * 6;
    const kind = n % 4;
    dummy.rotation.set(0, yaw, 0);
    const hide = () => { dummy.scale.setScalar(0.0001); dummy.position.set(x, gy - 80, y); dummy.updateMatrix(); };
    const show = (px, pz) => { dummy.scale.setScalar(s); dummy.position.set(px, gy, pz); dummy.updateMatrix(); };
    if (kind === 0) show(x, y); else hide();
    pylons.setMatrixAt(n, dummy.matrix);
    if (kind === 1) show(x, y); else hide();
    stacks.setMatrixAt(n, dummy.matrix);
    caps.setMatrixAt(n, dummy.matrix);
    if (kind === 2) show(x, y); else hide();
    masts.setMatrixAt(n, dummy.matrix);
    dishes.setMatrixAt(n, dummy.matrix);
    if (kind === 3) show(x, y); else hide();
    girders.setMatrixAt(n, dummy.matrix);
    if (kind === 3) show(x - 16, y); else hide();
    legs.setMatrixAt(n * 2, dummy.matrix);
    if (kind === 3) show(x + 16, y); else hide();
    legs.setMatrixAt(n * 2 + 1, dummy.matrix);
    n++;
  }
  [pylons, stacks, caps, masts, dishes, girders].forEach((mesh) => {
    mesh.count = n;
    mesh.castShadow = settings().shadows;
    mesh.instanceMatrix.needsUpdate = true;
  });
  legs.count = n * 2;
  legs.castShadow = settings().shadows;
  legs.instanceMatrix.needsUpdate = true;
  const group = new THREE.Group();
  group.add(pylons, stacks, caps, masts, dishes, girders, legs);
  group.traverse((o) => { o.matrixAutoUpdate = false; if (o.updateMatrix) o.updateMatrix(); });
  view.scene.add(group);
  view.props = group;
  view.pines = null;
  view.pineBases = null;
}

function buildTrees() {
  const q = settings();
  const iceWorld = !!MAPS[world.mapIdx].ice;
  const clusters = Math.floor(36 * Math.max(0.45, q.trees));
  const per = 5;
  const count = clusters * per;
  if (count <= 0) return;
  const parts = pineGeometry();
  const foliageMat = new THREE.MeshLambertMaterial({
    color: iceWorld ? 0x3f5c56 : (MAPS[world.mapIdx].id === 'heart' ? 0x6a4a34 : 0x3d7a38),
    flatShading: true
  });
  const trunkMat = new THREE.MeshLambertMaterial({ color: iceWorld ? 0x4a3c32 : 0x5a3c28, flatShading: true });
  const crowns = new THREE.InstancedMesh(parts.crown, foliageMat, count);
  const trunks = new THREE.InstancedMesh(parts.trunk, trunkMat, count);
  let snows = null;
  if (iceWorld) {
    const snowTop = new THREE.ConeGeometry(6.8, 9.2, 6);
    snowTop.translate(0, 31.8, 0);
    const snowMid = new THREE.ConeGeometry(8.8, 6.4, 6);
    snowMid.translate(0, 24.2, 0);
    const snowGeo = mergeGeometries([snowTop, snowMid], false);
    snowTop.dispose();
    snowMid.dispose();
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf4f8fc, flatShading: true });
    snows = new THREE.InstancedMesh(snowGeo, snowMat, count);
  }
  const dummy = new THREE.Object3D();
  const bases = [];
  let n = 0;
  let placed = 0;
  let seed = MAPS[world.mapIdx].seed * 17;
  const sr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let guard = 0;
  const m = MAPS[world.mapIdx];
  while (placed < clusters && n < count && guard++ < clusters * 14) {
    const cx = 50 + sr() * (WORLD.w - 100);
    const cy = 50 + sr() * (WORLD.h - 100);
    if (hyp(cx - m.player.x, cy - m.player.y) < 150 || hyp(cx - m.enemy.x, cy - m.enemy.y) < 150) continue;
    if (slopeAt(cx, cy).mag > 0.34) continue;
    if (world.water != null && heightAt(cx, cy) < world.water + 0.03) continue;
    placed++;
    const members = 3 + ((sr() * 3) | 0);
    for (let k = 0; k < members && n < count; k++) {
      const x = cx + (sr() - 0.5) * 28;
      const y = cy + (sr() - 0.5) * 28;
      if (world.water != null && heightAt(x, y) < world.water + 0.02) continue;
      const s = 1.05 + sr() * 0.55;
      const gy = heightAt(x, y) * HEIGHT_SCALE;
      bases.push({ x, y, gy, s, yaw: sr() * 6, phase: sr() * 6 });
      dummy.position.set(x, gy, y);
      dummy.scale.setScalar(s);
      dummy.rotation.set(0, bases[n].yaw, 0);
      dummy.updateMatrix();
      crowns.setMatrixAt(n, dummy.matrix);
      trunks.setMatrixAt(n, dummy.matrix);
      if (snows) snows.setMatrixAt(n, dummy.matrix);
      n++;
    }
  }
  crowns.count = n;
  trunks.count = n;
  crowns.castShadow = settings().shadows;
  trunks.castShadow = settings().shadows;
  crowns.instanceMatrix.needsUpdate = true;
  trunks.instanceMatrix.needsUpdate = true;
  const group = new THREE.Group();
  group.add(trunks);
  group.add(crowns);
  if (snows) {
    snows.count = n;
    snows.castShadow = settings().shadows;
    snows.instanceMatrix.needsUpdate = true;
    group.add(snows);
  }
  view.scene.add(group);
  view.trees = group;
  view.pines = { crowns, trunks, snows };
  view.pineBases = bases;
}

function buildRocks() {
  const q = settings();
  const count = Math.floor(120 * Math.max(0.45, q.trees));
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshLambertMaterial({ color: MAPS[world.mapIdx].metal ? 0x8a8076 : MAPS[world.mapIdx].ice ? 0x6d7c8a : 0x8d8578, flatShading: true });
  const rocks = new THREE.InstancedMesh(geo, mat, count + 8);
  const dummy = new THREE.Object3D();
  let n = 0;
  let seed = MAPS[world.mapIdx].seed * 29;
  const sr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let guard = 0;
  while (n < count && guard++ < count * 16) {
    const x = 50 + sr() * (WORLD.w - 100);
    const y = 50 + sr() * (WORLD.h - 100);
    const m = MAPS[world.mapIdx];
    if (hyp(x - m.player.x, y - m.player.y) < 88 || hyp(x - m.enemy.x, y - m.enemy.y) < 88) continue;
    if (world.water != null && heightAt(x, y) < world.water + 0.015) continue;
    const slope = slopeAt(x, y).mag;
    const ridge = ridgeClear(x, y);
    if (slope < 0.12 && ridge > 36 && !(m.metal && slope > 0.06)) continue;
    const s = 12 + sr() * 18;
    dummy.position.set(x, heightAt(x, y) * HEIGHT_SCALE + s * 0.18, y);
    dummy.scale.set(s * (0.85 + sr() * 0.55), s * (0.5 + sr() * 0.45), s * (0.8 + sr() * 0.5));
    dummy.rotation.set(sr() * 0.6, sr() * 6, sr() * 0.5);
    dummy.updateMatrix();
    rocks.setMatrixAt(n++, dummy.matrix);
  }
  if (world.lakes && world.lakes.length) {
    const lake = world.lakes[0];
    for (let i = 0; i < 7 && n < count + 8; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const x = lake.x + Math.cos(a) * (lake.rx + 18);
      const y = lake.y + Math.sin(a) * (lake.ry + 16);
      if (x < 40 || y < 40 || x > WORLD.w - 40 || y > WORLD.h - 40) continue;
      if (world.water != null && heightAt(x, y) < world.water + 0.01) continue;
      const s = 14 + (i % 3) * 4;
      dummy.position.set(x, heightAt(x, y) * HEIGHT_SCALE + s * 0.16, y);
      dummy.scale.set(s * 1.1, s * 0.7, s);
      dummy.rotation.set(0.2, a, 0.1);
      dummy.updateMatrix();
      rocks.setMatrixAt(n++, dummy.matrix);
    }
  }
  rocks.count = n;
  rocks.castShadow = settings().shadows;
  rocks.receiveShadow = true;
  rocks.instanceMatrix.needsUpdate = true;
  rocks.matrixAutoUpdate = false;
  rocks.updateMatrix();
  view.scene.add(rocks);
  view.rocks = rocks;
}

function buildWater() {
  if (world.water == null || MAPS[world.mapIdx].ice) return;
  const low = isLow();
  const level = world.water * HEIGHT_SCALE;
  const geo = new THREE.PlaneGeometry(WORLD.w, WORLD.h, low ? 48 : 96, low ? 32 : 64);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const depths = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + WORLD.w * 0.5;
    const z = pos.getZ(i) + WORLD.h * 0.5;
    pos.setXYZ(i, x, level, z);
    const h = renderHeightAt(x, z);
    const depth = clamp((world.water - h) / 0.09, 0, 1);
    depths[i] = depth;
    colors[i * 3] = srgbToLinear(0.07 + (1 - depth) * 0.16);
    colors[i * 3 + 1] = srgbToLinear(0.24 + (1 - depth) * 0.16);
    colors[i * 3 + 2] = srgbToLinear(0.32 + (1 - depth) * 0.14);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('depthHint', new THREE.BufferAttribute(depths, 1));
  geo.computeVertexNormals();
  const mat = low
    ? new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      depthTest: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    })
    : new THREE.MeshPhongMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      shininess: 110,
      specular: 0xc8eef4,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1
    });
  if (!low && view.terrainMaps && view.terrainMaps.shoreTex) applyWaterShoreClip(mat, view.terrainMaps.shoreTex);
  const water = new THREE.Mesh(geo, mat);
  water.renderOrder = 2;
  water.frustumCulled = false;
  view.scene.add(water);
  view.water = water;

  if (low) return;

  const step = 3;
  const shore = world.water + 0.002;
  const nx = Math.ceil(WORLD.w / step);
  const nz = Math.ceil(WORLD.h / step);
  const foamPos = [];
  const foamIdx = [];
  const foamCol = [];
  const emitFoam = (ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.35) return;
    let nx = -dz / len, nz = dx / len;
    const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
    const hA = renderHeightAt(mx + nx * 6, mz + nz * 6);
    const hB = renderHeightAt(mx - nx * 6, mz - nz * 6);
    if (hB > hA) { nx = -nx; nz = -nz; }
    const base = foamPos.length / 3;
    const push = (x, z, lift, r, g, b) => {
      foamPos.push(x, level + lift, z);
      foamCol.push(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b));
    };
    push(ax + nx * 6.2, az + nz * 6.2, 0.2, 0.24, 0.42, 0.44);
    push(ax - nx * 2.0, az - nz * 2.0, 0.32, 0.72, 0.8, 0.76);
    push(bx - nx * 2.0, bz - nz * 2.0, 0.32, 0.72, 0.8, 0.76);
    push(bx + nx * 6.2, bz + nz * 6.2, 0.2, 0.24, 0.42, 0.44);
    foamIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x0 = ix * step;
      const z0 = iz * step;
      const x1 = Math.min(WORLD.w, x0 + step);
      const z1 = Math.min(WORLD.h, z0 + step);
      const corners = [
        { x: x0, z: z0, h: renderHeightAt(x0, z0) },
        { x: x1, z: z0, h: renderHeightAt(x1, z0) },
        { x: x1, z: z1, h: renderHeightAt(x1, z1) },
        { x: x0, z: z1, h: renderHeightAt(x0, z1) }
      ];
      const hits = [];
      for (let c = 0; c < 4; c++) {
        const a = corners[c];
        const b = corners[(c + 1) % 4];
        if ((a.h < shore) === (b.h < shore)) continue;
        const t = (shore - a.h) / ((b.h - a.h) || 0.0001);
        hits.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
      if (hits.length >= 2) emitFoam(hits[0].x, hits[0].z, hits[1].x, hits[1].z);
      if (hits.length >= 4) emitFoam(hits[2].x, hits[2].z, hits[3].x, hits[3].z);
    }
  }
  if (foamPos.length) {
    const foamGeo = new THREE.BufferGeometry();
    foamGeo.setAttribute('position', new THREE.Float32BufferAttribute(foamPos, 3));
    foamGeo.setAttribute('color', new THREE.Float32BufferAttribute(foamCol, 3));
    foamGeo.setIndex(foamIdx);
    const foamMat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.4, depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const foam = new THREE.Mesh(foamGeo, foamMat);
    foam.renderOrder = 3;
    foam.frustumCulled = false;
    view.scene.add(foam);
    view.foam = foam;
  }
}

function applyWaterShoreClip(mat, shoreTex) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uShore = { value: shoreTex };
    shader.uniforms.uWorldSize = { value: new THREE.Vector2(WORLD.w, WORLD.h) };
    shader.vertexShader = 'varying vec2 vWorldXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vWorldXZ = vec2(transformed.x, transformed.z);`
    );
    shader.fragmentShader = 'varying vec2 vWorldXZ;\nuniform sampler2D uShore;\nuniform vec2 uWorldSize;\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       vec2 shoreUv = vec2(vWorldXZ.x / uWorldSize.x, 1.0 - vWorldXZ.y / uWorldSize.y);
       float shoreS = texture2D(uShore, shoreUv).r;
       if (shoreS > 0.518) discard;
       float shoreEdge = smoothstep(0.448, 0.518, shoreS);
       diffuseColor.a *= mix(1.0, 0.18, shoreEdge);
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.7, 0.68), shoreEdge * 0.42);`
    );
  };
  mat.customProgramCacheKey = () => 'water-shore-clip';
}

function shadowGroundY(x, z) {
  return Math.max(
    renderHeightAt(x, z),
    renderHeightAt(x + 7, z),
    renderHeightAt(x - 7, z),
    renderHeightAt(x, z + 7),
    renderHeightAt(x, z - 7)
  ) * HEIGHT_SCALE + 2.4;
}

function refreshTerrainMesh() {
  if (!world.terrainDirty || !view.terrain) return;
  const pos = view.terrain.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, renderHeightAt(x, z) * HEIGHT_SCALE);
  }
  pos.needsUpdate = true;
  view.terrain.geometry.computeVertexNormals();
  if (view.terrainMaps && view.terrainMaps.shoreTex) refreshShoreMask(view.terrainMaps.shoreTex);
  world.terrainDirty = false;
}

function swayPines(dt) {
  if (!view.pines || !view.pineBases) return;
  const dummy = new THREE.Object3D();
  const t = (G && G.t) || 0;
  for (let i = 0; i < view.pineBases.length; i++) {
    const b = view.pineBases[i];
    const sway = Math.sin(t * 1.3 + b.phase) * 0.045;
    dummy.position.set(b.x, b.gy, b.y);
    dummy.scale.setScalar(b.s);
    dummy.rotation.set(sway, b.yaw, sway * 0.6);
    dummy.updateMatrix();
    view.pines.crowns.setMatrixAt(i, dummy.matrix);
    view.pines.trunks.setMatrixAt(i, dummy.matrix);
    if (view.pines.snows) view.pines.snows.setMatrixAt(i, dummy.matrix);
  }
  view.pines.crowns.instanceMatrix.needsUpdate = true;
  view.pines.trunks.instanceMatrix.needsUpdate = true;
  if (view.pines.snows) view.pines.snows.instanceMatrix.needsUpdate = true;
}

function animateWater() {
  if (!view.water) return;
  const pos = view.water.geometry.attributes.position;
  const col = view.water.geometry.attributes.color;
  const depthAttr = view.water.geometry.attributes.depthHint;
  const t = (G && G.t) || 0;
  const level = world.water * HEIGHT_SCALE;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const depth = depthAttr ? depthAttr.getX(i) : 0.6;
    const wave = Math.sin(t * 1.4 + x * 0.02) * 0.45 + Math.cos(t * 1.1 + z * 0.018) * 0.32;
    const amp = depth < 0.04 ? 0.06 : (0.22 + depth * 0.7);
    pos.setY(i, level + wave * amp);
    const glint = Math.max(0, Math.sin(t * 1.8 + x * 0.035 + z * 0.02)) * 0.18;
    col.setXYZ(
      i,
      srgbToLinear(Math.min(1, 0.07 + (1 - depth) * 0.16 + glint * 0.1)),
      srgbToLinear(Math.min(1, 0.24 + (1 - depth) * 0.16 + glint * 0.18)),
      srgbToLinear(Math.min(1, 0.32 + (1 - depth) * 0.14 + glint * 0.16))
    );
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
}

function syncShadows() {
  if (!view.shadows || !G) return;
  const dummy = new THREE.Object3D();
  let n = 0;
  G.ents.forEach((e) => {
    if (e.dead || n >= 128) return;
    if (e.team === 1 && !entityVisible(e)) return;
    dummy.position.set(e.x, shadowGroundY(e.x, e.y), e.y);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    const s = (e.kind === 'b' ? e.r * 3.55 : e.r * 2.7) * MODEL_SCALE;
    dummy.scale.set(s, s * 0.94, 1);
    dummy.updateMatrix();
    view.shadows.setMatrixAt(n++, dummy.matrix);
  });
  G.wrecks.forEach((w) => {
    if (n >= 128 || !wreckVisible(w)) return;
    dummy.position.set(w.x, shadowGroundY(w.x, w.y), w.y);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    const s = (w.r || 14) * MODEL_SCALE * 1.7;
    dummy.scale.set(s, s * 0.82, 1);
    dummy.updateMatrix();
    view.shadows.setMatrixAt(n++, dummy.matrix);
  });
  view.shadows.count = n;
  view.shadows.instanceMatrix.needsUpdate = true;
}

function clearEntMeshes() {
  view.ents.forEach((mesh) => view.scene.remove(mesh));
  view.ents.clear();
  view.wrecks.forEach((mesh) => view.scene.remove(mesh));
  view.wrecks.clear();
}

function applyFogColors(force) {
  if (!G || !view.terrain) return;
  if (!force && !world.fogDirty && !view.fogDirty) return;
  uploadFogTexture();
  world.fogDirty = false;
  view.fogDirty = false;
}

export function clampCam() {
  if (!G) return;
  const zoom = Math.max(0.45, G.cam.z || 1);
  const margin = 96 + Math.max(0, 1.2 - zoom) * 170;
  G.cam.x = clamp(G.cam.x, margin, WORLD.w - margin);
  G.cam.y = clamp(G.cam.y, margin, WORLD.h - margin);
}

export function updateCamera() {
  if (!G) return;
  clampCam();
  const cam = G.cam;
  const dist = 760 / cam.z;
  const elev = view.camElev == null ? 0.78 : view.camElev;
  const yaw = cam.yaw || 0;
  const tx = cam.x, tz = cam.y;
  const ty = heightAt(tx, tz) * HEIGHT_SCALE;
  const cx = tx - Math.sin(yaw) * dist * Math.cos(elev);
  const cz = tz + Math.cos(yaw) * dist * Math.cos(elev);
  const cy = ty + dist * Math.sin(elev);
  view.camera.position.set(cx, cy, cz);
  view.camera.lookAt(tx, ty + 10, tz);
  view.camera.updateMatrixWorld();

  view.sun.position.set(tx - 620, ty + 900, tz - 380);
  view.sun.target.position.set(tx, ty, tz);
  view.sun.target.updateMatrixWorld();
}

export function updateCamCorners() {
  if (!view.camera) return;
  view.camCorners = [
    screenToGround(0, 0),
    screenToGround(view.width, 0),
    screenToGround(view.width, view.height),
    screenToGround(0, view.height)
  ].filter(Boolean);
}

function terrainY(x, z) {
  const cx = clamp(x, 0, WORLD.w);
  const cz = clamp(z, 0, WORLD.h);
  return renderHeightAt(cx, cz) * HEIGHT_SCALE;
}

function marchHeightfield(ray) {
  const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z;
  const dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
  const maxT = 6200;
  const step = 10;
  let prevT = 0;
  let prevX = ox, prevZ = oz;
  let prevAbove = oy >= terrainY(ox, oz) - 0.001;
  for (let t = step; t <= maxT; t += step) {
    const x = ox + dx * t;
    const y = oy + dy * t;
    const z = oz + dz * t;
    const inside = x >= -2 && z >= -2 && x <= WORLD.w + 2 && z <= WORLD.h + 2;
    if (!inside) {
      prevT = t;
      prevX = x;
      prevZ = z;
      prevAbove = true;
      if (t > 80 && (x < -400 || z < -400 || x > WORLD.w + 400 || z > WORLD.h + 400)) break;
      continue;
    }
    const above = y >= terrainY(x, z);
    if (prevAbove && !above) {
      let lo = prevT, hi = t;
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) * 0.5;
        const mx = ox + dx * mid;
        const my = oy + dy * mid;
        const mz = oz + dz * mid;
        if (my >= terrainY(mx, mz)) lo = mid;
        else hi = mid;
      }
      const hx = ox + dx * hi;
      const hz = oz + dz * hi;
      if (hx >= 0 && hz >= 0 && hx <= WORLD.w && hz <= WORLD.h) return { x: hx, y: hz };
    }
    prevAbove = above;
    prevT = t;
    prevX = x;
    prevZ = z;
  }
  return null;
}

export function screenToGround(sx, sy) {
  if (!view.terrain) return null;
  view.pointer.x = (sx / view.width) * 2 - 1;
  view.pointer.y = -(sy / view.height) * 2 + 1;
  view.raycaster.setFromCamera(view.pointer, view.camera);
  const hit = marchHeightfield(view.raycaster.ray);
  if (hit) return hit;
  const pt = new THREE.Vector3();
  if (view.raycaster.ray.intersectPlane(view.groundPlane, pt)) return { x: pt.x, y: pt.z };
  return null;
}

export function pickEntity(sx, sy) {
  if (!G) return null;
  let best = null, bestD = 28;
  const v = new THREE.Vector3();
  for (let i = 0; i < G.ents.length; i++) {
    const e = G.ents[i];
    if (e.dead) continue;
    if (e.team === 1 && !entityVisible(e)) continue;
    const y = heightAt(e.x, e.y) * HEIGHT_SCALE + (e.fly ? 46 : 12);
    v.set(e.x, y, e.y).project(view.camera);
    if (v.z > 1) continue;
    const px = (v.x * 0.5 + 0.5) * view.width;
    const py = (-v.y * 0.5 + 0.5) * view.height;
    const d = hyp(px - sx, py - sy);
    const rad = e.kind === 'b' ? 26 : 18;
    if (d < Math.max(bestD, rad) && d < rad + 8) {
      if (!best || d < bestD || (e.kind === 'u' && best.kind === 'b')) {
        best = e; bestD = d;
      }
    }
  }
  // wrecks
  if (!best) {
    for (let i = 0; i < G.wrecks.length; i++) {
      const w = G.wrecks[i];
      if (!wreckVisible(w)) continue;
      const y = heightAt(w.x, w.y) * HEIGHT_SCALE + 4;
      v.set(w.x, y, w.y).project(view.camera);
      const px = (v.x * 0.5 + 0.5) * view.width;
      const py = (-v.y * 0.5 + 0.5) * view.height;
      const d = hyp(px - sx, py - sy);
      if (d < 16) return { wreck: w };
    }
  }
  return best;
}

export function entitiesInScreenRect(x0, y0, x1, y1) {
  const minx = Math.min(x0, x1), maxx = Math.max(x0, x1);
  const miny = Math.min(y0, y1), maxy = Math.max(y0, y1);
  const v = new THREE.Vector3();
  const units = [];
  const buildings = [];
  G.ents.forEach((e) => {
    if (e.dead || e.team !== 0) return;
    const y = heightAt(e.x, e.y) * HEIGHT_SCALE + 10;
    v.set(e.x, y, e.y).project(view.camera);
    const px = (v.x * 0.5 + 0.5) * view.width;
    const py = (-v.y * 0.5 + 0.5) * view.height;
    if (px >= minx && px <= maxx && py >= miny && py <= maxy) {
      if (e.kind === 'u') units.push(e); else buildings.push(e);
    }
  });
  return units.length ? units : buildings;
}

const _syncV = new THREE.Vector3();
function entityOnScreen(x, y, h, pad) {
  _syncV.set(x, h, y).project(view.camera);
  if (_syncV.z > 1.05) return false;
  const px = (_syncV.x * 0.5 + 0.5) * view.width;
  const py = (-_syncV.y * 0.5 + 0.5) * view.height;
  const m = pad == null ? 90 : pad;
  return px >= -m && py >= -m && px <= view.width + m && py <= view.height + m;
}

function syncEntities(dt) {
  const seen = new Set();
  G.ents.forEach((e) => {
    if (e.dead) return;
    const show = e.team === 0 || entityVisible(e);
    let mesh = view.ents.get(e.id);
    if (!show) {
      if (mesh) mesh.visible = false;
      return;
    }
    const gy = heightAt(e.x, e.y) * HEIGHT_SCALE + (e.fly ? 48 : 12);
    if (!entityOnScreen(e.x, e.y, gy, e.kind === 'b' ? 140 : 90)) {
      if (mesh) {
        mesh.visible = false;
        seen.add(e.id);
      }
      return;
    }
    if (!mesh) {
      mesh = e.kind === 'b' ? makeBuildingModel(e.type, e.team) : makeUnitModel(e.type, e.team);
      mesh.userData.id = e.id;
      view.scene.add(mesh);
      view.ents.set(e.id, mesh);
    }
    seen.add(e.id);
    mesh.visible = true;
    mesh.matrixAutoUpdate = true;
    let h = heightAt(e.x, e.y);
    if (e.kind === 'b') {
      const r = e.r * 0.72;
      h = Math.min(h, heightAt(e.x + r, e.y), heightAt(e.x - r, e.y), heightAt(e.x, e.y + r), heightAt(e.x, e.y - r));
    }
    const flyH = e.fly ? 48 : 0;
    const bob = e.kind === 'u' && !e.fly && Math.hypot(e.vx, e.vy) > 4 ? Math.sin(e.walkPh * 2) * 0.35 : 0;
    mesh.position.set(e.x, h * HEIGHT_SCALE + flyH + bob - (e.kind === 'b' ? 1.2 : 0), e.y);
    mesh.scale.setScalar(MODEL_SCALE);
    if (e.kind === 'u' && !e.fly) {
      const sl = slopeAt(e.x, e.y);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = -e.angle + Math.PI / 2;
      mesh.rotation.x = clamp(sl.hy * 1.6, -0.45, 0.45);
      mesh.rotation.z = clamp(-sl.hx * 1.6, -0.45, 0.45);
    } else {
      mesh.rotation.set(0, e.kind === 'u' ? -e.angle + Math.PI / 2 : 0, 0);
    }
    const turret = mesh.userData.turret;
    const barrel = mesh.userData.barrel;
    if (turret) turret.rotation.y = -(e.turret - (e.kind === 'u' ? e.angle : 0));
    if (barrel) barrel.rotation.x = -(e.barrel || 0) + (barrel.userData.rest || 0);
    if (barrel) barrel.position.z = -(e.recoil || 0) * 4.4;
    if (turret && e.recoil) turret.position.z = (turret.userData.baseZ || 0) - e.recoil * 1.1;

    const body = mesh.userData.body;
    if (body && body.userData.legs) {
      const moving = Math.hypot(e.vx, e.vy) > 4;
      const firing = (e.recoil || 0) > 0.25;
      body.userData.legs.forEach((leg, idx) => {
        const hip = leg.hip || leg;
        const knee = leg.knee;
        const phase = e.walkPh + idx * Math.PI;
        const stride = moving && !firing ? Math.sin(phase) : 0;
        hip.rotation.x = stride * 0.62;
        if (knee) knee.rotation.x = moving && !firing ? Math.max(0.05, -stride) * 0.85 : 0.08;
      });
    }
    if (body && body.userData.rotor) body.userData.rotor.rotation.y += dt * (e.type === 'wind' ? 1.5 + G.wind * 0.12 : 6);
    if (body && body.userData.dish) body.userData.dish.rotation.y += dt * 1.6;
    if (turret && turret.userData.dish) turret.userData.dish.rotation.y += dt * 2.2;
    if (body && body.userData.piston) body.userData.piston.position.y = 17.2 + Math.sin(G.t * 3.4 + e.id) * 2.6;
    if (body && body.userData.panels) body.userData.panels.rotation.x = -0.42 + Math.sin(G.t * 0.35 + e.id) * 0.16;
    if (body && body.userData.gantry) {
      const busy = (e.queue && e.queue.length) || e.constructing;
      body.userData.gantry.rotation.y = busy ? Math.sin(G.t * 1.5) * 0.7 : Math.sin(G.t * 0.4) * 0.15;
      if (body.userData.nano) {
        const pulse = busy ? 1.15 + Math.sin(G.t * 8) * 0.35 : 0.7;
        body.userData.nano.scale.setScalar(pulse);
      }
    }

    if (e.kind === 'b' && e.constructing) {
      const p = clamp(e.progress, 0.08, 1);
      body.scale.set(1, p, 1);
      body.visible = p > 0.12;
      const wire = ensureBuildingWire(mesh);
      wire.visible = true;
      wire.scale.set(1, 1, 1);
    } else {
      if (mesh.userData.wire) disposeBuildingWire(mesh);
      if (body) { body.scale.set(1, 1, 1); body.visible = true; }
    }

    if (e.kind === 'b' && !e.constructing) {
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
    }

    if (e.flash > 0) mesh.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) o.material = o.material; });
  });

  view.ents.forEach((mesh, id) => {
    if (!seen.has(id)) {
      const live = byId(id);
      if (!live || live.dead) {
        view.scene.remove(mesh);
        view.ents.delete(id);
      } else mesh.visible = false;
    }
  });

  const wreckSeen = new Set();
  G.wrecks.forEach((w) => {
    if (!wreckVisible(w)) return;
    wreckSeen.add(w.id);
    let mesh = view.wrecks.get(w.id);
    if (!mesh) {
      mesh = makeWreckModel(w.type, 0);
      view.scene.add(mesh);
      view.wrecks.set(w.id, mesh);
    }
    mesh.matrixAutoUpdate = true;
    mesh.position.set(w.x, heightAt(w.x, w.y) * HEIGHT_SCALE, w.y);
    mesh.rotation.y = w.angle || 0;
    const s = clamp(w.metal / Math.max(8, w.max), 0.35, 1);
    mesh.scale.setScalar(MODEL_SCALE * (0.7 + s * 0.5));
    mesh.rotation.z = Math.sin((w.angle || 0) + w.id) * 0.08;
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
  });
  view.damageFxT -= dt;
  if (view.damageFxT <= 0 && !G.paused) {
    view.damageFxT = 0.22;
    G.ents.forEach((e) => {
      if (e.dead || e.kind !== 'b' || e.constructing || e.hp > e.maxhp * 0.5) return;
      if (e.team === 1 && !entityVisible(e)) return;
      if (G.parts.length > 380) return;
      G.parts.push({ kind: 'smoke', x: e.x + (Math.random() - 0.5) * 8, y: e.y + (Math.random() - 0.5) * 8, z: 16, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, vz: 12, t: 0, life: 1.3, dark: true });
      if (Math.random() < 0.35) G.parts.push({ kind: 'spark', x: e.x, y: e.y, z: 14, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, t: 0, life: 0.28 });
    });
  }
  view.wreckSmokeT -= dt;
  if (view.wreckSmokeT <= 0 && !G.paused) {
    view.wreckSmokeT = 0.28;
    G.wrecks.forEach((w) => {
      if (!wreckVisible(w) || G.parts.length > 380) return;
      G.parts.push({ kind: 'smoke', x: w.x + (Math.random() - 0.5) * 6, y: w.y + (Math.random() - 0.5) * 6, z: 8, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, vz: 10 + Math.random() * 8, t: 0, life: 1.15, dark: true });
    });
  }
  view.wrecks.forEach((mesh, id) => {
    if (!wreckSeen.has(id)) { view.scene.remove(mesh); view.wrecks.delete(id); }
  });
}

const fxPools = Object.create(null);
function contactShadowTexture() {
  if (view.contactTex) return view.contactTex;
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S * 2 - 1;
      const v = (y + 0.5) / S * 2 - 1;
      const d = Math.hypot(u, v);
      const a = clamp(1 - d, 0, 1);
      const core = clamp(1 - d / 0.62, 0, 1);
      const soft = a * a * (3 - 2 * a);
      const i = (y * S + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = ((core * 0.7 + soft * 0.3) * 250) | 0;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.needsUpdate = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  view.contactTex = tex;
  return tex;
}
function smokeTexture() {
  if (view.smokeTex) return view.smokeTex;
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S * 2 - 1;
      const v = (y + 0.5) / S * 2 - 1;
      const n = Math.sin(u * 7.2 + v * 5.1) * 0.08 + Math.cos(u * 11.4 - v * 8.6) * 0.05;
      const d = Math.hypot(u * 0.9, v * 1.05) + n;
      const a = clamp(1 - d, 0, 1);
      const soft = Math.pow(a * a * (3 - 2 * a), 1.55);
      const i = (y * S + x) * 4;
      data[i] = 214;
      data[i + 1] = 208;
      data[i + 2] = 200;
      data[i + 3] = (soft * 210) | 0;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  view.smokeTex = tex;
  return tex;
}

function additive(color, opacity) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: opacity == null ? 1 : opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
}
function fxMesh(kind) {
  const shared = sharedGeometries();
  if (!view.scorchTex) view.scorchTex = makeScorchTexture();
  if (!view.slagTex) view.slagTex = makeSlagTexture();
  let m;
  if (kind === 'laser') {
    m = new THREE.Mesh(shared.laser, additive(0x9fffe8, 0.95));
  } else if (kind === 'missile' || kind === 'rocket') {
    m = new THREE.Mesh(shared.missile, new THREE.MeshBasicMaterial({ color: 0xffcc80 }));
  } else if (kind === 'debris') {
    m = new THREE.Mesh(shared.debris, lambert(0x2e2824));
  } else if (kind === 'shock' || kind === 'ring') {
    m = new THREE.Mesh(shared.ring, additive(0xffe0a0, 0.8));
    m.rotation.x = -Math.PI / 2;
  } else if (kind === 'beam') {
    m = new THREE.Mesh(shared.beam, additive(0x69f0ae, 0.95));
  } else if (kind === 'decal') {
    m = new THREE.Mesh(new THREE.CircleGeometry(1, 18), new THREE.MeshBasicMaterial({
      map: view.scorchTex, transparent: true, opacity: 0.94, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
  } else if (kind === 'slag') {
    m = new THREE.Mesh(new THREE.CircleGeometry(1, 14), new THREE.MeshBasicMaterial({
      map: view.slagTex, transparent: true, opacity: 0.85, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 3;
  } else if (kind === 'spark') {
    m = new THREE.Mesh(shared.spark, additive(0xffd27a, 0.95));
  } else if (kind === 'smoke') {
    m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: smokeTexture(),
      color: 0xb7b1a8,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide
    }));
    m.renderOrder = 8;
  } else if (kind === 'muzzle') {
    m = new THREE.Mesh(shared.flash, additive(0xffb15a, 0.9));
  } else if (kind === 'muzzlecore') {
    m = new THREE.Mesh(shared.flash, additive(0xffe0a0, 1));
  } else if (kind === 'nano') {
    m = new THREE.Mesh(shared.shot, additive(0x7dffb0, 0.8));
  } else {
    m = new THREE.Mesh(shared.shot, additive(0xffe082, 0.95));
  }
  m.frustumCulled = false;
  return m;
}

function syncFx() {
  while (view.fx.children.length) {
    const c = view.fx.children.pop();
    const k = c.userData.kind || 'shot';
    if (!fxPools[k]) fxPools[k] = [];
    fxPools[k].push(c);
  }
  const low = isLow();
  const cap = low ? 40 : settings().particles;
  let used = 0;
  const take = (kind) => {
    if (used >= cap) return null;
    const pool = fxPools[kind] || (fxPools[kind] = []);
    let m = pool.pop();
    if (!m) m = fxMesh(kind);
    m.userData.kind = kind;
    view.fx.add(m);
    used++;
    return m;
  };

  G.projs.forEach((p) => {
    if (used >= cap) return;
    const beam = p.kind === 'laser' || p.kind === 'dgun' || p.kind === 'plasma' || p.kind === 'shell' || p.kind === 'arty';
    const kind = beam ? 'laser' : (p.kind === 'missile' || p.kind === 'rocket' ? 'missile' : 'shot');
    const m = take(kind);
    if (!m) return;
    const y = heightAt(p.x, p.y) * HEIGHT_SCALE + (p.z || 16);
    m.position.set(p.x, y, p.y);
    const shotDir = new THREE.Vector3(p.vx || 0, p.ballistic ? (p.vz || 0) : 0, p.vy || 1);
    if (shotDir.lengthSq() < 0.0001) shotDir.set(0, 0, 1);
    shotDir.normalize();
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), shotDir);
    if (beam) {
      const laser = p.kind === 'laser' || p.kind === 'dgun';
      m.material.color.setHex(
        p.kind === 'dgun' ? 0xe040fb
          : p.kind === 'plasma' ? 0x69f0ae
            : p.kind === 'arty' ? 0xffab40
              : p.kind === 'shell' ? 0xffe082
                : (p.team ? 0xff8a65 : 0x84ffff)
      );
      m.material.opacity = 0.98;
      const thick = p.kind === 'dgun' ? 2.0 : laser ? 0.62 : p.kind === 'arty' ? 0.7 : p.kind === 'plasma' || p.kind === 'shell' ? 0.5 : 1.4;
      const len = p.kind === 'dgun' ? 2.8 : laser ? 2.6 : p.kind === 'plasma' || p.kind === 'shell' ? 3.2 : p.kind === 'arty' ? 2.6 : 2.2;
      m.scale.set(thick, len, thick);
      if (!low && (p.kind === 'plasma' || p.kind === 'shell' || p.kind === 'arty')) {
        const puff = take('smoke');
        if (puff) {
          puff.position.set(p.x - (p.vx || 0) * 0.018, y + 1.1, p.y - (p.vy || 0) * 0.018);
          puff.quaternion.copy(view.camera.quaternion);
          puff.scale.set(4.2, 3.4, 1);
          puff.material.color.setHex(0xc4beb6);
          puff.material.opacity = 0.24;
        }
      }
    } else if (kind === 'missile') {
      m.scale.setScalar(2.6);
    } else m.scale.setScalar(2.4);
  });

  G.parts.forEach((p) => {
    if (used >= cap) return;
    if (p.kind === 'blast' || p.kind === 'core' || p.kind === 'hit') {
      const m = take('spark');
      if (!m) return;
      const y = heightAt(p.x, p.y) * HEIGHT_SCALE + 9;
      m.position.set(p.x, y, p.y);
      const k = 1 - p.t / p.life;
      const a = (p.a || 0) + (p.kind === 'hit' ? 0.4 : 0.15);
      m.rotation.set(0.2, a, 0.1);
      m.scale.setScalar((p.kind === 'core' ? 0.85 : p.kind === 'blast' ? 1.05 : 0.7) * (p.scale || 1) * (0.45 + k * 0.4));
      m.material.color.setHex(p.kind === 'core' ? 0xffe2b0 : 0xff9a42);
      m.material.opacity = 0.22 + k * 0.5;
    } else if (p.kind === 'muzzle') {
      const m = take('muzzle');
      if (!m) return;
      const y = heightAt(p.x, p.y) * HEIGHT_SCALE + 16;
      m.position.set(p.x, y, p.y);
      const k = 1 - p.t / p.life;
      const core = p.team ? 0xff8a4a : 0x7af0ff;
      const flashDir = new THREE.Vector3(Math.cos(p.a || 0), 0.06, Math.sin(p.a || 0)).normalize();
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), flashDir);
      m.material.color.setHex(p.team ? 0xff9a45 : 0xffc56a);
      const flash = (p.weapon === 'arty' || p.weapon === 'shell' ? 0.78 : 0.58) * (0.5 + k * 0.4);
      m.scale.set(flash * 0.22, flash * 0.92, flash * 0.22);
      m.material.opacity = Math.max(0.32, k * 0.88);
      if (!low) {
        const c = take('muzzlecore');
        if (c) {
          c.position.set(p.x + Math.cos(p.a || 0) * 4.2, y + 0.2, p.y + Math.sin(p.a || 0) * 4.2);
          c.quaternion.copy(m.quaternion);
          c.material.color.setHex(core);
          c.scale.set(flash * 0.1, flash * 0.5, flash * 0.1);
          c.material.opacity = Math.max(0.5, k);
        }
      }
    } else if (p.kind === 'shock') {
      const m = take('shock');
      if (!m) return;
      m.position.set(p.x, heightAt(p.x, p.y) * HEIGHT_SCALE + 1.5, p.y);
      const s = 6 + p.t * 52 * (p.scale || 1);
      m.scale.set(s, s, s);
      m.material.opacity = 0.42 * (1 - p.t / p.life);
    } else if (p.kind === 'debris') {
      const m = take('debris');
      if (!m) return;
      m.position.set(p.x, heightAt(p.x, p.y) * HEIGHT_SCALE + (p.z || 0), p.y);
      m.rotation.x += 0.2; m.rotation.y += 0.15;
      m.scale.setScalar(p.scale || 1);
    } else if (p.kind === 'spark') {
      const m = take('spark');
      if (!m) return;
      m.position.set(p.x, heightAt(p.x, p.y) * HEIGHT_SCALE + (p.z || 6), p.y);
      m.rotation.y = Math.atan2(p.vx || 0, p.vy || 1);
      m.scale.setScalar(0.7 + (1 - p.t / p.life));
      m.material.opacity = 1 - p.t / p.life;
    } else if (p.kind === 'smoke') {
      const m = take('smoke');
      if (!m) return;
      const curl = Math.sin((p.t + p.x * 0.013) * 2.6) * 0.22;
      m.position.set(p.x + curl * 8, heightAt(p.x, p.y) * HEIGHT_SCALE + (p.z || 12) + 14 + p.t * 6, p.y + curl * 5);
      m.quaternion.copy(view.camera.quaternion);
      m.rotateZ(curl);
      const fade = 1 - p.t / p.life;
      const s = (p.dark ? 28 : 18) + p.t * (p.dark ? 16 : 10);
      m.scale.set(s * (1.16 + curl * 0.28), s * (0.9 - curl * 0.16), 1);
      m.material.color.setHex(p.dark ? 0xc4beb6 : 0xd0cac2);
      m.material.opacity = (p.dark ? 0.42 : 0.26) * fade;
      m.material.depthTest = true;
      m.material.transparent = true;
      if (!low) {
        const puff = take('smoke');
        if (puff) {
          puff.position.set(m.position.x + 9 + curl * 6, m.position.y + 10, m.position.z - 6);
          puff.quaternion.copy(view.camera.quaternion);
          puff.rotateZ(-curl * 0.7);
          puff.scale.set(s * 0.7, s * 0.62, 1);
          puff.material.color.setHex(p.dark ? 0xa8a29a : 0xc0bab2);
          puff.material.opacity = (p.dark ? 0.28 : 0.18) * fade;
          puff.material.depthTest = true;
          puff.material.transparent = true;
        }
      }
      if (!low && p.dark) {
        const puff2 = take('smoke');
        if (puff2) {
          puff2.position.set(m.position.x - 7 - curl * 4, m.position.y + 14, m.position.z + 5);
          puff2.quaternion.copy(view.camera.quaternion);
          puff2.rotateZ(curl * 0.45);
          puff2.scale.set(s * 0.54, s * 0.48, 1);
          puff2.material.color.setHex(0xb0aaa2);
          puff2.material.opacity = 0.2 * fade;
          puff2.material.depthTest = true;
          puff2.material.transparent = true;
        }
      }
      if (!low && p.dark) {
        const ember = take('spark');
        if (ember) {
          ember.position.set(p.x + curl * 3, heightAt(p.x, p.y) * HEIGHT_SCALE + (p.z || 12) - 2, p.y);
          ember.scale.setScalar(0.55);
          ember.material.color.setHex(0xff8a32);
          ember.material.opacity = 0.78 * fade;
        }
      }
    } else if (p.kind === 'nano') {
      const m = take('nano');
      if (!m) return;
      m.position.set(p.x, heightAt(p.x, p.y) * HEIGHT_SCALE + (p.z || 12), p.y);
      m.scale.setScalar(0.7 + (1 - p.t / p.life) * 0.8);
      m.material.opacity = 0.85 * (1 - p.t / p.life);
    }
  });

  let decalN = 0;
  const decalCap = low ? 12 : 80;
  G.decals.forEach((d) => {
    if (used >= cap || decalN >= decalCap) return;
    const m = take('decal');
    if (!m) return;
    decalN++;
    const ground = Math.max(
      heightAt(d.x, d.y),
      heightAt(d.x + d.r * 0.45, d.y),
      heightAt(d.x - d.r * 0.45, d.y),
      heightAt(d.x, d.y + d.r * 0.45),
      heightAt(d.x, d.y - d.r * 0.45)
    );
    m.position.set(d.x, ground * HEIGHT_SCALE + 2.8, d.y);
    const ice = MAPS[world.mapIdx] && MAPS[world.mapIdx].ice;
    m.scale.set(d.r * (ice ? 0.34 : 0.62), d.r * (ice ? 0.34 : 0.62), 1);
    m.material.opacity = ice ? 0.9 : 0.92;
    m.material.color.setHex(ice ? 0x1a1410 : 0xffffff);
    m.renderOrder = 2;
    const cool = clamp(1 - (d.t || 0) / 9, 0, 1);
    if (!low && cool > 0.02) {
      const slag = take('slag');
      if (slag) {
        slag.position.set(d.x, ground * HEIGHT_SCALE + 3.2, d.y);
        const sr = d.r * (ice ? 0.14 : 0.16) + cool * d.r * 0.06;
        slag.scale.set(sr, sr, 1);
        slag.material.opacity = 0.38 * cool;
      }
    }
  });

  G.wrecks.forEach((w) => {
    if (used >= cap || decalN >= decalCap || !wreckVisible(w)) return;
    const m = take('decal');
    if (!m) return;
    decalN++;
    m.position.set(w.x, renderHeightAt(w.x, w.y) * HEIGHT_SCALE + 2.4, w.y);
    const wr = (w.r || 14) * 1.15;
    m.scale.set(wr, wr, 1);
    m.material.opacity = 0.72;
    m.material.color.setHex(0xffffff);
  });

  G.ents.forEach((e) => {
    if (!e.beam || e.dead || used >= cap) return;
    const m = take('beam');
    if (!m) return;
    const x0 = e.x, y0 = e.y, x1 = e.beam.x, y1 = e.beam.y;
    const h0 = heightAt(x0, y0) * HEIGHT_SCALE + 16;
    const h1 = heightAt(x1, y1) * HEIGHT_SCALE + 10;
    const dx = x1 - x0, dy = y1 - y0, dh = h1 - h0;
    const len = Math.hypot(dx, dy, dh) || 1;
    m.position.set((x0 + x1) / 2, (h0 + h1) / 2, (y0 + y1) / 2);
    m.scale.set(1, len, 1);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dh / len, dy / len));
    m.material.color.setHex(e.beam.kind === 'reclaim' ? 0xffc107 : e.beam.kind === 'repair' ? 0x80cbc4 : 0x69f0ae);
    m.material.opacity = 0.55 + Math.sin(G.t * 18) * 0.25;
    if (!low) {
      for (let i = 0; i < 3; i++) {
        const n = take('nano');
        if (!n) break;
        const u = (G.t * 1.7 + i * 0.33) % 1;
        n.position.set(x0 + dx * u, h0 + dh * u + Math.sin(G.t * 9 + i) * 2, y0 + dy * u);
        n.scale.setScalar(0.55 + (i % 2) * 0.25);
      }
    }
  });

  G.ents.forEach((e) => {
    if (e.dead || e.kind !== 'b' || !e.queue || !e.queue.length || used >= cap) return;
    if (e.team === 1 && !entityVisible(e)) return;
    const m = take('shock');
    if (!m) return;
    m.position.set(e.x, heightAt(e.x, e.y) * HEIGHT_SCALE + 1.6, e.y);
    const pulse = 10 + Math.sin(G.t * 8) * 1.4;
    m.scale.set(pulse, pulse, pulse);
    m.material.color.setHex(e.team ? 0xff6a4a : 0x7fe7ff);
    m.material.opacity = 0.38 + Math.sin(G.t * 10) * 0.16;
  });
}

function syncSelection() {
  const dummy = new THREE.Object3D();
  let n = 0;
  G.selected.forEach((id) => {
    const e = byId(id);
    if (!e || e.dead || n >= 80) return;
    dummy.position.set(e.x, heightAt(e.x, e.y) * HEIGHT_SCALE + 1.2, e.y);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    const s = ((e.r + 6) / 16) * MODEL_SCALE;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    view.selectMarks.setMatrixAt(n++, dummy.matrix);
  });
  view.selectMarks.count = n;
  view.selectMarks.instanceMatrix.needsUpdate = true;
}

export function setGhost(type, x, y, ok) {
  if (!type) {
    if (view.ghost) view.ghost.visible = false;
    return;
  }
  if (!view.ghost || view.ghost.userData.type !== type) {
    if (view.ghost) view.scene.remove(view.ghost);
    view.ghost = makeBuildingModel(type, 0);
    view.ghost.traverse((o) => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.material.transparent = true;
        o.material.opacity = 0.55;
        o.castShadow = false;
      }
    });
    view.scene.add(view.ghost);
  }
  view.ghost.visible = true;
  view.ghost.position.set(x, heightAt(x, y) * HEIGHT_SCALE, y);
  view.ghost.scale.setScalar(MODEL_SCALE);
  const col = ok ? 0x69f0ae : 0xff5252;
  view.ghost.traverse((o) => {
    if (o.isMesh && o.material && o.material.color) o.material.color.setHex(col);
  });
}

export function renderFrame(dt) {
  if (!G || !view.renderer) return;
  refreshTerrainMesh();
  view.fogTexT -= dt;
  if (view.fogDirty || world.fogDirty || view.fogTexT <= 0) {
    view.fogTexT = 0.25;
    applyFogColors(true);
  } else {
    const on = G.fog ? 1 : 0;
    (view.fogMats || []).forEach((mat) => {
      if (mat.userData.fogUniforms) mat.userData.fogUniforms.uFogOn.value = on;
    });
  }
  updateCamera();
  if (view.sky && view.sky.parent) view.sky.position.copy(view.camera.position);
  view.waterT -= dt;
  const waterHz = isLow() ? 0.25 : (1 / 12);
  if (view.water && view.waterT <= 0) {
    view.waterT = waterHz;
    animateWater();
  }
  view.pineT -= dt;
  if (!isLow()) swayPines(dt);
  else if (view.pineT <= 0) {
    view.pineT = 0.25;
    swayPines(dt);
  }
  syncEntities(dt);
  view.shadowT -= dt;
  if (view.shadowT <= 0) {
    view.shadowT = 1 / 15;
    syncShadows();
  }
  syncFx();
  syncSelection();
  if (G.shake > 0) {
    view.camera.position.x += (Math.random() - 0.5) * G.shake;
    view.camera.position.y += (Math.random() - 0.5) * G.shake * 0.4;
  }
  view.renderer.render(view.scene, view.camera);
  const info = view.renderer.info.render;
  view.perf.draws = info.calls;
  view.perf.tris = info.triangles;
  view.perf.pr = view.renderer.getPixelRatio();
}

export function cameraPanBasis() {
  const yaw = (G && G.cam.yaw) || 0;
  return {
    fx: Math.sin(yaw),
    fy: -Math.cos(yaw),
    rx: Math.cos(yaw),
    ry: Math.sin(yaw)
  };
}
