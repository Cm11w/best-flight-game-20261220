// FIRELINE HUD and screens: instruments, giant tank gauge, minimap,
// order banner, title with hangar, pause and the end-of-sortie breakdown.
import { WORLD, RUNWAY, UPGRADES, CONTROLS } from "./data.js";
import { weightKg, stallSpeed, burningFires, dist } from "./engine.js";
import { label } from "./render.js";

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = "rgba(12,20,28," + alpha + ")";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 1.5; ctx.stroke();
}
const knots = (ms) => Math.round(ms * 1.944);
const feet = (m) => Math.round(m * 3.281);
export function headingDeg(g) {
  return Math.round(((g.plane.heading * 180 / Math.PI) % 360 + 360) % 360);
}

function drawInstruments(ctx, g) {
  const p = g.plane;
  panel(ctx, 18, 118, 168, 196);
  const rows = [
    ["ALT", feet(p.alt) + " ft", p.alt < 60 ? "#ffb03a" : "#ffffff"],
    ["SPD", knots(p.speed) + " kt", p.stalled ? "#ff6040" : "#ffffff"],
    ["HDG", String(headingDeg(g)).padStart(3, "0") + "°", "#ffffff"],
    ["V/S", (p.vspeed >= 0 ? "+" : "") + Math.round(p.vspeed * 197) + " fpm",
      p.vspeed < -6 ? "#ff6040" : "#bfe8ff"],
    ["STALL", knots(stallSpeed(g)) + " kt", "#ffd9a0"],
  ];
  rows.forEach(([k, v, col], i) => {
    const y = 146 + i * 36;
    label(ctx, 36, y, k, "#9fc6dd", 14, "left");
    label(ctx, 172, y, v, col, 21, "right");
  });
  // Heading tape across the top.
  panel(ctx, 440, 66, 400, 40, 0.5);
  const hdg = headingDeg(g);
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const x = 640 + d * 3.1;
    const card = [[0, "N"], [90, "E"], [180, "S"], [270, "W"]].find(([c]) => Math.abs(((deg - c + 540) % 360) - 180) < 8);
    const txt = card ? card[1] : String(Math.round(deg / 10));
    label(ctx, x, 86, txt, d === 0 ? "#ffd23e" : "#cfe6f2", d % 45 === 0 ? 17 : 13);
  }
  ctx.fillStyle = "#ffd23e";
  ctx.beginPath(); ctx.moveTo(632, 66); ctx.lineTo(648, 66); ctx.lineTo(640, 78); ctx.closePath(); ctx.fill();
}

function drawTankGauge(ctx, g) {
  const p = g.plane;
  const fill = Math.min(1, p.tank / g.stats.tankCap);
  panel(ctx, 18, 556, 300, 226, 0.68);
  label(ctx, 38, 584, "TANK", "#9fc6dd", 17, "left");
  label(ctx, 298, 584, Math.round(p.tank * 6000) + " L", "#ffffff", 24, "right");
  // The giant water bar: blue when full, the whole decision in one gauge.
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath(); ctx.roundRect(36, 602, 264, 52, 10); ctx.fill();
  if (fill > 0.005) {
    const grad = ctx.createLinearGradient(36, 0, 300, 0);
    grad.addColorStop(0, "#1b7fc2"); grad.addColorStop(1, "#54d8ff");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.roundRect(36, 602, Math.max(14, 264 * fill), 52, 10); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fillRect(36, 602, Math.max(14, 264 * fill), 7);
  }
  label(ctx, 168, 628, Math.round(fill * 100) + "%", "#ffffff", 30);
  label(ctx, 38, 682, "WEIGHT", "#9fc6dd", 15, "left");
  label(ctx, 298, 682, Math.round(weightKg(g)).toLocaleString("en-US") + " kg",
    fill > 0.8 ? "#ffb03a" : "#ffffff", 22, "right");
  label(ctx, 38, 714, fill > 0.8 ? "HEAVY — stall " + knots(stallSpeed(g)) + " kt, climb weak"
    : fill > 0.25 ? "Loaded — lead the wind" : "Light — scoop a lake (F low)",
    fill > 0.8 ? "#ffb03a" : "#bfe8ff", 15, "left");
  label(ctx, 38, 746, "THR " + Math.round(p.throttle * 100) + "%", "#9fc6dd", 14, "left");
  ctx.fillStyle = "rgba(255,255,255,0.16)"; ctx.fillRect(104, 740, 120, 11);
  ctx.fillStyle = "#ffd23e"; ctx.fillRect(104, 740, 120 * p.throttle, 11);
  label(ctx, 298, 746, p.gear ? "GEAR DOWN" : "GEAR UP", p.gear ? "#7dff9a" : "#8fa8b8", 14, "right");
}

