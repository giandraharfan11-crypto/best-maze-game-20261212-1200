// game.js — Lentera Senja: state, input, movement, wardens, tools, screens.
// Keyboard (WASD/arrows, Shift sprint, C chalk, Space compass, P pause,
// M mute) and mouse (aim the lantern, click a corridor to pathfind-walk).

import { generateMaze, findPath, bfsDistances, farthestCell, deadEnds, makeRng, shuffledCells, DIRS } from "./maze.js";
import { LEVELS, levelConfig, parStepsFor, scoreForRun } from "./levels.js";
import { LanternAudio } from "./audio.js";
import { drawScene, VIEW, CELL } from "./render.js";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const audio = new LanternAudio();
const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");
const baseSeed = parseInt(params.get("seed") || "20261212", 10) || 20261212;

const state = {
  screen: "title",
  levelIndex: 0,
  cfg: LEVELS[0],
  maze: null,
  player: { x: 0, y: 0, moving: false },
  camera: { x: 0, y: 0 },
  exit: { x: 0, y: 0 },
  relics: [], oils: [], wardens: [],
  explored: new Set(), trail: new Set(), chalk: new Set(),
  fireflies: [], sparks: [], stars: [],
  elapsed: 0, steps: 0, score: 0, lives: 3,
  oilLeft: 0, oilRatio: 1, relicsTotal: 0, relicsLeft: 0, parSteps: 0,
  chalkLeft: 8, compassLeft: 3, compassTarget: null, compassUntil: 0,
  aimAngle: -0.6, hover: null, message: "", messageUntil: 0,
  loseReason: "", revealAll: false, caughtCount: 0,
  buttons: {
    start: { x: 470, y: 548, w: 340, h: 58, text: "▶  LIGHT THE LANTERN" },
    next: { x: 300, y: 548, w: 300, h: 56, text: "NEXT GARDEN  →" },
  },
};

const keys = new Set();
let clickPath = [];
let stepAccumulator = 0;
let lastCellKey = -1;
let wardenWarnAt = 0;

export function describeRun() {
  return "Level " + (state.levelIndex + 1) + " " + state.cfg.name +
    " — " + state.steps + " steps, " + Math.round(state.elapsed) + "s, score " + state.score;
}

function say(text, ms) {
  state.message = text;
  state.messageUntil = performance.now() + (ms || 2600);
}

function makeStars() {
  const rand = makeRng(987654);
  state.stars = Array.from({ length: 130 }, () => ({
    x: rand() * 1280, y: rand() * 300, r: 1 + rand() * 1.8, phase: rand() * 6.28,
  }));
}

function setupLevel(index, keepScore) {
  state.levelIndex = index;
  state.cfg = levelConfig(index);
  const cfg = state.cfg;
  state.maze = generateMaze(cfg.cols, cfg.rows, baseSeed + index * 7919, cfg.loopChance);
  const maze = state.maze;
  const rand = makeRng(baseSeed * 31 + index * 104729);
  const start = { x: 0, y: cfg.rows - 1 };
  state.player = { x: start.x, y: start.y, moving: false };
  const far = farthestCell(maze, start.x, start.y);
  state.exit = { x: far.x, y: far.y };
  const dist = bfsDistances(maze, start.x, start.y);
  // Relics hide in dead ends far from the start — worth the detour.
  const ends = deadEnds(maze)
    .filter((c) => dist[c.y][c.x] > 6 && !(c.x === far.x && c.y === far.y))
    .sort((a, b) => dist[b.y][b.x] - dist[a.y][a.x]);
  const picked = [];
  for (const c of ends) {
    if (picked.length >= cfg.relics) break;
    if (picked.every((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) > 5)) picked.push(c);
  }
  for (const c of shuffledCells(maze, rand)) {
    if (picked.length >= cfg.relics) break;
    if (dist[c.y][c.x] > 8 && !(c.x === far.x && c.y === far.y) &&
        picked.every((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) > 4)) picked.push(c);
  }
  state.relics = picked.map((c, i) => ({ x: c.x, y: c.y, taken: false, phase: i * 1.7 }));
  state.relicsTotal = state.relics.length;
  state.relicsLeft = state.relics.length;
  // Oil flasks in other dead ends: detours that pay.
  const oilCells = ends.filter((c) => !picked.some((p) => p.x === c.x && p.y === c.y)).slice(0, 3);
  state.oils = oilCells.map((c, i) => ({ x: c.x, y: c.y, taken: false, phase: i * 2.3 }));
  // Wardens start far away and patrol between distant corners.
  const farCells = shuffledCells(maze, rand)
    .filter((c) => dist[c.y][c.x] > Math.floor((cfg.cols + cfg.rows) * 0.55));
  state.wardens = [];
  for (let i = 0; i < cfg.wardens && i < farCells.length; i++) {
    const c = farCells[i * 3 % farCells.length];
    state.wardens.push({
      x: c.x, y: c.y, home: { x: c.x, y: c.y }, path: [], mode: "patrol",
      phase: i * 2.1, repathAt: 0, speed: cfg.wardenSpeed * (0.92 + rand() * 0.16),
    });
  }
  state.explored = new Set();
  state.trail = new Set();
  state.chalk = new Set();
  state.sparks = [];
  state.fireflies = Array.from({ length: 46 }, () => ({
    x: rand() * cfg.cols, y: rand() * cfg.rows, phase: rand() * 6.28,
    vx: (rand() - 0.5) * 0.14, vy: (rand() - 0.5) * 0.14,
  }));
  state.elapsed = 0;
  state.steps = 0;
  state.oilLeft = cfg.oilSeconds;
  state.oilRatio = 1;
  state.parSteps = parStepsFor(cfg.cols, cfg.rows, cfg.relics);
  state.chalkLeft = 8;
  state.compassLeft = 3;
  state.compassTarget = null;
  state.revealAll = false;
  if (!keepScore) { state.score = 0; state.lives = 3; state.caughtCount = 0; }
  clickPath = [];
  lastCellKey = -1;
  revealAround();
  updateCamera(1);
}

