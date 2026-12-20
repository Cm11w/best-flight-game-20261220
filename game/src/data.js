// FIRELINE data: the named world the engine actually simulates.
// 96 named fire sectors, 18 named scoop lakes, 12 named villages,
// 12 hangar upgrades. Every count in the title is counted from here.

export const WORLD = { width: 9200, height: 6600, name: "Cinder Valley" };
export const RUNWAY = { x: 4600, y: 5900, heading: 0, length: 1500, width: 90, name: "Ember Field" };

// Deterministic RNG (mulberry32): same seed, same valley, same frame.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashNoise(x, y, seed = 7) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const LAKE_NAMES = [
  "Mirror Lake", "Kettle Pond", "Longwater", "Heronmere", "Bluebucket",
  "Stillwater", "Trout Eye", "Coldmirror", "Pale Lagoon", "Widow's Wash",
  "Gravelpit Lake", "Mooncup", "Siltwater", "Fern Hollow Pond", "Deepbucket",
  "Glassmere", "Rainbarrel Lake", "Lastlight Pond",
];
const VILLAGE_NAMES = [
  "Pine Hollow", "Ashford", "Millbrook", "Cinderford", "Hazelwick",
  "Stonebridge", "Emberton", "Foxglove", "Barrowfield", "Lowmarsh",
  "Kestrel End", "Tarnwick",
];
// 24 x 4 = 96 named fire sectors, each a real simulated cell.
const FIRE_HEADS = [
  "Pine", "Cinder", "Ash", "Ember", "Smoke", "Char", "Briar", "Hazel",
  "Fox", "Kestrel", "Stone", "Mill", "Fern", "Gorse", "Tarn", "Barrow",
  "Heron", "Widow", "Glass", "Silt", "Moon", "Rain", "Cold", "Last",
];
const FIRE_TAILS = ["Hollow Fire", "Ridge Fire", "Combe Fire", "Shaw Fire"];

export function buildLakes(rng) {
  return LAKE_NAMES.map((name, i) => {
    const col = i % 6, row = Math.floor(i / 6);
    return {
      id: i, name,
      x: 800 + col * 1520 + (rng() - 0.5) * 620,
      y: 850 + row * 2050 + (rng() - 0.5) * 700,
      rx: 430 + rng() * 380, ry: 260 + rng() * 240,
      angle: rng() * Math.PI,
    };
  });
}
export function buildVillages(rng) {
  return VILLAGE_NAMES.map((name, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    return {
      id: i, name, hp: 100, saved: true, houses: 9 + Math.floor(rng() * 8),
      x: 1250 + col * 2250 + (rng() - 0.5) * 800,
      y: 1150 + row * 2150 + (rng() - 0.5) * 750,
      seed: Math.floor(rng() * 1e9),
    };
  });
}
export function buildFireSectors(rng) {
  const sectors = [];
  let id = 0;
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 12; col++) {
      const name = FIRE_HEADS[(row * 12 + col) % 24] + " " + FIRE_TAILS[Math.floor((row * 12 + col) / 24)];
      sectors.push({
        id: id++, name,
        x: 480 + col * 740 + (rng() - 0.5) * 420,
        y: 480 + row * 760 + (rng() - 0.5) * 420,
        radius: 150 + rng() * 130,
        intensity: 0, // 0 unburned, 0..1 burning, -1 soaked out
        state: "unburned", wet: 0, seed: Math.floor(rng() * 1e9),
      });
    }
  }
  return sectors;
}

// 12 hangar upgrades. Each one is read by engine, render or HUD code:
// stat fields feed derivedStats(), flags gate real HUD/render features.
export const UPGRADES = [
  { id: "bigtank", name: "Long Tank", cost: 900, blurb: "+45% water capacity", tankMul: 1.45 },
  { id: "fastscoop", name: "Wide Scoops", cost: 700, blurb: "Scoop fills 70% faster", scoopMul: 1.7 },
  { id: "foam", name: "Foam Mix", cost: 1100, blurb: "Drops hit 45% harder, soak longer", foamMul: 1.45 },
  { id: "thermal", name: "Thermal Camera", cost: 800, blurb: "Fire markers + names through smoke", thermal: true },
  { id: "engine", name: "Hot Turboprops", cost: 1200, blurb: "+18% thrust, climbs heavy", thrustMul: 1.18 },
  { id: "wing", name: "Long Wing", cost: 1000, blurb: "Stall speed down 12%", stallMul: 0.88 },
  { id: "hull", name: "Heat Shielding", cost: 750, blurb: "Smoke and heat damage halved", heatMul: 0.5 },
  { id: "fuel", name: "Ferry Tanks", cost: 650, blurb: "+60% fuel", fuelMul: 1.6 },
  { id: "sight", name: "Drop Sight", cost: 950, blurb: "Shows where the water will land", sight: true },
  { id: "radio", name: "Village Radio", cost: 600, blurb: "Villages call out exact danger", radio: true },
  { id: "props", name: "Feather Props", cost: 850, blurb: "Less drag heavy, faster cruise", dragMul: 0.72 },
  { id: "gear", name: "Rough Gear", cost: 700, blurb: "Forgiving landings, wider limits", gearMul: 1.6 },
];

export const GRADES = ["SOAKED", "DAMPED", "MISSED"];
export const CONTROLS = [
  ["W / S or ↑ / ↓", "pitch nose up / down"],
  ["A / D or ← / →", "bank and turn"],
  ["Shift / Ctrl", "throttle up / down"],
  ["SPACE or click", "DROP the tank"],
  ["F (hold, low)", "scoop: skim a lake to fill"],
  ["G", "landing gear"],
  ["Mouse", "steer toward pointer"],
  ["P / Esc", "pause"],
  ["R", "restart sortie"],
  ["M", "mute"],
];