function drawStatus(ctx, g) {
  const p = g.plane;
  panel(ctx, 962, 556, 300, 226, 0.68);
  const bars = [
    ["FUEL", p.fuel / g.stats.fuelCap, p.fuel < 18 ? "#ff6040" : "#ffd23e", Math.round(p.fuel) + ""],
    ["HULL", p.hull / 100, p.hull < 40 ? "#ff6040" : "#7dff9a", Math.round(p.hull) + ""],
  ];
  bars.forEach(([k, frac, col, val], i) => {
    const y = 592 + i * 52;
    label(ctx, 982, y, k, "#9fc6dd", 16, "left");
    label(ctx, 1242, y, val, "#ffffff", 20, "right");
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath(); ctx.roundRect(982, y + 16, 260, 18, 6); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(982, y + 16, Math.max(8, 260 * Math.max(0, frac)), 18, 6); ctx.fill();
  });
  const windDeg = Math.round(((g.wind.dir * 180 / Math.PI) % 360 + 360) % 360);
  label(ctx, 982, 714, "WIND", "#9fc6dd", 15, "left");
  label(ctx, 1242, 714, String(windDeg).padStart(3, "0") + "° / " + Math.round(g.wind.speed * 1.944) + " kt",
    "#ffffff", 20, "right");
  label(ctx, 982, 748, "FIRES " + burningFires(g).length + " burning · " + g.firesOut + " out",
    "#ffb03a", 16, "left");
  // Score block top right.
  panel(ctx, 1006, 118, 256, 104, 0.6);
  label(ctx, 1026, 144, "SCORE", "#9fc6dd", 14, "left");
  label(ctx, 1242, 144, g.score.toLocaleString("en-US"), "#ffffff", 26, "right");
  label(ctx, 1026, 178, "CREDITS", "#9fc6dd", 14, "left");
  label(ctx, 1242, 178, "◉ " + g.credits.toLocaleString("en-US"), "#ffd23e", 21, "right");
  label(ctx, 1026, 206, "VILLAGES " + g.villages.filter((v) => v.saved).length + "/12 safe",
    "#bfe8ff", 15, "left");
}

function drawMinimap(ctx, g) {
  const x = 1046, y = 272, w = 216, h = 156;
  panel(ctx, x - 8, y - 30, w + 16, h + 40, 0.62);
  label(ctx, x, y - 14, "CINDER VALLEY", "#9fc6dd", 13, "left");
  ctx.fillStyle = "#33503a"; ctx.fillRect(x, y, w, h);
  const mx = (wx) => x + (wx / WORLD.width) * w;
  const my = (wy) => y + Math.max(0, Math.min(1, wy / WORLD.height)) * h;
  for (const lake of g.lakes) {
    ctx.fillStyle = "#2e9be6";
    ctx.beginPath(); ctx.ellipse(mx(lake.x), my(lake.y), 7, 4.5, lake.angle, 0, 7); ctx.fill();
  }
  ctx.fillStyle = "#e8e4d4";
  ctx.fillRect(mx(RUNWAY.x) - 2, my(RUNWAY.y) - 9, 4, 18);
  for (const v of g.villages) {
    ctx.fillStyle = v.saved ? (v.hp < 100 ? "#ffb03a" : "#ffffff") : "#55504a";
    ctx.fillRect(mx(v.x) - 3, my(v.y) - 3, 6, 6);
  }
  for (const f of g.fires) {
    if (f.state !== "burning") continue;
    ctx.fillStyle = "rgba(255,110,30," + (0.55 + f.intensity * 0.45) + ")";
    ctx.beginPath(); ctx.arc(mx(f.x), my(f.y), 2.6 + f.intensity * 3.4, 0, 7); ctx.fill();
  }
  if (g.objective) {
    ctx.strokeStyle = "#ffd23e"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx(g.objective.x), my(g.objective.y), 9 + Math.sin(g.time * 4) * 2, 0, 7); ctx.stroke();
  }
  const p = g.plane;
  ctx.save(); ctx.translate(mx(p.x), my(p.y)); ctx.rotate(p.heading);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill(); ctx.restore();
}

