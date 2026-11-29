// Flop Lab's renderer: everything is painted on the one canvas with plain
// 2D paths — a paper-sky backdrop with a dotted grid, a wooden floor strip,
// and toys drawn by kind: glossy balls, braced crates, planks, bolted steel
// beams, balloons with strings, and bombs with sparking fuses. A soft drop
// shadow under each toy sells the depth; the title card is drawn here too,
// so the cover screenshot shows the game's real face.

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function draw(sandbox, view) {
    const { width, height } = view;
    ctx.save();
    drawBackdrop(width, height, view.gravityMode);
    if (sandbox.shake > 0.1) {
      const s = sandbox.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    for (const body of sandbox.engine.bodies) drawBody(body);
    drawParticles(sandbox.particles);
    if (sandbox.preview) drawPreview(sandbox.preview);
    ctx.restore();
    if (view.showTitle) drawTitle(width, height);
    if (view.paused) drawPaused(width, height);
  }

  function drawBackdrop(width, height, gravityMode) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    if (gravityMode === 'up') {
      grad.addColorStop(0, '#f6dfc8');
      grad.addColorStop(1, '#dceef5');
    } else if (gravityMode === 'zero') {
      grad.addColorStop(0, '#e3e6f5');
      grad.addColorStop(1, '#eef3e4');
    } else {
      grad.addColorStop(0, '#dceef5');
      grad.addColorStop(1, '#f7ecd2');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    // Dotted graph-paper grid, the lab notebook look.
    ctx.fillStyle = 'rgba(70, 90, 110, 0.13)';
    const gap = 34;
    for (let x = gap / 2; x < width; x += gap) {
      for (let y = gap / 2; y < height - 24; y += gap) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // The floor strip and a skirting line at the ceiling.
    ctx.fillStyle = '#b08954';
    ctx.fillRect(0, height - 24, width, 24);
    ctx.fillStyle = '#8a6a3e';
    ctx.fillRect(0, height - 24, width, 4);
    ctx.fillStyle = 'rgba(138, 106, 62, 0.5)';
    for (let x = 12; x < width; x += 46) ctx.fillRect(x, height - 15, 22, 3);
    ctx.fillStyle = 'rgba(70, 90, 110, 0.25)';
    ctx.fillRect(0, 0, width, 3);
  }

  function drawBody(body) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    switch (body.kind) {
      case 'ball': drawBall(body); break;
      case 'balloon': drawBalloon(body); break;
      case 'bomb': drawBomb(body); break;
      case 'crate': drawCrate(body); break;
      case 'plank': drawPlank(body, '#c98f4e', '#a06a34'); break;
      case 'beam': drawBeam(body); break;
      default: break; // walls are the backdrop's job
    }
    ctx.restore();
    if (body.kind === 'balloon') drawBalloonString(body);
  }

  function shadow(rx, ry, w, h, r) {
    ctx.save();
    ctx.fillStyle = 'rgba(60, 45, 20, 0.16)';
    ctx.beginPath();
    ctx.ellipse(rx, ry, w, h, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBall(body) {
    shadow(3, 5, body.r * 0.9, body.r * 0.35, 0);
    const grad = ctx.createRadialGradient(-body.r * 0.35, -body.r * 0.4, body.r * 0.15, 0, 0, body.r * 1.05);
    grad.addColorStop(0, `hsl(${body.hue} 85% 72%)`);
    grad.addColorStop(1, `hsl(${body.hue} 70% 46%)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(-body.r * 0.36, -body.r * 0.42, body.r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBalloon(body) {
    const grad = ctx.createRadialGradient(-body.r * 0.3, -body.r * 0.45, body.r * 0.2, 0, 0, body.r * 1.1);
    grad.addColorStop(0, `hsl(${body.hue} 90% 76%)`);
    grad.addColorStop(1, `hsl(${body.hue} 75% 55%)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, body.r * 0.92, body.r * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.ellipse(-body.r * 0.34, -body.r * 0.44, body.r * 0.2, body.r * 0.3, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // The little knot under the balloon.
    ctx.fillStyle = `hsl(${body.hue} 70% 45%)`;
    ctx.beginPath();
    ctx.moveTo(-4, body.r * 1.02);
    ctx.lineTo(4, body.r * 1.02);
    ctx.lineTo(0, body.r * 1.02 + 6);
    ctx.closePath();
    ctx.fill();
  }

  function drawBalloonString(body) {
    ctx.save();
    ctx.strokeStyle = 'rgba(80, 70, 60, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const sway = Math.sin(body.x * 0.05 + body.y * 0.03) * 5;
    ctx.moveTo(body.x, body.y + body.r * 1.05 + 5);
    ctx.quadraticCurveTo(body.x + sway, body.y + body.r + 16, body.x - sway * 0.6, body.y + body.r + 30);
    ctx.stroke();
    ctx.restore();
  }

  function drawBomb(body) {
    shadow(3, 5, body.r * 0.9, body.r * 0.35, 0);
    const grad = ctx.createRadialGradient(-5, -6, 3, 0, 0, body.r * 1.1);
    grad.addColorStop(0, '#5a6068');
    grad.addColorStop(1, '#191c20');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, body.r, 0, Math.PI * 2);
    ctx.fill();
    // Cap and a fuse that sparkles harder as the burn runs out.
    ctx.fillStyle = '#33373d';
    ctx.fillRect(-4, -body.r - 5, 8, 6);
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -body.r - 5);
    ctx.quadraticCurveTo(5, -body.r - 12, 10, -body.r - 10);
    ctx.stroke();
    const urgent = body.fuse !== undefined && body.fuse < 0.55;
    const sparkR = urgent ? 4.5 : 3;
    ctx.fillStyle = urgent ? '#ffd23e' : '#ffb03a';
    ctx.beginPath();
    ctx.arc(10, -body.r - 10, sparkR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 210, 62, 0.35)';
    ctx.beginPath();
    ctx.arc(10, -body.r - 10, sparkR * 2.1, 0, Math.PI * 2);
    ctx.fill();
    // A burning fuse ring shows the time left at a glance.
    if (body.fuse !== undefined) {
      ctx.strokeStyle = 'rgba(255, 90, 60, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, body.r + 3.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, body.fuse / 1.5));
      ctx.stroke();
    }
  }

  function drawCrate(body) {
    const w = body.hw * 2;
    const h = body.hh * 2;
    shadow(3, 5, body.hw * 0.95, body.hh * 0.4, 0);
    ctx.fillStyle = `hsl(${body.hue} 52% 58%)`;
    ctx.fillRect(-body.hw, -body.hh, w, h);
    ctx.strokeStyle = `hsl(${body.hue} 48% 38%)`;
    ctx.lineWidth = 3;
    ctx.strokeRect(-body.hw + 1.5, -body.hh + 1.5, w - 3, h - 3);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-body.hw + 3, -body.hh + 3);
    ctx.lineTo(body.hw - 3, body.hh - 3);
    ctx.moveTo(body.hw - 3, -body.hh + 3);
    ctx.lineTo(-body.hw + 3, body.hh - 3);
    ctx.stroke();
  }

  function drawPlank(body, fill, edge) {
    const w = body.hw * 2;
    const h = body.hh * 2;
    ctx.fillStyle = fill;
    ctx.fillRect(-body.hw, -body.hh, w, h);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.strokeRect(-body.hw + 1, -body.hh + 1, w - 2, h - 2);
    ctx.strokeStyle = 'rgba(120, 76, 34, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-body.hw + 6, 0);
    ctx.lineTo(body.hw - 6, 0);
    ctx.stroke();
  }

  function drawBeam(body) {
    const w = body.hw * 2;
    const h = body.hh * 2;
    const grad = ctx.createLinearGradient(0, -body.hh, 0, body.hh);
    grad.addColorStop(0, '#8d99a6');
    grad.addColorStop(0.5, '#66727e');
    grad.addColorStop(1, '#4c565f');
    ctx.fillStyle = grad;
    ctx.fillRect(-body.hw, -body.hh, w, h);
    ctx.fillStyle = '#39424a';
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sx * (body.hw - 7), sy * (body.hh - 0) * 0.45, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(-body.hw, -body.hh, w, 2);
  }

  function drawParticles(particles) {
    for (const p of particles) {
      const fade = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.hue === 0 && p.size > 4
        ? `rgba(60, 58, 55, ${fade * 0.8})`
        : `hsla(${p.hue} 85% 55% / ${fade})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPreview(preview) {
    ctx.save();
    ctx.strokeStyle = 'rgba(30, 110, 160, 0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(preview.x1, preview.y1);
    ctx.lineTo(preview.x2, preview.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(30, 110, 160, 0.9)';
    ctx.beginPath();
    ctx.arc(preview.x1, preview.y1, 4, 0, Math.PI * 2);
    ctx.arc(preview.x2, preview.y2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTitle(width, height) {
    ctx.save();
    ctx.fillStyle = 'rgba(24, 32, 44, 0.34)';
    ctx.fillRect(0, 0, width, height);
    const cx = width / 2;
    const cy = height * 0.34;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff7e6';
    ctx.font = '900 84px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 5;
    ctx.fillText('FLOP LAB', cx, cy);
    ctx.shadowOffsetY = 0;
    ctx.font = '600 25px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffe1a8';
    ctx.fillText('a gravity toy box — build it, drop it, flip gravity, blow it up', cx, cy + 44);
    ctx.font = '500 19px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.fillStyle = '#eaf4fb';
    ctx.fillText('Pick a tool on the left and click the world to play. Drag with the hand to fling things.', cx, cy + 82);
    ctx.restore();
  }

  function drawPaused(width, height) {
    ctx.save();
    ctx.fillStyle = 'rgba(24, 32, 44, 0.3)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff7e6';
    ctx.font = '800 44px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', width / 2, height / 2);
    ctx.restore();
  }

  return { draw };
}
