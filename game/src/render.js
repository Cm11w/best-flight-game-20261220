// FIRELINE render: chase-view 2.5D projection of the valley.
// Sky, ridge, terrain patches, lakes, villages, fire line, smoke,
// target ring, water pattern and the water-bomber herself.
import { RUNWAY, hashNoise } from "./data.js";
import { dist, dropPattern } from "./engine.js";

export const VIEW = { w: 1280, h: 800, cx: 640, focal: 960 };

export function makeProjector(g) {
  const p = g.plane;
  const horizon = 296 + p.pitch * 320;
  const camAlt = p.alt + 58;
  const sh = Math.sin(p.heading), ch = Math.cos(p.heading);
  const roll = -p.bank * 0.32;
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return function project(x, y, alt = 0) {
    const dx = x - p.x, dy = y - p.y;
    const fwd = dx * sh - dy * ch;
    const right = dx * ch + dy * sh;
    const depth = Math.max(fwd + 150, 40);
    const scale = VIEW.focal / depth;
    let sx = VIEW.cx + right * scale;
    let sy = horizon + (camAlt - alt) * scale * 0.92;
    const ox = sx - VIEW.cx, oy = sy - 400;
    sx = VIEW.cx + ox * cr - oy * sr;
    sy = 400 + ox * sr + oy * cr;
    return { x: sx, y: sy, depth, scale, fwd };
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
const TERRAIN = ["#5d7a3a", "#6d8a42", "#7d9448", "#8a9a4e", "#4c6b34", "#97a355", "#a8a05c", "#5f7f45"];

function drawSky(ctx, g) {
  const grad = ctx.createLinearGradient(0, 0, 0, 520);
  grad.addColorStop(0, "#2e5f8a"); grad.addColorStop(0.45, "#7fb0c9");
  grad.addColorStop(0.78, "#e8c48f"); grad.addColorStop(1, "#f4a95c");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Low sun, fixed in the west of the valley.
  const sunA = Math.atan2(Math.sin(-1.9 - g.plane.heading), Math.cos(-1.9 - g.plane.heading));
  const sx = VIEW.cx + sunA * 620, sy = 250 + g.plane.pitch * 300;
  const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 300);
  glow.addColorStop(0, "rgba(255,236,190,0.95)"); glow.addColorStop(0.18, "rgba(255,205,130,0.55)");
  glow.addColorStop(1, "rgba(255,190,110,0)");
  ctx.fillStyle = glow; ctx.fillRect(sx - 300, sy - 300, 600, 600);
  ctx.fillStyle = "#fff3d0"; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fill();
  // Ridge silhouette that parallaxes with heading.
  for (const [base, amp, col, off] of [[352, 66, "#5a6e7d", 0], [392, 44, "#43586a", 40]]) {
    ctx.beginPath(); ctx.moveTo(0, base + 90);
    for (let x = 0; x <= VIEW.w; x += 32) {
      const n = hashNoise(Math.floor((x + g.plane.heading * 900 + off) / 90), off);
      ctx.lineTo(x, base - n * amp + g.plane.pitch * 300);
    }
    ctx.lineTo(VIEW.w, base + 90); ctx.closePath();
    ctx.fillStyle = col; ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1;
  }
}

function drawTerrain(ctx, g, project) {
  const p = g.plane, cell = 460, R = 4600;
  const cells = [];
  const x0 = Math.floor((p.x - R) / cell), x1 = Math.floor((p.x + R) / cell);
  const y0 = Math.floor((p.y - R) / cell), y1 = Math.floor((p.y + R) / cell);
  for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
    const cx = gx * cell + cell / 2, cy = gy * cell + cell / 2;
    const d = dist(p.x, p.y, cx, cy);
    if (d > R) continue;
    const c = project(cx, cy);
    if (c.fwd < -500) continue;
    cells.push({ gx, gy, d, depth: c.depth });
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const { gx, gy, d } of cells) {
    const pts = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) =>
      project((gx + a) * cell, (gy + b) * cell));
    const n = hashNoise(gx, gy, 11);
    let col = TERRAIN[Math.floor(n * TERRAIN.length)];
    if (d > 3000) col = "#7d8f5e"; // haze eats the far valley
    poly(ctx, pts, col);
    // Forest cells get cone trees when close enough to read.
    if (n > 0.62 && d < 2700) {
      for (let i = 0; i < 4; i++) {
        const tx = gx * cell + hashNoise(gx * 7 + i, gy, 3) * cell;
        const ty = gy * cell + hashNoise(gx, gy * 7 + i, 5) * cell;
        const base = project(tx, ty), top = project(tx, ty, 27);
        const wdt = Math.max(2, 13 * Math.min(base.scale, 1.15));
        ctx.fillStyle = "#2f5228";
        ctx.beginPath(); ctx.moveTo(base.x - wdt, base.y);
        ctx.lineTo(top.x, top.y); ctx.lineTo(base.x + wdt, base.y);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

function ellipsePts(project, cx, cy, rx, ry, angle, alt = 0, n = 22) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
    pts.push(project(cx + ex * Math.cos(angle) - ey * Math.sin(angle),
      cy + ex * Math.sin(angle) + ey * Math.cos(angle), alt));
  }
  return pts;
}

