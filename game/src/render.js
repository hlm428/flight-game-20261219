// STORMPOST — Exquisite golden-hour postcard Canvas renderer (1280x720).
// Aesthetic: Alto's Adventure + Monument Valley + vintage golden-hour travel postcard.
// One warm light, flat layered silhouettes, restraint, negative space, ink-on-card UI.

import {
  WIDTH,
  HEIGHT,
  SKY_TOP_Y,
  SEA_Y,
  MAX_ALT,
  MAX_FUEL,
  TARGET_CRATES,
  ROUTE_LENGTH,
  WIND_LAYERS,
  ISLAND_DEFS,
  SAFE_LAND_SPD,
  SAFE_LAND_DESCENT,
  altToScreenY,
  createRng,
} from './config.js';

export const TITLE_PLAY_BTN = { x: 528, y: 572, w: 224, h: 50 };
export const END_RESTART_BTN = { x: 465, y: 562, w: 350, h: 68 };

// Embedded subset fonts (game/fonts.css, base64 woff2): exactly two families.
// StormDisplay = condensed extra-bold postal-stamp display; StormUI = semi-condensed UI/numerals.
const FONT_DISPLAY = '"StormDisplay", sans-serif';
const FONT_NUM = '"StormUI", sans-serif';
const FONT_UI = '"StormUI", sans-serif';
const FONT_SERIF = '"StormUI", sans-serif'; // legacy alias: no serif anywhere

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Geometry, Typography & Deterministic Scene Data
// ---------------------------------------------------------------------------

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawTrackedText(ctx, text, x, y, tracking = 0, align = 'left') {
  if (!tracking || text.length <= 1) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    return;
  }
  const chars = [...text];
  let totalW = 0;
  const widths = new Array(chars.length);
  for (let i = 0; i < chars.length; i++) {
    const w = ctx.measureText(chars[i]).width;
    widths[i] = w;
    totalW += w + (i < chars.length - 1 ? tracking : 0);
  }
  let cx = x;
  if (align === 'center') cx = x - totalW * 0.5;
  else if (align === 'right') cx = x - totalW;

  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + tracking;
  }
}

function drawTrackedTextHalo(
  ctx, text, x, y, tracking = 0, align = 'left',
  fillColor = '#fff6e4', _haloColor = null, _haloWidth = null
) {
  // Soft shadow + translucent rounded backdrop (no heavy stroke outline).
  ctx.save();
  const totalW = measureTrackedText(ctx, text, tracking);
  const fontPx = parseFloat((ctx.font.match(/(\d+(?:\.\d+)?)px/) || [0, 12])[1]);
  const left = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
  const base = ctx.textBaseline;
  const top = base === 'middle' ? y - fontPx * 0.72 : base === 'top' ? y - 2 : y - fontPx * 1.02;
  ctx.fillStyle = 'rgba(18, 10, 28, 0.35)';
  roundRectPath(ctx, left - 6, top, totalW + 12, fontPx * 1.44, 6);
  ctx.fill();
  ctx.shadowColor = 'rgba(10, 6, 18, 0.5)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = fillColor;
  drawTrackedText(ctx, text, x, y, tracking, align);
  ctx.restore();
}

function measureTrackedText(ctx, text, tracking = 0) {
  if (!tracking || text.length <= 1) return ctx.measureText(text).width;
  let totalW = 0;
  for (let i = 0; i < text.length; i++) {
    totalW += ctx.measureText(text[i]).width + (i < text.length - 1 ? tracking : 0);
  }
  return totalW;
}

function drawFourPointStar(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.closePath();
  ctx.fill();
}

// Sparse delicate early stars in upper twilight zenith
const EARLY_STARS = (() => {
  const rng = createRng(20260719);
  const stars = [];
  for (let i = 0; i < 34; i++) {
    stars.push({
      x: rng() * WIDTH,
      y: 16 + rng() * 215,
      r: 0.65 + rng() * 1.15,
      sparkle: i % 7 === 0,
      phase: rng() * Math.PI * 2,
      speed: 0.9 + rng() * 1.4,
    });
  }
  return stars;
})();

// Alto's Adventure style elongated flat-bottomed cloud shelves (3 substantial shelves, 54-72px tall)
const STRATA_CLOUDS = [
  {
    depth: 0,
    x: 1054,
    alt: 2344,
    w: 580,
    h: 58,
    parallax: 0.115,
    drift: 5,
    alpha: 0.88,
    domes: [
      { x: -0.34, h: 0.48 },
      { x: -0.10, h: 0.94 },
      { x: 0.16, h: 0.82 },
      { x: 0.36, h: 0.44 },
    ],
  },
  {
    depth: 1,
    x: 857,
    alt: 1277,
    w: 650,
    h: 72,
    parallax: 0.12,
    drift: 8,
    alpha: 0.90,
    domes: [
      { x: -0.36, h: 0.46 },
      { x: -0.14, h: 0.86 },
      { x: 0.12, h: 1.0 },
      { x: 0.35, h: 0.52 },
    ],
  },
  {
    depth: 2,
    x: 690,
    alt: 750,
    w: 510,
    h: 54,
    parallax: 0.11,
    drift: 11,
    alpha: 0.86,
    domes: [
      { x: -0.33, h: 0.44 },
      { x: -0.08, h: 0.92 },
      { x: 0.18, h: 0.78 },
      { x: 0.37, h: 0.42 },
    ],
  },
];

// Precomputed Monument Valley / Alto distant archipelago mountain silhouettes
// Varied profiles (mesas, stepped ridges, sweeping saddles, volcanic spires — never identical triangles)
const RIDGE_CHAINS = {
  far: {
    span: 2560,
    pts: [
      { x: 0, h: 48, kind: 'curve' },
      { x: 155, h: 128, kind: 'mesa', w: 72 },
      { x: 355, h: 58, kind: 'curve' },
      { x: 520, h: 156, kind: 'peak' },
      { x: 645, h: 102, kind: 'shoulder' },
      { x: 830, h: 42, kind: 'curve' },
      { x: 1020, h: 114, kind: 'mesa', w: 94 },
      { x: 1210, h: 138, kind: 'peak' },
      { x: 1385, h: 64, kind: 'curve' },
      { x: 1595, h: 96, kind: 'mesa', w: 60 },
      { x: 1790, h: 162, kind: 'peak' },
      { x: 1945, h: 86, kind: 'shoulder' },
      { x: 2145, h: 46, kind: 'curve' },
      { x: 2350, h: 122, kind: 'mesa', w: 80 },
      { x: 2560, h: 48, kind: 'curve' },
    ],
  },
  mid: {
    span: 2240,
    pts: [
      { x: 0, h: 28, kind: 'curve' },
      { x: 140, h: 74, kind: 'shoulder' },
      { x: 285, h: 104, kind: 'mesa', w: 54 },
      { x: 465, h: 36, kind: 'curve' },
      { x: 645, h: 88, kind: 'peak' },
      { x: 810, h: 54, kind: 'mesa', w: 46 },
      { x: 995, h: 24, kind: 'curve' },
      { x: 1185, h: 98, kind: 'peak' },
      { x: 1320, h: 68, kind: 'shoulder' },
      { x: 1515, h: 32, kind: 'curve' },
      { x: 1690, h: 108, kind: 'mesa', w: 68 },
      { x: 1895, h: 62, kind: 'peak' },
      { x: 2060, h: 40, kind: 'curve' },
      { x: 2240, h: 28, kind: 'curve' },
    ],
  },
  near: {
    span: 1920,
    pts: [
      { x: 0, h: 16, kind: 'curve' },
      { x: 175, h: 52, kind: 'mesa', w: 44 },
      { x: 350, h: 20, kind: 'curve' },
      { x: 520, h: 60, kind: 'peak' },
      { x: 680, h: 34, kind: 'shoulder' },
      { x: 890, h: 14, kind: 'curve' },
      { x: 1070, h: 46, kind: 'mesa', w: 56 },
      { x: 1265, h: 64, kind: 'peak' },
      { x: 1455, h: 24, kind: 'curve' },
      { x: 1650, h: 50, kind: 'shoulder' },
      { x: 1805, h: 28, kind: 'curve' },
      { x: 1920, h: 16, kind: 'curve' },
    ],
  },
};

// ---------------------------------------------------------------------------
// Per-Context Cached Gradients & Grain Pattern (Zero Hot-Path Allocations)
// ---------------------------------------------------------------------------

const CTX_CACHE = new WeakMap();

function getCache(ctx) {
  let cache = CTX_CACHE.get(ctx);
  if (cache) return cache;

  // Main golden-hour sky gradient (warm plum zenith -> rose -> apricot -> cream horizon)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, SEA_Y);
  skyGrad.addColorStop(0.0, '#18132b');
  skyGrad.addColorStop(0.18, '#2d1f44');
  skyGrad.addColorStop(0.38, '#5c3358');
  skyGrad.addColorStop(0.58, '#a44e60');
  skyGrad.addColorStop(0.77, '#de8257');
  skyGrad.addColorStop(0.91, '#f4bc70');
  skyGrad.addColorStop(1.0, '#fde6ae');

  // Landing golden-hour coastal sky (seaY = 602)
  const landingSkyGrad = ctx.createLinearGradient(0, 0, 0, 602);
  landingSkyGrad.addColorStop(0.0, '#1a142d');
  landingSkyGrad.addColorStop(0.22, '#332248');
  landingSkyGrad.addColorStop(0.46, '#6d3a5b');
  landingSkyGrad.addColorStop(0.68, '#b85b5e');
  landingSkyGrad.addColorStop(0.86, '#eb9f5e');
  landingSkyGrad.addColorStop(1.0, '#fde4a8');

  // Title golden-hour sky (seaY = 530 so PLAY button sits off ridge on sea margin)
  const titleSkyGrad = ctx.createLinearGradient(0, 0, 0, 530);
  titleSkyGrad.addColorStop(0.0, '#18132b');
  titleSkyGrad.addColorStop(0.20, '#2e1f45');
  titleSkyGrad.addColorStop(0.42, '#62355a');
  titleSkyGrad.addColorStop(0.64, '#ab5260');
  titleSkyGrad.addColorStop(0.82, '#e28858');
  titleSkyGrad.addColorStop(0.94, '#f6c274');
  titleSkyGrad.addColorStop(1.0, '#fde6ae');

  // Warm twilight plum-slate sea (SEA_Y = 616) — clear value separation from cream horizon, zero cold cyan
  const seaGrad = ctx.createLinearGradient(0, SEA_Y, 0, HEIGHT);
  seaGrad.addColorStop(0.0, '#3a3c4b');
  seaGrad.addColorStop(0.18, '#252938');
  seaGrad.addColorStop(0.56, '#171b27');
  seaGrad.addColorStop(1.0, '#0e111b');

  // Title sea (seaY = 530)
  const titleSeaGrad = ctx.createLinearGradient(0, 530, 0, HEIGHT);
  titleSeaGrad.addColorStop(0.0, '#3a3c4b');
  titleSeaGrad.addColorStop(0.16, '#252938');
  titleSeaGrad.addColorStop(0.54, '#161a26');
  titleSeaGrad.addColorStop(1.0, '#0d101a');

  // Landing sea (seaY = 602)
  const landingSeaGrad = ctx.createLinearGradient(0, 602, 0, HEIGHT);
  landingSeaGrad.addColorStop(0.0, '#3c3d4b');
  landingSeaGrad.addColorStop(0.18, '#262938');
  landingSeaGrad.addColorStop(0.56, '#171b27');
  landingSeaGrad.addColorStop(1.0, '#0e111b');

  // Horizon golden mist & water reflection
  const horizonMistGrad = ctx.createLinearGradient(0, SEA_Y - 58, 0, SEA_Y + 4);
  horizonMistGrad.addColorStop(0, 'rgba(253, 218, 156, 0)');
  horizonMistGrad.addColorStop(0.55, 'rgba(252, 206, 140, 0.16)');
  horizonMistGrad.addColorStop(1, 'rgba(253, 226, 168, 0.38)');

  const horizonReflectGrad = ctx.createLinearGradient(0, SEA_Y, 0, SEA_Y + 34);
  horizonReflectGrad.addColorStop(0, 'rgba(255, 226, 166, 0.42)');
  horizonReflectGrad.addColorStop(0.36, 'rgba(244, 176, 114, 0.18)');
  horizonReflectGrad.addColorStop(1, 'rgba(244, 174, 114, 0)');

  // Distant mountain range gradients + warm back-to-front atmospheric haze veils (relative to horizon = 0)
  const farRidgeGrad = ctx.createLinearGradient(0, -168, 0, 6);
  farRidgeGrad.addColorStop(0, 'rgba(138, 84, 110, 0.40)');
  farRidgeGrad.addColorStop(0.62, 'rgba(186, 110, 108, 0.32)');
  farRidgeGrad.addColorStop(1, 'rgba(236, 162, 122, 0.24)');

  const farHazeGrad = ctx.createLinearGradient(0, -148, 0, 4);
  farHazeGrad.addColorStop(0, 'rgba(248, 186, 134, 0)');
  farHazeGrad.addColorStop(0.55, 'rgba(246, 176, 124, 0.14)');
  farHazeGrad.addColorStop(1, 'rgba(254, 214, 152, 0.32)');

  const midRidgeGrad = ctx.createLinearGradient(0, -114, 0, 6);
  midRidgeGrad.addColorStop(0, 'rgba(94, 56, 86, 0.56)');
  midRidgeGrad.addColorStop(0.68, 'rgba(138, 78, 92, 0.46)');
  midRidgeGrad.addColorStop(1, 'rgba(188, 116, 104, 0.34)');

  const midHazeGrad = ctx.createLinearGradient(0, -96, 0, 4);
  midHazeGrad.addColorStop(0, 'rgba(252, 198, 138, 0)');
  midHazeGrad.addColorStop(0.6, 'rgba(252, 196, 134, 0.12)');
  midHazeGrad.addColorStop(1, 'rgba(254, 220, 158, 0.28)');

  const nearRidgeGrad = ctx.createLinearGradient(0, -72, 0, 6);
  nearRidgeGrad.addColorStop(0, 'rgba(60, 38, 66, 0.68)');
  nearRidgeGrad.addColorStop(0.7, 'rgba(96, 58, 76, 0.58)');
  nearRidgeGrad.addColorStop(1, 'rgba(128, 80, 86, 0.46)');

  // Sun gradients (drawn in local sun coords via ctx.translate) — soft velvety golden halo
  const sunOuterHalo = ctx.createRadialGradient(0, 0, 22, 0, 0, 340);
  sunOuterHalo.addColorStop(0.0, 'rgba(255, 240, 196, 0.42)');
  sunOuterHalo.addColorStop(0.24, 'rgba(255, 200, 126, 0.22)');
  sunOuterHalo.addColorStop(0.56, 'rgba(238, 136, 98, 0.08)');
  sunOuterHalo.addColorStop(1.0, 'rgba(236, 128, 96, 0)');

  const sunInnerHalo = ctx.createRadialGradient(0, 0, 30, 0, 0, 148);
  sunInnerHalo.addColorStop(0.0, 'rgba(255, 250, 228, 0.72)');
  sunInnerHalo.addColorStop(0.32, 'rgba(255, 226, 156, 0.36)');
  sunInnerHalo.addColorStop(0.68, 'rgba(255, 196, 118, 0.12)');
  sunInnerHalo.addColorStop(1.0, 'rgba(255, 190, 118, 0)');

  const sunCorona = ctx.createRadialGradient(0, 0, 36, 0, 0, 76);
  sunCorona.addColorStop(0.0, 'rgba(255, 252, 236, 0.85)');
  sunCorona.addColorStop(0.56, 'rgba(255, 238, 186, 0.48)');
  sunCorona.addColorStop(0.84, 'rgba(255, 214, 142, 0.16)');
  sunCorona.addColorStop(1.0, 'rgba(255, 204, 128, 0)');

  const sunDiscGrad = ctx.createRadialGradient(0, -10, 6, 0, 0, 52);
  sunDiscGrad.addColorStop(0.0, '#fffffa');
  sunDiscGrad.addColorStop(0.62, '#fff3ce');
  sunDiscGrad.addColorStop(0.90, '#ffdfa0');
  sunDiscGrad.addColorStop(1.0, 'rgba(255, 224, 156, 0.72)');

  // Cached Alto cloud shelf gradients (plum crown top-left -> sunlit cream belly bottom-right)
  const cloudHighGrad = ctx.createLinearGradient(-90, -64, 150, 0);
  cloudHighGrad.addColorStop(0.0, '#442650');
  cloudHighGrad.addColorStop(0.42, '#733b5e');
  cloudHighGrad.addColorStop(0.76, '#c87368');
  cloudHighGrad.addColorStop(1.0, '#fae0ab');

  const cloudMidGrad = ctx.createLinearGradient(-110, -76, 175, 0);
  cloudMidGrad.addColorStop(0.0, '#4f2b54');
  cloudMidGrad.addColorStop(0.40, '#894462');
  cloudMidGrad.addColorStop(0.74, '#de8a66');
  cloudMidGrad.addColorStop(1.0, '#fde6b2');

  const cloudLowGrad = ctx.createLinearGradient(-95, -58, 155, 0);
  cloudLowGrad.addColorStop(0.0, '#5d3356');
  cloudLowGrad.addColorStop(0.40, '#9f5262');
  cloudLowGrad.addColorStop(0.74, '#ea9f69');
  cloudLowGrad.addColorStop(1.0, '#ffedc4');

  // Plane local-space gradients (one warm golden-hour light!)
  const planeFuseGrad = ctx.createLinearGradient(0, -11, 0, 12);
  planeFuseGrad.addColorStop(0.0, '#fffbf0');
  planeFuseGrad.addColorStop(0.45, '#f6e6cc');
  planeFuseGrad.addColorStop(0.82, '#d9ba97');
  planeFuseGrad.addColorStop(1.0, '#a88266');

  const planeNoseGrad = ctx.createLinearGradient(16, -11, 41, 10);
  planeNoseGrad.addColorStop(0.0, '#f47b47');
  planeNoseGrad.addColorStop(0.55, '#d84926');
  planeNoseGrad.addColorStop(1.0, '#9c2c16');

  const planeFinGrad = ctx.createLinearGradient(-48, -22, -26, 2);
  planeFinGrad.addColorStop(0.0, '#f27846');
  planeFinGrad.addColorStop(0.58, '#d44825');
  planeFinGrad.addColorStop(1.0, '#942c18');

  const planeWingGrad = ctx.createLinearGradient(0, -21, 0, -13);
  planeWingGrad.addColorStop(0.0, '#fff6e0');
  planeWingGrad.addColorStop(0.55, '#f3d9ae');
  planeWingGrad.addColorStop(1.0, '#c99a68');

  const planeGlassGrad = ctx.createLinearGradient(4, -16, 12, -5);
  planeGlassGrad.addColorStop(0.0, '#f9d79b');
  planeGlassGrad.addColorStop(0.32, '#965c6b');
  planeGlassGrad.addColorStop(0.72, '#43273e');
  planeGlassGrad.addColorStop(1.0, '#221526');

  const planePropGrad = ctx.createRadialGradient(45, 0, 2, 45, 0, 20);
  planePropGrad.addColorStop(0, 'rgba(255, 246, 224, 0.48)');
  planePropGrad.addColorStop(0.65, 'rgba(255, 232, 188, 0.22)');
  planePropGrad.addColorStop(1, 'rgba(255, 224, 170, 0.02)');

  // Ultra-feathered unit radial gradient for soft warm plane shadow (scaled elliptically at draw time)
  const planeShadowHalo = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
  planeShadowHalo.addColorStop(0.0, 'rgba(58, 24, 34, 0.16)');
  planeShadowHalo.addColorStop(0.36, 'rgba(66, 28, 36, 0.085)');
  planeShadowHalo.addColorStop(0.68, 'rgba(68, 28, 36, 0.025)');
  planeShadowHalo.addColorStop(1.0, 'rgba(68, 28, 36, 0)');

  // Ring local-space gradients (brighter golden gameplay promise)
  const ringInnerGlow = ctx.createRadialGradient(0, 0, 6, 0, 0, 68);
  ringInnerGlow.addColorStop(0.0, 'rgba(255, 240, 178, 0.30)');
  ringInnerGlow.addColorStop(0.45, 'rgba(255, 206, 114, 0.14)');
  ringInnerGlow.addColorStop(0.80, 'rgba(255, 184, 92, 0.04)');
  ringInnerGlow.addColorStop(1.0, 'rgba(255, 180, 90, 0)');

  const ringFrontGrad = ctx.createLinearGradient(0, -54, 0, 54);
  ringFrontGrad.addColorStop(0.0, '#fffce2');
  ringFrontGrad.addColorStop(0.38, '#ffd468');
  ringFrontGrad.addColorStop(0.75, '#f2a93c');
  ringFrontGrad.addColorStop(1.0, '#d88228');

  const ringBackGrad = ctx.createLinearGradient(0, -54, 0, 54);
  ringBackGrad.addColorStop(0.0, '#f4ca6c');
  ringBackGrad.addColorStop(0.52, '#ca7e2e');
  ringBackGrad.addColorStop(1.0, '#8e4d20');

  // Storm wall local horizontal gradient (edge at x = 0, solid dark plum to left screen edge)
  const stormBodyGrad = ctx.createLinearGradient(-220, 0, 22, 0);
  stormBodyGrad.addColorStop(0.0, '#120b20');
  stormBodyGrad.addColorStop(0.52, '#221436');
  stormBodyGrad.addColorStop(0.84, '#3d214c');
  stormBodyGrad.addColorStop(1.0, '#552b57');

  const stormBackGrad = ctx.createLinearGradient(-200, 0, 28, 0);
  stormBackGrad.addColorStop(0.0, 'rgba(18, 11, 30, 0.96)');
  stormBackGrad.addColorStop(0.78, 'rgba(42, 22, 54, 0.78)');
  stormBackGrad.addColorStop(1.0, 'rgba(84, 42, 74, 0.16)');

  // Warm plum translucent glass for top HUD strip (height 49px, y=10..59)
  const hudStripGrad = ctx.createLinearGradient(0, 10, 0, 59);
  hudStripGrad.addColorStop(0, 'rgba(30, 19, 36, 0.72)');
  hudStripGrad.addColorStop(1, 'rgba(21, 14, 28, 0.62)');

  const brandGrad = ctx.createLinearGradient(0, 16, 0, 42);
  brandGrad.addColorStop(0, '#fffaf0');
  brandGrad.addColorStop(1, '#f4c47a');

  // Subtle bottom sea fade for cartographic ink route line
  const bottomFadeGrad = ctx.createLinearGradient(0, HEIGHT - 48, 0, HEIGHT);
  bottomFadeGrad.addColorStop(0, 'rgba(12, 16, 26, 0)');
  bottomFadeGrad.addColorStop(1, 'rgba(10, 13, 22, 0.48)');

  // Soft warm postcard vignette
  const vignetteGrad = ctx.createRadialGradient(
    WIDTH * 0.52,
    HEIGHT * 0.48,
    HEIGHT * 0.44,
    WIDTH * 0.5,
    HEIGHT * 0.5,
    WIDTH * 0.72
  );
  vignetteGrad.addColorStop(0, 'rgba(18, 12, 24, 0)');
  vignetteGrad.addColorStop(0.74, 'rgba(18, 12, 24, 0.06)');
  vignetteGrad.addColorStop(1, 'rgba(14, 9, 20, 0.30)');

  // Optional tactile paper grain tile (browser only, safe fallback in Node)
  let grainPattern = null;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    try {
      const tile = document.createElement('canvas');
      tile.width = 96;
      tile.height = 96;
      const gctx = tile.getContext('2d');
      if (gctx) {
        const img = gctx.createImageData(96, 96);
        const rng = createRng(1357911);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = rng() > 0.5 ? 255 : 24;
          img.data[i] = v;
          img.data[i + 1] = Math.max(0, v - 8);
          img.data[i + 2] = Math.max(0, v - 18);
          img.data[i + 3] = Math.floor(rng() * 11);
        }
        gctx.putImageData(img, 0, 0);
        grainPattern = ctx.createPattern(tile, 'repeat');
      }
    } catch {
      grainPattern = null;
    }
  }

  cache = {
    skyGrad,
    landingSkyGrad,
    titleSkyGrad,
    seaGrad,
    titleSeaGrad,
    landingSeaGrad,
    horizonMistGrad,
    horizonReflectGrad,
    farRidgeGrad,
    farHazeGrad,
    midRidgeGrad,
    midHazeGrad,
    nearRidgeGrad,
    sunOuterHalo,
    sunInnerHalo,
    sunCorona,
    sunDiscGrad,
    cloudHighGrad,
    cloudMidGrad,
    cloudLowGrad,
    planeFuseGrad,
    planeNoseGrad,
    planeFinGrad,
    planeWingGrad,
    planeGlassGrad,
    planePropGrad,
    planeShadowHalo,
    ringInnerGlow,
    ringFrontGrad,
    ringBackGrad,
    stormBodyGrad,
    stormBackGrad,
    hudStripGrad,
    brandGrad,
    bottomFadeGrad,
    vignetteGrad,
    grainPattern,
  };
  CTX_CACHE.set(ctx, cache);
  return cache;
}

