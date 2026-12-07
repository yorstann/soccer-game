// Derby Senja — match: the state machine, the clock, goals, halves,
// full-time, confetti and the deterministic screenshot presets.
// One clear job: what state the match is in and how it moves between them.

import {
  PITCH, PITCH_CX, PITCH_CY, HALF_SECONDS, GOAL_CELEBRATION_SECONDS,
  COUNTDOWN_SECONDS, HOME, AWAY, mulberry32, clamp,
} from './config.js';
import { createTeam, resetPositions, nearestOutfieldPlayer, updateControlledPlayer, updateAiPlayer, tryTackle, separatePlayers } from './players.js';
import { createBall, giveBall, passBall, shootBall, updateBall } from './ball.js';
import { drawBackdrop, drawPitch } from './pitch.js';
import {
  drawScoreboard, drawPlayer, drawBall, drawConfetti, drawGoalBanner,
  drawMenu, drawCountdown, drawHalfTime, drawFullTime, drawPaused,
  drawHelpOverlay, drawBottomHint,
} from './render.js';

const CONFETTI_COLORS = ['#ffd166', '#ff7a1a', '#0e9aa8', '#ffffff', '#e07a5f'];

export function createMatch(sound) {
  return {
    state: 'menu', // menu | countdown | play | goal | halftime | fulltime | paused
    stateBeforePause: 'play',
    homeGoals: 0,
    awayGoals: 0,
    half: 1,
    clock: HALF_SECONDS,
    countdown: COUNTDOWN_SECONDS,
    stateTimer: 0,
    time: 0,
    excitement: 0,
    goalScorer: null,
    goalBanner: '',
    confetti: [],
    frozen: false,
    showHelp: false,
    muted: false,
    sound,
    homePlayers: createTeam(HOME, 0),
    awayPlayers: createTeam(AWAY, 10),
    ball: createBall(),
    controlled: null,
    passReceiver: null,
  };
}

export function startKickoff(match) {
  resetPositions(match.homePlayers, match.awayPlayers, match.ball);
  // Kickoff from the centre spot: the midfielder takes it.
  const kickoffPlayer = match.homePlayers[3];
  kickoffPlayer.x = PITCH_CX - 24;
  kickoffPlayer.y = PITCH_CY;
  giveBall(match.ball, kickoffPlayer);
  match.controlled = kickoffPlayer;
  kickoffPlayer.controlled = true;
  match.state = 'countdown';
  match.countdown = COUNTDOWN_SECONDS;
  match.stateTimer = 0;
}

function spawnConfetti(match, seed) {
  const random = mulberry32(seed);
  match.confetti = [];
  for (let i = 0; i < 140; i++) {
    match.confetti.push({
      x: PITCH_CX + (random() - 0.5) * 420,
      y: PITCH_CY + (random() - 0.5) * 260,
      vx: (random() - 0.5) * 120,
      vy: -60 - random() * 160,
      rotation: random() * Math.PI * 2,
      spin: (random() - 0.5) * 8,
      color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)],
      life: 2.4,
    });
  }
}

function onGoal(match, side) {
  const scoringTeam = side === 'home' ? HOME : AWAY;
  if (side === 'home') match.homeGoals += 1;
  else match.awayGoals += 1;
  match.goalScorer = scoringTeam;
  match.goalBanner = scoringTeam.name + ' mencetak gol!  ' + match.homeGoals + ' - ' + match.awayGoals;
  match.state = 'goal';
  match.stateTimer = 0;
  match.excitement = 1;
  spawnConfetti(match, 1000 + match.homeGoals * 7 + match.awayGoals * 13);
  match.sound.playCheer();
  match.sound.playWhistle(1);
  match.ball.owner = null;
  if (match.ball) {
    match.ball.vx = 0;
    match.ball.vy = 0;
  }
}

function endHalf(match) {
  match.sound.playWhistle(2);
  if (match.half === 1) {
    match.half = 2;
    match.clock = HALF_SECONDS;
    match.state = 'halftime';
    match.stateTimer = 0;
  } else {
    match.state = 'fulltime';
    match.stateTimer = 0;
    match.sound.playWhistle(3);
  }
}

function switchControl(match, toPlayer) {
  if (match.controlled) match.controlled.controlled = false;
  match.controlled = toPlayer;
  if (toPlayer) toPlayer.controlled = true;
}

