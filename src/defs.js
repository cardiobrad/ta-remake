export const WORLD = { w: 2600, h: 1700 };
export const HEIGHT_SCALE = 118;
export const FOGC = 42;
export const NAVC = 24;

export const BDEF = {
  mex: { name: 'Metal Extractor', kind: 'b', hp: 420, r: 26, m: 60, e: 150, bt: 14, desc: 'Metal income: +2.4–4.1/s on a crystal patch, +0.7/s anywhere else.', deposit: true },
  solar: { name: 'Solar Collector', kind: 'b', hp: 300, r: 28, m: 70, e: 0, bt: 12, desc: 'Steady +22 energy/s, day and night.' },
  wind: { name: 'Wind Turbine', kind: 'b', hp: 260, r: 20, m: 45, e: 60, bt: 10, desc: 'Energy from the wind: 6–30/s. Cheap, variable.' },
  metalmaker: { name: 'Metal Maker', kind: 'b', hp: 460, r: 24, m: 110, e: 320, bt: 20, desc: 'Converts 60 energy/s into +1.0 metal/s. Auto-off in an energy stall.', maker: true },
  mstorage: { name: 'Metal Storage', kind: 'b', hp: 520, r: 24, m: 90, e: 140, bt: 14, desc: '+250 metal storage cap.', storeM: 250 },
  estorage: { name: 'Energy Storage', kind: 'b', hp: 520, r: 24, m: 80, e: 200, bt: 14, desc: '+600 energy storage cap.', storeE: 600 },
  kbotlab: { name: 'Kbot Lab', kind: 'b', hp: 1100, r: 44, m: 180, e: 400, bt: 32, desc: 'Builds walking kbots: scouts, assault, constructors.', factory: 'kbot' },
  vehplant: { name: 'Vehicle Plant', kind: 'b', hp: 1300, r: 46, m: 220, e: 500, bt: 36, desc: 'Builds tanks and long-range artillery.', factory: 'veh' },
  airplant: { name: 'Aircraft Plant', kind: 'b', hp: 1000, r: 46, m: 240, e: 700, bt: 40, desc: 'Builds gunships that ignore hills and walls.', factory: 'air' },
  radar: { name: 'Radar Tower', kind: 'b', hp: 380, r: 20, m: 60, e: 350, bt: 16, desc: 'Reveals enemy movement as blips, even in fog. Drains 8e/s.' },
  laser: { name: 'Light Laser Tower', kind: 'b', hp: 650, r: 20, m: 90, e: 250, bt: 18, desc: 'Cheap, fast-firing defence. Range 260.', weapon: { dmg: 26, rate: 0.45, range: 265, speed: 900, kind: 'laser', air: 0.55 } },
  missile: { name: 'Missile Tower', kind: 'b', hp: 750, r: 22, m: 140, e: 450, bt: 24, desc: 'Long-range homing missiles. Hits aircraft hard.', weapon: { dmg: 85, rate: 1.7, range: 430, speed: 420, kind: 'missile', air: 2.2 } },
  wall: { name: 'Dragon Teeth', kind: 'b', hp: 900, r: 14, m: 18, e: 20, bt: 5, desc: 'A solid block. Tanks must go around; shells go over.' }
};

