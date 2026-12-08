// Derby Senja — match: the state machine, the clock, goals, halves,
// full-time, confetti and the deterministic screenshot presets.
// One clear job: what state the match is in and how it moves between them.

import {
  PITCH, PITCH_CX, PITCH_CY, HALF_SECONDS, GOAL_CELEBRATION_SECONDS,
  COUNTDOWN_SECONDS, HOME, AWAY, DIFFICULTY, DEFAULT_DIFFICULTY,
  SETPIECE_AIM_SPEED, SETPIECE_AI_DELAY,
  CHARGE_MAX_SECONDS, CHARGE_MIN_POWER,
  GOAL_CAM_ZOOM, GOAL_CAM_HOLD_SECONDS, GOAL_SLOWMO, GOAL_DEPTH,
  CANVAS_W, CANVAS_H,
  mulberry32, clamp, distance, angleTo, formatClock,
} from './config.js';
import { createTeam, resetPositions, formationSpot, nearestOutfieldPlayer, updateControlledPlayer, updateAiPlayer, tryTackle, separatePlayers } from './players.js';
import { createBall, giveBall, passBall, passOptions, passThroughBall, shootBall, updateBall, deliverSetPiece } from './ball.js';
import { drawBackdrop, drawPitch } from './pitch.js';
import { createCommentary, say, latestLine } from './commentary.js';
import { beginShootout, updateShootout, drawShootout } from './shootout.js';
import {
  drawScoreboard, drawPlayer, drawBall, drawConfetti, drawGoalBanner,
  drawMenu, drawCountdown, drawHalfTime, drawFullTime, drawPaused,
  drawHelpOverlay, drawBottomHint, drawCommentaryTicker, drawSetpiece,
  drawChargeRing, drawPassLanes,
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
    commentary: createCommentary(),
    // Match stats for the full-time summary and Man of the Match.
    stats: { homeShots: 0, awayShots: 0, homeSaves: 0, awaySaves: 0, playerGoals: {}, playerPasses: {}, setPieces: { throwIns: 0, corners: 0, goalKicks: 0 } },
    shotInFlight: false,
    shootout: null,
    shootoutWinner: null,
    shootoutScore: '',
    // Difficulty picked on the menu; the set piece in progress, if any.
    difficulty: DEFAULT_DIFFICULTY,
    setpiece: null,
    menuPrevLeft: false,
    menuPrevRight: false,
    // Charged shot in progress: hold the shoot key to fill the ring.
    charging: false,
    charge: 0,
    // Goal-cam: the goal mouth the camera zooms into on a goal.
    goalFocus: null,
  };
}

function resetStats(match) {
  match.stats = { homeShots: 0, awayShots: 0, homeSaves: 0, awaySaves: 0, playerGoals: {}, playerPasses: {}, setPieces: { throwIns: 0, corners: 0, goalKicks: 0 } };
  match.shootoutWinner = null;
  match.shootoutScore = '';
}

