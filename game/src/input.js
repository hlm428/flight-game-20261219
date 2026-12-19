// STORMPOST — Keyboard & mouse input controller (logical 1280x720 canvas coords).

import { WIDTH, HEIGHT } from './config.js';

export function createInput(canvas, callbacks = {}) {
  const keys = new Set();
  const state = {
    pitchUp: false,
    pitchDown: false,
    throttleUp: false,
    throttleDown: false,
    mouseHold: false,
    pointerX: WIDTH / 2,
    pointerY: HEIGHT / 2,
  };

  function syncKeys() {
    state.pitchUp = keys.has('ArrowUp') || keys.has('KeyW') || keys.has('Space');
    state.pitchDown = keys.has('ArrowDown') || keys.has('KeyS');
    state.throttleUp = keys.has('ArrowRight') || keys.has('KeyD');
    state.throttleDown = keys.has('ArrowLeft') || keys.has('KeyA');
  }

  function toLogicalCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: WIDTH / 2, y: HEIGHT / 2 };
    const x = ((evt.clientX - rect.left) / rect.width) * WIDTH;
    const y = ((evt.clientY - rect.top) / rect.height) * HEIGHT;
    return { x, y };
  }

  function notifyUnlock() {
    if (callbacks.onFirstInput) callbacks.onFirstInput();
  }

  function onKeyDown(evt) {
    notifyUnlock();
    const code = evt.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      evt.preventDefault();
    }

    if (code === 'KeyP' && !evt.repeat) {
      if (callbacks.onPauseToggle) callbacks.onPauseToggle();
      return;
    }
    if (code === 'KeyR' && !evt.repeat) {
      if (callbacks.onRestart) callbacks.onRestart();
      return;
    }
    if (code === 'Enter' && !evt.repeat) {
      if (callbacks.onConfirm) callbacks.onConfirm();
      return;
    }

    keys.add(code);
    syncKeys();
  }

  function onKeyUp(evt) {
    keys.delete(evt.code);
    syncKeys();
  }

  function onBlur() {
    keys.clear();
    state.mouseHold = false;
    syncKeys();
  }

  function onPointerDown(evt) {
    notifyUnlock();
    const pos = toLogicalCoords(evt);
    state.pointerX = pos.x;
    state.pointerY = pos.y;
    state.mouseHold = true;
    if (callbacks.onCanvasClick) {
      callbacks.onCanvasClick(pos.x, pos.y);
    }
  }

  function onPointerMove(evt) {
    const pos = toLogicalCoords(evt);
    state.pointerX = pos.x;
    state.pointerY = pos.y;
  }

  function onPointerUp() {
    state.mouseHold = false;
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  return {
    state,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    },
  };
}
