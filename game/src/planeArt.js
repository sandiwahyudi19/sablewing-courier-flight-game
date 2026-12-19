// The Sablewing herself: a cream-and-ember high-wing mailplane drawn in
// vector shapes from the chase camera, plus the cockpit interior for the
// second camera. Banking, prop blur, nav lights and wingtip vapour are all
// driven by the live flight state.

function roundedWing(ctx, dir, s, lift) {
  // One wing: tapered, slightly swept, with an ember tip and aileron line.
  ctx.beginPath();
  ctx.moveTo(dir * 6 * s, -2 * s);
  ctx.lineTo(dir * 148 * s, (-14 - lift) * s);
  ctx.quadraticCurveTo(dir * 160 * s, (-12 - lift) * s, dir * 158 * s, (-2 - lift) * s);
  ctx.lineTo(dir * 150 * s, (8 - lift) * s);
  ctx.lineTo(dir * 8 * s, 14 * s);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -16 * s, 0, 16 * s);
  g.addColorStop(0, "#f7ead2");
  g.addColorStop(0.55, "#e8d3ae");
  g.addColorStop(1, "#c9a877");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(90,55,30,0.55)";
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();
  // Ember tip band.
  ctx.beginPath();
  ctx.moveTo(dir * 128 * s, (-12.5 - lift) * s);
  ctx.lineTo(dir * 148 * s, (-14 - lift) * s);
  ctx.quadraticCurveTo(dir * 160 * s, (-12 - lift) * s, dir * 158 * s, (-2 - lift) * s);
  ctx.lineTo(dir * 150 * s, (8 - lift) * s);
  ctx.lineTo(dir * 128 * s, (6.5 - lift) * s);
  ctx.closePath();
  ctx.fillStyle = "#d95f2e";
  ctx.fill();
  // Aileron hinge.
  ctx.beginPath();
  ctx.moveTo(dir * 92 * s, (7 - lift * 0.7) * s);
  ctx.lineTo(dir * 146 * s, (3 - lift) * s);
  ctx.strokeStyle = "rgba(90,55,30,0.4)";
  ctx.lineWidth = 1.1 * s;
  ctx.stroke();
  // Wing strut down to the fuselage.
  ctx.beginPath();
  ctx.moveTo(dir * 74 * s, (4 - lift * 0.55) * s);
  ctx.lineTo(dir * 13 * s, 34 * s);
  ctx.strokeStyle = "#8a5a34";
  ctx.lineWidth = 3.2 * s;
  ctx.stroke();
}

