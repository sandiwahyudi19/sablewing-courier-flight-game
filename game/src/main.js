// Sablewing Courier — boot, game loop and sortie logic. The renderer draws,
// physics flies, this file keeps score: rings, combo, parcel, landing grade.

import { MISSIONS, buildObjectives } from "./missions.js";
import { newPlane, stepFlight, ringCrossing } from "./physics.js";
import { PALETTES, heightAt, clamp } from "./world.js";
import { renderScene } from "./render.js";
import { drawHud } from "./hud.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const input = createInput(canvas);
const audio = createAudio();
const statusEl = document.getElementById("status");

const state = {
  mode: "title", // title | flying | paused | ended
  mission: MISSIONS[0],
  missionIndex: 0,
  objectives: [],
  objectiveIndex: 0,
  plane: newPlane(MISSIONS[0].start),
  palette: PALETTES.dawn,
  camera: "chase",
  time: 0,
  elapsed: 0,
  score: 0,
  combo: 1,
  ringsHit: 0,
  centres: 0,
  particles: [],
  marker: null,
  message: "",
  messageUntil: 0,
  terrainWarning: false,
  landedGrade: null,
  prevPos: null,
  warnCooldown: 0,
  shotMode: null,
};

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener("resize", resize);
resize();

function announce(text) {
  statusEl.textContent = text;
}
function flashMessage(text, seconds = 2.2) {
  state.message = text;
  state.messageUntil = state.time + seconds;
  announce(text);
}

function startMission(index) {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.objectives = buildObjectives(state.mission);
  state.objectiveIndex = 0;
  state.plane = newPlane(state.mission.start);
  state.plane.fuel = state.mission.fuel;
  state.palette = PALETTES[state.mission.palette];
  state.elapsed = 0;
  state.score = 0;
  state.combo = 1;
  state.ringsHit = 0;
  state.centres = 0;
  state.particles = [];
  state.landedGrade = null;
  state.prevPos = { ...state.plane };
  state.mode = "flying";
  document.getElementById("title").classList.add("hidden");
  document.getElementById("endcard").classList.add("hidden");
  document.getElementById("paused").classList.add("hidden");
  flashMessage(state.mission.name.toUpperCase(), 2.6);
  audio.unlock();
  audio.click();
}

function endSortie(won, title, sub, text) {
  state.mode = "ended";
  const p = state.plane;
  if (won) {
    const timeBonus = Math.max(0, Math.round((state.mission.par - state.elapsed) * 6));
    const fuelBonus = Math.round(p.fuel * 4);
    const hullBonus = Math.round(p.hull * 3);
    state.score += timeBonus + fuelBonus + hullBonus;
    audio.fanfare();
  }
  document.getElementById("endTitle").textContent = title;
  document.getElementById("endSub").textContent = sub;
  document.getElementById("endText").textContent = text;
  const grade = !won ? "—"
    : state.score > 4200 ? "S" : state.score > 3200 ? "A"
    : state.score > 2300 ? "B" : state.score > 1400 ? "C" : "D";
  const stats = [
    [state.score.toLocaleString("en-US"), "SCORE"],
    [grade, "GRADE"],
    [`${state.ringsHit}/${state.objectives.filter((o) => o.kind === "ring").length}`, "RINGS"],
    [`${Math.round(p.fuel)}%`, "FUEL LEFT"],
    [`${Math.round(p.hull)}%`, "HULL"],
  ];
  document.getElementById("endStats").innerHTML = stats
    .map(([v, k]) => `<div><div class="v">${v}</div><div class="k">${k}</div></div>`)
    .join("");
  const next = document.getElementById("nextBtn");
  next.classList.toggle("hidden", !(won && state.missionIndex < MISSIONS.length - 1));
  document.getElementById("endcard").classList.remove("hidden");
  announce(`${title}. Score ${state.score}.`);
}

// Mission cards on the title screen.
const cards = document.getElementById("missionCards");
MISSIONS.forEach((m, i) => {
  const btn = document.createElement("button");
  btn.className = "mission";
  btn.innerHTML = `<div class="tag">${m.tag}</div><h3>${m.name}</h3><p>${m.brief}</p>
    <div class="meta">FUEL ${m.fuel}% · PAR ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, "0")}${m.wind ? ` · WIND ${m.wind} m/s` : ""}</div>`;
  btn.addEventListener("click", () => startMission(i));
  cards.appendChild(btn);
});
document.getElementById("againBtn").addEventListener("click", () => startMission(state.missionIndex));
document.getElementById("nextBtn").addEventListener("click", () => startMission(state.missionIndex + 1));
document.getElementById("menuBtn").addEventListener("click", showTitle);
document.getElementById("quitBtn").addEventListener("click", showTitle);
document.getElementById("resumeBtn").addEventListener("click", togglePause);
canvas.addEventListener("pointerdown", () => audio.unlock());

