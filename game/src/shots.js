// STORMPOST — Deterministic paused screenshot scenes (?shot=cover|title|landing|winloss&seed=...).

import { createWorld } from './world.js';
import { createFlightState } from './flight.js';
import {
  renderFlightScene,
  renderTitleScreen,
  renderWinLossShowcase,
} from './render.js';

export function parseShotParams(search = '') {
  const params = new URLSearchParams(search);
  const rawShot = (params.get('shot') || '').trim().toLowerCase();
  const validShots = new Set(['cover', 'title', 'landing', 'winloss']);
  const shot = validShots.has(rawShot) ? rawShot : null;
  const seedRaw = params.get('seed');
  const seed = seedRaw !== null && seedRaw !== '' && Number.isFinite(Number(seedRaw))
    ? Number(seedRaw) >>> 0
    : 20261219;
  return { shot, seed };
}

export function buildShotScene(shot, seed = 20261219) {
  const world = createWorld(seed);
  const state = createFlightState();

  if (shot === 'title') {
    world.time = 4.2;
    state.status = 'title';
    return {
      shot,
      state,
      world,
      render(ctx) {
        renderTitleScreen(ctx, world);
      },
    };
  }

  if (shot === 'cover') {
    // Mid-flight hero composition: big plane, storm wall left, island+runway right,
    // exact HUD numerals ALT 1520, SPD 142, FUEL 37, CRATES 4/6, all 3 wind bands labeled.
    world.time = 46.5;
    state.status = 'play';
    state.cratesDelivered = 4;
    state.ringsCollected = 9;
    state.score = 3850;
    state.elapsed = 46.5;

    // Mark first 4 islands delivered, first 3 swallowed behind storm
    for (let i = 0; i < 4; i++) {
      world.islands[i].delivered = true;
    }
    for (let i = 0; i < 3; i++) {
      world.islands[i].swallowed = true;
    }

    // Plane positioned approaching island 4 (TALLOW MESA at x=14000)
    const p = state.plane;
    p.x = 13200;
    p.alt = 1520;
    p.airspeed = 102;
    p.spd = 142;
    p.vy = 18;
    p.pitch = 0.06;
    p.throttle = 0.56;
    p.fuel = 37;
    p.gliding = false;
    p.onGround = false;
    p.gearDown = false;
    p.propPhase = 0.85;
    p.shakeX = 0;
    p.shakeY = 0;
    p.layerId = 'mid';
    p.windBoost = 40;

    // Storm wall looming dramatically on the left (~190px screen x)
    world.storm.x = 12800;
    world.storm.speed = 172;

    // Clear auto-generated rings inside the cover viewport so only ONE hero +12 ring appears
    for (const r of world.rings) {
      if (r.x >= world.storm.x - 160 && r.x <= p.x + 1350) {
        r.collected = true;
      }
    }

    // Place a single crisp glowing +12 fuel ring cleanly ahead of the plane
    world.rings.push({
      id: 9001,
      x: 13630,
      alt: 1720,
      radius: 175,
      xRadius: 88,
      refill: 12,
      collected: false,
      pulsePhase: 0.7,
    });

    // Smooth deterministic contrail behind plane
    world.contrail = [];
    for (let i = 0; i < 24; i++) {
      world.contrail.push({
        x: p.x - 360 + i * 14.5,
        alt: 1455 + i * 2.7,
        layerId: 'mid',
      });
    }

    return {
      shot,
      state,
      world,
      render(ctx) {
        renderFlightScene(ctx, state, world, {
          mode: 'cover',
          planeScreenX: 560,
          worldScale: 0.54, // v8: right island + flag fully inside frame
          planeScale: 2.58,
        });
      },
    };
  }

  if (shot === 'landing') {
    // Tight twilight-amber final approach on BEACON BASTION (distinct silhouette from cover),
    // landing gear deployed, approach callouts SPD / ALT / DESCENT, crate pad clearly visible.
    world.time = 74.2;
    state.status = 'play';
    state.cratesDelivered = 5;
    state.ringsCollected = 13;
    state.score = 4950;
    state.elapsed = 74.2;

    for (let i = 0; i < 5; i++) {
      world.islands[i].delivered = true;
    }
    for (let i = 0; i < 6; i++) {
      world.islands[i].swallowed = true;
    }

    const targetIsland = world.islands[8]; // BEACON BASTION
    const p = state.plane;
    p.x = targetIsland.x - 265;
    p.alt = 280;
    p.airspeed = 86;
    p.spd = 86;
    p.vy = -78;
    p.pitch = 0.105; // final approach: +6deg nose-up flare (render layer also enforces this visual)
    p.bankTilt = 0; // no roll on final approach
    p.throttle = 0.28;
    p.fuel = 44;
    p.gliding = false;
    p.onGround = false;
    p.gearDown = true;
    p.propPhase = 1.6;
    p.shakeX = 0;
    p.shakeY = 0;
    p.layerId = 'low';
    p.windBoost = 0;

    world.storm.x = 21900;
    world.storm.speed = 204;

    state.approach = {
      active: true,
      island: targetIsland,
      spdOk: true,
      descentOk: true,
      distToRunway: Math.round(targetIsland.x - p.x),
    };

    return {
      shot,
      state,
      world,
      render(ctx) {
        renderFlightScene(ctx, state, world, {
          mode: 'landing',
        });
      },
    };
  }

  if (shot === 'winloss') {
    // Both endings side-by-side: left DELIVERED 6/6, right THE WALL GOT YOU
    const winStats = {
      elapsed: 94,
      rings: 15,
      fuel: 28,
      score: 6420,
    };
    const lossStats = {
      elapsed: 78,
      rings: 8,
      fuel: 6,
      score: 2950,
    };
    return {
      shot,
      state,
      world,
      render(ctx) {
        renderWinLossShowcase(ctx, winStats, lossStats);
      },
    };
  }

  return null;
}