export function updateMatch(match, input, dt) {
  match.time += dt;
  const actions = input.consumeActions();

  if (actions.mute) {
    match.muted = match.sound.toggleMute();
  }
  if (actions.help && match.state !== 'menu') {
    match.showHelp = !match.showHelp;
  }

  // Confetti always falls, even while the match waits.
  for (const p of match.confetti) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.rotation += p.spin * dt;
    p.life -= dt;
  }
  match.confetti = match.confetti.filter((p) => p.life > 0 && p.y < 640);
  if (match.state !== 'goal') match.excitement = Math.max(0, match.excitement - dt * 0.4);

  switch (match.state) {
    case 'menu': {
      if (actions.confirm) {
        match.sound.ensureContext();
        match.sound.playClick();
        startKickoff(match);
      }
      break;
    }
    case 'countdown': {
      match.stateTimer += dt;
      match.countdown = COUNTDOWN_SECONDS - Math.floor(match.stateTimer);
      if (match.stateTimer >= COUNTDOWN_SECONDS) {
        match.state = 'play';
        match.stateTimer = 0;
        match.sound.playWhistle(1);
      }
      break;
    }
    case 'play': {
      if (actions.pause) {
        match.stateBeforePause = 'play';
        match.state = 'paused';
        break;
      }
      if (actions.restart) {
        match.homeGoals = 0;
        match.awayGoals = 0;
        match.half = 1;
        match.clock = HALF_SECONDS;
        startKickoff(match);
        break;
      }

      // Clock runs down; the half ends at zero.
      match.clock -= dt;
      if (match.clock <= 0) {
        match.clock = 0;
        endHalf(match);
        break;
      }

      // The controlled player is the home outfielder nearest the ball.
      const nearest = nearestOutfieldPlayer(match.homePlayers, match.ball.x, match.ball.y);
      if (nearest && nearest !== match.controlled && match.ball.owner !== match.controlled) {
        switchControl(match, nearest);
      }
      if (actions.switch && match.ball.owner !== match.controlled) {
        const next = nearestOutfieldPlayer(
          match.homePlayers.filter((p) => p !== match.controlled),
          match.ball.x, match.ball.y,
        );
        if (next) switchControl(match, next);
      }

      // Human actions with the ball.
      const controlled = match.controlled;
      if (controlled) {
        if (actions.pass && match.ball.owner === controlled) {
          const receiver = passBall(match.ball, controlled, match.homePlayers);
          if (receiver) {
            match.passReceiver = receiver;
            receiver.passTarget = true;
            match.sound.playKick(0.4);
            switchControl(match, receiver);
          }
        }
        if (actions.shoot && match.ball.owner === controlled) {
          const power = clamp(1 - Math.abs(controlled.y - PITCH_CY) / 400, 0.35, 1);
          shootBall(match.ball, controlled, power);
          match.sound.playKick(1);
        }
        if (actions.tackle) {
          tryTackle(controlled, match.ball);
        }
      }

      // Update every player.
      for (const p of match.homePlayers) {
        p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
        if (p === match.controlled) updateControlledPlayer(p, input, dt);
        else updateAiPlayer(p, match.homePlayers, match.awayPlayers, match.ball, dt, match.time);
        if (p.aiWantsShot && match.ball.owner === p) {
          shootBall(match.ball, p, 0.8);
          match.sound.playKick(0.9);
          p.aiWantsShot = false;
        }
        if (p.aiWantsPass && match.ball.owner === p) {
          passBall(match.ball, p, match.homePlayers);
          p.aiWantsPass = false;
        }
      }
      for (const p of match.awayPlayers) {
        p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
        updateAiPlayer(p, match.awayPlayers, match.homePlayers, match.ball, dt, match.time);
        if (p.aiWantsShot && match.ball.owner === p) {
          shootBall(match.ball, p, 0.8);
          match.sound.playKick(0.9);
          p.aiWantsShot = false;
        }
        if (p.aiWantsPass && match.ball.owner === p) {
          passBall(match.ball, p, match.awayPlayers);
          p.aiWantsPass = false;
        }
        // Away players tackle the carrier when close.
        if (match.ball.owner && match.ball.owner.team === HOME) {
          tryTackle(p, match.ball);
        }
      }

      // Clear the receiver highlight once the pass arrives.
      if (match.passReceiver && match.ball.owner === match.passReceiver) {
        match.passReceiver.passTarget = false;
        match.passReceiver = null;
      }
      if (match.passReceiver && !match.ball.owner && match.ball.speed < 60) {
        match.passReceiver.passTarget = false;
        match.passReceiver = null;
      }

      separatePlayers(match.homePlayers.concat(match.awayPlayers));
      updateBall(match.ball, match.homePlayers, match.awayPlayers, dt, (side) => onGoal(match, side));
      break;
    }
    case 'goal': {
      match.stateTimer += dt;
      if (match.stateTimer >= GOAL_CELEBRATION_SECONDS) {
        startKickoff(match);
      }
      break;
    }
    case 'halftime': {
      match.stateTimer += dt;
      if (match.stateTimer >= 3) {
        startKickoff(match);
      }
      break;
    }
    case 'fulltime': {
      if (actions.restart || actions.confirm) {
        match.homeGoals = 0;
        match.awayGoals = 0;
        match.half = 1;
        match.clock = HALF_SECONDS;
        startKickoff(match);
      }
      break;
    }
    case 'paused': {
      if (actions.pause) match.state = match.stateBeforePause;
      if (actions.restart) {
        match.homeGoals = 0;
        match.awayGoals = 0;
        match.half = 1;
        match.clock = HALF_SECONDS;
        startKickoff(match);
      }
      break;
    }
    default:
      break;
  }
}