// ---------------------------------------------------------------------------
// Sky, Early Stars, Golden Sun & Subtle Atmospheric Haze
// ---------------------------------------------------------------------------

function drawSkyAndSun(ctx, world, viewOpts = {}) {
  const isLanding = viewOpts.mode === 'landing';
  const isTitle = viewOpts.mode === 'title';
  const seaY = viewOpts.seaY ?? SEA_Y;
  const cache = getCache(ctx);

  // Full vertical golden-hour sky
  ctx.fillStyle = isLanding ? cache.landingSkyGrad : isTitle ? cache.titleSkyGrad : cache.skyGrad;
  ctx.fillRect(0, 0, WIDTH, seaY + 4);

  // Delicate early stars in upper zenith (warm cream tones only)
  ctx.save();
  for (const st of EARLY_STARS) {
    if (st.y > seaY * 0.42) continue;
    const altFade = Math.max(0, 1 - (st.y - 20) / 215);
    const twinkle = 0.6 + 0.4 * Math.sin(world.time * st.speed + st.phase);
    const alpha = altFade * twinkle * (isLanding ? 0.42 : 0.56);
    if (alpha <= 0.03) continue;
    const col = `rgba(255, 240, 214, ${alpha.toFixed(3)})`;
    if (st.sparkle) {
      drawFourPointStar(ctx, st.x, st.y, st.r * 2.1, col);
    } else {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Golden sun low right — the ONE warm light source for the entire scene
  const sunX = isLanding ? 920 : 1038;
  const sunY = isLanding ? seaY - 114 : isTitle ? seaY - 96 : seaY - 164;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, seaY + 2);
  ctx.clip();

  ctx.translate(sunX, sunY);

  // Wide warm atmospheric glow (cached gradient, restrained so nearby labels stay crisp)
  ctx.fillStyle = cache.sunOuterHalo;
  ctx.beginPath();
  ctx.arc(0, 0, 340, 0, Math.PI * 2);
  ctx.fill();

  // Ultra-subtle golden haze shafts fanning gently upward
  const raySpecs = [
    { ang: -2.54, spread: 0.10, len: 620, baseA: 0.032 },
    { ang: -2.14, spread: 0.09, len: 580, baseA: 0.028 },
    { ang: -1.70, spread: 0.11, len: 540, baseA: 0.026 },
    { ang: -1.24, spread: 0.09, len: 460, baseA: 0.020 },
  ];
  for (let i = 0; i < raySpecs.length; i++) {
    const r = raySpecs[i];
    const sway = Math.sin(world.time * 0.18 + i * 1.6) * 0.02;
    const a1 = r.ang + sway - r.spread * 0.5;
    const a2 = r.ang + sway + r.spread * 0.5;
    ctx.fillStyle = `rgba(255, 232, 184, ${r.baseA})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a1) * r.len, Math.sin(a1) * r.len);
    ctx.lineTo(Math.cos(a2) * r.len, Math.sin(a2) * r.len);
    ctx.closePath();
    ctx.fill();
  }

  // Velvety multi-layered soft sun halo glow (feathered corona + luminous sun disc)
  const sunR = isLanding ? 43 : 49;
  const rScale = sunR / 49;
  ctx.save();
  ctx.scale(rScale, rScale);

  ctx.fillStyle = cache.sunInnerHalo;
  ctx.beginPath();
  ctx.arc(0, 0, 148, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = cache.sunCorona;
  ctx.beginPath();
  ctx.arc(0, 0, 76, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = cache.sunDiscGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  ctx.restore();
  return { sunX, sunY };
}

// ---------------------------------------------------------------------------
// Alto's Adventure Flat-Strata Layered Clouds (Three Long Sculptural Shelves)
// ---------------------------------------------------------------------------

function traceAltoShelfPath(ctx, hw, h, domes) {
  const d0x = domes[0].x * hw * 2;
  const d0y = -domes[0].h * h;
  const d1x = domes[1].x * hw * 2;
  const d1y = -domes[1].h * h;
  const d2x = domes[2].x * hw * 2;
  const d2y = -domes[2].h * h;
  const d3x = domes[3].x * hw * 2;
  const d3y = -domes[3].h * h;

  ctx.beginPath();
  ctx.moveTo(-hw, 0);
  // Sweeping sculptural Alto cloud domes rising 54-72px above dead-flat base
  ctx.bezierCurveTo(-hw * 0.94, d0y * 0.62, d0x - hw * 0.16, d0y, d0x, d0y);
  ctx.bezierCurveTo(d0x + hw * 0.14, d0y, d1x - hw * 0.18, d1y, d1x, d1y);
  ctx.bezierCurveTo(d1x + hw * 0.16, d1y, d2x - hw * 0.16, d2y, d2x, d2y);
  ctx.bezierCurveTo(d2x + hw * 0.16, d2y, d3x - hw * 0.14, d3y, d3x, d3y);
  ctx.bezierCurveTo(d3x + hw * 0.18, d3y, hw * 0.94, d3y * 0.54, hw, 0);
  // Crisp dead-flat horizon-aligned base
  ctx.lineTo(-hw, 0);
  ctx.closePath();
}

function drawStrataCloud(ctx, cx, cy, cloud, altFrac, alphaScale, cache) {
  const alpha = Math.min(0.92, cloud.alpha * alphaScale);
  if (alpha <= 0.02) return;

  const hw = cloud.w * 0.5;
  const h = cloud.h;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;

  // 1. Substantial Alto shelf body: plum crown top-left -> sunlit cream belly bottom-right
  traceAltoShelfPath(ctx, hw, h, cloud.domes);
  ctx.fillStyle =
    altFrac > 0.64 ? cache.cloudHighGrad : altFrac > 0.34 ? cache.cloudMidGrad : cache.cloudLowGrad;
  ctx.fill();

  // 2. Clipped internal lighting: deep plum crown shadow top-left + warm cream belly glow from low sun right
  ctx.save();
  ctx.clip();

  // Soft plum crown shading along upper-left ridge away from low sun right
  const crownShade = ctx.createLinearGradient(-hw * 0.55, -h, hw * 0.15, -h * 0.20);
  crownShade.addColorStop(0.0, 'rgba(48, 26, 66, 0.42)');
  crownShade.addColorStop(0.55, 'rgba(66, 36, 78, 0.16)');
  crownShade.addColorStop(1.0, 'rgba(66, 36, 78, 0)');
  ctx.fillStyle = crownShade;
  ctx.fillRect(-hw, -h - 4, cloud.w, h + 6);

  // Cream belly illuminated from the low sun on the right
  const bellyGlow = ctx.createRadialGradient(hw * 0.42, -h * 0.04, 12, hw * 0.34, -h * 0.02, hw * 0.88);
  bellyGlow.addColorStop(0.0, 'rgba(255, 246, 214, 0.72)');
  bellyGlow.addColorStop(0.42, 'rgba(255, 224, 168, 0.36)');
  bellyGlow.addColorStop(0.78, 'rgba(244, 174, 118, 0.10)');
  bellyGlow.addColorStop(1.0, 'rgba(244, 174, 118, 0)');
  ctx.fillStyle = bellyGlow;
  ctx.fillRect(-hw, -h - 4, cloud.w, h + 6);

  // Horizontal cream underside band hugging the dead-flat base
  const underBand = ctx.createLinearGradient(0, -14, 0, 0);
  underBand.addColorStop(0.0, 'rgba(255, 236, 192, 0)');
  underBand.addColorStop(0.58, 'rgba(255, 234, 186, 0.28)');
  underBand.addColorStop(1.0, 'rgba(255, 246, 216, 0.74)');
  ctx.fillStyle = underBand;
  ctx.fillRect(-hw, -14, cloud.w, 15);

  ctx.restore();

  // 3. Crisp cream sunlit underside filament along dead-flat base (brighter toward low sun right)
  const rimGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
  rimGrad.addColorStop(0.0, 'rgba(255, 224, 176, 0.22)');
  rimGrad.addColorStop(0.45, 'rgba(255, 236, 194, 0.62)');
  rimGrad.addColorStop(1.0, 'rgba(255, 250, 228, 0.92)');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.96, -0.6);
  ctx.lineTo(hw * 0.98, -0.6);
  ctx.stroke();

  ctx.restore();
}

// Curated tangency-free cloud shelves for deterministic shot scenes (cover, landing, title)
const SHOT_STRATA_CLOUDS = {
  cover: [
    // High shelf: well below HUD (59), well above plane top (264) & +12 label (242), clear of HIGH SHEAR capsule (x>=1110)
    {
      depth: 0,
      sx: 785,
      sy: 170,
      w: 420,
      h: 44,
      alpha: 0.84,
      altFrac: 0.80,
      domes: STRATA_CLOUDS[0].domes,
    },
    // Mid shelf: >=68px below plane belly, clear left of hero ring (x>=665)
    {
      depth: 1,
      sx: 375,
      sy: 468,
      w: 430,
      h: 50,
      alpha: 0.86,
      altFrac: 0.42,
      domes: STRATA_CLOUDS[1].domes,
    },
    // Low shelf: nestled low-left above distant hills, clear of storm rim, plane, ring & right capsules
    {
      depth: 2,
      sx: 278,
      sy: 526,
      w: 320,
      h: 35,
      alpha: 0.80,
      altFrac: 0.22,
      domes: STRATA_CLOUDS[2].domes,
    },
  ],
  landing: [
    // High-right shelf: clear below FINAL APPROACH (92), well above lighthouse (258) & plane top (300)
    {
      depth: 0,
      sx: 905,
      sy: 192,
      w: 440,
      h: 45,
      alpha: 0.84,
      altFrac: 0.80,
      domes: STRATA_CLOUDS[0].domes,
    },
    // High-left shelf: well above plane top (300) by >=76px
    {
      depth: 1,
      sx: 245,
      sy: 222,
      w: 400,
      h: 46,
      alpha: 0.84,
      altFrac: 0.65,
      domes: STRATA_CLOUDS[1].domes,
    },
    // Low-left shelf: >=46px below plane main gear (408) and left of plane tail
    {
      depth: 2,
      sx: 170,
      sy: 492,
      w: 300,
      h: 36,
      alpha: 0.80,
      altFrac: 0.24,
      domes: STRATA_CLOUDS[2].domes,
    },
  ],
  title: [
    // Softly faded (<=22%) behind left-center route so every island name stays razor-sharp
    {
      depth: 0,
      sx: 410,
      sy: 348,
      w: 440,
      h: 42,
      alpha: 0.22,
      altFrac: 0.52,
      domes: STRATA_CLOUDS[0].domes,
    },
    // Softly faded (<=20%) behind right-center route so every island name stays razor-sharp
    {
      depth: 1,
      sx: 820,
      sy: 312,
      w: 380,
      h: 40,
      alpha: 0.20,
      altFrac: 0.58,
      domes: STRATA_CLOUDS[1].domes,
    },
    // Low-left shelf cleanly BELOW tagline (y=404, top at 438 => >=30px gap below tagline)
    {
      depth: 2,
      sx: 278,
      sy: 472,
      w: 370,
      h: 36,
      alpha: 0.36,
      altFrac: 0.24,
      domes: STRATA_CLOUDS[2].domes,
    },
  ],
};

function drawLayeredClouds(ctx, world, cameraX, viewOpts = {}, depthFilter = null) {
  const mode = viewOpts.mode || 'play';
  const isLanding = mode === 'landing';
  const isTitle = mode === 'title';
  const seaY = viewOpts.seaY ?? SEA_Y;
  const cache = getCache(ctx);

  const shotShelves = SHOT_STRATA_CLOUDS[mode];
  if (shotShelves) {
    for (const c of shotShelves) {
      if (depthFilter !== null && c.depth !== depthFilter) continue;
      drawStrataCloud(ctx, c.sx, c.sy, c, c.altFrac, 1.0, cache);
    }
    return;
  }

  const wrapSpan = 1760;
  const margin = 240;

  for (const c of STRATA_CLOUDS) {
    if (depthFilter !== null && c.depth !== depthFilter) continue;
    const rawX = c.x - cameraX * c.parallax - world.time * c.drift;
    const sx = ((rawX % wrapSpan) + wrapSpan) % wrapSpan - margin;
    const sy = isLanding
      ? 148 + (1 - c.alt / MAX_ALT) * (seaY - 235)
      : isTitle
        ? 156 + (1 - c.alt / MAX_ALT) * (seaY - 220)
        : altToScreenY(c.alt);
    if (sy < 110 || sy > seaY - 56) continue;
    const altFrac = c.alt / MAX_ALT;
    drawStrataCloud(ctx, sx, sy, c, altFrac, isTitle ? 0.86 : isLanding ? 0.88 : 0.94, cache);
  }
}

// ---------------------------------------------------------------------------
// Distant Monument Valley / Alto Mountain Silhouettes
// ---------------------------------------------------------------------------

function drawDistantRanges(ctx, cameraX, viewOpts = {}) {
  const seaY = viewOpts.seaY ?? SEA_Y;
  const isLanding = viewOpts.mode === 'landing';
  const cache = getCache(ctx);

  const traceRidgePolyline = (chain, shift, hScale) => {
    const span = chain.span;
    const verts = [];
    for (let rep = -1; rep <= 1; rep++) {
      const base = rep * span - shift;
      for (let i = 0; i < chain.pts.length - 1; i++) {
        const p = chain.pts[i];
        const px = base + p.x;
        const py = -p.h * hScale;
        if (p.kind === 'mesa' && p.w) {
          verts.push({ x: px - p.w * 0.5, y: py, sharp: true });
          verts.push({ x: px + p.w * 0.5, y: py, sharp: true });
        } else {
          verts.push({ x: px, y: py, sharp: p.kind === 'peak' });
        }
      }
    }
    return verts;
  };

  const drawRangeLayer = (chain, parallax, fillGrad, rimCol, hScale, hazeGrad, hazeH) => {
    const span = chain.span;
    const shift = ((cameraX * parallax) % span + span) % span;
    const verts = traceRidgePolyline(chain, shift, hScale);
    if (verts.length < 2) return;

    ctx.save();
    ctx.translate(0, seaY);

    ctx.beginPath();
    ctx.moveTo(verts[0].x, 4);
    ctx.lineTo(verts[0].x, verts[0].y);
    for (let i = 1; i < verts.length; i++) {
      const prev = verts[i - 1];
      const curr = verts[i];
      if (prev.sharp || curr.sharp) {
        // Architectural Monument Valley slope / flat mesa edge with subtle organic bend on tall flanks
        const mx = (prev.x + curr.x) * 0.5;
        const my = (prev.y + curr.y) * 0.5;
        if (Math.abs(prev.y - curr.y) > 26 && Math.abs(curr.x - prev.x) > 55) {
          ctx.quadraticCurveTo(mx, my + 8 * hScale, curr.x, curr.y);
        } else {
          ctx.lineTo(curr.x, curr.y);
        }
      } else {
        const mx = (prev.x + curr.x) * 0.5;
        const my = (prev.y + curr.y) * 0.5;
        ctx.quadraticCurveTo(prev.x + (curr.x - prev.x) * 0.35, prev.y, mx, my);
        ctx.quadraticCurveTo(curr.x - (curr.x - prev.x) * 0.35, curr.y, curr.x, curr.y);
      }
    }
    ctx.lineTo(verts[verts.length - 1].x, 4);
    ctx.closePath();
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Subtle sunlit golden rim ONLY on sun-facing descending/flat segments (facing right/low sun)
    if (rimCol) {
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 1; i < verts.length; i++) {
        const prev = verts[i - 1];
        const curr = verts[i];
        if (curr.x < -60 || prev.x > WIDTH + 60) continue;
        if (curr.y >= prev.y - 2) {
          ctx.moveTo(prev.x, prev.y + 0.5);
          ctx.lineTo(curr.x, curr.y + 0.5);
        }
      }
      ctx.stroke();
    }

    // Warm atmospheric haze veil separating this mountain plane from the next layer forward
    if (hazeGrad) {
      ctx.fillStyle = hazeGrad;
      ctx.fillRect(0, -hazeH, WIDTH, hazeH + 4);
    }

    ctx.restore();
  };

  // Back-to-front: far silhouettes -> warm rose-apricot haze -> mid silhouettes -> warm gold haze -> near foothills
  drawRangeLayer(
    RIDGE_CHAINS.far,
    0.09,
    cache.farRidgeGrad,
    'rgba(255, 222, 174, 0.18)',
    isLanding ? 0.78 : 0.92,
    cache.farHazeGrad,
    148
  );
  drawRangeLayer(
    RIDGE_CHAINS.mid,
    0.17,
    cache.midRidgeGrad,
    'rgba(255, 214, 158, 0.24)',
    isLanding ? 0.80 : 0.92,
    cache.midHazeGrad,
    96
  );
  drawRangeLayer(
    RIDGE_CHAINS.near,
    0.26,
    cache.nearRidgeGrad,
    'rgba(255, 210, 148, 0.22)',
    isLanding ? 0.78 : 0.88,
    null,
    0
  );

  // Final warm golden horizon haze uniting foreground foothills with the twilight water
  ctx.save();
  if (seaY !== SEA_Y) ctx.translate(0, seaY - SEA_Y);
  ctx.fillStyle = cache.horizonMistGrad;
  ctx.fillRect(0, SEA_Y - 58, WIDTH, 62);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Premium Right-Margin Altitude Tick & Wind Layer Capsules (24px Right Margin)
// ---------------------------------------------------------------------------

function drawMarginCapsule(ctx, rightX, cy, text, opts = {}) {
  const font = opts.font || `700 12px ${FONT_UI}`;
  const tracking = opts.tracking ?? 1.4;
  const padL = opts.dotColor ? 22 : 11;
  const padR = 11;
  const pillH = opts.height || 24;
  const bg = opts.bg || 'rgba(26, 15, 36, 0.72)';
  const border = opts.border || 'rgba(255, 224, 174, 0.34)';
  const textCol = opts.textColor || '#fff4dc';

  ctx.save();
  ctx.font = font;
  const tw = measureTrackedText(ctx, text, tracking);
  const pillW = Math.ceil(tw + padL + padR);
  const px = rightX - pillW;
  const py = cy - pillH * 0.5;

  ctx.fillStyle = bg;
  roundRectPath(ctx, px, py, pillW, pillH, pillH * 0.5);
  ctx.fill();

  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  roundRectPath(ctx, px, py, pillW, pillH, pillH * 0.5);
  ctx.stroke();

  if (opts.dotColor) {
    ctx.fillStyle = opts.dotColor;
    ctx.beginPath();
    ctx.arc(px + 11, cy, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textBaseline = 'middle';
  ctx.fillStyle = textCol;
  drawTrackedText(ctx, text, rightX - padR, cy + 0.5, tracking, 'right');
  ctx.restore();

  return { x: px, w: pillW };
}

function drawWindStreams(ctx, world, cameraX, viewOpts = {}) {
  const mode = viewOpts.mode || 'play';
  const seaYv = viewOpts.seaY ?? SEA_Y;
  const altY = (a) => seaYv - (Math.max(0, Math.min(MAX_ALT, a)) / MAX_ALT) * (seaYv - SKY_TOP_Y);
  if (mode === 'landing' || mode === 'title') return;

  const showWisps = mode === 'play';

  ctx.save();
  ctx.lineCap = 'round';

  for (const layer of WIND_LAYERS) {
    const yBot = altY(layer.minAlt);

    // Clean right-edge altitude tick capsule aligned at 24px right margin
    if (layer.minAlt > 0) {
      const cap = drawMarginCapsule(ctx, WIDTH - 24, yBot, `${layer.minAlt} FT`, {
        font: `600 10.5px ${FONT_UI}`,
        tracking: 1.2,
        height: 19,
        bg: 'rgba(24, 14, 34, 0.64)',
        border: 'rgba(255, 228, 184, 0.28)',
        textColor: 'rgba(255, 240, 212, 0.90)',
      });

      // Subtle hairline tick extending left from capsule
      ctx.strokeStyle = 'rgba(255, 232, 192, 0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cap.x - 16, yBot);
      ctx.lineTo(cap.x - 4, yBot);
      ctx.stroke();
    }

    // Ultra-subtle short wind wisps during active play ONLY (none on cover/title/landing)
    if (showWisps) {
      const yTop = altY(layer.maxAlt);
      const bandH = yBot - yTop;
      const baseY = yTop + bandH * 0.5;
      const speed = layer.id === 'high' ? 170 : layer.id === 'mid' ? 115 : 42;
      const spacing = 640;
      const len = 140;
      const offset = ((world.time * speed - cameraX * 0.08) % spacing + spacing) % spacing;

      ctx.strokeStyle = 'rgba(255, 234, 198, 0.08)';
      ctx.lineWidth = 1.2;
      for (let x0 = -len + offset; x0 < WIDTH + spacing; x0 += spacing) {
        if (x0 + len < 0 || x0 > WIDTH) continue;
        ctx.beginPath();
        ctx.moveTo(x0, baseY);
        ctx.lineTo(x0 + len, baseY);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function drawWindLayerLabels(ctx, viewOpts = {}) {
  const seaYv = viewOpts.seaY ?? SEA_Y;
  const altY = (a) => seaYv - (Math.max(0, Math.min(MAX_ALT, a)) / MAX_ALT) * (seaYv - SKY_TOP_Y);
  ctx.save();
  ctx.textBaseline = 'middle';

  if (viewOpts.mode === 'landing') {
    drawMarginCapsule(ctx, WIDTH - 24, 79, 'LOW CALM · FINAL APPROACH', {
      font: `700 11.5px ${FONT_UI}`,
      tracking: 1.5,
      height: 24,
      dotColor: '#f4ca78',
      bg: 'rgba(26, 15, 36, 0.72)',
      border: 'rgba(255, 228, 180, 0.34)',
      textColor: '#fff4dc',
    });
    ctx.restore();
    return;
  }

  // Premium translucent dark-plum capsules aligned to 24px right margin, zero shelf or mesa crossing
  const specs = [
    { layer: WIND_LAYERS[2], dot: '#f39878', text: '#ffe8d8', yOff: 0 },
    { layer: WIND_LAYERS[1], dot: '#f8d284', text: '#fff5dc', yOff: -4 },
    { layer: WIND_LAYERS[0], dot: '#e8bc74', text: '#ffefd0', yOff: -44 },
  ];

  for (const spec of specs) {
    const yTop = altY(spec.layer.maxAlt);
    const yBot = altY(spec.layer.minAlt);
    const cy = (yTop + yBot) * 0.5 + spec.yOff;
    drawMarginCapsule(ctx, WIDTH - 24, cy, spec.layer.name, {
      font: `700 12px ${FONT_UI}`,
      tracking: 1.4,
      height: 25,
      dotColor: spec.dot,
      bg: 'rgba(26, 15, 36, 0.74)',
      border: 'rgba(255, 224, 174, 0.36)',
      textColor: spec.text,
    });
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Sea: Warm Twilight Slate-Amber Gradient, Shimmering Sun Path, Gentle Ripples
// ---------------------------------------------------------------------------

function drawSea(ctx, world, cameraX, sunX, viewOpts = {}) {
  const seaY = viewOpts.seaY ?? SEA_Y;
  const cache = getCache(ctx);

  ctx.fillStyle =
    seaY === 602 ? cache.landingSeaGrad : seaY === 530 ? cache.titleSeaGrad : cache.seaGrad;
  ctx.fillRect(0, seaY, WIDTH, HEIGHT - seaY);

  // Warm golden horizon reflection band
  ctx.save();
  if (seaY !== SEA_Y) ctx.translate(0, seaY - SEA_Y);
  ctx.fillStyle = cache.horizonReflectGrad;
  ctx.fillRect(0, SEA_Y, WIDTH, 34);
  ctx.restore();

  // Warm sun-glitter reflection pool + shimmering horizontal sparkle path under the sun
  ctx.save();
  const seaH = HEIGHT - seaY;
  const poolGrad = ctx.createRadialGradient(sunX, seaY + 6, 12, sunX, seaY + seaH * 0.44, 210);
  poolGrad.addColorStop(0.0, 'rgba(255, 224, 154, 0.28)');
  poolGrad.addColorStop(0.45, 'rgba(246, 184, 114, 0.13)');
  poolGrad.addColorStop(1.0, 'rgba(240, 168, 102, 0)');
  ctx.fillStyle = poolGrad;
  ctx.fillRect(Math.max(0, sunX - 240), seaY, 480, seaH);

  // Shimmering core sun-glitter path (19 perspective-spaced horizontal bars + crisp glints)
  const rows = 19;
  for (let i = 0; i < rows; i++) {
    const frac = i / (rows - 1);
    const ry = seaY + 2 + Math.pow(frac, 1.38) * (seaH - 14);
    const spread = 32 + frac * 142;
    const barW = Math.max(14, (1 - frac * 0.44) * 78);
    const shimmer = Math.sin(world.time * 1.9 + i * 1.55);
    const alpha = (0.64 - frac * 0.36) * (0.78 + 0.22 * shimmer);
    const hLine = 1.4 + frac * 1.0;

    // Soft warm amber under-glow bar
    ctx.fillStyle = `rgba(255, 206, 126, ${(alpha * 0.42).toFixed(3)})`;
    const mainX = sunX + shimmer * (7 + frac * 13) - barW * 0.5;
    ctx.fillRect(mainX - 6, ry - 0.6, barW + 12, hLine + 1.2);

    // Bright warm cream-gold core glitter streak
    ctx.fillStyle = `rgba(255, 244, 204, ${Math.max(0.08, alpha).toFixed(3)})`;
    ctx.fillRect(mainX, ry, barW, hLine);

    // Flanking gentle horizontal sparkle lines
    for (const side of [-1, 1]) {
      const subWave = Math.sin(world.time * 2.3 + i * 2.0 + side * 1.25);
      const sx = sunX + side * spread * (0.28 + ((i * 7 + (side > 0 ? 1 : 0)) % 4) * 0.18) + subWave * 6;
      const sw = 10 + (1 - frac) * 26;
      const subAlpha = alpha * (subWave > 0 ? 0.66 : 0.34);
      ctx.fillStyle = `rgba(255, 232, 174, ${subAlpha.toFixed(3)})`;
      ctx.fillRect(sx - sw * 0.5, ry + 0.4, sw, 1.25);

      // Tiny bright sparkle crest
      if ((i + (side > 0 ? 1 : 0)) % 3 === 0) {
        const tw = 0.6 + 0.4 * Math.sin(world.time * 3.4 + i * 1.9 + side);
        ctx.fillStyle = `rgba(255, 252, 232, ${(0.58 * tw * (1 - frac * 0.45)).toFixed(3)})`;
        ctx.fillRect(sx - 4, ry, 8, 1.3);
      }
    }
  }

  // Gentle horizontal horizon sparkle lines across the broader twilight sea
  for (let s = 0; s < 14; s++) {
    const sx = ((s * 113 + 48 - cameraX * 0.08) % (WIDTH - 80) + (WIDTH - 80)) % (WIDTH - 80) + 40;
    const sy = seaY + 5 + (s % 5) * 6.5;
    const sw = 16 + (s % 4) * 11;
    const prox = Math.max(0.25, 1 - Math.abs(sx - sunX) / 560);
    ctx.fillStyle = `rgba(255, 236, 192, ${(0.24 * prox).toFixed(3)})`;
    ctx.fillRect(sx - sw * 0.5, sy, sw, 1.15);
  }
  ctx.restore();

  // Minimal horizontal twilight wave ripples (warm champagne mist)
  ctx.save();
  ctx.lineCap = 'round';
  const waveLayers = [
    { yOff: 14, speed: 0.38, drift: 12, amp: 1.5, step: 118, color: 'rgba(255, 228, 186, 0.14)', lw: 1.2 },
    { yOff: 34, speed: 0.62, drift: 19, amp: 2.0, step: 152, color: 'rgba(244, 212, 174, 0.12)', lw: 1.4 },
    { yOff: 58, speed: 0.88, drift: 26, amp: 2.4, step: 186, color: 'rgba(232, 198, 168, 0.09)', lw: 1.5 },
  ];
  for (let wIdx = 0; wIdx < waveLayers.length; wIdx++) {
    const wl = waveLayers[wIdx];
    const wy = seaY + wl.yOff;
    if (wy > HEIGHT - 10) continue;
    ctx.strokeStyle = wl.color;
    ctx.lineWidth = wl.lw;
    const shift = ((cameraX * wl.speed + world.time * wl.drift) % wl.step + wl.step) % wl.step;
    for (let x = -wl.step; x < WIDTH + wl.step; x += wl.step) {
      const wx = x - shift;
      const bob = Math.sin(world.time * 1.5 + x * 0.015 + wIdx) * 0.9;
      ctx.beginPath();
      ctx.moveTo(wx, wy + bob);
      ctx.quadraticCurveTo(wx + wl.step * 0.20, wy - wl.amp + bob, wx + wl.step * 0.40, wy + bob);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Hero Islands: Monument Valley Sandstone Buttes (Two Flat Facets),
// Stately Lighthouse with Soft Warm Cone, Runway & Crate Pad
// ---------------------------------------------------------------------------

function drawLighthouse(ctx, x, y, towerH, accentColor, time, seedOffset, s, opts = {}) {
  const baseW = 16.5 * s;
  const topW = 9.8 * s;
  const topY = y - towerH;
  const lanternY = topY - 6.5 * s;

  // ONE soft warm feathered beam cone dying smoothly before the sun (no hard white wedge)
  const sweep = Math.sin(time * 0.72 + seedOffset);
  const sunX = opts.sunX;
  let maxLen = Math.min(185, 148 * s);
  if (typeof sunX === 'number' && sunX < x) {
    // Ensure the cone dies completely well before reaching the sun disc
    maxLen = Math.min(maxLen, Math.max(76, (x - sunX) * 0.68));
  }
  const primaryAngle = Math.PI + 0.13 + sweep * 0.08;

  const drawSoftCone = (spread, lenScale, alphaPeak) => {
    const len = maxLen * lenScale;
    const bx = x + Math.cos(primaryAngle) * len;
    const by = lanternY + Math.sin(primaryAngle) * len;
    const bGrad = ctx.createLinearGradient(x, lanternY, bx, by);
    bGrad.addColorStop(0.0, `rgba(255, 232, 168, ${alphaPeak.toFixed(3)})`);
    bGrad.addColorStop(0.32, `rgba(255, 212, 138, ${(alphaPeak * 0.45).toFixed(3)})`);
    bGrad.addColorStop(0.72, `rgba(246, 186, 114, ${(alphaPeak * 0.10).toFixed(3)})`);
    bGrad.addColorStop(1.0, 'rgba(240, 174, 104, 0)');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.moveTo(x, lanternY);
    ctx.lineTo(
      x + Math.cos(primaryAngle - spread) * len,
      lanternY + Math.sin(primaryAngle - spread) * len
    );
    ctx.lineTo(
      x + Math.cos(primaryAngle + spread) * len,
      lanternY + Math.sin(primaryAngle + spread) * len
    );
    ctx.closePath();
    ctx.fill();
  };

  // Three nested ultra-soft feathered layers for a painterly warm glow cone
  drawSoftCone(0.24, 1.0, 0.055);
  drawSoftCone(0.15, 0.92, 0.095);
  drawSoftCone(0.08, 0.78, 0.115);

  // Monument Valley two-plane architectural tower (shaded warm taupe left, sunlit cream right)
  ctx.fillStyle = '#c4ae9e';
  ctx.beginPath();
  ctx.moveTo(x - baseW * 0.5, y + 3 * s);
  ctx.lineTo(x - topW * 0.5, topY);
  ctx.lineTo(x, topY);
  ctx.lineTo(x, y + 3 * s);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fdf0d8';
  ctx.beginPath();
  ctx.moveTo(x, y + 3 * s);
  ctx.lineTo(x, topY);
  ctx.lineTo(x + topW * 0.5, topY);
  ctx.lineTo(x + baseW * 0.5, y + 3 * s);
  ctx.closePath();
  ctx.fill();

  // Warm vermilion architectural bands (two-tone shaded/sunlit)
  const drawBand = (fracTop, fracBot) => {
    const w1 = topW + (baseW - topW) * fracTop;
    const w2 = topW + (baseW - topW) * fracBot;
    const y1 = topY + towerH * fracTop;
    const y2 = topY + towerH * fracBot;

    ctx.fillStyle = '#a33522';
    ctx.beginPath();
    ctx.moveTo(x - w1 * 0.5, y1);
    ctx.lineTo(x, y1);
    ctx.lineTo(x, y2);
    ctx.lineTo(x - w2 * 0.5, y2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accentColor || '#dd552c';
    ctx.beginPath();
    ctx.moveTo(x, y1);
    ctx.lineTo(x + w1 * 0.5, y1);
    ctx.lineTo(x + w2 * 0.5, y2);
    ctx.lineTo(x, y2);
    ctx.closePath();
    ctx.fill();
  };
  drawBand(0.22, 0.39);
  drawBand(0.62, 0.76);

  // Warm lit stair windows
  ctx.fillStyle = '#ffe59c';
  ctx.fillRect(x - 1.2 * s, topY + towerH * 0.48, 2.4 * s, 4.2 * s);
  ctx.fillRect(x - 1.2 * s, topY + towerH * 0.82, 2.4 * s, 4.2 * s);

  // Gallery cornice + lantern room + cupola dome
  ctx.fillStyle = '#2d1f2e';
  ctx.fillRect(x - topW * 0.76, topY - 2.2 * s, topW * 1.52, 3.2 * s);
  ctx.fillStyle = '#fff3bf';
  ctx.fillRect(x - topW * 0.38, topY - 10 * s, topW * 0.76, 7.8 * s);
  ctx.fillStyle = '#2d1f2e';
  ctx.beginPath();
  ctx.arc(x, topY - 10 * s, topW * 0.46, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  // Spire tip
  ctx.strokeStyle = '#ffd894';
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.beginPath();
  ctx.moveTo(x, topY - 14.5 * s);
  ctx.lineTo(x, topY - 18.5 * s);
  ctx.stroke();

  // Warm lantern halo
  const orb = ctx.createRadialGradient(x, lanternY, 1, x, lanternY, 24 * s);
  orb.addColorStop(0, 'rgba(255, 252, 224, 0.92)');
  orb.addColorStop(0.38, 'rgba(255, 220, 134, 0.38)');
  orb.addColorStop(1, 'rgba(255, 200, 110, 0)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(x, lanternY, 24 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrateStack(ctx, x, y, delivered, s) {
  const drawBox = (bx, by, bw, bh, faceCol, shadeCol) => {
    ctx.fillStyle = faceCol;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = shadeCol;
    ctx.fillRect(bx, by, bw * 0.38, bh);
    ctx.fillStyle = 'rgba(255, 238, 194, 0.38)';
    ctx.fillRect(bx, by, bw, Math.max(1.2, 2 * s));
    ctx.strokeStyle = '#4e2d1a';
    ctx.lineWidth = Math.max(0.9, 1.1 * s);
    ctx.strokeRect(bx, by, bw, bh);
    // Vermilion airmail strap
    ctx.fillStyle = '#d94d26';
    ctx.fillRect(bx + 1, by + bh * 0.44, bw - 2, Math.max(1.4, 2 * s));
  };

  if (delivered) {
    drawBox(x - 16 * s, y - 12 * s, 13 * s, 12 * s, '#dfb068', '#b88346');
    drawBox(x - 1 * s, y - 11 * s, 12 * s, 11 * s, '#d19a52', '#a8733c');
    drawBox(x - 9 * s, y - 22 * s, 12 * s, 10 * s, '#ebbf76', '#c08b4a');
    // Warm gilded airmail delivery pennant (harmonized warm gold, zero neon mint)
    ctx.strokeStyle = '#f5e4c8';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(x + 15 * s, y);
    ctx.lineTo(x + 15 * s, y - 26 * s);
    ctx.stroke();
    ctx.fillStyle = '#f4c66a';
    ctx.beginPath();
    ctx.moveTo(x + 16 * s, y - 26 * s);
    ctx.lineTo(x + 32 * s, y - 21 * s);
    ctx.lineTo(x + 16 * s, y - 16 * s);
    ctx.closePath();
    ctx.fill();
  } else {
    drawBox(x - 20 * s, y - 11 * s, 12 * s, 11 * s, '#dba75e', '#b37d42');
    drawBox(x - 6 * s, y - 10 * s, 11 * s, 10 * s, '#ca924a', '#a16b36');
  }
}

// Monument Valley sandstone butte: TWO flat facets only (plum shadow left, sunlit ochre right, flat cap)
function drawSandstoneButte(ctx, baseL, baseR, capL, capR, capY, seaY, scale = 1, palette = null) {
  const shadowCol = palette?.shadow || '#382640';
  const ochreCol = palette?.ochre || '#d48f54';
  const capHighlight = palette?.capRim || 'rgba(255, 228, 178, 0.72)';
  const ridgeTopX = capL + (capR - capL) * 0.50;
  const ridgeBaseX = baseL + (baseR - baseL) * 0.56;

  // Facet 1: Plum shadow left face (away from sun)
  ctx.fillStyle = shadowCol;
  ctx.beginPath();
  ctx.moveTo(baseL, seaY + 2);
  ctx.lineTo(capL, capY);
  ctx.lineTo(ridgeTopX, capY);
  ctx.lineTo(ridgeBaseX, seaY + 2);
  ctx.closePath();
  ctx.fill();

  // Facet 2: Sunlit ochre sandstone right face (facing low sun right)
  ctx.fillStyle = ochreCol;
  ctx.beginPath();
  ctx.moveTo(ridgeTopX, capY);
  ctx.lineTo(capR, capY);
  ctx.lineTo(baseR, seaY + 2);
  ctx.lineTo(ridgeBaseX, seaY + 2);
  ctx.closePath();
  ctx.fill();

  // Crisp flat cap lip catching warm sunset light
  ctx.strokeStyle = capHighlight;
  ctx.lineWidth = Math.max(1.1, 1.4 * scale);
  ctx.beginPath();
  ctx.moveTo(capL, capY + 0.5);
  ctx.lineTo(capR, capY + 0.5);
  ctx.stroke();
}

function drawIslandHero(ctx, island, cx, runStart, runEnd, runY, seaY, worldTime, scale = 1, opts = {}) {
  const isBastionOrLighthouse = island.silhouette === 'lighthouse' || island.silhouette === 'bastion';
  const isLanding = opts.isLanding === true;
  const isCover = opts.isCover === true;
  const hideWaterLabel = opts.hideWaterLabel === true;
  const sunX = opts.sunX;

  const rwW = runEnd - runStart;

  // Sandstone butte dimensions: flat-topped Monument Valley proportions
  const leftBaseL = runStart - (isLanding ? 112 : isBastionOrLighthouse ? 92 : isCover ? 124 : 146) * scale;
  const leftBaseR = runStart + 16 * scale;
  const leftCapH = (isLanding ? 44 : isBastionOrLighthouse ? 38 : isCover ? 52 : 58) * scale;
  const leftCapY = runY - leftCapH;
  const leftCapW = (isLanding ? 46 : isBastionOrLighthouse ? 38 : 46) * scale;
  const leftCapCenter = leftBaseL + (runStart - leftBaseL) * 0.58;
  const leftCapL = leftCapCenter - leftCapW * 0.5;
  const leftCapR = leftCapCenter + leftCapW * 0.5;

  const rightBaseL = runEnd - 14 * scale;
  const rightBaseR = runEnd + (isLanding ? 148 : isCover ? 64 : 156) * scale; // cover: whole butte inside frame
  const rightCapH = (isLanding ? 124 : isCover ? 82 : Math.max(88, island.peakHeight * 0.62)) * scale;
  const rightCapY = runY - rightCapH;
  const rightCapW = (isLanding ? 56 : isCover ? 48 : 52) * scale;
  const rightCapCenter = runEnd + (isCover ? 28 : 64) * scale;
  const rightCapL = rightCapCenter - rightCapW * 0.5;
  const rightCapR = rightCapCenter + rightCapW * 0.5;

  ctx.save();

  // 1. Soft dark plum-slate sea reflection + subtle warm ochre bounce & water ripple hints beneath island
  const reflGrad = ctx.createLinearGradient(0, seaY, 0, seaY + 52 * scale);
  reflGrad.addColorStop(0, 'rgba(14, 16, 26, 0.58)');
  reflGrad.addColorStop(0.52, 'rgba(18, 22, 34, 0.24)');
  reflGrad.addColorStop(1, 'rgba(18, 24, 36, 0)');
  ctx.fillStyle = reflGrad;
  ctx.beginPath();
  ctx.moveTo(leftBaseL - 12 * scale, seaY);
  ctx.lineTo(rightBaseR + 14 * scale, seaY);
  ctx.lineTo(rightBaseR - 6 * scale, seaY + 48 * scale);
  ctx.lineTo(leftBaseL + 6 * scale, seaY + 46 * scale);
  ctx.closePath();
  ctx.fill();

  // Warm ochre sunlit-facet reflection hint under the right sandstone mesa
  const ochreRefl = ctx.createLinearGradient(0, seaY, 0, seaY + 34 * scale);
  ochreRefl.addColorStop(0, 'rgba(212, 143, 84, 0.24)');
  ochreRefl.addColorStop(0.6, 'rgba(188, 120, 74, 0.08)');
  ochreRefl.addColorStop(1, 'rgba(188, 120, 74, 0)');
  ctx.fillStyle = ochreRefl;
  ctx.beginPath();
  ctx.moveTo(rightCapCenter, seaY + 1);
  ctx.lineTo(rightBaseR, seaY + 1);
  ctx.lineTo(rightBaseR - 14 * scale, seaY + 34 * scale);
  ctx.lineTo(rightCapCenter - 4 * scale, seaY + 34 * scale);
  ctx.closePath();
  ctx.fill();

  // Delicate shimmering vertical reflection hint beneath the lighthouse
  const lhReflX = isBastionOrLighthouse ? rightCapCenter : leftCapCenter;
  for (let r = 0; r < 5; r++) {
    const ry = seaY + (5 + r * 5.5) * scale;
    const rw = (11 - r * 1.4) * scale;
    const isRed = r % 2 === 1;
    ctx.fillStyle = isRed
      ? `rgba(216, 73, 38, ${(0.22 - r * 0.035).toFixed(3)})`
      : `rgba(255, 236, 198, ${(0.24 - r * 0.04).toFixed(3)})`;
    ctx.fillRect(lhReflX - rw * 0.5 + Math.sin(worldTime * 1.8 + r) * 2, ry, rw, 1.4 * scale);
  }

  // 2. Clean sandstone plinth beneath runway (two calm architectural planes, no noisy triangles)
  const plinthSplit = runStart + rwW * 0.42;
  ctx.fillStyle = '#312138';
  ctx.beginPath();
  ctx.moveTo(runStart - 6 * scale, runY + 2 * scale);
  ctx.lineTo(plinthSplit, runY + 2 * scale);
  ctx.lineTo(plinthSplit + 12 * scale, seaY + 2);
  ctx.lineTo(runStart - 12 * scale, seaY + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#9c664a';
  ctx.beginPath();
  ctx.moveTo(plinthSplit, runY + 2 * scale);
  ctx.lineTo(runEnd + 6 * scale, runY + 2 * scale);
  ctx.lineTo(runEnd + 12 * scale, seaY + 2);
  ctx.lineTo(plinthSplit + 12 * scale, seaY + 2);
  ctx.closePath();
  ctx.fill();

  // 3. Left & Right Sandstone Buttes — TWO flat facets ONLY (plum shadow left, sunlit ochre right, flat cap)
  drawSandstoneButte(ctx, leftBaseL, leftBaseR, leftCapL, leftCapR, leftCapY, seaY, scale);
  drawSandstoneButte(ctx, rightBaseL, rightBaseR, rightCapL, rightCapR, rightCapY, seaY, scale);

  // 4. Stately Lighthouse standing squarely on the flat sandstone cap
  if (isBastionOrLighthouse) {
    const towerH = (island.silhouette === 'bastion' ? 74 : 62) * scale;
    drawLighthouse(
      ctx,
      rightCapCenter,
      rightCapY + 1,
      towerH,
      '#d84926',
      worldTime,
      island.index * 1.3,
      scale * 1.02,
      { sunX }
    );
  } else {
    // Lighthouse on flat cap of left sandstone butte (clear of cover rings!)
    const towerH = (isCover ? 52 : 56) * scale;
    drawLighthouse(
      ctx,
      leftCapCenter,
      leftCapY + 1,
      towerH,
      '#d84926',
      worldTime,
      island.index * 1.7,
      scale * 0.94,
      { sunX }
    );
  }

  // 5. Refined Runway Strip & Warm Amber Edge Lights
  ctx.fillStyle = '#2d2534';
  ctx.fillRect(runStart, runY - 2.4 * scale, rwW, 7 * scale);
  ctx.fillStyle = '#1b1522';
  ctx.fillRect(runStart, runY + 2.8 * scale, rwW, 2.2 * scale);

  // Subtle cream threshold bars
  ctx.fillStyle = 'rgba(255, 244, 224, 0.78)';
  for (let k = 0; k < 3; k++) {
    ctx.fillRect(runStart + (10 + k * 6) * scale, runY - 1.4 * scale, 3.2 * scale, 3.6 * scale);
    ctx.fillRect(runEnd - (14 + k * 6) * scale, runY - 1.4 * scale, 3.2 * scale, 3.6 * scale);
  }

  // Fine dashed cream centerline
  ctx.strokeStyle = 'rgba(255, 242, 218, 0.72)';
  ctx.lineWidth = 1.5 * scale;
  ctx.setLineDash([11 * scale, 11 * scale]);
  ctx.beginPath();
  ctx.moveTo(runStart + 34 * scale, runY + 0.5 * scale);
  ctx.lineTo(runEnd - 34 * scale, runY + 0.5 * scale);
  ctx.stroke();
  ctx.setLineDash([]);

  // Warm golden runway edge lights
  const lightCount = 9;
  for (let i = 0; i < lightCount; i++) {
    const lx = runStart + (6 + (i / (lightCount - 1)) * (rwW - 12));
    const ly = runY - 2.8 * scale;
    const isThresh = i === 0 || i === 1;
    const coreCol = isThresh ? '#fff2c4' : '#ffd584';
    const glowCol = isThresh ? 'rgba(255, 238, 178, 0.36)' : 'rgba(255, 206, 126, 0.28)';

    ctx.fillStyle = glowCol;
    ctx.beginPath();
    ctx.arc(lx, ly, 5.8 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(lx, ly, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Crate Pad + Wooden Mail Crates + Windsock
  const padScreenX = runStart + rwW * 0.64;
  const padW = 76 * scale;
  ctx.fillStyle = island.delivered ? '#e8c474' : '#eb9f44';
  roundRectPath(ctx, padScreenX - padW / 2, runY - 3.8 * scale, padW, 5 * scale, 2 * scale);
  ctx.fill();

  drawCrateStack(ctx, padScreenX + (island.delivered ? 0 : 12 * scale), runY - 3.8 * scale, island.delivered, scale);

  if (!island.delivered) {
    // Sit cleanly LEFT and ABOVE the crate stack with dark plum halo — never overlapping sun disc, glide curve, or runway lights
    const labelX = padScreenX - (isLanding ? 20 : 18) * scale;
    const labelY = runY - (isLanding ? 25 * scale : Math.max(19, 17 * scale));
    ctx.font = `700 ${Math.round(Math.max(10.5, 10.2 * scale))}px ${FONT_UI}`;
    ctx.textBaseline = 'bottom';
    drawTrackedTextHalo(
      ctx,
      'CRATE PAD',
      labelX,
      labelY,
      1.5,
      'right',
      '#fff4d2',
      'rgba(20, 11, 28, 0.90)',
      4.4
    );
  }

  // Windsock at runway end
  const sockX = runEnd - 16 * scale;
  const flutter = Math.sin(worldTime * 4.8 + island.index) * 2.2 * scale;
  ctx.strokeStyle = '#efe2ce';
  ctx.lineWidth = 1.6 * scale;
  ctx.beginPath();
  ctx.moveTo(sockX, runY - 2 * scale);
  ctx.lineTo(sockX, runY - 26 * scale);
  ctx.stroke();
  ctx.fillStyle = '#d84926';
  ctx.beginPath();
  ctx.moveTo(sockX, runY - 26 * scale);
  ctx.lineTo(sockX + 18 * scale, runY - 23.5 * scale + flutter);
  ctx.lineTo(sockX + 18 * scale, runY - 18.8 * scale + flutter);
  ctx.lineTo(sockX, runY - 19.8 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3de';
  ctx.fillRect(sockX + 6 * scale, runY - 24.8 * scale + flutter * 0.35, 3.8 * scale, 5 * scale);

  // 7. Delicate Warm Shoreline Foam Edge
  ctx.strokeStyle = 'rgba(255, 242, 220, 0.52)';
  ctx.lineWidth = 2.0 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(leftBaseL - 10 * scale, seaY + 1.5);
  ctx.lineTo(rightBaseR + 12 * scale, seaY + 1.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 228, 188, 0.22)';
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.moveTo(leftBaseL + 4 * scale, seaY + 6 * scale);
  ctx.lineTo(rightBaseR - 4 * scale, seaY + 6 * scale);
  ctx.stroke();

  // 8. Refined Ink-on-Water Island Label (no heavy pill box!)
  if (!hideWaterLabel) {
    const label = `${island.index + 1} · ${island.name}`;
    ctx.font = `600 ${Math.round(11.5 * scale)}px ${FONT_UI}`;
    ctx.textBaseline = 'top';
    const labelY = seaY + 13 * scale;
    const tw = measureTrackedText(ctx, label, 2.0);
    // Keep label comfortably inside viewport if island extends past right edge
    const clampedX = Math.max(90, Math.min(WIDTH - tw * 0.5 - 28, cx));

    ctx.fillStyle = 'rgba(12, 14, 24, 0.55)';
    drawTrackedText(ctx, label, clampedX + 1, labelY + 1, 2.0, 'center');
    ctx.fillStyle = island.delivered ? '#f4d284' : 'rgba(255, 240, 214, 0.84)';
    drawTrackedText(ctx, label, clampedX, labelY, 2.0, 'center');

    // Delicate ink underline
    ctx.strokeStyle = island.delivered ? 'rgba(244, 210, 132, 0.45)' : 'rgba(255, 234, 198, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(clampedX - tw * 0.5, labelY + 15 * scale);
    ctx.lineTo(clampedX + tw * 0.5, labelY + 15 * scale);
    ctx.stroke();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Elegant Golden Fuel Rings (Thinner Torus + Soft Bloom + Tiny Ink +12)
// ---------------------------------------------------------------------------

function drawRingHalf(ctx, sx, sy, rx, ry, isFront, collected, pulse, time, ringId = 0) {
  if (collected) return;
  const cache = getCache(ctx);
  const startA = isFront ? -Math.PI * 0.5 : Math.PI * 0.5;
  const endA = isFront ? Math.PI * 0.5 : Math.PI * 1.5;

  ctx.save();
  ctx.translate(sx, sy);

  // Soft golden ambient bloom behind plane
  if (!isFront) {
    ctx.fillStyle = cache.ringInnerGlow;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.85, ry * 1.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wide soft outer golden glow (pops cleanly at 256x144 thumbnail)
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, startA, endA);
  ctx.strokeStyle = isFront
    ? `rgba(255, 214, 118, ${(0.34 + pulse * 0.07).toFixed(3)})`
    : `rgba(255, 192, 98, ${(0.22 + pulse * 0.05).toFixed(3)})`;
  ctx.lineWidth = 15 + pulse * 2.2;
  ctx.stroke();

  // Inner warm bloom halo hugging the gold torus
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, startA, endA);
  ctx.strokeStyle = isFront
    ? `rgba(255, 240, 176, ${(0.44 + pulse * 0.06).toFixed(3)})`
    : `rgba(255, 218, 136, ${(0.24 + pulse * 0.04).toFixed(3)})`;
  ctx.lineWidth = 9.5;
  ctx.stroke();

  // Sculpted glowing golden torus (~5.4px stroke)
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, startA, endA);
  ctx.strokeStyle = isFront ? cache.ringFrontGrad : cache.ringBackGrad;
  ctx.lineWidth = 5.4;
  ctx.stroke();

  // Crisp bright cream specular filament
  ctx.beginPath();
  ctx.ellipse(0, 0, rx - 1.0, ry - 1.0, 0, startA, endA);
  ctx.strokeStyle = isFront ? 'rgba(255, 253, 240, 0.95)' : 'rgba(255, 240, 196, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (isFront) {
    // 3 delicate tiny golden motes orbiting gently
    for (let i = 0; i < 3; i++) {
      const ang = time * 1.15 + ringId * 1.9 + i * ((Math.PI * 2) / 3);
      const spX = Math.cos(ang) * (rx + 5);
      const spY = Math.sin(ang) * (ry + 4);
      const tw = 0.5 + 0.5 * Math.sin(time * 3.5 + i * 2.1 + ringId);
      drawFourPointStar(ctx, spX, spY, 3.2 + tw * 2.2, `rgba(255, 248, 216, ${(0.48 + tw * 0.45).toFixed(2)})`);
    }

    // Larger bold warm-gold +12 callout with rich dark plum halo (pops cleanly at thumbnail)
    ctx.font = `700 17px ${FONT_UI}`;
    ctx.textBaseline = 'bottom';
    drawTrackedTextHalo(
      ctx,
      '+12',
      0,
      -ry - 14,
      1.4,
      'center',
      '#fff6cc',
      'rgba(20, 10, 30, 0.92)',
      4.8
    );
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Hero Vintage Mail Plane (~2.1x+, Cream/Vermillion, Parasol Wing, Contrail)
// ---------------------------------------------------------------------------

function drawContrailRibbon(ctx, world, worldToScreenX, altToYFn) {
  const pts = world.contrail;
  if (!pts || pts.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const frac = i / pts.length;
    const ease = frac * frac;
    const x0 = worldToScreenX(a.x);
    const y0 = altToYFn(a.alt);
    const x1 = worldToScreenX(b.x);
    const y1 = altToYFn(b.alt);

    // Gossamer fading outer mist wake
    ctx.strokeStyle =
      b.layerId === 'high'
        ? `rgba(255, 204, 158, ${(ease * 0.22).toFixed(3)})`
        : `rgba(255, 242, 218, ${(ease * 0.18).toFixed(3)})`;
    ctx.lineWidth = 2.0 + ease * 9.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Silky sunlit core filament
    ctx.strokeStyle = `rgba(255, 250, 236, ${(ease * 0.46).toFixed(3)})`;
    ctx.lineWidth = 0.9 + ease * 2.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}


// Distant bird flock: tiny warm-silhouette gulls drifting on parallax (clear of HUD & right wind labels)
function drawBirdFlock(ctx, world, cameraX, seaY) {
  ctx.save();
  ctx.strokeStyle = 'rgba(46, 28, 44, 0.78)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const speed = 14 + i * 2.2;
    const span = WIDTH + 320;
    const bx = ((i * 173 + world.time * speed - cameraX * 0.05) % span + span) % span - 160;
    const by = 168 + (i % 3) * 34 + Math.sin(world.time * 0.9 + i * 1.7) * 7 - (i > 4 ? 46 : 0);
    if (by < 90 || by > seaY - 190 || bx > WIDTH - 235) continue;
    // Avoid overlapping top-center cover cloud shelf
    if (bx > 560 && bx < 1010 && by > 120 && by < 185) continue;
    const flap = Math.sin(world.time * 6.2 + i * 2.3) * 3.4;
    const w = 11 - (i % 3) * 2;
    ctx.lineWidth = 1.7 - (i % 3) * 0.3;
    ctx.beginPath();
    ctx.moveTo(bx - w, by + flap);
    ctx.quadraticCurveTo(bx - w * 0.35, by - 2.6, bx, by);
    ctx.quadraticCurveTo(bx + w * 0.35, by - 2.6, bx + w, by + flap);
    ctx.stroke();
  }
  ctx.restore();
}

// One tiny sailboat with a cream sail and warm reflection on the sea (never collides with text/route)
function drawSailboat(ctx, world, cameraX, seaY, mode = 'play') {
  const span = WIDTH + 520;
  const bx =
    mode === 'landing'
      ? 282
      : mode === 'cover'
        ? 445
        : ((world.time * 6 - cameraX * 0.16) % span + span) % span - 260 + 760;
  const by = seaY + 24 + Math.sin(world.time * 1.3) * 1.6;
  if (bx < -60 || bx > WIDTH + 60) return;
  ctx.save();
  ctx.translate(bx, by);
  // Reflection smear
  ctx.fillStyle = 'rgba(255, 214, 160, 0.16)';
  ctx.beginPath(); ctx.ellipse(0, 9, 17, 3.2, 0, 0, Math.PI * 2); ctx.fill();
  // Hull
  ctx.fillStyle = '#2c1e30';
  ctx.beginPath();
  ctx.moveTo(-15, 0); ctx.lineTo(15, 0); ctx.lineTo(10, 5.5); ctx.lineTo(-10, 5.5);
  ctx.closePath(); ctx.fill();
  // Mast + cream sail lit by the sun
  ctx.strokeStyle = '#2c1e30'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -27); ctx.stroke();
  const sailGrad = ctx.createLinearGradient(0, -27, 13, 0);
  sailGrad.addColorStop(0, '#fff3da');
  sailGrad.addColorStop(1, '#e8b98a');
  ctx.fillStyle = sailGrad;
  ctx.beginPath();
  ctx.moveTo(1.2, -26);
  ctx.quadraticCurveTo(9.5, -14, 12.5, -1.5);
  ctx.lineTo(1.2, -1.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(216, 73, 38, 0.9)';
  ctx.beginPath();
  ctx.moveTo(-1.2, -23);
  ctx.quadraticCurveTo(-7.5, -13, -9.5, -1.5);
  ctx.lineTo(-1.2, -1.5);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawPlane(ctx, px, py, plane, scale = 2.1, worldTime = 0) {
  const cache = getCache(ctx);
  const bobY = plane.onGround ? 0 : Math.sin(worldTime * 2.8) * 2.0;
  const bankTilt = plane.onGround ? 0 : (plane.bankTilt ?? Math.sin(worldTime * 1.7) * 0.018);

  ctx.save();
  ctx.translate(px + (plane.shakeX || 0), py + (plane.shakeY || 0) + bobY);
  ctx.rotate(-(plane.pitch || 0) + bankTilt);
  ctx.scale(scale, scale);

  // 1. Very soft warm translucent shadow — feathered radial gradient, smaller, offset down-right following sun
  ctx.save();
  ctx.translate(5.5, 13.5);
  ctx.scale(38, 10.5);
  ctx.fillStyle = cache.planeShadowHalo;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Subtle warm engine exhaust wisps
  if (!plane.gliding && (plane.throttle ?? 0.5) > 0.05) {
    for (let i = 0; i < 3; i++) {
      const cycle = (worldTime * 3.2 + i * 0.33) % 1;
      const ex = 12 - cycle * 42;
      const ey = 6.5 + Math.sin(cycle * 4.5 + i) * 1.8 + cycle * 2.4;
      const er = 1.6 + cycle * 3.4;
      const ea = (1 - cycle) * 0.18;
      ctx.fillStyle = `rgba(255, 240, 214, ${ea.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Landing gear (deployed cleanly on approach / ground)
  if (plane.gearDown) {
    // Faired cream gear legs (streamlined vintage spats, not bare sticks)
    ctx.strokeStyle = '#e8d3ae';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(9, 7.5);
    ctx.lineTo(16.5, 20.5);
    ctx.moveTo(-3, 7.5);
    ctx.lineTo(14.5, 20.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 74, 52, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(9, 7.5);
    ctx.lineTo(16.5, 20.5);
    ctx.moveTo(-3, 7.5);
    ctx.lineTo(14.5, 20.5);
    ctx.stroke();
    ctx.strokeStyle = '#4a3238';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-37, 3.5);
    ctx.lineTo(-41, 12.5);
    ctx.stroke();

    // Teardrop wheel pant in vermillion with cream flash, tyre peeking below
    ctx.fillStyle = '#1f1722';
    ctx.beginPath();
    ctx.arc(16.5, 23.2, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cache.planeNoseGrad;
    ctx.beginPath();
    ctx.moveTo(7.5, 22.6);
    ctx.quadraticCurveTo(9, 16.8, 16.5, 16.6);
    ctx.quadraticCurveTo(24.5, 17.2, 25.5, 21.4);
    ctx.quadraticCurveTo(20, 24.6, 13, 24.4);
    ctx.quadraticCurveTo(8.6, 24.2, 7.5, 22.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 205, 0.75)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(9.5, 20.2);
    ctx.quadraticCurveTo(16, 18.2, 23.5, 20.4);
    ctx.stroke();
    ctx.fillStyle = '#f4cb7e';
    ctx.beginPath();
    ctx.arc(16.5, 22.4, 1.7, 0, Math.PI * 2);
    ctx.fill();

    // Tailwheel
    ctx.fillStyle = '#1f1722';
    ctx.beginPath();
    ctx.arc(-41, 13.8, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Horizontal tailplane (far side)
  ctx.fillStyle = '#992d17';
  ctx.beginPath();
  ctx.moveTo(-31, -0.5);
  ctx.lineTo(-47, -2.5);
  ctx.lineTo(-43, 1.5);
  ctx.lineTo(-28, 2.2);
  ctx.closePath();
  ctx.fill();

  // 5. Swept vintage vertical tail fin with cream & gold postal stripes
  ctx.fillStyle = cache.planeFinGrad;
  ctx.beginPath();
  ctx.moveTo(-43, 0.5);
  ctx.bezierCurveTo(-49.5, -8, -49, -17, -44.5, -21.5);
  ctx.quadraticCurveTo(-39, -23.5, -35, -21.8);
  ctx.bezierCurveTo(-29.5, -15, -25, -8.5, -22, -3.5);
  ctx.closePath();
  ctx.fill();
  // Rudder hinge line
  ctx.strokeStyle = 'rgba(90, 32, 20, 0.45)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-40.5, -20.5);
  ctx.quadraticCurveTo(-42.5, -10, -41.5, -0.5);
  ctx.stroke();

  // Tail postal stripes (cream + fine gold band)
  ctx.fillStyle = '#fff5e2';
  ctx.beginPath();
  ctx.moveTo(-45.2, -14.5);
  ctx.lineTo(-32.2, -14.5);
  ctx.lineTo(-30.5, -10.8);
  ctx.lineTo(-44.0, -10.8);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f5ca74';
  ctx.beginPath();
  ctx.moveTo(-43.6, -9.4);
  ctx.lineTo(-29.8, -9.4);
  ctx.lineTo(-29.0, -7.8);
  ctx.lineTo(-43.0, -7.8);
  ctx.closePath();
  ctx.fill();

  // Sunlit golden rim on leading edge of tail fin
  ctx.strokeStyle = 'rgba(255, 226, 174, 0.55)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-35.5, -21);
  ctx.quadraticCurveTo(-29, -11, -22, -3.5);
  ctx.stroke();

  // 6. Long, sleek tapered aerodynamic fuselage (vintage 1930s mail plane silhouette)
  ctx.fillStyle = cache.planeFuseGrad;
  ctx.beginPath();
  ctx.moveTo(41, -1.2);
  ctx.bezierCurveTo(42.5, 5.8, 33, 9.6, 19, 9.6);
  ctx.lineTo(-14, 7.6);
  ctx.lineTo(-43, 3.4);
  ctx.quadraticCurveTo(-46, 1.0, -43.5, -2.0);
  ctx.lineTo(-16, -6.2);
  ctx.lineTo(14, -9.4);
  ctx.bezierCurveTo(29, -10.2, 39.5, -7.2, 41, -1.2);
  ctx.closePath();
  ctx.fill();

  // Vermillion streamlined engine cowling
  ctx.fillStyle = cache.planeNoseGrad;
  ctx.beginPath();
  ctx.moveTo(41, -1.2);
  ctx.bezierCurveTo(42.5, 5.8, 33, 9.4, 19, 9.5);
  ctx.lineTo(17, 9.4);
  ctx.lineTo(17, -9.4);
  ctx.bezierCurveTo(29, -9.8, 39.5, -7.2, 41, -1.2);
  ctx.closePath();
  ctx.fill();

  // Subtle cowling louver detail lines
  ctx.strokeStyle = 'rgba(66, 22, 18, 0.35)';
  ctx.lineWidth = 0.7;
  for (let lv = 0; lv < 3; lv++) {
    ctx.beginPath();
    ctx.moveTo(22 + lv * 2.4, -3.2);
    ctx.lineTo(22 + lv * 2.4, 3.6);
    ctx.stroke();
  }

  // Tapered vermilion fuselage cheatline + fine golden pinstripe
  ctx.fillStyle = '#d84926';
  ctx.beginPath();
  ctx.moveTo(18, -0.4);
  ctx.lineTo(18, 3.8);
  ctx.lineTo(-42, 1.8);
  ctx.lineTo(-42, 0.1);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#f6cc78';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(18, -1.3);
  ctx.lineTo(-41, -0.4);
  ctx.stroke();

  // Brass-rimmed cabin portholes catching the sunset
  for (const wx of [11.5, 5.5, -0.5]) {
    ctx.fillStyle = '#f0c67c';
    ctx.beginPath(); ctx.arc(wx, -3.4, 2.05, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a3040';
    ctx.beginPath(); ctx.arc(wx, -3.4, 1.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 226, 170, 0.9)';
    ctx.beginPath(); ctx.arc(wx + 0.55, -3.95, 0.62, 0, Math.PI * 2); ctx.fill();
  }
  // Mail door outline + POST lettering on the rear fuselage
  ctx.strokeStyle = 'rgba(122, 80, 58, 0.5)';
  ctx.lineWidth = 0.75;
  roundRectPath(ctx, -19.5, -5.2, 9.5, 10.6, 1.6);
  ctx.stroke();
  ctx.fillStyle = 'rgba(156, 44, 22, 0.85)';
  ctx.font = `700 4.6px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POST', -26.5, 0.4);
  // Fine panel seams
  ctx.strokeStyle = 'rgba(122, 80, 58, 0.28)';
  ctx.lineWidth = 0.6;
  for (const sx of [15.5, -8.5, -21.5]) {
    ctx.beginPath();
    ctx.moveTo(sx, -7.6);
    ctx.quadraticCurveTo(sx + 0.8, 0, sx, 7.4);
    ctx.stroke();
  }
  // Exhaust stub under the cowling
  ctx.strokeStyle = '#4a3238';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(24, 8.6);
  ctx.quadraticCurveTo(20.5, 11.2, 16.5, 11.4);
  ctx.stroke();

  // Warm rim light from the sun ahead & slightly low
  ctx.strokeStyle = 'rgba(255, 236, 192, 0.72)';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(20, -8.8);
  ctx.quadraticCurveTo(34, -8.0, 40.5, -1.5);
  ctx.quadraticCurveTo(38, 6.4, 24, 8.9);
  ctx.stroke();

  // Soft shadow cast onto fuselage top by the parasol wing
  ctx.fillStyle = 'rgba(42, 22, 32, 0.24)';
  ctx.beginPath();
  ctx.ellipse(-2, -8.2, 13, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // 7. Raised greenhouse canopy with pilot silhouette, amber sunset glass
  // Pilot first (seen through the glass): head, cap brim, shoulders, scarf
  ctx.fillStyle = '#3a2430';
  ctx.beginPath(); ctx.arc(3.2, -11.6, 2.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1.5, -6.2);
  ctx.quadraticCurveTo(0.5, -10.2, 3.4, -10.4);
  ctx.quadraticCurveTo(7.2, -10.2, 8.6, -6.2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d84926';
  ctx.beginPath();
  ctx.moveTo(0.6, -13.4);
  ctx.quadraticCurveTo(3.4, -15.2, 6.4, -13.6);
  ctx.lineTo(8.4, -12.9);
  ctx.lineTo(6.2, -12.2);
  ctx.quadraticCurveTo(3.2, -13.2, 0.8, -12.4);
  ctx.closePath(); ctx.fill();
  // Streaming scarf tail
  const scarfWave = Math.sin(worldTime * 7.0) * 0.9;
  ctx.strokeStyle = '#f0c67c';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.8, -10.6);
  ctx.quadraticCurveTo(-4.5, -11.4 + scarfWave, -8.5, -10.2 + scarfWave * 1.4);
  ctx.stroke();

  ctx.fillStyle = cache.planeGlassGrad;
  ctx.beginPath();
  ctx.moveTo(17.5, -7.6);
  ctx.bezierCurveTo(15.5, -13.5, 10.5, -16.6, 3.5, -16.9);
  ctx.bezierCurveTo(-4.5, -17.1, -10.5, -14.8, -12.8, -9.5);
  ctx.quadraticCurveTo(-13.4, -7.2, -12.6, -6.1);
  ctx.lineTo(16.8, -6.0);
  ctx.closePath();
  ctx.fill();
  // Pilot silhouette readable through the amber glass
  ctx.fillStyle = 'rgba(34, 20, 30, 0.88)';
  ctx.beginPath(); ctx.arc(3.2, -11.4, 2.75, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1.2, -6.1);
  ctx.quadraticCurveTo(0.8, -10.0, 3.4, -10.2);
  ctx.quadraticCurveTo(7.0, -10.0, 8.4, -6.1);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(0.4, -13.2);
  ctx.quadraticCurveTo(3.4, -15.1, 6.5, -13.5);
  ctx.lineTo(8.6, -12.7);
  ctx.lineTo(6.1, -12.0);
  ctx.quadraticCurveTo(3.1, -13.0, 0.6, -12.2);
  ctx.closePath(); ctx.fill();
  // Slim cream canopy frames
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.85)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10.5, -15.9);
  ctx.quadraticCurveTo(11.8, -11, 11.6, -6.1);
  ctx.moveTo(2.2, -16.9);
  ctx.quadraticCurveTo(2.4, -11.5, 2.2, -6.1);
  ctx.moveTo(-6.5, -15.9);
  ctx.quadraticCurveTo(-7.4, -11, -7.2, -6.1);
  ctx.stroke();
  // Long golden reflection streak across the glass
  ctx.strokeStyle = 'rgba(255, 248, 226, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(14.8, -10.6);
  ctx.quadraticCurveTo(8.5, -14.6, 1.5, -15.6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 240, 205, 0.45)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(13.8, -8.4);
  ctx.quadraticCurveTo(8, -12.2, 2.5, -13.1);
  ctx.stroke();

  // 8. Fine parasol wing struts (V-braced vintage airframe)
  ctx.strokeStyle = '#6b4536';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  // Cabane struts: fuselage shoulders up to the wing spars
  ctx.moveTo(13.5, -8.6);
  ctx.lineTo(15.5, -17.6);
  ctx.moveTo(-11.5, -8.2);
  ctx.lineTo(-13.5, -17.4);
  ctx.moveTo(13.5, -8.6);
  ctx.lineTo(-13.5, -17.4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 226, 174, 0.5)';
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(13.9, -8.8);
  ctx.lineTo(15.9, -17.6);
  ctx.stroke();

  // 9. Tapered parasol wing: cream top, vermillion tips, fine rib lines
  ctx.fillStyle = cache.planeWingGrad;
  ctx.beginPath();
  ctx.moveTo(-24.5, -18.6);
  ctx.bezierCurveTo(-14, -22.4, 8, -22.8, 20.5, -20.6);
  ctx.quadraticCurveTo(24.5, -19.6, 23.2, -17.6);
  ctx.bezierCurveTo(10, -15.9, -12, -15.7, -22.5, -16.6);
  ctx.quadraticCurveTo(-26, -17.2, -24.5, -18.6);
  ctx.closePath();
  ctx.fill();
  // Vermillion wingtips
  ctx.fillStyle = '#d84926';
  ctx.beginPath();
  ctx.moveTo(15.5, -21.3);
  ctx.bezierCurveTo(18.5, -21.1, 21, -20.5, 23.2, -17.6);
  ctx.bezierCurveTo(20.5, -16.7, 17.8, -16.2, 15.2, -16.0);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-24.5, -18.6);
  ctx.bezierCurveTo(-21, -20.2, -17.5, -21.2, -14.5, -21.8);
  ctx.lineTo(-14.8, -16.1);
  ctx.bezierCurveTo(-18, -16.2, -20.8, -16.4, -22.5, -16.6);
  ctx.quadraticCurveTo(-26, -17.2, -24.5, -18.6);
  ctx.closePath(); ctx.fill();
  // Rib stitching lines
  ctx.strokeStyle = 'rgba(140, 92, 62, 0.35)';
  ctx.lineWidth = 0.55;
  for (let rx = -11; rx <= 12; rx += 3.8) {
    ctx.beginPath();
    ctx.moveTo(rx, -21.9 + Math.abs(rx) * 0.045);
    ctx.quadraticCurveTo(rx + 0.7, -18.8, rx + 0.4, -16.1);
    ctx.stroke();
  }
  // Golden leading-edge sheen + soft underside shade
  ctx.strokeStyle = 'rgba(255, 240, 205, 0.85)';
  ctx.lineWidth = 1.15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, -19.6);
  ctx.bezierCurveTo(-10, -22.5, 10, -22.6, 21.5, -20.2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(70, 36, 40, 0.35)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-21, -16.5);
  ctx.bezierCurveTo(-8, -15.8, 10, -15.9, 22, -17.4);
  ctx.stroke();
  // Wingtip beacon glint
  const beacon = 0.55 + 0.45 * Math.sin(worldTime * 4.2);
  ctx.fillStyle = `rgba(255, 224, 152, ${(0.30 * beacon).toFixed(3)})`;
  ctx.beginPath(); ctx.arc(-23.8, -17.8, 3.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(-23.8, -17.8, 1.15, 0, Math.PI * 2); ctx.fill();

  // 10. Polished propeller spinner + translucent blur disc
  const spinnerGrad = ctx.createLinearGradient(40, -4.5, 49, 4.5);
  spinnerGrad.addColorStop(0, '#f6d488');
  spinnerGrad.addColorStop(0.55, '#c98a3e');
  spinnerGrad.addColorStop(1, '#7c4a22');
  ctx.fillStyle = spinnerGrad;
  ctx.beginPath();
  ctx.moveTo(40.2, -4.6);
  ctx.bezierCurveTo(45.5, -3.4, 48.6, -1.4, 49.2, 0);
  ctx.bezierCurveTo(48.6, 1.4, 45.5, 3.4, 40.2, 4.6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 236, 196, 0.72)';
  ctx.beginPath();
  ctx.ellipse(43.2, -1.4, 2.2, 0.75, 0.22, 0, Math.PI * 2);
  ctx.fill();

  const phase = plane.propPhase || 0;
  if (plane.gliding) {
    const bladeLen = 13.5 * Math.abs(Math.cos(phase * 0.5)) + 4;
    ctx.strokeStyle = 'rgba(42, 28, 34, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(45, -bladeLen);
    ctx.lineTo(45, bladeLen);
    ctx.stroke();
  } else {
    // Graceful warm motion-blur disc
    ctx.fillStyle = cache.planePropGrad;
    ctx.beginPath();
    ctx.ellipse(45, 0, 2.8, 19.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Two shimmering blade arcs sweeping the disc (top & bottom tips)
    const sweep = Math.sin(phase * 2.2) * 0.5;
    ctx.strokeStyle = 'rgba(255, 248, 228, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(45.5, 0, 2.6, 18.6, 0, -Math.PI * 0.72 + sweep, -Math.PI * 0.28 + sweep);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(45.5, 0, 2.6, 18.6, 0, Math.PI * 0.28 + sweep, Math.PI * 0.72 + sweep);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70, 40, 44, 0.35)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(45.5, 0, 2.4, 17.2, 0, -Math.PI * 0.58 - sweep, -Math.PI * 0.42 - sweep);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(45.5, 0, 2.4, 17.2, 0, Math.PI * 0.42 - sweep, Math.PI * 0.58 - sweep);
    ctx.stroke();
  }

  // Subtle warm golden-hour rim light along the top edges of wing, canopy, fuselage spine & tail fin
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft warm bloom pass on top silhouettes
  ctx.strokeStyle = 'rgba(255, 228, 162, 0.34)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-23.5, -19.2);
  ctx.bezierCurveTo(-13, -22.6, 8.5, -22.9, 21.5, -20.2);
  ctx.moveTo(-43.8, -21.2);
  ctx.quadraticCurveTo(-39, -23.4, -35, -21.8);
  ctx.moveTo(-41.5, -2.2);
  ctx.lineTo(-16, -6.3);
  ctx.lineTo(14, -9.5);
  ctx.bezierCurveTo(28, -10.2, 37.5, -7.8, 40.4, -2.6);
  ctx.stroke();

  // Crisp sunlit cream-gold top rim filament
  ctx.strokeStyle = 'rgba(255, 248, 222, 0.86)';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(-22.5, -19.5);
  ctx.bezierCurveTo(-11, -22.5, 9, -22.7, 21.2, -20.2);
  ctx.moveTo(-43.2, -21.2);
  ctx.quadraticCurveTo(-39, -23.2, -35.2, -21.7);
  ctx.moveTo(-11.2, -11.4);
  ctx.bezierCurveTo(-6.5, -16.2, -1, -17.1, 4.2, -16.8);
  ctx.quadraticCurveTo(10.5, -16.2, 15.2, -11.4);
  ctx.moveTo(15.5, -9.4);
  ctx.bezierCurveTo(28, -10.0, 37.2, -7.6, 40.2, -2.6);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Elegant Vertical Cumulonimbus Storm Wall (Smooth Silhouette, NO Grapes!)
// ---------------------------------------------------------------------------

function traceStormSilhouette(ctx, edgeX, seaY, time, xShift, phaseShift, ampScale, leftFillX = -480) {
  const topY = -20;
  const h = seaY + 34;
  const segments = 6;
  const stepY = h / segments;

  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const y = topY + i * stepY;
    const t = i / segments;
    // Broad anvil overhang at top, sweeping towering shelf body, slight curling base
    const anvilProfile = Math.cos(t * Math.PI * 1.15) * 14 + Math.sin(t * Math.PI) * 10;
    const billow = Math.sin(t * Math.PI * 3.2 + time * 0.65 + phaseShift) * 13 * ampScale;
    pts.push({
      x: edgeX + xShift + anvilProfile + billow,
      y,
    });
  }

  ctx.beginPath();
  ctx.moveTo(leftFillX, topY);
  ctx.lineTo(pts[0].x, pts[0].y);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    // Smooth outward billowing Bezier lobe (no circles!)
    const bulge = (i % 2 === 0 ? 18 : 10) * ampScale;
    const cy0 = p0.y + (p1.y - p0.y) * 0.34;
    const cy1 = p0.y + (p1.y - p0.y) * 0.68;
    ctx.bezierCurveTo(p0.x + bulge, cy0, p1.x + bulge * 0.85, cy1, p1.x, p1.y);
  }
  ctx.lineTo(leftFillX, seaY + 14);
  ctx.closePath();
  return pts;
}

function drawStormWall(ctx, world, stormScreenX, seaY = SEA_Y, opts = {}) {
  const threat = Math.max(0, Math.min(1, opts.threat ?? 0.55));
  const minFrac = opts.minFrac ?? 0.25;
  if (stormScreenX < -420 && !opts.force) return;
  // Visual width 25-30% of frame, growing/darkening as the wall closes in (visual only).
  const minEdge = WIDTH * Math.min(0.30, minFrac * (0.88 + 0.28 * threat));
  const edgeX = Math.max(Math.min(WIDTH + 80, stormScreenX), minEdge);
  const leftFillX = -edgeX - 80; // Always fill solid all the way to left canvas edge (x = 0)
  const cache = getCache(ctx);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, seaY + 10);
  ctx.clip();

  // 1. Primary sculpted cumulonimbus wall — solid deep plum all the way to left edge
  ctx.save();
  ctx.translate(edgeX, 0);
  const mainPts = traceStormSilhouette(ctx, 0, seaY, world.time, 0, 0.0, 0.92, leftFillX);
  ctx.fillStyle = cache.stormBodyGrad;
  ctx.fill();

  // Clipped internal storm structure: layered plum cloud strata, faint lightning glow, subtle rain streaks
  ctx.save();
  ctx.clip();

  // 1a. Layered receding plum cloud strata stepped along the storm edge (dimensional mass, never flat)
  const strataLayers = [
    { xShift: -10, phase: 1.4, amp: 0.85, fill: 'rgba(68, 34, 82, 0.44)', rim: 'rgba(244, 178, 150, 0.18)' },
    { xShift: -26, phase: 2.7, amp: 0.90, fill: 'rgba(42, 22, 60, 0.56)', rim: 'rgba(210, 146, 156, 0.12)' },
    { xShift: -46, phase: 4.1, amp: 0.78, fill: 'rgba(24, 13, 40, 0.62)', rim: null },
  ];
  for (const st of strataLayers) {
    const sPts = traceStormSilhouette(ctx, 0, seaY, world.time, st.xShift, st.phase, st.amp, leftFillX);
    ctx.fillStyle = st.fill;
    ctx.fill();
    if (st.rim) {
      ctx.beginPath();
      ctx.moveTo(sPts[0].x, sPts[0].y);
      for (let i = 0; i < sPts.length - 1; i++) {
        const p0 = sPts[i];
        const p1 = sPts[i + 1];
        const bulge = (i % 2 === 0 ? 18 : 10) * st.amp;
        ctx.bezierCurveTo(
          p0.x + bulge,
          p0.y + (p1.y - p0.y) * 0.34,
          p1.x + bulge * 0.85,
          p0.y + (p1.y - p0.y) * 0.68,
          p1.x,
          p1.y
        );
      }
      ctx.strokeStyle = st.rim;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  // 1b. Soft organic horizontal cloud strata banks tucked inside the storm front (feathered gradients, no hard lines)
  const shelfRibs = [
    { yFrac: 0.21, rx: 0, w: 175, h: 34, topCol: 'rgba(92, 46, 102, 0.34)', botCol: 'rgba(34, 16, 48, 0.02)' },
    { yFrac: 0.43, rx: 8, w: 205, h: 40, topCol: 'rgba(84, 42, 96, 0.38)', botCol: 'rgba(34, 16, 48, 0.02)' },
    { yFrac: 0.66, rx: 4, w: 190, h: 38, topCol: 'rgba(78, 38, 90, 0.36)', botCol: 'rgba(30, 14, 44, 0.02)' },
    { yFrac: 0.86, rx: -4, w: 170, h: 30, topCol: 'rgba(66, 32, 82, 0.32)', botCol: 'rgba(26, 12, 38, 0.02)' },
  ];
  for (const rib of shelfRibs) {
    const ry = seaY * rib.yFrac;
    const rGrad = ctx.createLinearGradient(0, ry - rib.h, 0, ry + 4);
    rGrad.addColorStop(0.0, rib.topCol);
    rGrad.addColorStop(0.75, 'rgba(64, 30, 76, 0.16)');
    rGrad.addColorStop(1.0, rib.botCol);
    ctx.fillStyle = rGrad;
    ctx.beginPath();
    ctx.moveTo(rib.rx - rib.w, ry);
    ctx.bezierCurveTo(
      rib.rx - rib.w * 0.72,
      ry - rib.h * 0.92,
      rib.rx - rib.w * 0.32,
      ry - rib.h * 1.05,
      rib.rx - rib.w * 0.14,
      ry - rib.h * 0.62
    );
    ctx.bezierCurveTo(rib.rx - rib.w * 0.04, ry - rib.h * 0.42, rib.rx + 4, ry - rib.h * 0.18, rib.rx + 8, ry);
    ctx.closePath();
    ctx.fill();
  }

  // 1c. ONE faint internal sheet lightning glow + ethereal forked filament deep inside the storm mass
  const sheetPulse = (0.55 + 0.45 * threat) * (0.72 + 0.28 * Math.sin(world.time * (1.6 + 2.6 * threat) + 0.6));
  const boltX = -Math.min(72, Math.max(38, edgeX * 0.42));
  const boltY = seaY * 0.34;
  const innerGlow = ctx.createRadialGradient(boltX, boltY + 26, 8, boltX, boltY + 26, 142);
  innerGlow.addColorStop(0.0, `rgba(252, 214, 232, ${(0.36 * sheetPulse).toFixed(3)})`);
  innerGlow.addColorStop(0.35, `rgba(206, 128, 174, ${(0.15 * sheetPulse).toFixed(3)})`);
  innerGlow.addColorStop(0.70, `rgba(126, 66, 122, ${(0.07 * sheetPulse).toFixed(3)})`);
  innerGlow.addColorStop(1.0, 'rgba(42, 20, 56, 0)');
  ctx.fillStyle = innerGlow;
  ctx.fillRect(leftFillX, 0, -leftFillX + 60, seaY + 10);

  // Subtle internal lightning fork (soft bloom + delicate cream-lilac core)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const traceBolt = () => {
    ctx.beginPath();
    ctx.moveTo(boltX + 6, boltY - 20);
    ctx.lineTo(boltX - 7, boltY + 10);
    ctx.lineTo(boltX + 3, boltY + 24);
    ctx.lineTo(boltX - 10, boltY + 58);
    ctx.lineTo(boltX - 4, boltY + 82);
    // Faint secondary twig
    ctx.moveTo(boltX - 4, boltY + 16);
    ctx.lineTo(boltX - 18, boltY + 38);
  };
  traceBolt();
  ctx.strokeStyle = `rgba(232, 168, 214, ${(0.30 * sheetPulse).toFixed(3)})`;
  ctx.lineWidth = 6.0;
  ctx.stroke();
  traceBolt();
  ctx.strokeStyle = `rgba(255, 240, 248, ${(0.58 * sheetPulse).toFixed(3)})`;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // 1d. Subtle diagonal rain streaks inside the storm wall
  ctx.save();
  ctx.lineCap = 'round';
  const rainCount = Math.round(18 + 26 * threat);
  for (let i = 0; i < rainCount; i++) {
    const rx0 = -8 - ((i * 23) % Math.max(85, Math.min(185, edgeX + 10)));
    const ry0 = 36 + ((i * 67) % Math.max(120, seaY - 90));
    const rLen = 46 + (i % 4) * 16;
    const rAlpha = 0.13 + (i % 3) * 0.04;
    ctx.strokeStyle = `rgba(226, 198, 232, ${rAlpha.toFixed(3)})`;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(rx0, ry0);
    ctx.lineTo(rx0 - rLen * 0.24, ry0 + rLen);
    ctx.stroke();
  }
  ctx.restore();

  // Internal depth gradient: darkest deep inside, brightening toward the lit edge
  const depthGrad = ctx.createLinearGradient(leftFillX, 0, 16, 0);
  depthGrad.addColorStop(0.0, 'rgba(8, 4, 18, 0.42)');
  depthGrad.addColorStop(0.55, 'rgba(20, 10, 36, 0.20)');
  depthGrad.addColorStop(0.85, 'rgba(96, 48, 92, 0.10)');
  depthGrad.addColorStop(1.0, 'rgba(255, 196, 150, 0.20)');
  ctx.fillStyle = depthGrad;
  ctx.fillRect(leftFillX, 0, -leftFillX + 24, seaY + 10);

  // Extra soft internal cloud banks for texture (feathered, no hard shapes)
  for (const bank of [{ yFrac: 0.32, w: 150 }, { yFrac: 0.55, w: 180 }, { yFrac: 0.76, w: 140 }]) {
    const by2 = seaY * bank.yFrac;
    const bg = ctx.createRadialGradient(-bank.w * 0.45, by2, 6, -bank.w * 0.45, by2, bank.w);
    bg.addColorStop(0, 'rgba(122, 64, 122, 0.20)');
    bg.addColorStop(1, 'rgba(40, 20, 58, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(leftFillX, by2 - bank.w * 0.5, -leftFillX + 30, bank.w);
  }

  // Warm inner sunlight bounce hugging the leading right edge
  const edgeBounce = ctx.createLinearGradient(-34, 0, 14, 0);
  edgeBounce.addColorStop(0, 'rgba(255, 194, 146, 0)');
  edgeBounce.addColorStop(0.68, 'rgba(248, 174, 134, 0.16)');
  edgeBounce.addColorStop(1.0, 'rgba(255, 218, 164, 0.34)');
  ctx.fillStyle = edgeBounce;
  ctx.fillRect(-34, 40, 56, seaY - 30);
  ctx.fillStyle = `rgba(10, 5, 20, ${(0.08 + 0.20 * threat).toFixed(3)})`;
  ctx.fillRect(leftFillX, 0, -leftFillX + 40, seaY + 10);

  ctx.restore();

  // 2. Crisp warm golden-apricot edge highlight rim where the low sun hits
  const rimGrad = ctx.createLinearGradient(0, 30, 0, seaY);
  rimGrad.addColorStop(0.0, 'rgba(232, 162, 174, 0.20)');
  rimGrad.addColorStop(0.40, 'rgba(252, 190, 146, 0.42)');
  rimGrad.addColorStop(0.80, 'rgba(255, 224, 166, 0.55)');
  rimGrad.addColorStop(1.0, 'rgba(255, 222, 168, 0.24)');

  const traceMainEdge = () => {
    ctx.beginPath();
    ctx.moveTo(mainPts[0].x, mainPts[0].y);
    for (let i = 0; i < mainPts.length - 1; i++) {
      const p0 = mainPts[i];
      const p1 = mainPts[i + 1];
      const bulge = (i % 2 === 0 ? 18 : 10) * 0.92;
      const cy0 = p0.y + (p1.y - p0.y) * 0.34;
      const cy1 = p0.y + (p1.y - p0.y) * 0.68;
      ctx.bezierCurveTo(p0.x + bulge, cy0, p1.x + bulge * 0.85, cy1, p1.x, p1.y);
    }
  };
  traceMainEdge();
  ctx.strokeStyle = 'rgba(255, 206, 148, 0.12)';
  ctx.lineWidth = 5.0;
  ctx.stroke();
  traceMainEdge();
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // 3. Soft mist surge where the storm meets the water
  const baseMist = ctx.createRadialGradient(edgeX - 12, seaY + 2, 8, edgeX - 12, seaY + 2, 102);
  baseMist.addColorStop(0, 'rgba(222, 188, 210, 0.25)');
  baseMist.addColorStop(1, 'rgba(168, 134, 174, 0)');
  ctx.fillStyle = baseMist;
  ctx.beginPath();
  ctx.arc(edgeX - 12, seaY + 2, 102, Math.PI, 0);
  ctx.fill();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Particles, Subtle Floating Callouts & Postcard Finish
// ---------------------------------------------------------------------------

function drawParticlesAndCallouts(ctx, world, worldToScreenX, altToYFn) {
  for (const pt of world.particles) {
    const sx = worldToScreenX(pt.x);
    const sy = altToYFn(pt.alt);
    if (sx < -40 || sx > WIDTH + 40) continue;
    const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(sx, sy, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  let cy = 112;
  for (const c of world.callouts) {
    const alpha = Math.max(0, Math.min(1, c.life * 2));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `600 15px ${FONT_UI}`;
    const tw = measureTrackedText(ctx, c.text, 1.6) + 34;
    ctx.fillStyle = 'rgba(28, 18, 34, 0.70)';
    roundRectPath(ctx, WIDTH / 2 - tw / 2, cy - 15, tw, 30, 15);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 224, 170, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffe9bd';
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, c.text, WIDTH / 2, cy + 0.5, 1.6, 'center');
    ctx.restore();
    cy += 38;
  }
}

function drawAtmosphericFinish(ctx) {
  const cache = getCache(ctx);
  ctx.fillStyle = cache.vignetteGrad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (cache.grainPattern) {
    ctx.save();
    ctx.fillStyle = cache.grainPattern;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// ONE Slim Warm Plum Top Strip (<= 62px), ONE Hero Number (ALT),
// Delicate Bottom Ink Route Line & Short Bottom Ink Landing Strip
// ---------------------------------------------------------------------------

function drawMinimalFuelVial(ctx, x, y, w, h, fuelPct) {
  const pct = Math.max(0, Math.min(1, fuelPct));
  const fillCol = pct > 0.25 ? '#f2bf6c' : '#e8684a';

  ctx.save();
  // Cap
  ctx.fillStyle = 'rgba(248, 232, 206, 0.52)';
  ctx.fillRect(x + w * 0.28, y - 3, w * 0.44, 3);

  // Recess
  ctx.fillStyle = 'rgba(18, 11, 22, 0.58)';
  roundRectPath(ctx, x, y, w, h, 3);
  ctx.fill();

  // Liquid
  const pad = 2;
  const innerH = h - pad * 2;
  const fillH = Math.max(0, innerH * pct);
  if (fillH > 0) {
    ctx.fillStyle = fillCol;
    roundRectPath(ctx, x + pad, y + h - pad - fillH, w - pad * 2, fillH, 1.5);
    ctx.fill();
  }

  ctx.strokeStyle = pct <= 0.2 ? 'rgba(242, 116, 87, 0.72)' : 'rgba(255, 232, 194, 0.44)';
  ctx.lineWidth = 1.1;
  roundRectPath(ctx, x, y, w, h, 3);
  ctx.stroke();
  ctx.restore();
}

function drawTopHUD(ctx, state, viewOpts = {}) {
  const p = state.plane;
  const cache = getCache(ctx);
  const altNum = Math.max(0, Math.round(p.alt));
  const spdNum = Math.max(0, Math.round(p.spd));
  const fuelNum = Math.max(0, Math.round(p.fuel));
  const cratesStr = `${state.cratesDelivered}/${TARGET_CRATES}`;
  const timeStr = formatTime(state.elapsed || 0);

  // ONE slim warm plum translucent strip (height 49px — ~18% slimmer than 60px so sky breathes)
  const sx = 24;
  const sy = 10;
  const sw = WIDTH - 48;
  const sh = 49;
  const lblY = sy + 9;
  const baseY = sy + 40;

  ctx.save();
  ctx.fillStyle = cache.hudStripGrad;
  roundRectPath(ctx, sx, sy, sw, sh, 9);
  ctx.fill();

  // Warm champagne hairline frame
  ctx.strokeStyle = 'rgba(255, 226, 178, 0.22)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, sx, sy, sw, sh, 9);
  ctx.stroke();

  const drawDivider = (dx) => {
    ctx.strokeStyle = 'rgba(255, 226, 178, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dx, sy + 9);
    ctx.lineTo(dx, sy + sh - 9);
    ctx.stroke();
  };

  // 1. Brand + slender throttle bar (left)
  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.fillStyle = cache.brandGrad;
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, 'STORMPOST', sx + 20, sy + 19, 2.2, 'left');

  // Hairline throttle meter right beneath brand
  const tbX = sx + 20;
  const tbY = sy + 36;
  const tbW = 96;
  ctx.fillStyle = 'rgba(255, 232, 198, 0.14)';
  roundRectPath(ctx, tbX, tbY, tbW, 3, 1.5);
  ctx.fill();
  if (!p.gliding && p.throttle > 0.01) {
    ctx.fillStyle = '#f2a858';
    roundRectPath(ctx, tbX, tbY, Math.max(4, tbW * p.throttle), 3, 1.5);
    ctx.fill();
  }
  ctx.font = `600 9px ${FONT_UI}`;
  ctx.fillStyle = p.gliding ? '#f08668' : 'rgba(248, 226, 194, 0.58)';
  ctx.textBaseline = 'middle';
  drawTrackedText(
    ctx,
    p.gliding ? 'GLIDE' : `THR ${Math.round(p.throttle * 100)}%`,
    tbX + tbW + 10,
    tbY + 1.5,
    1.1,
    'left'
  );

  drawDivider(sx + 236);

  // 2. ONE HERO NUMBER: ALT (largest, commanding, crisp at 256x144 thumbnail)
  ctx.font = `600 9.5px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255, 228, 186, 0.62)';
  ctx.textBaseline = 'top';
  drawTrackedText(ctx, 'ALT', sx + 260, lblY, 2.0, 'left');

  ctx.font = `700 38px ${FONT_NUM}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(14, 8, 18, 0.42)';
  ctx.fillText(String(altNum), sx + 308, baseY + 1);
  ctx.fillStyle = '#fff9ee';
  ctx.fillText(String(altNum), sx + 306, baseY);

  const altW = ctx.measureText(String(altNum)).width;
  ctx.font = `600 10px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255, 226, 184, 0.50)';
  drawTrackedText(ctx, 'FT', sx + 312 + altW, baseY, 1.3, 'left');

  drawDivider(sx + 498);

  // 3. SPD (smaller & quieter, aligned baseline)
  ctx.font = `600 9px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255, 228, 186, 0.50)';
  ctx.textBaseline = 'top';
  drawTrackedText(ctx, 'SPD', sx + 522, lblY, 1.8, 'left');

  ctx.font = `600 19px ${FONT_NUM}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = p.windBoost >= 40 ? 'rgba(246, 207, 132, 0.90)' : 'rgba(245, 230, 207, 0.86)';
  ctx.fillText(String(spdNum), sx + 522, baseY);

  const spdW = ctx.measureText(String(spdNum)).width;
  ctx.font = `600 9.5px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255, 226, 184, 0.44)';
  drawTrackedText(
    ctx,
    p.windBoost >= 70 ? 'KT · SHEAR' : p.windBoost >= 40 ? 'KT · +40' : 'KT',
    sx + 528 + spdW,
    baseY,
    1.0,
    'left'
  );

  drawDivider(sx + 678);

  // 4. FUEL (smaller & quieter with delicate glass vial, bottom aligned with baseY)
  drawMinimalFuelVial(ctx, sx + 700, sy + 15, 13, 25, p.fuel / MAX_FUEL);

  ctx.font = `600 9px ${FONT_UI}`;
  ctx.fillStyle = fuelNum <= 20 ? '#f08668' : 'rgba(255, 228, 186, 0.50)';
  ctx.textBaseline = 'top';
  drawTrackedText(ctx, 'FUEL', sx + 724, lblY, 1.8, 'left');

  ctx.font = `600 19px ${FONT_NUM}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fuelNum <= 20 ? '#ef7658' : 'rgba(244, 207, 130, 0.90)';
  ctx.fillText(String(fuelNum), sx + 724, baseY);

  const fuelW = ctx.measureText(String(fuelNum)).width;
  ctx.font = `600 9.5px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255, 226, 184, 0.44)';
  ctx.fillText('%', sx + 728 + fuelW, baseY);

  drawDivider(sx + 834);

  // 5. TIME (whisper quiet, aligned baseline)
  ctx.font = `600 9px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255, 228, 186, 0.46)';
  ctx.textBaseline = 'top';
  drawTrackedText(ctx, 'TIME', sx + 858, lblY, 1.8, 'left');

  ctx.font = `500 17px ${FONT_NUM}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(250, 234, 208, 0.68)';
  ctx.fillText(timeStr, sx + 858, baseY);

  drawDivider(sx + 958);

  // 6. CRATES: six warm pips + quiet n/6 (aligned with baseY)
  ctx.font = `600 9px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(255, 224, 168, 0.56)';
  ctx.textBaseline = 'top';
  drawTrackedText(ctx, 'CRATES', sx + 982, lblY, 1.8, 'left');

  // 6 fine warm crate pips (bottom aligned to baseY = sy + 40)
  for (let i = 0; i < TARGET_CRATES; i++) {
    const px = sx + 982 + i * 14;
    const py = sy + 28;
    const lit = i < state.cratesDelivered;
    ctx.fillStyle = lit ? '#f6cb72' : 'rgba(255, 236, 206, 0.16)';
    roundRectPath(ctx, px, py, 9, 12, 2);
    ctx.fill();
  }

  ctx.font = `600 16px ${FONT_NUM}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255, 226, 174, 0.84)';
  ctx.fillText(cratesStr, sx + 1076, baseY);

  // Pause overlay (warm plum glass)
  if (viewOpts.showPauseBanner) {
    ctx.fillStyle = 'rgba(14, 9, 20, 0.58)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const pw = 460;
    const ph = 138;
    const px = WIDTH / 2 - pw / 2;
    const py = HEIGHT / 2 - ph / 2;
    ctx.fillStyle = 'rgba(30, 19, 36, 0.86)';
    roundRectPath(ctx, px, py, pw, ph, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 226, 178, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = `700 42px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#fff5e2';
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, 'PAUSED', WIDTH / 2, py + 52, 6, 'center');

    ctx.font = `600 13px ${FONT_UI}`;
    ctx.fillStyle = 'rgba(255, 224, 172, 0.76)';
    drawTrackedText(ctx, 'PRESS P TO RESUME   ·   R TO RESTART', WIDTH / 2, py + 100, 1.8, 'center');
  }

  ctx.restore();
}

function drawRouteInkLine(ctx, state, world) {
  const cache = getCache(ctx);
  const trackY = HEIGHT - 22;
  const trackX = 112;
  const trackW = WIDTH - 224;

  ctx.save();
  // Ultra-subtle sea-edge gradient (NO heavy black band!)
  ctx.fillStyle = cache.bottomFadeGrad;
  ctx.fillRect(0, HEIGHT - 48, WIDTH, 48);

  // Quiet tracked margin labels
  ctx.font = `600 10px ${FONT_UI}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(244, 190, 196, 0.64)';
  drawTrackedText(ctx, 'STORM', 28, trackY, 2.2, 'left');

  ctx.fillStyle = 'rgba(255, 228, 184, 0.64)';
  drawTrackedText(ctx, '9 ISLANDS', WIDTH - 28, trackY, 2.2, 'right');

  // Thin cartographic ink rail
  ctx.strokeStyle = 'rgba(255, 234, 198, 0.26)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(trackX, trackY);
  ctx.lineTo(trackX + trackW, trackY);
  ctx.stroke();

  // Warm plum-crimson storm ink advance
  const stormFrac = Math.max(0, Math.min(1, world.storm.x / ROUTE_LENGTH));
  const stormPx = trackX + stormFrac * trackW;
  if (stormFrac > 0) {
    ctx.strokeStyle = 'rgba(222, 114, 132, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(trackX, trackY);
    ctx.lineTo(stormPx, trackY);
    ctx.stroke();
  }

  // 9 small refined island ink dots
  for (const isl of world.islands) {
    const frac = Math.max(0, Math.min(1, isl.x / ROUTE_LENGTH));
    const dx = trackX + frac * trackW;
    const r = isl.delivered ? 3.8 : 2.8;

    ctx.beginPath();
    ctx.arc(dx, trackY, r, 0, Math.PI * 2);
    if (isl.delivered) {
      ctx.fillStyle = '#f6cc76';
      ctx.fill();
    } else if (isl.swallowed) {
      ctx.fillStyle = '#6c3852';
      ctx.fill();
    } else {
      ctx.fillStyle = '#182230';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 238, 208, 0.76)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // Tiny storm tip chevron
  ctx.fillStyle = '#e88296';
  ctx.beginPath();
  ctx.moveTo(stormPx + 5, trackY);
  ctx.lineTo(stormPx - 3, trackY - 4.5);
  ctx.lineTo(stormPx - 3, trackY + 4.5);
  ctx.closePath();
  ctx.fill();

  // Tiny crisp vermilion-cream plane ink marker
  const planeFrac = Math.max(0, Math.min(1, state.plane.x / ROUTE_LENGTH));
  const planePx = trackX + planeFrac * trackW;
  ctx.fillStyle = '#eb6b3b';
  ctx.beginPath();
  ctx.moveTo(planePx + 7.5, trackY);
  ctx.lineTo(planePx - 4.5, trackY - 5);
  ctx.lineTo(planePx - 2, trackY);
  ctx.lineTo(planePx - 4.5, trackY + 5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fff3de';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  ctx.restore();
}

// ONE clean ink line beneath the waterline (no glass card, no box, dynamic values)
function drawLandingInkStrip(ctx, state, seaY = SEA_Y) {
  const app = state.approach;
  if (!app.active || !app.island) return;
  const p = state.plane;
  const descent = Math.round(Math.max(0, -p.vy));
  const spd = Math.round(p.spd);
  // ALT in HUD = altitude above sea; AGL here = height above the runway (ALT - runwayAlt).
  const altAgl = Math.max(0, Math.round(p.alt - app.island.runwayAlt));
  const spdSafe = spd <= SAFE_LAND_SPD;
  const descSafe = descent <= SAFE_LAND_DESCENT;
  const statusWord = !spdSafe ? 'TOO FAST' : !descSafe ? 'FLARE NOW' : 'SPEED OK';
  const pw = 600, ph = 84, px = WIDTH / 2 - pw / 2;
  const py = Math.min(HEIGHT - 146, seaY - 12);
  ctx.save();
  ctx.fillStyle = 'rgba(24, 14, 34, 0.72)';
  roundRectPath(ctx, px, py, pw, ph, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 228, 180, 0.30)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.font = `700 14px ${FONT_UI}`; ctx.textBaseline = 'middle';
  ctx.fillStyle = spdSafe && descSafe ? '#b8e6a0' : '#f28060';
  drawTrackedText(ctx, `${app.island.name}  ·  ${spd} KT  ·  AGL ${altAgl} FT  ·  ${statusWord}`, WIDTH / 2, py + 16, 1.8, 'center');
  const gauge = (gx, gy, label, val, max, safeMax, unit) => {
    const gw = 360;
    ctx.font = `600 9px ${FONT_UI}`; ctx.fillStyle = 'rgba(255,236,200,0.75)';
    drawTrackedText(ctx, label, gx, gy, 1.2, 'left');
    const bx = gx + 52, bw = gw - 52;
    ctx.fillStyle = 'rgba(255,240,214,0.16)'; roundRectPath(ctx, bx, gy - 4, bw, 8, 4); ctx.fill();
    ctx.fillStyle = 'rgba(126, 199, 110, 0.75)';
    roundRectPath(ctx, bx, gy - 4, bw * (safeMax / max), 8, 4); ctx.fill();
    const frac = Math.max(0, Math.min(1, val / max));
    ctx.fillStyle = val <= safeMax ? '#eaffd8' : '#ff8a5c';
    ctx.beginPath(); ctx.arc(bx + bw * frac, gy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.font = `600 9px ${FONT_UI}`; ctx.fillStyle = 'rgba(255,236,200,0.75)';
    drawTrackedText(ctx, `SAFE MAX ${safeMax}${unit}`, bx + bw + 8, gy, 0.8, 'left');
  };
  // Two stacked rows: SPD / DESC labels and SAFE MAX text can never collide at any value.
  // Units from config.js: SAFE_LAND_SPD knots, SAFE_LAND_DESCENT ft/s downward.
  gauge(px + 60, py + 40, 'SPD', spd, 170, SAFE_LAND_SPD, ' KT');
  gauge(px + 60, py + 64, 'DESC', descent, 280, SAFE_LAND_DESCENT, ' FT/S');
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Public Scene Renderers (Exact Export Signatures Preserved)
// ---------------------------------------------------------------------------

export function renderFlightScene(ctx, state, world, viewOpts = {}) {
  const mode = viewOpts.mode || 'play';
  const p = state.plane;

  if (mode === 'landing') {
    const island = state.approach.island || world.islands[8];
    const seaY = 602;
    const zoomX = 0.90;
    const altScale = 0.90;
    const cameraX = island.x;

    const worldToScreenX = (wx) => 748 + (wx - cameraX) * zoomX;
    const altToY = (alt) => seaY - alt * altScale;

    const { sunX } = drawSkyAndSun(ctx, world, { mode: 'landing', seaY });
    drawLayeredClouds(ctx, world, cameraX, { mode: 'landing', seaY }, 0);
    drawLayeredClouds(ctx, world, cameraX, { mode: 'landing', seaY }, 1);
    drawDistantRanges(ctx, cameraX, { mode: 'landing', seaY });
    drawLayeredClouds(ctx, world, cameraX, { mode: 'landing', seaY }, 2);
    drawBirdFlock(ctx, world, cameraX, seaY);
    drawSea(ctx, world, cameraX, sunX, { seaY });
    drawSailboat(ctx, world, cameraX, seaY, 'landing');
    drawStormWall(ctx, world, worldToScreenX(world.storm.x), seaY, { threat: 0.35, minFrac: 0.15, force: true });

    // Focused Monument Valley sandstone butte island with lighthouse on flat cap & runway
    const cx = worldToScreenX(island.x);
    const runStart = worldToScreenX(island.runwayStart);
    const runEnd = worldToScreenX(island.runwayEnd);
    const runY = altToY(island.runwayAlt);
    drawIslandHero(ctx, island, cx, runStart, runEnd, runY, seaY, world.time, 1.36, {
      isLanding: true,
      hideWaterLabel: true,
      sunX,
    });

    // Curved dashed approach glide-slope flare terminating cleanly ON the crate pad (never pointing into sun)
    const planeSx = worldToScreenX(p.x);
    const planeSy = altToY(p.alt);
    const padSx = runStart + (runEnd - runStart) * 0.64;
    const padTouchX = padSx - 18;
    const padTouchY = runY - 5;

    ctx.save();
    const gsGrad = ctx.createLinearGradient(planeSx + 54, planeSy + 18, padTouchX, padTouchY);
    gsGrad.addColorStop(0, 'rgba(255, 236, 188, 0.24)');
    gsGrad.addColorStop(0.72, 'rgba(255, 224, 152, 0.72)');
    gsGrad.addColorStop(1, 'rgba(255, 238, 180, 0.92)');
    ctx.setLineDash([7, 8]);
    ctx.strokeStyle = gsGrad;
    ctx.lineWidth = 1.85;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(planeSx + 54, planeSy + 18);
    // Smooth flare curve flattening gently onto the pad surface (passes cleanly below CRATE PAD label, away from sun)
    ctx.quadraticCurveTo(planeSx + 106, runY - 12, padTouchX, padTouchY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crisp golden touchdown marker right at the pad endpoint so the path unmistakably terminates on the pad
    ctx.fillStyle = 'rgba(255, 220, 132, 0.34)';
    ctx.beginPath();
    ctx.arc(padTouchX, padTouchY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(padTouchX, padTouchY, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft fading approach contrail ribbon behind plane
    ctx.save();
    const cGrad = ctx.createLinearGradient(planeSx - 260, planeSy - 76, planeSx - 52, planeSy - 6);
    cGrad.addColorStop(0, 'rgba(255, 244, 220, 0)');
    cGrad.addColorStop(1, 'rgba(255, 244, 220, 0.42)');
    ctx.strokeStyle = cGrad;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(planeSx - 260, planeSy - 76);
    ctx.lineTo(planeSx - 52, planeSy - 6);
    ctx.stroke();
    ctx.restore();

    // Visual-only final-approach attitude (physics state untouched): the airframe
    // artwork carries a slight built-in nose-down slope, so render at +6deg pitch
    // and zero roll for a clearly nose-up flare, roll well under 5deg.
    drawPlane(ctx, planeSx, planeSy, { ...p, pitch: 0.105, bankTilt: 0 }, 2.04, world.time);
    drawParticlesAndCallouts(ctx, world, worldToScreenX, altToY);
    drawWindLayerLabels(ctx, { mode: 'landing' });
    drawAtmosphericFinish(ctx);
    drawTopHUD(ctx, state, viewOpts);
    drawLandingInkStrip(ctx, state, seaY);
    drawRouteInkLine(ctx, state, world);
    return;
  }

  // Standard side-view flight camera (and hero cover framing)
  const seaY = mode === 'cover' ? 566 : SEA_Y;
  const sceneOpts = { ...viewOpts, seaY };
  const altY = (a) => seaY - (Math.max(0, Math.min(MAX_ALT, a)) / MAX_ALT) * (seaY - SKY_TOP_Y);
  const planeScreenX = viewOpts.planeScreenX ?? 440;
  const worldScale = viewOpts.worldScale ?? 0.62;
  const cameraX = p.x - planeScreenX / worldScale;
  const worldToScreenX = (wx) => (wx - cameraX) * worldScale;
  const stormSx = worldToScreenX(world.storm.x);
  const stormRimX = stormSx + 22;

  // 1. Golden-hour sky, early stars, low sun right
  const { sunX } = drawSkyAndSun(ctx, world, sceneOpts);

  // 2. Three long Alto cloud shelves & distant hazy Monument Valley ridges
  drawLayeredClouds(ctx, world, cameraX, sceneOpts, 0);
  drawLayeredClouds(ctx, world, cameraX, sceneOpts, 1);
  drawDistantRanges(ctx, cameraX, sceneOpts);
  drawLayeredClouds(ctx, world, cameraX, sceneOpts, 2);

  // 3. Clean right-margin altitude ticks (zero wind-stream scratch strokes on cover/title/landing)
  drawWindStreams(ctx, world, cameraX, sceneOpts);

  drawBirdFlock(ctx, world, cameraX, seaY);

  // 4. Warm twilight sea with shimmering golden sun path
  drawSea(ctx, world, cameraX, sunX, sceneOpts);
  drawSailboat(ctx, world, cameraX, seaY, mode);

  // 5. Visible hero sandstone butte islands (foreground island anchors lower-right with >=32px right margin)
  for (const isl of world.islands) {
    const cx = worldToScreenX(isl.x);
    if (cx < -680 || cx > WIDTH + 680) continue;
    // Cover framing: no island body clipped by the right edge (hero island + flag stay whole)
    if (mode === 'cover' && cx > WIDTH - 80) continue;
    const runStart = worldToScreenX(isl.runwayStart);
    const runEnd = worldToScreenX(isl.runwayEnd);
    const runY = altY(isl.runwayAlt);
    drawIslandHero(ctx, isl, cx, runStart, runEnd, runY, seaY, world.time, mode === 'cover' ? 1.05 : 1.16, {
      isCover: mode === 'cover',
      sunX,
      hideWaterLabel: mode === 'play' && state.approach.active && state.approach.island === isl,
    });
  }

  // Filter rings so none are clipped inside or crowding the storm wall (>=80px clear of lit rim in cover)
  const isRingVisible = (rx) => {
    if (rx < -90 || rx > WIDTH + 90) return false;
    if (mode === 'cover') return rx - 22 >= stormRimX + 80;
    return rx >= stormSx;
  };

  // 6. Fuel rings (back half behind plane)
  const ringRx = mode === 'cover' ? 23 : 21;
  const ringRy = mode === 'cover' ? 53 : 49;
  for (const ring of world.rings) {
    if (ring.collected) continue;
    const rx = worldToScreenX(ring.x);
    if (!isRingVisible(rx)) continue;
    const ry = altY(ring.alt);
    const pulse = Math.sin(world.time * 3.6 + ring.pulsePhase);
    drawRingHalf(ctx, rx, ry, ringRx, ringRy, false, ring.collected, pulse, world.time, ring.id);
  }

  // 7. Graceful contrail ribbon + Hero vintage mail plane (clean open-sky framing on cover)
  const coverYOffset = 0; // altitude->screen mapping exact: ALT 1520 sits between 1000/2000 ticks
  const contrailAltToY = (alt) => altY(alt) + coverYOffset;
  drawContrailRibbon(ctx, world, worldToScreenX, contrailAltToY);
  const planeSy = altY(p.alt) + coverYOffset;
  const planeScale = mode === 'cover'
    ? (viewOpts.planeScale ?? 2.58)
    : (viewOpts.planeScale ?? 2.08);
  const renderPlane = mode === 'cover' ? { ...p, pitch: -0.045 } : p;
  drawPlane(ctx, planeScreenX, planeSy, renderPlane, planeScale, world.time);

  // 8. Fuel rings (front half over plane)
  for (const ring of world.rings) {
    if (ring.collected) continue;
    const rx = worldToScreenX(ring.x);
    if (!isRingVisible(rx)) continue;
    const ry = altY(ring.alt);
    const pulse = Math.sin(world.time * 3.6 + ring.pulsePhase);
    drawRingHalf(ctx, rx, ry, ringRx, ringRy, true, ring.collected, pulse, world.time, ring.id);
  }

  // 9. Solid cumulonimbus storm wall far left edge (solid to left canvas edge, one warm rim)
  drawStormWall(ctx, world, stormSx, seaY, { threat: Math.max(0, Math.min(1, 1 - (p.x - world.storm.x) / 2600)), minFrac: mode === 'cover' ? 0.26 : 0.20, force: mode === 'cover' });

  // 10. Particles & floating callouts
  drawParticlesAndCallouts(ctx, world, worldToScreenX, altY);

  // 11. Quiet warm-ink wind layer margin labels
  drawWindLayerLabels(ctx, sceneOpts);

  // 12. Subtle warm postcard vignette & grain
  drawAtmosphericFinish(ctx);

  // 13. ONE slim top warm-plum strip + thin ink route line (+ one ink line when descending)
  if (mode === 'cover') {
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = `700 66px ${FONT_DISPLAY}`;
    ctx.fillStyle = 'rgba(18, 10, 26, 0.45)';
    drawTrackedText(ctx, 'STORMPOST', 782, 82, 7, 'center');
    const lg = ctx.createLinearGradient(0, 48, 0, 112);
    lg.addColorStop(0, '#fffdf6'); lg.addColorStop(0.55, '#fce5b8'); lg.addColorStop(1, '#eb9f56');
    ctx.fillStyle = lg;
    drawTrackedText(ctx, 'STORMPOST', 780, 78, 7, 'center');
    ctx.font = `600 15px ${FONT_UI}`;
    const subW = measureTrackedText(ctx, '6 CRATES  ·  9 ISLANDS  ·  1 FUEL TANK', 3.4);
    ctx.fillStyle = 'rgba(24, 14, 34, 0.42)';
    roundRectPath(ctx, 780 - subW / 2 - 16, 124 - 14, subW + 32, 28, 14); ctx.fill();
    drawTrackedTextHalo(ctx, '6 CRATES  ·  9 ISLANDS  ·  1 FUEL TANK', 780, 124, 3.4, 'center', '#fde6b8');
    ctx.restore();
  } else {
    drawTopHUD(ctx, state, viewOpts);
  }
  if (mode === 'play' && state.approach.active) {
    drawLandingInkStrip(ctx, state, SEA_Y);
  }
  drawRouteInkLine(ctx, state, world);
}

// ---------------------------------------------------------------------------
// Title Screen: Golden-Hour Postcard + Thin Ink Route Line + Gradient Title + One PLAY Pill
// ---------------------------------------------------------------------------

export function renderTitleScreen(ctx, world) {
  const demoCam = 620 + world.time * 24;
  // Horizon waterline at y=530 places TITLE_PLAY_BTN (y=540..614) cleanly OFF the ridge onto the sea margin!
  const titleSeaY = 530;
  const { sunX } = drawSkyAndSun(ctx, world, { mode: 'title', seaY: titleSeaY });
  drawLayeredClouds(ctx, world, demoCam, { mode: 'title', seaY: titleSeaY }, 0);
  drawLayeredClouds(ctx, world, demoCam, { mode: 'title', seaY: titleSeaY }, 1);
  drawDistantRanges(ctx, demoCam, { mode: 'title', seaY: titleSeaY });
  drawLayeredClouds(ctx, world, demoCam, { mode: 'title', seaY: titleSeaY }, 2);
  drawSea(ctx, world, demoCam, sunX, { seaY: titleSeaY });

  // Sandstone butte lighthouse island fully inside right frame (>=38px margin, zero cropping)
  const heroIsl = world.islands[0];
  drawIslandHero(ctx, heroIsl, 921, 758, 1084, titleSeaY - 10, titleSeaY, world.time, 0.94, {
    hideWaterLabel: true,
    sunX,
  });

  // Solid storm wall tucked cleanly at far left edge (solid to x=0, one warm rim, no vertical label)
  drawStormWall(ctx, world, 114, titleSeaY, { threat: 0.45, minFrac: 0.20, force: true });

  // Vintage mail plane gliding high right (~1.5x enlarged hero scale, clear of title, subtitle & route)
  const planeY = 238 + Math.sin(world.time * 1.3) * 4.0;
  ctx.save();
  const cGrad = ctx.createLinearGradient(150, planeY + 24, 268, planeY + 4);
  cGrad.addColorStop(0, 'rgba(255, 244, 220, 0)');
  cGrad.addColorStop(1, 'rgba(255, 244, 220, 0.46)');
  ctx.strokeStyle = cGrad;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(150, planeY + 24);
  ctx.quadraticCurveTo(210, planeY + 14, 268, planeY + 4);
  ctx.stroke();
  ctx.restore();

  drawPlane(
    ctx,
    372,
    planeY,
    { pitch: 0.055, gearDown: false, gliding: false, propPhase: world.time * 24, throttle: 0.65, shakeX: 0, shakeY: 0 },
    1.92,
    world.time
  );

  // Luminous golden-hour title typography directly on the clear sky (NO full-frame dark scrim!)
  ctx.save();

  // Editorial STORMPOST title with warm cream-to-gold gradient (crisp at 256x144!)
  ctx.textBaseline = 'middle';
  ctx.font = `700 98px ${FONT_DISPLAY}`;

  ctx.fillStyle = 'rgba(18, 10, 26, 0.56)';
  drawTrackedText(ctx, 'STORMPOST', WIDTH / 2, 124, 10, 'center');

  const titleGrad = ctx.createLinearGradient(0, 68, 0, 168);
  titleGrad.addColorStop(0.0, '#fffdf6');
  titleGrad.addColorStop(0.55, '#fce5b8');
  titleGrad.addColorStop(1.0, '#eb9f56');
  ctx.fillStyle = titleGrad;
  drawTrackedText(ctx, 'STORMPOST', WIDTH / 2, 118, 10, 'center');

  // Quiet tracked subtitle ink — clears all cloud shelves by >=68px with crisp plum halo
  ctx.font = `600 19px ${FONT_UI}`;
  drawTrackedTextHalo(
    ctx,
    '6 CRATES  ·  9 ISLANDS  ·  1 FUEL TANK',
    WIDTH / 2,
    186,
    4.2,
    'center',
    '#fde6b8',
    'rgba(20, 11, 28, 0.80)',
    3.8
  );

  // Thin ink route line directly on the sunlit postcard (completely visible above ridges & sun)
  const lineStartX = 188;
  const lineEndX = WIDTH - 148;
  const lineY = 308;

  const pts = ISLAND_DEFS.map((isl, idx) => {
    const frac = idx / (ISLAND_DEFS.length - 1);
    const ix = lineStartX + frac * (lineEndX - lineStartX);
    const iy = lineY + Math.sin(idx * 1.05 + 0.3) * 22;
    return { ix, iy, isl };
  });

  // Subtle dark-plum shadow behind dashed ink line for crisp contrast over sunlit clouds
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(20, 12, 28, 0.30)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(pts[0].ix, pts[0].iy + 1);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midX = (prev.ix + curr.ix) * 0.5;
    ctx.bezierCurveTo(midX, prev.iy + 1, midX, curr.iy + 1, curr.ix, curr.iy + 1);
  }
  ctx.stroke();

  // Crisp warm champagne dashed ink route curve
  ctx.strokeStyle = 'rgba(255, 240, 208, 0.58)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(pts[0].ix, pts[0].iy);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midX = (prev.ix + curr.ix) * 0.5;
    ctx.bezierCurveTo(midX, prev.iy, midX, curr.iy, curr.ix, curr.iy);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Tiny storm chevron at route start
  ctx.fillStyle = '#e88296';
  ctx.beginPath();
  ctx.moveTo(lineStartX - 24, pts[0].iy);
  ctx.lineTo(lineStartX - 38, pts[0].iy - 5.5);
  ctx.lineTo(lineStartX - 35, pts[0].iy);
  ctx.lineTo(lineStartX - 38, pts[0].iy + 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.font = `600 9.5px ${FONT_UI}`;
  drawTrackedTextHalo(
    ctx,
    'STORM',
    lineStartX - 34,
    pts[0].iy + 18,
    1.8,
    'center',
    'rgba(248, 202, 208, 0.92)',
    'rgba(20, 11, 28, 0.80)',
    3.2
  );

  // 9 small cartographic ink dots + crisp alternating labels with plum halos (zero half-fade)
  pts.forEach((pt, idx) => {
    ctx.fillStyle = 'rgba(255, 210, 142, 0.24)';
    ctx.beginPath();
    ctx.arc(pt.ix, pt.iy, 9.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff5e2';
    ctx.beginPath();
    ctx.arc(pt.ix, pt.iy, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d84926';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    const above = idx % 2 === 0;
    const parts = pt.isl.name.split(' ');
    const y1 = above ? pt.iy - 29 : pt.iy + 20;
    const y2 = above ? pt.iy - 15 : pt.iy + 34;

    ctx.font = `600 10px ${FONT_UI}`;
    drawTrackedTextHalo(
      ctx,
      parts[0],
      pt.ix,
      y1,
      1.4,
      'center',
      'rgba(255, 250, 240, 0.86)',
      'rgba(18, 10, 28, 0.94)',
      5.6
    );

    if (parts[1]) {
      ctx.font = `500 9.5px ${FONT_UI}`;
      drawTrackedTextHalo(
        ctx,
        parts[1],
        pt.ix,
        y2,
        1.3,
        'center',
        '#ffe8c0',
        'rgba(18, 10, 28, 0.94)',
        5.2
      );
    }
  });

  // Whisper tagline cleanly between upper route shelves (<=348) and lower shelf (>=436)
  ctx.font = `600 15px ${FONT_UI}`;
  drawTrackedTextHalo(
    ctx,
    'RIDE 3 WIND LAYERS  ·  THREAD RINGS (+12 FUEL)  ·  OUTRUN THE WALL',
    WIDTH / 2,
    404,
    2.2,
    'center',
    '#fff4d8',
    'rgba(18, 10, 28, 0.88)',
    4.2
  );

  // ONE refined smaller/flatter matte vermillion PLAY pill sitting cleanly on twilight sea margin
  const b = TITLE_PLAY_BTN;
  const pillR = b.h / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(10, 6, 16, 0.44)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#cc4324';
  roundRectPath(ctx, b.x, b.y, b.w, b.h, pillR);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 240, 214, 0.42)';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, b.x, b.y, b.w, b.h, pillR);
  ctx.stroke();

  ctx.font = `700 22px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#fff8eb';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, 'PLAY', b.x + b.w / 2, b.y + b.h / 2 + 1, 6, 'center');

  // Crisp, brighter controls line along the bottom sea edge (>=42px gap below PLAY pill)
  ctx.font = `600 11.5px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(10, 12, 22, 0.55)';
  drawTrackedText(
    ctx,
    'PITCH W/S OR MOUSE HOLD   ·   THROTTLE A/D   ·   P PAUSE   ·   R RESTART   ·   ENTER PLAY',
    WIDTH / 2 + 1,
    671,
    1.6,
    'center'
  );
  ctx.fillStyle = 'rgba(255, 242, 218, 0.92)';
  drawTrackedText(
    ctx,
    'PITCH W/S OR MOUSE HOLD   ·   THROTTLE A/D   ·   P PAUSE   ·   R RESTART   ·   ENTER PLAY',
    WIDTH / 2,
    670,
    1.6,
    'center'
  );

  ctx.restore();
  drawAtmosphericFinish(ctx);
}

// ---------------------------------------------------------------------------
// Same-Frame Win / Loss Postcard (Grok Fix #3: Same Postcard, Route, Lighthouse;
// Change ONLY Sky Temperature + One Vintage Postal Stamp!)
// ---------------------------------------------------------------------------

function drawPostcardMiniScene(ctx, x, y, w, h, isWin, showButton = false) {
  const seaY = y + h * 0.78;
  const compact = w < 700;

  // 1. Sky gradient — ONLY sky temperature changes between Win (golden amber) & Loss (storm plum-slate)
  const skyGrad = ctx.createLinearGradient(0, y, 0, seaY);
  if (isWin) {
    skyGrad.addColorStop(0.0, '#231b38');
    skyGrad.addColorStop(0.24, '#4e2f52');
    skyGrad.addColorStop(0.52, '#a8535c');
    skyGrad.addColorStop(0.78, '#e89358');
    skyGrad.addColorStop(1.0, '#fde6ac');
  } else {
    skyGrad.addColorStop(0.0, '#100c1e');
    skyGrad.addColorStop(0.26, '#211635');
    skyGrad.addColorStop(0.54, '#3d2246');
    skyGrad.addColorStop(0.80, '#62334f');
    skyGrad.addColorStop(1.0, '#8d535c');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(x, y, w, seaY - y + 2);

  // 2. Same low sun position (velvety golden halo on win, veiled misty dusk glow on loss)
  const sunX = x + w * 0.68;
  const sunY = seaY - h * 0.14;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, w * 0.42);
  if (isWin) {
    sunGlow.addColorStop(0.0, 'rgba(255, 246, 214, 0.62)');
    sunGlow.addColorStop(0.30, 'rgba(255, 204, 128, 0.28)');
    sunGlow.addColorStop(0.65, 'rgba(242, 148, 102, 0.08)');
    sunGlow.addColorStop(1.0, 'rgba(255, 180, 110, 0)');
  } else {
    sunGlow.addColorStop(0.0, 'rgba(232, 166, 166, 0.30)');
    sunGlow.addColorStop(0.40, 'rgba(156, 88, 118, 0.16)');
    sunGlow.addColorStop(1.0, 'rgba(110, 56, 94, 0)');
  }
  ctx.fillStyle = sunGlow;
  ctx.fillRect(x, y, w, seaY - y + 2);

  if (isWin) {
    const sr = compact ? 28 : 38;
    const corona = ctx.createRadialGradient(sunX, sunY, sr * 0.65, sunX, sunY, sr * 1.75);
    corona.addColorStop(0.0, 'rgba(255, 252, 234, 0.85)');
    corona.addColorStop(0.45, 'rgba(255, 232, 174, 0.46)');
    corona.addColorStop(1.0, 'rgba(255, 210, 134, 0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sr * 1.75, 0, Math.PI * 2);
    ctx.fill();

    const disc = ctx.createRadialGradient(sunX, sunY - sr * 0.2, sr * 0.12, sunX, sunY, sr);
    disc.addColorStop(0.0, '#fffffa');
    disc.addColorStop(0.68, '#fff4cf');
    disc.addColorStop(0.92, '#ffe0a2');
    disc.addColorStop(1.0, 'rgba(255, 226, 162, 0.72)');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Alto flat-bottomed cloud shelves framed cleanly BELOW stamp & stats so none cross the stamp
  const cloudSpecs = [
    { fx: 0.28, fy: 0.61, fw: 0.42, fh: 36 },
    { fx: 0.78, fy: 0.56, fw: 0.34, fh: 30 },
  ];
  const shelfDomes = [
    { x: -0.34, h: 0.46 },
    { x: -0.10, h: 0.92 },
    { x: 0.16, h: 0.80 },
    { x: 0.36, h: 0.44 },
  ];
  for (const cl of cloudSpecs) {
    const cx = x + w * cl.fx;
    const cy = y + h * cl.fy;
    const hw = w * cl.fw * 0.5;
    const ch = cl.fh;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = isWin ? 0.56 : 0.48;
    traceAltoShelfPath(ctx, hw, ch, shelfDomes);
    const cg = ctx.createLinearGradient(-hw * 0.2, -ch, hw * 0.3, 0);
    if (isWin) {
      cg.addColorStop(0.0, '#4f2b54');
      cg.addColorStop(0.55, '#b66264');
      cg.addColorStop(1.0, '#fde4af');
    } else {
      cg.addColorStop(0.0, '#1f1430');
      cg.addColorStop(0.60, '#3d2246');
      cg.addColorStop(1.0, '#724056');
    }
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();
  }

  // Few sparse staggered diagonal rain streaks on loss half ONLY (restrained, poetic, not a dense grid)
  if (!isWin) {
    const streaks = [
      { fx: 0.14, fy: 0.14, len: 82 },
      { fx: 0.28, fy: 0.28, len: 96 },
      { fx: 0.44, fy: 0.18, len: 74 },
      { fx: 0.62, fy: 0.34, len: 88 },
      { fx: 0.78, fy: 0.16, len: 78 },
      { fx: 0.22, fy: 0.52, len: 92 },
      { fx: 0.52, fy: 0.48, len: 84 },
      { fx: 0.72, fy: 0.54, len: 76 },
      { fx: 0.88, fy: 0.36, len: 86 },
      { fx: 0.36, fy: 0.62, len: 72 },
    ];
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 202, 224, 0.19)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    for (const st of streaks) {
      const sx0 = x + w * st.fx;
      const sy0 = y + h * st.fy;
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx0 - st.len * 0.26, sy0 + st.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Varied multi-layer archipelago mountain silhouettes + warm atmospheric haze
  // Far range (asymmetric mesa + tall peak + sweeping saddle)
  ctx.fillStyle = isWin ? 'rgba(142, 82, 102, 0.36)' : 'rgba(56, 32, 64, 0.44)';
  ctx.beginPath();
  ctx.moveTo(x, seaY + 1);
  ctx.lineTo(x, seaY - 26);
  ctx.lineTo(x + w * 0.10, seaY - 76);
  ctx.lineTo(x + w * 0.20, seaY - 76);
  ctx.quadraticCurveTo(x + w * 0.29, seaY - 40, x + w * 0.37, seaY - 28);
  ctx.lineTo(x + w * 0.50, seaY - 94);
  ctx.quadraticCurveTo(x + w * 0.59, seaY - 52, x + w * 0.69, seaY - 34);
  ctx.lineTo(x + w * 0.79, seaY - 64);
  ctx.lineTo(x + w * 0.88, seaY - 64);
  ctx.lineTo(x + w, seaY - 22);
  ctx.lineTo(x + w, seaY + 1);
  ctx.closePath();
  ctx.fill();

  // Warm atmospheric haze veil between far and near ranges
  const miniFarHaze = ctx.createLinearGradient(0, seaY - 78, 0, seaY + 2);
  if (isWin) {
    miniFarHaze.addColorStop(0, 'rgba(252, 200, 140, 0)');
    miniFarHaze.addColorStop(1, 'rgba(254, 220, 158, 0.30)');
  } else {
    miniFarHaze.addColorStop(0, 'rgba(138, 78, 104, 0)');
    miniFarHaze.addColorStop(1, 'rgba(146, 86, 106, 0.24)');
  }
  ctx.fillStyle = miniFarHaze;
  ctx.fillRect(x, seaY - 78, w, 80);

  // Near coastal foothills (varied heights, softer curves & stepped shoulders)
  ctx.fillStyle = isWin ? 'rgba(92, 54, 78, 0.52)' : 'rgba(34, 20, 46, 0.62)';
  ctx.beginPath();
  ctx.moveTo(x, seaY + 1);
  ctx.quadraticCurveTo(x + w * 0.14, seaY - 48, x + w * 0.27, seaY - 18);
  ctx.lineTo(x + w * 0.40, seaY - 54);
  ctx.lineTo(x + w * 0.48, seaY - 54);
  ctx.quadraticCurveTo(x + w * 0.59, seaY - 24, x + w * 0.72, seaY - 14);
  ctx.quadraticCurveTo(x + w * 0.86, seaY - 44, x + w, seaY - 16);
  ctx.lineTo(x + w, seaY + 1);
  ctx.closePath();
  ctx.fill();

  // Soft horizon mist
  const miniHorMist = ctx.createLinearGradient(0, seaY - 36, 0, seaY + 2);
  miniHorMist.addColorStop(0, 'rgba(255, 224, 168, 0)');
  miniHorMist.addColorStop(1, isWin ? 'rgba(255, 226, 168, 0.34)' : 'rgba(176, 114, 132, 0.18)');
  ctx.fillStyle = miniHorMist;
  ctx.fillRect(x, seaY - 36, w, 38);

  // 5. Same sea horizon (warm twilight plum-slate on win, stormy plum on loss)
  const seaH = y + h - seaY;
  const seaGrad = ctx.createLinearGradient(0, seaY, 0, y + h);
  if (isWin) {
    seaGrad.addColorStop(0.0, '#3a3c4b');
    seaGrad.addColorStop(0.45, '#202433');
    seaGrad.addColorStop(1.0, '#111420');
  } else {
    seaGrad.addColorStop(0.0, '#2a2234');
    seaGrad.addColorStop(0.45, '#191525');
    seaGrad.addColorStop(1.0, '#0f0c18');
  }
  ctx.fillStyle = seaGrad;
  ctx.fillRect(x, seaY, w, seaH);

  // Warm sun-glitter reflection pool + shimmering horizontal sparkle lines on BOTH sides
  const poolG = ctx.createRadialGradient(sunX, seaY + 6, 8, sunX, seaY + seaH * 0.45, compact ? 150 : 210);
  if (isWin) {
    poolG.addColorStop(0.0, 'rgba(255, 224, 154, 0.28)');
    poolG.addColorStop(0.50, 'rgba(246, 184, 114, 0.12)');
    poolG.addColorStop(1.0, 'rgba(240, 168, 102, 0)');
  } else {
    poolG.addColorStop(0.0, 'rgba(226, 174, 184, 0.22)');
    poolG.addColorStop(0.50, 'rgba(174, 118, 144, 0.10)');
    poolG.addColorStop(1.0, 'rgba(140, 92, 124, 0)');
  }
  ctx.fillStyle = poolG;
  ctx.fillRect(x, seaY, w, seaH);

  const glitterRows = 15;
  for (let i = 0; i < glitterRows; i++) {
    const f = i / (glitterRows - 1);
    const ry = seaY + 3 + Math.pow(f, 1.35) * (seaH - 16);
    const rw = (1 - f * 0.44) * (compact ? 60 : 84);
    const offset = Math.sin(i * 1.9 + (isWin ? 0.3 : 1.7)) * (6 + f * 10);
    const baseA = isWin ? 0.62 - f * 0.34 : 0.40 - f * 0.22;

    ctx.fillStyle = isWin
      ? `rgba(255, 242, 198, ${Math.max(0.08, baseA).toFixed(3)})`
      : `rgba(238, 198, 210, ${Math.max(0.06, baseA).toFixed(3)})`;
    ctx.fillRect(sunX - rw * 0.5 + offset, ry, rw, 1.4 + f * 0.6);

    // Gentle flanking horizontal sparkle ticks
    for (const side of [-1, 1]) {
      const sx = sunX + side * (26 + f * 72) * (0.45 + ((i * 5) % 3) * 0.25);
      const sw = (1 - f * 0.5) * (compact ? 18 : 26);
      ctx.fillStyle = isWin
        ? `rgba(255, 228, 168, ${(baseA * 0.55).toFixed(3)})`
        : `rgba(224, 180, 198, ${(baseA * 0.52).toFixed(3)})`;
      ctx.fillRect(sx - sw * 0.5, ry + 0.4, sw, 1.15);
    }
  }

  // Subtle horizontal wave glints across the broader sea width
  for (let s = 0; s < 8; s++) {
    const gx = x + w * (0.10 + ((s * 0.13) % 0.80));
    const gy = seaY + 6 + (s % 4) * 8;
    const gw = 16 + (s % 3) * 10;
    ctx.fillStyle = isWin ? 'rgba(255, 236, 192, 0.20)' : 'rgba(224, 194, 214, 0.16)';
    ctx.fillRect(gx - gw * 0.5, gy, gw, 1.1);
  }

  // 6. SAME foreground Monument Valley sandstone butte (two flat facets only) + lighthouse on flat cap!
  const islandScale = compact ? 0.92 : 1.15;
  const butteBaseL = x + w * 0.64;
  const butteBaseR = x + w + 18;
  const capCenter = x + w * 0.84;
  const capHalfW = 24 * islandScale;
  const capY = seaY - 60 * islandScale;

  // Island & lighthouse sea reflection hint on both sides
  const islRefl = ctx.createLinearGradient(0, seaY, 0, seaY + 42 * islandScale);
  islRefl.addColorStop(0, isWin ? 'rgba(16, 16, 28, 0.54)' : 'rgba(14, 10, 22, 0.58)');
  islRefl.addColorStop(1, 'rgba(16, 18, 28, 0)');
  ctx.fillStyle = islRefl;
  ctx.beginPath();
  ctx.moveTo(butteBaseL, seaY);
  ctx.lineTo(butteBaseR, seaY);
  ctx.lineTo(butteBaseR, seaY + 38 * islandScale);
  ctx.lineTo(butteBaseL + 10, seaY + 36 * islandScale);
  ctx.closePath();
  ctx.fill();

  for (let r = 0; r < 4; r++) {
    const ry = seaY + (6 + r * 6) * islandScale;
    const rw = (10 - r * 1.4) * islandScale;
    ctx.fillStyle =
      r % 2 === 1
        ? `rgba(216, 73, 38, ${(isWin ? 0.24 : 0.18) - r * 0.03})`
        : `rgba(255, 236, 198, ${(isWin ? 0.24 : 0.16) - r * 0.03})`;
    ctx.fillRect(capCenter - rw * 0.5, ry, rw, 1.4);
  }

  drawSandstoneButte(
    ctx,
    butteBaseL,
    butteBaseR,
    capCenter - capHalfW,
    capCenter + capHalfW,
    capY,
    seaY,
    islandScale,
    isWin
      ? { shadow: '#382640', ochre: '#d48f54', capRim: 'rgba(255, 228, 178, 0.72)' }
      : { shadow: '#20162c', ochre: '#6b424c', capRim: 'rgba(224, 176, 176, 0.42)' }
  );

  // Same lighthouse on flat cap + ONE soft warm cone dying before sun
  drawLighthouse(
    ctx,
    capCenter,
    capY + 1,
    54 * islandScale,
    isWin ? '#d84926' : '#a83a28',
    isWin ? 1.8 : 4.6,
    0,
    islandScale * 0.94,
    { sunX }
  );

  if (isWin) {
    drawPlane(ctx, x + w * 0.24, y + h * 0.63, { pitch: 0.05, gearDown: false, gliding: false, propPhase: 1.2, throttle: 0.6, shakeX: 0, shakeY: 0 }, compact ? 0.85 : 1.0, 2.0);
  } else {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const edge = x + w * 0.82;
    ctx.translate(edge, 0);
    traceStormSilhouette(ctx, 0, seaY, 4.6, 0, 0.8, 1.0, -edge - 10);
    const sg = ctx.createLinearGradient(-edge, 0, 30, 0);
    sg.addColorStop(0, 'rgba(14, 8, 26, 0.90)');
    sg.addColorStop(0.45, 'rgba(34, 18, 50, 0.82)');
    sg.addColorStop(0.78, 'rgba(62, 32, 68, 0.72)');
    sg.addColorStop(1, 'rgba(104, 54, 92, 0.60)'); // mountains keep a faint outline through the wall
    ctx.fillStyle = sg; ctx.fill();
    ctx.save(); ctx.clip();
    for (const st of [{ dx: -34, ph: 1.9, a: 0.85, fill: 'rgba(52, 26, 68, 0.40)' }, { dx: -72, ph: 3.4, a: 0.78, fill: 'rgba(24, 12, 42, 0.46)' }]) {
      traceStormSilhouette(ctx, 0, seaY, 4.6, st.dx, st.ph, st.a, -edge - 10);
      ctx.fillStyle = st.fill; ctx.fill();
    }
    // Lightning glow anchored inside the wall near its edge (local coords:
    // silhouette edge is x=0 after translate; using absolute edge here threw
    // the glow to the panel's top-left as an isolated purple spot).
    const lg2 = ctx.createRadialGradient(-70, seaY * 0.36, 6, -70, seaY * 0.36, 130);
    lg2.addColorStop(0, 'rgba(244, 196, 226, 0.30)');
    lg2.addColorStop(1, 'rgba(90, 44, 96, 0)');
    ctx.fillStyle = lg2; ctx.fillRect(-edge - 10, 0, edge + 50, seaY + 4);
    ctx.restore();
    // No extra outline stroke: the gradient edge alone defines the wall
    // (stroking the silhouette duplicated the inner strata contour lines).
    ctx.restore();
  }

  // 7. SAME thin ink archipelago route line across the postcard!
  const routeY = showButton ? y + h - 30 : seaY + (y + h - seaY) * 0.34;
  const rx0 = x + (compact ? 42 : 90);
  const rx1 = x + w - (compact ? 42 : 90);

  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = isWin ? 'rgba(255, 232, 186, 0.56)' : 'rgba(222, 186, 202, 0.38)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rx0, routeY);
  ctx.lineTo(rx1, routeY);
  ctx.stroke();
  ctx.setLineDash([]);

  // On loss, storm progress ink overtakes the route line
  if (!isWin) {
    ctx.strokeStyle = 'rgba(222, 114, 132, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(rx0, routeY);
    ctx.lineTo(rx0 + (rx1 - rx0) * 0.62, routeY);
    ctx.stroke();
  }

  for (let i = 0; i < 9; i++) {
    const ix = rx0 + (i / 8) * (rx1 - rx0);
    ctx.beginPath();
    ctx.arc(ix, routeY, isWin ? 3.2 : 2.6, 0, Math.PI * 2);
    if (isWin && i < 6) {
      ctx.fillStyle = '#f8d07c';
      ctx.fill();
    } else if (!isWin && i < 5) {
      ctx.fillStyle = '#a84c66';
      ctx.fill();
    } else {
      ctx.fillStyle = '#181424';
      ctx.fill();
      ctx.strokeStyle = isWin ? 'rgba(255, 234, 194, 0.72)' : 'rgba(218, 186, 202, 0.52)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function renderOutcomePanel(ctx, rect, outcome) {
  const { x, y, w, h } = rect;
  const isWin = outcome.kind === 'win';
  const compact = w < 700;
  const radius = compact ? 0 : 16;
  const cx = x + w * 0.5;

  ctx.save();
  if (radius > 0) {
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }

  // 1. SAME postcard frame, route, and lighthouse — ONLY sky temperature shifts!
  drawPostcardMiniScene(ctx, x, y, w, h, isWin, outcome.showButton !== false);

  // Subtle postcard inner cream mat hairline border
  ctx.strokeStyle = isWin ? 'rgba(255, 236, 198, 0.34)' : 'rgba(232, 196, 208, 0.28)';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, x + 14, y + 14, w - 28, h - 28, compact ? 6 : 10);
  ctx.stroke();

  // Subtle top airmail header ink
  ctx.font = `600 10.5px ${FONT_UI}`;
  ctx.fillStyle = isWin ? 'rgba(255, 238, 204, 0.74)' : 'rgba(234, 202, 212, 0.68)';
  ctx.textBaseline = 'middle';
  const headerText = isWin
    ? (compact ? 'STORMPOST · ROUTE COMPLETE' : 'STORMPOST ARCHIPELAGO AIRMAIL · ROUTE COMPLETE')
    : (compact ? `STORMPOST · ${outcome.badge || 'DISPATCH LOST'}` : `STORMPOST ARCHIPELAGO AIRMAIL · ${outcome.badge || 'DISPATCH LOST'}`);
  drawTrackedText(ctx, headerText, cx, y + 42, 2.2, 'center');

  // Stamp geometry & ink (drawn LAST so no clouds or rain ever cross border/text)
  const stampW = compact ? 410 : 490;
  const stampH = compact ? 156 : 168;
  const stampY = y + (compact ? 202 : 178); // v8: +50px, less top-heavy
  const stampInk = isWin ? '#fdf0d2' : '#e4522d';
  const stampSubtle = isWin ? 'rgba(253, 240, 210, 0.58)' : 'rgba(228, 82, 45, 0.64)';

  // Quiet subtitle line under stamp
  if (outcome.subtitle) {
    ctx.font = `500 14px ${FONT_SERIF}`;
    ctx.textBaseline = 'middle';
    drawTrackedTextHalo(
      ctx,
      outcome.subtitle,
      cx,
      stampY + stampH + 34,
      0,
      'center',
      isWin ? 'rgba(255, 246, 224, 0.95)' : 'rgba(244, 220, 230, 0.92)',
      'rgba(18, 10, 26, 0.78)',
      3.4
    );
  }

  // 3. ONE clean larger stats ink line directly on the postcard (crisp spacing + dark plum halo)
  const statsLine = `${formatTime(outcome.elapsed)}  ·  ${outcome.rings} RINGS  ·  ${Math.max(0, Math.round(outcome.fuel))}% FUEL  ·  ${Math.round(outcome.score)} PTS`;
  const statsY = stampY + stampH + (outcome.subtitle ? 66 : 40);
  ctx.font = `700 15.5px ${FONT_UI}`;
  ctx.textBaseline = 'middle';
  drawTrackedTextHalo(
    ctx,
    statsLine,
    cx,
    statsY,
    1.6,
    'center',
    isWin ? '#fff6de' : '#f6dce6',
    'rgba(16, 9, 24, 0.88)',
    4.2
  );

  // 4. Action pill button (full end screen) or quiet ink restart line (aligned identically both sides)
  if (outcome.showButton !== false) {
    const bw = compact ? 280 : END_RESTART_BTN.w;
    const bh = compact ? 54 : END_RESTART_BTN.h;
    const bx = cx - bw / 2;
    const by = compact ? y + h - 90 : END_RESTART_BTN.y;

    const btnGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    if (isWin) {
      btnGrad.addColorStop(0, '#e05532');
      btnGrad.addColorStop(0.55, '#d84926');
      btnGrad.addColorStop(1, '#a83016');
    } else {
      btnGrad.addColorStop(0, '#dc5a38');
      btnGrad.addColorStop(1, '#a83016');
    }
    ctx.fillStyle = btnGrad;
    roundRectPath(ctx, bx, by, bw, bh, bh / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 242, 214, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.font = `700 ${compact ? 18 : 21}px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#fffaf0';
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, 'FLY AGAIN  [R / ENTER]', cx, by + bh / 2 + 1, 2.6, 'center');
  } else {
    ctx.font = `700 13px ${FONT_UI}`;
    const rw = measureTrackedText(ctx, 'PRESS R OR ENTER TO RESTART', 2.4);
    ctx.fillStyle = 'rgba(16, 9, 24, 0.62)';
    roundRectPath(ctx, cx - rw / 2 - 14, y + h - 58, rw + 28, 30, 15); ctx.fill();
    ctx.fillStyle = '#fff6de';
    ctx.textBaseline = 'middle';
    drawTrackedText(ctx, 'PRESS R OR ENTER TO RESTART', cx, y + h - 42, 2.4, 'center');
  }
  if (isWin) {
    const stars = outcome.score >= 6000 ? 3 : outcome.score >= 4500 ? 2 : 1;
    const best = Math.max(outcome.best || 0, Math.round(outcome.score));
    const sy2 = statsY + 34;
    ctx.fillStyle = 'rgba(24, 14, 34, 0.45)';
    roundRectPath(ctx, cx - 60, sy2 - 15, 120, 30, 15); ctx.fill();
    for (let i = 0; i < 3; i++) {
      drawFourPointStar(ctx, cx - 32 + i * 32, sy2, 11, i < stars ? '#f6cb72' : 'rgba(255,240,214,0.25)');
    }
    ctx.font = `700 14px ${FONT_UI}`; ctx.textBaseline = 'middle';
    drawTrackedTextHalo(ctx, `BEST ${best} PTS`, cx, statsY + 64, 1.6, 'center', '#fff6de');
  }

  // 5. INK-LIKE VINTAGE POSTAL STAMP DRAWN LAST with lighter translucent backing so sky glows through,
  // crisp unbroken double border, corner ink registration ticks, tilt kept
  ctx.save();
  ctx.translate(cx, stampY + stampH * 0.5);
  ctx.rotate(-0.042);

  // Lighter translucent warm plum veil strictly inside the stamp so sky temperature shows through
  const backGrad = ctx.createLinearGradient(0, -stampH * 0.5, 0, stampH * 0.5);
  if (isWin) {
    backGrad.addColorStop(0.0, 'rgba(38, 22, 46, 0.44)');
    backGrad.addColorStop(0.55, 'rgba(56, 30, 52, 0.42)');
    backGrad.addColorStop(1.0, 'rgba(72, 38, 54, 0.38)');
  } else {
    backGrad.addColorStop(0.0, 'rgba(20, 12, 32, 0.50)');
    backGrad.addColorStop(0.55, 'rgba(30, 18, 42, 0.48)');
    backGrad.addColorStop(1.0, 'rgba(40, 22, 48, 0.44)');
  }
  ctx.fillStyle = backGrad;
  roundRectPath(ctx, -stampW * 0.5, -stampH * 0.5, stampW, stampH, 7);
  ctx.fill();

  // Crisp ink-like double-rule vintage postal stamp border
  ctx.strokeStyle = stampInk;
  ctx.lineWidth = 3.0;
  roundRectPath(ctx, -stampW * 0.5, -stampH * 0.5, stampW, stampH, 7);
  ctx.stroke();

  ctx.strokeStyle = isWin ? 'rgba(253, 240, 210, 0.72)' : 'rgba(228, 82, 45, 0.76)';
  ctx.lineWidth = 1.25;
  roundRectPath(ctx, -stampW * 0.5 + 7.5, -stampH * 0.5 + 7.5, stampW - 15, stampH - 15, 3.5);
  ctx.stroke();

  // Subtle postal ink corner diamond dots inside the double border
  ctx.fillStyle = stampSubtle;
  const dotOffX = stampW * 0.5 - 16;
  const dotOffY = stampH * 0.5 - 16;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sx * dotOffX, sy * dotOffY, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Primary bold stamp word: DELIVERED (cream ink) or LOST (vermillion ink) with subtle ink shadow
  const mainWord = isWin ? 'DELIVERED' : 'LOST';
  ctx.font = `700 ${compact ? 54 : 62}px ${FONT_DISPLAY}`;
  ctx.textBaseline = 'middle';
  // Same letter-spacing and font size for DELIVERED and LOST: equal stamp weight.
  const wordTracking = 6;
  ctx.fillStyle = 'rgba(14, 8, 22, 0.36)';
  drawTrackedText(ctx, mainWord, 1.5, -16.5, wordTracking, 'center');
  ctx.fillStyle = stampInk;
  drawTrackedText(ctx, mainWord, 0, -18, wordTracking, 'center');

  // Hairline rule inside stamp
  ctx.strokeStyle = stampSubtle;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-stampW * 0.36, 16);
  ctx.lineTo(stampW * 0.36, 16);
  ctx.stroke();

  // Secondary stamp line (6/6 or THE WALL GOT YOU)
  const subStamp = isWin
    ? '6 / 6  MAIL CRATES'
    : `${outcome.headlineTop || 'THE WALL'} ${outcome.headlineBot || 'GOT YOU'}`;
  ctx.font = `700 ${compact ? 18 : 20}px ${FONT_UI}`;
  ctx.fillStyle = 'rgba(14, 8, 22, 0.34)';
  drawTrackedText(ctx, subStamp, 1, 43, 3.0, 'center');
  ctx.fillStyle = stampInk;
  drawTrackedText(ctx, subStamp, 0, 42, 3.0, 'center');

  ctx.restore();

  ctx.restore();
}

