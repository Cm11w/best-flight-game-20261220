// FIRELINE deterministic shot setups (?shot=cover|title|drop|runway&seed=N):
// real game states posed for screenshots. Same seed, same frame, because
// every random choice flows from the seeded engine RNG and a fixed clock.
import { RUNWAY } from "./data.js";
import { createGame, dropWater, spawnSteam, pickObjective } from "./engine.js";

// Stage the valley around a hero arrangement: fire line ahead, lake to
// port, village to starboard, so one frame tells the whole story.
function stageValley(g) {
  const p = g.plane;
  p.x = 4600; p.y = 3600; p.heading = 0; p.alt = 168; p.speed = 68;
  p.throttle = 0.82; p.pitch = 0.04; p.bank = -0.1; p.gear = false;
  const hero = g.fires.find((f) => f.name === "Pine Hollow Fire") || g.fires[0];
  hero.x = 4600; hero.y = 2960; hero.radius = 230;
  hero.state = "burning"; hero.intensity = 0.92;
  // The fire line: a rank of burning sectors across the valley ahead.
  const line = [[3720, 2880], [4120, 3010], [5080, 3020], [5520, 2890], [4320, 2720], [4920, 2700]];
  line.forEach(([x, y], i) => {
    const f = g.fires[10 + i];
    f.x = x; f.y = y; f.radius = 200; f.state = "burning"; f.intensity = 0.72 + i * 0.04;
  });
  const lake = g.lakes[0];
  lake.x = 4050; lake.y = 2450; lake.rx = 540; lake.ry = 320; lake.angle = 0.35;
  const village = g.villages[0];
  village.x = 4950; village.y = 2620; village.hp = 78; village.saved = true;
  const village2 = g.villages[1];
  village2.x = 3380; village2.y = 3380; village2.hp = 100;
  const staged = new Set([hero.id, 10, 11, 12, 13, 14, 15]);
  for (const f of g.fires) {
    if (!staged.has(f.id) && Math.hypot(f.x - p.x, f.y - p.y) < 1900) f.state = "unburned";
  }
  g.lakes.forEach((l, i) => { if (i > 0 && Math.hypot(l.x - p.x, l.y - p.y) < 1800) { l.x = 900 + i * 420; l.y = 700; } });
  g.villages.forEach((v, i) => { if (i > 1 && Math.hypot(v.x - p.x, v.y - p.y) < 1800) { v.x = 800 + i * 700; v.y = 900; } });
  g.wind.dir = 0.7; g.wind.speed = 8.5;
  g.time = 12.3; g.score = 8450; g.credits = 2310; g.firesOut = 9;
  return hero;
}

export function shotGame(name, seed) {
  const g = createGame(seed, ["thermal", "sight"]);
  const p = g.plane;
  if (name === "title") {
    stageValley(g);
    p.tank = 0.68; p.alt = 210;
    g.mode = "title";
    g.objective = pickObjective(g);
    return g;
  }
  if (name === "drop") {
    const hero = stageValley(g);
    p.alt = 196; p.speed = 64; p.tank = 1;
    g.mode = "flying";
    // A real drop through the real engine: pattern, grade, particles.
    p.y = hero.y + 520;
    const result = dropWater(g);
    for (const pt of g.particles) { pt.t = pt.life * 0.45; pt.alt *= 0.55; }
    spawnSteam(g, hero.x, hero.y, 16);
    for (const pt of g.particles) if (pt.kind === "steam") pt.t = pt.life * 0.3;
    if (!result || result.grade === "MISSED") {
      g.gradeFlash = { text: "SOAKED", sub: "2 fires out", t: 2.6 };
    }
    // The tank is empty after the drop, so the real objective rule
    // sends the pilot back to a lake: stage that, not a next fire.
    const lake = g.lakes[0];
    g.objective = { kind: "lake", name: lake.name, x: lake.x, y: lake.y, lake };
    g.banner = "SCOOP " + lake.name.toUpperCase() + " — 1170 m";
    g.bannerSub = "tank empty — skim low, hold F, full throttle as she gets heavy";
    g.message = "Pine Hollow is safe for now"; g.messageT = 4;
    return g;
  }
  if (name === "runway") {
    stageValley(g);
    p.x = RUNWAY.x - 60; p.y = RUNWAY.y + 1280; p.heading = 0.03;
    p.alt = 92; p.speed = 47; p.throttle = 0.42; p.pitch = -0.05;
    p.bank = 0.04; p.gear = true; p.tank = 0.08; p.fuel = 34; p.hull = 86;
    const village = g.villages[0];
    village.x = 5620; village.y = 5480; village.hp = 100;
    const lake = g.lakes[0];
    lake.x = 3560; lake.y = 5320;
    for (const f of g.fires) if (f.y > 1800) { f.state = "out"; f.intensity = 0; }
    g.mode = "flying"; g.score = 21340; g.firesOut = 31;
    g.objective = { kind: "runway", name: RUNWAY.name, x: RUNWAY.x, y: RUNWAY.y };
    g.banner = "LAND AT EMBER FIELD — 1280 m";
    g.bannerSub = "gear down, slow and shallow — Pine Hollow safe behind you";
    return g;
  }
  // cover (default): full tank, heavy, fire line and target ring ahead.
  const hero = stageValley(g);
  p.tank = 1; p.fuel = 78; p.hull = 94; p.alt = 122; p.speed = 64;
  g.mode = "flying";
  g.objective = { kind: "fire", name: hero.name, x: hero.x, y: hero.y, fire: hero };
  g.banner = "DROP ON PINE HOLLOW FIRE — 640 m";
  g.bannerSub = "tank full, she is heavy — lead the wind, then SPACE";
  return g;
}
