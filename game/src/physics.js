// Arcade-but-honest flight model. Throttle, pitch and bank are the pilot's;
// speed, stall, turn rate, fuel and damage are the consequences. The model is
// a pure function of (state, input, dt) so headless tests can fly it.

import { clamp, lerp, heightAt, runwayAt, wrapAngle } from "./world.js";

export const STALL_SPEED = 26;      // m/s, about 50 knots
export const MAX_SPEED = 92;
export const GRAVITY = 9.81;

export function newPlane(start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0, roll: 0,
    speed: start.speed, throttle: start.throttle,
    vspeed: 0, fuel: 100, hull: 100,
    parcel: false, grounded: false, crashed: false,
    stall: 0, buffet: 0, propAngle: 0, distance: 0,
  };
}

// input: { pitch: -1..1 (pull +), roll: -1..1 (bank right +), rudder,
//          throttleDelta, brake: bool }
export function stepFlight(p, input, dt, weather) {
  const events = [];
  if (p.crashed) return events;

  // --- controls -----------------------------------------------------------
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const authority = clamp(p.speed / 55, 0.25, 1.15); // controls bite with airflow
  const targetRoll = input.roll * 1.05;               // up to ~60 degrees of bank
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2 * authority + dt * 0.6);
  const pitchRate = input.pitch * 0.62 * authority;
  p.pitch = clamp(p.pitch + pitchRate * dt, -0.72, 0.62);
  if (Math.abs(input.pitch) < 0.05) p.pitch += (0 - p.pitch) * dt * 0.35; // trim toward level
  p.heading = wrapAngle(p.heading + input.rudder * 0.22 * authority * dt);

  // --- energy -------------------------------------------------------------
  const thrust = p.throttle * 15.5;
  const drag = 0.0016 * p.speed * p.speed + (input.brake ? 5.5 : 0);
  const gravityAlongPath = -GRAVITY * Math.sin(p.pitch) * 0.92;
  const parcelDrag = p.parcel ? 0.55 : 0;
  p.speed = clamp(p.speed + (thrust - drag + gravityAlongPath - parcelDrag) * dt, 0, MAX_SPEED + 18);

  // --- stall --------------------------------------------------------------
  const stallMargin = (p.speed - STALL_SPEED) / 14;
  p.stall = clamp(1 - stallMargin, 0, 1);
  if (!p.grounded && p.speed < STALL_SPEED + 4) {
    p.pitch -= dt * 0.55 * p.stall;              // nose drops whether you like it or not
    p.buffet = Math.min(1, p.buffet + dt * 3);
    if (p.stall > 0.55) events.push("stall");
  } else {
    p.buffet = Math.max(0, p.buffet - dt * 2.5);
  }

  // --- turn: banked lift turns the plane, rudder only tidies it -----------
  const turnRate = (GRAVITY * Math.tan(clamp(p.roll, -1.1, 1.1))) / Math.max(p.speed, 18);
  p.heading = wrapAngle(p.heading + turnRate * dt * (p.grounded ? 0.25 : 1));

  // --- move ---------------------------------------------------------------
  const cp = Math.cos(p.pitch);
  const vx = Math.sin(p.heading) * cp * p.speed;
  const vz = -Math.cos(p.heading) * cp * p.speed;
  const vy = Math.sin(p.pitch) * p.speed - p.stall * 7.5;
  p.vspeed = lerp(p.vspeed, vy, Math.min(1, dt * 5));

  // Storm gusts: a wandering crosswind plus turbulence near the walls.
  let gustX = 0, gustZ = 0, gustY = 0;
  if (weather.wind > 0 && !p.grounded) {
    const t = weather.time;
    gustX = Math.sin(t * 0.7) * weather.wind + Math.sin(t * 2.3 + 1.7) * weather.wind * 0.45;
    gustZ = Math.cos(t * 0.53 + 0.8) * weather.wind * 0.7;
    gustY = Math.sin(t * 3.1 + p.x * 0.01) * weather.wind * 0.34;
    p.roll += Math.sin(t * 2.9) * weather.wind * 0.0016;
  }

  p.x += (vx + gustX) * dt;
  p.z += (vz + gustZ) * dt;
  p.y += (vy + gustY) * dt;
  p.distance += p.speed * dt;
  p.propAngle = (p.propAngle + dt * (6 + p.throttle * 55)) % (Math.PI * 2);

  // --- fuel ---------------------------------------------------------------
  if (!p.grounded) {
    p.fuel = Math.max(0, p.fuel - dt * (0.16 + p.throttle * 0.62));
    if (p.fuel <= 0) {
      p.throttle = Math.max(0, p.throttle - dt * 1.4);
      events.push("fuel-empty");
    }
  }

  // --- ground -------------------------------------------------------------
  const ground = heightAt(p.x, p.z);
  const runway = runwayAt(p.x, p.z);
  const floorY = runway ? runway.field.elev : ground;
  if (p.y <= floorY + 1.6) {
    const sink = -p.vspeed;
    const aligned = runway
      ? Math.abs(wrapAngle(p.heading - runway.field.heading)) < 0.42 ||
        Math.abs(wrapAngle(p.heading - runway.field.heading - Math.PI)) < 0.42
      : false;
    if (runway && aligned && sink < 6.5 && p.speed < 62 && Math.abs(p.roll) < 0.45) {
      if (!p.grounded) events.push(sink < 2.2 ? "landing-smooth" : "landing-firm");
      p.grounded = true;
      p.y = floorY + 1.6;
      p.pitch += (0 - p.pitch) * Math.min(1, dt * 6);
      p.roll += (0 - p.roll) * Math.min(1, dt * 6);
      p.speed = Math.max(0, p.speed - dt * (input.brake ? 16 : 6.5));
      if (p.speed < 3) events.push("stopped");
    } else if (p.speed < 20 && sink < 4 && !runway) {
      // A rough forced landing in the scrub: bent, but alive.
      p.grounded = true;
      p.y = floorY + 1.6;
      p.speed = Math.max(0, p.speed - dt * 22);
      if (p.hull > 45) { p.hull = 45; events.push("rough-landing"); }
      if (p.speed < 3) events.push("stopped");
    } else {
      p.crashed = true;
      p.hull = 0;
      p.y = floorY + 1.2;
      events.push(runway ? "crash-runway" : "crash-terrain");
    }
  } else if (p.y > floorY + 4) {
    p.grounded = false;
  }

  // Scraping a canyon wall at speed costs hull even without a full crash.
  if (!p.grounded && p.y - ground < 7 && p.speed > 40) {
    p.hull = Math.max(0, p.hull - dt * 9);
    events.push("scrape");
    if (p.hull <= 0) { p.crashed = true; events.push("crash-terrain"); }
  }
  return events;
}

// Ring crossing test: signed distance to the ring plane flips while the plane
// is inside the hoop. Returns 0 (miss), 1 (through), 2 (dead centre).
export function ringCrossing(prev, now, ring) {
  const dPrev = (prev.x - ring.x) * ring.nx + (prev.z - ring.z) * ring.nz;
  const dNow = (now.x - ring.x) * ring.nx + (now.z - ring.z) * ring.nz;
  if (dPrev === 0 || Math.sign(dPrev) === Math.sign(dNow)) return 0;
  const t = Math.abs(dPrev) / (Math.abs(dPrev) + Math.abs(dNow));
  const cx = lerp(prev.x, now.x, t), cy = lerp(prev.y, now.y, t), cz = lerp(prev.z, now.z, t);
  const radial = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  if (radial > ring.r) return 0;
  return radial < ring.r * 0.38 ? 2 : 1;
}