function revealAround() {
  const px = Math.round(state.player.x), py = Math.round(state.player.y);
  const radius = 3;
  for (let y = py - radius; y <= py + radius; y++)
    for (let x = px - radius; x <= px + radius; x++) {
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      if (Math.hypot(x - px, y - py) <= radius + 0.4)
        state.explored.add(y * state.maze.cols + x);
    }
  state.trail.add(py * state.maze.cols + px);
}

function updateCamera(snap) {
  const viewCols = VIEW.w / CELL, viewRows = VIEW.h / CELL;
  const tx = Math.max(0, Math.min(state.maze.cols - viewCols, state.player.x + 0.5 - viewCols / 2));
  const ty = Math.max(0, Math.min(state.maze.rows - viewRows, state.player.y + 0.5 - viewRows / 2));
  if (snap) { state.camera.x = tx; state.camera.y = ty; }
  else {
    state.camera.x += (tx - state.camera.x) * 0.12;
    state.camera.y += (ty - state.camera.y) * 0.12;
  }
}

function canStand(x, y) {
  // Circle vs wall segments of the current and neighbouring cells.
  const r = 0.30;
  const cx = Math.round(x), cy = Math.round(y);
  for (let gy = cy - 1; gy <= cy + 1; gy++) for (let gx = cx - 1; gx <= cx + 1; gx++) {
    if (gx < 0 || gy < 0 || gx >= state.maze.cols || gy >= state.maze.rows) continue;
    const w = state.maze.walls[gy][gx];
    const segs = [];
    if (w[0]) segs.push([gx - 0.5, gy - 0.5, gx + 0.5, gy - 0.5]);
    if (w[1]) segs.push([gx + 0.5, gy - 0.5, gx + 0.5, gy + 0.5]);
    if (w[2]) segs.push([gx - 0.5, gy + 0.5, gx + 0.5, gy + 0.5]);
    if (w[3]) segs.push([gx - 0.5, gy - 0.5, gx - 0.5, gy + 0.5]);
    for (const s of segs) {
      const dx = s[2] - s[0], dy = s[3] - s[1];
      const len2 = dx * dx + dy * dy || 1;
      let tt = ((x - s[0]) * dx + (y - s[1]) * dy) / len2;
      tt = Math.max(0, Math.min(1, tt));
      const px = s[0] + dx * tt, py = s[1] + dy * tt;
      if (Math.hypot(x - px, y - py) < r) return false;
    }
  }
  return x > -0.2 && y > -0.2 && x < state.maze.cols - 0.8 + 0.2 && y < state.maze.rows - 0.8 + 0.2;
}

function burst(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.6;
    state.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4, life: 1 });
  }
}