export function drawHud(ctx, g) {
  // Order banner: the one decision, shouted.
  panel(ctx, 290, 14, 700, 46, 0.66);
  label(ctx, 640, 37, g.banner || "FIRELINE", "#ffd23e", 27);
  if (g.bannerSub) label(ctx, 640, 128, g.bannerSub, "#eaf6ff", 16);
  drawInstruments(ctx, g);
  drawTankGauge(ctx, g);
  drawStatus(ctx, g);
  drawMinimap(ctx, g);
  if (g.plane.stalled) {
    const blink = Math.sin(g.time * 10) > -0.2;
    if (blink) label(ctx, 640, 210, "⚠ STALL — nose down, add throttle", "#ff6040", 30);
  } else if (g.plane.scooping) {
    label(ctx, 640, 210, "SCOOPING… feel her get heavy", "#54d8ff", 27);
  } else if (g.plane.alt < 45 && g.objective && g.objective.kind === "fire") {
    label(ctx, 640, 210, "LOW — heat is cooking the hull", "#ffb03a", 24);
  }
  if (g.messageT > 0 && g.message) label(ctx, 640, 250, g.message, "#ffffff", 21);
  if (g.gradeFlash) {
    const col = g.gradeFlash.text === "SOAKED" ? "#54d8ff"
      : g.gradeFlash.text === "DAMPED" ? "#ffd23e" : "#ff8060";
    label(ctx, 640, 316, g.gradeFlash.text, col, 64);
    label(ctx, 640, 362, g.gradeFlash.sub, "#ffffff", 22);
  }
  label(ctx, 640, 786, "SPACE drop · F scoop low over a lake · G gear · P pause",
    "rgba(255,255,255,0.75)", 14);
}

function button(ctx, ui, x, y, w, h, text, action, hot = false) {
  ctx.fillStyle = hot ? "#c23b2a" : "rgba(16,28,38,0.85)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = hot ? "#ffd23e" : "rgba(255,255,255,0.4)"; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, x + w / 2, y + h / 2, text, "#ffffff", 21);
  ui.buttons.push({ x, y, w, h, action });
}

export function drawTitle(ctx, g, ui) {
  ctx.fillStyle = "rgba(8,16,24,0.42)"; ctx.fillRect(0, 0, 1280, 800);
  label(ctx, 640, 92, "FIRELINE", "#ffd23e", 96);
  label(ctx, 640, 158, "scoop the lake, drown the fire", "#ffffff", 31);
  label(ctx, 640, 196, "96 fires · 18 lakes · 12 villages — one heavy water-bomber",
    "#bfe8ff", 21);
  panel(ctx, 66, 238, 520, 330, 0.72);
  label(ctx, 92, 268, "THE JOB", "#ffd23e", 19, "left");
  const lines = [
    "Skim a lake low with F and the tank fills —",
    "and the aircraft gets heavy: stall speed climbs,",
    "drag rises, the climb dies. Carry that weight to",
    "the fire line and DROP with SPACE. The pattern",
    "spreads with altitude and speed, the wind shoves",
    "it sideways, so lead the target. Fires creep",
    "downwind toward 12 villages. Save the valley,",
    "then grease her onto Ember Field.",
  ];
  lines.forEach((ln, i) => label(ctx, 92, 300 + i * 27, ln, "#eaf6ff", 18, "left"));
  label(ctx, 92, 532, ui.best ? "Personal best: " + ui.best.toLocaleString("en-US") : "No sortie flown yet",
    "#ffd23e", 17, "left");
  panel(ctx, 624, 238, 590, 330, 0.72);
  label(ctx, 650, 268, "CONTROLS", "#ffd23e", 19, "left");
  CONTROLS.slice(0, 8).forEach(([k, v], i) => {
    label(ctx, 650, 300 + i * 30, k, "#ffffff", 17, "left");
    label(ctx, 1188, 300 + i * 30, v, "#bfe8ff", 17, "right");
  });
  label(ctx, 650, 544, "Hangar: press H or click — 12 upgrades, all real", "#ffd23e", 17, "left");
  button(ctx, ui, 440, 606, 400, 66, "▶  FLY THE FIRELINE", "start", true);
  button(ctx, ui, 866, 606, 220, 66, "HANGAR (H)", "hangar");
  label(ctx, 640, 716, "Enter to fly · every lake you scoop makes you heavy, every drop sets you free",
    "rgba(255,255,255,0.85)", 16);
}

