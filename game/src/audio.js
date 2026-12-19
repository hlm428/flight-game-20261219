// STORMPOST — Procedural WebAudio synthesizer (muted until first user input, zero external assets).

export function createAudio() {
  let ctx = null;
  let unlocked = false;
  let muted = false;
  let engineOsc = null;
  let engineGain = null;

  function ensureContext() {
    if (ctx || typeof window === 'undefined') return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    const c = ensureContext();
    if (!c) return;
    unlocked = true;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    try {
      engineOsc = c.createOscillator();
      engineGain = c.createGain();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 68;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(c.destination);
      engineOsc.start();
    } catch {
      engineOsc = null;
      engineGain = null;
    }
  }

  function playTone(freqStart, freqEnd, duration, type = 'triangle', gainVal = 0.12, delay = 0) {
    if (!unlocked || muted || !ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainVal, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  function updateEngine(active, throttle, gliding, layerId) {
    if (!unlocked || muted || !ctx || !engineOsc || !engineGain) return;
    try {
      const now = ctx.currentTime;
      if (!active || gliding) {
        engineGain.gain.setTargetAtTime(0.0, now, 0.08);
      } else {
        const shearBonus = layerId === 'high' ? 18 : layerId === 'mid' ? 6 : 0;
        engineOsc.frequency.setTargetAtTime(56 + throttle * 52 + shearBonus, now, 0.08);
        engineGain.gain.setTargetAtTime(0.024 + throttle * 0.022, now, 0.08);
      }
    } catch {
      // Ignore
    }
  }

  function playClick() {
    playTone(540, 780, 0.07, 'square', 0.07);
  }

  function playRing() {
    playTone(523.25, 659.25, 0.11, 'triangle', 0.13, 0);
    playTone(783.99, 1046.5, 0.16, 'sine', 0.12, 0.07);
  }

  function playDelivery() {
    playTone(440, 440, 0.1, 'triangle', 0.13, 0);
    playTone(554.37, 554.37, 0.11, 'triangle', 0.13, 0.09);
    playTone(659.25, 880, 0.22, 'triangle', 0.15, 0.18);
  }

  function playTakeoff() {
    playTone(220, 460, 0.18, 'sawtooth', 0.06);
  }

  function playFuelEmpty() {
    playTone(360, 140, 0.32, 'sawtooth', 0.1);
    playTone(240, 110, 0.28, 'square', 0.07, 0.14);
  }

  function playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, n * 1.01, 0.24, 'triangle', 0.14, idx * 0.1);
    });
  }

  function playLoss(isStorm) {
    if (isStorm) {
      playTone(180, 52, 0.55, 'sawtooth', 0.14, 0);
      playTone(110, 38, 0.65, 'square', 0.11, 0.12);
    } else {
      playTone(240, 48, 0.38, 'sawtooth', 0.16, 0);
      playTone(95, 36, 0.42, 'triangle', 0.14, 0.06);
    }
  }

  return {
    unlock,
    updateEngine,
    playClick,
    playRing,
    playDelivery,
    playTakeoff,
    playFuelEmpty,
    playWin,
    playLoss,
    setMuted(v) {
      muted = Boolean(v);
      if (muted && engineGain && ctx) {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      }
    },
  };
}
