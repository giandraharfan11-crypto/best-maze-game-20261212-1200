// render.js — all drawing: twilight maze viewport with lantern light and
// fog of war, the filling minimap, HUD panels, title / win / lose screens.
// Pure canvas 2D, no images: every wall, relic, warden and firefly is drawn.

export const VIEW = { x: 24, y: 92, w: 856, h: 684 };
export const PANEL = { x: 904, y: 92, w: 352, h: 684 };
export const CELL = 54;

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill) {
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = fill || "rgba(26,16,48,0.97)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,190,120,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size, color, align, weight) {
  ctx.font = (weight || "700") + " " + size + "px Georgia, serif";
  ctx.fillStyle = color;
  ctx.textAlign = align || "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

export function drawBackdrop(ctx, state, t) {
  const cfg = state.cfg;
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, cfg.sky[0]); g.addColorStop(0.55, cfg.sky[1]); g.addColorStop(1, "#140d24");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  // setting sun + stars
  const sun = ctx.createRadialGradient(1130, 130, 8, 1130, 130, 190);
  sun.addColorStop(0, "rgba(255,214,140,0.95)");
  sun.addColorStop(0.35, "rgba(255,150,80,0.45)");
  sun.addColorStop(1, "rgba(255,120,70,0)");
  ctx.fillStyle = sun; ctx.fillRect(900, 0, 380, 360);
  ctx.fillStyle = "#ffe3ae";
  ctx.beginPath(); ctx.arc(1130, 130, 42, 0, Math.PI * 2); ctx.fill();
  for (const star of state.stars) {
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.001 + star.phase));
    ctx.fillStyle = "rgba(255,240,210," + (0.55 * tw).toFixed(3) + ")";
    ctx.fillRect(star.x, star.y, star.r, star.r);
  }
}

function cellScreen(state, cx, cy) {
  return {
    x: VIEW.x + (cx - state.camera.x) * CELL,
    y: VIEW.y + (cy - state.camera.y) * CELL,
  };
}

function drawMazeCells(ctx, state, t) {
  const { maze, cfg } = state;
  ctx.save();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 16); ctx.clip();
  ctx.fillStyle = "#17102c"; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const x0 = Math.max(0, Math.floor(state.camera.x) - 1);
  const y0 = Math.max(0, Math.floor(state.camera.y) - 1);
  const x1 = Math.min(maze.cols - 1, x0 + Math.ceil(VIEW.w / CELL) + 2);
  const y1 = Math.min(maze.rows - 1, y0 + Math.ceil(VIEW.h / CELL) + 2);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const key = y * maze.cols + x;
    const explored = state.explored.has(key);
    const p = cellScreen(state, x, y);
    if (!explored && !state.revealAll) {
      // Unexplored maze stays faintly visible as a silhouette; explored
      // corridors light up and fill the minimap.
      ctx.fillStyle = (x + y) % 2 ? "#241840" : "#291c48";
      ctx.fillRect(p.x, p.y, CELL, CELL);
      continue;
    }
    const distP = Math.hypot(x - state.player.x, y - state.player.y);
    const lit = Math.max(0, 1 - distP / 5.2);
    ctx.fillStyle = (x + y) % 2 ? cfg.floor : cfg.floorAlt;
    ctx.fillRect(p.x, p.y, CELL, CELL);
    ctx.fillStyle = "rgba(190,150,255,0.13)";
    ctx.fillRect(p.x, p.y, CELL, CELL);
    if (lit > 0) {
      ctx.fillStyle = "rgba(255,170,90," + (0.34 * lit).toFixed(3) + ")";
      ctx.fillRect(p.x, p.y, CELL, CELL);
    }
    // worn path stones where the player has walked
    if (state.trail.has(key)) {
      ctx.fillStyle = "rgba(255,205,140,0.16)";
      ctx.beginPath();
      ctx.ellipse(p.x + CELL / 2, p.y + CELL / 2, CELL * 0.30, CELL * 0.20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.chalk.has(key)) {
      ctx.strokeStyle = "rgba(170,240,255,0.9)"; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + 16, p.y + 16); ctx.lineTo(p.x + CELL - 16, p.y + CELL - 16);
      ctx.moveTo(p.x + CELL - 16, p.y + 16); ctx.lineTo(p.x + 16, p.y + CELL - 16);
      ctx.stroke();
    }
  }
  drawExitGate(ctx, state, t);
  for (const relic of state.relics) if (!relic.taken) drawRelic(ctx, state, relic, t);
  for (const oil of state.oils) if (!oil.taken) drawOilFlask(ctx, state, oil, t);
  drawWalls(ctx, state);
  for (const warden of state.wardens) drawWarden(ctx, state, warden, t);
  drawPlayer(ctx, state, t);
  drawFireflies(ctx, state, t);
  drawLanternLight(ctx, state, t);
  ctx.restore();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 16);
  ctx.strokeStyle = "rgba(255,190,120,0.45)"; ctx.lineWidth = 2; ctx.stroke();
}

