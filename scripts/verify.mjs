import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });
const base = process.env.TA_URL || 'http://127.0.0.1:4173/';

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-dev-shm-usage']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push('console: ' + msg.text());
});

await page.goto(base, { waitUntil: 'networkidle' });
await page.waitForSelector('#startbtn');
const title = await page.title();
const menuText = await page.locator('#menu h1').innerText();
const mapNames = await page.locator('#mapgrid .mn').allInnerTexts();

const hud = await page.evaluate(() => ({
  sound: !!document.getElementById('mutebtn'),
  volume: !!document.getElementById('volslider'),
  music: !!document.getElementById('musicbtn'),
  musicVol: !!document.getElementById('musicslider'),
  buildSlot: !!document.getElementById('slot-build'),
  battleSlot: !!document.getElementById('slot-battle'),
  buildFile: !!document.getElementById('buildfile'),
  battleFile: !!document.getElementById('battlefile')
}));

await page.click('#musicbtn');
const panelOpen = await page.evaluate(() => !document.getElementById('musicpanel').classList.contains('hidden'));
await page.click('#musicbtn');

await page.click('#startbtn');
await page.waitForFunction(() => window.TA && window.TA.state() && window.TA.state().commander);
await page.waitForTimeout(700);

const boot = await page.evaluate(() => {
  const c = document.getElementById('game');
  return {
    canvas: { w: c.width, h: c.height },
    state: window.TA.state(),
    menuHidden: document.getElementById('menu').classList.contains('hidden')
  };
});

await page.locator('button.bbtn', { hasText: 'Metal Extractor' }).click();
const box = await page.locator('#game').boundingBox();
await page.mouse.click(box.x + box.width * 0.42, box.y + box.height * 0.48);
const placed = await page.evaluate(() => window.TA.advance(8));

const fightStart = await page.evaluate(() => window.TA.stageFight());
let fight = await page.evaluate(() => window.TA.advance(2.2));
for (let i = 0; i < 10 && !(fight.decals >= 2 && fight.parts > 6); i++) {
  fight = await page.evaluate(() => window.TA.advance(0.7));
}
await page.evaluate(() => {
  window.TA.setQuality('HIGH');
  window.TA.primeCombatFx();
  window.TA.frameShot('combat');
  document.getElementById('objectives').style.display = 'none';
  document.getElementById('livestats').style.display = 'none';
  document.getElementById('pausedchip').classList.add('hidden');
});
await page.waitForTimeout(1800);
await page.screenshot({ path: path.join(outDir, 'ta-v6-highlands-combat.png') });

await page.evaluate(() => {
  window.TA.start(1, 0);
  window.TA.setQuality('HIGH');
  window.TA.stageBase();
  window.TA.frameShot('base');
  document.getElementById('objectives').style.display = 'none';
  document.getElementById('livestats').style.display = 'none';
  document.getElementById('pausedchip').classList.add('hidden');
});
await page.waitForTimeout(1800);
await page.screenshot({ path: path.join(outDir, 'ta-v6-highlands-base.png') });

const metalIndex = mapNames.findIndex((n) => /Core Prime/i.test(n));
await page.evaluate((idx) => {
  window.TA.start(1, idx < 0 ? 3 : idx);
  window.TA.setQuality('HIGH');
  window.TA.stageBase();
  window.TA.stageFight();
  window.TA.primeCombatFx();
  window.TA.frameShot('metal');
  document.getElementById('objectives').style.display = 'none';
  document.getElementById('livestats').style.display = 'none';
  document.getElementById('pausedchip').classList.add('hidden');
}, metalIndex);
await page.waitForTimeout(1800);
await page.screenshot({ path: path.join(outDir, 'ta-v6-metal-planet.png') });

const glacierIndex = mapNames.findIndex((n) => /Glacier Ridge/i.test(n));
await page.evaluate((idx) => {
  window.TA.start(1, idx < 0 ? 4 : idx);
  window.TA.setQuality('HIGH');
  window.TA.stageBase();
  window.TA.stageFight();
  window.TA.primeCombatFx();
  window.TA.frameShot('glacier');
  document.getElementById('objectives').style.display = 'none';
  document.getElementById('livestats').style.display = 'none';
  document.getElementById('pausedchip').classList.add('hidden');
}, glacierIndex);
await page.waitForTimeout(1800);
await page.screenshot({ path: path.join(outDir, 'ta-v6-glacier.png') });

