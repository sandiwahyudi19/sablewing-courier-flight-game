// Software 3D renderer on a 2D canvas: a perspective camera behind (or
// inside) the plane, a two-LOD heightfield canyon, the river ribbon,
// runways with buildings, courier rings, clouds and props — all painter
// sorted, all procedural, no assets.

import { clamp, lerp, heightAt, terrainColor, riverCenter, RIVER_Y, AIRFIELDS, scatterNear, fbm } from "./world.js";
import { drawAircraft, drawCockpit } from "./planeArt.js";

function basis(heading, pitch, roll) {
  const cp = Math.cos(pitch);
  const F = [Math.sin(heading) * cp, Math.sin(pitch), -Math.cos(heading) * cp];
  let R = [F[2] * 0 - 0, 0, 0];
  // R = normalize(cross(F, up)), U = cross(R, F)
  R = [-F[2], 0, F[0]];
  const rl = Math.hypot(R[0], R[2]) || 1;
  R = [R[0] / rl, 0, R[2] / rl];
  const U = [
    R[1] * F[2] - R[2] * F[1],
    R[2] * F[0] - R[0] * F[2],
    R[0] * F[1] - R[1] * F[0],
  ];
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const Rr = [R[0] * cr - U[0] * sr, R[1] * cr - U[1] * sr, R[2] * cr - U[2] * sr];
  const Ur = [R[0] * sr + U[0] * cr, R[1] * sr + U[1] * cr, R[2] * sr + U[2] * cr];
  return { F, R: Rr, U: Ur };
}