function drawWalls(ctx, state) {
  const { maze, cfg } = state;
  const x0 = Math.max(0, Math.floor(state.camera.x) - 1);
  const y0 = Math.max(0, Math.floor(state.camera.y) - 1);
  const x1 = Math.min(maze.cols - 1, x0 + Math.ceil(VIEW.w / CELL) + 2);
  const y1 = Math.min(maze.rows - 1, y0 + Math.ceil(VIEW.h / CELL) + 2);
  ctx.lineCap = "round";
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const seen = state.explored.has(y * maze.cols + x) || state.revealAll;
    const p = cellScreen(state, x, y);
    const w = maze.walls[y][x];
    const segs = [];
    if (w[0]) segs.push([p.x, p.y, p.x + CELL, p.y]);
    if (w[1]) segs.push([p.x + CELL, p.y, p.x + CELL, p.y + CELL]);
    if (w[2]) segs.push([p.x, p.y + CELL, p.x + CELL, p.y + CELL]);
    if (w[3]) segs.push([p.x, p.y, p.x, p.y + CELL]);
    for (const s of segs) {
      ctx.globalAlpha = seen ? 1 : 0.42;
      ctx.strokeStyle = cfg.wall; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); ctx.stroke();
      ctx.strokeStyle = cfg.wallTop; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(s[0], s[1] - 2); ctx.lineTo(s[2], s[3] - 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (!seen) continue;
    // hedge blossoms on some wall corners
    if ((x * 7 + y * 13) % 5 === 0) {
      ctx.fillStyle = "rgba(255,150,180,0.8)";
      ctx.beginPath(); ctx.arc(p.x + 4, p.y + 4, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,210,150,0.8)";
      ctx.beginPath(); ctx.arc(p.x + 10, p.y + 2, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawExitGate(ctx, state, t) {
  const e = state.exit;
  if (!state.explored.has(e.y * state.maze.cols + e.x) && !state.revealAll) return;
  const p = cellScreen(state, e.x, e.y);
  const cx = p.x + CELL / 2, cy = p.y + CELL / 2;
  const unlocked = state.relicsLeft === 0;
  const pulse = 0.75 + 0.25 * Math.sin(t * 0.005);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, CELL * 1.15);
  glow.addColorStop(0, unlocked ? "rgba(140,255,190," + (0.75 * pulse) + ")" : "rgba(255,170,90,0.45)");
  glow.addColorStop(1, "rgba(120,255,180,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - CELL * 1.2, cy - CELL * 1.2, CELL * 2.4, CELL * 2.4);
  // arch
  ctx.strokeStyle = unlocked ? "#8dffc0" : "#ffb35c";
  ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 17, cy + 20); ctx.lineTo(cx - 17, cy - 6);
  ctx.arc(cx, cy - 6, 17, Math.PI, 0);
  ctx.lineTo(cx + 17, cy + 20);
  ctx.stroke();
  ctx.fillStyle = unlocked ? "rgba(160,255,205,0.85)" : "rgba(255,190,120,0.55)";
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy + 20); ctx.lineTo(cx - 12, cy - 6);
  ctx.arc(cx, cy - 6, 12, Math.PI, 0);
  ctx.lineTo(cx + 12, cy + 20); ctx.closePath(); ctx.fill();
  label(ctx, unlocked ? "EXIT OPEN" : "EXIT", cx, cy - 34, 15, unlocked ? "#a8ffc8" : "#ffd9a0", "center", "800");
  if (!unlocked) label(ctx, "🔒 " + state.relicsLeft, cx, cy + 2, 15, "#3a1e10", "center", "800");
}

function drawRelic(ctx, state, relic, t) {
  if (!state.explored.has(relic.y * state.maze.cols + relic.x) && !state.revealAll) return;
  const p = cellScreen(state, relic.x, relic.y);
  const cx = p.x + CELL / 2, cy = p.y + CELL / 2 + Math.sin(t * 0.004 + relic.phase) * 3;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 34);
  glow.addColorStop(0, "rgba(255,220,130,0.9)"); glow.addColorStop(1, "rgba(255,180,80,0)");
  ctx.fillStyle = glow; ctx.fillRect(cx - 36, cy - 36, 72, 72);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.0016 + relic.phase);
  ctx.fillStyle = "#ffd76b"; ctx.strokeStyle = "#fff3c0"; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 8 : 17, a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#fff8dc";
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
}

