// Three sorties, one canyon. Each is a list of objectives the pilot flies in
// order: courier rings to thread, a parcel to snatch and drop, and finally a
// landing that grades the whole flight. Ring placement follows the river so
// the course teaches the canyon before the storm sortie tests it.

import { riverCenter, heightAt, AIRFIELDS } from "./world.js";

function ring(x, y, z, r, label) {
  return { kind: "ring", x, y, z, r, label, done: false, nx: 0, nz: -1 };
}
function riverRing(z, altAboveFloor, r, label, lateral = 0) {
  const x = riverCenter(z) + lateral;
  return ring(x, Math.max(heightAt(x, z) + altAboveFloor, 60), z, r, label);
}

export const MISSIONS = [
  {
    id: "dawn-rings",
    tag: "SORTIE 1 · DAWN",
    name: "Dawn Ring Run",
    brief: "Eight courier rings down the Ember River at first light. Thread them in order, then land back at Sable Strip for the grade.",
    palette: "dawn",
    fuel: 100,
    wind: 0,
    par: 150,
    start: { x: 235, y: 300, z: 1150, heading: 0.06, speed: 52, throttle: 0.72 },
    objectives: () => [
      riverRing(420, 150, 34, "Ring 1 — over the home bend"),
      riverRing(-350, 120, 32, "Ring 2 — low over the water", 40),
      riverRing(-1150, 170, 32, "Ring 3 — climb the east wall", 150),
      riverRing(-1950, 110, 30, "Ring 4 — through the narrows", -30),
      riverRing(-2750, 190, 30, "Ring 5 — mesa shoulder", -190),
      riverRing(-3550, 120, 28, "Ring 6 — dive to the river"),
      riverRing(-4350, 160, 28, "Ring 7 — the long bend", 90),
      riverRing(-5050, 140, 27, "Ring 8 — ranch approach"),
      { kind: "land", field: AIRFIELDS[0], label: "Land at Sable Strip (home)" },
    ],
  },
  {
    id: "canyon-courier",
    tag: "SORTIE 2 · MIDDAY",
    name: "Canyon Courier",
    brief: "Snatch the mail parcel from the low ring at the ranch, carry it home through the narrows and drop it over Sable Strip. Heavy parcel, light fuel.",
    palette: "noon",
    fuel: 78,
    wind: 2.5,
    par: 240,
    start: { x: riverCenter(-4300), y: 330, z: -4300, heading: 0, speed: 54, throttle: 0.75 },
    objectives: () => [
      riverRing(-4950, 130, 30, "Northbound — line up the ranch"),
      { ...riverRing(-5520, 55, 26, "Snatch the parcel — low and slow!"), pickup: true },
      riverRing(-4700, 150, 29, "Parcel aboard — turn for home", -60),
      riverRing(-3600, 115, 28, "Through the narrows, gently"),
      riverRing(-2400, 175, 28, "Over the mesa shoulder", 170),
      riverRing(-1250, 120, 27, "Down to the river again", -40),
      { ...ring(235, 150, 520, 34, "Drop the parcel over Sable Strip"), drop: true },
      { kind: "land", field: AIRFIELDS[0], label: "Land at Sable Strip" },
    ],
  },
  {
    id: "storm-run",
    tag: "SORTIE 3 · STORM DUSK",
    name: "Storm Run",
    brief: "A squall line is sitting on the canyon. Gusts will shove you sideways and the light is going. Nine tight rings, then land before the fuel or the dark runs out.",
    palette: "storm",
    fuel: 88,
    wind: 9,
    par: 210,
    start: { x: 235, y: 340, z: 1250, heading: 0.04, speed: 56, throttle: 0.8 },
    objectives: () => [
      riverRing(300, 140, 27, "Ring 1 — into the murk"),
      riverRing(-520, 105, 26, "Ring 2 — gust alley", -70),
      riverRing(-1400, 180, 26, "Ring 3 — wall ride", 210),
      riverRing(-2200, 100, 25, "Ring 4 — the slot", 20),
      riverRing(-3000, 200, 25, "Ring 5 — over the shoulder", -230),
      riverRing(-3800, 110, 24, "Ring 6 — down in the teeth"),
      riverRing(-4550, 165, 24, "Ring 7 — crosswind bend", 120),
      riverRing(-5250, 120, 24, "Ring 8 — ranch in the rain"),
      { ...riverRing(-5850, 150, 26, "Ring 9 — last light"), final: true },
      { kind: "land", field: AIRFIELDS[1], label: "Land at Ranch Strip" },
    ],
  },
];

// Orient each ring to face the previous objective, so the hoop always presents
// itself to the pilot flying the course.
export function buildObjectives(mission) {
  const list = mission.objectives();
  let prev = mission.start;
  for (const o of list) {
    if (o.kind === "ring") {
      const dx = o.x - prev.x, dz = o.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      o.nx = dx / len;
      o.nz = dz / len;
      prev = o;
    }
  }
  return list;
}