export function renderMatch(ctx, match) {
  drawBackdrop(ctx, match.time);
  drawPitch(ctx, match.time, match.excitement);
  const scoreboardMatch = {
    homeGoals: match.homeGoals,
    awayGoals: match.awayGoals,
    clock: match.clock,
    halfLabel: match.half === 1 ? 'BABAK 1' : 'BABAK 2',
    controlledStamina: match.controlled ? match.controlled.stamina : 100,
    muted: match.muted,
  };
  drawScoreboard(ctx, scoreboardMatch);

  if (match.state !== 'menu') {
    for (const p of match.homePlayers) drawPlayer(ctx, p, match.time);
    for (const p of match.awayPlayers) drawPlayer(ctx, p, match.time);
    drawBall(ctx, match.ball);
    drawConfetti(ctx, match.confetti);
  } else {
    // The menu shows both teams lined up behind the title overlay.
    for (const p of match.homePlayers) drawPlayer(ctx, p, match.time);
    for (const p of match.awayPlayers) drawPlayer(ctx, p, match.time);
    drawBall(ctx, match.ball);
  }

  if (match.state === 'menu') drawMenu(ctx, match.time);
  else if (match.state === 'countdown') drawCountdown(ctx, Math.max(1, match.countdown));
  else if (match.state === 'goal') drawGoalBanner(ctx, match.goalBanner, match.time);
  else if (match.state === 'halftime') drawHalfTime(ctx, scoreboardMatch);
  else if (match.state === 'fulltime') drawFullTime(ctx, scoreboardMatch);
  else if (match.state === 'paused') drawPaused(ctx);

  if (match.state === 'play') drawBottomHint(ctx);
  if (match.showHelp) drawHelpOverlay(ctx);
}

// Deterministic screenshot presets, driven by ?shot=...&seed=...
// The game freezes after the preset is staged, so renders are reproducible.
export function applyShotPreset(match, shot, seed) {
  const random = mulberry32(seed || 1);
  match.frozen = true;
  if (shot === 'start') {
    match.state = 'menu';
    return;
  }
  if (shot === 'play') {
    match.state = 'play';
    match.homeGoals = 1;
    match.awayGoals = 0;
    match.half = 1;
    match.clock = 34;
    // A pass travelling across midfield, receiver highlighted.
    const passer = match.homePlayers[3];
    const receiver = match.homePlayers[4];
    passer.x = PITCH_CX - 120;
    passer.y = PITCH_CY + 40;
    receiver.x = PITCH_CX + 150;
    receiver.y = PITCH_CY - 90;
    receiver.passTarget = true;
    match.passReceiver = receiver;
    match.ball.owner = null;
    match.ball.x = PITCH_CX - 40;
    match.ball.y = PITCH_CY - 10;
    match.ball.vx = 420;
    match.ball.vy = -120;
    match.ball.z = 0.2;
    match.ball.trail = [];
    for (let i = 0; i < 8; i++) {
      match.ball.trail.push({ x: match.ball.x - i * 14, y: match.ball.y + i * 4, z: 0.1 });
    }
    match.controlled = passer;
    passer.controlled = true;
    // Opponents pressing, keeper set.
    match.awayPlayers[3].x = PITCH_CX + 60;
    match.awayPlayers[3].y = PITCH_CY + 60;
    match.awayPlayers[4].x = PITCH_CX + 220;
    match.awayPlayers[4].y = PITCH_CY - 40;
    void random;
    return;
  }
  if (shot === 'goal') {
    match.state = 'goal';
    match.homeGoals = 2;
    match.awayGoals = 1;
    match.half = 2;
    match.clock = 21;
    match.goalBanner = 'Senja FC mencetak gol!  2 - 1';
    match.excitement = 1;
    match.ball.x = PITCH.x + PITCH.w - 8;
    match.ball.y = PITCH_CY + 10;
    match.ball.z = 0.2;
    match.ball.owner = null;
    spawnConfetti(match, seed || 7);
    return;
  }
  if (shot === 'end') {
    match.state = 'fulltime';
    match.homeGoals = 3;
    match.awayGoals = 2;
    match.half = 2;
    match.clock = 0;
    return;
  }
}