function drawOilFlask(ctx, state, oil, t) {
  if (!state.explored.has(oil.y * state.maze.cols + oil.x)) return;
  const p = cellScreen(state, oil.x, oil.y);
  const cx = p.x + CELL / 2, cy = p.y + CELL / 2 + Math.sin(t * 0.003 + oil.phase) * 2;
  ctx.fillStyle = "#7ad9ff"; ctx.strokeStyle = "#dff6ff"; ctx.lineWidth = 2;
  roundRect(ctx, cx - 8, cy - 6, 16, 20, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#dff6ff"; ctx.fillRect(cx - 4, cy - 13, 8, 8);
  label(ctx, "OIL", cx, cy + 24, 11, "#aee9ff", "center", "800");
}

function drawPlayer(ctx, state, t) {
  const p = cellScreen(state, state.player.x, state.player.y);
  const cx = p.x + CELL / 2, cy = p.y + CELL / 2;
  const bob = state.player.moving ? Math.sin(t * 0.02) * 2.2 : Math.sin(t * 0.004) * 1;
  // cloak
  ctx.fillStyle = "#ff8a5c";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 20 + bob);
  ctx.quadraticCurveTo(cx + 16, cy - 2 + bob, cx + 13, cy + 20);
  ctx.quadraticCurveTo(cx, cy + 25, cx - 13, cy + 20);
  ctx.quadraticCurveTo(cx - 16, cy - 2 + bob, cx, cy - 20 + bob);
  ctx.fill();
  ctx.fillStyle = "#ffd9b0";
  ctx.beginPath(); ctx.arc(cx, cy - 11 + bob, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#5e2a4a";
  ctx.beginPath(); ctx.arc(cx, cy - 14 + bob, 9.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2c1630";
  ctx.beginPath(); ctx.arc(cx - 3.4, cy - 10 + bob, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.4, cy - 10 + bob, 1.7, 0, Math.PI * 2); ctx.fill();
  // lantern in hand, toward aim
  const lx = cx + Math.cos(state.aimAngle) * 20, ly = cy + 4 + Math.sin(state.aimAngle) * 14 + bob;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 46);
  glow.addColorStop(0, "rgba(255,230,160,0.95)"); glow.addColorStop(1, "rgba(255,180,80,0)");
  ctx.fillStyle = glow; ctx.fillRect(lx - 48, ly - 48, 96, 96);
  ctx.strokeStyle = "#ffe9b0"; ctx.lineWidth = 2.5;
  roundRect(ctx, lx - 7, ly - 9, 14, 18, 4); ctx.stroke();
  ctx.fillStyle = "#ffcf6b";
  ctx.beginPath(); ctx.arc(lx, ly, 4.6 + Math.sin(t * 0.012) * 0.8, 0, Math.PI * 2); ctx.fill();
  label(ctx, "YOU", cx, cy - 34 + bob, 12, "#ffe9c0", "center", "800");
}

function drawWarden(ctx, state, warden, t) {
  const key = Math.round(warden.y) * state.maze.cols + Math.round(warden.x);
  if (!state.explored.has(key) && !state.revealAll) return;
  const p = cellScreen(state, warden.x, warden.y);
  const cx = p.x + CELL / 2, cy = p.y + CELL / 2 + Math.sin(t * 0.006 + warden.phase) * 2.5;
  const chasing = warden.mode === "chase";
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 44);
  glow.addColorStop(0, chasing ? "rgba(255,80,90,0.55)" : "rgba(150,90,255,0.40)");
  glow.addColorStop(1, "rgba(150,90,255,0)");
  ctx.fillStyle = glow; ctx.fillRect(cx - 46, cy - 46, 92, 92);
  ctx.fillStyle = chasing ? "#7a1e3e" : "#3c2a6e";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22);
  ctx.quadraticCurveTo(cx + 17, cy - 4, cx + 14, cy + 20);
  ctx.quadraticCurveTo(cx + 7, cy + 14, cx, cy + 21);
  ctx.quadraticCurveTo(cx - 7, cy + 14, cx - 14, cy + 20);
  ctx.quadraticCurveTo(cx - 17, cy - 4, cx, cy - 22);
  ctx.fill();
  ctx.strokeStyle = chasing ? "#ff7a8a" : "#b49aff"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = chasing ? "#ff5566" : "#cdb8ff";
  ctx.beginPath(); ctx.arc(cx - 5, cy - 9, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 5, cy - 9, 3, 0, Math.PI * 2); ctx.fill();
  if (chasing) label(ctx, "!", cx, cy - 36, 24, "#ff8a96", "center", "900");
}

