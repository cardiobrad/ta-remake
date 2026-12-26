import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TEAM, BDEF } from '../defs.js';
import { armourMaps } from './armorTex.js';

const geo = {};
const matCache = new Map();

function g(key, factory) {
  if (!geo[key]) geo[key] = factory();
  return geo[key];
}

function kindSpecular(mapKey) {
  if (mapKey === 'core') return 0xa86858;
  if (mapKey === 'arm') return 0x9ec4d8;
  return 0x8a8070;
}

function mat(color, opts) {
  const mapKey = (opts && opts.map) || '';
  const key = color + ':' + (opts && opts.emissive ? opts.emissive : 0) + ':' + (opts && opts.ei ? opts.ei : 0) + ':' + (opts && opts.transparent ? 1 : 0) + ':' + (opts && opts.wire ? 1 : 0) + ':' + mapKey;
  if (!matCache.has(key)) {
    const maps = armourMaps();
    const pack = mapKey === 'arm' ? maps.arm : mapKey === 'core' ? maps.core : mapKey === 'foundation' ? maps.foundation : null;
    const shared = {
      color,
      map: pack ? pack.map : null,
      bumpMap: pack ? pack.bumpMap : null,
      bumpScale: pack ? 0.46 : 0,
      emissive: (opts && opts.emissive) || 0x000000,
      emissiveIntensity: (opts && opts.ei) || 0.35,
      transparent: !!(opts && opts.transparent),
      opacity: (opts && opts.opacity) || 1,
      wireframe: !!(opts && opts.wire),
      flatShading: !pack
    };
    matCache.set(key, pack
      ? new THREE.MeshPhongMaterial({ ...shared, specular: kindSpecular(mapKey), shininess: mapKey === 'foundation' ? 22 : 62 })
      : new THREE.MeshLambertMaterial(shared));
  }
  return matCache.get(key);
}

// World units covered by one armour texture tile (two welded plates).
// Large faces show bold panel seams and corner rivets. Small fittings
// sample the plate interior so their box edges do not reprint a brick frame.
const PLATE = 40;

function placeUV(geo, index, su, sv) {
  const uv = geo.attributes.uv;
  const u = uv.getX(index);
  const v = uv.getY(index);
  const small = su < 0.18 && sv < 0.18;
  if (small) {
    const ou = 0.25 - su * 0.5;
    const ov = 0.25 - sv * 0.5;
    uv.setXY(index, ou + u * su, ov + v * sv);
  } else if (su < 0.72 || sv < 0.72) {
    // Medium hull faces still show one welded plate, a seam edge, and corner rivets.
    const spanU = Math.min(0.9, Math.max(su, 0.58));
    const spanV = Math.min(0.9, Math.max(sv, 0.58));
    uv.setXY(index, 0.05 + u * spanU, 0.05 + v * spanV);
  } else {
    uv.setXY(index, u * su, v * sv);
  }
}

function plateBox(geo, w, h, d) {
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const su = faces[f][0] / PLATE;
    const sv = faces[f][1] / PLATE;
    for (let i = 0; i < 4; i++) placeUV(geo, f * 4 + i, su, sv);
  }
  geo.attributes.uv.needsUpdate = true;
  return geo;
}

function plateCyl(geo, rt, rb, h, seg) {
  const radial = seg || 6;
  const side = (radial + 1) * 2;
  const su = (Math.PI * (rt + rb)) / PLATE;
  const sv = h / PLATE;
  for (let i = 0; i < side; i++) placeUV(geo, i, su, sv);
  const capCount = geo.attributes.uv.count - side;
  const capSpan = Math.max(rt, rb) * 2 / PLATE;
  for (let i = 0; i < capCount; i++) placeUV(geo, side + i, capSpan, capSpan);
  geo.attributes.uv.needsUpdate = true;
  return geo;
}

function box(w, h, d) { return g('b' + w + ',' + h + ',' + d, () => plateBox(new THREE.BoxGeometry(w, h, d), w, h, d)); }
function cyl(rt, rb, h, seg) { return g('c' + rt + ',' + rb + ',' + h + ',' + seg, () => plateCyl(new THREE.CylinderGeometry(rt, rb, h, seg || 6), rt, rb, h, seg || 6)); }
function cone(r, h, seg) { return g('k' + r + ',' + h, () => new THREE.ConeGeometry(r, h, seg || 5)); }
function sph(r, seg) { return g('s' + r + ',' + (seg || 6), () => new THREE.SphereGeometry(r, seg || 6, seg || 5)); }