export function drawHangar(ctx, g, ui) {
  ctx.fillStyle = "rgba(8,16,24,0.78)"; ctx.fillRect(0, 0, 1280, 800);
  label(ctx, 640, 64, "HANGAR", "#ffd23e", 52);
  label(ctx, 640, 108, "Credits ◉ " + g.credits.toLocaleString("en-US") +
    " — earned by putting fires out. Click to fit, every upgrade changes the aircraft.",
    "#eaf6ff", 18);
  UPGRADES.forEach((u, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 70 + col * 398, y = 146 + row * 128, w = 372, h = 108;
    const owned = g.owned.includes(u.id);
    const afford = g.credits >= u.cost;
    panel(ctx, x, y, w, h, owned ? 0.5 : 0.78);
    if (owned) { ctx.strokeStyle = "#7dff9a"; ctx.lineWidth = 2.5; ctx.strokeRect(x, y, w, h); }
    label(ctx, x + 20, y + 30, u.name, owned ? "#7dff9a" : "#ffffff", 22, "left");
    label(ctx, x + w - 20, y + 30, owned ? "FITTED" : "◉ " + u.cost,
      owned ? "#7dff9a" : afford ? "#ffd23e" : "#8fa8b8", 19, "right");
    label(ctx, x + 20, y + 66, u.blurb, "#bfe8ff", 16, "left");
    if (!owned) ui.buttons.push({ x, y, w, h, action: "buy:" + u.id });
  });
  button(ctx, ui, 490, 686, 300, 58, "BACK (H)", "hangar", true);
}

export function drawEnd(ctx, g, ui) {
  ctx.fillStyle = "rgba(8,16,24,0.55)"; ctx.fillRect(0, 0, 1280, 800);
  const o = g.over || { title: "SORTIE OVER", detail: "", saved: 0, landing: "—" };
  label(ctx, 640, 110, o.title, "#ffd23e", 64);
  label(ctx, 640, 162, o.detail, "#ffffff", 23);
  panel(ctx, 390, 204, 500, 372, 0.78);
  const rows = [
    ["Fires put out", g.firesOut + " / 96"],
    ["Villages safe", o.saved + " / 12"],
    ["Drops SOAKED / DAMPED / MISSED", g.soaked + " / " + g.damped + " / " + g.missed],
    ["Full scoops", String(g.scoops)],
    ["Landing", o.landing],
    ["Hull remaining", Math.round(g.plane.hull) + "%"],
    ["Sortie time", Math.floor(g.time / 60) + ":" + String(Math.floor(g.time % 60)).padStart(2, "0")],
    ["Credits earned", "◉ " + (g.creditsEarned || 0).toLocaleString("en-US")],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, 424, 244 + i * 40, k, "#bfe8ff", 18, "left");
    label(ctx, 856, 244 + i * 40, v, "#ffffff", 20, "right");
  });
  label(ctx, 640, 624, "SCORE  " + g.score.toLocaleString("en-US") +
    (ui.best && g.score >= ui.best ? "   ★ personal best" : ui.best ? "   best " + ui.best.toLocaleString("en-US") : ""),
    "#ffd23e", 34);
  button(ctx, ui, 330, 664, 290, 60, "FLY AGAIN (R)", "restart", true);
  button(ctx, ui, 660, 664, 290, 60, "HANGAR (H)", "hangar");
}

export function drawPause(ctx, g, ui) {
  ctx.fillStyle = "rgba(8,16,24,0.6)"; ctx.fillRect(0, 0, 1280, 800);
  label(ctx, 640, 300, "PAUSED", "#ffd23e", 64);
  label(ctx, 640, 356, "The fire does not wait in real life. Here, it does.", "#ffffff", 20);
  button(ctx, ui, 490, 410, 300, 60, "RESUME (P)", "resume", true);
  button(ctx, ui, 490, 492, 300, 60, "RESTART (R)", "restart");
}
export { dist };
