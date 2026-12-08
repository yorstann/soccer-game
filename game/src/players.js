// Derby Senja — players: creation, formations, AI movement, switching,
// sprint stamina and tackling. One clear job: everything the eleven-a-side
// (here five-a-side) footballers do.

import {
  PITCH, PITCH_CX, PITCH_CY, FORMATION, PLAYER_RADIUS,
  WALK_SPEED, SPRINT_MULTIPLIER, STAMINA_MAX,
  STAMINA_DRAIN_PER_SECOND, STAMINA_REGEN_PER_SECOND,
  AWAY, clamp, distance, angleTo,
} from './config.js';

export function formationSpot(team, index, ballX, ballY) {
  const spot = FORMATION[index];
  // Spots are given from a team's own goal line; away attacks the other way.
  const u = team.attackDir === 1 ? spot.u : 1 - spot.u;
  let x = PITCH.x + u * PITCH.w;
  let y = PITCH.y + spot.v * PITCH.h;
  // The whole shape leans toward the ball, so the team stays compact.
  const leanX = (ballX - PITCH_CX) * 0.18;
  const leanY = (ballY - PITCH_CY) * 0.12;
  if (spot.role !== 'GK') {
    x = clamp(x + leanX, PITCH.x + 14, PITCH.x + PITCH.w - 14);
    y = clamp(y + leanY, PITCH.y + 14, PITCH.y + PITCH.h - 14);
  }
  return { x, y };
}

export function createTeam(team, side) {
  const players = [];
  for (let i = 0; i < FORMATION.length; i++) {
    const spot = formationSpot(team, i, PITCH_CX, PITCH_CY);
    players.push({
      id: side + i,
      team,
      role: FORMATION[i].role,
      number: i + 1,
      x: spot.x,
      y: spot.y,
      vx: 0,
      vy: 0,
      facing: team.attackDir === 1 ? 0 : Math.PI,
      stamina: STAMINA_MAX,
      sprinting: false,
      hasBall: false,
      tackleCooldown: 0,
      controlled: false,
    });
  }
  return players;
}

export function resetPositions(homePlayers, awayPlayers, ball) {
  for (const team of [homePlayers, awayPlayers]) {
    for (let i = 0; i < team.length; i++) {
      const spot = formationSpot(team[i].team, i, PITCH_CX, PITCH_CY);
      team[i].x = spot.x;
      team[i].y = spot.y;
      team[i].vx = 0;
      team[i].vy = 0;
      team[i].hasBall = false;
      team[i].stamina = STAMINA_MAX;
    }
  }
  ball.x = PITCH_CX;
  ball.y = PITCH_CY;
}

// The nearest outfield player to the ball becomes the controlled one.
export function nearestOutfieldPlayer(players, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const p of players) {
    if (p.role === 'GK') continue;
    const d = distance(p.x, p.y, x, y);
    if (d < bestDistance) {
      bestDistance = d;
      best = p;
    }
  }
  return best;
}

function moveToward(player, tx, ty, dt, speed) {
  const d = distance(player.x, player.y, tx, ty);
  if (d < 2) {
    player.vx = 0;
    player.vy = 0;
    return;
  }
  const angle = angleTo(player.x, player.y, tx, ty);
  player.vx = Math.cos(angle) * speed;
  player.vy = Math.sin(angle) * speed;
  player.facing = angle;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
}

function applyBounds(player) {
  player.x = clamp(player.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.w - PLAYER_RADIUS);
  player.y = clamp(player.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.h - PLAYER_RADIUS);
}

// Human control: WASD/arrows, sprint drains stamina.
export function updateControlledPlayer(player, input, dt) {
  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const moving = mx !== 0 || my !== 0;
  player.sprinting = false;
  if (moving) {
    const len = Math.hypot(mx, my);
    const wantSprint = input.sprint && player.stamina > 1;
    if (wantSprint) {
      player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN_PER_SECOND * dt);
      player.sprinting = true;
    } else {
      player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN_PER_SECOND * dt);
    }
    const speed = WALK_SPEED * (wantSprint ? SPRINT_MULTIPLIER : 1);
    player.vx = (mx / len) * speed;
    player.vy = (my / len) * speed;
    player.facing = Math.atan2(my, mx);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
  } else {
    player.vx = 0;
    player.vy = 0;
    player.stamina = Math.min(STAMINA_MAX, player.stamina + STAMINA_REGEN_PER_SECOND * dt);
  }
  applyBounds(player);
}

