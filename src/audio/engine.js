/* Procedural Web Audio graph.
   Voices -> stereo pan -> bus -> master gain -> compressor -> limiter -> out.
   Context unlocks only from a user gesture. */

let AC = null;
let masterGain = null;
let comp = null;
let limiter = null;
let noiseBuf = null;
let unlocked = false;
let muted = false;
let masterVol = 0.8;
const readyHooks = [];

const MAX_VOICES = 32;
const voices = [];
const lastAt = Object.create(null);
const listener = { x: 1300, y: 850, z: 1, yaw: 0, viewW: 1100 };

export const sndStats = { played: 0, throttled: 0, dropped: 0, stolen: 0 };

function curve() {
  return Math.pow(masterVol, 1.55) * 0.92;
}

export function audio() {
  unlocked = true;
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      comp = AC.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 14;
      comp.ratio.value = 3.4;
      comp.attack.value = 0.004;
      comp.release.value = 0.22;

      limiter = AC.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 2;
      limiter.ratio.value = 18;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.12;

      masterGain = AC.createGain();
      masterGain.gain.value = muted ? 0 : curve();
      masterGain.connect(comp);
      comp.connect(limiter);
      limiter.connect(AC.destination);

      noiseBuf = AC.createBuffer(1, AC.sampleRate * 1.2, AC.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      readyHooks.splice(0).forEach((fn) => { try { fn(AC); } catch (err) { /* sample decode is optional */ } });
    } catch (err) {
      AC = null;
    }
  } else if (AC && readyHooks.length) {
    readyHooks.splice(0).forEach((fn) => { try { fn(AC); } catch (err) { /* sample decode is optional */ } });
  }
  if (AC && (AC.state === 'suspended' || AC.state === 'interrupted')) {
    const p = AC.resume();
    if (p && p.catch) p.catch(() => {});
  }
  return AC;
}

export function bindUnlock() {
  const kick = () => audio();
  window.addEventListener('pointerdown', kick);
  window.addEventListener('keydown', kick);
  document.addEventListener('visibilitychange', () => {
    if (!AC) return;
    if (document.hidden) {
      if (AC.state === 'running') AC.suspend();
    } else if (unlocked && AC.state === 'suspended') {
      const p = AC.resume();
      if (p && p.catch) p.catch(() => {});
    }
  });
}

export function setListener(cam, viewW) {
  if (!cam) return;
  listener.x = cam.x;
  listener.y = cam.y;
  listener.z = cam.z || 1;
  listener.yaw = cam.yaw || 0;
  listener.viewW = viewW || 1100;
}

export function isMuted() { return muted; }
export function getVolume() { return masterVol; }

export function applyMaster() {
  if (AC && masterGain) {
    const t = AC.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    masterGain.gain.setValueAtTime(masterGain.gain.value, t);
    masterGain.gain.linearRampToValueAtTime(muted ? 0 : curve(), t + 0.04);
  }
}

export function setVolume(v) {
  masterVol = Math.max(0, Math.min(1, v));
  if (masterVol > 0 && muted) muted = false;
  applyMaster();
}

export function toggleMute() {
  muted = !muted;
  applyMaster();
  return muted;
}

function ready() {
  if (muted || !AC) return false;
  if (AC.state === 'suspended' || AC.state === 'interrupted') {
    if (unlocked) {
      const p = AC.resume();
      if (p && p.catch) p.catch(() => {});
    }
    return AC.state === 'running';
  }
  return AC.state === 'running';
}

function spatial(x, y, ui) {
  if (ui || x == null || y == null) return { g: 1, pan: 0 };
  const dx = x - listener.x;
  const dy = y - listener.y;
  const d = Math.hypot(dx, dy);
  const ref = 640 / Math.sqrt(listener.z || 1);
  let g = 1 / (1 + (d / ref) * (d / ref));
  g = Math.max(0.04, g);
  // Camera yaw rotates the battlefield under a fixed screen: pan uses the camera right vector.
  const rx = Math.cos(listener.yaw);
  const ry = Math.sin(listener.yaw);
  const side = dx * rx + dy * ry;
  const pan = Math.max(-1, Math.min(1, side / (listener.viewW * 0.55 / (listener.z || 1)))) * 0.82;
  return { g, pan };
}

function admit(key, pri, throttleMs, peak) {
  const now = performance.now();
  if (throttleMs && lastAt[key] !== undefined && now - lastAt[key] < throttleMs) {
    sndStats.throttled++;
    return false;
  }
  const t = AC.currentTime;
  for (let i = voices.length - 1; i >= 0; i--) if (voices[i].end <= t) voices.splice(i, 1);
  if (voices.length >= MAX_VOICES) {
    let low = null;
    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      if (!low || v.pri < low.pri || (v.pri === low.pri && v.end < low.end)) low = v;
    }
    if (low && pri > low.pri) {
      try {
        low.gain.gain.cancelScheduledValues(t);
        low.gain.gain.setValueAtTime(0, t);
        if (low.stop) low.stop(t);
      } catch (err) { /* voice already ended */ }
      const ix = voices.indexOf(low);
      if (ix >= 0) voices.splice(ix, 1);
      sndStats.stolen++;
    } else {
      sndStats.dropped++;
      return false;
    }
  }
  lastAt[key] = now;
  return true;
}