function showTitle() {
  state.mode = "title";
  document.getElementById("endcard").classList.add("hidden");
  document.getElementById("paused").classList.add("hidden");
  document.getElementById("title").classList.remove("hidden");
  // Attract flight: dawn, gentle bank down the canyon behind the panel.
  state.mission = MISSIONS[0];
  state.palette = PALETTES.dawn;
  state.objectives = buildObjectives(state.mission);
  state.objectiveIndex = 0;
  state.plane = newPlane({ x: 120, y: 330, z: 900, heading: 0.05, speed: 54, throttle: 0.74 });
}
function togglePause() {
  if (state.mode === "flying") {
    state.mode = "paused";
    document.getElementById("paused").classList.remove("hidden");
  } else if (state.mode === "paused") {
    state.mode = "flying";
    document.getElementById("paused").classList.add("hidden");
  }
}

function burst(x, y, z, color, count, speed = 16, size = 1.6) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 0.9 - 0.25;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(),
      vy: up * speed,
      vz: Math.sin(a) * speed * Math.random(),
      life: 1, maxLife: 0.9 + Math.random() * 0.9,
      color, size: size * (0.7 + Math.random() * 0.8),
    });
  }
}

function completeObjective(obj, quality) {
  obj.done = true;
  state.objectiveIndex++;
  if (obj.kind === "ring") {
    state.ringsHit++;
    const centre = quality === 2;
    if (centre) state.centres++;
    const points = (centre ? 320 : 200) * state.combo;
    state.score += points;
    state.combo = Math.min(5, state.combo + 1);
    burst(obj.x, obj.y, obj.z, centre ? "#ffd98f" : "#9fd8d2", centre ? 42 : 26);
    if (obj.pickup) {
      state.plane.parcel = true;
      flashMessage("PARCEL ABOARD ✉");
      audio.pickup();
    } else if (obj.drop) {
      state.plane.parcel = false;
      state.score += 400;
      flashMessage("PARCEL DELIVERED +400");
      audio.drop();
    } else {
      flashMessage(centre ? `DEAD CENTRE +${points}` : `RING +${points}`);
      audio.ring(centre);
    }
  }
  const next = state.objectives[state.objectiveIndex];
  if (next) announce(`Next: ${next.label}`);
}