const samplePerf = async () => page.evaluate(() => new Promise((resolve) => {
  const samples = [];
  let n = 0;
  function tick() {
    samples.push(window.TA.perf());
    n++;
    if (n < 18) requestAnimationFrame(tick);
    else {
      const mid = samples[(samples.length / 2) | 0];
      const draws = samples.map((s) => s.draws).sort((a, b) => a - b);
      const tris = samples.map((s) => s.tris).sort((a, b) => a - b);
      resolve({
        fps: mid.fps,
        draws: draws[(draws.length / 2) | 0],
        tris: tris[(tris.length / 2) | 0],
        drawsMin: draws[0],
        drawsMax: draws[draws.length - 1],
        trisMin: tris[0],
        trisMax: tris[tris.length - 1],
        tier: mid.tier,
        pr: mid.pr,
        ents: mid.ents,
        units: mid.units,
        hud: document.getElementById('perfhud') ? document.getElementById('perfhud').textContent : ''
      });
    }
  }
  requestAnimationFrame(tick);
}));

await page.evaluate(() => {
  window.TA.start(1, 0);
  window.TA.setQuality('LOW');
  document.getElementById('objectives').style.display = 'none';
  document.getElementById('pausedchip').classList.add('hidden');
});
await page.waitForTimeout(900);
const idleLow = await samplePerf();

const stress = await page.evaluate(() => window.TA.stageStress());
await page.evaluate(() => window.TA.advance(1.4));
await page.waitForTimeout(700);
const combatLow = await samplePerf();

const frames = await page.evaluate(() => new Promise((resolve) => {
  const samples = [];
  let last = performance.now();
  let n = 0;
  function tick(now) {
    samples.push(now - last);
    last = now;
    n++;
    if (n < 24) requestAnimationFrame(tick);
    else {
      samples.sort((a, b) => a - b);
      resolve({
        frames: samples.length,
        medianMs: samples[(samples.length / 2) | 0],
        p90Ms: samples[Math.floor(samples.length * 0.9)],
        maxMs: samples[samples.length - 1]
      });
    }
  }
  requestAnimationFrame(tick);
}));

const controls = await page.evaluate(() => {
  const musicBtn = document.getElementById('musicbtn');
  const slider = document.getElementById('musicslider');
  slider.value = '40';
  slider.dispatchEvent(new Event('input'));
  const sound = document.getElementById('volslider');
  sound.value = '70';
  sound.dispatchEvent(new Event('input'));
  musicBtn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  const mutedLabel = musicBtn.textContent;
  musicBtn.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  return {
    musicLabel: musicBtn.textContent,
    mutedLabel,
    musicVolume: slider.value,
    soundVolume: sound.value,
    musicVolumeState: window.TA.state() && window.TA.state().music ? window.TA.state().music.volume : null,
    state: window.TA.state(),
    errors: window.TA.errors || []
  };
});

await browser.close();

const report = { title, menuText, mapNames, hud, panelOpen, boot, placed, fightStart, fight, frames, controls, idleLow, stress, combatLow, errors };
fs.writeFileSync(path.join(outDir, 'ta-v6-verify.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

const failed = [];
if (errors.length || (controls.errors && controls.errors.length)) failed.push('runtime errors');
if (!boot.menuHidden || !boot.state.commander) failed.push('start flow');
if (!placed.buildings || !placed.buildings.includes('mex')) failed.push('extractor placement');
if (!(fight.projs > 0 || fight.ents < placed.ents + 10 || (fight.decals || 0) > 0)) failed.push('combat');
if (!mapNames.some((n) => /Core Prime/i.test(n))) failed.push('metal planet map');
if (!mapNames.some((n) => /Glacier Ridge/i.test(n))) failed.push('glacier ridge map');
if (!hud.music || !hud.musicVol || !hud.buildSlot || !hud.battleSlot || !panelOpen) failed.push('music controls');
if (!hud.sound || !hud.volume) failed.push('sfx controls');
if (controls.mutedLabel !== 'MUSIC OFF' || controls.musicLabel !== 'MUSIC') failed.push('music mute');
if (controls.musicVolumeState !== 0.4) failed.push('music volume');
if (!idleLow || idleLow.tier !== 'LOW') failed.push('low idle perf');
if (!stress || stress.units < 40) failed.push('40+ unit combat scene');
if (!combatLow || combatLow.tier !== 'LOW' || !(combatLow.draws > 0) || !(combatLow.tris > 0)) failed.push('low combat perf');
if (!combatLow.hud || !/FPS/.test(combatLow.hud) || !/draws/.test(combatLow.hud)) failed.push('perf hud');
if (failed.length) {
  console.error('FAILED', failed.join(', '));
  process.exit(2);
}