function collectChecks() {
  const px = Math.round(state.player.x), py = Math.round(state.player.y);
  for (const relic of state.relics) {
    if (!relic.taken && relic.x === px && relic.y === py) {
      relic.taken = true;
      state.relicsLeft--;
      burst(px, py, 26);
      audio.collectRelic(state.relicsTotal - state.relicsLeft);
      if (state.relicsLeft === 0) { audio.gateUnlocked(); say("✦ All relics found — the EXIT gate is OPEN!"); }
      else say("✦ Sun Relic collected! " + state.relicsLeft + " to go — gate still locked.");
    }
  }
  for (const oil of state.oils) {
    if (!oil.taken && oil.x === px && oil.y === py) {
      oil.taken = true;
      state.oilLeft = Math.min(state.cfg.oilSeconds, state.oilLeft + 30);
      burst(px, py, 14);
      audio.collectOil();
      say("🪔 +30s lantern oil. The detour paid off.");
    }
  }
  if (px === state.exit.x && py === state.exit.y) {
    if (state.relicsLeft === 0) winLevel();
    else if (!state.exitWarned) {
      state.exitWarned = true;
      say("🔒 Locked. Find " + state.relicsLeft + " more Sun Relic(s) first!");
      audio.bumpWall();
    }
  } else state.exitWarned = false;
}

function winLevel() {
  state.score += scoreForRun({
    relics: state.relicsTotal, steps: state.steps, seconds: state.elapsed,
    oilLeft: state.oilLeft, caught: state.caughtCount,
  });
  state.screen = "won";
  state.buttons.next.text = state.levelIndex >= LEVELS.length - 1 ? "↻  PLAY AGAIN" : "NEXT GARDEN  →";
  burst(state.exit.x, state.exit.y, 60);
  audio.winLevel();
}

function loseRun(reason) {
  state.loseReason = reason;
  state.screen = "lost";
  state.buttons.next.text = "↻  TRY AGAIN";
  audio.loseRun();
}

function caughtByWarden() {
  state.lives--;
  state.caughtCount++;
  audio.caught();
  burst(state.player.x, state.player.y, 30);
  if (state.lives <= 0) { loseRun("The wardens caught you in the dark."); return; }
  say("👁 Caught! " + state.lives + (state.lives === 1 ? " life" : " lives") + " left — back to the garden gate.");
  state.player.x = 0;
  state.player.y = state.maze.rows - 1;
  clickPath = [];
  for (const w of state.wardens) { w.x = w.home.x; w.y = w.home.y; w.path = []; w.mode = "patrol"; }
  revealAround();
  updateCamera(1);
}

function updateWardens(dt, now) {
  const px = Math.round(state.player.x), py = Math.round(state.player.y);
  for (const w of state.wardens) {
    const wx = Math.round(w.x), wy = Math.round(w.y);
    const distCells = Math.hypot(w.x - state.player.x, w.y - state.player.y);
    const seesPlayer = distCells < 4.2;
    w.mode = seesPlayer ? "chase" : "patrol";
    if (seesPlayer && now > wardenWarnAt) { wardenWarnAt = now + 1400; audio.wardenNear(); }
    if (now >= w.repathAt || !w.path.length) {
      w.repathAt = now + (seesPlayer ? 420 : 1600);
      let target;
      if (seesPlayer) target = { x: px, y: py };
      else {
        const rand = Math.random;
        target = {
          x: Math.max(0, Math.min(state.maze.cols - 1, w.home.x + Math.floor(rand() * 9) - 4)),
          y: Math.max(0, Math.min(state.maze.rows - 1, w.home.y + Math.floor(rand() * 9) - 4)),
        };
      }
      w.path = findPath(state.maze, wx, wy, target.x, target.y) || [];
    }
    if (w.path.length) {
      const next = w.path[0];
      const dx = next.x - w.x, dy = next.y - w.y;
      const d = Math.hypot(dx, dy);
      const speed = w.speed * (seesPlayer ? 1.22 : 0.8);
      if (d < 0.06) w.path.shift();
      else { w.x += (dx / d) * speed * dt; w.y += (dy / d) * speed * dt; }
    }
    if (distCells < 0.55 && state.screen === "playing") { caughtByWarden(); return; }
  }
}

function updatePlayer(dt) {
  let mx = 0, my = 0;
  if (keys.has("arrowleft") || keys.has("a")) mx -= 1;
  if (keys.has("arrowright") || keys.has("d")) mx += 1;
  if (keys.has("arrowup") || keys.has("w")) my -= 1;
  if (keys.has("arrowdown") || keys.has("s")) my += 1;
  const sprinting = keys.has("shift");
  if (mx || my) clickPath = [];
  else if (clickPath.length) {
    const next = clickPath[0];
    const dx = next.x - state.player.x, dy = next.y - state.player.y;
    if (Math.hypot(dx, dy) < 0.08) clickPath.shift();
    else { mx = dx; my = dy; }
  }
  const len = Math.hypot(mx, my);
  state.player.moving = len > 0;
  if (!len) return;
  const speed = sprinting ? 5.6 : 3.7;
  const vx = (mx / len) * speed * dt, vy = (my / len) * speed * dt;
  const nx = state.player.x + vx, ny = state.player.y + vy;
  let moved = false;
  if (canStand(nx, state.player.y)) { state.player.x = nx; moved = true; }
  if (canStand(state.player.x, ny)) { state.player.y = ny; moved = true; }
  if (!moved && (mx || my)) audio.bumpWall();
  if (sprinting) state.oilLeft -= dt; // sprint burns double oil
  stepAccumulator += Math.hypot(vx, vy);
  if (stepAccumulator >= 1) {
    stepAccumulator -= 1;
    state.steps++;
    audio.footstep(sprinting);
  }
  const key = Math.round(state.player.y) * state.maze.cols + Math.round(state.player.x);
  if (key !== lastCellKey) { lastCellKey = key; revealAround(); collectChecks(); }
}

