// Derby Senja — penalty shootout: the decider when full-time ends level.
// One clear job: run the kicks, the keeper's dives, the tally and the winner.
// A kick is aimed at one of three corners (0 left, 1 centre, 2 right, from
// the kicker's view); the keeper saves only by diving to the same corner.

import {
  CANVAS_W, PITCH, PITCH_CX, PITCH_CY, GOAL_TOP, GOAL_BOTTOM,
  HOME, AWAY, mulberry32, clamp, lerp,
} from './config.js';
import { say } from './commentary.js';

const KICKS_PER_TEAM = 5;
const AIM_LABELS = ['kiri', 'tengah', 'kanan'];
const FLIGHT_SECONDS = 0.45;
const RESULT_SECONDS = 1.25;
const AI_AIM_DELAY = 0.9;

function goalMouthX(team) {
  // The goal the kicking team attacks.
  return team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
}

function spotFor(team) {
  const gx = goalMouthX(team);
  return {
    x: team.attackDir === 1 ? gx - 150 : gx + 150,
    y: PITCH_CY,
  };
}

function aimPoint(team, aim) {
  const gx = goalMouthX(team);
  const y = aim === 0 ? GOAL_TOP + 22 : aim === 1 ? PITCH_CY : GOAL_BOTTOM - 22;
  return { x: team.attackDir === 1 ? gx + 4 : gx - 4, y };
}

function keeperHomeY(keeper, dive) {
  return dive === 0 ? GOAL_TOP + 24 : dive === 1 ? PITCH_CY : GOAL_BOTTOM - 24;
}

export function beginShootout(match) {
  const random = mulberry32(5000 + match.homeGoals * 7 + match.awayGoals * 13);
  match.shootout = {
    random,
    round: 1,
    turn: 'home', // home kicks first, then away, each round
    phase: 'aim', // aim | flight | result
    phaseTimer: 0,
    aim: 2, // start aimed at the far corner
    keeperDive: null,
    homeTally: [],
    awayTally: [],
    resultText: '',
    resultGoal: false,
    decided: false,
    winner: null,
    kicker: null,
    keeper: null,
    ballFrom: null,
    ballTo: null,
    prevLeft: false,
    prevRight: false,
  };
  match.state = 'shootout';
  match.stateTimer = 0;
  match.excitement = 1;
  match.sound.playWhistle(2);
  say(match.commentary, '0:00', 'ADU PENALTI! Lima tendangan penentu — siapa yang pulang membawa senja?');
  setupKick(match);
}

function setupKick(match) {
  const s = match.shootout;
  const kickingTeam = s.turn === 'home' ? HOME : AWAY;
  const defendingTeam = s.turn === 'home' ? AWAY : HOME;
  const kickers = s.turn === 'home' ? match.homePlayers : match.awayPlayers;
  const keepers = s.turn === 'home' ? match.awayPlayers : match.homePlayers;
  s.kicker = kickers[4]; // the forward takes the kick
  s.keeper = keepers[0];
  const spot = spotFor(kickingTeam);
  s.kicker.x = spot.x;
  s.kicker.y = spot.y;
  s.kicker.facing = kickingTeam.attackDir === 1 ? 0 : Math.PI;
  s.kicker.controlled = s.turn === 'home';
  const gx = goalMouthX(kickingTeam);
  s.keeper.x = kickingTeam.attackDir === 1 ? gx - 16 : gx + 16;
  s.keeper.y = PITCH_CY;
  s.keeper.facing = kickingTeam.attackDir === 1 ? Math.PI : 0;
  s.ballFrom = { x: spot.x + (kickingTeam.attackDir === 1 ? 20 : -20), y: spot.y };
  s.ballTo = aimPoint(kickingTeam, s.aim);
  match.ball.owner = null;
  match.ball.x = s.ballFrom.x;
  match.ball.y = s.ballFrom.y;
  match.ball.z = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.controlled = s.turn === 'home' ? s.kicker : null;
  if (match.controlled) match.controlled.controlled = true;
  s.phase = 'aim';
  s.phaseTimer = 0;
  s.keeperDive = null;
}

function takeKick(match) {
  const s = match.shootout;
  // The keeper commits to a corner before the ball moves.
  s.keeperDive = Math.floor(s.random() * 3);
  s.phase = 'flight';
  s.phaseTimer = 0;
  s.ballTo = aimPoint(s.turn === 'home' ? HOME : AWAY, s.aim);
  match.sound.playKick(1);
}