export const UDEF = {
  commander: { name: 'Commander', role: 'Builder · D-gun', kind: 'u', hp: 3400, r: 20, m: 0, e: 0, bt: 1, speed: 78, desc: 'You. Builds, reclaims, repairs — and carries the D-gun.', weapon: { dmg: 55, rate: 0.55, range: 235, speed: 800, kind: 'laser', air: 0.8 }, builder: 1.6, los: 330 },
  picket: { name: 'Picket Scout Kbot', role: 'Scout / raider', kind: 'u', hp: 180, r: 11, m: 45, e: 170, bt: 8, speed: 136, from: 'kbotlab', desc: 'Fast, cheap, sees far. Raids extractors, dies to real assault units.', weapon: { dmg: 11, rate: 0.42, range: 210, speed: 850, kind: 'laser', air: 0.7 }, los: 405 },
  hammer: { name: 'Hammer Assault Kbot', role: 'Assault', kind: 'u', hp: 545, r: 13, m: 95, e: 300, bt: 14, speed: 96, from: 'kbotlab', desc: 'Mobile assault kbot. Plasma cannon hits buildings hard.', weapon: { dmg: 44, rate: 0.95, range: 232, speed: 560, kind: 'plasma', air: 0.35, vsBuilding: 1.35 }, los: 288 },
  constructor: { name: 'Constructor Kbot', role: 'Builder / repair', kind: 'u', hp: 320, r: 12, m: 90, e: 380, bt: 18, speed: 92, from: 'kbotlab', desc: 'Builds structures, reclaims wreckage, repairs. Unarmed.', builder: 1.0, los: 260 },
  seer: { name: 'Seer Radar Kbot', role: 'Radar / sensor', kind: 'u', hp: 265, r: 12, m: 75, e: 420, bt: 15, speed: 110, from: 'kbotlab', desc: 'Unarmed mobile radar: huge sight range and enemy blips through fog.', radar: true, los: 595 },
  tank: { name: 'Bulldog Tank', role: 'Heavy assault', kind: 'u', hp: 805, r: 15, m: 130, e: 420, bt: 20, speed: 88, from: 'vehplant', desc: 'Most armour per metal on the field, slow.', weapon: { dmg: 76, rate: 1.35, range: 292, speed: 640, kind: 'shell', air: 0.3 }, los: 288 },
  arty: { name: 'Lobber Artillery', role: 'Siege artillery', kind: 'u', hp: 345, r: 14, m: 150, e: 520, bt: 24, speed: 68, from: 'vehplant', desc: 'Out-ranges defences, splash damage, fragile. Cannot fire inside its minimum range.', weapon: { dmg: 118, rate: 2.7, range: 525, speed: 430, kind: 'arty', splash: 58, minRange: 170, vsBuilding: 1.2 }, los: 305 },
  flak: { name: 'Hailstorm Flak Truck', role: 'Anti-air', kind: 'u', hp: 430, r: 14, m: 110, e: 460, bt: 19, speed: 102, from: 'vehplant', desc: 'Long-range flak that shreds aircraft. Weak against ground armour.', weapon: { dmg: 15, rate: 0.75, range: 395, speed: 640, kind: 'missile', air: 3.6 }, los: 365 },
  gunship: { name: 'Wasp Gunship', role: 'Air raider', kind: 'u', hp: 395, r: 14, m: 160, e: 650, bt: 26, speed: 172, from: 'airplant', desc: 'Flies over everything and raids undefended economy.', weapon: { dmg: 25, rate: 0.5, range: 248, speed: 600, kind: 'rocket', air: 1 }, fly: true, los: 345 }
};

export const BUILD_MENU = ['mex', 'solar', 'wind', 'metalmaker', 'mstorage', 'estorage', 'kbotlab', 'vehplant', 'airplant', 'radar', 'laser', 'missile', 'wall'];
export const FACTORY_UNITS = {
  kbotlab: ['picket', 'hammer', 'constructor', 'seer'],
  vehplant: ['tank', 'arty', 'flak'],
  airplant: ['gunship']
};

