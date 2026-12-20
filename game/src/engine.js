// FIRELINE engine: flight model, scoop/drop physics, fire spread,
// village danger, scoring and landing grades. Pure simulation, no DOM,
// so the same code runs in the browser and in the Node test script.
import { WORLD, RUNWAY, UPGRADES, makeRng, buildLakes, buildVillages, buildFireSectors } from "./data.js";

export const EMPTY_KG = 11500, WATER_KG = 6000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export function angleDelta(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Every upgrade folds into one stats object the sim reads each step.
export function derivedStats(owned) {
  const s = {
    tankCap: 1, scoopRate: 0.16, foam: 1, thrust: 1, stallMul: 1,
    heatMul: 1, fuelCap: 130, dragMul: 1, gearMul: 1,
    thermal: false, sight: false, radio: false,
  };
  for (const u of UPGRADES) {
    if (!owned.includes(u.id)) continue;
    if (u.tankMul) s.tankCap *= u.tankMul;
    if (u.scoopMul) s.scoopRate *= u.scoopMul;
    if (u.foamMul) s.foam *= u.foamMul;
    if (u.thrustMul) s.thrust *= u.thrustMul;
    if (u.stallMul) s.stallMul *= u.stallMul;
    if (u.heatMul) s.heatMul *= u.heatMul;
    if (u.fuelMul) s.fuelCap *= u.fuelMul;
    if (u.dragMul) s.dragMul *= u.dragMul;
    if (u.gearMul) s.gearMul *= u.gearMul;
    if (u.thermal) s.thermal = true;
    if (u.sight) s.sight = true;
    if (u.radio) s.radio = true;
  }
  return s;
}

export function createGame(seed = 1, owned = []) {
  const rng = makeRng(seed * 7919 + 13);
  const lakes = buildLakes(rng);
  const villages = buildVillages(rng);
  const fires = buildFireSectors(rng);
  // Ignite a first wave: sectors nearest to (but not on) villages, so the
  // opening decision is already "which village do I cover first?".
  const ignite = [...fires].sort((a, b) => nearestVillageDist(a, villages) - nearestVillageDist(b, villages));
  let lit = 0;
  for (const f of ignite) {
    if (lit >= 14) break;
    if (nearestVillageDist(f, villages) < 420) continue;
    f.state = "burning"; f.intensity = 0.45 + rng() * 0.4; lit++;
  }
  const stats = derivedStats(owned);
  return {
    seed, rng, time: 0, mode: "title", owned: [...owned], stats,
    lakes, villages, fires,
    wind: { dir: rng() * Math.PI * 2, speed: 6 + rng() * 7, leg: 0 },
    plane: {
      // Airborne over the south end of Ember Field, inside the world:
      // the old +2600 start sat 1,900 m past the southern edge and the
      // first step teleported the aircraft to the clamp boundary.
      x: RUNWAY.x, y: RUNWAY.y + 560, alt: 320, heading: 0, speed: 62,
      throttle: 0.72, pitch: 0, bank: 0, tank: 0, fuel: stats.fuelCap,
      hull: 100, gear: false, vspeed: 0, scooping: false, stalled: false,
    },
    score: 0, credits: 0, creditsEarned: 0, drops: 0, soaked: 0, damped: 0, missed: 0,
    scoops: 0, bestScoop: "", firesOut: 0, villagesLost: 0,
    banner: "", bannerSub: "", gradeFlash: null, particles: [],
    objective: null, over: null, spreadTimer: 0, message: "", messageT: 0,
  };
}
function nearestVillageDist(f, villages) {
  return Math.min(...villages.map((v) => dist(f.x, f.y, v.x, v.y)));
}
export const weightKg = (g) => EMPTY_KG + g.plane.tank * WATER_KG;
export function stallSpeed(g) {
  return 34 * Math.sqrt(weightKg(g) / EMPTY_KG) * g.stats.stallMul;
}
export const burningFires = (g) => g.fires.filter((f) => f.state === "burning");

// The objective the banner shouts: empty tank -> nearest lake; full tank ->
// the fire threatening a village most; no fires / low fuel -> the runway.
export function pickObjective(g) {
  const p = g.plane;
  const burning = burningFires(g);
  if (burning.length === 0 || p.fuel < 12) {
    return { kind: "runway", name: RUNWAY.name, x: RUNWAY.x, y: RUNWAY.y };
  }
  if (p.tank < 0.25) {
    const lake = [...g.lakes].sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))[0];
    return { kind: "lake", name: lake.name, x: lake.x, y: lake.y, lake };
  }
  const threat = (f) => f.intensity * 2 - nearestVillageDist(f, g.villages) / 2600 - dist(p.x, p.y, f.x, f.y) / 9000;
  const fire = [...burning].sort((a, b) => threat(b) - threat(a))[0];
  return { kind: "fire", name: fire.name, x: fire.x, y: fire.y, fire };
}

