import assert from 'node:assert/strict';
import {
  ISLAND_DEFS,
  WIND_LAYERS,
  TARGET_CRATES,
  MAX_FUEL,
  RING_FUEL_REFILL,
  getWindLayer,
} from './game/src/config.js';
import { createWorld } from './game/src/world.js';
import { createFlightState, stepFlight } from './game/src/flight.js';
import { parseShotParams, buildShotScene } from './game/src/shots.js';

const NO_INPUT = {
  pitchUp: false,
  pitchDown: false,
  throttleUp: false,
  throttleDown: false,
  mouseHold: false,
};

function testWorldAndLayers() {
  assert.equal(ISLAND_DEFS.length, 9, 'Should define 9 named islands');
  assert.equal(WIND_LAYERS.length, 3, 'Should define 3 altitude wind layers');
  assert.equal(getWindLayer(400).name, 'LOW CALM');
  assert.equal(getWindLayer(1500).name, 'MID TAILWIND +40');
  assert.equal(getWindLayer(2500).name, 'HIGH SHEAR');
  assert.equal(getWindLayer(1500).windBoost, 40);

  const w1 = createWorld(20261219);
  const w2 = createWorld(20261219);
  assert.equal(w1.islands.length, 9);
  assert.ok(w1.rings.length >= 20, 'Should place plenty of fuel rings along route');
  assert.deepEqual(
    w1.rings.map((r) => [r.x, r.alt]),
    w2.rings.map((r) => [r.x, r.alt]),
    'World generation must be deterministic for the same seed'
  );
}

function testPhysicsStepAndWindLayers() {
  const world = createWorld(42);
  const state = createFlightState();
  const startX = state.plane.x;
  const startAlt = state.plane.alt;

  // Climb with pitchUp + throttleUp
  for (let i = 0; i < 40; i++) {
    stepFlight(
      state,
      world,
      { ...NO_INPUT, pitchUp: true, throttleUp: true },
      1 / 60
    );
  }
  assert.ok(state.plane.x > startX, 'Plane should advance along route');
  assert.ok(state.plane.alt > startAlt, 'Plane should climb when pitchUp is held');
  assert.ok(state.plane.throttle > 0.6, 'Throttle should increase');

  // Compare ground speed & fuel burn in LOW CALM vs MID TAILWIND +40 vs HIGH SHEAR
  const lowState = createFlightState();
  const midState = createFlightState();
  const highState = createFlightState();
  lowState.plane.alt = 500;
  midState.plane.alt = 1500;
  highState.plane.alt = 2500;
  lowState.plane.airspeed = midState.plane.airspeed = highState.plane.airspeed = 100;
  lowState.plane.throttle = midState.plane.throttle = highState.plane.throttle = 0.7;

  const wLow = createWorld(7);
  const wMid = createWorld(7);
  const wHigh = createWorld(7);
  stepFlight(lowState, wLow, NO_INPUT, 0.05);
  stepFlight(midState, wMid, NO_INPUT, 0.05);
  stepFlight(highState, wHigh, NO_INPUT, 0.05);

  assert.ok(midState.plane.spd > lowState.plane.spd + 30, 'MID layer should grant +40 tailwind boost');
  assert.ok(highState.plane.spd > midState.plane.spd, 'HIGH SHEAR should be faster than MID');
  assert.ok(
    highState.plane.fuel < lowState.plane.fuel,
    'HIGH SHEAR should burn more fuel than LOW CALM'
  );
  assert.ok(
    Math.abs(highState.plane.shakeX) + Math.abs(highState.plane.shakeY) > 0,
    'HIGH SHEAR should shake the plane'
  );
}

