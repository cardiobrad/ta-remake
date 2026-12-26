/* Local soundtrack drop-in. Silent, with no errors, when no files are loaded. */

const SLOTS = ['build', 'battle'];
const EXTS = ['mp3', 'ogg', 'wav'];
const PROBE = {
  build: ['build', 'calm', 'theme', 'music', 'track'],
  battle: ['battle', 'combat', 'fight', 'theme', 'music', 'track']
};

const state = {
  enabled: true,
  volume: 0.55,
  intensity: 0,
  buildGain: 1,
  battleGain: 0,
  slots: {
    build: { url: null, name: '', audio: null, objectUrl: false },
    battle: { url: null, name: '', audio: null, objectUrl: false }
  }
};

function makeAudio() {
  const a = new Audio();
  a.loop = true;
  a.preload = 'auto';
  a.crossOrigin = 'anonymous';
  return a;
}

function stopSlot(slot) {
  const s = state.slots[slot];
  if (s.audio) {
    try { s.audio.pause(); } catch (err) { /* already stopped */ }
    s.audio.removeAttribute('src');
    try { s.audio.load(); } catch (err) { /* ignore */ }
  }
  if (s.objectUrl && s.url) {
    try { URL.revokeObjectURL(s.url); } catch (err) { /* ignore */ }
  }
  s.url = null;
  s.name = '';
  s.audio = null;
  s.objectUrl = false;
}

function assign(slot, url, name, objectUrl) {
  if (!SLOTS.includes(slot) || !url) return;
  stopSlot(slot);
  const audio = makeAudio();
  audio.src = url;
  audio.volume = 0;
  const s = state.slots[slot];
  s.url = url;
  s.name = name || slot;
  s.audio = audio;
  s.objectUrl = !!objectUrl;
  if (state.enabled) {
    const p = audio.play();
    if (p && p.catch) p.catch(() => { /* autoplay waits for a gesture */ });
  }
}

export function musicState() {
  return {
    enabled: state.enabled,
    volume: state.volume,
    intensity: state.intensity,
    build: state.slots.build.name,
    battle: state.slots.battle.name
  };
}

export function setMusicVolume(v) {
  state.volume = Math.max(0, Math.min(1, v));
  if (state.volume > 0) state.enabled = true;
}

export function getMusicVolume() { return state.volume; }
export function isMusicOn() { return state.enabled; }

export function toggleMusic() {
  state.enabled = !state.enabled;
  SLOTS.forEach((slot) => {
    const a = state.slots[slot].audio;
    if (!a) return;
    if (!state.enabled) {
      try { a.pause(); } catch (err) { /* ignore */ }
    } else {
      const p = a.play();
      if (p && p.catch) p.catch(() => {});
    }
  });
  return state.enabled;
}

export function loadMusicFile(slot, file) {
  if (!file || !SLOTS.includes(slot)) return false;
  const name = file.name || '';
  if (!/\.(mp3|ogg|wav)$/i.test(name) && !(file.type || '').startsWith('audio/')) return false;
  const url = URL.createObjectURL(file);
  assign(slot, url, name, true);
  return true;
}

async function probe(slot) {
  const folder = 'music/' + slot + '/';
  for (let i = 0; i < PROBE[slot].length; i++) {
    for (let e = 0; e < EXTS.length; e++) {
      const rel = folder + PROBE[slot][i] + '.' + EXTS[e];
      try {
        const res = await fetch(new URL(rel, document.baseURI).href, { method: 'GET' });
        if (!res.ok) continue;
        const type = (res.headers.get('content-type') || '').toLowerCase();
        if (type.indexOf('text/html') >= 0 || type.indexOf('application/json') >= 0) continue;
        const blob = await res.blob();
        if (!blob || blob.size < 64) continue;
        const blobType = (blob.type || '').toLowerCase();
        if (blobType.indexOf('text/html') >= 0) continue;
        if (blobType && blobType.indexOf('audio') < 0 && blobType.indexOf('ogg') < 0 && blobType.indexOf('octet') < 0 && blobType.indexOf('mpeg') < 0 && blobType.indexOf('wav') < 0) continue;
        assign(slot, URL.createObjectURL(blob), rel, true);
        return true;
      } catch (err) {
        /* missing local track stays silent */
      }
    }
  }
  return false;
}

export function autodetectMusic() {
  return Promise.all(SLOTS.map((slot) => (state.slots[slot].url ? Promise.resolve(false) : probe(slot)))).catch(() => {});
}

export function unlockMusic() {
  if (!state.enabled) return;
  SLOTS.forEach((slot) => {
    const a = state.slots[slot].audio;
    if (!a) return;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  });
}

export function tickMusic(dt, intensity) {
  const target = Math.max(0, Math.min(1, intensity || 0));
  state.intensity += (target - state.intensity) * Math.min(1, dt * 1.6);
  const battle = state.intensity;
  const build = 1 - battle;
  state.buildGain += (build - state.buildGain) * Math.min(1, dt * 1.8);
  state.battleGain += (battle - state.battleGain) * Math.min(1, dt * 1.8);
  const master = state.enabled ? state.volume : 0;
  const apply = (slot, gain) => {
    const a = state.slots[slot].audio;
    if (!a) return;
    a.volume = Math.max(0, Math.min(1, master * gain));
  };
  apply('build', state.buildGain);
  apply('battle', state.battleGain);
}

export function bindMusicDrop(el, slot) {
  if (!el) return;
  el.addEventListener('dragover', (ev) => { ev.preventDefault(); el.classList.add('hot'); });
  el.addEventListener('dragleave', () => el.classList.remove('hot'));
  el.addEventListener('drop', (ev) => {
    ev.preventDefault();
    el.classList.remove('hot');
    const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (file) loadMusicFile(slot, file);
  });
}
