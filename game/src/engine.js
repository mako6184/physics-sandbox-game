// Flop Lab's physics engine, written from scratch for this game: rigid
// circles and rotated boxes, gravity per body (so balloons can fall up),
// sequential-impulse contact solving with friction and restitution, and a
// positional pass that keeps stacks of crates standing instead of sinking
// into each other. No library, no borrowed code — just vectors and patience.
//
// Bodies are plain objects:
//   { shape: 'circle', r } or { shape: 'box', hw, hh }  (hw/hh = half extents)
//   x, y, angle, vx, vy, va (angular velocity), invMass, invInertia,
//   friction, restitution, gravityScale, fixed (static when true)

let nextBodyId = 1;

export function makeCircle(x, y, r, options = {}) {
  const density = options.density ?? 1;
  const mass = density * Math.PI * r * r * 0.01;
  const inertia = 0.5 * mass * r * r;
  return baseBody('circle', x, y, mass, inertia, options, { r });
}

export function makeBox(x, y, w, h, options = {}) {
  const density = options.density ?? 1;
  const mass = density * w * h * 0.01;
  const inertia = (mass * (w * w + h * h)) / 12;
  return baseBody('box', x, y, mass, inertia, options, { hw: w / 2, hh: h / 2 });
}

function baseBody(shape, x, y, mass, inertia, options, extra) {
  const fixed = options.fixed === true;
  return {
    id: nextBodyId++,
    shape,
    x,
    y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    va: options.va ?? 0,
    invMass: fixed ? 0 : 1 / mass,
    invInertia: fixed ? 0 : 1 / inertia,
    friction: options.friction ?? 0.45,
    restitution: options.restitution ?? 0.25,
    gravityScale: options.gravityScale ?? 1,
    fixed,
    kind: options.kind ?? shape,
    hue: options.hue ?? 200,
    ...extra,
  };
}

// ---------------------------------------------------------------- vectors

function crossWV(w, rx, ry) {
  // Angular velocity w crossed with arm r: the point's tangential velocity.
  return { x: -w * ry, y: w * rx };
}

function crossVF(rx, ry, fx, fy) {
  return rx * fy - ry * fx;
}

// ------------------------------------------------------- contact geometry

function circleCircle(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return;
  const d = Math.sqrt(d2) || 0.0001;
  const nx = dx / d;
  const ny = dy / d;
  out.push({
    a, b,
    px: a.x + nx * (a.r - (rr - d) / 2),
    py: a.y + ny * (a.r - (rr - d) / 2),
    nx, ny,
    pen: rr - d,
  });
}

function circleBox(circle, box, flip, out) {
  // Work in the box's own frame, where the box is axis-aligned.
  const cos = Math.cos(-box.angle);
  const sin = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const cx = Math.max(-box.hw, Math.min(box.hw, lx));
  const cy = Math.max(-box.hh, Math.min(box.hh, ly));
  let nxL;
  let nyL;
  let pen;
  let pxL;
  let pyL;
  if (cx === lx && cy === ly) {
    // The centre is inside the box: push out along the shallowest face.
    const left = lx + box.hw;
    const right = box.hw - lx;
    const top = ly + box.hh;
    const bottom = box.hh - ly;
    const min = Math.min(left, right, top, bottom);
    if (min === left) { nxL = -1; nyL = 0; pxL = -box.hw; pyL = ly; pen = left + circle.r; }
    else if (min === right) { nxL = 1; nyL = 0; pxL = box.hw; pyL = ly; pen = right + circle.r; }
    else if (min === top) { nxL = 0; nyL = -1; pxL = lx; pyL = -box.hh; pen = top + circle.r; }
    else { nxL = 0; nyL = 1; pxL = lx; pyL = box.hh; pen = bottom + circle.r; }
  } else {
    const ex = lx - cx;
    const ey = ly - cy;
    const d2 = ex * ex + ey * ey;
    if (d2 >= circle.r * circle.r) return;
    const d = Math.sqrt(d2) || 0.0001;
    nxL = ex / d;
    nyL = ey / d;
    pen = circle.r - d;
    pxL = cx;
    pyL = cy;
  }
  // Back to world space. The normal must point from body a to body b of the
  // pair; `flip` says the circle is body b, so the normal reverses.
  const wcos = Math.cos(box.angle);
  const wsin = Math.sin(box.angle);
  let nx = nxL * wcos - nyL * wsin;
  let ny = nxL * wsin + nyL * wcos;
  const px = box.x + pxL * wcos - pyL * wsin;
  const py = box.y + pxL * wsin + pyL * wcos;
  let a = box;
  let b = circle;
  if (!flip) {
    // Pair order is (circle, box): the geometric normal points box -> circle,
    // which is b -> a here, so flip it to keep a -> b.
    nx = -nx;
    ny = -ny;
    a = circle;
    b = box;
  }
  out.push({ a, b, px, py, nx, ny, pen });
}