function drawLakes(ctx, g, project, labelsOnly = false) {
  const sorted = [...g.lakes].sort((a, b) =>
    dist(g.plane.x, g.plane.y, b.x, b.y) - dist(g.plane.x, g.plane.y, a.x, a.y));
  for (const lake of sorted) {
    const d = dist(g.plane.x, g.plane.y, lake.x, lake.y);
    if (d > 5200) continue;
    if (labelsOnly) {
      const c = project(lake.x, lake.y);
      if (d < 2600 && c.x > 70 && c.x < 1210) label(ctx, clampLabelX(c.x), c.y, lake.name, "#dff2ff", Math.max(11, 17 * Math.min(1.4, c.scale)));
      continue;
    }
    poly(ctx, ellipsePts(project, lake.x, lake.y, lake.rx * 1.06, lake.ry * 1.06, lake.angle), "#c9b183");
    const pts = ellipsePts(project, lake.x, lake.y, lake.rx, lake.ry, lake.angle);
    const c = project(lake.x, lake.y);
    const grad = ctx.createLinearGradient(c.x, c.y - 60, c.x, c.y + 60);
    grad.addColorStop(0, "#7fc4e8"); grad.addColorStop(0.5, "#2e7fc2"); grad.addColorStop(1, "#1b5f9e");
    poly(ctx, pts, grad);
    // Sun glitter streaks.
    ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = Math.max(1, 2.4 * c.scale);
    for (let i = 0; i < 5; i++) {
      const gx = lake.x + (hashNoise(lake.id, i, 21) - 0.5) * lake.rx * 1.2;
      const gy = lake.y + (hashNoise(i, lake.id, 23) - 0.5) * lake.ry;
      const a = project(gx, gy), b = project(gx + 90, gy);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
}

// World labels near the frame edge keep their whole name on screen:
// centres are clamped so a long village or fire name is never sliced
// by the canvas edge (the cover shot showed "…rror" and "…llow").
export const clampLabelX = (x) => Math.max(96, Math.min(1184, x));

export function label(ctx, x, y, text, color = "#fff", size = 15, align = "center") {
  ctx.font = "700 " + size + "px system-ui, sans-serif";
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.lineWidth = 4; ctx.strokeStyle = "rgba(10,18,24,0.72)";
  ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function drawRunway(ctx, g, project) {
  const d = dist(g.plane.x, g.plane.y, RUNWAY.x, RUNWAY.y);
  if (d > 6000) return;
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
  poly(ctx, [project(RUNWAY.x - hw - 26, RUNWAY.y - hl), project(RUNWAY.x + hw + 26, RUNWAY.y - hl),
    project(RUNWAY.x + hw + 26, RUNWAY.y + hl), project(RUNWAY.x - hw - 26, RUNWAY.y + hl)], "#8f8a76");
  poly(ctx, [project(RUNWAY.x - hw, RUNWAY.y - hl), project(RUNWAY.x + hw, RUNWAY.y - hl),
    project(RUNWAY.x + hw, RUNWAY.y + hl), project(RUNWAY.x - hw, RUNWAY.y + hl)], "#3c4148");
  // Centreline dashes and threshold bars.
  ctx.fillStyle = "#f5f2e4";
  for (let i = -6; i <= 6; i++) {
    const y = RUNWAY.y + i * 110;
    poly(ctx, [project(RUNWAY.x - 3, y - 34), project(RUNWAY.x + 3, y - 34),
      project(RUNWAY.x + 3, y + 34), project(RUNWAY.x - 3, y + 34)], "#f5f2e4");
  }
  for (const end of [-1, 1]) for (let i = -2; i <= 2; i++) {
    const x = RUNWAY.x + i * 16, y = RUNWAY.y + end * (hl - 46);
    poly(ctx, [project(x - 4, y - 30), project(x + 4, y - 30),
      project(x + 4, y + 30), project(x - 4, y + 30)], "#f5f2e4");
  }
  // Edge lights, lit amber.
  for (let i = -7; i <= 7; i++) for (const side of [-1, 1]) {
    const pt = project(RUNWAY.x + side * (hw + 8), RUNWAY.y + i * 105, 4);
    if (pt.fwd < 0) continue;
    ctx.fillStyle = "#ffc65c"; ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1.6, 4.5 * pt.scale), 0, 7); ctx.fill();
  }
  // Hangar + windsock beside the strip.
  const hangar = project(RUNWAY.x + 240, RUNWAY.y + 200);
  const hs = Math.max(4, 72 * Math.min(hangar.scale, 1.1));
  if (hangar.fwd > 0) {
    ctx.fillStyle = "#7a4a34"; ctx.fillRect(hangar.x - hs, hangar.y - hs * 0.55, hs * 2, hs * 0.55);
    ctx.fillStyle = "#9c5f40"; ctx.beginPath();
    ctx.moveTo(hangar.x - hs * 1.1, hangar.y - hs * 0.55);
    ctx.lineTo(hangar.x, hangar.y - hs * 1.05); ctx.lineTo(hangar.x + hs * 1.1, hangar.y - hs * 0.55);
    ctx.closePath(); ctx.fill();
    label(ctx, hangar.x, hangar.y - hs * 1.25, "EMBER FIELD", "#ffe9c4", Math.max(11, 16 * hangar.scale));
  }
}

function drawVillages(ctx, g, project, labelsOnly = false) {
  const sorted = [...g.villages].sort((a, b) =>
    dist(g.plane.x, g.plane.y, b.x, b.y) - dist(g.plane.x, g.plane.y, a.x, a.y));
  for (const v of sorted) {
    const d = dist(g.plane.x, g.plane.y, v.x, v.y);
    if (d > 4800) continue;
    for (let i = 0; i < (labelsOnly ? 0 : v.houses); i++) {
      const hx = v.x + (hashNoise(v.seed, i, 31) - 0.5) * 420;
      const hy = v.y + (hashNoise(i, v.seed, 37) - 0.5) * 420;
      const base = project(hx, hy);
      if (base.fwd < 30) continue;
      const w = Math.max(2.5, 38 * Math.min(base.scale, 1.25)), h = Math.max(2, 27 * Math.min(base.scale, 1.25));
      ctx.fillStyle = v.saved ? "#e8ddc8" : "#4a4038";
      ctx.fillRect(base.x - w / 2, base.y - h, w, h);
      ctx.fillStyle = v.saved ? "#a84a32" : "#2e2824";
      ctx.beginPath(); ctx.moveTo(base.x - w * 0.62, base.y - h);
      ctx.lineTo(base.x, base.y - h * 1.75); ctx.lineTo(base.x + w * 0.62, base.y - h);
      ctx.closePath(); ctx.fill();
      if (v.saved && d < 2200) { // lit windows
        ctx.fillStyle = "#ffd977";
        ctx.fillRect(base.x - w * 0.22, base.y - h * 0.62, Math.max(1.5, w * 0.16), Math.max(1.5, h * 0.3));
      }
    }
    const c = project(v.x, v.y, 60);
    if (labelsOnly && c.fwd > 0 && c.x > 60 && c.x < 1220 && (d < (g.stats.radio ? 3200 : 2400))) {
      const danger = v.saved && v.hp < 100;
      const lx = clampLabelX(c.x);
      label(ctx, lx, c.y, (v.saved ? "⌂ " : "✕ ") + v.name + (danger && g.stats.radio ? " " + Math.round(v.hp) + "%" : ""),
        danger ? "#ffb0a0" : "#ffffff", Math.max(11, 16 * Math.min(1.3, c.scale)));
      if (danger) {
        const w = 74; ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(lx - w / 2, c.y + 13, w, 7);
        ctx.fillStyle = v.hp > 45 ? "#ffb03a" : "#ff5030"; ctx.fillRect(lx - w / 2, c.y + 13, w * v.hp / 100, 7);
      }
    }
  }
}

function drawFires(ctx, g, project) {
  const sorted = [...g.fires].sort((a, b) =>
    dist(g.plane.x, g.plane.y, b.x, b.y) - dist(g.plane.x, g.plane.y, a.x, a.y));
  for (const f of sorted) {
    const d = dist(g.plane.x, g.plane.y, f.x, f.y);
    if (d > 5200 || f.state === "unburned") continue;
    poly(ctx, ellipsePts(project, f.x, f.y, f.radius, f.radius * 0.8, f.seed % 3),
      f.state === "out" ? "rgba(52,48,44,0.85)" : "rgba(38,26,20,0.9)");
    if (f.state === "out") continue;
    const tongues = Math.round(7 + f.intensity * 13);
    for (let i = 0; i < tongues; i++) {
      const fx = f.x + (hashNoise(f.seed, i, 41) - 0.5) * f.radius * 1.7;
      const fy = f.y + (hashNoise(i, f.seed, 43) - 0.5) * f.radius * 1.3;
      const base = project(fx, fy);
      if (base.fwd < 30) continue;
      const flick = 0.78 + 0.34 * Math.sin(g.time * 9 + i * 2.7 + f.seed % 9);
      const hgt = (30 + f.intensity * 62) * flick * base.scale * 1.15;
      const wid = Math.max(2, 17 * base.scale * (0.6 + f.intensity));
      const lean = Math.sin(g.wind.dir - g.plane.heading) * hgt * 0.22;
      const grad = ctx.createLinearGradient(base.x, base.y, base.x, base.y - hgt);
      grad.addColorStop(0, "#ff5a18"); grad.addColorStop(0.55, "#ff9420"); grad.addColorStop(1, "#ffd23e");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(base.x - wid, base.y);
      ctx.quadraticCurveTo(base.x - wid * 0.4, base.y - hgt * 0.6, base.x + lean, base.y - hgt);
      ctx.quadraticCurveTo(base.x + wid * 0.4, base.y - hgt * 0.6, base.x + wid, base.y);
      ctx.closePath(); ctx.fill();
    }
    // Smoke column leaning downwind.
    for (let i = 0; i < 7; i++) {
      const rise = i / 7;
      const sx = f.x + Math.sin(g.wind.dir) * rise * 620;
      const sy = f.y - Math.cos(g.wind.dir) * rise * 620;
      const pt = project(sx, sy, 90 + rise * 430 * (0.5 + f.intensity));
      if (pt.fwd < 30) continue;
      const r = Math.max(3, (30 + rise * 82) * pt.scale * 0.8);
      const puff = ctx.createRadialGradient(pt.x, pt.y, 1, pt.x, pt.y, r);
      const a = (0.17 - rise * 0.09) * (0.5 + f.intensity);
      puff.addColorStop(0, "rgba(70,66,68," + a + ")");
      puff.addColorStop(1, "rgba(70,66,68,0)");
      ctx.fillStyle = puff;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, 7); ctx.fill();
    }
  }
}