export function overLake(g) {
  const p = g.plane;
  return g.lakes.find((l) => {
    const dx = p.x - l.x, dy = p.y - l.y;
    const c = Math.cos(-l.angle), s = Math.sin(-l.angle);
    const ex = (dx * c - dy * s) / l.rx, ey = (dx * s + dy * c) / l.ry;
    return ex * ex + ey * ey < 1;
  }) || null;
}

// Where the water will actually land if dropped now: fall time from
// altitude, carried by airspeed, pushed sideways by the wind. The drop
// pattern grows with altitude and speed, so height trades accuracy
// for coverage and density (litres per square metre) falls.
export function dropPattern(g) {
  const p = g.plane;
  const fall = Math.sqrt(Math.max(p.alt, 4) / 4.9);
  const cx = p.x + Math.sin(p.heading) * p.speed * fall * 0.82 + Math.sin(g.wind.dir) * g.wind.speed * fall;
  const cy = p.y - Math.cos(p.heading) * p.speed * fall * 0.82 - Math.cos(g.wind.dir) * g.wind.speed * fall;
  const length = 120 + p.speed * 2.6 + p.alt * 0.55;
  const width = 46 + p.alt * 0.42;
  const density = (p.tank * WATER_KG * g.stats.foam) / (length * width) * 100;
  return { cx, cy, length, width, heading: p.heading, density, fall };
}

export function dropWater(g) {
  const p = g.plane;
  if (p.tank < 0.05 || g.mode !== "flying") return null;
  const pat = dropPattern(g);
  const amount = p.tank;
  p.tank = 0; g.drops++;
  let extinguished = 0, hurt = 0;
  for (const f of g.fires) {
    if (f.state !== "burning") continue;
    // Distance in pattern space: along-track and across-track.
    const dx = f.x - pat.cx, dy = f.y - pat.cy;
    const along = dx * Math.sin(pat.heading) - dy * Math.cos(pat.heading);
    const across = dx * Math.cos(pat.heading) + dy * Math.sin(pat.heading);
    const q = (along / (pat.length / 2 + f.radius * 0.5)) ** 2 + (across / (pat.width / 2 + f.radius * 0.5)) ** 2;
    if (q > 1) continue;
    const hit = pat.density * (1 - q * 0.55);
    f.intensity -= hit * 0.16;
    f.wet = Math.min(1, f.wet + hit * 0.2);
    hurt++;
    if (f.intensity <= 0.02) {
      f.state = "out"; f.intensity = 0; extinguished++; g.firesOut++;
      g.score += 400; g.credits += 260; g.creditsEarned += 260;
    } else {
      g.score += Math.round(hit * 22);
    }
  }
  let grade = "MISSED";
  if (extinguished >= 2 || (extinguished === 1 && pat.density > 2.2)) grade = "SOAKED";
  else if (hurt > 0) grade = "DAMPED";
  if (grade === "SOAKED") { g.soaked++; g.score += 600; g.credits += 300; g.creditsEarned += 300; }
  if (grade === "DAMPED") { g.damped++; g.score += 150; }
  if (grade === "MISSED") g.missed++;
  g.gradeFlash = { text: grade, sub: extinguished ? extinguished + " fire" + (extinguished > 1 ? "s" : "") + " out" : hurt ? "fire knocked down" : "water wasted", t: 2.6 };
  spawnDropParticles(g, pat, amount);
  g.wind.leg++;
  g.wind.dir += (g.rng() - 0.5) * 0.9; // wind shifts per leg
  g.wind.speed = clamp(g.wind.speed + (g.rng() - 0.5) * 3, 3, 16);
  return { grade, extinguished, hurt, pattern: pat };
}