function drawFireflies(ctx, state, t) {
  for (const f of state.fireflies) {
    const p = cellScreen(state, f.x, f.y);
    if (p.x < VIEW.x - 20 || p.x > VIEW.x + VIEW.w + 20 || p.y < VIEW.y - 20 || p.y > VIEW.y + VIEW.h + 20) continue;
    const a = 0.25 + 0.75 * Math.abs(Math.sin(t * 0.002 + f.phase));
    ctx.fillStyle = "rgba(255,230,150," + (0.8 * a).toFixed(3) + ")";
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const s of state.sparks) {
    const p = cellScreen(state, s.x, s.y);
    ctx.fillStyle = "rgba(255,220,140," + Math.max(0, s.life).toFixed(3) + ")";
    ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawLanternLight(ctx, state, t) {
  const p = cellScreen(state, state.player.x, state.player.y);
  const cx = p.x + CELL / 2, cy = p.y + CELL / 2;
  const flicker = 1 + Math.sin(t * 0.011) * 0.02 + Math.sin(t * 0.037) * 0.012;
  const radius = CELL * (4.6 + state.oilRatio * 1.6) * flicker;
  const dark = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
  dark.addColorStop(0, "rgba(8,4,20,0)");
  dark.addColorStop(0.72, "rgba(8,4,20,0.14)");
  dark.addColorStop(1, "rgba(6,3,16,0.52)");
  ctx.fillStyle = dark;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const warm = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius * 0.8);
  warm.addColorStop(0, "rgba(255,190,110,0.20)");
  warm.addColorStop(1, "rgba(255,160,80,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
}

export function drawMinimap(ctx, state, t) {
  const box = { x: PANEL.x + 18, y: 298, w: PANEL.w - 36, h: 206 };
  panel(ctx, PANEL.x, 252, PANEL.w, 300);
  label(ctx, "🗺  MAP — FILLS AS YOU WALK", PANEL.x + 20, 276, 17, "#ffd9a0");
  const { maze } = state;
  const cw = box.w / maze.cols, ch = box.h / maze.rows;
  const s = Math.min(cw, ch);
  const ox = box.x + (box.w - s * maze.cols) / 2;
  const oy = box.y + (box.h - s * maze.rows) / 2;
  ctx.fillStyle = "#120b24";
  ctx.fillRect(ox - 4, oy - 4, s * maze.cols + 8, s * maze.rows + 8);
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const key = y * maze.cols + x;
    if (!state.explored.has(key) && !state.revealAll) continue;
    ctx.fillStyle = state.trail.has(key) ? "#8a5a3a" : "#4a3670";
    ctx.fillRect(ox + x * s, oy + y * s, s, s);
    ctx.strokeStyle = "rgba(230,200,255,0.75)";
    ctx.lineWidth = 1.4;
    const w = maze.walls[y][x];
    ctx.beginPath();
    if (w[0]) { ctx.moveTo(ox + x * s, oy + y * s); ctx.lineTo(ox + (x + 1) * s, oy + y * s); }
    if (w[1]) { ctx.moveTo(ox + (x + 1) * s, oy + y * s); ctx.lineTo(ox + (x + 1) * s, oy + (y + 1) * s); }
    if (w[2]) { ctx.moveTo(ox + x * s, oy + (y + 1) * s); ctx.lineTo(ox + (x + 1) * s, oy + (y + 1) * s); }
    if (w[3]) { ctx.moveTo(ox + x * s, oy + y * s); ctx.lineTo(ox + x * s, oy + (y + 1) * s); }
    ctx.stroke();
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * s, oy + (cy + 0.5) * s, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const r of state.relics) if (!r.taken && state.explored.has(r.y * maze.cols + r.x)) dot(r.x, r.y, "#ffd76b", 4);
  if (state.explored.has(state.exit.y * maze.cols + state.exit.x) || state.revealAll) {
    dot(state.exit.x, state.exit.y, state.relicsLeft === 0 ? "#7dffb0" : "#ffb35c", 6);
    label(ctx, "EXIT", Math.min(ox + s * maze.cols - 20, Math.max(ox + 20, ox + (state.exit.x + 0.5) * s)),
      Math.max(oy + 10, oy + state.exit.y * s - 9), 12,
      state.relicsLeft === 0 ? "#a8ffc8" : "#ffd9a0", "center", "800");
  }
  for (const w of state.wardens) if (state.explored.has(Math.round(w.y) * maze.cols + Math.round(w.x))) dot(w.x, w.y, "#ff6677", 4);
  const pulse = 5 + Math.sin(t * 0.008) * 1.4;
  dot(state.player.x, state.player.y, "#ffffff", pulse);
  dot(state.player.x, state.player.y, "#ff8a5c", 3.4);
  const pct = Math.round(100 * state.explored.size / (maze.cols * maze.rows));
  label(ctx, "Explored " + pct + "%  •  " + maze.cols + "×" + maze.rows + " maze",
    PANEL.x + PANEL.w / 2, 532, 15, "#cdb8ff", "center");
}

export function drawHud(ctx, state, t) {
  // top bar
  panel(ctx, 24, 18, 1232, 60, "rgba(24,14,44,0.92)");
  label(ctx, "🏮 LENTERA SENJA", 48, 48, 27, "#ffe3ae", "left", "900");
  label(ctx, "Level " + (state.levelIndex + 1) + " — " + state.cfg.name, 330, 48, 18, "#cdb8ff");
  const stat = (x, icon, name, value, color) => {
    label(ctx, icon + " " + name, x, 36, 13, "#9a86c8", "center", "700");
    label(ctx, value, x, 59, 23, color, "center", "900");
  };
  stat(806, "⏱", "TIME", formatTime(state.elapsed), "#ffffff");
  stat(902, "👣", "STEPS", String(state.steps), "#ffffff");
  stat(998, "✦", "RELICS", (state.relicsTotal - state.relicsLeft) + "/" + state.relicsTotal, "#ffd76b");
  stat(1094, "★", "SCORE", String(state.score), "#a8ffc8");
  stat(1184, "♥", "LIVES", state.lives + " ♥", "#ff8a96");

  // objective + oil panel
  panel(ctx, PANEL.x, VIEW.y, PANEL.w, 146);
  label(ctx, "🎯 OBJECTIVE", PANEL.x + 20, VIEW.y + 26, 17, "#ffd9a0");
  const obj = state.relicsLeft > 0
    ? "Collect " + state.relicsLeft + " more Sun Relic" + (state.relicsLeft > 1 ? "s" : "") + ",\nthen reach the glowing EXIT gate."
    : "Gate unlocked! Reach the green\nEXIT gate before the oil dies.";
  obj.split("\n").forEach((line, i) =>
    label(ctx, line, PANEL.x + 20, VIEW.y + 54 + i * 24, 18, "#f4eaff", "left", "600"));
  label(ctx, "🪔 LANTERN OIL", PANEL.x + 20, VIEW.y + 112, 14, "#9a86c8");
  label(ctx, formatTime(state.oilLeft), PANEL.x + PANEL.w - 20, VIEW.y + 112, 18,
    state.oilRatio < 0.25 ? "#ff8a96" : "#ffd76b", "right", "900");
  roundRect(ctx, PANEL.x + 20, VIEW.y + 124, PANEL.w - 40, 12, 6);
  ctx.fillStyle = "#2c1e4c"; ctx.fill();
  const oilW = (PANEL.w - 40) * Math.max(0, Math.min(1, state.oilRatio));
  if (oilW > 4) {
    const og = ctx.createLinearGradient(PANEL.x + 20, 0, PANEL.x + PANEL.w - 20, 0);
    og.addColorStop(0, "#ff8a5c"); og.addColorStop(1, "#ffd76b");
    roundRect(ctx, PANEL.x + 20, VIEW.y + 124, oilW, 12, 6);
    ctx.fillStyle = og; ctx.fill();
  }

  drawMinimap(ctx, state, t);

  // tools + controls panel
  panel(ctx, PANEL.x, 566, PANEL.w, 210);
  label(ctx, "🧰 TOOLS  (wrong turns cost oil!)", PANEL.x + 20, 592, 16, "#ffd9a0");
  const tools = [
    ["C  Chalk mark", "mark a dead end  ×" + state.chalkLeft],
    ["Space  Compass", "ping nearest relic  ×" + state.compassLeft],
    ["Shift  Sprint", "fast, burns oil ×2"],
    ["Click corridor", "walk there (pathfinds)"],
    ["WASD / Arrows", "move  •  P pause  •  M mute"],
  ];
  tools.forEach((row, i) => {
    label(ctx, row[0], PANEL.x + 20, 622 + i * 29, 16, "#f4eaff", "left", "700");
    label(ctx, row[1], PANEL.x + PANEL.w - 18, 622 + i * 29, 14, "#b8a4e0", "right", "600");
  });
  if (state.compassTarget && t < state.compassUntil) {
    const ang = Math.atan2(state.compassTarget.y - state.player.y, state.compassTarget.x - state.player.x);
    label(ctx, "🧭 relic " + ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"][
      ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8], PANEL.x + PANEL.w / 2, 552, 18, "#aee9ff", "center", "800");
  }
  if (state.message && t < state.messageUntil) {
    panel(ctx, VIEW.x + 70, VIEW.y + VIEW.h - 74, VIEW.w - 140, 52, "rgba(40,20,60,0.94)");
    label(ctx, state.message, VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h - 48, 19, "#ffe9c0", "center", "800");
  }
}