// AI for one player: chase the ball when nearest, hold shape otherwise;
// with the ball, dribble toward goal and shoot in range.
export function updateAiPlayer(player, teammates, opponents, ball, dt, time, diff) {
  const isBallCarrier = ball.owner === player;
  const myTeamHasBall = ball.owner && ball.owner.team === player.team;
  const nearest = nearestOutfieldPlayer(teammates, ball.x, ball.y);
  const isNearest = nearest === player;
  // Difficulty scales the away side only: the derby gets harder without
  // changing how your own team feels. Home AI always plays at PRO.
  const away = player.team === AWAY;
  const speedFactor = away && diff ? diff.aiSpeed : 1;
  const shotDist = away && diff ? diff.aiShotDist : 210;

  if (player.role === 'GK') {
    updateGoalkeeper(player, ball, dt, diff);
    return;
  }

  if (isBallCarrier) {
    // Dribble at goal; shoot inside the box, pass if crowded.
    const goalX = player.team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
    const distToGoal = distance(player.x, player.y, goalX, PITCH_CY);
    const nearestOpponent = opponents.reduce((best, o) => {
      const d = distance(player.x, player.y, o.x, o.y);
      return d < best.d ? { player: o, d } : best;
    }, { player: null, d: Infinity });
    if (distToGoal < shotDist && nearestOpponent.d > 46) {
      player.aiWantsShot = true;
    } else if (nearestOpponent.d < 42 && time - (player.lastPassAt || -99) > 1.2) {
      // Pressured: slip a through ball to a runner in space if one is open.
      // game.js falls back to a normal pass when the lane is covered.
      player.aiWantsThroughPass = true;
      player.lastPassAt = time;
    } else {
      moveToward(player, goalX, PITCH_CY + Math.sin(time * 0.7 + player.id) * 60, dt, WALK_SPEED * 0.92 * speedFactor);
    }
    applyBounds(player);
    return;
  }

  if (myTeamHasBall) {
    // Support run: push up into space ahead of the ball.
    const spot = formationSpot(player.team, player.id % 5, ball.x, ball.y);
    const pushX = (player.team.attackDir === 1 ? 46 : -46) * (ball.owner ? 1 : 0);
    moveToward(player, clamp(spot.x + pushX, PITCH.x + 14, PITCH.x + PITCH.w - 14), spot.y, dt, WALK_SPEED * 0.8 * speedFactor);
  } else if (isNearest) {
    // Press the ball carrier.
    moveToward(player, ball.x, ball.y, dt, WALK_SPEED * 1.02 * speedFactor);
  } else {
    // Hold the team shape.
    const spot = formationSpot(player.team, player.id % 5, ball.x, ball.y);
    moveToward(player, spot.x, spot.y, dt, WALK_SPEED * 0.75 * speedFactor);
  }
  applyBounds(player);
}

// Goalkeeper: shuffle along the goal line tracking the ball, dive at shots.
// A dive commits to a guessed height, so a well-placed shot beats the keeper.
function updateGoalkeeper(player, ball, dt, diff) {
  const goalX = player.team.attackDir === 1 ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
  const targetY = clamp(ball.y, PITCH_CY - 58, PITCH_CY + 58);
  const shotIncoming = ball.z > 0.2 && ball.speed > 420 && Math.abs(ball.x - goalX) < 190;
  if (shotIncoming && player.diveError === undefined) {
    // Commit to a guess: up to 55px off the ball's line, either way.
    // On higher difficulties the away keeper guesses closer to the ball.
    const errorFactor = player.team === AWAY && diff ? diff.keeperError : 1;
    player.diveError = (Math.random() - 0.5) * 110 * errorFactor;
  }
  if (!shotIncoming) player.diveError = undefined;
  const diving = shotIncoming;
  const speed = diving ? WALK_SPEED * 2.1 : WALK_SPEED * 0.9;
  const tx = diving ? clamp(ball.x, PITCH.x + 10, PITCH.x + PITCH.w - 10) : goalX;
  const ty = diving
    ? clamp(ball.y + (player.diveError || 0), PITCH_CY - 70, PITCH_CY + 70)
    : targetY;
  moveToward(player, tx, ty, dt, speed);
  player.x = clamp(player.x, PITCH.x + 8, PITCH.x + PITCH.w - 8);
  player.y = clamp(player.y, PITCH_CY - 78, PITCH_CY + 78);
}

// A defender's lunge: if close to the carrier, knock the ball loose.
export function tryTackle(player, ball) {
  if (!ball.owner || ball.owner.team === player.team) return false;
  if (player.tackleCooldown > 0) return false;
  const d = distance(player.x, player.y, ball.owner.x, ball.owner.y);
  if (d > PLAYER_RADIUS + 16) return false;
  player.tackleCooldown = 1.1;
  const angle = angleTo(ball.owner.x, ball.owner.y, player.x, player.y);
  ball.lastTouch = player;
  ball.owner = null;
  ball.vx = Math.cos(angle) * 260;
  ball.vy = Math.sin(angle) * 260;
  ball.z = 0.3;
  ball.vz = 2.2;
  return true;
}

// Keep players from standing inside each other.
export function separatePlayers(allPlayers) {
  for (let i = 0; i < allPlayers.length; i++) {
    for (let j = i + 1; j < allPlayers.length; j++) {
      const a = allPlayers[i];
      const b = allPlayers[j];
      const d = distance(a.x, a.y, b.x, b.y);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d;
        const ny = (b.y - a.y) / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}