// Name labels draw after the flames: drawn with their objects they were
// sliced into unreadable fragments ("…rror", "…llow") by nearer fire
// tongues on the cover frame.
function drawThermalLabels(ctx, g, project) {
  if (!g.stats.thermal) return;
  for (const f of g.fires) {
    if (f.state !== "burning") continue;
    const d = dist(g.plane.x, g.plane.y, f.x, f.y);
    if (d > 3000) continue;
    const c = project(f.x, f.y, 150);
    if (c.fwd > 0 && c.x > 70 && c.x < 1210) label(ctx, clampLabelX(c.x), c.y, "▲ " + f.name, "#ffb03a", 13);
  }
}

function drawTargetRing(ctx, g, project) {
  const o = g.objective;
  if (!o) return;
  const d = dist(g.plane.x, g.plane.y, o.x, o.y);
  const pulse = 1 + Math.sin(g.time * 4) * 0.06;
  const r = (o.kind === "runway" ? 210 : 250) * pulse;
  const pts = ellipsePts(project, o.x, o.y, r, r * 0.82, 0, 6, 36);
  ctx.beginPath();
  pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
  ctx.closePath();
  ctx.strokeStyle = o.kind === "fire" ? "#ffb03a" : o.kind === "lake" ? "#54d8ff" : "#7dff9a";
  ctx.lineWidth = Math.max(2.5, 900 / Math.max(d, 300));
  ctx.setLineDash([16, 10]); ctx.lineDashOffset = -g.time * 60; ctx.stroke(); ctx.setLineDash([]);
  const c = project(o.x, o.y, 120);
  if (c.fwd > 0) {
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath(); ctx.moveTo(c.x - 13, c.y - 26); ctx.lineTo(c.x + 13, c.y - 26);
    ctx.lineTo(c.x, c.y); ctx.closePath(); ctx.fill();
  }
  // Drop sight upgrade: the true predicted pattern, wind included.
  if (g.stats.sight && g.plane.tank > 0.05 && o.kind === "fire") {
    const pat = dropPattern(g);
    const pts2 = ellipsePts(project, pat.cx, pat.cy, pat.width / 2, pat.length / 2,
      pat.heading, 4, 30);
    ctx.beginPath();
    pts2.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
    ctx.closePath(); ctx.strokeStyle = "rgba(120,220,255,0.9)"; ctx.lineWidth = 2.5; ctx.stroke();
  }
}