function spawnDropParticles(g, pat, amount) {
  const n = Math.round(90 * amount) + 30;
  for (let i = 0; i < n; i++) {
    const t = g.rng();
    g.particles.push({
      kind: "water", t: 0, life: pat.fall * (0.75 + g.rng() * 0.4),
      x: g.plane.x + Math.sin(g.plane.heading) * t * pat.length * 0.5 + (g.rng() - 0.5) * pat.width,
      y: g.plane.y - Math.cos(g.plane.heading) * t * pat.length * 0.5 + (g.rng() - 0.5) * pat.width,
      alt: g.plane.alt * (1 - t * 0.55), vx: Math.sin(g.wind.dir) * g.wind.speed,
      vy: -Math.cos(g.wind.dir) * g.wind.speed, size: 5 + g.rng() * 9,
    });
  }
}
export function spawnSteam(g, x, y, n = 26) {
  for (let i = 0; i < n; i++) {
    g.particles.push({
      kind: "steam", t: 0, life: 1.6 + g.rng() * 1.6,
      x: x + (g.rng() - 0.5) * 260, y: y + (g.rng() - 0.5) * 260,
      alt: 12 + g.rng() * 50, vx: Math.sin(g.wind.dir) * g.wind.speed * 0.7,
      vy: -Math.cos(g.wind.dir) * g.wind.speed * 0.7, size: 26 + g.rng() * 44,
    });
  }
}

// Fire grows, creeps downwind into unburned sectors, and eats villages.
export function spreadFires(g, dt) {
  for (const f of g.fires) {
    if (f.state === "burning") {
      f.intensity = clamp(f.intensity + dt * 0.006 * (1 - f.wet * 0.8), 0, 1);
      f.wet = Math.max(0, f.wet - dt * 0.01);
    } else if (f.state === "out") {
      f.wet = Math.max(0, f.wet - dt * 0.004);
    }
  }
  g.spreadTimer -= dt;
  if (g.spreadTimer > 0) return;
  g.spreadTimer = 6;
  const wx = Math.sin(g.wind.dir), wy = -Math.cos(g.wind.dir);
  for (const f of burningFires(g)) {
    // Creep, not explosion: at 0.02 per fire per 6 s tick the line gains
    // roughly two sectors a minute early on, so a pilot killing a fire
    // every drop cycle can get ahead of it, while ignoring it still
    // loses villages. (0.4 lit all 96 sectors within three minutes.)
    if (f.intensity < 0.55 || g.rng() > 0.02) continue;
    let best = null, bestScore = 1e9;
    for (const n of g.fires) {
      if (n.state !== "unburned" || n.wet > 0.35) continue;
      const dx = n.x - f.x, dy = n.y - f.y, d = Math.hypot(dx, dy);
      if (d > 1150 || d < 60) continue;
      const downwind = (dx * wx + dy * wy) / d; // 1 = straight downwind
      const score = d - downwind * 700;
      if (score < bestScore) { bestScore = score; best = n; }
    }
    if (best) {
      best.state = "burning"; best.intensity = 0.3;
      g.message = "Fire jumped to " + best.name; g.messageT = 3.5;
    }
  }
  for (const v of g.villages) {
    if (!v.saved) continue;
    const danger = burningFires(g).filter((f) => dist(f.x, f.y, v.x, v.y) < 620);
    if (danger.length) {
      v.hp -= danger.reduce((s, f) => s + f.intensity, 0) * 1.5;
      if (v.hp <= 0) {
        v.hp = 0; v.saved = false; g.villagesLost++;
        g.score = Math.max(0, g.score - 1500);
        g.message = v.name + " has burned"; g.messageT = 5;
      }
    }
  }
}

