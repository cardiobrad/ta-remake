export const TAU = Math.PI * 2;

export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
export function hyp(x, y) { return Math.sqrt(x * x + y * y); }
export function dist(a, b) { return hyp(a.x - b.x, a.y - b.y); }
export function rnd(a, b) { return a + Math.random() * (b - a); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}
export function approachAngle(cur, target, maxStep) {
  const d = angDiff(cur, target);
  if (Math.abs(d) <= maxStep) return target;
  return cur + Math.sign(d) * maxStep;
}
export function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1) : 0;
  return hyp(px - (x1 + dx * t), py - (y1 + dy * t));
}
export function hash2(x, y, seed) {
  let n = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