// Box against box by the separating-axis test plus face clipping, in the
// style of the classic Box2D-lite: the face that owns the shallowest axis
// is the reference face, the other box's facing edge is clipped against it,
// and the surviving points become contacts.
function boxBox(a, b, out) {
  const axesA = boxAxes(a);
  const axesB = boxAxes(b);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let best = null;
  for (const [owner, axes] of [[a, axesA], [b, axesB]]) {
    for (let i = 0; i < 2; i++) {
      const nx = axes[i].x;
      const ny = axes[i].y;
      const dist = dx * nx + dy * ny;
      const ra = supportExtent(a, axesA, nx, ny);
      const rb = supportExtent(b, axesB, nx, ny);
      const pen = ra + rb - Math.abs(dist);
      if (pen < 0) return; // separated along this axis
      if (best === null || pen < best.pen) {
        best = { pen, nx: dist < 0 ? -nx : nx, ny: dist < 0 ? -ny : ny, ref: owner, axisIndex: i };
      }
    }
  }
  const ref = best.ref;
  const inc = ref === a ? b : a;
  const refAxes = ref === a ? axesA : axesB;
  const incAxes = ref === a ? axesB : axesA;
  // The contact normal points from a to b; the reference face normal must
  // point from the reference body toward the incident one.
  let nx = best.nx;
  let ny = best.ny;
  if (ref === b) { nx = -nx; ny = -ny; }
  const tx = -ny;
  const ty = nx;
  const refHalfAlongN = best.axisIndex === 0 ? ref.hw : ref.hh;
  const refHalfAlongT = best.axisIndex === 0 ? ref.hh : ref.hw;
  const faceX = ref.x + nx * refHalfAlongN;
  const faceY = ref.y + ny * refHalfAlongN;
  // The incident face: the two vertices of `inc` most against the normal.
  const verts = boxVertices(inc, incAxes);
  verts.sort((p, q) => (p.x * nx + p.y * ny) - (q.x * nx + q.y * ny));
  let seg = [verts[0], verts[1]];
  // Clip the segment to the reference face's width, from both ends.
  seg = clipSegment(seg, tx, ty, faceX, faceY, refHalfAlongT);
  if (seg.length === 0) return;
  seg = clipSegment(seg, -tx, -ty, faceX, faceY, refHalfAlongT);
  for (const p of seg) {
    const separation = (p.x - faceX) * nx + (p.y - faceY) * ny;
    if (separation <= 0.5) {
      out.push({ a, b, px: p.x, py: p.y, nx: best.nx, ny: best.ny, pen: -separation });
    }
  }
}

function clipSegment(seg, tx, ty, faceX, faceY, half) {
  // Keep the part of the segment within `half` of the face centre, measured
  // along the direction (tx, ty) from the far side.
  const d0 = (seg[0].x - faceX) * tx + (seg[0].y - faceY) * ty + half;
  const d1 = (seg[1].x - faceX) * tx + (seg[1].y - faceY) * ty + half;
  const kept = [];
  if (d0 >= 0) kept.push(seg[0]);
  if (d1 >= 0) kept.push(seg[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    kept.push({
      x: seg[0].x + (seg[1].x - seg[0].x) * t,
      y: seg[0].y + (seg[1].y - seg[0].y) * t,
    });
  }
  return kept;
}

function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function boxVertices(body, axes = boxAxes(body)) {
  const [ux, uy] = [axes[0], axes[1]];
  const pts = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      pts.push({
        x: body.x + ux.x * sx * body.hw + uy.x * sy * body.hh,
        y: body.y + ux.y * sx * body.hw + uy.y * sy * body.hh,
      });
    }
  }
  return pts;
}

function supportExtent(body, axes, nx, ny) {
  if (body.shape === 'circle') return body.r;
  return Math.abs(nx * axes[0].x + ny * axes[0].y) * body.hw
    + Math.abs(nx * axes[1].x + ny * axes[1].y) * body.hh;
}

function collide(a, b, out) {
  if (a.shape === 'circle' && b.shape === 'circle') circleCircle(a, b, out);
  else if (a.shape === 'circle') circleBox(a, b, false, out);
  else if (b.shape === 'circle') circleBox(b, a, true, out);
  else boxBox(a, b, out);
}

// ---------------------------------------------------------------- solving

const REST_THRESHOLD = 55; // approach speed (px/s) above which bounces bounce
const SLOP = 0.5;          // penetration (px) the solver leaves alone
const POS_PERCENT = 0.65;  // how much of a penetration each pass pushes out