function drawParticles(ctx, g, project) {
  for (const pt of g.particles) {
    const s = project(pt.x, pt.y, pt.alt);
    if (s.fwd < 20) continue;
    const fade = 1 - pt.t / pt.life;
    if (pt.kind === "water") {
      ctx.fillStyle = "rgba(150,215,255," + 0.6 * fade + ")";
      const r = Math.max(1.8, pt.size * Math.min(s.scale, 1.05) * 1.25);
      ctx.beginPath(); ctx.ellipse(s.x, s.y, r * 0.7, r * 1.9, 0, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = "rgba(240,246,248," + 0.26 * fade + ")";
      ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(3, pt.size * Math.min(s.scale, 1.05) * 0.8), 0, 7); ctx.fill();
    }
  }
}

// The water-bomber, big in frame: twin turboprops, red fire livery,
// belly tank whose blue fill is the real tank level, scoop probes, gear.
export function drawPlane(ctx, g, cx = VIEW.cx, cy = 548, size = 1) {
  const p = g.plane;
  ctx.save();
  ctx.translate(cx, cy + Math.sin(g.time * 2.1) * 3);
  ctx.rotate(p.bank * 0.55);
  ctx.scale(size, size);
  // Shadow of spray while scooping.
  if (p.scooping) {
    ctx.fillStyle = "rgba(190,230,255,0.75)";
    for (let i = 0; i < 26; i++) {
      const a = hashNoise(i, Math.floor(g.time * 14), 53);
      ctx.beginPath();
      ctx.arc((a - 0.5) * 300, 66 + a * 46, 3 + a * 7, 0, 7); ctx.fill();
    }
  }
  // Main wing.
  const wingGrad = ctx.createLinearGradient(-290, 0, 290, 0);
  wingGrad.addColorStop(0, "#c23b2a"); wingGrad.addColorStop(0.16, "#f2ede2");
  wingGrad.addColorStop(0.5, "#ffffff"); wingGrad.addColorStop(0.84, "#f2ede2");
  wingGrad.addColorStop(1, "#c23b2a");
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-292, 26); ctx.lineTo(-120, -16); ctx.lineTo(120, -16); ctx.lineTo(292, 26);
  ctx.lineTo(282, 48); ctx.lineTo(110, 30); ctx.lineTo(-110, 30); ctx.lineTo(-282, 48);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(70,50,40,0.35)"; ctx.lineWidth = 2; ctx.stroke();
  // Engines and prop discs.
  for (const side of [-1, 1]) {
    const ex = side * 138;
    ctx.fillStyle = "rgba(40,44,50,0.20)";
    ctx.beginPath(); ctx.ellipse(ex, 8, 17, 62, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(30,32,38,0.55)"; ctx.lineWidth = 3;
    const ang = g.time * 42 + side;
    for (let b = 0; b < 3; b++) {
      const a = ang + b * 2.094;
      ctx.beginPath(); ctx.moveTo(ex, 8);
      ctx.lineTo(ex + Math.sin(a) * 15, 8 + Math.cos(a) * 58); ctx.stroke();
    }
    const nac = ctx.createLinearGradient(ex - 24, 0, ex + 24, 0);
    nac.addColorStop(0, "#b9b2a4"); nac.addColorStop(0.5, "#fdfaf2"); nac.addColorStop(1, "#a49c8c");
    ctx.fillStyle = nac;
    ctx.beginPath(); ctx.ellipse(ex, 16, 25, 34, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#c23b2a"; ctx.fillRect(ex - 25, 30, 50, 9);
    ctx.fillStyle = "#2c2f36"; ctx.beginPath(); ctx.arc(ex, 8, 7, 0, 7); ctx.fill();
  }
  // Fuselage seen from behind-above.
  const fus = ctx.createLinearGradient(-52, 0, 52, 0);
  fus.addColorStop(0, "#cfc8b8"); fus.addColorStop(0.42, "#ffffff");
  fus.addColorStop(0.62, "#f4efe2"); fus.addColorStop(1, "#b5ad9c");
  ctx.fillStyle = fus;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(40, -104, 54, -52, 52, 6);
  ctx.bezierCurveTo(50, 58, 34, 96, 0, 104);
  ctx.bezierCurveTo(-34, 96, -50, 58, -52, 6);
  ctx.bezierCurveTo(-54, -52, -40, -104, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(70,50,40,0.4)"; ctx.stroke();
  // Cockpit glass and spine stripe.
  ctx.fillStyle = "#20384c";
  ctx.beginPath(); ctx.ellipse(0, -88, 27, 20, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(160,215,245,0.85)";
  ctx.beginPath(); ctx.ellipse(-9, -94, 10, 6, -0.4, 0, 7); ctx.fill();
  ctx.fillStyle = "#c23b2a"; ctx.fillRect(-7, -70, 14, 96);
  // Belly tank with the real water level.
  ctx.fillStyle = "#39424e";
  ctx.beginPath(); ctx.ellipse(0, 52, 38, 34, 0, 0, 7); ctx.fill();
  const fill = Math.min(1, p.tank / g.stats.tankCap);
  if (fill > 0.01) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, 52, 34, 30, 0, 0, 7); ctx.clip();
    ctx.fillStyle = "#2e9be6";
    const top = 52 + 30 - fill * 60;
    ctx.fillRect(-34, top, 68, 86 - top + 52);
    ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fillRect(-34, top, 68, 4);
    ctx.restore();
  }
  ctx.strokeStyle = "#20262e"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 52, 38, 34, 0, 0, 7); ctx.stroke();
  // Scoop probes.
  ctx.strokeStyle = "#2c2f36"; ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 20, 78); ctx.lineTo(side * 30, 108); ctx.stroke();
  }
  // Tail fin and tailplane.
  ctx.fillStyle = "#f2ede2";
  ctx.beginPath(); ctx.moveTo(-118, 92); ctx.lineTo(118, 92); ctx.lineTo(104, 112);
  ctx.lineTo(-104, 112); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c23b2a";
  ctx.beginPath(); ctx.moveTo(-13, 96); ctx.lineTo(0, 34); ctx.lineTo(15, 96);
  ctx.closePath(); ctx.fill();
  label(ctx, 0, 101, "07", "#ffffff", 14);
  label(ctx, 0, 52, "TANK " + Math.round(fill * 100) + "%", "#ffffff", 15);
  // Gear.
  if (p.gear) {
    ctx.strokeStyle = "#22262c"; ctx.lineWidth = 6;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 44, 62); ctx.lineTo(side * 58, 112); ctx.stroke();
      ctx.fillStyle = "#16191e"; ctx.beginPath();
      ctx.ellipse(side * 58, 120, 11, 15, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#8b939e"; ctx.beginPath(); ctx.arc(side * 58, 120, 4.5, 0, 7); ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(0, -70); ctx.lineTo(0, -38); ctx.stroke();
  }
  // Wingtip strobes.
  const strobe = Math.sin(g.time * 6) > 0.55;
  ctx.fillStyle = strobe ? "#ffffff" : "#ff5040";
  ctx.beginPath(); ctx.arc(-290, 34, 5, 0, 7); ctx.fill();
  ctx.fillStyle = strobe ? "#ffffff" : "#40ff90";
  ctx.beginPath(); ctx.arc(290, 34, 5, 0, 7); ctx.fill();
  ctx.restore();
}

export function drawScene(ctx, g) {
  const project = makeProjector(g);
  drawSky(ctx, g);
  ctx.fillStyle = "#6d8a42"; ctx.fillRect(0, 330, VIEW.w, VIEW.h - 330);
  drawTerrain(ctx, g, project);
  drawLakes(ctx, g, project);
  drawRunway(ctx, g, project);
  drawVillages(ctx, g, project);
  drawFires(ctx, g, project);
  drawVillages(ctx, g, project, true);
  drawLakes(ctx, g, project, true);
  drawThermalLabels(ctx, g, project);
  drawTargetRing(ctx, g, project);
  drawParticles(ctx, g, project);
  drawPlane(ctx, g);
  // Vignette to seat the eye on the aircraft.
  const v = ctx.createRadialGradient(640, 420, 380, 640, 420, 900);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(16,12,8,0.34)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}