function update(dt, now) {
  for (const f of state.fireflies) {
    f.x += f.vx * dt + Math.sin(now * 0.001 + f.phase) * 0.002;
    f.y += f.vy * dt + Math.cos(now * 0.0013 + f.phase) * 0.002;
    if (f.x < 0 || f.x > state.maze.cols) f.vx *= -1;
    if (f.y < 0 || f.y > state.maze.rows) f.vy *= -1;
  }
  state.sparks = state.sparks.filter((s) => (s.life -= dt * 1.4) > 0);
  for (const s of state.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += dt * 0.6; }
  if (state.screen !== "playing") return;
  state.elapsed += dt;
  state.oilLeft -= dt;
  state.oilRatio = Math.max(0, state.oilLeft / state.cfg.oilSeconds);
  if (state.oilLeft <= 0) { loseRun("Your lantern oil ran out in the maze."); return; }
  updatePlayer(dt);
  if (state.screen !== "playing") return;
  updateWardens(dt, now);
  updateCamera(0);
  audio.updateAmbient(dt, true);
}

// ---- screenshot staging: ?shot=1..4 poses real gameplay states ----
function stageShot(n) {
  if (n === 2) { setupLevel(0, false); state.screen = "title"; autoWalk(26); return; }
  if (n === 3) {
    setupLevel(2, false);
    state.screen = "playing";
    autoWalk(27);
    state.elapsed = 96; state.steps = 118; state.score = 1240;
    state.oilLeft = state.cfg.oilSeconds * 0.58; state.oilRatio = 0.58;
    if (state.relics[0]) { state.relics[0].taken = true; state.relicsLeft--; }
    say("✦ Sun Relic collected! Wardens patrol ahead — chalk your dead ends.", 999999);
    return;
  }
  if (n === 4) {
    setupLevel(1, false);
    state.screen = "playing";
    autoWalk(9999);
    for (const r of state.relics) r.taken = true;
    state.relicsLeft = 0;
    state.elapsed = 134; state.steps = 152; state.score = 0;
    state.oilLeft = state.cfg.oilSeconds * 0.44; state.oilRatio = 0.44;
    state.revealAll = true;
    winLevel();
    return;
  }
  setupLevel(0, false);
  state.screen = "playing";
  autoWalk(20);
  state.elapsed = 47; state.steps = 63; state.score = 640;
  state.oilLeft = state.cfg.oilSeconds * 0.72; state.oilRatio = 0.72;
  say("Collect the Sun Relics ✦ — then reach the glowing EXIT gate.", 999999);
}

function autoWalk(maxCells) {
  // Walk the true solution route partway, revealing map + trail honestly.
  const target = state.relics[0] || state.exit;
  let route = findPath(state.maze, Math.round(state.player.x), Math.round(state.player.y), target.x, target.y) || [];
  if (route.length < maxCells) {
    const onward = findPath(state.maze, target.x, target.y, state.exit.x, state.exit.y) || [];
    route = route.concat(onward);
  }
  let walked = 0;
  for (const cell of route) {
    if (walked++ >= maxCells) break;
    state.player.x = cell.x; state.player.y = cell.y;
    revealAround();
  }
  // place a chalk mark + keep a warden in view for the cover shot
  const px = Math.round(state.player.x), py = Math.round(state.player.y);
  state.chalk.add(Math.max(0, py - 2) * state.maze.cols + Math.max(0, px - 2));
  state.chalkLeft = 7;
  if (state.wardens[0]) {
    const spot = route[Math.min(route.length - 1, walked + 6)] || { x: px + 3, y: py };
    state.wardens[0].x = spot.x; state.wardens[0].y = spot.y;
    state.wardens[0].mode = "patrol";
    state.explored.add(Math.round(spot.y) * state.maze.cols + Math.round(spot.x));
  }
  state.aimAngle = -0.5;
  updateCamera(1);
}

