// STORMPOST — Flight physics, wind layers, fuel drain/glide, ring collection, landing delivery, win/loss.

import {
  MAX_ALT,
  MAX_FUEL,
  TARGET_CRATES,
  WORLD_SPEED_SCALE,
  MIN_AIRSPEED,
  MAX_AIRSPEED,
  GLIDE_TARGET_SPEED,
  BASE_FUEL_BURN,
  IDLE_FUEL_BURN,
  SAFE_LAND_SPD,
  SAFE_LAND_DESCENT,
  SAFE_LAND_PITCH,
  GEAR_DEPLOY_DIST,
  GEAR_DEPLOY_ALT,
  RING_SCORE,
  DELIVERY_SCORE,
  GENTLE_LANDING_BONUS,
  getWindLayer,
} from './config.js';
import {
  updateStorm,
  updateEffects,
  spawnParticles,
  pushCallout,
  findNearestIsland,
} from './world.js';

export function createFlightState() {
  return {
    status: 'play', // 'title' | 'play' | 'paused' | 'win' | 'loss'
    lossReason: null, // 'storm' | 'crash'
    crashDetail: '',
    cratesDelivered: 0,
    ringsCollected: 0,
    score: 0,
    elapsed: 0,
    plane: {
      x: 180,
      alt: 1180,
      airspeed: 102,
      spd: 142, // ground speed in knots (airspeed + windBoost)
      vy: 0,    // vertical speed in ft/s
      pitch: 0, // radians, positive = nose up
      throttle: 0.52,
      fuel: MAX_FUEL,
      gliding: false,
      onGround: false,
      groundIslandIndex: -1,
      gearDown: false,
      propPhase: 0,
      shakeX: 0,
      shakeY: 0,
      layerId: 'mid',
      windBoost: 40,
      justDeliveredTimer: 0,
    },
    approach: {
      active: false,
      island: null,
      spdOk: true,
      descentOk: true,
      distToRunway: Infinity,
    },
  };
}

