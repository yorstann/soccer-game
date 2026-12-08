// Derby Senja — ball: physics, dribbling, passing, shooting and goals.
// One clear job: the ball's movement and what happens when it crosses a line.

import {
  PITCH, PITCH_CX, PITCH_CY, GOAL_TOP, GOAL_BOTTOM, BALL_RADIUS, PLAYER_RADIUS,
  HOME, AWAY, clamp, distance, angleTo,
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
  ball.lastTouch = player;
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

// Rank the teammates a pass could reach, best first, by the same score
// passBall uses: near, and in the direction the passer faces. The render
// layer draws the top two as visible pass lanes.
export function passOptions(passer, teammates) {
  const ranked = [];
  for (const mate of teammates) {
    if (mate === passer || mate.role === 'GK') continue;
    const d = distance(passer.x, passer.y, mate.x, mate.y);
    if (d < 40 || d > 420) continue;
    const angle = angleTo(passer.x, passer.y, mate.x, mate.y);
    let diff = Math.abs(angle - passer.facing);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    ranked.push({ mate, score: d + diff * 160 });
  }
  ranked.sort((a, b) => a.score - b.score);
  return ranked.map((entry) => entry.mate);
}

// Find a through-ball target without moving anything: a teammate free in
// space ahead of the passer, running toward goal. Returns { mate, lead }
// where lead is the point 70px ahead of the runner, or null when no runner
// is open. The render layer uses this to mark the through-ball lane.
export function findThroughBallTarget(passer, teammates, opponents) {
  const goalX = passer.team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
  const goalDir = angleTo(passer.x, passer.y, goalX, PITCH_CY);
  let best = null;
  let bestScore = Infinity;
  for (const mate of teammates) {
    if (mate === passer || mate.role === 'GK') continue;
    const d = distance(passer.x, passer.y, mate.x, mate.y);
    if (d < 110 || d > 420) continue;
    const angle = angleTo(passer.x, passer.y, mate.x, mate.y);
    let diff = Math.abs(angle - goalDir);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 0.9) continue; // the runner must be roughly goal-side
    const lead = { x: mate.x + passer.team.attackDir * 70, y: mate.y };
    let nearestOpponent = Infinity;
    for (const o of opponents) {
      nearestOpponent = Math.min(nearestOpponent, distance(lead.x, lead.y, o.x, o.y));
    }
    if (nearestOpponent < 55) continue; // the lane is covered
    const score = d + diff * 200;
    if (score < bestScore) {
      bestScore = score;
      best = { mate, lead };
    }
  }
  return best;
}

// A through ball: a teammate is free in space ahead of the passer, running
// toward goal — lead him by 70px instead of passing to his feet. Returns
// the receiver, or null when no runner is open. The lead point must be
// clear of opponents, or the ball runs to the defence.
export function passThroughBall(ball, passer, teammates, opponents) {
  const target = findThroughBallTarget(passer, teammates, opponents);
  if (!target) return null;
  releaseBall(ball);
  const angle = angleTo(passer.x, passer.y, target.lead.x, target.lead.y);
  const d = distance(passer.x, passer.y, target.lead.x, target.lead.y);
  const speed = clamp(d * 2.8, 340, 660);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = 0.15;
  ball.vz = 0.8;
  ball.intendedReceiver = target.mate;
  ball.lastTouch = passer;
  return target.mate;
}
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

// Where the ball left the pitch, and who takes the set piece for it.
// Touchlines: throw-in for the team that did not touch it last.
// Goal lines outside the mouth: corner when a defender touched it last,
// goal kick when an attacker did. Returns null while the ball is in play.
function outOfPlay(ball) {
  const lastTeam = ball.lastTouch ? ball.lastTouch.team : HOME;
  if (ball.y < PITCH.y - 2 || ball.y > PITCH.y + PITCH.h + 2) {
    return {
      kind: 'throw',
      team: lastTeam === HOME ? AWAY : HOME,
      spot: {
        x: clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30),
        y: ball.y < PITCH_CY ? PITCH.y : PITCH.y + PITCH.h,
      },
    };
  }
  const inMouth = ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM;
  if (!inMouth && (ball.x < PITCH.x - 2 || ball.x > PITCH.x + PITCH.w + 2)) {
    const leftGoal = ball.x < PITCH_CX;
    // The team attacking the goal this ball crossed.
    const attacking = leftGoal ? AWAY : HOME;
    const defending = leftGoal ? HOME : AWAY;
    if (lastTeam === attacking) {
      return {
        kind: 'goalkick',
        team: defending,
        spot: {
          x: leftGoal ? PITCH.x + 70 : PITCH.x + PITCH.w - 70,
          y: ball.y < PITCH_CY ? PITCH_CY - 40 : PITCH_CY + 40,
        },
      };
    }
    return {
      kind: 'corner',
      team: attacking,
      spot: {
        x: leftGoal ? PITCH.x : PITCH.x + PITCH.w,
        y: ball.y < PITCH_CY ? PITCH.y : PITCH.y + PITCH.h,
      },
    };
  }
  return null;
}

// Deliver a set piece from the spot, along the taker's aim. A driven
// delivery (corners) is faster and flatter than a floated one.
export function deliverSetPiece(ball, from, angle, kind, driven) {
  releaseBall(ball);
  let speed = kind === 'corner' ? 560 : kind === 'goalkick' ? 720 : 400;
  if (driven) speed *= 1.25;
  ball.x = from.x;
  ball.y = from.y;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = kind === 'throw' ? 0.35 : driven ? 0.15 : 0.5;
  ball.vz = kind === 'throw' ? 1.6 : driven ? 1.2 : 3.2;
  ball.trail = [];
}

export function updateBall(ball, homePlayers, awayPlayers, dt, onGoal, onOut) {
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

  // The ball leaves the pitch: a set piece, not a bounce. The team that
  // did not touch it last takes the throw-in; over a goal line it is a
  // corner when a defender touched it last, a goal kick when an attacker did.
  // Inside the mouth the ball is allowed through to the goal line, where
  // the check above scores it.
  const out = outOfPlay(ball);
  if (out) {
    if (onOut) onOut(out.kind, out.team, out.spot);
    return;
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