export function drawAircraft(ctx, x, y, s, view) {
  const { bank, pitchVis, propAngle, throttle, parcel, time, hull } = view;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  ctx.scale(1, 1 - Math.abs(pitchVis) * 0.18);
  ctx.translate(0, pitchVis * 26 * s);

  // Soft shadow blob is drawn on the terrain by the renderer; here we draw
  // exhaust puffs trailing from the cowl.
  for (let i = 0; i < 5; i++) {
    const t = (time * 2.2 + i / 5) % 1;
    ctx.beginPath();
    ctx.arc((10 + t * 6) * s, (26 + t * 52) * s, (3 + t * 9) * s, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(240,230,220,${0.16 * (1 - t) * (0.4 + throttle)})`;
    ctx.fill();
  }

  const lift = Math.abs(bank) * 16;
  roundedWing(ctx, -1, s, lift);
  roundedWing(ctx, 1, s, lift);

  // Tailplane and fin, behind the fuselage from this angle.
  ctx.beginPath();
  ctx.moveTo(-52 * s, 88 * s);
  ctx.lineTo(52 * s, 88 * s);
  ctx.lineTo(44 * s, 102 * s);
  ctx.lineTo(-44 * s, 102 * s);
  ctx.closePath();
  ctx.fillStyle = "#e8d3ae";
  ctx.fill();
  ctx.strokeStyle = "rgba(90,55,30,0.5)";
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-4 * s, 104 * s);
  ctx.lineTo(0, 62 * s);
  ctx.lineTo(5 * s, 104 * s);
  ctx.closePath();
  ctx.fillStyle = "#d95f2e";
  ctx.fill();

  // Fuselage: a tapered teardrop from cowl (top) to tail (bottom).
  const body = ctx.createLinearGradient(-20 * s, 0, 20 * s, 0);
  body.addColorStop(0, "#b98d5a");
  body.addColorStop(0.28, "#f3e2c2");
  body.addColorStop(0.52, "#fff6e0");
  body.addColorStop(0.78, "#e2c491");
  body.addColorStop(1, "#a87c4c");
  ctx.beginPath();
  ctx.moveTo(0, -58 * s);
  ctx.bezierCurveTo(19 * s, -52 * s, 21 * s, -18 * s, 17 * s, 18 * s);
  ctx.bezierCurveTo(13 * s, 52 * s, 7 * s, 84 * s, 3 * s, 102 * s);
  ctx.lineTo(-3 * s, 102 * s);
  ctx.bezierCurveTo(-7 * s, 84 * s, -13 * s, 52 * s, -17 * s, 18 * s);
  ctx.bezierCurveTo(-21 * s, -18 * s, -19 * s, -52 * s, 0, -58 * s);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = "rgba(90,55,30,0.6)";
  ctx.lineWidth = 1.4 * s;
  ctx.stroke();

  // Ember cheatline along the flank.
  ctx.beginPath();
  ctx.moveTo(-18 * s, -6 * s);
  ctx.quadraticCurveTo(0, 4 * s, 18 * s, -6 * s);
  ctx.lineTo(16 * s, 6 * s);
  ctx.quadraticCurveTo(0, 15 * s, -16 * s, 6 * s);
  ctx.closePath();
  ctx.fillStyle = "#d95f2e";
  ctx.fill();

  // Canopy with a dawn glint.
  const canopy = ctx.createLinearGradient(-12 * s, -34 * s, 12 * s, 2 * s);
  canopy.addColorStop(0, "#bfe6ea");
  canopy.addColorStop(0.45, "#4d7d96");
  canopy.addColorStop(1, "#274b63");
  ctx.beginPath();
  ctx.moveTo(0, -38 * s);
  ctx.bezierCurveTo(12 * s, -34 * s, 13 * s, -10 * s, 9 * s, 2 * s);
  ctx.quadraticCurveTo(0, 7 * s, -9 * s, 2 * s);
  ctx.bezierCurveTo(-13 * s, -10 * s, -12 * s, -34 * s, 0, -38 * s);
  ctx.closePath();
  ctx.fillStyle = canopy;
  ctx.fill();
  ctx.strokeStyle = "rgba(30,40,55,0.8)";
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-4.5 * s, -24 * s, 3.4 * s, 9 * s, 0.25, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.fill();
  // Pilot's head and scarf.
  ctx.beginPath();
  ctx.arc(0, -14 * s, 5.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = "#7a4a2c";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(2 * s, -9 * s);
  ctx.quadraticCurveTo(13 * s, -2 * s + Math.sin(time * 9) * 2 * s, 9 * s, 8 * s);
  ctx.quadraticCurveTo(4 * s, 2 * s, 0, -6 * s);
  ctx.closePath();
  ctx.fillStyle = "#2e8b8b";
  ctx.fill();

  // Engine cowl and spinning prop disc.
  ctx.beginPath();
  ctx.ellipse(0, -54 * s, 15 * s, 9 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#8a5a34";
  ctx.fill();
  ctx.strokeStyle = "rgba(60,35,18,0.7)";
  ctx.stroke();
  const blur = 0.1 + throttle * 0.16;
  ctx.beginPath();
  ctx.ellipse(0, -60 * s, 56 * s, 7.5 * s, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(40,32,28,${blur})`;
  ctx.fill();
  for (let i = 0; i < 2; i++) {
    const a = propAngle + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(0, -60 * s);
    ctx.lineTo(Math.cos(a) * 55 * s, -60 * s + Math.sin(a) * 7 * s);
    ctx.strokeStyle = "rgba(35,26,22,0.75)";
    ctx.lineWidth = 4.4 * s;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, -60 * s, 5 * s, 0, Math.PI * 2);
  ctx.fillStyle = "#d95f2e";
  ctx.fill();

  // Fixed gear legs and spats peeking below the wings.
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 12 * s, 26 * s);
    ctx.lineTo(dir * 30 * s, 52 * s);
    ctx.strokeStyle = "#6e4525";
    ctx.lineWidth = 4 * s;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(dir * 32 * s, 56 * s, 6 * s, 11 * s, dir * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = "#3a2c22";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(dir * 32 * s, 52 * s, 6.5 * s, 6 * s, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = "#d95f2e";
    ctx.fill();
  }

  // The mail parcel slung under the belly on the courier sortie.
  if (parcel) {
    ctx.save();
    ctx.translate(0, 34 * s);
    ctx.rotate(Math.sin(time * 2.4) * 0.05);
    ctx.fillStyle = "#b9854d";
    ctx.fillRect(-13 * s, -8 * s, 26 * s, 18 * s);
    ctx.strokeStyle = "#7a5326";
    ctx.lineWidth = 1.6 * s;
    ctx.strokeRect(-13 * s, -8 * s, 26 * s, 18 * s);
    ctx.beginPath();
    ctx.moveTo(-13 * s, 1 * s); ctx.lineTo(13 * s, 1 * s);
    ctx.moveTo(0, -8 * s); ctx.lineTo(0, 10 * s);
    ctx.stroke();
    ctx.fillStyle = "#f6ead8";
    ctx.fillRect(3 * s, -5 * s, 8 * s, 6 * s);
    ctx.restore();
  }

  // Damage smoke when the hull is hurt.
  if (hull < 55) {
    for (let i = 0; i < 6; i++) {
      const t = (time * 1.6 + i / 6) % 1;
      ctx.beginPath();
      ctx.arc((Math.sin(i * 7) * 6 + t * 14) * s, (-40 + t * 90) * s, (5 + t * 15) * s, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(45,40,42,${0.34 * (1 - t) * (1 - hull / 55)})`;
      ctx.fill();
    }
  }

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = (time % 1.1) < 0.09;
  const light = (lx, ly, color, r) => {
    ctx.beginPath();
    ctx.arc(lx * s, ly * s, r * s, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14 * s;
    ctx.fill();
    ctx.shadowBlur = 0;
  };
  light(-156, -6 - lift, "#ff4b3e", 3.4);
  light(156, -6 - lift, "#3eff7a", 3.4);
  if (blink) light(0, 100, "#ffffff", 4.2);

  ctx.restore();
}

// Cockpit: glareshield, three lit dials and the prop arc over the nose.
export function drawCockpit(ctx, w, h, plane, time) {
  const base = h * 0.99;
  ctx.save();
  // Nose and prop arc.
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.86, w * 0.055, h * 0.085, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#7c4f2a";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.8, w * 0.21, h * 0.028, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(35,28,25,${0.1 + plane.throttle * 0.15})`;
  ctx.fill();
  // Panel.
  const panelY = h * 0.8;
  const grad = ctx.createLinearGradient(0, panelY, 0, base);
  grad.addColorStop(0, "#2b2118");
  grad.addColorStop(0.12, "#171310");
  grad.addColorStop(1, "#0c0a09");
  ctx.beginPath();
  ctx.moveTo(0, base);
  ctx.lineTo(0, panelY + h * 0.05);
  ctx.quadraticCurveTo(w * 0.5, panelY - h * 0.035, w, panelY + h * 0.05);
  ctx.lineTo(w, base);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,190,110,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const dial = (cx, cy, r, label, frac, text, color) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = "#10151c";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,160,0.75)";
    ctx.lineWidth = 2.4;
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
      ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
      ctx.strokeStyle = "rgba(240,230,210,0.8)";
      ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
      ctx.stroke();
    }
    const a = Math.PI * 0.75 + Math.min(1, Math.max(0, frac)) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2);
    ctx.fillStyle = "#e8d3ae";
    ctx.fill();
    ctx.fillStyle = "#cdbfa5";
    ctx.font = `700 ${Math.max(10, r * 0.24)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(label, cx, cy + r * 0.52);
    ctx.fillStyle = "#ffe2ae";
    ctx.font = `800 ${Math.max(12, r * 0.34)}px "Trebuchet MS", sans-serif`;
    ctx.fillText(text, cx, cy - r * 0.34);
  };

  const cy = h * 0.905, r = h * 0.068;
  const knots = Math.round(plane.speed * 1.944);
  const feet = Math.max(0, Math.round(plane.y * 3.281));
  dial(w * 0.36, cy, r, "KNOTS", knots / 180, String(knots), "#ffb35c");
  dial(w * 0.5, cy - h * 0.012, r * 1.12, "ALT FT", feet / 6000, feet.toLocaleString("en-US"), "#9fd8d2");
  dial(w * 0.64, cy, r, "FUEL", plane.fuel / 100, `${Math.round(plane.fuel)}%`,
       plane.fuel < 22 ? "#ff6a55" : "#ffd98f");

  // Artificial horizon ball between the dials, low.
  const hx = w * 0.5, hy = h * 0.958, hr = h * 0.03;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-plane.roll);
  ctx.translate(0, plane.pitch * hr * 1.6);
  ctx.fillStyle = "#5d8fc4";
  ctx.fillRect(-hr * 1.6, -hr * 1.6, hr * 3.2, hr * 1.6);
  ctx.fillStyle = "#8a5a34";
  ctx.fillRect(-hr * 1.6, 0, hr * 3.2, hr * 1.6);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,214,160,0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hx - hr * 0.7, hy); ctx.lineTo(hx - hr * 0.18, hy);
  ctx.lineTo(hx, hy + hr * 0.22); ctx.lineTo(hx + hr * 0.18, hy);
  ctx.lineTo(hx + hr * 0.7, hy);
  ctx.strokeStyle = "#ffd98f";
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Compass card strip on the glareshield.
  const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.fillStyle = "rgba(12,14,20,0.85)";
  ctx.fillRect(w * 0.44, h * 0.782, w * 0.12, h * 0.03);
  ctx.strokeStyle = "rgba(255,214,160,0.5)";
  ctx.strokeRect(w * 0.44, h * 0.782, w * 0.12, h * 0.03);
  ctx.fillStyle = "#ffe2ae";
  ctx.font = `800 ${h * 0.021}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center";
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  ctx.fillText(`${points[Math.round(headingDeg / 45) % 8]} ${String(Math.round(headingDeg)).padStart(3, "0")}°`,
               w / 2, h * 0.782 + h * 0.022);
  void time;
  ctx.restore();
}
