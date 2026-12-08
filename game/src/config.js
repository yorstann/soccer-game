// Derby Senja — configuration: pitch geometry, teams, formations and helpers.
// One clear job: every number the rest of the game shares lives here.

export const CANVAS_W = 960;
export const CANVAS_H = 640;

export const HUD_H = 54;

// Pitch rectangle (the white lines), in canvas pixels.
export const PITCH = { x: 64, y: 74, w: 832, h: 508 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

// Goal mouths: centred on the pitch's vertical middle, on each end line.
export const GOAL_HALF = 70; // half-height of the mouth
export const GOAL_DEPTH = 26;
export const GOAL_TOP = PITCH_CY - GOAL_HALF;
export const GOAL_BOTTOM = PITCH_CY + GOAL_HALF;

// Match: two 60-second halves.
export const HALF_SECONDS = 60;
export const GOAL_CELEBRATION_SECONDS = 2.6;
export const COUNTDOWN_SECONDS = 3;

// Teams: original names, original kits.
export const HOME = {
  key: 'home',
  name: 'Senja FC',
  short: 'SEN',
  shirt: '#ff7a1a',
  shirtDark: '#d95f06',
  shorts: '#fff7e8',
  socks: '#ff7a1a',
  skin: '#8d5a3b',
  attackDir: 1, // attacks the right-hand goal
};
export const AWAY = {
  key: 'away',
  name: 'Pelabuhan Utd',
  short: 'PEL',
  shirt: '#0e9aa8',
  shirtDark: '#07707d',
  shorts: '#123043',
  socks: '#0e9aa8',
  skin: '#c98f5f',
  attackDir: -1, // attacks the left-hand goal
};

// Formation spots, as fractions of the pitch from a team's own goal line
// (u: 0 = own goal line, 1 = opponent goal line; v: 0 = top, 1 = bottom).
// Roles: 0 goalkeeper, 1/2 defenders, 3 midfielder, 4 forward.
export const FORMATION = [
  { role: 'GK', u: 0.045, v: 0.5 },
  { role: 'DF', u: 0.28, v: 0.26 },
  { role: 'DF', u: 0.28, v: 0.74 },
  { role: 'MF', u: 0.52, v: 0.5 },
  { role: 'FW', u: 0.72, v: 0.5 },
];

export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;
export const WALK_SPEED = 175;
export const SPRINT_MULTIPLIER = 1.55;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_SECOND = 34;
export const STAMINA_REGEN_PER_SECOND = 22;

// Difficulty levels, picked on the menu: they scale the away side only,
// so the derby gets harder without changing how your own team feels.
export const DIFFICULTY = [
  { key: 'pemula', label: 'PEMULA', hint: 'lawan santai', aiSpeed: 0.86, aiShotDist: 165, keeperError: 1.6 },
  { key: 'pro', label: 'PRO', hint: 'lawan seimbang', aiSpeed: 1.0, aiShotDist: 210, keeperError: 1.0 },
  { key: 'legenda', label: 'LEGENDA', hint: 'lawan galak', aiSpeed: 1.14, aiShotDist: 250, keeperError: 0.6 },
];
export const DEFAULT_DIFFICULTY = 1;

// Set pieces: aiming turns at this rate; the away taker delivers on his own
// after this many seconds of aiming.
export const SETPIECE_AIM_SPEED = 2.6;
export const SETPIECE_AI_DELAY = 1.0;

// Charged shots: hold the shoot key to fill the ring (this many seconds to
// full), release to strike. A quick tap still shoots, at the floor power.
export const CHARGE_MAX_SECONDS = 0.7;
export const CHARGE_MIN_POWER = 0.55;

// Goal-cam: on a goal the camera zooms into the goal that was scored and
// the celebration plays in slow motion. The zoom holds this long, then eases
// back for the rest of the celebration.
export const GOAL_CAM_ZOOM = 1.35;
export const GOAL_CAM_HOLD_SECONDS = 1.6;
export const GOAL_SLOWMO = 0.45;

// A seeded random generator so screenshot presets are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

// Format seconds left as M:SS for the match clock.
export function formatClock(secondsLeft) {
  const total = Math.max(0, Math.ceil(secondsLeft));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes + ':' + String(seconds).padStart(2, '0');
}
