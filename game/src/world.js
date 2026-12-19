// STORMPOST — World state: 9 islands, sky fuel rings, advancing storm wall, clouds, and particles.

import {
  ISLAND_DEFS,
  RING_FUEL_REFILL,
  STORM_START_X,
  STORM_BASE_SPEED,
  STORM_ACCEL,
  STORM_MAX_SPEED,
  ROUTE_LENGTH,
  createRng,
} from './config.js';

export function createWorld(seed = 20261219) {
  const rng = createRng(seed);

  const islands = ISLAND_DEFS.map((def) => {
    const halfW = def.runwayWidth / 2;
    return {
      ...def,
      runwayStart: def.x - halfW,
      runwayEnd: def.x + halfW,
      padX: def.x + halfW * 0.28, // painted crate drop pad along runway
      delivered: false,
      swallowed: false,
    };
  });

  // Generate sky fuel rings between islands across LOW / MID / HIGH wind layers
  const rings = [];
  let ringId = 0;

  // Opening starter ring before island 1
  rings.push({
    id: ringId++,
    x: 1120,
    alt: 1260,
    radius: 170, // vertical altitude radius in feet (~29px screen)
    xRadius: 85, // horizontal capture radius in world units
    refill: RING_FUEL_REFILL,
    collected: false,
    pulsePhase: rng() * Math.PI * 2,
  });

  // Place 3 rings between each consecutive island (24 rings) + 3 bonus high-shear rings
  for (let i = 0; i < islands.length - 1; i++) {
    const a = islands[i];
    const b = islands[i + 1];
    const span = b.x - a.x;

    // 3 main rings per leg: climbing MID, high-value MID/HIGH, approach LOW/MID
    const legSpecs = [
      { frac: 0.28, altBase: 1380 + (rng() - 0.5) * 320 },
      { frac: 0.54, altBase: i % 2 === 0 ? 2280 + (rng() - 0.5) * 300 : 1620 + (rng() - 0.5) * 280 },
      { frac: 0.78, altBase: 920 + (rng() - 0.5) * 280 },
    ];

    for (const spec of legSpecs) {
      rings.push({
        id: ringId++,
        x: Math.round(a.x + span * spec.frac),
        alt: Math.round(Math.max(420, Math.min(2660, spec.altBase))),
        radius: 175,
        xRadius: 88,
        refill: RING_FUEL_REFILL,
        collected: false,
        pulsePhase: rng() * Math.PI * 2,
      });
    }
  }

  // Deterministic parallax cloud banks
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({
      x: rng() * (ROUTE_LENGTH + 3200) - 800,
      alt: 320 + rng() * 2480,
      width: 110 + rng() * 190,
      height: 24 + rng() * 34,
      parallax: 0.22 + rng() * 0.45,
      alpha: 0.14 + rng() * 0.22,
    });
  }

  // Deterministic distant archipelago silhouettes for parallax depth
  const distantPeaks = [];
  for (let i = 0; i < 24; i++) {
    distantPeaks.push({
      x: i * 1250 + rng() * 550,
      width: 240 + rng() * 340,
      height: 36 + rng() * 88,
      parallax: 0.35 + rng() * 0.18,
    });
  }

  return {
    seed,
    time: 0,
    islands,
    rings,
    clouds,
    distantPeaks,
    storm: {
      x: STORM_START_X,
      speed: STORM_BASE_SPEED,
      surge: false,
      lightningSeed: seed ^ 0x5f3759df,
    },
    particles: [],
    callouts: [],
    contrail: [],
  };
}

export function updateStorm(world, dt, planeX) {
  const s = world.storm;
  let targetSpeed = Math.min(STORM_MAX_SPEED, STORM_BASE_SPEED + world.time * STORM_ACCEL);
  // If player flew way past the final island without finishing, storm surges hard
  if (planeX > ROUTE_LENGTH + 600) {
    s.surge = true;
    targetSpeed = STORM_MAX_SPEED + 70;
  }
  s.speed = targetSpeed;
  s.x += s.speed * dt;

  // Mark swallowed islands
  for (const isl of world.islands) {
    if (s.x >= isl.x) {
      isl.swallowed = true;
    }
  }
}

export function spawnParticles(world, x, alt, count, color, spread = 1, seedVal = 1) {
  const rng = createRng(Math.floor(seedVal * 9973) + world.particles.length + 17);
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const mag = (30 + rng() * 110) * spread;
    world.particles.push({
      x,
      alt,
      vx: Math.cos(angle) * mag,
      valt: Math.sin(angle) * mag * 2.2,
      life: 0.45 + rng() * 0.45,
      maxLife: 0.9,
      size: 3 + rng() * 5,
      color,
    });
  }
}

export function pushCallout(world, text, color = '#ffe082', duration = 1.6) {
  world.callouts.push({
    text,
    color,
    life: duration,
    maxLife: duration,
  });
  if (world.callouts.length > 4) {
    world.callouts.shift();
  }
}

export function updateEffects(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.x += p.vx * dt;
    p.alt += p.valt * dt;
    p.valt -= 120 * dt;
    p.life -= dt;
    if (p.life <= 0) {
      world.particles.splice(i, 1);
    }
  }

  for (let i = world.callouts.length - 1; i >= 0; i--) {
    const c = world.callouts[i];
    c.life -= dt;
    if (c.life <= 0) {
      world.callouts.splice(i, 1);
    }
  }
}

export function findNearestIsland(world, x) {
  let best = null;
  let bestDist = Infinity;
  for (const isl of world.islands) {
    const d = Math.abs(isl.x - x);
    if (d < bestDist) {
      bestDist = d;
      best = isl;
    }
  }
  return { island: best, dist: bestDist };
}

export function findNextUndeliveredIsland(world, x) {
  for (const isl of world.islands) {
    if (!isl.delivered && isl.runwayEnd >= x - 80) {
      return isl;
    }
  }
  return world.islands[world.islands.length - 1];
}