function resolveKick(match) {
  const s = match.shootout;
  const scored = s.keeperDive !== s.aim;
  s.resultGoal = scored;
  const kickingTeam = s.turn === 'home' ? HOME : AWAY;
  const tally = s.turn === 'home' ? s.homeTally : s.awayTally;
  tally.push(scored);
  if (scored) {
    s.resultText = 'GOL! ' + kickingTeam.name + ' mencetak gol dari titik penalti!';
    match.excitement = 1;
    match.sound.playCheer();
    spawnShootoutConfetti(match);
  } else {
    s.resultText = 'DITEPIS! Kiper ' + (s.turn === 'home' ? AWAY.name : HOME.name) + ' membaca arah tendangan!';
    match.sound.playWhistle(1);
  }
  say(match.commentary, 'PEN ' + s.round, s.resultText);
  s.phase = 'result';
  s.phaseTimer = 0;
}

function spawnShootoutConfetti(match) {
  const random = mulberry32(9000 + match.shootout.homeTally.length * 31 + match.shootout.awayTally.length * 17);
  match.confetti = [];
  const colors = ['#ffd166', '#ff7a1a', '#0e9aa8', '#ffffff', '#e07a5f'];
  for (let i = 0; i < 120; i++) {
    match.confetti.push({
      x: PITCH_CX + (random() - 0.5) * 420,
      y: PITCH_CY + (random() - 0.5) * 240,
      vx: (random() - 0.5) * 120,
      vy: -60 - random() * 160,
      rotation: random() * Math.PI * 2,
      spin: (random() - 0.5) * 8,
      color: colors[Math.floor(random() * colors.length)],
      life: 2.2,
    });
  }
}

function kicksLeft(tally) {
  return KICKS_PER_TEAM - tally.length;
}

function shootoutDecided(match) {
  const s = match.shootout;
  const home = s.homeTally.filter(Boolean).length;
  const away = s.awayTally.filter(Boolean).length;
  const homeTaken = s.homeTally.length;
  const awayTaken = s.awayTally.length;
  // A team wins early when the other cannot catch up anymore.
  if (homeTaken === awayTaken) {
    if (home > away + kicksLeft(s.awayTally)) return HOME;
    if (away > home + kicksLeft(s.homeTally)) return AWAY;
  }
  if (homeTaken > awayTaken) {
    if (home > away + kicksLeft(s.awayTally)) return HOME;
  } else if (away > home + kicksLeft(s.homeTally)) {
    return AWAY;
  }
  // After five rounds each, sudden death: a difference after a full pair wins.
  if (homeTaken >= KICKS_PER_TEAM && awayTaken >= KICKS_PER_TEAM && homeTaken === awayTaken) {
    if (home > away) return HOME;
    if (away > home) return AWAY;
  }
  return null;
}

function nextKick(match) {
  const s = match.shootout;
  const winner = shootoutDecided(match);
  if (winner) {
    s.decided = true;
    s.winner = winner;
    match.shootoutWinner = winner;
    match.shootoutScore = s.homeTally.filter(Boolean).length + '–' + s.awayTally.filter(Boolean).length;
    match.state = 'fulltime';
    match.stateTimer = 0;
    match.sound.playWhistle(3);
    match.sound.playCheer();
    say(match.commentary, 'PEN', winner.name + ' menang adu penalti ' + match.shootoutScore + '!');
    return;
  }
  if (s.turn === 'home') {
    s.turn = 'away';
  } else {
    s.turn = 'home';
    s.round += 1;
  }
  setupKick(match);
}