export function landingGrade(g) {
  const p = g.plane;
  const onStrip = Math.abs(p.x - RUNWAY.x) < RUNWAY.width * g.stats.gearMul &&
    Math.abs(p.y - RUNWAY.y) < RUNWAY.length / 2;
  const aligned = Math.abs(angleDelta(p.heading, RUNWAY.heading)) < 0.35 ||
    Math.abs(angleDelta(p.heading, RUNWAY.heading + Math.PI)) < 0.35;
  if (!p.gear) return { grade: "BELLY LANDING", ok: false, score: 0 };
  if (!onStrip || !aligned) return { grade: overLake(g) ? "DITCHED" : "OFF-FIELD CRASH", ok: false, score: 0 };
  const sink = -p.vspeed;
  if (p.speed > 58 * g.stats.gearMul || sink > 7 * g.stats.gearMul) return { grade: "HARD ARRIVAL", ok: true, score: 200 };
  if (p.speed < 44 && sink < 2.6) return { grade: "GREASED IT", ok: true, score: 1200 };
  return { grade: "SAFE LANDING", ok: true, score: 700 };
}

function endSortie(g, title, detail) {
  const saved = g.villages.filter((v) => v.saved).length;
  // The village bonus is earned, not automatic: diving into the ground
  // in the first seconds used to bank 6,000 points for twelve villages
  // nobody defended. It pays once the sortie did the job (a fire put
  // out) or brought the aircraft home in one piece.
  if (g.firesOut > 0 || (g.landing && g.landing.ok)) g.score += saved * 500;
  g.over = { title, detail, saved, landing: g.landing ? g.landing.grade : "—" };
  g.mode = "end";
}