export function startKickoff(match) {
  resetPositions(match.homePlayers, match.awayPlayers, match.ball);
  match.setpiece = null;
  // Opponents wait outside the centre circle at kickoff, as in real soccer:
  // otherwise the away midfielder stands on the spot and tackles instantly.
  for (const p of match.awayPlayers) {
    if (p.role === 'GK') continue;
    const d = distance(p.x, p.y, PITCH_CX, PITCH_CY);
    if (d < 80) {
      const angle = d < 1 ? 0 : angleTo(PITCH_CX, PITCH_CY, p.x, p.y);
      p.x = PITCH_CX + Math.cos(angle) * 80;
      p.y = PITCH_CY + Math.sin(angle) * 80;
    }
  }
  // A fresh match (0–0, first half) starts the stats over.
  if (match.homeGoals === 0 && match.awayGoals === 0 && match.half === 1) resetStats(match);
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
  if (match.homeGoals === 0 && match.awayGoals === 0 && match.half === 1) {
    say(match.commentary, '0:00', 'Kick-off! Senja FC memulai serangan dari tengah lapangan.');
  } else {
    say(match.commentary, formatClock(match.clock), 'Bola kembali ke tengah lapangan.');
  }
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
  const shooter = match.ball.lastTouch;
  if (shooter && shooter.team === scoringTeam) {
    match.stats.playerGoals[shooter.id] = (match.stats.playerGoals[shooter.id] || 0) + 1;
  }
  match.goalScorer = scoringTeam;
  match.goalBanner = scoringTeam.name + ' mencetak gol!  ' + match.homeGoals + ' - ' + match.awayGoals;
  // Goal-cam: the camera zooms into the goal that was just scored. The
  // focus sits a step infield of the mouth, so the frame stays mostly
  // pitch instead of empty sunset beyond the goal line.
  match.goalFocus = { x: side === 'home' ? PITCH.x + PITCH.w - 120 : PITCH.x + 120, y: PITCH_CY };
  match.state = 'goal';
  match.stateTimer = 0;
  match.excitement = 1;
  match.shotInFlight = false;
  match.charging = false;
  match.charge = 0;
  spawnConfetti(match, 1000 + match.homeGoals * 7 + match.awayGoals * 13);
  match.sound.playCheer();
  match.sound.playWhistle(1);
  say(match.commentary, formatClock(match.clock), 'GOOOL! ' + scoringTeam.name + ' mencetak gol! ' + match.homeGoals + '–' + match.awayGoals + '.');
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
    say(match.commentary, '0:00', 'Turun minum — ' + HOME.name + ' ' + match.homeGoals + '–' + match.awayGoals + ' ' + AWAY.name + '.');
  } else if (match.homeGoals === match.awayGoals) {
    // Level after two halves: the derby is decided from the penalty spot.
    say(match.commentary, '0:00', 'Skor imbang ' + match.homeGoals + '–' + match.awayGoals + ' — laga berlanjut ke adu penalti!');
    beginShootout(match);
  } else {
    match.state = 'fulltime';
    match.stateTimer = 0;
    match.sound.playWhistle(3);
    say(match.commentary, '0:00', 'Full time! ' + match.homeGoals + '–' + match.awayGoals + '.');
  }
}

function switchControl(match, toPlayer) {
  if (match.controlled) match.controlled.controlled = false;
  match.controlled = toPlayer;
  if (toPlayer) toPlayer.controlled = true;
}

const SETPIECE_LABELS = { throw: 'LEMPARAN KE DALAM', corner: 'TENDANGAN SUDUT', goalkick: 'TENDANGAN GAWANG' };
const SETPIECE_NOUNS = { throw: 'lemparan ke dalam', corner: 'tendangan sudut', goalkick: 'tendangan gawang' };