export function updateShootout(match, actions, input, dt) {
  const s = match.shootout;
  if (!s || s.decided) return;
  s.phaseTimer += dt;

  // Human aim: left/right edges move the aim; a click picks a zone and shoots.
  if (s.phase === 'aim' && s.turn === 'home') {
    const leftDown = input.left;
    const rightDown = input.right;
    if (leftDown && !s.prevLeft) s.aim = clamp(s.aim - 1, 0, 2);
    if (rightDown && !s.prevRight) s.aim = clamp(s.aim + 1, 0, 2);
    s.prevLeft = leftDown;
    s.prevRight = rightDown;
    if (actions.mousePass) {
      if (input.mouseX < CANVAS_W / 3) s.aim = 0;
      else if (input.mouseX < (CANVAS_W * 2) / 3) s.aim = 1;
      else s.aim = 2;
      takeKick(match);
      return;
    }
    if (actions.shoot || actions.confirm) {
      takeKick(match);
      return;
    }
  }

  // The away kicker picks a corner on his own after a short pause.
  if (s.phase === 'aim' && s.turn === 'away' && s.phaseTimer >= AI_AIM_DELAY) {
    s.aim = Math.floor(s.random() * 3);
    takeKick(match);
    return;
  }

  if (s.phase === 'flight') {
    const t = clamp(s.phaseTimer / FLIGHT_SECONDS, 0, 1);
    match.ball.x = lerp(s.ballFrom.x, s.ballTo.x, t);
    match.ball.y = lerp(s.ballFrom.y, s.ballTo.y, t);
    match.ball.z = 0.25 + Math.sin(t * Math.PI) * 0.5;
    // The keeper slides toward his guessed corner.
    const ky = keeperHomeY(s.keeper, s.keeperDive);
    s.keeper.y = lerp(PITCH_CY, ky, t);
    s.keeper.x = lerp(
      s.turn === 'home' ? PITCH.x + PITCH.w - 16 : PITCH.x + 16,
      s.turn === 'home' ? PITCH.x + PITCH.w - 26 : PITCH.x + 26,
      t,
    );
    if (t >= 1) resolveKick(match);
    return;
  }

  if (s.phase === 'result' && s.phaseTimer >= RESULT_SECONDS) {
    nextKick(match);
  }
}

// --- Drawing: the shootout scene on the pitch. ---

export function drawShootout(ctx, match, time) {
  const s = match.shootout;
  if (!s) return;
  const kickingTeam = s.turn === 'home' ? HOME : AWAY;
  const defendingTeam = s.turn === 'home' ? AWAY : HOME;

  // Header: what this is, and which round.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(20, 10, 40, 0.9)';
  ctx.strokeText('ADU PENALTI', CANVAS_W / 2, 140);
  ctx.fillStyle = '#ffd166';
  ctx.fillText('ADU PENALTI', CANVAS_W / 2, 140);
  const roundText = s.round <= KICKS_PER_TEAM
    ? 'Ronde ' + s.round + ' dari ' + KICKS_PER_TEAM + '  ·  ' + kickingTeam.name + ' menendang'
    : 'Sudden death — ronde ' + s.round + '  ·  ' + kickingTeam.name + ' menendang';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(roundText, CANVAS_W / 2, 176);

  // Tally dots for both teams, under the header.
  drawTally(ctx, HOME, s.homeTally, 208);
  drawTally(ctx, AWAY, s.awayTally, 234);

  // Aim picker during a human kick: three corners at the goal mouth.
  if (s.phase === 'aim' && s.turn === 'home') {
    const gx = goalMouthX(HOME);
    const zoneY = [GOAL_TOP + 22, PITCH_CY, GOAL_BOTTOM - 22];
    for (let i = 0; i < 3; i++) {
      const x = gx - 44;
      const y = zoneY[i];
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.fillStyle = i === s.aim ? 'rgba(255, 209, 102, 0.9)' : 'rgba(20, 10, 40, 0.55)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = i === s.aim ? '#ffffff' : 'rgba(255, 255, 255, 0.5)';
      ctx.stroke();
      ctx.fillStyle = i === s.aim ? '#241536' : '#ffffff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(i === 0 ? '◀' : i === 1 ? '●' : '▶', x, y + 1);
    }
    const blink = 0.6 + 0.4 * Math.sin(time * 4);
    ctx.globalAlpha = blink;
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('← → pilih arah  ·  ENTER / klik untuk menembak  ·  Arah: ' + AIM_LABELS[s.aim], CANVAS_W / 2, 268);
    ctx.globalAlpha = 1;
  }

  // Kick result banner.
  if (s.phase === 'result') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(20, 10, 40, 0.9)';
    ctx.strokeText(s.resultGoal ? 'GOL!' : 'DITEPIS!', CANVAS_W / 2, 300);
    ctx.fillStyle = s.resultGoal ? '#ffd166' : '#7ee0e0';
    ctx.fillText(s.resultGoal ? 'GOL!' : 'DITEPIS!', CANVAS_W / 2, 300);
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(s.resultText, CANVAS_W / 2, 344);
  }

  // Small line under the tally naming the defending keeper.
  if (s.phase === 'aim') {
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Kiper ' + defendingTeam.name + ' menjaga gawang — tebak arahnya!', CANVAS_W / 2, 600);
  }
}

function drawTally(ctx, team, tally, y) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(team.short + '  ' + tally.filter(Boolean).length, 330, y);
  for (let i = 0; i < KICKS_PER_TEAM; i++) {
    const x = 400 + i * 30;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    if (i < tally.length) {
      ctx.fillStyle = tally[i] ? '#7ee081' : '#e05a5a';
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.stroke();
    }
  }
}
