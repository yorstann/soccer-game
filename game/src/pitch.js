// Derby Senja — pitch drawing: sunset harbour backdrop, marked pitch,
// goals with nets, and the crowd stands that react to goals.
// One clear job: everything static on the canvas that is not a player or the ball.

import {
  CANVAS_W, CANVAS_H, PITCH, PITCH_CX, PITCH_CY,
  GOAL_TOP, GOAL_BOTTOM, GOAL_DEPTH, mulberry32,
} from './config.js';

// Crowd dots are placed once from a seed so every render is stable.
const CROWD_SEED = 20261207;
const crowdDots = [];
{
  const random = mulberry32(CROWD_SEED);
  const palette = ['#ffd166', '#f4f1de', '#e07a5f', '#81b29a', '#f2cc8f', '#e8e8e8', '#ef8354'];
  // Two stands: above the pitch and below it.
  for (const band of [{ y0: 58, y1: 70 }, { y0: 592, y1: 632 }]) {
    for (let x = 30; x < CANVAS_W - 24; x += 13) {
      crowdDots.push({
        x: x + random() * 6,
        y: band.y0 + random() * (band.y1 - band.y0),
        color: palette[Math.floor(random() * palette.length)],
        phase: random() * Math.PI * 2,
        size: 2.6 + random() * 1.8,
      });
    }
  }
}

export function drawBackdrop(ctx, time) {
  // Sunset sky above the stadium, harbour water below.
  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  sky.addColorStop(0, '#2b1a4d');
  sky.addColorStop(0.28, '#c94b6d');
  sky.addColorStop(0.5, '#ff8c42');
  sky.addColorStop(0.62, '#1d5c46');
  sky.addColorStop(1, '#0d3b2e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Low sun over the harbour, between the stands.
  const sunX = CANVAS_W - 150;
  const sunY = 34;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 60);
  glow.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
  glow.addColorStop(0.4, 'rgba(255, 150, 80, 0.45)');
  glow.addColorStop(1, 'rgba(255, 150, 80, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 60, sunY - 60, 120, 120);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 15, 0, Math.PI * 2);
  ctx.fill();

  // Harbour cranes silhouetted on the left skyline.
  ctx.strokeStyle = 'rgba(20, 12, 40, 0.85)';
  ctx.lineWidth = 4;
  for (const cx of [70, 130]) {
    ctx.beginPath();
    ctx.moveTo(cx, 56);
    ctx.lineTo(cx, 18);
    ctx.lineTo(cx + 34, 26);
    ctx.moveTo(cx, 22);
    ctx.lineTo(cx + 26, 22);
    ctx.stroke();
  }
  void time;
}

function drawCrowd(ctx, excitement, time) {
  // On a goal the stands erupt in a wave that sweeps across both stands.
  const waveX = excitement > 0 ? ((time * 260) % (CANVAS_W + 240)) - 120 : -9999;
  for (const dot of crowdDots) {
    const jump = excitement > 0 ? Math.abs(Math.sin(time * 9 + dot.phase)) * 7 * excitement : 0;
    const wave = excitement > 0 ? Math.max(0, 1 - Math.abs(dot.x - waveX) / 90) * 10 * excitement : 0;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump - wave, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPitch(ctx, time, excitement) {
  // Mown stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }

  // Crowd stands above and below the pitch.
  drawCrowd(ctx, excitement, time);

  // Pitch boundary and markings.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const dir of [1, -1]) {
    const edge = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const inX = (d) => edge + dir * d;
    ctx.strokeRect(
      Math.min(inX(0), inX(118)), PITCH_CY - 128, 118, 256,
    );
    ctx.strokeRect(
      Math.min(inX(0), inX(46)), PITCH_CY - 78, 46, 156,
    );
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(inX(84), PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(inX(84), PITCH_CY, 52, dir === 1 ? -0.9 : Math.PI - 0.9, dir === 1 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(edge, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawGoal(ctx, PITCH.x - GOAL_DEPTH, 1);
  drawGoal(ctx, PITCH.x + PITCH.w, -1);
}

function drawGoal(ctx, netX, side) {
  // side 1: left goal opens right; side -1: right goal opens left.
  const x0 = side === 1 ? netX : netX;
  const x1 = side === 1 ? PITCH.x : PITCH.x + PITCH.w;
  // Net.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(Math.min(x0, x1), GOAL_TOP, Math.abs(x1 - x0), GOAL_BOTTOM - GOAL_TOP);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1;
  for (let gx = Math.min(x0, x1); gx <= Math.max(x0, x1); gx += 6) {
    ctx.beginPath();
    ctx.moveTo(gx, GOAL_TOP);
    ctx.lineTo(gx, GOAL_BOTTOM);
    ctx.stroke();
  }
  for (let gy = GOAL_TOP; gy <= GOAL_BOTTOM; gy += 6) {
    ctx.beginPath();
    ctx.moveTo(Math.min(x0, x1), gy);
    ctx.lineTo(Math.max(x0, x1), gy);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x1, GOAL_TOP);
  ctx.lineTo(x0, GOAL_TOP);
  ctx.lineTo(x0, GOAL_BOTTOM);
  ctx.lineTo(x1, GOAL_BOTTOM);
  ctx.stroke();
}
