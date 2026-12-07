// Derby Senja — ball: physics, dribbling, passing, shooting and goals.
// One clear job: the ball's movement and what happens when it crosses a line.

import {
  PITCH, PITCH_CY, GOAL_TOP, GOAL_BOTTOM, BALL_RADIUS, PLAYER_RADIUS,
  clamp, distance, angleTo,
} from './config.js';
import { nearestOutfieldPlayer } from './players.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH_CY,
    z: 0, // height above the pitch: a shot rises, then falls
    vz: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    owner: null, // the player dribbling it, or null when loose
    trail: [], // recent positions, for the motion trail
    lastTouch: null,
  };
}

// Give the ball to a player: it rides just ahead of them.
export function giveBall(ball, player) {
  ball.owner = player;
  player.hasBall = true;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
}

export function releaseBall(ball) {
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
}

// Pass to the best teammate in the direction the passer faces.
// Returns the receiver, or null when nobody is ahead.
export function passBall(ball, passer, teammates) {
  let best = null;
  let bestScore = Infinity;
  for (const mate of teammates) {
    if (mate === passer || mate.role === 'GK') continue;
    const d = distance(passer.x, passer.y, mate.x, mate.y);
    if (d < 40 || d > 420) continue;
    const angle = angleTo(passer.x, passer.y, mate.x, mate.y);
    let diff = Math.abs(angle - passer.facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const score = d + diff * 160;
    if (score < bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return null;
  releaseBall(ball);
  const angle = angleTo(passer.x, passer.y, best.x, best.y);
  const d = distance(passer.x, passer.y, best.x, best.y);
  const speed = clamp(d * 2.6, 300, 620);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = 0.15;
  ball.vz = 0.8;
  ball.intendedReceiver = best;
  ball.lastTouch = passer;
  return best;
}

// Shoot at the opponent's goal. Power rises with distance; the ball rises.
export function shootBall(ball, shooter, power) {
  const goalX = shooter.team.attackDir === 1 ? PITCH.x + PITCH.w + 6 : PITCH.x - 6;
  // Aim at the far corner from the shooter's side: a placed shot, not a central one.
  const corner = shooter.y > PITCH_CY ? -1 : 1;
  const aimY = PITCH_CY + corner * (20 + Math.random() * 45);
  const angle = angleTo(shooter.x, shooter.y, goalX, aimY);
  const speed = 520 + power * 260;
  releaseBall(ball);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = 0.2;
  ball.vz = 3.4 + power * 2.2;
  ball.lastTouch = shooter;
  ball.intendedReceiver = null;
}

export function updateBall(ball, homePlayers, awayPlayers, dt, onGoal) {
  const allPlayers = homePlayers.concat(awayPlayers);
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 10) ball.trail.shift();

  if (ball.owner) {
    // Dribble: ride ahead of the carrier, in the direction they face.
    const owner = ball.owner;
    ball.x = owner.x + Math.cos(owner.facing) * (PLAYER_RADIUS + 4);
    ball.y = owner.y + Math.sin(owner.facing) * (PLAYER_RADIUS + 4);
    ball.z = 0;
    ball.speed = Math.hypot(owner.vx, owner.vy);
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height: gravity pulls the ball back down.
  ball.z += ball.vz * dt;
  ball.vz -= 14 * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    ball.vz = 0;
  }
  // Ground friction slows the roll; a ball in the air keeps its pace.
  const friction = ball.z > 0.05 ? 0.55 : 1.9;
  const decay = Math.exp(-friction * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  ball.speed = Math.hypot(ball.vx, ball.vy);

  // Goal detection: crossing an end line inside the mouth scores.
  if (ball.x < PITCH.x - 4 && ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) {
    onGoal('away');
    return;
  }
  if (ball.x > PITCH.x + PITCH.w + 4 && ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) {
    onGoal('home');
    return;
  }

  // Bounce off the end lines outside the mouth and off the side lines:
  // no throw-ins, the game keeps flowing. Inside the mouth the ball is
  // allowed through to the goal line, where the check above scores it.
  const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
  if (ball.x < PITCH.x + BALL_RADIUS && !inMouth) {
    ball.x = PITCH.x + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.x + PITCH.w - BALL_RADIUS && !inMouth) {
    ball.x = PITCH.x + PITCH.w - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y < PITCH.y + BALL_RADIUS) {
    ball.y = PITCH.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.y + PITCH.h - BALL_RADIUS) {
    ball.y = PITCH.y + PITCH.h - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }

  // A slow ball near a player is trapped: the nearest player takes it.
  if (ball.speed < 340 && ball.z < 0.6) {
    let best = null;
    let bestDistance = Infinity;
    for (const p of allPlayers) {
      const d = distance(p.x, p.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = p;
      }
    }
    if (best && bestDistance < PLAYER_RADIUS + BALL_RADIUS + 3) {
      // The intended receiver gets priority on a pass.
      if (ball.intendedReceiver && best !== ball.intendedReceiver && bestDistance > 10) {
        // Let the pass travel on.
      } else {
        giveBall(ball, best);
        ball.intendedReceiver = null;
      }
    }
  }

  // A fast ball can be blocked by a goalkeeper's body — but only if the
  // keeper is actually on its line, and only while the ball is low.
  if (ball.speed >= 340) {
    for (const p of allPlayers) {
      if (p.role !== 'GK') continue;
      const d = distance(p.x, p.y, ball.x, ball.y);
      if (d < PLAYER_RADIUS + BALL_RADIUS + 2 && ball.z < 1.0) {
        ball.vx = -ball.vx * 0.25;
        ball.vy = -ball.vy * 0.25 + (Math.random() - 0.5) * 160;
        ball.vz = 2.5;
        ball.z = 0.4;
        ball.lastTouch = p;
      }
    }
  }
  void nearestOutfieldPlayer;
}