// input: {pitch -1..1, bank -1..1, throttleDelta, scoop bool}
export function stepGame(g, input, dt) {
  if (g.mode !== "flying") return;
  g.time += dt;
  const p = g.plane, s = g.stats;
  p.throttle = clamp(p.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  if (p.fuel <= 0) p.throttle = 0;
  p.pitch += ((input.pitch || 0) * 0.42 - p.pitch) * Math.min(1, dt * 3.2);
  p.bank += ((input.bank || 0) * 0.85 - p.bank) * Math.min(1, dt * 2.6);
  const weightRatio = weightKg(g) / EMPTY_KG;
  // Thrust vs drag: a full tank is slower, draggier and climbs worse.
  const thrust = p.throttle * 15 * s.thrust;
  const drag = (0.0038 * p.speed * p.speed + p.tank * 2.6) * s.dragMul * (1 + Math.abs(p.bank) * 0.35);
  p.speed = clamp(p.speed + (thrust - drag - p.pitch * 9.5) * dt, 12, 118);
  const stall = stallSpeed(g);
  p.stalled = p.speed < stall;
  const liftSink = p.stalled ? (stall - p.speed) * 0.55 : 0;
  p.vspeed = p.pitch * p.speed * 0.62 - (weightRatio - 1) * 3.4 - liftSink +
    (p.throttle - 0.55) * 2.2;
  if (p.stalled) p.pitch = Math.max(p.pitch - dt * 0.5, -0.35); // nose drops
  p.alt += p.vspeed * dt;
  const turn = Math.tan(p.bank) * 9.81 / Math.max(p.speed, 20);
  p.heading += turn * dt;
  // Wind pushes the airframe over the ground.
  p.x += (Math.sin(p.heading) * p.speed + Math.sin(g.wind.dir) * g.wind.speed * 0.55) * dt;
  p.y += (-Math.cos(p.heading) * p.speed - Math.cos(g.wind.dir) * g.wind.speed * 0.55) * dt;
  p.x = clamp(p.x, 120, WORLD.width - 120);
  p.y = clamp(p.y, 120, WORLD.height - 120);
  p.fuel = Math.max(0, p.fuel - dt * (0.16 + p.throttle * 0.34) * weightRatio);

  // Scooping: skim a lake low and slow-ish, scoops drag you down and back.
  const lake = overLake(g);
  p.scooping = false;
  if (input.scoop && lake && p.alt < 34 && p.alt > 2 && p.speed > stall && p.speed < 86 && !p.gear) {
    if (p.tank < s.tankCap) {
      p.tank = Math.min(s.tankCap, p.tank + s.scoopRate * dt);
      // Scoop drag: at 3.2 a scoop flown at the default 72% throttle
      // stalled exactly as the tank filled; 2.4 leaves a thin margin
      // there and full throttle is still the comfortable way.
      p.speed -= dt * 2.4; p.alt = Math.max(p.alt - dt * 1.1, 7);
      p.scooping = true;
      if (p.tank >= s.tankCap && !p.scoopCounted) {
        p.scoopCounted = true; g.scoops++;
        g.bestScoop = lake.name;
        g.message = "Tank full off " + lake.name + " — she is heavy now"; g.messageT = 3;
        g.score += 120;
      }
    }
  }
  if (p.tank < s.tankCap * 0.4) p.scoopCounted = false;

  // Heat and smoke: flying low through a fire line cooks the hull.
  if (p.alt < 130) {
    for (const f of burningFires(g)) {
      if (dist(p.x, p.y, f.x, f.y) < f.radius + 90) {
        p.hull -= dt * 3.4 * f.intensity * s.heatMul * (1 - p.alt / 160);
      }
    }
  }
  spreadFires(g, dt);
  for (const pt of g.particles) {
    pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.kind === "water") pt.alt = Math.max(0, pt.alt - dt * 46);
    else pt.alt += dt * 16;
  }
  g.particles = g.particles.filter((pt) => pt.t < pt.life);
  if (g.gradeFlash) { g.gradeFlash.t -= dt; if (g.gradeFlash.t <= 0) g.gradeFlash = null; }
  if (g.messageT > 0) g.messageT -= dt;
  g.objective = pickObjective(g);
  const o = g.objective;
  const range = Math.round(dist(p.x, p.y, o.x, o.y));
  g.banner = o.kind === "fire" ? "DROP ON " + o.name.toUpperCase() + " — " + range + " m"
    : o.kind === "lake" ? "SCOOP " + o.name.toUpperCase() + " — " + range + " m"
    : "LAND AT " + o.name.toUpperCase() + " — " + range + " m";
  g.bannerSub = o.kind === "fire" ? "lead the wind, mind the pattern"
    : o.kind === "lake" ? "skim low, hold F, full throttle as she gets heavy"
    : "gear down with G, slow and shallow";

  if (p.hull <= 0) { p.hull = 0; endSortie(g, "BURNED OUT", "Heat and smoke took the airframe."); return; }
  if (g.villages.every((v) => !v.saved)) { endSortie(g, "VALLEY LOST", "Every village burned."); return; }
  if (p.alt <= 0) {
    p.alt = 0;
    g.landing = landingGrade(g);
    g.score += g.landing.score;
    const out = burningFires(g).length === 0;
    endSortie(g, out && g.landing.ok ? "VALLEY SAVED" : g.landing.grade,
      out ? "Every fire is out." : burningFires(g).length + " fires still burning.");
  }
}

export function buyUpgrade(g, id) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || g.owned.includes(id) || g.credits < u.cost) return false;
  g.credits -= u.cost; g.owned.push(id);
  g.stats = derivedStats(g.owned);
  return true;
}
