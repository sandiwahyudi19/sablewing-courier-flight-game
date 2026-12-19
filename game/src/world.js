// The Ember River canyon: one height function drives the terrain mesh, the
// collision test and every prop, so what the pilot sees is what the plane hits.
// Coordinates are metres: x east, y up, z south (so north is -z, heading 0).

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const TAU = Math.PI * 2;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Deterministic hash noise: the canyon is identical on every load and every
// machine, which keeps screenshots, tests and landings honest.
function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(hash2(ix, iz), hash2(ix + 1, iz), sx),
    lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), sx),
    sz,
  );
}
export function fbm(x, z) {
  return (
    valueNoise(x, z) * 0.55 +
    valueNoise(x * 2.13 + 7.3, z * 2.13 + 3.1) * 0.28 +
    valueNoise(x * 4.7 + 13.7, z * 4.7 + 9.2) * 0.17
  );
}

// The river snakes north; its centre line is the canyon's spine and the
// courier route follows it.
export function riverCenter(z) {
  return 320 * Math.sin(z * 0.00042) + 150 * Math.sin(z * 0.00113 + 0.6) - 84;
}
export const RIVER_Y = 9;

// Two dirt strips: Sable Strip at home, and the far ranch strip up-canyon.
export const AIRFIELDS = [
  { name: "Sable Strip", x: 235, z: 520, heading: 0, length: 620, width: 46, elev: 27 },
  { name: "Ranch Strip", x: riverCenter(-5600) + 265, z: -5600, heading: 0.12, length: 540, width: 42, elev: 34 },
];

function airfieldBlend(x, z) {
  let best = null;
  for (const f of AIRFIELDS) {
    const dx = x - f.x, dz = z - f.z;
    const along = -dz * Math.cos(f.heading) + dx * Math.sin(f.heading);
    const across = dx * Math.cos(f.heading) + dz * Math.sin(f.heading);
    const t = smoothstep(f.length * 0.72, f.length * 0.42, Math.abs(along)) *
              smoothstep(190, 70, Math.abs(across));
    if (t > 0 && (!best || t > best.t)) best = { t, elev: f.elev };
  }
  return best;
}

// The renderer asks for the same grid vertices every frame; cache integer
// coordinates (terrain mesh, scatter) so the heightfield costs once.
const heightCache = new Map();
export function heightAt(x, z) {
  const cacheable = Number.isInteger(x) && Number.isInteger(z);
  const key = cacheable ? x * 100000 + z : 0;
  if (cacheable && heightCache.has(key)) return heightCache.get(key);
  const h = computeHeight(x, z);
  if (cacheable) {
    if (heightCache.size > 60000) heightCache.clear();
    heightCache.set(key, h);
  }
  return h;
}

function computeHeight(x, z) {
  const rc = riverCenter(z);
  const dRiver = Math.abs(x - rc);
  const hills = fbm(x * 0.0016, z * 0.0016);
  const detail = fbm(x * 0.008 + 40, z * 0.008 + 40);
  // Valley floor, then terraced walls rising to mesa tops either side.
  let h = 7 + detail * 7;
  const wall = Math.pow(smoothstep(150, 1050, dRiver), 1.55);
  h += wall * (300 + hills * 330);
  h += smoothstep(500, 1600, dRiver) * 130 * hills;
  // Terraces: quantise part of the wall height so the strata read in flight.
  const terrace = Math.floor(h / 46) * 46 + 23;
  h = lerp(h, terrace, wall * 0.34);
  // Far north the canyon opens onto a high plateau for the storm run.
  h += smoothstep(-6800, -9200, z) * 90;
  const flat = airfieldBlend(x, z);
  if (flat) h = lerp(h, flat.elev, flat.t);
  return h;
}