function mesh(geometry, material, x, y, z, cast) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x || 0, y || 0, z || 0);
  m.castShadow = cast === true;
  m.receiveShadow = true;
  return m;
}

function add(parent, geometry, material, x, y, z, cast) {
  const m = mesh(geometry, material, x, y, z, cast);
  parent.add(m);
  return m;
}

function palette(team) {
  const pal = TEAM[team] || TEAM[0];
  const skin = team ? 'core' : 'arm';
  return {
    pal,
    hull: mat(team ? 0xf3e4de : 0xd5e2ec, { map: skin }),
    dark: mat(team ? 0xc8aaa2 : 0xb7c8d6, { map: skin }),
    trim: mat(pal.trim, { emissive: pal.trim, ei: 1.05 }),
    glow: mat(pal.glow, { emissive: pal.glow, ei: 1.35 }),
    accent: mat(team ? 0xe8b8b0 : 0xc5dce8, { map: skin }),
    steel: mat(0xc5ced2, { map: 'foundation' }),
    rubber: mat(0x1c1c1c),
    foundation: mat(0xd5dee4, { map: 'foundation' })
  };
}

function tracks(body, p, halfW, len) {
  [-1, 1].forEach((side) => {
    add(body, box(3.4, 4.6, len), p.rubber, side * halfW, 3.1, 0, true);
    add(body, box(3.8, 1.1, len + 1.2), p.dark, side * halfW, 5.4, 0);
    const wheels = 4;
    for (let i = 0; i < wheels; i++) {
      const z = -len * 0.36 + i * (len * 0.72 / (wheels - 1));
      const w = add(body, cyl(1.7, 1.7, 3.2, 6), p.steel, side * halfW, 2.3, z);
      w.rotation.z = Math.PI / 2;
    }
  });
}

function kbotLeg(body, p, side) {
  const hip = new THREE.Group();
  hip.position.set(side * 3.6, 11.2, 0);
  add(hip, box(2.8, 5.2, 3.2), p.dark, 0, -2.4, 0, true);
  const knee = new THREE.Group();
  knee.position.set(0, -5.1, 0.2);
  add(knee, box(2.4, 5.4, 2.6), p.hull, 0, -2.4, 0.2, true);
  add(knee, box(3.4, 1.3, 4.6), p.steel, 0, -5.3, 0.7);
  hip.add(knee);
  body.add(hip);
  return { hip, knee };
}

function visor(parent, p, y, z, w) {
  add(parent, box(w || 4.2, 1.15, 0.7), p.glow, 0, y, z, false);
}

const mergedMats = new Map();
const _bakeM = new THREE.Matrix4();
const _bakeInv = new THREE.Matrix4();

function glowAmount(material) {
  if (!material || !material.emissive) return 0;
  const e = material.emissive;
  const lum = e.r + e.g + e.b;
  if (lum < 0.08) return 0;
  return Math.max(0.35, material.emissiveIntensity || 0.8);
}

function bakeMeshGeo(mesh, matrix) {
  let geo = mesh.geometry.clone();
  if (geo.index) geo = geo.toNonIndexed();
  geo.applyMatrix4(matrix);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.position.count;
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const col = mesh.material && mesh.material.color ? mesh.material.color : new THREE.Color(1, 1, 1);
  const glow = glowAmount(mesh.material);
  const colors = new Float32Array(n * 3);
  const glows = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    glows[i] = glow;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(glows, 1));
  Object.keys(geo.attributes).forEach((name) => {
    if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color' && name !== 'aGlow') {
      geo.deleteAttribute(name);
    }
  });
  return geo;
}

function ancestorSkipped(obj, root, skip) {
  let p = obj;
  while (p && p !== root) {
    if (skip.has(p)) return true;
    p = p.parent;
  }
  return false;
}