export function renderEndScreen(ctx, state, world) {
  renderFlightScene(ctx, state, world, { mode: 'play' });
  ctx.fillStyle = 'rgba(14, 9, 20, 0.56)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const isWin = state.status === 'win';
  const isStorm = state.lossReason === 'storm';

  renderOutcomePanel(
    ctx,
    { x: 110, y: 36, w: WIDTH - 220, h: HEIGHT - 72 },
    {
      kind: isWin ? 'win' : 'loss',
      badge: isStorm ? 'CAUGHT BY THE STORM' : 'AIRFRAME LOST',
      headlineTop: isStorm ? 'THE WALL' : (state.crashDetail === 'DITCHED IN THE SEA' ? 'DOWN IN' : 'HARD'),
      headlineBot: isStorm ? 'GOT YOU' : (state.crashDetail === 'DITCHED IN THE SEA' ? 'THE SEA' : 'IMPACT'),
      subtitle: isWin || isStorm ? null : state.crashDetail || 'Touchdown too fast - try a gentler approach.',
      elapsed: state.elapsed,
      rings: state.ringsCollected,
      fuel: state.plane.fuel,
      score: state.score,
      showButton: true,
    }
  );
}

export function renderWinLossShowcase(ctx, winStats, lossStats) {
  renderOutcomePanel(
    ctx,
    { x: 0, y: 0, w: WIDTH / 2, h: HEIGHT },
    {
      kind: 'win',
      subtitle: null,
      elapsed: winStats.elapsed,
      rings: winStats.rings,
      fuel: winStats.fuel,
      score: winStats.score,
      showButton: false,
    }
  );
  renderOutcomePanel(
    ctx,
    { x: WIDTH / 2, y: 0, w: WIDTH / 2, h: HEIGHT },
    {
      kind: 'loss',
      badge: 'CAUGHT BY THE STORM',
      headlineTop: 'THE WALL',
      headlineBot: 'GOT YOU',
      subtitle: null,
      elapsed: lossStats.elapsed,
      rings: lossStats.rings,
      fuel: lossStats.fuel,
      score: lossStats.score,
      showButton: false,
    }
  );

  // Clean postcard gutter hairline between the two frames
  ctx.save();
  ctx.fillStyle = '#140e1c';
  ctx.fillRect(WIDTH / 2 - 3, 0, 6, HEIGHT);
  ctx.fillStyle = 'rgba(255, 232, 192, 0.45)';
  ctx.fillRect(WIDTH / 2 - 0.5, 0, 1, HEIGHT);
  ctx.restore();

  // Consistent warm postcard vignette & paper grain across all frames
  drawAtmosphericFinish(ctx);
}