export function stepFlight(state, world, input, dt) {
  const events = [];
  if (state.status !== 'play') return events;

  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  if (clampedDt <= 0) return events;

  const p = state.plane;
  const prevFuel = p.fuel;

  state.elapsed += clampedDt;
  world.time += clampedDt;

  // Throttle control (Left/Right or A/D)
  const throttleRate = 0.72;
  if (input.throttleUp) {
    p.throttle = Math.min(1, p.throttle + throttleRate * clampedDt);
  }
  if (input.throttleDown) {
    p.throttle = Math.max(0, p.throttle - throttleRate * clampedDt);
  }

  // Current altitude wind layer
  const layer = getWindLayer(p.alt);
  p.layerId = layer.id;
  p.windBoost = p.onGround ? Math.round(layer.windBoost * 0.15) : layer.windBoost;

  // Fuel consumption
  if (p.fuel > 0) {
    const activeBurn = p.onGround && p.throttle < 0.08 ? IDLE_FUEL_BURN * 0.4 : (IDLE_FUEL_BURN + p.throttle * (BASE_FUEL_BURN - IDLE_FUEL_BURN));
    const burn = activeBurn * layer.fuelMult * clampedDt;
    p.fuel = Math.max(0, p.fuel - burn);
    p.gliding = false;
    if (p.fuel === 0 && prevFuel > 0) {
      p.gliding = true;
      events.push('fuel_empty');
      pushCallout(world, 'FUEL EMPTY — GLIDE MODE!', '#ff7043', 2.4);
    }
  } else {
    p.gliding = true;
  }

  // Pitch control (Up/Down or W/S or Mouse Hold = climb)
  const wantClimb = Boolean(input.pitchUp || input.mouseHold);
  const wantDive = Boolean(input.pitchDown);

  if (p.onGround) {
    const isl = world.islands[p.groundIslandIndex];
    p.pitch = 0;
    p.vy = 0;
    p.alt = isl ? isl.runwayAlt : p.alt;

    // Ground roll physics
    if (p.fuel > 0 && (wantClimb || p.throttle > 0.35)) {
      const targetGroundRoll = wantClimb ? Math.max(96, MIN_AIRSPEED + p.throttle * 75) : (40 + p.throttle * 90);
      p.airspeed += (targetGroundRoll - p.airspeed) * Math.min(1, clampedDt * 2.6);
    } else {
      // Rolling drag / braking on runway
      const brake = input.throttleDown ? 58 : 26;
      p.airspeed = Math.max(0, p.airspeed - brake * clampedDt);
    }

    p.spd = Math.max(0, p.airspeed + p.windBoost);
    p.x += p.spd * WORLD_SPEED_SCALE * clampedDt;

    // Takeoff from runway
    if (wantClimb && p.fuel > 0 && p.airspeed >= 68) {
      p.onGround = false;
      p.groundIslandIndex = -1;
      p.pitch = 0.24;
      p.vy = 165;
      p.alt += 10;
      p.throttle = Math.max(p.throttle, 0.65);
      events.push('takeoff');
      pushCallout(world, 'AIRBORNE!', '#90f1ef', 1.1);
    } else if (isl && p.x > isl.runwayEnd) {
      // Rolled off end of runway
      p.onGround = false;
      p.groundIslandIndex = -1;
      if (p.airspeed >= 66) {
        p.vy = 35;
        p.pitch = 0.08;
      } else {
        p.vy = -60;
        p.pitch = -0.15;
      }
    }
  } else {
    // Airborne pitch control
    const pitchRate = 1.65;
    if (wantClimb && !wantDive) {
      p.pitch = Math.min(0.54, p.pitch + pitchRate * clampedDt);
    } else if (wantDive && !wantClimb) {
      p.pitch = Math.max(-0.54, p.pitch - pitchRate * clampedDt);
    } else {
      // Gentle aerodynamic stability
      const naturalTrim = p.gliding ? -0.07 : 0.0;
      const diff = naturalTrim - p.pitch;
      p.pitch += diff * Math.min(1, clampedDt * 2.1);
    }

    // Airspeed dynamics
    if (!p.gliding) {
      // Pitching down adds speed, pitching up slightly slows
      const pitchSpeedBias = -p.pitch * 36;
      const targetAir = Math.max(
        MIN_AIRSPEED,
        Math.min(MAX_AIRSPEED + 12, MIN_AIRSPEED + p.throttle * (MAX_AIRSPEED - MIN_AIRSPEED) + pitchSpeedBias)
      );
      p.airspeed += (targetAir - p.airspeed) * Math.min(1, clampedDt * 2.2);
    } else {
      // Gliding: energy trade between pitch and airspeed
      const glideTarget = Math.max(54, Math.min(148, GLIDE_TARGET_SPEED - p.pitch * 95));
      p.airspeed += (glideTarget - p.airspeed) * Math.min(1, clampedDt * 1.35);
    }

    // Deterministic turbulence in HIGH SHEAR (and gentle ripple in MID)
    let gustVy = 0;
    if (layer.turbulence > 0) {
      const t = world.time;
      const phase = (world.seed % 97) * 0.13;
      const wave1 = Math.sin(t * 7.3 + phase);
      const wave2 = Math.cos(t * 13.1 + phase * 1.7);
      const wave3 = Math.sin(t * 21.7 + phase * 0.5);
      const amp = layer.turbulence;
      gustVy = (wave1 * 68 + wave2 * 44) * amp;
      p.pitch = Math.max(-0.56, Math.min(0.56, p.pitch + wave2 * 0.24 * amp * clampedDt));
      p.shakeX = wave3 * 4.5 * amp;
      p.shakeY = (wave1 * 4.2 + wave2 * 2.8) * amp;
    } else {
      p.shakeX = 0;
      p.shakeY = 0;
    }

    // Vertical velocity (ft/s)
    const glideSink = p.gliding ? 72 : Math.max(0, (76 - p.airspeed) * 1.6);
    const climbRate = Math.sin(p.pitch) * p.airspeed * 4.65;
    const targetVy = climbRate - glideSink + gustVy;
    p.vy += (targetVy - p.vy) * Math.min(1, clampedDt * 4.8);

    // Ground speed & world displacement
    p.spd = Math.max(35, p.airspeed + layer.windBoost);
    p.x += p.spd * WORLD_SPEED_SCALE * clampedDt;
    p.alt += p.vy * clampedDt;

    // Ceiling clamp
    if (p.alt > MAX_ALT) {
      p.alt = MAX_ALT;
      if (p.vy > 0) p.vy *= 0.2;
      if (p.pitch > 0) p.pitch *= 0.6;
    }
  }

  // Propeller spin & delivery flash timer
  const propSpeed = p.gliding ? 5 : 18 + p.throttle * 24;
  p.propPhase = (p.propPhase + propSpeed * clampedDt) % (Math.PI * 2);
  if (p.justDeliveredTimer > 0) {
    p.justDeliveredTimer = Math.max(0, p.justDeliveredTimer - clampedDt);
  }

  // Contrail history
  world.contrail.push({ x: p.x - 28, alt: p.alt, layerId: p.layerId });
  if (world.contrail.length > 48) {
    world.contrail.shift();
  }

  // Approach detection & automatic landing gear
  const nearestInfo = findNearestIsland(world, p.x);
  const nearest = nearestInfo.island;
  const distToNearest = nearestInfo.dist;
  const approaching = Boolean(nearest && distToNearest <= GEAR_DEPLOY_DIST && p.alt <= GEAR_DEPLOY_ALT);
  p.gearDown = p.onGround || approaching;

  if (nearest && (approaching || p.onGround)) {
    const descent = Math.max(0, -p.vy);
    state.approach = {
      active: true,
      island: nearest,
      spdOk: p.spd <= SAFE_LAND_SPD,
      descentOk: descent <= SAFE_LAND_DESCENT,
      distToRunway: Math.round(nearest.x - p.x),
    };
  } else {
    state.approach = {
      active: false,
      island: null,
      spdOk: true,
      descentOk: true,
      distToRunway: Infinity,
    };
  }

  // Ring collection
  for (const ring of world.rings) {
    if (ring.collected) continue;
    if (Math.abs(p.x - ring.x) <= ring.xRadius && Math.abs(p.alt - ring.alt) <= ring.radius) {
      ring.collected = true;
      p.fuel = Math.min(MAX_FUEL, p.fuel + ring.refill);
      p.gliding = p.fuel <= 0;
      state.ringsCollected += 1;
      state.score += RING_SCORE;
      events.push('ring');
      spawnParticles(world, ring.x, ring.alt, 14, '#7ef7b4', 1.1, ring.id + 1);
      pushCallout(world, `+${ring.refill} FUEL  +${RING_SCORE}`, '#7ef7b4', 1.4);
    }
  }

  // Touchdown / Sea collision check (when airborne)
  if (!p.onGround) {
    let landedIsland = null;
    for (const isl of world.islands) {
      if (p.x >= isl.runwayStart && p.x <= isl.runwayEnd) {
        if (p.alt <= isl.runwayAlt + 2 && p.vy <= 20) {
          landedIsland = isl;
          break;
        }
      }
    }

    if (landedIsland) {
      const descentRate = Math.max(0, -p.vy);
      const speedSafe = p.spd <= SAFE_LAND_SPD;
      const descentSafe = descentRate <= SAFE_LAND_DESCENT;
      const pitchSafe = p.pitch >= SAFE_LAND_PITCH;

      if (speedSafe && descentSafe && pitchSafe) {
        // Safe touchdown!
        p.onGround = true;
        p.groundIslandIndex = landedIsland.index;
        p.alt = landedIsland.runwayAlt;
        p.vy = 0;
        p.pitch = 0;
        p.shakeX = 0;
        p.shakeY = 0;
        p.gearDown = true;

        if (!landedIsland.delivered) {
          landedIsland.delivered = true;
          state.cratesDelivered += 1;
          const gentle = p.spd <= 98 && descentRate <= 115;
          const bonus = gentle ? GENTLE_LANDING_BONUS : 0;
          state.score += DELIVERY_SCORE + bonus;
          p.justDeliveredTimer = 1.6;
          events.push('delivery');
          spawnParticles(world, p.x, p.alt + 18, 22, '#ffd166', 1.25, landedIsland.index + 31);
          pushCallout(
            world,
            `CRATE DELIVERED · ${landedIsland.name} (${state.cratesDelivered}/${TARGET_CRATES})`,
            '#ffd166',
            2.1
          );

          if (state.cratesDelivered >= TARGET_CRATES) {
            state.status = 'win';
            state.score += Math.round(p.fuel * 15);
            events.push('win');
            updateEffects(world, clampedDt);
            return events;
          }
        }
      } else {
        // Hard crash on runway
        p.alt = landedIsland.runwayAlt;
        p.vy = 0;
        state.status = 'loss';
        state.lossReason = 'crash';
        state.crashDetail = !speedSafe
          ? `TOUCHDOWN TOO FAST (${Math.round(p.spd)} KT)`
          : 'HARD IMPACT — DESCENT TOO STEEP';
        events.push('loss_crash');
        spawnParticles(world, p.x, p.alt + 12, 28, '#ff5a1f', 1.6, 99);
        updateEffects(world, clampedDt);
        return events;
      }
    } else if (p.alt <= 0) {
      // Crashed into the sea
      p.alt = 0;
      p.vy = 0;
      state.status = 'loss';
      state.lossReason = 'crash';
      state.crashDetail = 'DITCHED IN THE SEA';
      events.push('loss_crash');
      spawnParticles(world, p.x, 8, 24, '#7bdff2', 1.4, 77);
      updateEffects(world, clampedDt);
      return events;
    }
  }

  // Advance storm wall
  updateStorm(world, clampedDt, p.x);
  if (world.storm.x >= p.x - 18) {
    state.status = 'loss';
    state.lossReason = 'storm';
    state.crashDetail = 'SWALLOWED BY THE STORM WALL';
    events.push('loss_storm');
    updateEffects(world, clampedDt);
    return events;
  }

  updateEffects(world, clampedDt);
  return events;
}
