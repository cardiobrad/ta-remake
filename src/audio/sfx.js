import { tone, noise, clang, sub, det } from './engine.js';
import { playBank } from './samples.js';

function pos(x, y, extra) {
  return Object.assign({ x, y }, extra || {});
}

export const SFX = {
  click() {
    playBank('ui', null, null, { ui: true, vol: 0.22, pri: 20, thr: 40, key: 'smp-click' });
    tone(1280, 860, 0.034, 'square', 0.028, { key: 'click', pri: 20, thr: 40, ui: true });
  },
  select(cmd) {
    if (cmd) {
      tone(392, 523, 0.11, 'triangle', 0.055, { key: 'select', pri: 32, thr: 60, ui: true });
      tone(784, 784, 0.09, 'sine', 0.028, { key: 'select2', pri: 32, delay: 0.05, ui: true });
    } else tone(880 * det(), 640, 0.07, 'square', 0.042, { key: 'select', pri: 30, thr: 60, ui: true });
  },
  ack() {
    tone(540, 820, 0.08, 'square', 0.046, { key: 'ack', pri: 40, thr: 70, ui: true });
    tone(820, 980, 0.05, 'triangle', 0.02, { key: 'ack2', pri: 40, delay: 0.04, ui: true });
  },
  attack() {
    tone(620, 620, 0.06, 'square', 0.05, { key: 'attack', pri: 42, thr: 70, ui: true });
    tone(930, 740, 0.09, 'square', 0.05, { key: 'attack2', pri: 42, delay: 0.07, ui: true });
  },
  hold() { tone(440, 440, 0.1, 'triangle', 0.05, { key: 'hold', pri: 40, thr: 70, ui: true }); },
  stop() { tone(587, 360, 0.1, 'triangle', 0.05, { key: 'stop', pri: 40, thr: 70, ui: true }); },
  error() { tone(150, 98, 0.16, 'square', 0.05, { key: 'error', pri: 55, thr: 120, ui: true }); },

  buildStart(x, y) {
    playBank('nano', x, y, { vol: 0.28, pri: 46, thr: 90, key: 'smp-build' });
    noise(0.12, 0.08, 380, pos(x, y, { key: 'buildStart', pri: 46, thr: 90 }));
    clang(280, 0.22, 0.04, pos(x, y, { key: 'buildClang', pri: 46 }));
    sub(140, 70, 0.16, 0.05, pos(x, y, { key: 'buildThud', pri: 46 }));
  },
  built(x, y) {
    clang(392, 0.32, 0.032, pos(x, y, { key: 'builtClang', pri: 48 }));
    [523, 659, 784].forEach((f, i) => tone(f, f, 0.15, 'triangle', 0.05, pos(x, y, { key: 'built' + i, pri: 48, delay: 0.04 + i * 0.08 })));
  },
  ready(x, y) {
    tone(784, 784, 0.1, 'sine', 0.055, pos(x, y, { key: 'ready', pri: 46, thr: 140 }));
    tone(1046, 1046, 0.15, 'sine', 0.055, pos(x, y, { key: 'ready2', pri: 46, delay: 0.09 }));
  },
  place(x, y) {
    noise(0.08, 0.07, 240, pos(x, y, { key: 'place', pri: 50, thr: 60 }));
    sub(90, 42, 0.18, 0.07, pos(x, y, { key: 'placeSub', pri: 50 }));
    clang(180, 0.16, 0.03, pos(x, y, { key: 'placeClang', pri: 48 }));
  },

  laser(x, y) {
    playBank('laser', x, y, { vol: 0.42, pri: 52, thr: 42 });
    const d = det();
    tone(1680 * d, 260 * d, 0.09, 'sawtooth', 0.022, pos(x, y, { key: 'laser', pri: 52, thr: 42 }));
    tone(3400 * d, 1100 * d, 0.04, 'square', 0.008, pos(x, y, { key: 'laserZap', pri: 52, thr: 42 }));
    noise(0.03, 0.016, 5600, pos(x, y, { key: 'laserSnap', pri: 52, thr: 42, ftype: 'highpass' }));
  },
  plasma(x, y) {
    playBank('plasma', x, y, { vol: 0.4, pri: 54, thr: 58 });
    const d = det();
    tone(300 * d, 78 * d, 0.2, 'sawtooth', 0.038, pos(x, y, { key: 'plasma', pri: 54, thr: 58 }));
    tone(470 * d, 120 * d, 0.16, 'triangle', 0.02, pos(x, y, { key: 'plasmaWob', pri: 54, thr: 58 }));
    noise(0.16, 0.024, 860, pos(x, y, { key: 'plasmaWhoosh', pri: 54, thr: 58, ftype: 'bandpass', f1: 220, q: 2.1, atk: 0.015 }));
    sub(120, 48, 0.16, 0.045, pos(x, y, { key: 'plasmaSub', pri: 54, thr: 58 }));
  },
  shell(x, y) {
    playBank('shell', x, y, { vol: 0.46, pri: 56, thr: 64 });
    noise(0.045, 0.055, 2800, pos(x, y, { key: 'shellCrack', pri: 56, thr: 64, ftype: 'highpass' }));
    clang(210 * det(), 0.08, 0.03, pos(x, y, { key: 'shellBreech', pri: 56, thr: 64 }));
    noise(0.2, 0.09, 540, pos(x, y, { key: 'shell', pri: 56, thr: 64 }));
    sub(128, 42, 0.22, 0.09, pos(x, y, { key: 'shellSub', pri: 56, thr: 64 }));
  },
  missile(x, y) {
    playBank('missile', x, y, { vol: 0.4, pri: 54, thr: 90 });
    noise(0.06, 0.055, 1600, pos(x, y, { key: 'missilePop', pri: 54, thr: 90, ftype: 'bandpass', q: 1.3 }));
    noise(0.46, 0.05, 420, pos(x, y, { key: 'missile', pri: 54, thr: 90, ftype: 'bandpass', f1: 2800, atk: 0.04 }));
    sub(110, 46, 0.28, 0.04, pos(x, y, { key: 'missileSub', pri: 54, thr: 90 }));
  },
  rocket(x, y) {
    playBank('missile', x, y, { vol: 0.34, pri: 52, thr: 72, key: 'smp-rocket' });
    noise(0.045, 0.04, 2000, pos(x, y, { key: 'rocketPop', pri: 52, thr: 72, ftype: 'bandpass', q: 1.5 }));
    noise(0.28, 0.042, 680, pos(x, y, { key: 'rocket', pri: 52, thr: 72, ftype: 'bandpass', f1: 1800, atk: 0.025 }));
  },
  arty(x, y) {
    playBank('shell', x, y, { vol: 0.5, pri: 60, thr: 120, key: 'smp-arty', rate: 0.82 });
    noise(0.05, 0.07, 2400, pos(x, y, { key: 'artyCrack', pri: 60, thr: 120, ftype: 'highpass' }));
    clang(160, 0.12, 0.035, pos(x, y, { key: 'artyBreech', pri: 60, thr: 120 }));
    noise(0.46, 0.12, 260, pos(x, y, { key: 'arty', pri: 60, thr: 120 }));
    sub(78, 28, 0.5, 0.13, pos(x, y, { key: 'artySub', pri: 60, thr: 120 }));
    noise(0.75, 0.04, 150, pos(x, y, { key: 'artyTail', pri: 56, thr: 120, delay: 0.12, atk: 0.08 }));
  },
  flak(x, y) {
    noise(0.06, 0.07, 2100, pos(x, y, { key: 'flak', pri: 54, thr: 76, ftype: 'highpass' }));
    clang(1240 * det(), 0.08, 0.02, pos(x, y, { key: 'flakMech', pri: 54, thr: 76 }));
    tone(980 * det(), 300, 0.045, 'square', 0.02, pos(x, y, { key: 'flakT', pri: 54, thr: 76 }));
  },
  weapon(e) {
    const w = e.kind === 'b'
      ? (e.type === 'laser' || e.type === 'missile' ? { kind: e.type === 'laser' ? 'laser' : 'missile' } : null)
      : null;
    const kind = (e.type === 'flak') ? 'flak'
      : (w ? w.kind : (e.weaponKind || null));
    // caller passes entity; weapon kind resolved below
    const k = e.type === 'flak' ? 'flak' : weaponKind(e);
    if (k === 'laser') SFX.laser(e.x, e.y);
    else if (k === 'plasma') SFX.plasma(e.x, e.y);
    else if (k === 'missile') SFX.missile(e.x, e.y);
    else if (k === 'rocket') SFX.rocket(e.x, e.y);
    else if (k === 'arty') SFX.arty(e.x, e.y);
    else if (k === 'flak') SFX.flak(e.x, e.y);
    else SFX.shell(e.x, e.y);
  },
  dgun(x, y) {
    playBank('dgun', x, y, { vol: 0.62, pri: 96, key: 'smp-dgun' });
    tone(140, 2200, 0.38, 'sawtooth', 0.09, pos(x, y, { key: 'dgun', pri: 96 }));
    tone(220, 3400, 0.36, 'square', 0.03, pos(x, y, { key: 'dgunHarm', pri: 96 }));
    tone(70, 180, 0.4, 'sine', 0.06, pos(x, y, { key: 'dgunRoar', pri: 96 }));
    sub(60, 280, 0.36, 0.08, pos(x, y, { key: 'dgunSub', pri: 96 }));
    noise(0.62, 0.18, 900, pos(x, y, { key: 'dgunZap', pri: 96, delay: 0.3, ftype: 'bandpass', f1: 180, q: 1.6 }));
    clang(520, 0.55, 0.05, pos(x, y, { key: 'dgunRing', pri: 94, delay: 0.32 }));
    sub(110, 24, 0.9, 0.16, pos(x, y, { key: 'dgunBoom', pri: 96, delay: 0.3 }));
  },

  boom(size, x, y) {
    if (size === true) size = 2;
    else if (!size) size = 0;
    playBank(size >= 1 ? 'boomHeavy' : 'boom', x, y, { vol: 0.5 + size * 0.08, pri: 72 + size * 4, thr: 55, key: 'smp-boom' + size });
    noise(0.05, 0.05 + size * 0.03, 3000, pos(x, y, { key: 'boomCrack', pri: 70 + size * 4, thr: 55, ftype: 'highpass' }));
    if (size >= 2) {
      noise(1.15, 0.28, 240, pos(x, y, { key: 'boomL', pri: 84 }));
      sub(62, 18, 1.15, 0.28, pos(x, y, { key: 'boomLT', pri: 84 }));
      noise(1.6, 0.08, 120, pos(x, y, { key: 'boomTail', pri: 80, delay: 0.18, atk: 0.1 }));
    } else if (size === 1) {
      noise(0.68, 0.16, 400, pos(x, y, { key: 'boomM', pri: 76, thr: 70 }));
      sub(80, 28, 0.58, 0.14, pos(x, y, { key: 'boomMT', pri: 76, thr: 70 }));
    } else {
      noise(0.38, 0.09, 640, pos(x, y, { key: 'boomS', pri: 68, thr: 64 }));
      sub(100, 40, 0.3, 0.06, pos(x, y, { key: 'boomST', pri: 68, thr: 64 }));
    }
    const n = 2 + size;
    for (let i = 0; i < n; i++) {
      noise(0.045, 0.018 + size * 0.008, 800 + i * 640, pos(x, y, {
        key: 'boomDebris' + size, pri: 60, thr: 40, delay: 0.16 + i * 0.14 + Math.random() * 0.07, ftype: 'bandpass', q: 3.2
      }));
      if (i < 2) clang(240 + i * 90 + Math.random() * 40, 0.16, 0.018 + size * 0.006, pos(x, y, { key: 'boomMetal' + size, pri: 60, delay: 0.2 + i * 0.12 }));
    }
  },
  cmdDeath(x, y) {
    noise(1.8, 0.22, 180, pos(x, y, { key: 'cmdDeath', pri: 98 }));
    sub(48, 16, 1.7, 0.3, pos(x, y, { key: 'cmdDeathSub', pri: 98 }));
    for (let i = 0; i < 4; i++) {
      noise(0.4, 0.1, 320, pos(x, y, { key: 'cmdChain', pri: 90, delay: 0.18 + i * 0.16 }));
      sub(70, 24, 0.35, 0.1, pos(x, y, { key: 'cmdChainSub', pri: 90, delay: 0.18 + i * 0.16 }));
    }
  },
  impact(p) {
    const x = p.tx, y = p.ty, d = det();
    playBank('impact', x, y, { vol: 0.32, pri: 46, thr: 70, key: 'smp-impact' });
    if (p.srcType === 'flak') noise(0.14, 0.035, 500, pos(x, y, { key: 'impFlak', pri: 46, thr: 100, ftype: 'bandpass', q: 1.2 }));
    else if (p.kind === 'laser') {
      tone(2000 * d, 480 * d, 0.05, 'square', 0.014, pos(x, y, { key: 'impLaser', pri: 46, thr: 74 }));
      noise(0.035, 0.012, 4800, pos(x, y, { key: 'impLaserSnap', pri: 46, thr: 74, ftype: 'highpass' }));
    } else if (p.kind === 'plasma') {
      noise(0.13, 0.04, 720, pos(x, y, { key: 'impPlasma', pri: 46, thr: 84, ftype: 'bandpass', f1: 200, q: 2 }));
      tone(400 * d, 130 * d, 0.11, 'triangle', 0.024, pos(x, y, { key: 'impPlasmaT', pri: 46, thr: 84 }));
    } else if (p.kind === 'missile' || p.kind === 'rocket') {
      noise(0.18, 0.06, 600, pos(x, y, { key: 'impMissile', pri: 50, thr: 90 }));
      sub(100, 40, 0.2, 0.05, pos(x, y, { key: 'impMissileSub', pri: 50, thr: 90 }));
    } else {
      clang(500 * d, 0.14, 0.04, pos(x, y, { key: 'impShell', pri: 48, thr: 80 }));
      noise(0.08, 0.035, 1000, pos(x, y, { key: 'impShellDirt', pri: 48, thr: 80 }));
    }
  },

  nano(kind, x, y) {
    playBank('nano', x, y, { vol: 0.16, pri: 36, thr: 280, key: 'smp-nano' });
    const d = det();
    if (kind === 'reclaim') {
      clang(840 * d, 0.12, 0.024, pos(x, y, { key: 'nanoReclaim', pri: 36, thr: 280 }));
      noise(0.05, 0.014, 2500, pos(x, y, { key: 'nanoReclaimScr', pri: 36, thr: 280, ftype: 'bandpass', q: 4 }));
    } else if (kind === 'repair') {
      tone(640 * d, 900 * d, 0.13, 'sine', 0.022, pos(x, y, { key: 'nanoRepair', pri: 36, thr: 320, atk: 0.03 }));
    } else {
      tone(1180 * d, 1580 * d, 0.12, 'sine', 0.018, pos(x, y, { key: 'nanoBuild', pri: 36, thr: 280, atk: 0.02 }));
      noise(0.11, 0.012, 3200, pos(x, y, { key: 'nanoBuzz', pri: 36, thr: 280, ftype: 'bandpass', q: 4.5 }));
      tone(240 * d, 260 * d, 0.1, 'sawtooth', 0.008, pos(x, y, { key: 'nanoHum', pri: 34, thr: 280 }));
    }
  },
  reclaimed(x, y) {
    clang(1046, 0.28, 0.036, pos(x, y, { key: 'reclaimed', pri: 46, thr: 180 }));
    tone(784, 1047, 0.16, 'triangle', 0.04, pos(x, y, { key: 'reclaimedT', pri: 46, delay: 0.05 }));
  },
  repairDone(x, y) {
    tone(880, 880, 0.1, 'sine', 0.036, pos(x, y, { key: 'repairDone', pri: 44, thr: 280 }));
    tone(1175, 1175, 0.15, 'sine', 0.036, pos(x, y, { key: 'repairDone2', pri: 44, delay: 0.08 }));
  },

  lowMetal() {
    tone(220, 180, 0.16, 'square', 0.05, { key: 'lowMetal', pri: 92, ui: true });
    tone(165, 140, 0.18, 'square', 0.045, { key: 'lowMetal2', pri: 92, delay: 0.16, ui: true });
  },
  lowEnergy() {
    tone(520, 520, 0.12, 'square', 0.05, { key: 'lowEnergy', pri: 92, ui: true });
    tone(390, 390, 0.14, 'square', 0.05, { key: 'lowEnergy2', pri: 92, delay: 0.15, ui: true });
  },
  baseAlert() {
    [587, 440, 587].forEach((f, i) => tone(f, f, 0.14, 'square', 0.055, { key: 'baseAlert' + i, pri: 98, delay: i * 0.17, ui: true }));
  },
  cmdAlert() {
    [988, 740, 988, 740, 988].forEach((f, i) => tone(f, f, 0.11, 'square', 0.065, { key: 'cmdAlert' + i, pri: 100, delay: i * 0.13, ui: true }));
  },
  victory() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.32, 'triangle', 0.08, { key: 'victory' + i, pri: 100, delay: i * 0.14, ui: true }));
  },
  defeat() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.97, 0.4, 'triangle', 0.08, { key: 'defeat' + i, pri: 100, delay: i * 0.24, ui: true }));
    noise(1.3, 0.1, 220, { key: 'defeatRumble', pri: 96, delay: 0.18, ui: true });
  }
};

function weaponKind(e) {
  if (e.type === 'commander' || e.type === 'picket' || e.type === 'laser') return 'laser';
  if (e.type === 'hammer') return 'plasma';
  if (e.type === 'tank') return 'shell';
  if (e.type === 'arty') return 'arty';
  if (e.type === 'missile' || e.type === 'flak') return e.type === 'flak' ? 'flak' : 'missile';
  if (e.type === 'gunship') return 'rocket';
  return 'shell';
}