function out(pri, dur, peak, x, y, ui) {
  const pos = spatial(x, y, ui);
  const g = AC.createGain();
  g.gain.value = 1;
  let head = g;
  if (AC.createStereoPanner && pos.pan) {
    const pn = AC.createStereoPanner();
    pn.pan.value = pos.pan;
    g.connect(pn);
    head = pn;
  }
  head.connect(masterGain);
  const voice = { pri, end: AC.currentTime + dur + 0.06, peak: (peak || 0) * pos.g, gain: g, stop: null };
  voices.push(voice);
  return { gain: g, scale: pos.g, voice };
}

function env(gain, t, dur, vol, atk) {
  if (atk) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  } else {
    gain.gain.setValueAtTime(Math.max(0.0002, vol), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
}

export function tone(f0, f1, dur, type, vol, o) {
  o = o || {};
  if (!ready()) return;
  if (!admit(o.key || 'tone', o.pri || 30, o.thr || 0, vol)) return;
  const t = AC.currentTime + (o.delay || 0);
  const osc = AC.createOscillator();
  const dest = out(o.pri || 30, (o.delay || 0) + dur, vol, o.x, o.y, o.ui);
  osc.type = type || 'square';
  osc.frequency.setValueAtTime(Math.max(20, f0), t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(dest.gain, t, dur, vol * dest.scale, o.atk);
  osc.connect(dest.gain);
  dest.voice.stop = (when) => { try { osc.stop(when); } catch (err) {} };
  osc.start(t);
  osc.stop(t + dur + 0.03);
  sndStats.played++;
}

export function noise(dur, vol, fc, o) {
  o = o || {};
  if (!ready()) return;
  if (!admit(o.key || 'noise', o.pri || 50, o.thr || 0, vol)) return;
  const t = AC.currentTime + (o.delay || 0);
  const src = AC.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  src.playbackRate.value = 0.82 + Math.random() * 0.36;
  const f = AC.createBiquadFilter();
  f.type = o.ftype || 'lowpass';
  f.frequency.setValueAtTime(fc || 700, t);
  if (o.q) f.Q.value = o.q;
  if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.f1), t + dur);
  const dest = out(o.pri || 50, (o.delay || 0) + dur, vol, o.x, o.y, o.ui);
  env(dest.gain, t, dur, vol * dest.scale, o.atk);
  src.connect(f);
  f.connect(dest.gain);
  dest.voice.stop = (when) => { try { src.stop(when); } catch (err) {} };
  src.start(t, Math.random() * 0.4);
  src.stop(t + dur + 0.03);
  sndStats.played++;
}

export function clang(freq, dur, vol, o) {
  o = o || {};
  if (!ready()) return;
  if (!admit(o.key || 'clang', o.pri || 50, o.thr || 0, vol)) return;
  const t = AC.currentTime + (o.delay || 0);
  const dest = out(o.pri || 50, (o.delay || 0) + dur, vol, o.x, o.y, o.ui);
  env(dest.gain, t, dur, vol * dest.scale, 0.004);
  [1, 2.76, 5.4, 8.1].forEach((mul, i) => {
    const osc = AC.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * mul, t);
    osc.frequency.exponentialRampToValueAtTime(freq * mul * 0.93, t + dur);
    const pg = AC.createGain();
    pg.gain.value = i === 0 ? 0.55 : i === 1 ? 0.24 : i === 2 ? 0.12 : 0.06;
    osc.connect(pg);
    pg.connect(dest.gain);
    if (i === 0) dest.voice.stop = (when) => { try { osc.stop(when); } catch (err) {} };
    osc.start(t);
    osc.stop(t + dur + 0.03);
  });
  sndStats.played++;
}

export function sub(f0, f1, dur, vol, o) {
  o = Object.assign({}, o, { atk: (o && o.atk) || 0.01 });
  tone(f0, f1, dur, 'sine', vol, o);
}

export function det() { return 0.93 + Math.random() * 0.14; }

export function voiceCount() { return voices.length; }

export function getAudioContext() { return AC; }

export function onAudioReady(fn) {
  if (AC) fn(AC);
  else readyHooks.push(fn);
}

export function playSample(buffer, o) {
  o = o || {};
  if (!buffer || !ready()) return false;
  const rate = o.rate || (0.92 + Math.random() * 0.16);
  const dur = buffer.duration / rate;
  if (!admit(o.key || 'sample', o.pri || 50, o.thr || 0, o.vol || 0.4)) return false;
  const t = AC.currentTime + (o.delay || 0);
  const src = AC.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const dest = out(o.pri || 50, (o.delay || 0) + dur, o.vol || 0.4, o.x, o.y, o.ui);
  const gain = (o.vol || 0.4) * (0.86 + Math.random() * 0.22);
  env(dest.gain, t, Math.min(dur, o.maxDur || dur), gain * dest.scale, 0.004);
  src.connect(dest.gain);
  dest.voice.stop = (when) => { try { src.stop(when); } catch (err) {} };
  src.start(t);
  src.stop(t + dur + 0.03);
  sndStats.played++;
  return true;
}