export function drawButton(ctx, btn, hover) {
  const g = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  g.addColorStop(0, hover ? "#ffb35c" : "#ff9a4c");
  g.addColorStop(1, hover ? "#ff8a5c" : "#e86a4a");
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = "#ffe3ae"; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, btn.text, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, 24, "#2c1408", "center", "900");
}

export function drawTitle(ctx, state, t) {
  drawMazeCells(ctx, state, t);
  ctx.fillStyle = "rgba(14,7,30,0.62)";
  ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 290, 96, 700, 560, "rgba(26,14,50,0.94)");
  label(ctx, "🏮", 640, 168, 54, "#ffd76b", "center");
  label(ctx, "LENTERA SENJA", 640, 232, 64, "#ffe3ae", "center", "900");
  label(ctx, "the twilight lantern maze", 640, 278, 24, "#cdb8ff", "center", "600");
  const lines = [
    "Dusk is falling on five hedge gardens. Your lantern is the only light,",
    "the map fills in as you walk, and the wardens patrol the dark.",
    "",
    "✦  Collect every Sun Relic to unlock the glowing EXIT gate",
    "🗺  Watch the minimap fill — chalk-mark the dead ends (C)",
    "⏱  Every run is timed and counted: steps, oil and score",
    "👁  Wardens chase what they see — sprint (Shift) or break sight",
  ];
  lines.forEach((line, i) =>
    label(ctx, line, 640, 330 + i * 31, 19, i < 2 ? "#e8dcff" : "#ffd9a0", "center", i < 2 ? "600" : "700"));
  drawButton(ctx, state.buttons.start, state.hover === "start");
  label(ctx, "WASD / Arrows move  •  Click a corridor to walk there  •  Space compass  •  P pause",
    640, 622, 16, "#9a86c8", "center", "600");
}