export const MAPS = [
  {
    id: 'valley', name: 'Green Valley', seed: 7, hillN: 26, hillH: 1,
    blurb: 'Rolling hills, a contested middle, room to expand either way.',
    player: { x: 430, y: 1300 }, enemy: { x: 2170, y: 400 }, ridges: [],
    spots: [
      [330, 1330, 1.4, 0], [470, 1470, 1.25, 0], [250, 1150, 1.0, 0], [560, 1290, 1.4, 0],
      [2270, 370, 1.4, 1], [2130, 230, 1.25, 1], [2350, 550, 1.0, 1], [2040, 410, 1.4, 1],
      [1300, 850, 1.7, 2], [1080, 620, 1.35, 2], [1520, 1080, 1.35, 2], [1300, 380, 1.2, 2],
      [1300, 1320, 1.2, 2], [820, 850, 1.1, 2], [1780, 850, 1.1, 2], [900, 1350, 1.0, 2], [1700, 350, 1.0, 2]
    ]
  },
  {
    id: 'plains', name: 'Open Plains', seed: 21, hillN: 10, hillH: 0.45,
    blurb: 'Golden steppe, flat, fast and exposed. Speed wins here.',
    player: { x: 430, y: 1320 }, enemy: { x: 2170, y: 380 }, ridges: [],
    spots: [
      [300, 1380, 1.3, 0], [480, 1500, 1.15, 0], [240, 1180, 1.0, 0], [580, 1330, 1.3, 0],
      [2300, 320, 1.3, 1], [2120, 200, 1.15, 1], [2360, 520, 1.0, 1], [2020, 370, 1.3, 1],
      [820, 1080, 1.2, 2], [1780, 620, 1.2, 2], [1050, 880, 1.35, 2], [1550, 820, 1.35, 2],
      [1300, 620, 1.2, 2], [1300, 1080, 1.2, 2], [700, 760, 1.0, 2], [1900, 940, 1.0, 2]
    ]
  },
  {
    id: 'ridges', name: 'Twin Ridges', seed: 33, hillN: 18, hillH: 0.8,
    blurb: 'A rock spine splits the map. Two wide passes hold rich deposits.',
    player: { x: 440, y: 1310 }, enemy: { x: 2160, y: 390 },
    ridges: [
      [1270, 30, 1330, 210, 88], [1330, 730, 1270, 970, 88], [1270, 1490, 1330, 1670, 88],
      [1270, 970, 1120, 1080, 62], [1330, 730, 1480, 620, 62]
    ],
    spots: [
      [330, 1360, 1.3, 0], [500, 1490, 1.15, 0], [250, 1170, 1.0, 0], [590, 1280, 1.3, 0],
      [2270, 340, 1.3, 1], [2100, 210, 1.15, 1], [2350, 530, 1.0, 1], [2010, 420, 1.3, 1],
      [1300, 470, 1.55, 2], [1300, 1230, 1.55, 2], [950, 850, 1.2, 2], [1650, 850, 1.2, 2],
      [820, 420, 1.1, 2], [1780, 1280, 1.1, 2], [1020, 1500, 1.0, 2], [1580, 200, 1.0, 2]
    ]
  },
  {
    id: 'core', name: 'Core Prime (Metal Planet)', seed: 61, hillN: 12, hillH: 0.42, metal: true,
    blurb: 'A riveted metal world. Molten trenches cut the low ground, and geometric ridges hold the high deposits.',
    player: { x: 430, y: 1300 }, enemy: { x: 2170, y: 400 },
    ridges: [
      [1180, 180, 1420, 180, 54], [1180, 1520, 1420, 1520, 54],
      [860, 620, 860, 1080, 48], [1740, 620, 1740, 1080, 48],
      [1100, 760, 1500, 940, 42]
    ],
    spots: [
      [320, 1340, 1.35, 0], [480, 1480, 1.2, 0], [250, 1160, 1.05, 0], [560, 1280, 1.35, 0],
      [2280, 360, 1.35, 1], [2120, 220, 1.2, 1], [2350, 540, 1.05, 1], [2040, 420, 1.35, 1],
      [1300, 850, 1.8, 2], [1080, 640, 1.4, 2], [1520, 1060, 1.4, 2], [1300, 400, 1.25, 2],
      [1300, 1300, 1.25, 2], [780, 860, 1.15, 2], [1820, 840, 1.15, 2], [980, 1280, 1.05, 2], [1620, 420, 1.05, 2]
    ]
  },
  {
    id: 'glacier', name: 'Glacier Ridge (Frozen Front)', seed: 83, hillN: 26, hillH: 1.46, ice: true,
    blurb: 'Snow ridges, dark slate cliffs, and frozen lakes. Blast craters read hard against the ice.',
    player: { x: 430, y: 1300 }, enemy: { x: 2170, y: 400 },
    ridges: [
      [980, 240, 1180, 520, 82], [1620, 1180, 1420, 1460, 82],
      [640, 860, 1020, 1080, 68], [1960, 840, 1580, 620, 68],
      [1180, 700, 1420, 980, 58]
    ],
    spots: [
      [320, 1340, 1.3, 0], [480, 1480, 1.15, 0], [250, 1160, 1.0, 0], [560, 1280, 1.3, 0],
      [2280, 360, 1.3, 1], [2120, 220, 1.15, 1], [2350, 540, 1.0, 1], [2040, 420, 1.3, 1],
      [1300, 850, 1.7, 2], [1080, 640, 1.35, 2], [1520, 1060, 1.35, 2], [1300, 400, 1.2, 2],
      [1300, 1300, 1.2, 2], [820, 860, 1.1, 2], [1780, 840, 1.1, 2], [940, 1320, 1.0, 2], [1660, 380, 1.0, 2]
    ]
  },
  {
    id: 'heart', name: 'Metal Heart', seed: 47, hillN: 14, hillH: 0.6, plateau: true,
    blurb: 'Poor home deposits and a rich metal heart on the central plateau.',
    player: { x: 430, y: 1300 }, enemy: { x: 2170, y: 400 }, ridges: [],
    spots: [
      [310, 1360, 1.05, 0], [490, 1490, 0.95, 0], [250, 1180, 0.85, 0], [570, 1300, 1.05, 0],
      [2290, 340, 1.05, 1], [2110, 210, 0.95, 1], [2350, 520, 0.85, 1], [2030, 400, 1.05, 1],
      [1300, 850, 1.7, 2], [1130, 720, 1.55, 2], [1470, 980, 1.55, 2], [1470, 720, 1.55, 2],
      [1130, 980, 1.55, 2], [1300, 600, 1.4, 2], [1300, 1100, 1.4, 2], [760, 850, 1.1, 2], [1840, 850, 1.1, 2]
    ]
  }
];

