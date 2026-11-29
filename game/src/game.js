// Flop Lab: the sandbox itself. It owns the arena walls, the toys and what
// they do — spawning, dragging and flinging, painting streams of balls,
// planks laid by dragging, bombs with burning fuses, balloons that fall the
// wrong way, and the one-click scenes (tower, dominoes, pyramid, bridge,
// ball rain). The physics lives in engine.js; this file is the play.

import { createEngine, makeBox, makeCircle } from './engine.js';
import { pick, range } from './rng.js';

export const GRAVITY_MODES = {
  down: { x: 0, y: 1500, label: 'Down', blurb: 'ordinary gravity' },
  low: { x: 0, y: 430, label: 'Low', blurb: 'moon gravity' },
  zero: { x: 0, y: 0, label: 'Zero', blurb: 'no gravity' },
  up: { x: 0, y: -1500, label: 'Up', blurb: 'gravity reversed' },
};

export const MAX_BODIES = 260;

const BALL_HUES = [8, 28, 48, 96, 152, 196, 232, 268, 318];
const CRATE_HUES = [28, 36, 24, 42];
const GROUND = 24; // px of floor strip at the bottom of the arena

export function createSandbox({ width, height, rng, audio, onHud }) {
  const engine = createEngine();
  const particles = [];
  let tool = 'ball';
  let gravityMode = 'down';
  let paused = false;
  let shake = 0;
  let spawnedTotal = 0;

  // Pointer state for the drag tools and the grab hand.
  let downAt = null;      // {x, y} where the current press began
  let lastPaint = null;   // last point a paint tool spawned at
  let preview = null;     // {x1, y1, x2, y2} plank/beam being aimed
  let grabbed = null;     // {body, dx, dy, px, py, vx, vy}

  const arena = [];
  function buildArena() {
    for (const body of arena) engine.remove(body);
    arena.length = 0;
    const wall = { fixed: true, kind: 'wall', friction: 0.7, restitution: 0.2 };
    arena.push(engine.add(makeBox(width / 2, height - GROUND + 34, width + 400, 68, wall)));
    arena.push(engine.add(makeBox(width / 2, -34, width + 400, 68, wall)));
    arena.push(engine.add(makeBox(-34, height / 2, 68, height + 400, wall)));
    arena.push(engine.add(makeBox(width + 34, height / 2, 68, height + 400, wall)));
  }
  buildArena();

  const groundY = () => height - GROUND;

  function hud() {
    if (onHud) onHud({ count: engine.bodies.length - arena.length, gravity: gravityMode, paused });
  }

  function trim() {
    // Over the cap, the oldest ordinary toy quietly leaves to make room.
    let dynamics = engine.bodies.filter((b) => !b.fixed);
    while (dynamics.length > MAX_BODIES) {
      const victim = dynamics.find((b) => b.kind !== 'bomb') ?? dynamics[0];
      engine.remove(victim);
      dynamics = engine.bodies.filter((b) => !b.fixed);
    }
  }

  // ------------------------------------------------------------- spawning

  function addBody(body) {
    engine.add(body);
    spawnedTotal += 1;
    trim();
    hud();
    return body;
  }

  function spawnBall(x, y, options = {}) {
    const r = options.r ?? range(rng, 13, 21);
    return addBody(makeCircle(x, y, r, {
      kind: 'ball',
      hue: options.hue ?? pick(rng, BALL_HUES),
      restitution: 0.55,
      friction: 0.3,
      vx: options.vx ?? 0,
      vy: options.vy ?? 0,
      va: options.va ?? 0,
    }));
  }

  function spawnCrate(x, y, options = {}) {
    const s = options.size ?? 44;
    return addBody(makeBox(x, y, s, s, {
      kind: 'crate',
      hue: options.hue ?? pick(rng, CRATE_HUES),
      angle: options.angle ?? 0,
      restitution: 0.12,
      friction: 0.6,
      vx: options.vx ?? 0,
      vy: options.vy ?? 0,
    }));
  }

  function spawnPlank(x, y, angle, length, options = {}) {
    return addBody(makeBox(x, y, length, 14, {
      kind: 'plank',
      hue: options.hue ?? 33,
      angle,
      restitution: 0.15,
      friction: 0.55,
      vx: options.vx ?? 0,
      vy: options.vy ?? 0,
    }));
  }

  function spawnBeam(x, y, angle, length) {
    return addBody(makeBox(x, y, length, 16, {
      kind: 'beam',
      hue: 210,
      angle,
      fixed: true,
      restitution: 0.2,
      friction: 0.7,
    }));
  }

  function spawnBalloon(x, y, options = {}) {
    const body = makeCircle(x, y, options.r ?? 17, {
      kind: 'balloon',
      hue: options.hue ?? pick(rng, BALL_HUES),
      restitution: 0.4,
      friction: 0.2,
      gravityScale: -0.62, // balloons fall the wrong way
      density: 0.35,
      vx: options.vx ?? 0,
      vy: options.vy ?? 0,
    });
    return addBody(body);
  }

  function spawnBomb(x, y) {
    const body = makeCircle(x, y, 16, {
      kind: 'bomb',
      hue: 0,
      restitution: 0.3,
      friction: 0.5,
      density: 1.6,
    });
    body.fuse = 1.5;
    return addBody(body);
  }

  function puff(x, y, hue, n = 7) {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const sp = range(rng, 20, 110);
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: range(rng, 0.3, 0.6),
        maxLife: 0.6,
        size: range(rng, 2, 4.5),
        hue,
        grav: 0.25,
      });
    }
  }

  function explode(bomb) {
    const { x, y } = bomb;
    engine.remove(bomb);
    const R = 205;
    for (const body of engine.bodies) {
      if (body.fixed) continue;
      const dx = body.x - x;
      const dy = body.y - y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > R + 30) continue;
      const fall = Math.max(0, 1 - dist / R);
      const scale = Math.min(1.15, Math.max(0.3, 9 * body.invMass));
      const push = fall * 1350 * scale;
      body.vx += (dx / dist) * push;
      body.vy += (dy / dist) * push - fall * 190;
      body.va += range(rng, -5, 5) * fall;
      if (body.kind === 'bomb' && body !== bomb && body.fuse > 0.12) body.fuse = 0.12;
    }
    for (let i = 0; i < 30; i++) {
      const a = rng() * Math.PI * 2;
      const sp = range(rng, 60, 430);
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: range(rng, 0.35, 0.8),
        maxLife: 0.8,
        size: range(rng, 2.5, 6),
        hue: pick(rng, [18, 32, 45, 0]),
        grav: 0.7,
      });
    }
    shake = Math.min(16, shake + 11);
    if (audio) audio.boom();
    hud();
  }

  function detonateAll() {
    const bombs = engine.bodies.filter((b) => b.kind === 'bomb');
    for (const bomb of bombs) explode(bomb);
  }

  // -------------------------------------------------------------- scenes

  function clearToys() {
    for (const body of [...engine.bodies]) {
      if (!body.fixed) engine.remove(body);
    }
    particles.length = 0;
    grabbed = null;
    hud();
  }

  function sceneTower() {
    clearToys();
    const cx = width * 0.5;
    const gy = groundY();
    for (let i = 0; i < 5; i++) {
      spawnCrate(cx + (i % 2 === 0 ? -8 : 8), gy - 22 - i * 44.5, { hue: 32 });
    }
    spawnPlank(cx, gy - 5 * 44.5 - 8, 0, 150);
    spawnCrate(cx - 24, gy - 5 * 44.5 - 37, { size: 36, hue: 28 });
    spawnCrate(cx + 24, gy - 5 * 44.5 - 37, { size: 36, hue: 40 });
    spawnBall(cx, gy - 5 * 44.5 - 86, { r: 17, hue: 318 });
    spawnBall(cx - 150, gy - 18, { r: 15, hue: 196 });
    spawnBall(cx + 165, gy - 18, { r: 15, hue: 96 });
  }

  function scenePyramid() {
    clearToys();
    const cx = width * 0.5;
    const gy = groundY();
    const s = 45;
    for (let row = 0; row < 5; row++) {
      const n = 5 - row;
      for (let i = 0; i < n; i++) {
        spawnCrate(cx + (i - (n - 1) / 2) * (s + 2), gy - s / 2 - row * (s + 1.5), { size: s });
      }
    }
    spawnBall(cx, gy - 5 * (s + 1.5) - 16, { r: 16, hue: 8 });
  }

  function sceneDominoes() {
    clearToys();
    const gy = groundY();
    const x0 = width * 0.16;
    spawnBeam(x0 - 58, gy - 96, 0, 92);
    for (let i = 0; i < 9; i++) {
      const plank = spawnPlank(x0 + i * 56, gy - 37, 0, 74);
      // Dominoes stand tall: rotate the plank upright.
      plank.angle = Math.PI / 2;
      plank.y = gy - 37;
    }
    spawnBall(x0 - 58, gy - 128, { r: 15, hue: 232, vx: 40 });
    spawnBall(x0 + 8 * 56 + 66, gy - 18, { r: 16, hue: 48 });
  }

  function sceneBridge() {
    clearToys();
    const gy = groundY();
    const x1 = width * 0.3;
    const x2 = width * 0.7;
    const pillarH = 168;
    for (const px of [x1, x2]) {
      const pillar = makeBox(px, gy - pillarH / 2, 28, pillarH, {
        kind: 'beam', hue: 210, fixed: true, friction: 0.8, restitution: 0.1,
      });
      engine.add(pillar);
    }
    const deckY = gy - pillarH - 7;
    const span = x2 - x1;
    // One long deck plank resting on both pillars — two planks meeting
    // mid-span scissor under a load, a single span carries it.
    spawnPlank(x1 + span * 0.5, deckY, 0, span + 130);
    spawnCrate(x1 + span * 0.34, deckY - 29, { size: 44 });
    spawnCrate(x1 + span * 0.66, deckY - 29, { size: 44 });
    spawnCrate(x1 + span * 0.5, deckY - 73, { size: 40 });
    spawnBall(x1 - 90, gy - 16, { r: 16, hue: 152 });
    spawnBall(x2 + 96, deckY - 16, { r: 14, hue: 268 });
    hud();
  }

  function sceneRain() {
    for (let i = 0; i < 42; i++) {
      const x = range(rng, 30, width - 30);
      const y = range(rng, -320, -20);
      if (rng() < 0.22) spawnBalloon(x, y + 500, { vy: range(rng, -40, 0) });
      else spawnBall(x, y, { vy: range(rng, 0, 120) });
    }
  }

  // -------------------------------------------------------------- pointer

  function bodyAt(x, y) {
    const bodies = engine.bodies;
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      if (b.fixed) continue;
      if (b.shape === 'circle') {
        if (Math.hypot(x - b.x, y - b.y) <= b.r + 3) return b;
      } else {
        const cos = Math.cos(-b.angle);
        const sin = Math.sin(-b.angle);
        const dx = x - b.x;
        const dy = y - b.y;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        if (Math.abs(lx) <= b.hw + 3 && Math.abs(ly) <= b.hh + 3) return b;
      }
    }
    return null;
  }

  function pointerDown(x, y) {
    if (audio) audio.wake();
    downAt = { x, y };
    lastPaint = { x, y };
    if (tool === 'grab') {
      const body = bodyAt(x, y);
      if (body) grabbed = { body, dx: body.x - x, dy: body.y - y, px: x, py: y, vx: 0, vy: 0 };
    } else if (tool === 'erase') {
      const body = bodyAt(x, y);
      if (body) { engine.remove(body); puff(x, y, 0, 5); hud(); }
    } else if (tool === 'plank' || tool === 'beam') {
      preview = { x1: x, y1: y, x2: x, y2: y };
    } else if (tool === 'ball') { spawnBall(x, y); if (audio) audio.pop(); }
    else if (tool === 'crate') { spawnCrate(x, y); if (audio) audio.pop(); }
    else if (tool === 'balloon') { spawnBalloon(x, y); if (audio) audio.pop(); }
    else if (tool === 'bomb') { spawnBomb(x, y); if (audio) audio.pop(); }
  }

  function pointerMove(x, y) {
    if (!downAt) return;
    if (grabbed) {
      grabbed.vx = x - grabbed.px;
      grabbed.vy = y - grabbed.py;
      grabbed.px = x;
      grabbed.py = y;
    }
    if (preview) {
      preview.x2 = x;
      preview.y2 = y;
    }
    if (tool === 'erase' && downAt) {
      const body = bodyAt(x, y);
      if (body) { engine.remove(body); hud(); }
    }
    if ((tool === 'ball' || tool === 'crate') && lastPaint) {
      if (Math.hypot(x - lastPaint.x, y - lastPaint.y) > 36) {
        if (tool === 'ball') spawnBall(x, y);
        else spawnCrate(x, y);
        lastPaint = { x, y };
      }
    }
  }

  function pointerUp(x, y) {
    if (preview) {
      const { x1, y1 } = preview;
      const len = Math.hypot(x - x1, y - y1);
      if (len >= 34) {
        const angle = Math.atan2(y - y1, x - x1);
        const cx = (x1 + x) / 2;
        const cy = (y1 + y) / 2;
        const clamped = Math.min(280, len);
        if (tool === 'plank') spawnPlank(cx, cy, angle, clamped);
        else spawnBeam(cx, cy, angle, clamped);
        if (audio) audio.pop();
      }
      preview = null;
    }
    if (grabbed) {
      // The hand lets go: the toy keeps the speed the hand had.
      grabbed.body.vx += grabbed.vx * 9;
      grabbed.body.vy += grabbed.vy * 9;
      grabbed = null;
    }
    downAt = null;
    lastPaint = null;
  }

  // ---------------------------------------------------------------- step

  function step(dt) {
    if (!paused) {
      // Bombs burn down and go off.
      for (const body of [...engine.bodies]) {
        if (body.kind === 'bomb') {
          body.fuse -= dt;
          if (body.fuse <= 0) explode(body);
        }
      }
      // The grab hand steers its toy hard toward the pointer.
      if (grabbed) {
        const b = grabbed.body;
        if (!engine.bodies.includes(b)) grabbed = null;
        else {
          const tx = grabbed.px + grabbed.dx;
          const ty = grabbed.py + grabbed.dy;
          b.vx = Math.max(-1400, Math.min(1400, (tx - b.x) * 13));
          b.vy = Math.max(-1400, Math.min(1400, (ty - b.y) * 13));
          b.va *= 0.8;
        }
      }
      engine.step(dt);
    }
    // Particles drift on even while paused, so a frozen blast still sparkles.
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 900 * p.grav * dt;
      p.vx *= 0.99;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    shake *= Math.pow(0.0015, dt); // fast decay
    if (shake < 0.05) shake = 0;
  }

  return {
    engine,
    particles,
    get preview() { return preview; },
    get grabbedBody() { return grabbed ? grabbed.body : null; },
    get shake() { return shake; },
    get paused() { return paused; },
    get tool() { return tool; },
    get gravityMode() { return gravityMode; },
    get spawnedTotal() { return spawnedTotal; },
    groundY,
    setTool(next) { tool = next; preview = null; },
    setGravity(mode) {
      gravityMode = mode;
      const g = GRAVITY_MODES[mode];
      engine.gravity.x = g.x;
      engine.gravity.y = g.y;
      hud();
    },
    setPaused(value) { paused = value; hud(); },
    togglePaused() { paused = !paused; hud(); return paused; },
    resize(newWidth, newHeight) {
      width = newWidth;
      height = newHeight;
      buildArena();
      for (const body of engine.bodies) {
        if (body.fixed) continue;
        body.x = Math.max(14, Math.min(width - 14, body.x));
        body.y = Math.max(14, Math.min(height - 14, body.y));
      }
    },
    spawnBall, spawnCrate, spawnPlank, spawnBeam, spawnBalloon, spawnBomb,
    explode, detonateAll, clearToys,
    sceneTower, scenePyramid, sceneDominoes, sceneBridge, sceneRain,
    pointerDown, pointerMove, pointerUp,
    step,
    hud,
  };
}
