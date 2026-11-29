// The screenshot scenes behind ?shot=cover|collapse|gravity|build. Each one
// builds a real scene with the sandbox's own tools and plays the real
// physics forward a fixed number of fixed steps, so the frame is an honest
// moment of play and the same seed always lands on the same frame:
//   cover    — the title card over a fresh tower with balls still bouncing
//   collapse — a bomb has just gone off at the tower's foot: debris mid-air
//   gravity  — gravity flipped up: toys pile on the ceiling, balloons sink
//   build    — the finished bridge, and a ball caught mid-flight above it

import { range } from './rng.js';

export const STEP = 1 / 60;

function runSteps(sandbox, steps) {
  for (let i = 0; i < steps; i++) sandbox.step(STEP);
}

export function stageShot(name, sandbox, rng, width, height) {
  sandbox.setPaused(false);
  sandbox.setGravity('down');
  switch (name) {
    case 'collapse': return shotCollapse(sandbox, width, height);
    case 'gravity': return shotGravity(sandbox, rng, width, height);
    case 'build': return shotBuild(sandbox, width, height);
    case 'cover':
    default: return shotCover(sandbox, width, height);
  }
}

function shotCover(sandbox, width, height) {
  sandbox.sceneTower();
  const gy = sandbox.groundY();
  sandbox.spawnBall(width * 0.3, gy - 330, { r: 18, hue: 48, vy: 60 });
  sandbox.spawnBall(width * 0.68, gy - 260, { r: 14, hue: 152, vy: 20 });
  sandbox.spawnBalloon(width * 0.2, gy - 190, { hue: 268 });
  runSteps(sandbox, 52);
  return { showTitle: true };
}

function shotCollapse(sandbox, width, height) {
  sandbox.sceneTower();
  const gy = sandbox.groundY();
  // A pyramid to the left for the blast to reach, and the bomb at the
  // tower's foot, lit almost as the scene starts.
  const px = width * 0.2;
  const s = 42;
  for (let row = 0; row < 3; row++) {
    const n = 3 - row;
    for (let i = 0; i < n; i++) {
      sandbox.spawnCrate(px + (i - (n - 1) / 2) * (s + 2), gy - s / 2 - row * (s + 1.5), { size: s });
    }
  }
  const bomb = sandbox.spawnBomb(width * 0.5 - 66, gy - 18);
  bomb.fuse = 0.5;
  runSteps(sandbox, 56);
  return { showTitle: false };
}

function shotGravity(sandbox, rng, width, height) {
  sandbox.clearToys();
  sandbox.setGravity('up');
  for (let i = 0; i < 13; i++) {
    sandbox.spawnBall(range(rng, 50, width - 50), range(rng, height * 0.3, height * 0.75), {});
  }
  for (let i = 0; i < 6; i++) {
    sandbox.spawnCrate(range(rng, 60, width - 60), range(rng, height * 0.35, height * 0.7), { angle: range(rng, -0.4, 0.4) });
  }
  for (let i = 0; i < 7; i++) {
    sandbox.spawnBalloon(range(rng, 50, width - 50), range(rng, height * 0.25, height * 0.6), {});
  }
  sandbox.spawnPlank(width * 0.5, height * 0.55, 0.5, 170);
  runSteps(sandbox, 100);
  return { showTitle: false };
}

function shotBuild(sandbox, width, height) {
  sandbox.sceneBridge();
  const gy = sandbox.groundY();
  // A neat stack waiting on the ground, and a ball launched from the left
  // bank, caught mid-flight over the deck.
  sandbox.spawnCrate(width * 0.88, gy - 22, { size: 44 });
  sandbox.spawnCrate(width * 0.88, gy - 66, { size: 44 });
  sandbox.spawnBall(width * 0.08, gy - 260, { r: 16, hue: 8, vx: 520, vy: -420 });
  runSteps(sandbox, 30);
  return { showTitle: false };
}