function testFuelDrainRingRefillAndGlideCrash() {
  const world = createWorld(99);
  const state = createFlightState();
  state.plane.fuel = 50;

  // Step without rings -> fuel drains
  stepFlight(state, world, NO_INPUT, 0.05);
  assert.ok(state.plane.fuel < 50, 'Fuel should drain during flight');

  // Fly straight through a ring -> +12 fuel refill & score
  const ring = world.rings[0];
  state.plane.x = ring.x - 10;
  state.plane.alt = ring.alt;
  state.plane.fuel = 50;
  const events = stepFlight(state, world, NO_INPUT, 0.02);
  assert.ok(events.includes('ring'), 'Should emit ring event when flying through ring');
  assert.equal(ring.collected, true);
  assert.ok(state.plane.fuel > 61 && state.plane.fuel <= MAX_FUEL, `Ring should refill +${RING_FUEL_REFILL}`);
  assert.equal(state.ringsCollected, 1);

  // Fuel 0 triggers glide mode
  state.plane.fuel = 0.01;
  state.plane.alt = 1200;
  const emptyEvents = stepFlight(state, world, { ...NO_INPUT, throttleUp: true }, 0.05);
  assert.equal(state.plane.fuel, 0);
  assert.equal(state.plane.gliding, true, 'Fuel 0 must enter glide mode');
  assert.ok(emptyEvents.includes('fuel_empty'));

  // Fast touchdown while gliding crashes
  const isl = world.islands[0];
  state.plane.x = isl.x;
  state.plane.alt = isl.runwayAlt + 1;
  state.plane.airspeed = 148;
  state.plane.spd = 148;
  state.plane.vy = -80;
  state.plane.pitch = -0.05;
  state.plane.onGround = false;
  const crashEvents = stepFlight(state, world, NO_INPUT, 0.03);
  assert.equal(state.status, 'loss', 'Fast touchdown must crash');
  assert.equal(state.lossReason, 'crash');
  assert.ok(crashEvents.includes('loss_crash'));
}

function testLandingDeliveryAndWin() {
  const world = createWorld(1234);
  const state = createFlightState();

  for (let i = 0; i < TARGET_CRATES; i++) {
    const isl = world.islands[i];
    state.plane.x = isl.x - 10;
    state.plane.alt = isl.runwayAlt + 1;
    state.plane.airspeed = 82;
    state.plane.spd = 82;
    state.plane.vy = -65;
    state.plane.pitch = -0.04;
    state.plane.onGround = false;
    state.plane.fuel = 65;

    const events = stepFlight(state, world, NO_INPUT, 0.03);
    assert.ok(events.includes('delivery'), `Island ${i + 1} should register delivery`);
    assert.equal(isl.delivered, true);
    assert.equal(state.cratesDelivered, i + 1);

    if (i < TARGET_CRATES - 1) {
      assert.equal(state.status, 'play');
      assert.equal(state.plane.onGround, true);
      // Take off cleanly for next leg
      state.plane.airspeed = 80;
      const toEvents = stepFlight(state, world, { ...NO_INPUT, pitchUp: true }, 0.04);
      assert.ok(toEvents.includes('takeoff'), 'Should take off when pitching up with fuel');
      assert.equal(state.plane.onGround, false);
    } else {
      assert.equal(state.status, 'win', '6th crate delivery must win the game');
      assert.ok(events.includes('win'));
    }
  }
}

function testStormLoss() {
  const world = createWorld(777);
  const state = createFlightState();

  // Put plane loitering slowly in LOW CALM while storm accelerates behind it
  state.plane.alt = 450;
  state.plane.airspeed = 58;
  state.plane.throttle = 0;
  const initialStormSpeed = world.storm.speed;
  world.time = 55;
  world.storm.x = state.plane.x - 24;

  let events = [];
  for (let i = 0; i < 15 && state.status === 'play'; i++) {
    events = stepFlight(state, world, NO_INPUT, 0.05);
  }
  assert.ok(world.storm.speed > initialStormSpeed, 'Storm wall speed must rise over time');
  assert.equal(state.status, 'loss', 'Being caught by storm wall must lose');
  assert.equal(state.lossReason, 'storm');
  assert.ok(events.includes('loss_storm'));
}

function testDeterministicShots() {
  const parsed = parseShotParams('?shot=cover&seed=42');
  assert.equal(parsed.shot, 'cover');
  assert.equal(parsed.seed, 42);

  const cover = buildShotScene('cover', 42);
  assert.ok(cover);
  assert.equal(Math.round(cover.state.plane.alt), 1520);
  assert.equal(Math.round(cover.state.plane.spd), 142);
  assert.equal(Math.round(cover.state.plane.fuel), 37);
  assert.equal(cover.state.cratesDelivered, 4);

  const landing = buildShotScene('landing', 42);
  assert.ok(landing);
  assert.equal(landing.state.plane.gearDown, true);
  assert.equal(landing.state.approach.active, true);

  assert.ok(buildShotScene('title', 42));
  assert.ok(buildShotScene('winloss', 42));
}

testWorldAndLayers();
testPhysicsStepAndWindLayers();
testFuelDrainRingRefillAndGlideCrash();
testLandingDeliveryAndWin();
testStormLoss();
testDeterministicShots();

console.log('PASS');