export const MAP_PAL = {
  valley: { low: [0.18, 0.32, 0.16], mid: [0.34, 0.46, 0.22], high: [0.62, 0.58, 0.46], rock: [0.42, 0.38, 0.32], sky: 0x8fb7c8, fog: 0x9eb8a4 },
  plains: { low: [0.48, 0.42, 0.22], mid: [0.66, 0.56, 0.30], high: [0.78, 0.70, 0.48], rock: [0.52, 0.44, 0.32], sky: 0xc9d4b0, fog: 0xd5c89a },
  ridges: { low: [0.20, 0.26, 0.20], mid: [0.36, 0.40, 0.30], high: [0.58, 0.58, 0.54], rock: [0.32, 0.32, 0.30], sky: 0x8aa0a8, fog: 0x8a9890 },
  heart: { low: [0.28, 0.20, 0.16], mid: [0.46, 0.32, 0.22], high: [0.62, 0.48, 0.36], rock: [0.38, 0.30, 0.26], sky: 0xb08968, fog: 0xa87858 },
  core: { low: [0.15, 0.17, 0.19], mid: [0.30, 0.32, 0.35], high: [0.46, 0.47, 0.48], rock: [0.28, 0.29, 0.31], sky: 0x2a1812, fog: 0x3a241c },
  glacier: { low: [0.74, 0.82, 0.88], mid: [0.88, 0.92, 0.95], high: [0.96, 0.98, 1.0], rock: [0.18, 0.24, 0.34], sky: 0xb7d4e6, fog: 0xc5d8e6 }
};

export const DIFFS = [
  { name: 'SKIRMISH', inc: 0.78, react: 1.4, squad: 4, growth: 0.5, cap: 10, firstAt: 150, interval: 160, intervalMin: 100, airAt: 420, artyAt: 380, dgun: false },
  { name: 'WAR', inc: 0.9, react: 1, squad: 5, growth: 0.55, cap: 12, firstAt: 110, interval: 130, intervalMin: 85, airAt: 260, artyAt: 300, dgun: true },
  { name: 'ANNIHILATION', inc: 1.25, react: 0.78, squad: 6, growth: 0.75, cap: 14, firstAt: 80, interval: 110, intervalMin: 70, airAt: 160, artyAt: 200, dgun: true }
];

export const TEAM = [
  { hull: 0x8eb4cc, dark: 0x2e4a60, trim: 0x6ef4ff, accent: 0xe4fbff, glow: 0xc8fdff },
  { hull: 0x2a2422, dark: 0x14100e, trim: 0xff2e28, accent: 0xe23a30, glow: 0xff4a38 }
];

export function unitInfoText(type) {
  const d = UDEF[type];
  const w = d.weapon;
  const parts = [d.role, d.m + 'm · ' + d.e + 'e · ' + d.bt + 's', 'HP ' + d.hp];
  if (w) parts.push((w.minRange ? 'RNG ' + w.minRange + '–' + w.range : 'RNG ' + w.range) + ' · DPS ' + Math.round(w.dmg / w.rate));
  if (d.builder) parts.push('build ×' + d.builder.toFixed(1));
  parts.push('SPD ' + d.speed + (d.fly ? ' · flies' : ''));
  return parts.join(' · ');
}

export function mapFairness(m) {
  const home = [0, 0];
  let cont = 0, contN = 0;
  m.spots.forEach((s) => {
    const y = 2.4 * s[2];
    if (s[3] === 2) { cont += y; contN++; }
    else home[s[3]] += y;
  });
  return { homeP: home[0], homeE: home[1], contested: cont, contestedN: contN };
}
