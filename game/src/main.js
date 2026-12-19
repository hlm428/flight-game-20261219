// STORMPOST — Main entry point: loop, state machine (title/play/paused/win/loss), shot mode, audio/input wiring.

import { WIDTH, HEIGHT } from './config.js';
import { createWorld } from './world.js';
import { createFlightState, stepFlight } from './flight.js';
import {
  renderFlightScene,
  renderTitleScreen,
  renderEndScreen,
  TITLE_PLAY_BTN,
  END_RESTART_BTN,
} from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { parseShotParams, buildShotScene } from './shots.js';

function hitRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

async function init() {
  try { await Promise.all([document.fonts.load('700 40px StormDisplay'),document.fonts.load('500 14px StormUI'),document.fonts.load('600 14px StormUI'),document.fonts.load('700 14px StormUI')]); } catch {}
  const canvas = document.getElementById('game');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = WIDTH;
  canvas.height = HEIGHT;

  const { shot, seed } = parseShotParams(window.location.search);

  // Deterministic screenshot scene mode: render once, paused, zero animation randomness
  if (shot) {
    const scene = buildShotScene(shot, seed);
    if (scene) {
      scene.render(ctx);
      document.documentElement.dataset.shotReady = shot;
      return;
    }
  }

  const audio = createAudio();
  let world = createWorld(seed);
  let state = createFlightState();
  state.status = 'title';

  function startRun() {
    world = createWorld(seed);
    state = createFlightState();
    state.status = 'play';
    audio.playClick();
  }

  function handlePauseToggle() {
    if (state.status === 'play') {
      state.status = 'paused';
      audio.updateEngine(false, 0, true, 'low');
      audio.playClick();
    } else if (state.status === 'paused') {
      state.status = 'play';
      audio.playClick();
    }
  }

  function handleRestart() {
    if (state.status !== 'title') {
      startRun();
    }
  }

  function handleConfirm() {
    if (state.status === 'title' || state.status === 'win' || state.status === 'loss') {
      startRun();
    } else if (state.status === 'paused') {
      state.status = 'play';
      audio.playClick();
    }
  }

  function handleCanvasClick(x, y) {
    if (state.status === 'title') {
      if (hitRect(x, y, TITLE_PLAY_BTN)) {
        startRun();
      }
      return;
    }
    if (state.status === 'win' || state.status === 'loss') {
      if (hitRect(x, y, END_RESTART_BTN)) {
        startRun();
      }
      return;
    }
  }

  const inputController = createInput(canvas, {
    onFirstInput: () => audio.unlock(),
    onPauseToggle: handlePauseToggle,
    onRestart: handleRestart,
    onConfirm: handleConfirm,
    onCanvasClick: handleCanvasClick,
  });

  let lastTs = performance.now();

  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;

    if (state.status === 'title') {
      world.time += dt * 0.45;
      audio.updateEngine(false, 0, true, 'low');
      renderTitleScreen(ctx, world);
    } else if (state.status === 'play') {
      const events = stepFlight(state, world, inputController.state, dt);
      for (const ev of events) {
        if (ev === 'ring') audio.playRing();
        else if (ev === 'delivery') audio.playDelivery();
        else if (ev === 'takeoff') audio.playTakeoff();
        else if (ev === 'fuel_empty') audio.playFuelEmpty();
        else if (ev === 'win') audio.playWin();
        else if (ev === 'loss_storm') audio.playLoss(true);
        else if (ev === 'loss_crash') audio.playLoss(false);
      }
      audio.updateEngine(
        state.status === 'play',
        state.plane.throttle,
        state.plane.gliding,
        state.plane.layerId
      );
      if (state.status === 'win' || state.status === 'loss') {
        renderEndScreen(ctx, state, world);
      } else {
        renderFlightScene(ctx, state, world, { mode: 'play' });
      }
    } else if (state.status === 'paused') {
      audio.updateEngine(false, 0, true, 'low');
      renderFlightScene(ctx, state, world, { mode: 'play', showPauseBanner: true });
    } else if (state.status === 'win' || state.status === 'loss') {
      audio.updateEngine(false, 0, true, 'low');
      renderEndScreen(ctx, state, world);
    }

    requestAnimationFrame(frame);
  }

  // Initial synchronous render so first frame is crisp immediately
  renderTitleScreen(ctx, world);
  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
