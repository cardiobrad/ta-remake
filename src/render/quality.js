export const TIERS = {
  HIGH: { pixelRatio: 1.5, shadows: true, shadowSize: 2048, particles: 420, trees: 1, fogSoft: true },
  MED: { pixelRatio: 1.0, shadows: true, shadowSize: 1024, particles: 220, trees: 0.55, fogSoft: true },
  LOW: { pixelRatio: 0.5, shadows: false, shadowSize: 512, particles: 40, trees: 0.25, fogSoft: false }
};

const ORDER = ['AUTO', 'HIGH', 'MED', 'LOW'];

function detectLowHW() {
  try {
    if (typeof navigator !== 'undefined') {
      if (navigator.deviceMemory != null && navigator.deviceMemory <= 4) return true;
      if (navigator.hardwareConcurrency != null && navigator.hardwareConcurrency <= 4) return true;
    }
    if (typeof document === 'undefined') return false;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || ''
    );
    return /Intel|UHD|HD Graphics|Iris|SwiftShader/i.test(renderer);
  } catch (err) {
    return false;
  }
}

export const perfLowHW = detectLowHW();

export const quality = {
  mode: 'AUTO',
  tier: 'LOW',
  slow: 0,
  fast: 0,
  locked: false
};

export function settings() {
  return TIERS[quality.tier] || TIERS.HIGH;
}

export function cycleQuality() {
  const i = ORDER.indexOf(quality.mode);
  quality.mode = ORDER[(i + 1) % ORDER.length];
  quality.locked = false;
  quality.slow = 0;
  quality.fast = 0;
  if (quality.mode !== 'AUTO') quality.tier = quality.mode;
  else quality.tier = perfLowHW ? 'LOW' : quality.tier;
  return quality.mode;
}

export function setQualityMode(mode) {
  if (ORDER.indexOf(mode) < 0) return;
  quality.mode = mode;
  quality.locked = false;
  quality.slow = 0;
  quality.fast = 0;
  if (mode !== 'AUTO') quality.tier = mode;
  else if (perfLowHW) quality.tier = 'LOW';
}

export function tickAuto(frameMs) {
  if (quality.mode !== 'AUTO') return false;
  const prev = quality.tier;
  if (perfLowHW) {
    quality.tier = 'LOW';
    quality.locked = true;
    return quality.tier !== prev;
  }
  if (frameMs > 22) { quality.slow++; quality.fast = 0; }
  else if (frameMs < 17.5) { quality.fast++; quality.slow = Math.max(0, quality.slow - 1); }
  if (quality.slow > 28) {
    if (quality.tier === 'HIGH') quality.tier = 'MED';
    else if (quality.tier === 'MED') quality.tier = 'LOW';
    quality.slow = 0;
    quality.locked = true;
  } else if (!quality.locked && quality.fast > 90) {
    if (quality.tier === 'LOW') quality.tier = 'MED';
    else if (quality.tier === 'MED') quality.tier = 'HIGH';
    quality.fast = 0;
  }
  return quality.tier !== prev;
}

export function pixelRatio() {
  const cap = settings().pixelRatio;
  const dpr = window.devicePixelRatio || 1;
  return Math.min(dpr, cap);
}