// The ball left the pitch: stop play, put the taker on the spot and let
// the teams set up for the restart. The clock waits while the ball is dead.
function beginSetPiece(match, kind, team, spot) {
  const takers = team === HOME ? match.homePlayers : match.awayPlayers;
  // Nearest outfield player takes it — the keeper takes a goal kick.
  let taker = null;
  if (kind === 'goalkick') {
    taker = takers[0];
  } else {
    let best = Infinity;
    for (const p of takers) {
      if (p.role === 'GK') continue;
      const d = distance(p.x, p.y, spot.x, spot.y);
      if (d < best) {
        best = d;
        taker = p;
      }
    }
  }
  // Both teams fall back to their shape around the dead ball, so the
  // restart reads as a set piece instead of a scramble.
  for (const players of [match.homePlayers, match.awayPlayers]) {
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p === taker) continue;
      const shape = formationSpot(p.team, i, spot.x, spot.y);
      p.x = shape.x;
      p.y = shape.y;
      p.vx = 0;
      p.vy = 0;
    }
  }
  // The taker stands a step infield from the ball.
  const infieldX = spot.x < PITCH_CX ? 18 : -18;
  const infieldY = spot.y < PITCH_CY ? 18 : -18;
  taker.x = clamp(spot.x + infieldX, PITCH.x + 14, PITCH.x + PITCH.w - 14);
  taker.y = clamp(spot.y + infieldY, PITCH.y + 14, PITCH.y + PITCH.h - 14);
  taker.vx = 0;
  taker.vy = 0;
  // Default aim: toward the penalty area the taker's team attacks.
  const goalX = team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
  const aimTarget = kind === 'corner'
    ? { x: goalX - team.attackDir * 90, y: PITCH_CY - 24 }
    : kind === 'goalkick'
      ? { x: spot.x + team.attackDir * 320, y: PITCH_CY }
      : { x: spot.x + team.attackDir * 220, y: PITCH_CY };
  match.ball.owner = null;
  match.ball.x = spot.x;
  match.ball.y = spot.y;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.z = 0;
  match.ball.vz = 0;
  match.ball.trail = [];
  match.setpiece = {
    kind,
    team,
    taker,
    spot: { x: spot.x, y: spot.y },
    aim: angleTo(spot.x, spot.y, aimTarget.x, aimTarget.y),
    phaseTimer: 0,
  };
  match.state = 'setpiece';
  match.stateTimer = 0;
  match.shotInFlight = false;
  match.stats.setPieces[kind === 'throw' ? 'throwIns' : kind === 'corner' ? 'corners' : 'goalKicks'] += 1;
  if (team === HOME) switchControl(match, taker);
  else taker.controlled = false;
  match.sound.playWhistle(1);
  say(match.commentary, formatClock(match.clock), SETPIECE_LABELS[kind] + ' — ' + team.name + '.');
}

function deliverFromSetPiece(match, driven) {
  const s = match.setpiece;
  deliverSetPiece(match.ball, s.spot, s.aim, s.kind, driven);
  match.sound.playKick(driven ? 1 : 0.6);
  say(match.commentary, formatClock(match.clock), s.team.name + ' mengeksekusi ' + SETPIECE_NOUNS[s.kind] + '.');
  match.setpiece = null;
  match.state = 'play';
  match.stateTimer = 0;
}