function updateFlying(dt) {
  const p = state.plane;
  const ctrl = input.read();
  state.prevPos = { x: p.x, y: p.y, z: p.z };
  const events = stepFlight(p, ctrl, dt, { wind: state.mission.wind, time: state.time });
  state.elapsed += dt;

  // Wingtip vapour in hard turns, dust when low and fast.
  if (Math.abs(p.roll) > 0.55 && p.speed > 55 && Math.random() < 0.75) {
    const side = Math.sign(p.roll);
    const rx = Math.cos(p.heading) * side * 11;
    const rz = Math.sin(p.heading) * side * 11;
    state.particles.push({
      x: p.x + rx, y: p.y - 1, z: p.z + rz,
      vx: 0, vy: -1.5, vz: 0, life: 1, maxLife: 1.4,
      color: "rgba(255,244,230,0.9)", size: 1.1,
    });
  }
  const agl = p.y - heightAt(p.x, p.z);
  if (agl < 26 && p.speed > 42 && Math.random() < 0.6) {
    state.particles.push({
      x: p.x + (Math.random() - 0.5) * 18, y: p.y - agl + 3, z: p.z + (Math.random() - 0.5) * 18,
      vx: 0, vy: 4, vz: 0, life: 1, maxLife: 1.6,
      color: "rgba(222,178,120,0.85)", size: 2.4,
    });
  }
  state.terrainWarning = !p.grounded && agl < 55 && p.vspeed < -9;
  if ((p.stall > 0.55 || state.terrainWarning) && state.time > state.warnCooldown) {
    audio.warning();
    state.warnCooldown = state.time + 0.85;
  }

  // Objective progression.
  const obj = state.objectives[state.objectiveIndex];
  if (obj && obj.kind === "ring") {
    const quality = ringCrossing(state.prevPos, p, obj);
    if (quality > 0) completeObjective(obj, quality);
    else {
      // Flew past the hoop outside it: combo resets, ring stays live so the
      // pilot can loop back — the marker and pillar show the way.
      const dPrev = (state.prevPos.x - obj.x) * obj.nx + (state.prevPos.z - obj.z) * obj.nz;
      const dNow = (p.x - obj.x) * obj.nx + (p.z - obj.z) * obj.nz;
      if (dPrev < 0 && dNow >= 0 && Math.hypot(p.x - obj.x, p.y - obj.y, p.z - obj.z) < obj.r * 3.2) {
        if (state.combo > 1) flashMessage("MISSED THE HOOP — LOOP BACK", 1.8);
        state.combo = 1;
      }
    }
  }

  for (const ev of events) {
    if (ev === "landing-smooth" || ev === "landing-firm") {
      const smooth = ev === "landing-smooth";
      state.landedGrade = smooth ? "smooth" : "firm";
      const points = smooth ? 500 : 260;
      state.score += points;
      flashMessage(smooth ? `GREASED IT ON +${points}` : `FIRM ARRIVAL +${points}`);
      audio.thud(!smooth);
      burst(p.x, p.y, p.z, "rgba(230,220,205,0.9)", 20, 9, 2);
      const landObj = state.objectives[state.objectiveIndex];
      if (landObj && landObj.kind === "land") {
        landObj.done = true;
        state.objectiveIndex++;
      }
    } else if (ev === "rough-landing") {
      flashMessage("ROUGH LANDING — SHE'LL FLY AGAIN, BARELY");
      audio.thud(true);
      burst(p.x, p.y, p.z, "rgba(200,160,110,0.95)", 36, 13, 2.6);
    } else if (ev === "scrape") {
      if (Math.random() < 0.4) burst(p.x, p.y - 2, p.z, "#ffb35c", 3, 8, 1);
    } else if (ev === "crash-terrain" || ev === "crash-runway") {
      burst(p.x, p.y + 2, p.z, "#ff8a5c", 70, 22, 2.4);
      burst(p.x, p.y + 2, p.z, "rgba(60,50,55,0.95)", 40, 12, 3.4);
      audio.thud(true);
      endSortie(false, "DOWN IN THE CANYON", "SORTIE LOST",
        ev === "crash-runway"
          ? "The strip was right there — too fast, too steep or too crooked. The parcel office sends its regards and a fresh aeroplane."
          : "The canyon always collects. Ease the throttle, respect the stall, and give the walls a wider berth next sortie.");
    } else if (ev === "stopped" && state.mode === "flying") {
      const allDone = state.objectiveIndex >= state.objectives.length;
      if (allDone) {
        endSortie(true, "DELIVERED", `${state.mission.name.toUpperCase()} COMPLETE`,
          state.landedGrade === "smooth"
            ? "Every ring threaded and a landing the old-timers would applaud. The mail is home before the coffee cools."
            : "Sortie complete and the Sablewing is in one piece. The parcel office stamps it: delivered.");
      } else if (p.fuel <= 0) {
        endSortie(false, "OUT OF FUEL", "FORCED DOWN",
          "The tank ran dry short of home. Feather the throttle on the descents and the canyon gives you the miles for free.");
      } else {
        // Stopped early on a strip: let them take off again.
        flashMessage("THROTTLE UP TO TAKE OFF AGAIN", 2.6);
      }
    }
  }
  audio.update(p, state.mode === "flying");
}

