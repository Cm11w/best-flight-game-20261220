// FIRELINE main: canvas, game loop, screens, persistence.
// Scoop the lake, drown the fire: 96 fires, 18 lakes, 12 villages.
import { createGame, stepGame, dropWater, buyUpgrade } from "./engine.js";
import { drawScene } from "./render.js";
import { drawHud, drawTitle, drawHangar, drawEnd, drawPause } from "./hud.js";
import { Input } from "./input.js";
import { FirelineAudio } from "./audio.js";
import { shotGame } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = 1280; canvas.height = 800;
const status = document.getElementById("status");

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const seed = Number(params.get("seed") || 1);

function loadSave() {
  try {
    return JSON.parse(localStorage.getItem("fireline-save") || "{}");
  } catch { return {}; }
}
function storeSave() {
  try {
    localStorage.setItem("fireline-save", JSON.stringify({
      credits: game.credits, owned: game.owned, best: ui.best,
    }));
  } catch { /* private mode: fly anyway */ }
}

const save = shot ? {} : loadSave();
const ui = { buttons: [], best: shot ? 18450 : (save.best || 0), hangar: false, savedEnd: false };
let sorties = 0;
let game = shot ? shotGame(shot, seed)
  : createGame(1000 + sorties, save.owned || []);
if (!shot) game.credits = save.credits || 0;
const audio = new FirelineAudio();
let wasScoopingFull = false, stallAlarmT = 0;

function startSortie() {
  const owned = game.owned, credits = game.credits;
  sorties++;
  game = createGame(1000 + sorties * 37, owned);
  game.credits = credits;
  game.mode = "flying";
  ui.hangar = false; ui.savedEnd = false;
  status.textContent = "Sortie started. Scoop a lake, drop on the fire.";
}
function doDrop() {
  const result = dropWater(game);
  if (result) { audio.drop(); audio.grade(result.grade); }
}
function act(action) {
  audio.ensure(); audio.click();
  if (action === "start") startSortie();
  else if (action === "restart") startSortie();
  else if (action === "hangar") ui.hangar = !ui.hangar;
  else if (action === "resume" && game.mode === "paused") game.mode = "flying";
  else if (action.startsWith("buy:")) {
    if (buyUpgrade(game, action.slice(4))) { storeSave(); audio.scoopFull(); }
  }
}
const input = new Input(canvas, {
  onKey(code) {
    audio.ensure();
    if (shot) return;
    if (code === "KeyM") { status.textContent = audio.toggleMute() ? "Muted" : "Sound on"; return; }
    if (code === "KeyH" && game.mode !== "flying") { ui.hangar = !ui.hangar; return; }
    if (ui.hangar) return;
    if (game.mode === "title" && (code === "Enter" || code === "Space")) startSortie();
    else if (game.mode === "flying") {
      if (code === "Space") doDrop();
      else if (code === "KeyG") game.plane.gear = !game.plane.gear;
      else if (code === "KeyP" || code === "Escape") game.mode = "paused";
      else if (code === "KeyR") startSortie();
    } else if (game.mode === "paused") {
      if (code === "KeyP" || code === "Escape" || code === "Enter") game.mode = "flying";
      else if (code === "KeyR") startSortie();
    } else if (game.mode === "end" && (code === "KeyR" || code === "Enter")) startSortie();
  },
  onClick(x, y) {
    audio.ensure();
    if (shot) return;
    const hit = ui.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (hit) { act(hit.action); return; }
    if (game.mode === "flying" && !ui.hangar) doDrop();
  },
});

function frame(now) {
  const dt = Math.min(0.05, frame.last ? (now - frame.last) / 1000 : 0.016);
  frame.last = now;
  if (!shot && game.mode === "flying" && !ui.hangar) {
    stepGame(game, input.read(), dt);
    const full = game.plane.tank >= game.stats.tankCap;
    if (full && !wasScoopingFull && game.plane.scooping) audio.scoopFull();
    wasScoopingFull = full;
    stallAlarmT -= dt;
    if (game.plane.stalled && stallAlarmT <= 0) { audio.alarm(); stallAlarmT = 0.7; }
    if (game.mode === "end" && !ui.savedEnd) {
      ui.savedEnd = true;
      if (game.score > ui.best) ui.best = game.score;
      storeSave();
      status.textContent = game.over.title + ". Score " + game.score;
    }
  }
  ui.buttons = [];
  drawScene(ctx, game);
  if (ui.hangar) drawHangar(ctx, game, ui);
  else if (game.mode === "title") drawTitle(ctx, game, ui);
  else if (game.mode === "end") { drawHud(ctx, game); drawEnd(ctx, game, ui); }
  else if (game.mode === "paused") { drawHud(ctx, game); drawPause(ctx, game, ui); }
  else drawHud(ctx, game);
  audio.update(game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
