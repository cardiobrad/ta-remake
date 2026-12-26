import { onAudioReady, playSample } from './engine.js';

const FILES = {
  laser: [
    'assets/sfx/kenney/laserSmall_000.ogg',
    'assets/sfx/kenney/laserSmall_001.ogg',
    'assets/sfx/kenney/laserSmall_002.ogg',
    'assets/sfx/kenney/laserSmall_003.ogg',
    'assets/sfx/kenney/laserSmall_004.ogg',
    'assets/sfx/kenney/laserRetro_000.ogg',
    'assets/sfx/kenney/laserRetro_001.ogg',
    'assets/sfx/rubberduck/retro_laser_01.ogg'
  ],
  dgun: [
    'assets/sfx/kenney/laserLarge_000.ogg',
    'assets/sfx/kenney/laserLarge_001.ogg',
    'assets/sfx/kenney/laserLarge_002.ogg',
    'assets/sfx/rubberduck/retro_laser_02.ogg'
  ],
  shell: [
    'assets/sfx/rubberduck/shoot_01.ogg',
    'assets/sfx/rubberduck/shoot_02.ogg',
    'assets/sfx/kenney/laserRetro_002.ogg'
  ],
  plasma: [
    'assets/sfx/kenney/laserRetro_003.ogg',
    'assets/sfx/kenney/laserRetro_004.ogg',
    'assets/sfx/kenney/forceField_000.ogg'
  ],
  missile: [
    'assets/sfx/rubberduck/rocket_01.ogg',
    'assets/sfx/kenney/forceField_001.ogg'
  ],
  boom: [
    'assets/sfx/kenney/explosionCrunch_000.ogg',
    'assets/sfx/kenney/explosionCrunch_001.ogg',
    'assets/sfx/kenney/explosionCrunch_002.ogg',
    'assets/sfx/kenney/explosionCrunch_003.ogg',
    'assets/sfx/kenney/explosionCrunch_004.ogg',
    'assets/sfx/rubberduck/explosion_01.ogg',
    'assets/sfx/rubberduck/explosion_02.ogg',
    'assets/sfx/rubberduck/retro_explosion.ogg'
  ],
  boomHeavy: [
    'assets/sfx/kenney/lowFrequency_explosion_000.ogg',
    'assets/sfx/kenney/lowFrequency_explosion_001.ogg',
    'assets/sfx/rubberduck/explosion_02.ogg'
  ],
  impact: [
    'assets/sfx/kenney/impactMetal_000.ogg',
    'assets/sfx/kenney/impactMetal_001.ogg',
    'assets/sfx/kenney/impactMetal_002.ogg',
    'assets/sfx/kenney/impactMetal_003.ogg',
    'assets/sfx/kenney/impactMetal_004.ogg'
  ],
  nano: [
    'assets/sfx/kenney/forceField_002.ogg',
    'assets/sfx/rubberduck/terminal_01.ogg'
  ],
  ui: [
    'assets/sfx/rubberduck/beep_01.ogg',
    'assets/sfx/rubberduck/terminal_02.ogg'
  ]
};

const buffers = Object.create(null);
const pending = [];
let started = false;

export const sampleStats = { loaded: 0, failed: 0, banks: 0 };

function assetUrl(rel) {
  return new URL(rel, document.baseURI).href;
}

async function fetchBytes(rel) {
  try {
    const res = await fetch(assetUrl(rel));
    if (!res.ok) return null;
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (type.indexOf('text/html') >= 0) return null;
    return await res.arrayBuffer();
  } catch (err) {
    return null;
  }
}

function decodeAll(AC) {
  pending.splice(0).forEach((item) => {
    AC.decodeAudioData(item.bytes.slice(0)).then((buf) => {
      if (!buffers[item.bank]) buffers[item.bank] = [];
      buffers[item.bank].push(buf);
      sampleStats.loaded++;
    }).catch(() => { sampleStats.failed++; });
  });
}

export function loadSamples() {
  if (started) return;
  started = true;
  const jobs = [];
  Object.keys(FILES).forEach((bank) => {
    FILES[bank].forEach((rel) => {
      jobs.push(fetchBytes(rel).then((bytes) => {
        if (!bytes) { sampleStats.failed++; return; }
        pending.push({ bank, bytes });
      }));
    });
  });
  Promise.all(jobs).then(() => {
    sampleStats.banks = Object.keys(FILES).length;
    onAudioReady(decodeAll);
  }).catch(() => { /* missing packs fall back to the synth */ });
}

export function playBank(bank, x, y, o) {
  const list = buffers[bank];
  if (!list || !list.length) return false;
  const buf = list[(Math.random() * list.length) | 0];
  return playSample(buf, Object.assign({ x, y, key: 'smp-' + bank }, o || {}));
}

export function samplesReady() {
  return sampleStats.loaded > 0;
}