function mergeGroup(group, material, skipList) {
  if (!group) return null;
  const skip = new Set(skipList || []);
  group.updateMatrixWorld(true);
  _bakeInv.copy(group.matrixWorld).invert();
  const geos = [];
  const remove = [];
  group.traverse((o) => {
    if (o === group || !o.isMesh) return;
    if (ancestorSkipped(o, group, skip)) return;
    _bakeM.multiplyMatrices(_bakeInv, o.matrixWorld);
    geos.push(bakeMeshGeo(o, _bakeM));
    remove.push(o);
  });
  remove.forEach((o) => { if (o.parent) o.parent.remove(o); });
  const drop = [];
  group.children.forEach((ch) => {
    if (!skip.has(ch) && !ch.isMesh && ch.children.length === 0) drop.push(ch);
  });
  drop.forEach((ch) => group.remove(ch));
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function mergedArmourMat(team) {
  const key = 'armour:' + team;
  if (mergedMats.has(key)) return mergedMats.get(key);
  const maps = armourMaps();
  const pack = team ? maps.core : maps.arm;
  const material = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: pack.map,
    bumpMap: pack.bumpMap,
    bumpScale: 0.46,
    vertexColors: true,
    specular: kindSpecular(team ? 'core' : 'arm'),
    shininess: 62,
    flatShading: false
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float aGlow;\nvarying float vGlow;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvGlow = aGlow;'
    );
    shader.fragmentShader = 'varying float vGlow;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
       totalEmissiveRadiance += vColor * vGlow;`
    );
  };
  material.customProgramCacheKey = () => 'merged-armour-glow';
  mergedMats.set(key, material);
  return material;
}

function mergedFoundMat() {
  const key = 'foundation';
  if (mergedMats.has(key)) return mergedMats.get(key);
  const maps = armourMaps();
  const pack = maps.foundation;
  const material = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: pack.map,
    bumpMap: pack.bumpMap,
    bumpScale: 0.46,
    vertexColors: true,
    specular: kindSpecular('foundation'),
    shininess: 22,
    flatShading: false
  });
  mergedMats.set(key, material);
  return material;
}

function finishUnitModel(root, team) {
  const mat = mergedArmourMat(team);
  const body = root.userData.body;
  const skip = [];
  if (body.userData.legs) body.userData.legs.forEach((leg) => skip.push(leg.hip));
  if (body.userData.rotor) skip.push(body.userData.rotor);
  mergeGroup(body, mat, skip);
  if (body.userData.legs) {
    body.userData.legs.forEach((leg) => {
      mergeGroup(leg.hip, mat, []);
      leg.knee = null;
    });
  }
  if (body.userData.rotor) mergeGroup(body.userData.rotor, mat, []);
  const turret = root.userData.turret;
  const tskip = [];
  if (turret.userData.dish) tskip.push(turret.userData.dish);
  mergeGroup(turret, mat, tskip);
  mergeGroup(root.userData.barrel, mat, []);
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

function finishBuildingModel(root, team) {
  const mat = mergedArmourMat(team);
  const found = mergedFoundMat();
  const body = root.userData.body;
  const skip = [];
  ['piston', 'panels', 'rotor', 'dish', 'gantry'].forEach((k) => {
    if (body.userData[k]) skip.push(body.userData[k]);
  });
  mergeGroup(body, mat, skip);
  if (body.userData.piston) mergeGroup(body.userData.piston, mat, []);
  if (body.userData.panels) mergeGroup(body.userData.panels, mat, []);
  if (body.userData.rotor) mergeGroup(body.userData.rotor, mat, []);
  if (body.userData.dish) mergeGroup(body.userData.dish, mat, []);
  if (body.userData.gantry) {
    mergeGroup(body.userData.gantry, mat, body.userData.nano ? [body.userData.nano] : []);
  }
  const rootSkip = [body, root.userData.turret, root.userData.barrel];
  mergeGroup(root, found, rootSkip);
  mergeGroup(root.userData.turret, mat, []);
  mergeGroup(root.userData.barrel, mat, []);
  root.matrixAutoUpdate = true;
}

export function ensureBuildingWire(root) {
  if (!root || root.userData.wire) return root.userData.wire;
  const team = root.userData.team || 0;
  const pal = TEAM[team] || TEAM[0];
  const wire = new THREE.Group();
  const ghost = new THREE.MeshLambertMaterial({ color: pal.trim, wireframe: true, transparent: true, opacity: 0.85 });
  const body = root.userData.body;
  if (body) {
    root.updateMatrixWorld(true);
    body.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    body.traverse((o) => {
      if (!o.isMesh) return;
      const w = new THREE.Mesh(o.geometry, ghost);
      const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      local.decompose(w.position, w.quaternion, w.scale);
      wire.add(w);
    });
  }
  wire.visible = true;
  root.add(wire);
  root.userData.wire = wire;
  return wire;
}

export function disposeBuildingWire(root) {
  const wire = root && root.userData.wire;
  if (!wire) return;
  root.remove(wire);
  wire.traverse((o) => {
    if (o.isMesh && o.material) o.material.dispose();
  });
  root.userData.wire = null;
}

export function makeUnitModel(type, team) {
  const p = palette(team);
  const root = new THREE.Group();
  root.userData.kind = 'unit';
  const body = new THREE.Group();
  root.add(body);
  const turret = new THREE.Group();
  const barrel = new THREE.Group();
  turret.add(barrel);
  root.add(turret);

  if (type === 'commander') {
    add(body, box(15, 8, 16), p.hull, 0, 16.5, 0, true);
    const glacis = add(body, box(13.5, 2.2, 7.5), p.accent, 0, 18.8, 5.4, true);
    glacis.rotation.x = -0.42;
    add(body, box(17, 3, 10), p.dark, 0, 21.2, -1);
    add(body, box(12, 2.2, 14), p.accent, 0, 19.6, 1);
    add(body, box(7, 5, 6), p.hull, 0, 23.4, 2, true);
    visor(body, p, 23.6, 5.2, 4.6);
    add(body, box(5.5, 8, 7), p.accent, -11.2, 17, 1, true);
    add(body, box(5.5, 8, 7), p.accent, 11.2, 17, 1, true);
    add(body, box(5.8, 1.3, 7.2), p.trim, -11.2, 20.4, 1);
    add(body, box(5.8, 1.3, 7.2), p.trim, 11.2, 20.4, 1);
    add(body, box(3.2, 3.2, 8), p.trim, -11.2, 18.5, 5);
    add(body, box(3.2, 3.2, 8), p.trim, 11.2, 18.5, 5);
    const legL = kbotLeg(body, p, -1);
    const legR = kbotLeg(body, p, 1);
    legL.hip.position.x = -6.2;
    legR.hip.position.x = 6.2;
    body.userData.legs = [legL, legR];
    turret.position.set(0, 22.5, 3);
    add(turret, box(7, 4.5, 8), p.hull, 0, 0, 0, true);
    add(barrel, cyl(1.3, 1.8, 16, 6), p.dark, -1.7, 0, 11).rotation.x = Math.PI / 2;
    add(barrel, cyl(1.3, 1.8, 16, 6), p.dark, 1.7, 0, 11).rotation.x = Math.PI / 2;
    add(barrel, box(5.2, 2.2, 3), p.trim, 0, 0, 19);
    root.userData.muzzle = new THREE.Vector3(0, 22, 24);
  } else if (type === 'picket' || type === 'hammer' || type === 'constructor' || type === 'seer') {
    const tall = type === 'hammer' ? 1.12 : 1;
    add(body, box(8.2 * tall, 6.2, 8.4), p.hull, 0, 13.2, 0, true);
    add(body, box(6.4, 2, 6), p.dark, 0, 16.6, 0.4);
    add(body, box(5.2, 3.4, 4.6), p.hull, 0, 18.6, 0.6, true);
    visor(body, p, 18.8, 3.1, 3.4);
    add(body, box(3.4, 3.6, 4.2), p.accent, -6.1, 15.2, 0.4);
    add(body, box(3.4, 3.6, 4.2), p.accent, 6.1, 15.2, 0.4);
    add(body, box(3.6, 1.05, 4.4), p.trim, -6.1, 16.7, 0.4);
    add(body, box(3.6, 1.05, 4.4), p.trim, 6.1, 16.7, 0.4);
    body.userData.legs = [kbotLeg(body, p, -1), kbotLeg(body, p, 1)];
    turret.position.set(0, 15.4, 1.2);
    if (type === 'picket') {
      add(turret, box(2.6, 2.2, 6), p.hull, 3.1, 0.4, 1.5);
      add(barrel, cyl(0.55, 0.75, 11, 5), p.trim, 3.1, 0.4, 8).rotation.x = Math.PI / 2;
      add(barrel, cyl(0.45, 0.6, 8, 5), p.dark, 3.1, -1.1, 6.5).rotation.x = Math.PI / 2;
    } else if (type === 'hammer') {
      add(turret, box(7.2, 4.2, 7.4), p.hull, 0, 1.1, 0, true);
      add(barrel, cyl(1.2, 1.7, 11, 6), p.dark, -1.6, 0.4, 7.5).rotation.x = Math.PI / 2;
      add(barrel, cyl(1.2, 1.7, 11, 6), p.dark, 1.6, 0.4, 7.5).rotation.x = Math.PI / 2;
      add(barrel, sph(1.7, 6), p.trim, 0, 0.4, 13.2);
    } else if (type === 'constructor') {
      add(body, box(2.4, 2.4, 9), p.accent, 6.4, 14.5, 2);
      add(turret, box(3.6, 2.6, 3.6), p.trim, 0, 1, 2);
      const dish = add(turret, cyl(3.1, 3.1, 0.55, 8), p.accent, 0, 4.1, -2);
      turret.userData.dish = dish;
    } else {
      const dish = add(turret, cyl(5.6, 1.1, 1.3, 8), p.accent, 0, 6.2, 0);
      dish.rotation.x = 0.7;
      turret.userData.dish = dish;
      add(turret, cyl(0.55, 0.55, 8, 5), p.dark, 0, 3.1, 0);
      add(body, box(1.2, 6, 1.2), p.trim, 0, 20, -2);
    }
  } else if (type === 'tank' || type === 'arty' || type === 'flak') {
    add(body, box(15, 4.2, 20), p.hull, 0, 6.4, 0, true);
    const slope = add(body, box(13.2, 1.8, 8), p.accent, 0, 8.6, 6.2, true);
    slope.rotation.x = -0.38;
    add(body, box(12.5, 2.2, 16), p.dark, 0, 9.2, -0.6);
    add(body, box(8, 1.6, 7), p.accent, 0, 10.2, 4);
    add(body, box(15.2, 0.7, 1.1), p.trim, 0, 8.3, 9.4);
    add(body, box(1.05, 0.7, 18.4), p.trim, -7.3, 8.2, 0);
    add(body, box(1.05, 0.7, 18.4), p.trim, 7.3, 8.2, 0);
    tracks(body, p, 9.1, 22);
    turret.position.set(0, 11.2, type === 'arty' ? -2 : 0.4);
    if (type === 'tank') {
      add(turret, box(9.2, 4.4, 11), p.hull, 0, 1.2, 0, true);
      add(turret, box(6, 1.6, 6), p.dark, 0, 3.6, -1);
      visor(turret, p, 2.2, 5.4, 3.2);
      add(barrel, cyl(0.85, 1.15, 16, 6), p.dark, -1.5, 1.1, 12).rotation.x = Math.PI / 2;
      add(barrel, cyl(0.85, 1.15, 16, 6), p.dark, 1.5, 1.1, 12).rotation.x = Math.PI / 2;
      add(barrel, box(4.4, 1.6, 2.2), p.trim, 0, 1.1, 20);
    } else if (type === 'arty') {
      add(turret, box(8, 3.6, 9), p.hull, 0, 1, 0, true);
      add(barrel, cyl(1.3, 2, 22, 6), p.dark, 0, 2.2, 12).rotation.x = Math.PI / 2.35;
      barrel.userData.rest = -0.35;
      add(turret, box(2.2, 2.2, 6), p.accent, -5, 1.4, -1);
      add(turret, box(2.2, 2.2, 6), p.accent, 5, 1.4, -1);
    } else {
      add(turret, cyl(3.6, 4.6, 3.6, 6), p.hull, 0, 1.8, 0, true);
      add(barrel, box(7.4, 1.8, 2.6), p.dark, 0, 3.1, 3);
      add(barrel, cyl(0.7, 0.7, 9, 5), p.trim, -2.3, 3.1, 8).rotation.x = Math.PI / 2;
      add(barrel, cyl(0.7, 0.7, 9, 5), p.trim, 2.3, 3.1, 8).rotation.x = Math.PI / 2;
    }
  } else if (type === 'gunship') {
    add(body, box(7.2, 2.6, 15), p.hull, 0, 0, 0, true);
    add(body, box(16, 1, 3.4), p.dark, 0, 0.3, 1);
    add(body, cone(1.8, 5.5, 5), p.trim, 0, 0, 9.5).rotation.x = Math.PI / 2;
    visor(body, p, 0.8, 6.4, 2.6);
    add(body, box(2.2, 1.6, 4), p.accent, -4.2, 0.2, -2);
    add(body, box(2.2, 1.6, 4), p.accent, 4.2, 0.2, -2);
    const rotor = add(body, box(20, 0.35, 2), p.accent, 0, 2.3, 0);
    body.userData.rotor = rotor;
    turret.position.set(0, -1.1, 4);
    add(barrel, cyl(0.5, 0.65, 6, 5), p.dark, -1.1, 0, 4).rotation.x = Math.PI / 2;
    add(barrel, cyl(0.5, 0.65, 6, 5), p.dark, 1.1, 0, 4).rotation.x = Math.PI / 2;
    root.userData.fly = true;
  }

  root.userData.body = body;
  root.userData.turret = turret;
  root.userData.barrel = barrel;
  root.userData.type = type;
  root.userData.team = team;
  finishUnitModel(root, team);
  return root;
}

export function makeBuildingModel(type, team) {
  const p = palette(team);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const turret = new THREE.Group();
  const barrel = new THREE.Group();
  turret.add(barrel);
  root.add(turret);

  if (type === 'mex') {
    add(body, cyl(17, 19, 5, 8), p.dark, 0, 2.5, 0, true);
    add(body, cyl(7.5, 9.5, 14, 8), p.hull, 0, 11, 0, true);
    add(body, box(3, 10, 3), p.steel, -8, 10, 0);
    add(body, box(3, 10, 3), p.steel, 8, 10, 0);
    const piston = new THREE.Group();
    piston.position.set(0, 18, 0);
    add(piston, cyl(2.4, 2.4, 8, 6), p.accent, 0, 0, 0);
    add(piston, box(10, 1.6, 3.2), p.trim, 0, 4.2, 0);
    body.add(piston);
    body.userData.piston = piston;
    add(body, cyl(4.2, 4.2, 1.4, 8), p.glow, 0, 4.2, 0, false);
  } else if (type === 'solar') {
    add(body, box(22, 2.4, 22), p.dark, 0, 1.2, 0, true);
    add(body, box(3, 8, 3), p.hull, 0, 5.5, 0);
    const panels = new THREE.Group();
    panels.position.set(0, 10, 0);
    const panel = add(panels, box(28, 1.1, 17), p.trim, 0, 0, 0, true);
    panel.rotation.x = -0.28;
    add(panels, box(12.5, 0.9, 16), p.accent, -7.4, 0.2, 0, true).rotation.z = 0.18;
    add(panels, box(12.5, 0.9, 16), p.accent, 7.4, 0.2, 0, true).rotation.z = -0.18;
    add(panels, box(24, 0.3, 1), p.glow, 0, 0.6, 0, false);
    body.add(panels);
    body.userData.panels = panels;
  } else if (type === 'wind') {
    add(body, cyl(2.6, 4.6, 28, 6), p.hull, 0, 14, 0, true);
    add(body, box(5, 2, 5), p.dark, 0, 2, 0);
    const hub = new THREE.Group();
    hub.position.set(0, 28, 3.2);
    body.add(hub);
    add(hub, sph(2.1, 6), p.accent, 0, 0, 0);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Group();
      blade.rotation.z = (i / 3) * Math.PI * 2;
      add(blade, box(1.3, 15, 0.45), p.trim, 0, 8.2, 0.3);
      hub.add(blade);
    }
    body.userData.rotor = hub;
  } else if (type === 'metalmaker') {
    add(body, box(20, 10, 18), p.hull, 0, 5, 0, true);
    add(body, box(16, 3, 14), p.dark, 0, 11.2, 0);
    add(body, cyl(4.4, 5.4, 13, 6), p.steel, 6, 14, 0, true);
    add(body, box(7, 3.4, 7), p.trim, -5, 13.4, 0);
    add(body, cyl(1.4, 1.4, 6, 5), p.glow, -5, 16.4, 0, false);
  } else if (type === 'mstorage' || type === 'estorage') {
    add(body, cyl(12, 13.2, 15, 8), p.hull, 0, 7.5, 0, true);
    add(body, cyl(13.2, 13.2, 1.6, 8), type === 'mstorage' ? p.accent : p.trim, 0, 15.4, 0);
    add(body, box(3, 8, 3), p.dark, 10, 6, 0);
    add(body, cyl(2, 2, 1.2, 6), p.glow, 0, 16.6, 0, false);
  } else if (type === 'kbotlab' || type === 'vehplant' || type === 'airplant') {
    const w = type === 'vehplant' ? 46 : 42;
    add(body, box(w, 12, 34), p.hull, 0, 6, 0, true);
    add(body, box(w - 6, 4, 14), p.dark, 0, 14.5, -5);
    add(body, box(w - 2, 0.8, 1.2), p.trim, 0, 11.4, 16.6);
    add(body, box(12, 8, 1.4), p.trim, 0, 5, 17.2);
    add(body, box(w - 10, 1.2, 2), p.glow, 0, 12.4, 16.4, false);
    const gantry = new THREE.Group();
    gantry.position.set(0, 17, 0);
    add(gantry, box(2, 2, 20), p.accent, 9, 0, 0);
    add(gantry, box(8, 1.4, 2), p.steel, 4, 0, 8);
    const nano = add(gantry, sph(1.5, 6), p.glow, 0, -1.2, 10, false);
    body.add(gantry);
    body.userData.gantry = gantry;
    body.userData.nano = nano;
    body.userData.crane = gantry;
    if (type === 'airplant') add(body, box(30, 1.2, 16), p.dark, 0, 13.2, 8);
  } else if (type === 'radar') {
    add(body, cyl(3.4, 5.4, 20, 6), p.hull, 0, 10, 0, true);
    add(body, box(8, 2, 8), p.dark, 0, 2, 0);
    const dish = new THREE.Group();
    dish.position.set(0, 22, 0);
    const plate = add(dish, cyl(10, 2.2, 1.6, 10), p.accent, 0, 1.2, 0);
    plate.rotation.x = 0.85;
    add(dish, cyl(0.5, 0.5, 4, 5), p.trim, 0, 2.4, 1.4);
    body.add(dish);
    body.userData.dish = dish;
  } else if (type === 'laser') {
    add(body, cyl(8, 10, 8, 6), p.dark, 0, 4, 0, true);
    add(body, cyl(5, 6, 4, 6), p.hull, 0, 9.5, 0);
    turret.position.set(0, 13, 0);
    add(turret, box(7.4, 4.2, 9), p.hull, 0, 0, 0, true);
    visor(turret, p, 1.2, 4.4, 2.8);
    add(barrel, cyl(0.9, 1.2, 16, 6), p.trim, 0, 0, 10).rotation.x = Math.PI / 2;
  } else if (type === 'missile') {
    add(body, box(14, 7, 14), p.hull, 0, 3.5, 0, true);
    add(body, box(10, 2, 10), p.dark, 0, 8, 0);
    turret.position.set(0, 10.5, 0);
    add(turret, box(12, 5, 8), p.dark, 0, 1.6, 0, true);
    add(barrel, box(2.6, 2.6, 12), p.trim, -3.1, 2.6, 4);
    add(barrel, box(2.6, 2.6, 12), p.trim, 3.1, 2.6, 4);
  } else if (type === 'wall') {
    add(body, cone(7.2, 15, 4), p.dark, 0, 7.5, 0, true);
    add(body, box(11, 2.4, 11), p.hull, 0, 1.2, 0);
    add(body, box(2, 8, 2), p.steel, 0, 6, 0);
  } else {
    add(body, box(16, 10, 16), p.hull, 0, 5, 0, true);
  }

  const pad = Math.max(12, ((BDEF[type] && BDEF[type].r) || 18) * 0.72);
  const plinth = add(root, box(pad * 2.2, 11, pad * 2.2), p.foundation, 0, -3.6, 0, true);
  plinth.receiveShadow = true;
  add(root, box(pad * 2.35, 1.3, pad * 2.35), p.steel, 0, 1.15, 0);

  root.userData.body = body;
  root.userData.turret = turret;
  root.userData.barrel = barrel;
  root.userData.wire = null;
  root.userData.type = type;
  root.userData.team = team;
  finishBuildingModel(root, team);
  return root;
}

export function makeWreckModel(type, team) {
  const pal = TEAM[team] || TEAM[0];
  const root = new THREE.Group();
  const dark = mat(0x3a322e, { map: 'foundation' });
  const rust = mat(0x5a4038, { map: team ? 'core' : 'arm' });
  const slag = mat(0x4a2414, { emissive: 0xc44a18, ei: 0.28 });
  add(root, box(13, 2.6, 15), dark, 0, 1.4, 0, true);
  add(root, box(7, 2.2, 5), rust, 3.2, 3.1, -2).rotation.z = 0.45;
  add(root, box(4.2, 1.4, 8), rust, -3.4, 2.5, 2.2).rotation.y = 0.55;
  add(root, box(2.4, 1.2, 6), slag, 1, 2.8, 3).rotation.z = -0.3;
  add(root, cyl(1.3, 1.5, 5, 5), dark, -4, 2.2, -3).rotation.z = 1.1;
  root.userData.team = team;
  root.userData.slag = true;
  mergeGroup(root, mergedFoundMat(), []);
  root.matrixAutoUpdate = false;
  return root;
}

export function sharedGeometries() {
  return {
    shot: g('shot', () => new THREE.SphereGeometry(1.6, 6, 5)),
    laser: g('laserBolt', () => new THREE.CylinderGeometry(0.55, 0.7, 22, 5)),
    missile: g('missileBody', () => new THREE.ConeGeometry(1.3, 8, 5)),
    debris: g('debris', () => new THREE.TetrahedronGeometry(2.2, 0)),
    ring: g('ring', () => new THREE.RingGeometry(0.72, 1, 22)),
    flash: g('muzzleFlash', () => new THREE.ConeGeometry(1.15, 6.4, 5)),
    vent: g('metalVent', () => {
      const paint = (geo, hex) => {
        const c = new THREE.Color(hex);
        const n = geo.attributes.position.count;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          arr[i * 3] = c.r;
          arr[i * 3 + 1] = c.g;
          arr[i * 3 + 2] = c.b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        return geo;
      };
      const pad = paint(new THREE.CylinderGeometry(13.4, 14.2, 1.5, 10), 0x1c2024);
      pad.translate(0, 0.75, 0);
      const body = paint(new THREE.CylinderGeometry(7.4, 9.4, 12.4, 8), 0x24282c);
      body.translate(0, 7.1, 0);
      const collar = paint(new THREE.CylinderGeometry(10.6, 11.0, 2.2, 8), 0x343a40);
      collar.translate(0, 1.8, 0);
      const cap = paint(new THREE.CylinderGeometry(9.6, 9.6, 2.1, 8), 0xc5ced4);
      cap.translate(0, 13.2, 0);
      const rim = paint(new THREE.CylinderGeometry(10.2, 10.2, 0.7, 8), 0x8e99a0);
      rim.translate(0, 12.15, 0);
      const parts = [pad, body, collar, cap, rim];
      for (let i = 0; i < 6; i++) {
        const bolt = paint(new THREE.BoxGeometry(1.7, 1.45, 1.7), 0xd8e0e6);
        const a = i * Math.PI / 3 + 0.2;
        bolt.translate(Math.cos(a) * 6.4, 14.35, Math.sin(a) * 6.4);
        parts.push(bolt);
      }
      const seams = [
        [12.4, 2.1, -3.1, 0.4, 0.7],
        [-10.8, 1.9, 4.8, 1.1, -0.5],
        [3.8, 1.8, 12.0, -0.6, 0.9],
        [-5.4, 2.0, -11.2, 0.8, 0.3],
        [8.6, 1.7, 9.4, 0.2, -0.4]
      ];
      seams.forEach((s) => {
        const chunk = paint(new THREE.BoxGeometry(8.0, 3.0, 3.6), 0x2e3338);
        chunk.rotateY(s[3]);
        chunk.rotateZ(s[4] * 0.18);
        chunk.translate(s[0], s[1], s[2]);
        parts.push(chunk);
        const glint = paint(new THREE.BoxGeometry(5.2, 0.55, 1.1), 0xb7c2c8);
        glint.rotateY(s[3]);
        glint.translate(s[0], s[1] + 1.55, s[2]);
        parts.push(glint);
      });
      const geo = mergeGeometries(parts, false);
      parts.forEach((p) => p.dispose());
      return geo;
    }),
    tree: g('tree', () => new THREE.ConeGeometry(7, 18, 5)),
    trunk: g('trunk', () => new THREE.CylinderGeometry(1.2, 1.6, 6, 4)),
    spark: g('spark', () => new THREE.BoxGeometry(0.5, 0.5, 2.4)),
    beam: g('beamCyl', () => new THREE.CylinderGeometry(1.35, 1.55, 1, 6))
  };
}

export function lambert(color, emissive) {
  return mat(color, emissive ? { emissive, ei: 0.8 } : null);
}