export function drawEndScreen(ctx, state, t, won) {
  drawMazeCells(ctx, state, t);
  drawMinimap(ctx, state, t);
  ctx.fillStyle = "rgba(14,7,30,0.58)";
  ctx.fillRect(0, 0, 904, 800);
  panel(ctx, 170, 150, 560, 470, "rgba(26,14,50,0.95)");
  label(ctx, won ? "🌅" : "🌑", 450, 222, 56, "#ffd76b", "center");
  label(ctx, won ? (state.levelIndex >= 4 ? "DAWN BREAKS!" : "GATE REACHED!") : "THE LANTERN DIES",
    450, 288, 44, won ? "#a8ffc8" : "#ff8a96", "center", "900");
  label(ctx, won
    ? "Level " + (state.levelIndex + 1) + " cleared — " + state.cfg.name
    : state.loseReason, 450, 332, 19, "#e8dcff", "center", "600");
  const rows = [
    ["⏱  Time", formatTime(state.elapsed)],
    ["👣  Steps counted", String(state.steps) + "  (par " + state.parSteps + ")"],
    ["✦  Sun Relics", (state.relicsTotal - state.relicsLeft) + " / " + state.relicsTotal],
    ["🗺  Map explored", Math.round(100 * state.explored.size / (state.maze.cols * state.maze.rows)) + "%"],
    ["★  Score", String(state.score)],
  ];
  rows.forEach((row, i) => {
    label(ctx, row[0], 270, 372 + i * 36, 20, "#cdb8ff");
    label(ctx, row[1], 630, 372 + i * 36, 22, "#ffffff", "right", "900");
  });
  drawButton(ctx, state.buttons.next, state.hover === "next");
}

export function drawPaused(ctx, state, t) {
  ctx.fillStyle = "rgba(14,7,30,0.66)";
  ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 440, 300, 400, 200, "rgba(26,14,50,0.95)");
  label(ctx, "⏸  PAUSED", 640, 368, 42, "#ffe3ae", "center", "900");
  label(ctx, "Press P or click to keep walking", 640, 428, 19, "#cdb8ff", "center", "600");
}

export function drawScene(ctx, state, t) {
  drawBackdrop(ctx, state, t);
  if (state.screen === "title") { drawTitle(ctx, state, t); return; }
  drawMazeCells(ctx, state, t);
  drawHud(ctx, state, t);
  if (state.screen === "won") drawEndScreen(ctx, state, t, true);
  else if (state.screen === "lost") drawEndScreen(ctx, state, t, false);
  else if (state.screen === "paused") drawPaused(ctx, state, t);
}