function updateParticles(dt) {
  for (const pt of state.particles) {
    pt.life -= dt / pt.maxLife;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
    pt.vy -= dt * 3.5;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (state.shotMode) dt = 0; // frozen tableau for screenshots
  state.time += dt;

  if (input.takePress("p") || input.takePress("escape")) {
    if (state.mode === "flying" || state.mode === "paused") togglePause();
  }
  if (input.takePress("c") && state.mode === "flying") {
    state.camera = state.camera === "chase" ? "cockpit" : "chase";
    flashMessage(state.camera === "cockpit" ? "COCKPIT CAMERA" : "CHASE CAMERA", 1.2);
  }
  if (input.takePress("m")) {
    audio.unlock();
    flashMessage(audio.toggleMute() ? "SOUND OFF" : "SOUND ON", 1.2);
  }
  if (input.takePress("r") && (state.mode === "flying" || state.mode === "ended")) {
    startMission(state.missionIndex);
  }

  if (state.mode === "title" && dt > 0) {
    // Gentle attract flight down the river.
    const p = state.plane;
    p.heading += Math.sin(state.time * 0.24) * 0.05 * dt;
    p.roll = Math.sin(state.time * 0.24 + 0.6) * 0.34;
    p.pitch = Math.sin(state.time * 0.4) * 0.05;
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z -= Math.cos(p.heading) * p.speed * dt;
    p.propAngle = (p.propAngle + dt * 42) % (Math.PI * 2);
    if (p.z < -5200) showTitle();
  } else if (state.mode === "flying" && dt > 0) {
    // Fixed substeps keep the flight model stable at any frame rate.
    const steps = Math.max(1, Math.round(dt / (1 / 120)));
    for (let i = 0; i < steps && state.mode === "flying"; i++) updateFlying(dt / steps);
  }
  if (dt > 0) updateParticles(dt);

  const w = canvas.width, h = canvas.height;
  renderScene(ctx, w, h, state);
  if (state.mode === "flying" || state.mode === "paused" || state.shotMode) {
    drawHud(ctx, w, h, state);
  }
}

// --- deterministic screenshot tableaux (?shot=cover|low|cockpit|landing) ----
// Real renders of the live scene from staged flight states, used for the
// entry screenshots; normal play never touches this.
function setupShot(name) {
  state.shotMode = name;
  document.getElementById("title").classList.add("hidden");
  const stage = (missionIndex, plane, objectiveIndex, score, combo, elapsed, camera = "chase") => {
    state.missionIndex = missionIndex;
    state.mission = MISSIONS[missionIndex];
    state.objectives = buildObjectives(state.mission);
    state.objectives.forEach((o, i) => { o.done = i < objectiveIndex; });
    state.objectiveIndex = objectiveIndex;
    state.plane = { ...newPlane(plane), ...plane };
    state.palette = PALETTES[state.mission.palette];
    state.score = score;
    state.combo = combo;
    state.elapsed = elapsed;
    state.camera = camera;
    state.mode = "flying";
    state.time = 12.4;
  };
  if (name === "cover") {
    const ring = buildObjectives(MISSIONS[0])[1];
    stage(0, {
      x: ring.x - ring.nx * 150, y: ring.y + 14, z: ring.z - ring.nz * 150,
      heading: Math.atan2(ring.nx, -ring.nz), pitch: -0.04, roll: 0.34,
      speed: 57, throttle: 0.78, fuel: 86, hull: 100, propAngle: 0.7,
    }, 1, 1240, 3, 47);
    state.message = "DEAD CENTRE +960";
    state.messageUntil = state.time + 10;
  } else if (name === "low") {
    const objs = buildObjectives(MISSIONS[1]);
    const ring = objs[3];
    stage(1, {
      x: ring.x - ring.nx * 190, y: ring.y + 6, z: ring.z - ring.nz * 190,
      heading: Math.atan2(ring.nx, -ring.nz), pitch: 0.02, roll: -0.42,
      speed: 61, throttle: 0.82, fuel: 54, hull: 92, parcel: true, propAngle: 2.1,
    }, 3, 2860, 4, 132);
    state.message = "PARCEL ABOARD ✉";
    state.messageUntil = state.time + 10;
  } else if (name === "cockpit") {
    const objs = buildObjectives(MISSIONS[2]);
    const ring = objs[3];
    stage(2, {
      x: ring.x - ring.nx * 230, y: ring.y + 20, z: ring.z - ring.nz * 230,
      heading: Math.atan2(ring.nx, -ring.nz), pitch: -0.07, roll: 0.3,
      speed: 64, throttle: 0.88, fuel: 41, hull: 78, propAngle: 1.2,
    }, 3, 1980, 2, 96, "cockpit");
  } else if (name === "landing") {
    stage(0, {
      x: 228, y: 128, z: 1180, heading: 0.02, pitch: -0.09, roll: 0.06,
      speed: 38, throttle: 0.34, fuel: 63, hull: 100, propAngle: 4.0,
    }, 8, 3410, 5, 168);
    state.message = "FINAL APPROACH — SABLE STRIP";
    state.messageUntil = state.time + 10;
  }
  // A few vapour/dust particles so stills feel alive.
  const p = state.plane;
  for (let i = 0; i < 14; i++) {
    state.particles.push({
      x: p.x - Math.sin(p.heading) * i * 7 + (i % 2 ? 11 : -11) * Math.cos(p.heading),
      y: p.y - 1 - i * 0.35,
      z: p.z + Math.cos(p.heading) * i * 7 + (i % 2 ? 11 : -11) * Math.sin(p.heading),
      vx: 0, vy: 0, vz: 0, life: 1 - i * 0.05, maxLife: 1.4,
      color: "rgba(255,244,230,0.9)", size: 1.15,
    });
  }
}

const params = new URLSearchParams(location.search);
if (params.has("shot")) setupShot(params.get("shot"));
else showTitle();
requestAnimationFrame(frame);

// Test hooks: headless checks fly the model and read the state.
window.__sablewing = {
  state,
  startMission,
  step(dt, ctrl) {
    const steps = Math.max(1, Math.round(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) {
      const p = state.plane;
      state.prevPos = { x: p.x, y: p.y, z: p.z };
      stepFlight(p, ctrl, dt / steps, { wind: state.mission.wind, time: state.time });
      state.time += dt / steps;
      const obj = state.objectives[state.objectiveIndex];
      if (obj && obj.kind === "ring" && ringCrossing(state.prevPos, p, obj) > 0) {
        completeObjective(obj, 1);
      }
    }
    return state.plane;
  },
};
void clamp;