// Aim the delivery with left/right, then put the ball back in play.
// The away taker delivers on his own after a short pause.
function updateSetPiece(match, actions, input, dt) {
  const s = match.setpiece;
  if (!s) {
    match.state = 'play';
    return;
  }
  s.phaseTimer += dt;
  if (s.team === HOME) {
    if (input.left) s.aim -= SETPIECE_AIM_SPEED * dt;
    if (input.right) s.aim += SETPIECE_AIM_SPEED * dt;
    if (actions.mousePass) {
      s.aim = angleTo(s.spot.x, s.spot.y, input.mouseX, input.mouseY);
      deliverFromSetPiece(match, false);
      return;
    }
    if (actions.pass) {
      deliverFromSetPiece(match, false);
      return;
    }
    if (actions.shoot) {
      deliverFromSetPiece(match, true);
      return;
    }
  } else if (s.phaseTimer >= SETPIECE_AI_DELAY) {
    deliverFromSetPiece(match, false);
  }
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

  // Confetti always falls, even while the match waits. During a goal the
  // celebration plays in slow motion, so the eruption reads on screen.
  const confettiDt = match.state === 'goal' ? dt * GOAL_SLOWMO : dt;
  for (const p of match.confetti) {
    p.x += p.vx * confettiDt;
    p.y += p.vy * confettiDt;
    p.vy += 260 * confettiDt;
    p.rotation += p.spin * confettiDt;
    p.life -= confettiDt;
  }
  match.confetti = match.confetti.filter((p) => p.life > 0 && p.y < 640);
  if (match.state !== 'goal') match.excitement = Math.max(0, match.excitement - dt * 0.4);

  switch (match.state) {
    case 'menu': {
      // Difficulty: left/right cycles the level, 1/2/3 jumps straight to it.
      if (input.left && !match.menuPrevLeft) {
        match.difficulty = (match.difficulty + DIFFICULTY.length - 1) % DIFFICULTY.length;
        match.sound.playClick();
      }
      if (input.right && !match.menuPrevRight) {
        match.difficulty = (match.difficulty + 1) % DIFFICULTY.length;
        match.sound.playClick();
      }
      match.menuPrevLeft = input.left;
      match.menuPrevRight = input.right;
      if (actions.diff >= 0 && actions.diff !== match.difficulty) {
        match.difficulty = actions.diff;
        match.sound.playClick();
      }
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
        // Charged shot: holding the shoot key fills the ring around the
        // striker; releasing strikes. A quick tap still shoots, at the
        // floor power, so the old one-touch shot still works.
        if (actions.shoot && match.ball.owner === controlled && !match.charging) {
          match.charging = true;
          match.charge = 0;
        }
        if (match.charging) {
          if (match.ball.owner !== controlled) {
            match.charging = false; // the ball was taken: the charge dies
            match.charge = 0;
          } else if (actions.shootReleased) {
            const power = CHARGE_MIN_POWER + (1 - CHARGE_MIN_POWER) * match.charge;
            shootBall(match.ball, controlled, power);
            match.stats.homeShots += 1;
            match.shotInFlight = true;
            match.sound.playKick(1);
            match.charging = false;
            match.charge = 0;
            if (power > 0.85) {
              say(match.commentary, formatClock(match.clock), 'Tembakan keras! Bola melesat ke gawang!');
            }
          } else if (actions.shootHeld) {
            match.charge = Math.min(1, match.charge + dt / CHARGE_MAX_SECONDS);
          }
        }
        if (actions.pass && match.ball.owner === controlled) {
          const receiver = passBall(match.ball, controlled, match.homePlayers);
          if (receiver) {
            match.passReceiver = receiver;
            receiver.passTarget = true;
            match.sound.playKick(0.4);
            match.stats.playerPasses[controlled.id] = (match.stats.playerPasses[controlled.id] || 0) + 1;
            switchControl(match, receiver);
          }
          match.charging = false;
          match.charge = 0;
        }
        if (actions.tackle) {
          if (tryTackle(controlled, match.ball)) {
            say(match.commentary, formatClock(match.clock), 'Tackle keras merebut bola!');
          }
          match.charging = false;
          match.charge = 0;
        }
      }

      // Update every player.
      const diff = DIFFICULTY[match.difficulty];
      for (const p of match.homePlayers) {
        p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
        if (p === match.controlled) {
          // A charging striker plants his feet to strike — the ring fills
          // while he stands, so the charge is a visible risk.
          if (match.charging) {
            p.vx = 0;
            p.vy = 0;
          } else {
            updateControlledPlayer(p, input, dt);
          }
        } else updateAiPlayer(p, match.homePlayers, match.awayPlayers, match.ball, dt, match.time, diff);
        if (p.aiWantsShot && match.ball.owner === p) {
          shootBall(match.ball, p, 0.8);
          match.stats.homeShots += 1;
          match.shotInFlight = true;
          match.sound.playKick(0.9);
          p.aiWantsShot = false;
        }
        if (p.aiWantsPass && match.ball.owner === p) {
          const receiver = passBall(match.ball, p, match.homePlayers);
          if (receiver) match.stats.playerPasses[p.id] = (match.stats.playerPasses[p.id] || 0) + 1;
          p.aiWantsPass = false;
        }
        if (p.aiWantsThroughPass && match.ball.owner === p) {
          const receiver = passThroughBall(match.ball, p, match.homePlayers, match.awayPlayers)
            || passBall(match.ball, p, match.homePlayers);
          if (receiver) {
            match.stats.playerPasses[p.id] = (match.stats.playerPasses[p.id] || 0) + 1;
            say(match.commentary, formatClock(match.clock), 'Umpan terobosan ke ruang kosong!');
          }
          p.aiWantsThroughPass = false;
        }
      }
      for (const p of match.awayPlayers) {
        p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
        updateAiPlayer(p, match.awayPlayers, match.homePlayers, match.ball, dt, match.time, diff);
        if (p.aiWantsShot && match.ball.owner === p) {
          shootBall(match.ball, p, 0.8);
          match.stats.awayShots += 1;
          match.shotInFlight = true;
          match.sound.playKick(0.9);
          p.aiWantsShot = false;
        }
        if (p.aiWantsPass && match.ball.owner === p) {
          const receiver = passBall(match.ball, p, match.awayPlayers);
          if (receiver) match.stats.playerPasses[p.id] = (match.stats.playerPasses[p.id] || 0) + 1;
          p.aiWantsPass = false;
        }
        if (p.aiWantsThroughPass && match.ball.owner === p) {
          const receiver = passThroughBall(match.ball, p, match.awayPlayers, match.homePlayers)
            || passBall(match.ball, p, match.awayPlayers);
          if (receiver) match.stats.playerPasses[p.id] = (match.stats.playerPasses[p.id] || 0) + 1;
          p.aiWantsThroughPass = false;
        }
        // Away players tackle the carrier when close.
        if (match.ball.owner && match.ball.owner.team === HOME) {
          if (tryTackle(p, match.ball)) {
            say(match.commentary, formatClock(match.clock), 'Tackle keras merebut bola!');
          }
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
      updateBall(match.ball, match.homePlayers, match.awayPlayers, dt,
        (side) => onGoal(match, side),
        (kind, team, spot) => beginSetPiece(match, kind, team, spot));
      // A shot in flight ends as a save the moment a keeper gets a touch.
      if (match.shotInFlight) {
        if (match.ball.lastTouch && match.ball.lastTouch.role === 'GK') {
          const keeperTeam = match.ball.lastTouch.team;
          if (keeperTeam === HOME) match.stats.homeSaves += 1;
          else match.stats.awaySaves += 1;
          say(match.commentary, formatClock(match.clock), 'Penyelamatan gemilang kiper ' + keeperTeam.name + '!');
          match.shotInFlight = false;
        } else if (match.ball.owner || match.ball.speed < 100) {
          match.shotInFlight = false;
        }
      }
      break;
    }
    case 'shootout': {
      if (actions.pause) {
        match.stateBeforePause = 'shootout';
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
      updateShootout(match, actions, input, dt);
      break;
    }
    case 'setpiece': {
      if (actions.pause) {
        match.stateBeforePause = 'setpiece';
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
      updateSetPiece(match, actions, input, dt);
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

// Goal-cam: how far the camera is zoomed into the scored goal right now.
// Full zoom through the hold, then it eases back for the rest of the party.
// Exported for the logic checks.
export function goalCamZoom(match) {
  if (match.state !== 'goal' || !match.goalFocus) return 1;
  const t = match.stateTimer;
  if (t < GOAL_CAM_HOLD_SECONDS) return GOAL_CAM_ZOOM;
  const remaining = GOAL_CELEBRATION_SECONDS - GOAL_CAM_HOLD_SECONDS;
  return 1 + (GOAL_CAM_ZOOM - 1) * Math.max(0, 1 - (t - GOAL_CAM_HOLD_SECONDS) / remaining);
}

// Goal-cam framing: the zoomed viewport must never show bare backdrop.
// The camera window is clamped inside the framing bounds — the pitch plus
// the goal nets on each end (the nets are drawn furniture, part of the
// goal the camera is showing) — so the frame stays full of grass, with
// the scored goal at the edge of the frame instead of floating in sky.
// v4's unclamped focus put the window up to 235px past the goal line,
// leaving the right third of the frame as empty sunset gradient. At zoom 1
// the window is wider than the bounds, so the focus simply centres.
// Exported for the logic checks.
export function clampGoalCamFocus(focus, zoom) {
  const viewW = CANVAS_W / zoom;
  const viewH = CANVAS_H / zoom;
  const minX = PITCH.x - GOAL_DEPTH;
  const maxX = PITCH.x + PITCH.w + GOAL_DEPTH;
  const minY = PITCH.y;
  const maxY = PITCH.y + PITCH.h;
  const cx = viewW >= maxX - minX
    ? (minX + maxX) / 2
    : clamp(focus.x, minX + viewW / 2, maxX - viewW / 2);
  const cy = viewH >= maxY - minY
    ? (minY + maxY) / 2
    : clamp(focus.y, minY + viewH / 2, maxY - viewH / 2);
  return { x: cx, y: cy };
}

export function renderMatch(ctx, match) {
  drawBackdrop(ctx, match.time);
  const scoreboardMatch = {
    homeGoals: match.homeGoals,
    awayGoals: match.awayGoals,
    clock: match.clock,
    halfLabel: match.half === 1 ? 'BABAK 1' : 'BABAK 2',
    controlledStamina: match.controlled ? match.controlled.stamina : 100,
    muted: match.muted,
  };

  // The pitch layer zooms into the scored goal during a goal celebration;
  // the scoreboard and banners stay put on top of it. The focus is
  // clamped so the zoomed window never leaves the pitch (see
  // clampGoalCamFocus): an unclamped focus showed bare sunset gradient.
  const zoom = goalCamZoom(match);
  const focus = clampGoalCamFocus(
    match.goalFocus || { x: CANVAS_W / 2, y: CANVAS_H / 2 },
    zoom,
  );
  ctx.save();
  if (zoom !== 1) {
    ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-focus.x, -focus.y);
  }
  drawPitch(ctx, match.time, match.excitement);

  if (match.state !== 'menu') {
    // Pass lanes live on the grass, under the players.
    if (match.state === 'play' && match.ball.owner === match.controlled && match.controlled) {
      drawPassLanes(ctx, match.ball, match.controlled, match.homePlayers, match.awayPlayers);
    }
    if (match.state === 'shootout' && match.shootout) {
      // The shootout shows only the kicker, the keeper and the ball.
      drawPlayer(ctx, match.shootout.kicker, match.time);
      drawPlayer(ctx, match.shootout.keeper, match.time);
    } else {
      for (const p of match.homePlayers) drawPlayer(ctx, p, match.time);
      for (const p of match.awayPlayers) drawPlayer(ctx, p, match.time);
    }
    drawBall(ctx, match.ball);
    drawConfetti(ctx, match.confetti);
    // The charge ring wraps the striker, on top of everything on the pitch.
    if (match.state === 'play' && match.charging && match.controlled) {
      drawChargeRing(ctx, match.controlled, match.charge, match.time);
    }
  } else {
    // The menu shows both teams lined up behind the title overlay.
    for (const p of match.homePlayers) drawPlayer(ctx, p, match.time);
    for (const p of match.awayPlayers) drawPlayer(ctx, p, match.time);
    drawBall(ctx, match.ball);
  }
  ctx.restore();

  drawScoreboard(ctx, scoreboardMatch);

  if (match.state === 'menu') drawMenu(ctx, match.time, match.difficulty);
  else if (match.state === 'countdown') drawCountdown(ctx, Math.max(1, match.countdown));
  else if (match.state === 'goal') drawGoalBanner(ctx, match.goalBanner, match.time);
  else if (match.state === 'halftime') drawHalfTime(ctx, scoreboardMatch);
  else if (match.state === 'shootout') drawShootout(ctx, match, match.time);
  else if (match.state === 'setpiece' && match.setpiece) drawSetpiece(ctx, match, match.time);
  else if (match.state === 'fulltime') drawFullTime(ctx, match);
  else if (match.state === 'paused') drawPaused(ctx);

  // The commentary ticker narrates play, goals, set pieces and the shootout.
  if ((match.state === 'play' || match.state === 'goal' || match.state === 'setpiece' || match.state === 'shootout') && latestLine(match.commentary)) {
    drawCommentaryTicker(ctx, latestLine(match.commentary));
  }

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
    // The carrier holds the ball at midfield: two pass lanes open ahead,
    // the forward making a through-ball run into space.
    const carrier = match.homePlayers[3];
    const runner = match.homePlayers[4];
    const winger = match.homePlayers[2];
    carrier.x = PITCH_CX - 110;
    carrier.y = PITCH_CY + 30;
    carrier.facing = 0;
    runner.x = PITCH_CX + 170;
    runner.y = PITCH_CY - 80;
    runner.passTarget = true;
    // The winger drops behind the carrier, so the forward is the
    // through-ball runner and the lanes read as winger + forward.
    winger.x = PITCH_CX - 160;
    winger.y = PITCH_CY + 120;
    match.passReceiver = runner;
    giveBall(match.ball, carrier);
    match.controlled = carrier;
    carrier.controlled = true;
    // Opponents pressing, keeper set.
    match.awayPlayers[3].x = PITCH_CX - 40;
    match.awayPlayers[3].y = PITCH_CY + 90;
    match.awayPlayers[4].x = PITCH_CX + 260;
    match.awayPlayers[4].y = PITCH_CY + 10;
    say(match.commentary, '0:34', 'Umpan terobosan menembus pertahanan Pelabuhan!');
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
    match.goalScorer = HOME;
    // Goal-cam: the shot is staged mid-zoom on the goal that was scored.
    match.goalFocus = { x: PITCH.x + PITCH.w - 120, y: PITCH_CY };
    match.excitement = 1;
    match.ball.x = PITCH.x + PITCH.w - 8;
    match.ball.y = PITCH_CY + 10;
    match.ball.z = 0.2;
    match.ball.owner = null;
    spawnConfetti(match, seed || 7);
    // Freeze mid-wave so the crowd eruption reads in the still image.
    match.time = 1.5;
    say(match.commentary, '0:21', 'GOOOL! Senja FC mencetak gol! 2–1.');
    return;
  }
  if (shot === 'setpiece') {
    // A corner for Senja FC: taker set, aim arrow pointing at the box.
    match.state = 'play';
    match.homeGoals = 1;
    match.awayGoals = 1;
    match.half = 2;
    match.clock = 18;
    const spot = { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h };
    beginSetPiece(match, 'corner', HOME, spot);
    match.setpiece.aim = angleTo(spot.x, spot.y, PITCH.x + PITCH.w - 90, PITCH_CY + 30);
    match.time = 0.6;
    say(match.commentary, '0:18', 'Tendangan sudut untuk Senja FC — arahkan dan eksekusi!');
    return;
  }
  if (shot === 'shootout') {
    // The decider: round 4, Senja FC ahead 3–2, home to kick.
    match.state = 'shootout';
    match.homeGoals = 2;
    match.awayGoals = 2;
    match.half = 2;
    match.clock = 0;
    match.shootout = {
      random: mulberry32(seed || 11),
      round: 4,
      turn: 'home',
      phase: 'aim',
      phaseTimer: 0,
      aim: 2,
      keeperDive: null,
      homeTally: [true, true, true],
      awayTally: [true, true, false],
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
    const s = match.shootout;
    s.kicker = match.homePlayers[4];
    s.keeper = match.awayPlayers[0];
    s.kicker.x = PITCH.x + PITCH.w - 150;
    s.kicker.y = PITCH_CY;
    s.kicker.facing = 0;
    s.kicker.controlled = true;
    s.keeper.x = PITCH.x + PITCH.w - 16;
    s.keeper.y = PITCH_CY;
    s.keeper.facing = Math.PI;
    s.ballFrom = { x: PITCH.x + PITCH.w - 130, y: PITCH_CY };
    s.ballTo = { x: PITCH.x + PITCH.w + 4, y: PITCH_CY - 48 };
    match.ball.owner = null;
    match.ball.x = s.ballFrom.x;
    match.ball.y = s.ballFrom.y;
    match.ball.z = 0;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.controlled = s.kicker;
    match.excitement = 1;
    say(match.commentary, 'PEN 4', 'Adu penalti! Ronde 4 — Senja FC 3–2.');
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
