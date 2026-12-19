// STORMPOST — Game constants, wind layers, 9 named islands, and deterministic PRNG.

export const WIDTH = 1280;
export const HEIGHT = 720;

export const SKY_TOP_Y = 104;
export const SEA_Y = 616;
export const MAX_ALT = 3000; // feet

export const TARGET_CRATES = 6;
export const MAX_FUEL = 100;
export const RING_FUEL_REFILL = 12;
export const RING_SCORE = 150;
export const DELIVERY_SCORE = 500;
export const GENTLE_LANDING_BONUS = 250;

export const ROUTE_START_X = 0;
export const ROUTE_LENGTH = 26600;
export const WORLD_SPEED_SCALE = 1.62; // world units per second per knot

// Landing safety thresholds
export const SAFE_LAND_SPD = 126;      // knots max ground speed
export const SAFE_LAND_DESCENT = 195;  // ft/s max downward speed
export const SAFE_LAND_PITCH = -0.44;  // radians (nose cannot be pitched steeper down)
export const GEAR_DEPLOY_DIST = 980;   // horizontal range from runway center
export const GEAR_DEPLOY_ALT = 520;    // altitude below which gear extends near runway

// Flight physics constants
export const MIN_AIRSPEED = 52;
export const MAX_AIRSPEED = 156;
export const GLIDE_TARGET_SPEED = 74;
export const BASE_FUEL_BURN = 1.38;    // fuel units / sec at full throttle in 1.0x layer
export const IDLE_FUEL_BURN = 0.24;    // fuel units / sec at zero throttle (while fuel > 0)

// Storm wall constants
export const STORM_START_X = -680;
export const STORM_BASE_SPEED = 118;   // world units / sec (~73 kt)
export const STORM_ACCEL = 1.12;       // world units / sec^2 speed rise over time
export const STORM_MAX_SPEED = 248;    // world units / sec (~153 kt)

// 3 altitude wind layers as full-sky colored bands
export const WIND_LAYERS = [
  {
    id: 'low',
    name: 'LOW CALM',
    shortName: 'LOW CALM',
    minAlt: 0,
    maxAlt: 1000,
    windBoost: 0,        // knots added to ground speed
    fuelMult: 1.0,
    turbulence: 0.0,
    topColor: '#c98047',
    bottomColor: '#e9b56b',
    bandTint: 'rgba(255, 224, 174, 0.16)',
    arrowColor: 'rgba(255, 244, 214, 0.34)',
    labelColor: 'rgba(255, 246, 224, 0.42)',
    arrowCount: 6,
    arrowSpeed: 18,
  },
  {
    id: 'mid',
    name: 'MID TAILWIND +40',
    shortName: 'MID +40',
    minAlt: 1000,
    maxAlt: 2000,
    windBoost: 40,       // +40 knots tailwind
    fuelMult: 0.88,      // fuel-efficient cruise layer
    turbulence: 0.12,
    topColor: '#1a5f7a',
    bottomColor: '#2d869c',
    bandTint: 'rgba(126, 232, 242, 0.14)',
    arrowColor: 'rgba(170, 248, 255, 0.40)',
    labelColor: 'rgba(214, 252, 255, 0.44)',
    arrowCount: 10,
    arrowSpeed: 64,
  },
  {
    id: 'high',
    name: 'HIGH SHEAR',
    shortName: 'HIGH SHEAR',
    minAlt: 2000,
    maxAlt: 3000,
    windBoost: 72,       // fast jetstream push, but violent shear
    fuelMult: 1.48,
    turbulence: 1.0,
    topColor: '#171d3a',
    bottomColor: '#2e3666',
    bandTint: 'rgba(255, 118, 172, 0.12)',
    arrowColor: 'rgba(255, 190, 108, 0.45)',
    labelColor: 'rgba(255, 204, 146, 0.46)',
    arrowCount: 14,
    arrowSpeed: 122,
  },
];

// 9 named islands with runways along the route
export const ISLAND_DEFS = [
  {
    index: 0,
    name: 'KESTREL COVE',
    x: 2450,
    runwayWidth: 640,
    runwayAlt: 44,
    silhouette: 'lighthouse',
    peakHeight: 150,
    color: '#2c3e45',
    accent: '#d96b38',
  },
  {
    index: 1,
    name: 'BRINE ATOLL',
    x: 5300,
    runwayWidth: 610,
    runwayAlt: 38,
    silhouette: 'arch',
    peakHeight: 118,
    color: '#2d4548',
    accent: '#e0a952',
  },
  {
    index: 2,
    name: 'CINDER ROCK',
    x: 8200,
    runwayWidth: 600,
    runwayAlt: 50,
    silhouette: 'volcano',
    peakHeight: 190,
    color: '#38303b',
    accent: '#e35d3b',
  },
  {
    index: 3,
    name: 'GALE HARBOR',
    x: 11100,
    runwayWidth: 630,
    runwayAlt: 42,
    silhouette: 'harbor',
    peakHeight: 138,
    color: '#283c4b',
    accent: '#f0b857',
  },
  {
    index: 4,
    name: 'TALLOW MESA',
    x: 14000,
    runwayWidth: 600,
    runwayAlt: 54,
    silhouette: 'mesa',
    peakHeight: 162,
    color: '#423736',
    accent: '#e88b43',
  },
  {
    index: 5,
    name: 'SQUALL SPINE',
    x: 16900,
    runwayWidth: 590,
    runwayAlt: 48,
    silhouette: 'mast',
    peakHeight: 184,
    color: '#2d3347',
    accent: '#ff6f59',
  },
  {
    index: 6,
    name: 'AMBER PINES',
    x: 19800,
    runwayWidth: 620,
    runwayAlt: 44,
    silhouette: 'pines',
    peakHeight: 152,
    color: '#293f3b',
    accent: '#e5a445',
  },
  {
    index: 7,
    name: 'VANE POINT',
    x: 22700,
    runwayWidth: 600,
    runwayAlt: 46,
    silhouette: 'windmill',
    peakHeight: 146,
    color: '#323c4a',
    accent: '#f4c266',
  },
  {
    index: 8,
    name: 'BEACON BASTION',
    x: 25550,
    runwayWidth: 660,
    runwayAlt: 52,
    silhouette: 'bastion',
    peakHeight: 196,
    color: '#272c40',
    accent: '#ff5a1f',
  },
];

export function getWindLayer(alt) {
  if (alt >= 2000) return WIND_LAYERS[2];
  if (alt >= 1000) return WIND_LAYERS[1];
  return WIND_LAYERS[0];
}

export function altToScreenY(alt) {
  const clamped = Math.max(0, Math.min(MAX_ALT, alt));
  return SEA_Y - (clamped / MAX_ALT) * (SEA_Y - SKY_TOP_Y);
}

export function createRng(seed = 20261219) {
  let s = (Number(seed) >>> 0) || 20261219;
  return function next() {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