const CLOUDS = [];
for (let i = 0; i < 120; i++) {
  const r = (n) => {
    const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  CLOUDS.push({ x: r(1) * 9000 - 4500, z: r(2) * 9000 - 4500, y: 640 + r(3) * 360, s: 130 + r(4) * 230, seed: r(5) * 10 });
}

export function renderScene(ctx, w, h, state) {
  const p = state.plane;
  const pal = state.palette;
  const cockpit = state.camera === "cockpit";
  const camPitch = p.pitch * (cockpit ? 1 : 0.72);
  const camRoll = p.roll * (cockpit ? 1 : 0.55);
  const { F, R, U } = basis(p.heading, camPitch, camRoll);
  const buffetShake = p.buffet * 5;
  const shakeX = Math.sin(state.time * 47) * buffetShake;
  const shakeY = Math.cos(state.time * 39) * buffetShake;
  const camDist = cockpit ? -1.5 : 27;
  const camLift = cockpit ? 1.7 : 8.2;
  const cam = [
    p.x - F[0] * camDist + U[0] * camLift,
    p.y - F[1] * camDist + U[1] * camLift,
    p.z - F[2] * camDist + U[2] * camLift,
  ];
  const focal = h * 0.88;
  const cyOff = cockpit ? h * 0.5 : h * 0.56;
  const project = (x, y, z) => {
    const dx = x - cam[0], dy = y - cam[1], dz = z - cam[2];
    const cz = dx * F[0] + dy * F[1] + dz * F[2];
    const cx = dx * R[0] + dy * R[1] + dz * R[2];
    const cyy = dx * U[0] + dy * U[1] + dz * U[2];
    return {
      x: w / 2 + (cx * focal) / Math.max(cz, 0.1) + shakeX,
      y: cyOff - (cyy * focal) / Math.max(cz, 0.1) + shakeY,
      z: cz,
      dist: Math.hypot(dx, dy, dz),
    };
  };

  drawSky(ctx, w, h, state, project, cam);
  drawTerrain(ctx, w, h, state, project, cam);
  drawRiver(ctx, state, project);
  const objects = [];
  collectRunways(ctx, state, project, objects);
  collectScatter(ctx, state, project, objects);
  collectRings(ctx, state, project, objects);
  objects.sort((a, b) => b.depth - a.depth);
  for (const o of objects) o.draw();
  drawClouds(ctx, w, h, state, project);
  drawBirds(ctx, state, project);
  drawParticles(ctx, state, project);
  drawPlaneShadow(ctx, state, project);

  // Objective marker for the HUD.
  const obj = state.objectives[state.objectiveIndex];
  if (obj && state.mode === "flying") {
    const tx = obj.kind === "land" ? obj.field.x : obj.x;
    const ty = obj.kind === "land" ? obj.field.elev + 26 : obj.y;
    const tz = obj.kind === "land" ? obj.field.z : obj.z;
    const pr = project(tx, ty, tz);
    state.marker = {
      x: pr.z <= 0 ? w - pr.x : pr.x,
      y: pr.y,
      dist: Math.hypot(tx - p.x, ty - p.y, tz - p.z),
      behind: pr.z <= 0,
    };
  } else {
    state.marker = null;
  }

  if (cockpit) {
    drawCockpit(ctx, w, h, p, state.time);
  } else {
    const pp = project(p.x, p.y, p.z);
    const s = (h / 800) * clamp(30 / Math.max(pp.dist, 8), 0.7, 1.35);
    drawAircraft(ctx, pp.x, pp.y, s, {
      bank: -p.roll * 0.5,
      pitchVis: p.pitch,
      propAngle: p.propAngle,
      throttle: p.throttle,
      parcel: p.parcel,
      time: state.time,
      hull: p.hull,
    });
  }

  if (state.mission.palette === "storm" && state.mode === "flying") drawRain(ctx, w, h, state);
  // Warm grade + vignette.
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(20,10,18,0.34)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}

function drawSky(ctx, w, h, state, project, cam) {
  const pal = state.palette;
  const p = state.plane;
  const horizonY = h * 0.56 + Math.tan(p.pitch * 0.72) * h * 0.7;
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, h * 0.4));
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(0.55, pal.skyMid);
  g.addColorStop(0.88, pal.skyLow);
  g.addColorStop(1, pal.horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Faint early stars at dawn and in the storm gloom.
  if (state.mission.palette !== "noon") {
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 70; i++) {
      const sx = ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1;
      const sy = ((Math.sin(i * 47.3) * 12543.8) % 1 + 1) % 1;
      const y = sy * h * 0.32;
      ctx.globalAlpha = 0.16 + 0.3 * (1 - y / (h * 0.32));
      ctx.fillRect(sx * w, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }
  // Sun with a soft halo, placed by its world direction.
  const sd = pal.sunDir;
  const sp = project(cam[0] + sd[0] * 5000, cam[1] + sd[1] * 5000, cam[2] + sd[2] * 5000);
  if (sp.z > 0) {
    const halo = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, h * 0.42);
    halo.addColorStop(0, "rgba(255,214,150,0.85)");
    halo.addColorStop(0.18, "rgba(255,180,110,0.38)");
    halo.addColorStop(1, "rgba(255,170,100,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sp.x - h * 0.42, sp.y - h * 0.42, h * 0.84, h * 0.84);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, h * 0.032, 0, Math.PI * 2);
    ctx.fillStyle = pal.sun;
    ctx.fill();
  }
  // Distant mesa ridge silhouette for parallax depth.
  ctx.beginPath();
  ctx.moveTo(0, h);
  const headOff = p.heading * 260;
  for (let x = 0; x <= w; x += 26) {
    const n = fbm((x + headOff) * 0.004, 3.7);
    const ridge = horizonY - 14 - n * h * 0.13;
    ctx.lineTo(x, ridge);
    ctx.lineTo(x + 13, ridge + 4 + n * 10);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = `rgba(${pal.fog[0] * 0.72 | 0},${pal.fog[1] * 0.62 | 0},${pal.fog[2] * 0.66 | 0},0.5)`;
  ctx.fill();
}

const colorCache = new Map();
let colorCachePalette = null;
function cachedTerrainColor(x, z, hgt, pal) {
  if (colorCachePalette !== pal) { colorCache.clear(); colorCachePalette = pal; }
  const key = `${x},${z}`;
  let c = colorCache.get(key);
  if (!c) {
    if (colorCache.size > 60000) colorCache.clear();
    c = terrainColor(x, z, hgt, pal);
    colorCache.set(key, c);
  }
  return c;
}

function drawTerrain(ctx, w, h, state, project, cam) {
  const pal = state.palette;
  const p = state.plane;
  const layers = [
    { step: 260, range: 3380, seam: false },
    { step: 36, range: 828, seam: true },
  ];
  for (const { step, range, seam } of layers) {
    const x0 = Math.floor((p.x - range) / step) * step;
    const z0 = Math.floor((p.z - range) / step) * step;
    const n = Math.ceil((range * 2) / step) + 1;
    const verts = new Array(n * n);
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const x = x0 + ix * step, z = z0 + iz * step;
        verts[iz * n + ix] = { x, z, h: heightAt(x, z) };
      }
    }
    const quads = [];
    for (let iz = 0; iz < n - 1; iz++) {
      for (let ix = 0; ix < n - 1; ix++) {
        const a = verts[iz * n + ix], b = verts[iz * n + ix + 1];
        const c = verts[(iz + 1) * n + ix + 1], d = verts[(iz + 1) * n + ix];
        const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2;
        const mh = (a.h + b.h + c.h + d.h) / 4;
        const dist = Math.hypot(mx - cam[0], mz - cam[2]);
        if (dist > range + step) continue;
        // Cheap backface-ish cull: skip quads wholly behind the camera.
        const pa = project(a.x, a.h, a.z), pb = project(b.x, b.h, b.z);
        const pc = project(c.x, c.h, c.z), pd = project(d.x, d.h, d.z);
        if (pa.z < 3 && pb.z < 3 && pc.z < 3 && pd.z < 3) continue;
        if (pa.z < 3 || pb.z < 3 || pc.z < 3 || pd.z < 3) continue;
        quads.push({ pa, pb, pc, pd, mx, mz, mh, dist, slopeShade: (a.h + d.h - b.h - c.h) / step });
      }
    }
    quads.sort((q1, q2) => q2.dist - q1.dist);
    for (const q of quads) {
      const base = cachedTerrainColor(q.mx, q.mz, q.mh, pal);
      const shade = clamp(1 + q.slopeShade * 0.55, 0.62, 1.22);
      const fogF = 1 - Math.exp(-q.dist / 2400);
      const r = lerp(base[0] * shade, pal.fog[0], fogF);
      const g = lerp(base[1] * shade, pal.fog[1], fogF);
      const bch = lerp(base[2] * shade, pal.fog[2], fogF);
      ctx.beginPath();
      ctx.moveTo(q.pa.x, q.pa.y);
      ctx.lineTo(q.pb.x, q.pb.y);
      ctx.lineTo(q.pc.x, q.pc.y);
      ctx.lineTo(q.pd.x, q.pd.y);
      ctx.closePath();
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${bch | 0})`;
      ctx.fill();
      if (seam) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
  void w; void h;
}

function drawRiver(ctx, state, project) {
  const p = state.plane;
  const pal = state.palette;
  const seg = 130;
  const zStart = Math.floor((p.z - 3400) / seg) * seg;
  const strips = [];
  for (let z = zStart; z < p.z + 900; z += seg) {
    const c1 = riverCenter(z), c2 = riverCenter(z + seg);
    const pts = [
      project(c1 - 56, RIVER_Y, z), project(c1 + 56, RIVER_Y, z),
      project(c2 + 56, RIVER_Y, z + seg), project(c2 - 56, RIVER_Y, z + seg),
    ];
    if (pts.some((q) => q.z < 4)) continue;
    strips.push({ pts, dist: Math.abs(z - p.z), z });
  }
  strips.sort((a, b) => b.dist - a.dist);
  for (const s of strips) {
    const fogF = 1 - Math.exp(-s.dist / 2400);
    const base = pal.water;
    const shimmer = 0.92 + 0.14 * Math.sin(state.time * 1.7 + s.z * 0.02);
    const r = lerp(base[0] * shimmer, pal.fog[0], fogF);
    const g = lerp(base[1] * shimmer, pal.fog[1], fogF);
    const b = lerp(base[2] * shimmer, pal.fog[2], fogF);
    ctx.beginPath();
    ctx.moveTo(s.pts[0].x, s.pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
    ctx.closePath();
    ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    ctx.fill();
  }
}

function collectRunways(ctx, state, project, objects) {
  const p = state.plane;
  for (const f of AIRFIELDS) {
    const dist = Math.hypot(f.x - p.x, f.z - p.z);
    if (dist > 4200) continue;
    objects.push({
      depth: dist,
      draw: () => drawRunway(ctx, state, project, f),
    });
    // Buildings beside the strip: hangar, tower, fuel drums, windsock.
    const side = f.width / 2 + 42;
    const bx = f.x + side, bz = f.z + 60;
    objects.push({ depth: Math.hypot(bx - p.x, bz - p.z), draw: () =>
      drawBox(ctx, project, bx, f.elev, bz, 54, 34, 17, "#c8b490", "#a34a2e") });
    objects.push({ depth: Math.hypot(bx - p.x, bz - 130 - p.z), draw: () =>
      drawBox(ctx, project, bx + 8, f.elev, bz - 130, 15, 15, 30, "#e3d3ae", "#5d7d96") });
    objects.push({ depth: Math.hypot(f.x - side - p.x, f.z - 40 - p.z), draw: () =>
      drawWindsock(ctx, state, project, f.x - side + 16, f.elev, f.z - 40) });
  }
}

function drawRunway(ctx, state, project, f) {
  const hl = f.length / 2, hw = f.width / 2;
  const corner = (along, across, y = f.elev + 0.4) => {
    const x = f.x + across * Math.cos(f.heading) + along * Math.sin(f.heading);
    const z = f.z + across * Math.sin(f.heading) - along * Math.cos(f.heading);
    return project(x, y, z);
  };
  const poly = (pts, fill) => {
    if (pts.some((q) => q.z < 3)) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // Apron dirt, asphalt, edge stripes.
  poly([corner(-hl - 26, -hw - 20), corner(-hl - 26, hw + 20), corner(hl + 26, hw + 20), corner(hl + 26, -hw - 20)], "#b98d5f");
  poly([corner(-hl, -hw), corner(-hl, hw), corner(hl, hw), corner(hl, -hw)], "#3c3f46");
  poly([corner(-hl, -hw), corner(-hl, -hw + 2.4), corner(hl, -hw + 2.4), corner(hl, -hw)], "#e8e2d2");
  poly([corner(-hl, hw - 2.4), corner(-hl, hw), corner(hl, hw), corner(hl, hw - 2.4)], "#e8e2d2");
  // Threshold piano keys at both ends.
  for (const end of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const across = -hw + 5 + i * ((f.width - 10) / 6);
      poly([
        corner(end * (hl - 34), across), corner(end * (hl - 34), across + 3.4),
        corner(end * (hl - 6), across + 3.4), corner(end * (hl - 6), across),
      ], "#f2ecdc");
    }
  }
  // Centreline dashes.
  for (let a = -hl + 55; a < hl - 55; a += 52) {
    poly([corner(a, -1.3), corner(a, 1.3), corner(a + 26, 1.3), corner(a + 26, -1.3)], "#f6efdd");
  }
  // Edge lights, lit amber.
  for (let a = -hl; a <= hl; a += 62) {
    for (const sideSign of [-1, 1]) {
      const q = corner(a, sideSign * (hw + 3), f.elev + 1.6);
      if (q.z < 4) continue;
      const r = clamp(260 / q.dist, 1.2, 4.5);
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffc37a";
      ctx.shadowColor = "#ffb35c";
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  void state;
}

function drawBox(ctx, project, cx, baseY, cz, wdt, dep, hgt, wall, roof) {
  const c = (dx, dy, dz) => project(cx + dx, baseY + dy, cz + dz);
  const hw = wdt / 2, hd = dep / 2;
  const faces = [
    { pts: [c(-hw, 0, -hd), c(hw, 0, -hd), c(hw, hgt, -hd), c(-hw, hgt, -hd)], fill: wall, shade: 0.82 },
    { pts: [c(hw, 0, -hd), c(hw, 0, hd), c(hw, hgt, hd), c(hw, hgt, -hd)], fill: wall, shade: 1 },
    { pts: [c(-hw, 0, hd), c(-hw, 0, -hd), c(-hw, hgt, -hd), c(-hw, hgt, hd)], fill: wall, shade: 0.66 },
    { pts: [c(-hw, hgt, -hd), c(hw, hgt, -hd), c(hw, hgt, hd), c(-hw, hgt, hd)], fill: roof, shade: 1 },
  ];
  for (const face of faces) {
    if (face.pts.some((q) => q.z < 3)) continue;
    ctx.beginPath();
    ctx.moveTo(face.pts[0].x, face.pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(face.pts[i].x, face.pts[i].y);
    ctx.closePath();
    ctx.fillStyle = face.fill;
    ctx.globalAlpha = 1;
    ctx.fill();
    ctx.fillStyle = `rgba(30,18,12,${1 - face.shade})`;
    ctx.fill();
    ctx.strokeStyle = "rgba(60,38,22,0.5)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Lit windows on the tower/hangar face.
  const win = c(0, hgt * 0.72, -hd - 0.2);
  if (win.z > 4) {
    const r = clamp(500 / win.dist, 1.5, 7);
    ctx.fillStyle = "#ffe2a8";
    ctx.shadowColor = "#ffb35c";
    ctx.shadowBlur = 12;
    ctx.fillRect(win.x - r * 1.6, win.y - r * 0.7, r * 3.2, r * 1.4);
    ctx.shadowBlur = 0;
  }
}

function drawWindsock(ctx, state, project, x, baseY, z) {
  const top = project(x, baseY + 13, z);
  const foot = project(x, baseY, z);
  if (top.z < 4) return;
  ctx.beginPath();
  ctx.moveTo(foot.x, foot.y);
  ctx.lineTo(top.x, top.y);
  ctx.strokeStyle = "#e8e2d2";
  ctx.lineWidth = clamp(300 / top.dist, 1, 3.4);
  ctx.stroke();
  const flap = Math.sin(state.time * 3.2) * 0.18;
  const len = clamp(2400 / top.dist, 6, 44);
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(top.x + len, top.y + len * (0.16 + flap));
  ctx.lineTo(top.x + len * 0.92, top.y + len * (0.34 + flap));
  ctx.lineTo(top.x, top.y + len * 0.2);
  ctx.closePath();
  ctx.fillStyle = "#e2703a";
  ctx.fill();
  ctx.fillStyle = "#f6ead8";
  ctx.fillRect(top.x + len * 0.42, top.y + len * (0.2 + flap * 0.6), len * 0.2, len * 0.13);
}

function collectScatter(ctx, state, project, objects) {
  const p = state.plane;
  for (const item of scatterNear(p.x, p.z, 1250)) {
    const dist = Math.hypot(item.x - p.x, item.z - p.z);
    if (dist > 1250) continue;
    objects.push({ depth: dist, draw: () => drawProp(ctx, project, item) });
  }
}

function drawProp(ctx, project, item) {
  const base = project(item.x, item.h, item.z);
  if (base.z < 5) return;
  const unit = clamp(620 / base.dist, 0.4, 30) * item.s;
  if (unit < 1.1) return;
  ctx.save();
  ctx.translate(base.x, base.y);
  if (item.kind === "cactus") {
    ctx.strokeStyle = "#3f7a4a";
    ctx.lineCap = "round";
    ctx.lineWidth = unit * 0.42;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -unit * 2.6);
    ctx.stroke();
    ctx.lineWidth = unit * 0.3;
    ctx.beginPath();
    ctx.moveTo(0, -unit * 1.7);
    ctx.lineTo(-unit * 0.8, -unit * 1.7);
    ctx.lineTo(-unit * 0.8, -unit * 2.4);
    ctx.moveTo(0, -unit * 1.35);
    ctx.lineTo(unit * 0.8, -unit * 1.35);
    ctx.lineTo(unit * 0.8, -unit * 2.05);
    ctx.stroke();
  } else if (item.kind === "juniper") {
    ctx.fillStyle = "#5a4030";
    ctx.fillRect(-unit * 0.12, -unit * 0.9, unit * 0.24, unit * 0.9);
    for (let i = 0; i < 3; i++) {
      const wdt = unit * (1.5 - i * 0.36);
      const yBase = -unit * (0.7 + i * 0.85);
      ctx.beginPath();
      ctx.moveTo(-wdt / 2, yBase);
      ctx.lineTo(wdt / 2, yBase);
      ctx.lineTo(0, yBase - unit * 1.25);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? "#2f5d3e" : "#38684a";
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-unit * 0.9, 0);
    ctx.lineTo(-unit * 0.45, -unit * 0.85);
    ctx.lineTo(unit * 0.35, -unit * 1.05);
    ctx.lineTo(unit * 0.95, -unit * 0.3);
    ctx.lineTo(unit * 0.8, 0);
    ctx.closePath();
    ctx.fillStyle = "#9a7a63";
    ctx.fill();
    ctx.strokeStyle = "rgba(70,45,30,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function collectRings(ctx, state, project, objects) {
  const p = state.plane;
  state.objectives.forEach((o, i) => {
    if (o.kind !== "ring") return;
    const dist = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
    if (dist > 5200) return;
    objects.push({
      depth: dist,
      draw: () => drawRing(ctx, state, project, o, i === state.objectiveIndex, o.done),
    });
  });
  // Light pillar over the active objective so the course reads from afar.
  const obj = state.objectives[state.objectiveIndex];
  if (obj && state.mode === "flying") {
    const tx = obj.kind === "land" ? obj.field.x : obj.x;
    const tz = obj.kind === "land" ? obj.field.z : obj.z;
    const ty = obj.kind === "land" ? obj.field.elev : obj.y;
    objects.push({
      depth: Math.hypot(tx - p.x, tz - p.z) + 1,
      draw: () => {
        const bottom = project(tx, heightAt(tx, tz), tz);
        const top = project(tx, ty + 190, tz);
        if (bottom.z < 5 || top.z < 5) return;
        const wdt = clamp(4200 / bottom.dist, 1.5, 13);
        const grad = ctx.createLinearGradient(0, top.y, 0, bottom.y);
        grad.addColorStop(0, "rgba(255,195,122,0)");
        grad.addColorStop(1, "rgba(255,195,122,0.2)");
        ctx.fillStyle = grad;
        ctx.fillRect(bottom.x - wdt / 2, top.y, wdt, bottom.y - top.y);
      },
    });
  }
}

function drawRing(ctx, state, project, ring, active, done) {
  const rx = -ring.nz, rz = ring.nx; // horizontal axis of the hoop
  const pts = [];
  const SEG = 30;
  for (let i = 0; i <= SEG; i++) {
    const a = (i / SEG) * Math.PI * 2;
    const x = ring.x + rx * Math.cos(a) * ring.r;
    const y = ring.y + Math.sin(a) * ring.r;
    const z = ring.z + rz * Math.cos(a) * ring.r;
    pts.push(project(x, y, z));
  }
  if (pts.some((q) => q.z < 4)) return;
  const dist = pts[0].dist;
  const pulse = active ? 0.75 + 0.25 * Math.sin(state.time * 4.2) : 1;
  const color = done ? "rgba(127,216,164,0.16)"
    : active ? `rgba(255,${Math.round(170 + 40 * pulse)},70,${0.95 * pulse})`
    : "rgba(110,220,214,0.55)";
  const width = clamp(1500 / dist, 2, 15);
  // Halo pass, then the bright core.
  for (const [mult, alpha] of [[2.6, 0.16], [1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width * mult;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (active) {
    // Translucent disc + rotating chevrons on the live ring.
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,190,100,0.07)";
    ctx.fill();
    const centre = project(ring.x, ring.y, ring.z);
    ctx.fillStyle = "rgba(255,226,174,0.95)";
    ctx.font = `800 ${clamp(2600 / dist, 11, 30)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(ring.pickup ? "✉" : ring.drop ? "◎" : "✦", centre.x, centre.y + 8);
  }
}

function drawClouds(ctx, w, h, state, project) {
  const p = state.plane;
  const pal = state.palette;
  const storm = state.mission.palette === "storm";
  const items = [];
  for (const c of CLOUDS) {
    // Wrap the cloud field around the plane so it never ends.
    const wrap = (v, centre) => centre + (((v - centre) % 9000) + 13500) % 9000 - 4500;
    const x = wrap(c.x, p.x), z = wrap(c.z, p.z);
    const y = storm ? c.y * 0.62 : c.y;
    const pr = project(x, y, z);
    if (pr.z < 60 || pr.z > 5200) continue;
    items.push({ pr, c });
  }
  items.sort((a, b) => b.pr.z - a.pr.z);
  for (const { pr, c } of items) {
    const scale = (h * 0.88 * c.s) / pr.z;
    if (scale < 8) continue;
    const fogF = 1 - Math.exp(-pr.z / 3000);
    const alpha = (storm ? 0.42 : 0.44) * (1 - fogF * 0.55);
    for (let i = 0; i < 6; i++) {
      const off = Math.sin(c.seed * 7 + i * 2.4);
      const px = pr.x + off * scale * 0.62;
      const py = pr.y + Math.cos(c.seed * 5 + i * 1.9) * scale * 0.1;
      const prr = scale * (0.3 + 0.14 * Math.abs(Math.sin(c.seed + i)));
      const grad = ctx.createRadialGradient(px, py - prr * 0.35, 0, px, py, prr);
      grad.addColorStop(0, `${pal.cloud}${alpha})`);
      grad.addColorStop(0.7, `${pal.cloud}${alpha * 0.55})`);
      grad.addColorStop(1, `${pal.cloud}0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, py, prr * 1.5, prr * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void w;
}

function drawBirds(ctx, state, project) {
  // A kettle of ravens circling a thermal over the river, ahead of the plane.
  const p = state.plane;
  const cx = riverCenter(p.z - 900);
  const cz = p.z - 900;
  for (let i = 0; i < 7; i++) {
    const a = state.time * 0.35 + i * 0.9;
    const x = cx + Math.cos(a) * (60 + i * 14);
    const z = cz + Math.sin(a) * (60 + i * 14);
    const y = 330 + i * 16 + Math.sin(state.time + i) * 6;
    const pr = project(x, y, z);
    if (pr.z < 20 || pr.z > 2600) continue;
    const s = clamp(900 / pr.z, 1.5, 9);
    const flap = Math.sin(state.time * 7 + i * 1.7) * s * 0.55;
    ctx.beginPath();
    ctx.moveTo(pr.x - s * 1.7, pr.y - flap);
    ctx.quadraticCurveTo(pr.x - s * 0.6, pr.y + s * 0.4, pr.x, pr.y);
    ctx.quadraticCurveTo(pr.x + s * 0.6, pr.y + s * 0.4, pr.x + s * 1.7, pr.y - flap);
    ctx.strokeStyle = "rgba(35,28,34,0.85)";
    ctx.lineWidth = Math.max(1.2, s * 0.34);
    ctx.stroke();
  }
}

function drawParticles(ctx, state, project) {
  for (const pt of state.particles) {
    const pr = project(pt.x, pt.y, pt.z);
    if (pr.z < 3) continue;
    const lifeFrac = pt.life / pt.maxLife;
    const r = clamp((pt.size * 360) / pr.z, 0.8, 11) * (1.6 - lifeFrac * 0.6);
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, r, 0, Math.PI * 2);
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = Math.min(0.85, lifeFrac * 1.4);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawPlaneShadow(ctx, state, project) {
  const p = state.plane;
  const groundY = heightAt(p.x, p.z);
  const alt = p.y - groundY;
  if (alt > 420 || state.camera === "cockpit") return;
  const pr = project(p.x, groundY + 0.6, p.z);
  if (pr.z < 4) return;
  const s = clamp(5200 / pr.z, 2, 60) * clamp(1 - alt / 520, 0.25, 1);
  ctx.save();
  ctx.translate(pr.x, pr.y);
  ctx.rotate(-p.heading * 0.4);
  ctx.globalAlpha = 0.3 * clamp(1 - alt / 460, 0, 1);
  ctx.fillStyle = "#20141c";
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 1.9, s * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.4, s * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawRain(ctx, w, h, state) {
  ctx.strokeStyle = "rgba(210,225,235,0.4)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  const speed = state.plane.speed;
  for (let i = 0; i < 130; i++) {
    const seed = i * 37.7;
    const x = ((seed * 13.1 + state.time * (180 + speed * 6)) % (w + 200)) - 100;
    const y = ((seed * 7.3 + state.time * 980) % (h + 60)) - 30;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 13, y + 30);
  }
  ctx.stroke();
}