// ---- input ----
function canvasPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (1280 / rect.width),
    y: (ev.clientY - rect.top) * (800 / rect.height),
  };
}
function inButton(p, btn) {
  return p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h;
}

canvas.addEventListener("pointermove", (ev) => {
  const p = canvasPoint(ev);
  state.hover = null;
  if (state.screen === "title" && inButton(p, state.buttons.start)) state.hover = "start";
  if ((state.screen === "won" || state.screen === "lost") && inButton(p, state.buttons.next)) state.hover = "next";
  const pcx = VIEW.x + (state.player.x - state.camera.x + 0.5) * CELL;
  const pcy = VIEW.y + (state.player.y - state.camera.y + 0.5) * CELL;
  state.aimAngle = Math.atan2(p.y - pcy, p.x - pcx);
});

canvas.addEventListener("pointerdown", (ev) => {
  audio.ensureStarted();
  const p = canvasPoint(ev);
  if (state.screen === "title" && inButton(p, state.buttons.start)) {
    setupLevel(0, false); state.screen = "playing";
    say("Find the Sun Relics ✦ — the EXIT gate is locked until you do.");
    return;
  }
  if ((state.screen === "won" || state.screen === "lost") && inButton(p, state.buttons.next)) {
    if (state.screen === "won" && state.levelIndex < LEVELS.length - 1) setupLevel(state.levelIndex + 1, true);
    else setupLevel(0, false);
    state.screen = "playing";
    return;
  }
  if (state.screen === "paused") { state.screen = "playing"; return; }
  if (state.screen !== "playing") return;
  if (p.x >= VIEW.x && p.x <= VIEW.x + VIEW.w && p.y >= VIEW.y && p.y <= VIEW.y + VIEW.h) {
    const tx = Math.floor(state.camera.x + (p.x - VIEW.x) / CELL);
    const ty = Math.floor(state.camera.y + (p.y - VIEW.y) / CELL);
    if (tx >= 0 && ty >= 0 && tx < state.maze.cols && ty < state.maze.rows) {
      const path = findPath(state.maze, Math.round(state.player.x), Math.round(state.player.y), tx, ty);
      if (path) { clickPath = path; say("Walking to the marked corridor…", 1200); }
    }
  }
});

window.addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) ev.preventDefault();
  audio.ensureStarted();
  keys.add(k === " " ? "space" : k);
  if (k === "shift") keys.add("shift");
  if (state.screen === "title" && (k === "enter" || k === " ")) {
    setupLevel(0, false); state.screen = "playing"; return;
  }
  if ((state.screen === "won" || state.screen === "lost") && k === "enter") {
    if (state.screen === "won" && state.levelIndex < LEVELS.length - 1) setupLevel(state.levelIndex + 1, true);
    else setupLevel(0, false);
    state.screen = "playing"; return;
  }
  if (k === "p" && (state.screen === "playing" || state.screen === "paused"))
    state.screen = state.screen === "playing" ? "paused" : "playing";
  if (k === "m") say(audio.toggleMute() ? "🔇 Sound off" : "🔊 Sound on", 1200);
  if (state.screen !== "playing") return;
  if (k === "c") {
    const key = Math.round(state.player.y) * state.maze.cols + Math.round(state.player.x);
    if (state.chalk.has(key)) { state.chalk.delete(key); state.chalkLeft++; say("Chalk mark erased.", 1200); }
    else if (state.chalkLeft > 0) {
      state.chalk.add(key); state.chalkLeft--;
      audio.chalkMark(); say("✕ Chalk-marked. Dead ends stay marked on the map.", 1600);
    } else say("No chalk left!", 1400);
  }
  if (k === " ") {
    if (state.compassLeft <= 0) { say("Compass spent — trust the map.", 1400); return; }
    const targets = state.relics.filter((r) => !r.taken);
    const goal = targets.length ? targets[0] : state.exit;
    state.compassTarget = goal;
    state.compassUntil = performance.now() + 4000;
    state.compassLeft--;
    audio.compassPing();
    say(targets.length ? "🧭 Compass pings toward the nearest relic." : "🧭 Compass pings toward the EXIT.", 2200);
  }
});
window.addEventListener("keyup", (ev) => {
  const k = ev.key.toLowerCase();
  keys.delete(k === " " ? "space" : k);
  if (k === "shift") keys.delete("shift");
});

// ---- boot + main loop ----
makeStars();
if (shotMode) stageShot(parseInt(shotMode, 10) || 1);
else { setupLevel(0, false); state.screen = "title"; autoWalk(20); }

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt, now);
  drawScene(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