function solveContact(c, dt) {
  const a = c.a;
  const b = c.b;
  const rax = c.px - a.x;
  const ray = c.py - a.y;
  const rbx = c.px - b.x;
  const rby = c.py - b.y;
  const vax = a.vx - a.va * ray;
  const vay = a.vy + a.va * rax;
  const vbx = b.vx - b.va * rby;
  const vby = b.vy + b.va * rbx;
  const rvx = vbx - vax;
  const rvy = vby - vay;
  const vn = rvx * c.nx + rvy * c.ny;
  if (c.vn0 === null) c.vn0 = vn;
  const raCn = crossVF(rax, ray, c.nx, c.ny);
  const rbCn = crossVF(rbx, rby, c.nx, c.ny);
  const kn = a.invMass + b.invMass + a.invInertia * raCn * raCn + b.invInertia * rbCn * rbCn;
  if (kn === 0) return;
  const e = vn < -REST_THRESHOLD ? Math.max(a.restitution, b.restitution) : 0;
  const target = e > 0 ? -e * c.vn0 : 0;
  let lambda = (-(vn - target)) / kn;
  const before = c.pn;
  c.pn = Math.max(0, before + lambda);
  lambda = c.pn - before;
  applyImpulse(c, lambda * c.nx, lambda * c.ny, rax, ray, rbx, rby);
  // Friction, clamped by the normal impulse gathered so far.
  const tx = -c.ny;
  const ty = c.nx;
  const vax2 = a.vx - a.va * ray;
  const vay2 = a.vy + a.va * rax;
  const vbx2 = b.vx - b.va * rby;
  const vby2 = b.vy + b.va * rbx;
  const vt = (vbx2 - vax2) * tx + (vby2 - vay2) * ty;
  const raCt = crossVF(rax, ray, tx, ty);
  const rbCt = crossVF(rbx, rby, tx, ty);
  const kt = a.invMass + b.invMass + a.invInertia * raCt * raCt + b.invInertia * rbCt * rbCt;
  if (kt === 0) return;
  let lambdaT = -vt / kt;
  const maxFriction = c.mu * c.pn;
  const beforeT = c.pt;
  c.pt = Math.max(-maxFriction, Math.min(maxFriction, beforeT + lambdaT));
  lambdaT = c.pt - beforeT;
  applyImpulse(c, lambdaT * tx, lambdaT * ty, rax, ray, rbx, rby);
}

function applyImpulse(c, ix, iy, rax, ray, rbx, rby) {
  const a = c.a;
  const b = c.b;
  a.vx -= ix * a.invMass;
  a.vy -= iy * a.invMass;
  a.va -= a.invInertia * crossVF(rax, ray, ix, iy);
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  b.va += b.invInertia * crossVF(rbx, rby, ix, iy);
}

// ------------------------------------------------------------------ world

export function createEngine({ gravity = 1500 } = {}) {
  const bodies = [];
  const engine = {
    bodies,
    gravity: { x: 0, y: gravity },
    add(body) {
      bodies.push(body);
      return body;
    },
    remove(body) {
      const i = bodies.indexOf(body);
      if (i >= 0) bodies.splice(i, 1);
    },
    clear() {
      bodies.length = 0;
    },
    step(dt) {
      const substeps = 2;
      const h = dt / substeps;
      for (let s = 0; s < substeps; s++) substep(h);
    },
  };

  function substep(h) {
    // Forces, then a gentle extra damping for nearly-still bodies: it is
    // what lets a tall stack settle instead of trembling forever.
    for (const body of bodies) {
      if (body.fixed) continue;
      body.vx += engine.gravity.x * body.gravityScale * h;
      body.vy += engine.gravity.y * body.gravityScale * h;
      const speed2 = body.vx * body.vx + body.vy * body.vy;
      if (speed2 < 220) {
        const keep = 0.86;
        body.vx *= keep;
        body.vy *= keep;
        body.va *= 0.8;
      } else {
        body.vx *= 0.999;
        body.vy *= 0.999;
        body.va *= 0.995;
      }
    }
    // Contacts for this substep.
    const contacts = [];
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.fixed && b.fixed) continue;
        if (!broadOverlap(a, b)) continue;
        const before = contacts.length;
        collide(a, b, contacts);
        for (let k = before; k < contacts.length; k++) {
          const c = contacts[k];
          c.pn = 0;
          c.pt = 0;
          c.vn0 = null;
          c.mu = Math.sqrt(a.friction * b.friction);
        }
      }
    }
    for (let iter = 0; iter < 9; iter++) {
      for (const c of contacts) solveContact(c, h);
    }
    // Move, then push apart whatever still overlaps.
    for (const body of bodies) {
      if (body.fixed) continue;
      body.x += body.vx * h;
      body.y += body.vy * h;
      body.angle += body.va * h;
    }
    const again = [];
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i];
        const b = bodies[j];
        if (a.fixed && b.fixed) continue;
        if (!broadOverlap(a, b)) continue;
        collide(a, b, again);
      }
    }
    for (const c of again) {
      const totalInv = c.a.invMass + c.b.invMass;
      if (totalInv === 0) continue;
      const push = Math.max(0, c.pen - SLOP) * POS_PERCENT;
      const ax = (c.nx * push * c.a.invMass) / totalInv;
      const ay = (c.ny * push * c.a.invMass) / totalInv;
      const bx = (c.nx * push * c.b.invMass) / totalInv;
      const by = (c.ny * push * c.b.invMass) / totalInv;
      c.a.x -= ax;
      c.a.y -= ay;
      c.b.x += bx;
      c.b.y += by;
    }
  }

  function broadOverlap(a, b) {
    const ra = a.shape === 'circle' ? a.r : Math.hypot(a.hw, a.hh);
    const rb = b.shape === 'circle' ? b.r : Math.hypot(b.hw, b.hh);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const rr = ra + rb;
    return dx * dx + dy * dy < rr * rr;
  }

  return engine;
}
