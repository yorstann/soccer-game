// Derby Senja — entrypoint: canvas setup, the game loop, and the
// ?shot= preset hook used for deterministic screenshots.
// One clear job: start the match and keep it running at 60 frames a second.

import { CANVAS_W, CANVAS_H } from './config.js';
import { SoundBoard } from './audio.js';
import { createInput } from './input.js';
import { createMatch, updateMatch, renderMatch, applyShotPreset } from './game.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const sound = new SoundBoard();
const input = createInput(canvas);
const match = createMatch(sound);

// Screenshot presets: ?shot=start|play|goal|end&seed=1 freezes a staged state.
// Normal play (no ?shot=) starts at the menu.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const seed = Number(params.get('seed') || '1');
  applyShotPreset(match, shot, seed);
}

let lastTime = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!match.frozen) updateMatch(match, input, dt);
  renderMatch(ctx, match);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Expose the match for headless playtests (window.__derby).
window.__derby = { match, input, sound };
