// The glass cockpit overlay: compass ribbon, speed and altitude tapes,
// fuel/hull/throttle bars, objective marker and warnings. Everything is big
// and high-contrast so it reads at a glance — in play and in screenshots.

import { clamp } from "./world.js";

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const PANEL = "rgba(10, 14, 22, 0.62)";
const EDGE = "rgba(255, 205, 140, 0.45)";
const AMBER = "#ffb35c";
const CREAM = "#ffe9c4";
const TEAL = "#9fd8d2";

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(h, w * clamp(frac, 0, 1)), h, h / 2);
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.font = `700 ${h + 3}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText(label, x, y - 5);
  ctx.textAlign = "right";
  ctx.fillText(value, x + w, y - 5);
}

export function drawHud(ctx, w, h, state) {
  const p = state.plane;
  const knots = Math.round(p.speed * 1.944);
  const feet = Math.max(0, Math.round(p.y * 3.281));
  const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  const s = Math.min(w / 1280, h / 800) || 1;
  ctx.save();
  ctx.textBaseline = "alphabetic";

  // --- compass ribbon -----------------------------------------------------
  const cw = 430 * s, cx = w / 2 - cw / 2, cy = 14 * s;
  panel(ctx, cx, cy, cw, 52 * s);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx + 4, cy + 3, cw - 8, 46 * s, 9);
  ctx.clip();
  const pxPerDeg = cw / 110;
  const points = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const x = w / 2 + (deg - headingDeg + (deg - headingDeg > 180 ? -360 : deg - headingDeg < -180 ? 360 : 0)) * pxPerDeg;
    if (x < cx + 8 || x > cx + cw - 8) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? AMBER : "rgba(255,233,196,0.55)";
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, cy + 34 * s);
    ctx.lineTo(x, cy + (major ? 22 : 28) * s);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = deg === 0 ? "#ff8a5c" : CREAM;
      ctx.font = `800 ${19 * s}px ${FONT}`;
      ctx.fillText(points[deg], x, cy + 20 * s);
    } else if (deg % 30 === 0) {
      ctx.fillStyle = "rgba(255,233,196,0.75)";
      ctx.font = `700 ${13 * s}px ${FONT}`;
      ctx.fillText(String(deg / 10), x, cy + 19 * s);
    }
  }
  ctx.restore();
  // Lubber line + digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8 * s, cy + 48 * s);
  ctx.lineTo(w / 2 + 8 * s, cy + 48 * s);
  ctx.lineTo(w / 2, cy + 36 * s);
  ctx.closePath();
  ctx.fill();
  ctx.font = `800 ${17 * s}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(10,14,22,0.75)";
  const hdgText = `${String(Math.round(headingDeg)).padStart(3, "0")}°`;
  ctx.fillRect(w / 2 - 34 * s, cy + 50 * s, 68 * s, 24 * s);
  ctx.fillStyle = CREAM;
  ctx.fillText(hdgText, w / 2, cy + 68 * s);

  // --- speed tape (left) ---------------------------------------------------
  tape(ctx, 16 * s, h * 0.3, 92 * s, h * 0.4, knots, 20, "KT", AMBER, s,
       knots < 62 ? "#ff6a55" : AMBER);
  // --- altitude tape (right) ----------------------------------------------
  tape(ctx, w - 108 * s, h * 0.3, 92 * s, h * 0.4, feet, 200, "FT", TEAL, s, TEAL);
  // Vertical speed under the altitude tape.
  const vsFpm = Math.round(p.vspeed * 196.85 / 50) * 50;
  ctx.font = `800 ${17 * s}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = vsFpm < -700 ? "#ff6a55" : CREAM;
  ctx.fillText(`${vsFpm >= 0 ? "▲" : "▼"} ${Math.abs(vsFpm)} fpm`, w - 62 * s, h * 0.3 + h * 0.4 + 26 * s);

  // --- bottom-left: fuel, hull, throttle -----------------------------------
  const bw = 230 * s, bx = 18 * s, by = h - 118 * s;
  panel(ctx, bx - 10 * s, by - 34 * s, bw + 20 * s, 128 * s);
  bar(ctx, bx, by, bw, 13 * s, p.fuel / 100,
      p.fuel < 22 ? "#ff6a55" : "#ffd98f", "FUEL", `${Math.round(p.fuel)}%`);
  bar(ctx, bx, by + 42 * s, bw, 13 * s, p.hull / 100,
      p.hull < 40 ? "#ff6a55" : "#7fd8a4", "HULL", `${Math.round(p.hull)}%`);
  bar(ctx, bx, by + 84 * s, bw, 13 * s, p.throttle, AMBER, "THROTTLE",
      `${Math.round(p.throttle * 100)}%`);

  // --- top-left: score and combo -------------------------------------------
  panel(ctx, 16 * s, 14 * s, 262 * s, 86 * s);
  ctx.textAlign = "left";
  ctx.fillStyle = TEAL;
  ctx.font = `700 ${13 * s}px ${FONT}`;
  ctx.fillText("SCORE", 32 * s, 40 * s);
  ctx.fillStyle = CREAM;
  ctx.font = `800 ${34 * s}px ${FONT}`;
  ctx.fillText(state.score.toLocaleString("en-US"), 32 * s, 76 * s);
  if (state.combo > 1) {
    ctx.fillStyle = AMBER;
    ctx.font = `800 ${17 * s}px ${FONT}`;
    ctx.fillText(`×${state.combo} COMBO`, 156 * s, 76 * s);
  }
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  ctx.fillStyle = "rgba(255,233,196,0.8)";
  ctx.font = `700 ${16 * s}px ${FONT}`;
  ctx.fillText(`${mins}:${String(secs).padStart(2, "0")}`, 32 * s, 96 * s);

  // --- top-right: objective -------------------------------------------------
  const obj = state.objectives[state.objectiveIndex];
  panel(ctx, w - 316 * s, 14 * s, 300 * s, 86 * s);
  ctx.textAlign = "left";
  ctx.fillStyle = TEAL;
  ctx.font = `700 ${13 * s}px ${FONT}`;
  ctx.fillText(state.mission.name.toUpperCase(), w - 300 * s, 40 * s);
  ctx.fillStyle = CREAM;
  ctx.font = `800 ${18 * s}px ${FONT}`;
  const label = obj ? obj.label : "Sortie complete";
  wrapText(ctx, label, w - 300 * s, 64 * s, 272 * s, 21 * s, 2);
  if (obj) {
    const tx = obj.kind === "land" ? obj.field.x : obj.x;
    const tz = obj.kind === "land" ? obj.field.z : obj.z;
    const dist = Math.round(Math.hypot(tx - p.x, tz - p.z));
    ctx.fillStyle = AMBER;
    ctx.font = `800 ${16 * s}px ${FONT}`;
    ctx.fillText(`${dist.toLocaleString("en-US")} m`, w - 300 * s, 94 * s);
    // Progress pips.
    const total = state.objectives.length;
    for (let i = 0; i < total; i++) {
      ctx.beginPath();
      ctx.arc(w - 210 * s + i * 17 * s, 88 * s, 5.5 * s, 0, Math.PI * 2);
      ctx.fillStyle = i < state.objectiveIndex ? "#7fd8a4"
        : i === state.objectiveIndex ? AMBER : "rgba(255,255,255,0.25)";
      ctx.fill();
    }
  }

  // --- centre reticle --------------------------------------------------------
  ctx.strokeStyle = "rgba(255,233,196,0.85)";
  ctx.lineWidth = 2;
  const rx = w / 2, ry = h * 0.46, rr = 17 * s;
  ctx.beginPath();
  ctx.arc(rx, ry, rr, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rx, ry, rr, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rx, ry, 2.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = AMBER;
  ctx.fill();

  // --- objective marker (projected by the renderer into state.marker) -------
  if (state.marker) {
    const m = state.marker;
    const mx = clamp(m.x, 60 * s, w - 60 * s);
    const my = clamp(m.y, 110 * s, h - 150 * s);
    const off = mx !== m.x || my !== m.y || m.behind;
    ctx.save();
    ctx.translate(mx, my);
    if (off) {
      const ang = Math.atan2(m.y - h / 2, m.x - w / 2) + (m.behind ? Math.PI : 0);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(20 * s, 0);
      ctx.lineTo(-8 * s, -11 * s);
      ctx.lineTo(-8 * s, 11 * s);
      ctx.closePath();
      ctx.fillStyle = AMBER;
      ctx.fill();
    } else {
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 3;
      ctx.strokeRect(-11 * s, -11 * s, 22 * s, 22 * s);
    }
    ctx.restore();
    ctx.fillStyle = CREAM;
    ctx.font = `800 ${15 * s}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(m.dist)} m`, mx, my + 34 * s);
  }

  // --- warnings ---------------------------------------------------------------
  const warnings = [];
  if (p.stall > 0.45 && !p.grounded) warnings.push(["STALL", "#ff5148"]);
  else if (state.terrainWarning) warnings.push(["TERRAIN — PULL UP", "#ff5148"]);
  if (p.fuel < 22 && p.fuel > 0) warnings.push(["LOW FUEL", "#ffb35c"]);
  if (p.fuel <= 0) warnings.push(["ENGINE STARVED — GLIDE HOME", "#ff5148"]);
  if (p.hull < 40 && p.hull > 0) warnings.push(["HULL CRITICAL", "#ff5148"]);
  warnings.slice(0, 2).forEach(([text, color], i) => {
    const blink = Math.floor(state.time * 2.4) % 2 === 0;
    if (!blink && i === 0) return;
    ctx.font = `800 ${26 * s}px ${FONT}`;
    const tw = ctx.measureText(text).width + 44 * s;
    const x = w / 2 - tw / 2, y = h * 0.2 + i * 46 * s;
    ctx.beginPath();
    ctx.roundRect(x, y, tw, 38 * s, 9);
    ctx.fillStyle = "rgba(40,8,6,0.72)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.fillText(text, w / 2, y + 27 * s);
  });

  // --- transient message (ring hit, pickup…) ----------------------------------
  if (state.message && state.time < state.messageUntil) {
    const fade = clamp((state.messageUntil - state.time) / 0.5, 0, 1);
    ctx.globalAlpha = fade;
    ctx.font = `800 ${34 * s}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe9c4";
    ctx.shadowColor = "rgba(255,150,60,0.9)";
    ctx.shadowBlur = 18;
    ctx.fillText(state.message, w / 2, h * 0.3);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function tape(ctx, x, y, w, h, value, step, unit, color, s, valueColor) {
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 9);
  ctx.clip();
  const pxPerUnit = (h * 0.62) / (step * 4);
  const midY = y + h / 2;
  ctx.textAlign = "center";
  const first = Math.floor((value - step * 5) / step) * step;
  for (let v = first; v <= value + step * 5; v += step) {
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    if (ty < y + 8 || ty > y + h - 8) continue;
    ctx.strokeStyle = "rgba(255,233,196,0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.62, ty);
    ctx.lineTo(x + w * 0.8, ty);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,233,196,0.85)";
    ctx.font = `700 ${15 * s}px ${FONT}`;
    ctx.fillText(String(v), x + w * 0.34, ty + 5 * s);
  }
  ctx.restore();
  // Current value box.
  ctx.beginPath();
  ctx.roundRect(x + 5 * s, y + h / 2 - 21 * s, w - 10 * s, 42 * s, 8);
  ctx.fillStyle = "rgba(8,10,16,0.92)";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = valueColor;
  ctx.font = `800 ${25 * s}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(String(value), x + w / 2, y + h / 2 + 2 * s);
  ctx.font = `700 ${12 * s}px ${FONT}`;
  ctx.fillStyle = "rgba(255,233,196,0.8)";
  ctx.fillText(unit, x + w / 2, y + h / 2 + 17 * s);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}