export function slopeAt(x, z) {
  const e = 14;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

// Is (x,z) on a runway surface? Returns the field and local coordinates.
export function runwayAt(x, z) {
  for (const f of AIRFIELDS) {
    const dx = x - f.x, dz = z - f.z;
    const along = -dz * Math.cos(f.heading) + dx * Math.sin(f.heading);
    const across = dx * Math.cos(f.heading) + dz * Math.sin(f.heading);
    if (Math.abs(along) <= f.length / 2 && Math.abs(across) <= f.width / 2) {
      return { field: f, along, across };
    }
  }
  return null;
}

// Terrain colour by height, slope and distance from the river. Palettes are
// per-sortie (dawn / noon / storm dusk) but the strata logic is shared.
export function terrainColor(x, z, h, palette) {
  const dRiver = Math.abs(x - riverCenter(z));
  const n = fbm(x * 0.01 + 90, z * 0.01 + 90);
  let c;
  if (h < 11 && dRiver < 62) c = palette.water;
  else if (h < 16 && dRiver < 120) c = palette.sand;
  else if (h < 60) c = n > 0.55
    ? [lerp(palette.sand[0], palette.scrub[0], 0.62),
       lerp(palette.sand[1], palette.scrub[1], 0.62),
       lerp(palette.sand[2], palette.scrub[2], 0.62)]
    : palette.sand;
  else if (h < 190) c = palette.rockLow;
  else if (h < 330) c = n > 0.5 ? palette.rockMid : palette.rockLow;
  else if (h < 470) c = palette.rockHigh;
  else c = palette.mesa;
  // Strata banding on the walls.
  const band = 0.92 + 0.08 * Math.sin(h * 0.11 + n * 3.0);
  return [c[0] * band, c[1] * band, c[2] * band];
}

export const PALETTES = {
  dawn: {
    skyTop: "#2c3e70", skyMid: "#7d6a9e", skyLow: "#f2a65e", horizon: "#f7c489",
    sun: "#ffd9a0", fog: [247, 196, 137], water: [46, 128, 138], sand: [222, 178, 120],
    scrub: [133, 138, 92], rockLow: [196, 116, 78], rockMid: [172, 92, 66],
    rockHigh: [150, 82, 70], mesa: [138, 96, 84], cloud: "rgba(255,226,196,",
    sunDir: [-0.62, 0.30, -0.72],
  },
  noon: {
    skyTop: "#2f6fb8", skyMid: "#6fb3dd", skyLow: "#cfe8ef", horizon: "#e8f0e2",
    sun: "#fff6da", fog: [214, 232, 228], water: [38, 140, 160], sand: [232, 196, 138],
    scrub: [116, 148, 88], rockLow: [208, 132, 88], rockMid: [186, 106, 76],
    rockHigh: [164, 96, 78], mesa: [152, 112, 92], cloud: "rgba(255,255,255,",
    sunDir: [0.35, 0.78, -0.45],
  },
  storm: {
    skyTop: "#232733", skyMid: "#4a4356", skyLow: "#9a6a72", horizon: "#c98a6d",
    sun: "#ffb37a", fog: [168, 124, 112], water: [40, 96, 108], sand: [196, 154, 108],
    scrub: [104, 112, 80], rockLow: [168, 98, 70], rockMid: [146, 80, 60],
    rockHigh: [128, 72, 64], mesa: [116, 84, 76], cloud: "rgba(210,196,204,",
    sunDir: [-0.8, 0.16, -0.4],
  },
};

// Scatter points (cacti, junipers, boulders) on a hashed grid: stable in the
// world, cheap to query around the plane.
export function scatterNear(cx, cz, radius) {
  const cell = 85;
  const out = [];
  const x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
  for (let ix = x0; ix <= x1; ix++) {
    for (let iz = z0; iz <= z1; iz++) {
      const r = hash2(ix * 3 + 11, iz * 5 + 7);
      if (r < 0.42) continue;
      const x = (ix + hash2(ix, iz)) * cell;
      const z = (iz + hash2(iz, ix + 31)) * cell;
      const h = heightAt(x, z);
      if (h < 12 || h > 430) continue;
      if (Math.abs(x - riverCenter(z)) < 75) continue;
      if (runwayAt(x, z)) continue;
      if (slopeAt(x, z) > 0.85) continue;
      const kind = r > 0.86 ? "rock" : r > 0.66 ? "juniper" : "cactus";
      out.push({ x, z, h, kind, s: 0.75 + hash2(ix + 51, iz + 17) * 0.9, seed: r });
    }
  }
  return out;
}
