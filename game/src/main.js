// Flop Lab's boot and wiring: size the canvas, build the sandbox, connect
// the tool bench (buttons and keys) and the pointer, and run the one loop
// in fixed 1/60 steps so play and physics agree at any refresh rate.
//
// ?seed=N fixes the random stream. ?shot=cover|collapse|gravity|build
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for the screenshotter.

import { createRng } from './rng.js';
import { createAudio } from './audio.js';
import { createSandbox, GRAVITY_MODES } from './game.js';
import { createRenderer } from './render.js';
import { stageShot, STEP } from './shots.js';

const MAX_FRAME = 0.25; // a longer stall (hidden tab) is dropped, not replayed

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const stage = document.getElementById('stage');
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const hint = document.getElementById('hint');
const hudCount = document.getElementById('hudCount');
const hudGravity = document.getElementById('hudGravity');

const rng = createRng(seed);
const audio = createAudio();
const renderer = createRenderer(canvas);
const ctx = canvas.getContext('2d');

let viewW = 800;
let viewH = 600;

function fitCanvas() {
  const rect = stage.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = Math.max(320, Math.floor(rect.width));
  viewH = Math.max(320, Math.floor(rect.height));
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();

const sandbox = createSandbox({
  width: viewW,
  height: viewH,
  rng,
  audio,
  onHud: ({ count, gravity }) => {
    hudCount.textContent = String(count);
    hudGravity.textContent = GRAVITY_MODES[gravity].label;
    for (const btn of document.querySelectorAll('[data-gravity]')) {
      btn.classList.toggle('on', btn.dataset.gravity === gravity);
    }
  },
});

function announce(message) {
  status.textContent = message;
}

function view(showTitle) {
  return {
    width: viewW,
    height: viewH,
    gravityMode: sandbox.gravityMode,
    paused: sandbox.paused,
    showTitle,
  };
}

// ------------------------------------------------------------ screenshot

if (shot) {
  const scene = stageShot(shot, sandbox, rng, viewW, viewH);
  let painted = 0;
  const paint = () => {
    renderer.draw(sandbox, view(scene.showTitle));
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  runLive();
}

// ------------------------------------------------------------------ live

function runLive() {
  let started = false; // the title card shows until the first poke
  let accumulator = 0;
  let last = performance.now();

  const HINTS = {
    ball: 'Click to drop a ball — drag to paint a stream of them.',
    crate: 'Click to drop a crate — drag to paint more. Crates stack.',
    plank: 'Drag in the world to aim a wooden plank, let go to lay it.',
    beam: 'Drag to place a fixed steel beam. Beams never fall: build ramps and roofs.',
    balloon: 'Click to let a balloon loose. It falls the wrong way — try flipping gravity.',
    bomb: 'Click to plant a bomb. It goes off when its fuse ring runs out — or press Detonate.',
    grab: 'Grab any toy and drag it around. Let go mid-swing to fling it.',
    erase: 'Click a toy to remove it. Drag to sweep.',
  };

  function markToolButtons() {
    for (const btn of document.querySelectorAll('[data-tool]')) {
      btn.classList.toggle('on', btn.dataset.tool === sandbox.tool);
    }
    hint.textContent = HINTS[sandbox.tool];
  }

  function setTool(tool) {
    sandbox.setTool(tool);
    markToolButtons();
    announce(`Tool: ${tool}.`);
  }

  for (const btn of document.querySelectorAll('[data-tool]')) {
    btn.addEventListener('click', () => { audio.wake(); audio.click(); setTool(btn.dataset.tool); });
  }
  for (const btn of document.querySelectorAll('[data-gravity]')) {
    btn.addEventListener('click', () => {
      audio.wake();
      audio.click();
      sandbox.setGravity(btn.dataset.gravity);
      announce(`Gravity ${GRAVITY_MODES[btn.dataset.gravity].label}: ${GRAVITY_MODES[btn.dataset.gravity].blurb}.`);
    });
  }
  const SCENES = {
    tower: () => sandbox.sceneTower(),
    dominoes: () => sandbox.sceneDominoes(),
    pyramid: () => sandbox.scenePyramid(),
    bridge: () => sandbox.sceneBridge(),
    rain: () => sandbox.sceneRain(),
  };
  for (const btn of document.querySelectorAll('[data-scene]')) {
    btn.addEventListener('click', () => {
      audio.wake();
      audio.click();
      started = true;
      SCENES[btn.dataset.scene]();
      announce(`Scene: ${btn.dataset.scene}.`);
    });
  }
  const pauseBtn = document.getElementById('pauseBtn');
  function togglePause() {
    const paused = sandbox.togglePaused();
    pauseBtn.textContent = paused ? 'Resume (Space)' : 'Pause (Space)';
    announce(paused ? 'Paused.' : 'Playing.');
  }
  pauseBtn.addEventListener('click', () => { audio.wake(); togglePause(); });
  document.getElementById('boomBtn').addEventListener('click', () => { audio.wake(); started = true; sandbox.detonateAll(); });
  document.getElementById('clearBtn').addEventListener('click', () => { audio.wake(); audio.click(); sandbox.clearToys(); announce('Cleared.'); });
  const soundBtn = document.getElementById('soundBtn');
  soundBtn.addEventListener('click', () => {
    audio.wake();
    const muted = audio.toggleMute();
    soundBtn.textContent = muted ? 'Sound: off' : 'Sound: on';
  });

  // Pointer: canvas coordinates are CSS pixels, which is the physics space.
  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  canvas.addEventListener('pointerdown', (event) => {
    started = true;
    canvas.setPointerCapture(event.pointerId);
    const p = toWorld(event);
    sandbox.pointerDown(p.x, p.y);
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toWorld(event);
    sandbox.pointerMove(p.x, p.y);
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toWorld(event);
    sandbox.pointerUp(p.x, p.y);
  });
  canvas.addEventListener('pointercancel', () => sandbox.pointerUp(0, 0));

  const TOOL_KEYS = { b: 'ball', c: 'crate', p: 'plank', f: 'beam', n: 'balloon', x: 'bomb', g: 'grab', e: 'erase' };
  const GRAVITY_KEYS = { 1: 'down', 2: 'low', 3: 'zero', 4: 'up' };
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ') {
      event.preventDefault();
      togglePause();
    } else if (TOOL_KEYS[key]) setTool(TOOL_KEYS[key]);
    else if (GRAVITY_KEYS[key]) {
      sandbox.setGravity(GRAVITY_KEYS[key]);
      announce(`Gravity ${GRAVITY_MODES[GRAVITY_KEYS[key]].label}.`);
    } else if (key === 'd') sandbox.detonateAll();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !sandbox.paused) togglePause();
  });

  new ResizeObserver(() => {
    fitCanvas();
    sandbox.resize(viewW, viewH);
  }).observe(stage);

  // A welcoming tower stands ready before the first click.
  sandbox.sceneTower();
  sandbox.hud();
  markToolButtons();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    while (accumulator >= STEP) {
      sandbox.step(STEP);
      accumulator -= STEP;
    }
    renderer.draw(sandbox, view(!started));
  }
  announce('Flop Lab. Pick a tool and click the world to play.');
  requestAnimationFrame(frame);
}
