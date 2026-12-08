// Derby Senja — rendering: players, ball, scoreboard, banners and screens.
// One clear job: everything drawn on the canvas each frame.

import {
  CANVAS_W, CANVAS_H, HUD_H, PITCH, PITCH_CX, PITCH_CY,
  GOAL_TOP, GOAL_BOTTOM, PLAYER_RADIUS, BALL_RADIUS,
  DIFFICULTY, formatClock, HOME, AWAY,
} from './config.js';
import { passOptions, findThroughBallTarget } from './ball.js';

export function drawScoreboard(ctx, match) {
  // Sunset scoreboard bar across the top.
  const bar = ctx.createLinearGradient(0, 0, 0, HUD_H);
  bar.addColorStop(0, '#241536');
  bar.addColorStop(1, '#3d1f4d');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, CANVAS_W, HUD_H);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, HUD_H - 2, CANVAS_W, 2);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Home side.
  ctx.fillStyle = HOME.shirt;
  ctx.fillRect(20, 10, 34, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(HOME.short, 37, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(HOME.name, 62, 24);

  // Score in the middle.
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(match.homeGoals + '  -  ' + match.awayGoals, CANVAS_W / 2, 24);

  // Away side.
  ctx.fillStyle = AWAY.shirt;
  ctx.fillRect(CANVAS_W - 54, 10, 34, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(AWAY.short, CANVAS_W - 37, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(AWAY.name, CANVAS_W - 62, 24);

  // Clock and half, under the score.
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatClock(match.clock) + '  ·  ' + match.halfLabel, CANVAS_W / 2, 44);

  // Stamina bar for the controlled player, bottom-left of the bar.
  const stamina = match.controlledStamina;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('SPRINT', 24, 44);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(70, 39, 110, 9);
  ctx.fillStyle = stamina > 30 ? '#7ee081' : '#ffb703';
  ctx.fillRect(70, 39, 110 * (stamina / 100), 9);

  // Mute state, bottom-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillText(match.muted ? 'M: SUARA MATI' : 'M: SUARA', CANVAS_W - 24, 44);
}

function drawPlayerShadow(ctx, x, y) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.9, 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawPlayer(ctx, player, time) {
  drawPlayerShadow(ctx, player.x, player.y);
  const team = player.team;

  // Controlled-player ring and arrow.
  if (player.controlled) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
    ctx.stroke();
    const bob = Math.sin(time * 6) * 3;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 16 + bob);
    ctx.lineTo(player.x - 6, player.y - PLAYER_RADIUS - 26 + bob);
    ctx.lineTo(player.x + 6, player.y - PLAYER_RADIUS - 26 + bob);
    ctx.closePath();
    ctx.fill();
  }

  // Body: shirt circle with a darker ring, shorts, head.
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.arc(player.x, player.y + 4, PLAYER_RADIUS - 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS - 1, 0, Math.PI * 2);
  ctx.stroke();

  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 1);

  // Facing tick.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS - 2), player.y + Math.sin(player.facing) * (PLAYER_RADIUS - 2));
  ctx.lineTo(player.x + Math.cos(player.facing) * (PLAYER_RADIUS + 5), player.y + Math.sin(player.facing) * (PLAYER_RADIUS + 5));
  ctx.stroke();

  // Receiver highlight for an incoming pass.
  if (player.passTarget) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 8);
    ctx.strokeStyle = 'rgba(255, 209, 102, ' + (0.5 + pulse * 0.5) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.x, player.y, PLAYER_RADIUS + 9, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawBall(ctx, ball) {
  // Motion trail: fading dots behind a fast ball.
  for (let i = 0; i < ball.trail.length; i++) {
    const point = ball.trail[i];
    const alpha = (i / ball.trail.length) * 0.35;
    ctx.fillStyle = 'rgba(255, 255, 255, ' + alpha + ')';
    ctx.beginPath();
    ctx.arc(point.x, point.y - point.z * 22, BALL_RADIUS * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shadow stays on the grass; the ball itself rises with z.
  const lift = ball.z * 22;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL_RADIUS, BALL_RADIUS * (1 - Math.min(0.4, ball.z * 0.1)), 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Black pentagon patches so the ball reads at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y - lift, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 5, ball.y - lift + 4, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 5, ball.y - lift - 3, 2, 0, Math.PI * 2);
  ctx.fill();
}

// The charged-shot ring: a gold ring around the striker that fills as the
// shot charges, flaring red at full charge.
export function drawChargeRing(ctx, player, charge, time) {
  const r = PLAYER_RADIUS + 11;
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.arc(player.x, player.y, r, 0, Math.PI * 2);
  ctx.stroke();
  const filled = charge >= 1;
  const pulse = filled ? 0.7 + 0.3 * Math.sin(time * 10) : 1;
  ctx.strokeStyle = filled ? 'rgba(255, 80, 40, ' + pulse + ')' : 'rgba(255, 209, 102, 0.95)';
  ctx.beginPath();
  ctx.arc(player.x, player.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, charge));
  ctx.stroke();
  if (filled) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff5028';
    ctx.fillText('MAX', player.x, player.y - PLAYER_RADIUS - 38);
  }
}

// Pass lanes: dashed lines from the carrier to the two best passing
// options, so the pass is a visible decision. A through-ball lane — a
// runner free in space ahead — gets a brighter line and an arrowhead at
// the point the ball is led to.
export function drawPassLanes(ctx, ball, passer, teammates, opponents) {
  const options = passOptions(passer, teammates).slice(0, 2);
  const through = findThroughBallTarget(passer, teammates, opponents);
  for (const mate of options) {
    const isThrough = through && through.mate === mate;
    ctx.strokeStyle = isThrough ? 'rgba(255, 209, 102, 0.95)' : 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = isThrough ? 3 : 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(mate.x, mate.y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (isThrough) {
      const angle = Math.atan2(through.lead.y - ball.y, through.lead.x - ball.x);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.95)';
      ctx.beginPath();
      ctx.moveTo(through.lead.x + Math.cos(angle) * 12, through.lead.y + Math.sin(angle) * 12);
      ctx.lineTo(through.lead.x + Math.cos(angle + 2.5) * 11, through.lead.y + Math.sin(angle + 2.5) * 11);
      ctx.lineTo(through.lead.x + Math.cos(angle - 2.5) * 11, through.lead.y + Math.sin(angle - 2.5) * 11);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function drawConfetti(ctx, particles) {
  for (const p of particles) {
    ctx.fillStyle = p.color;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.fillRect(-3, -2, 6, 4);
    ctx.restore();
  }
}

export function drawGoalBanner(ctx, banner, time) {
  const scale = 1 + 0.06 * Math.sin(time * 10);
  ctx.save();
  ctx.translate(CANVAS_W / 2, 200);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(30, 10, 50, 0.9)';
  ctx.strokeText('GOOOL!', 0, 0);
  ctx.fillStyle = '#ffd166';
  ctx.fillText('GOOOL!', 0, 0);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(banner, CANVAS_W / 2, 248);
}

const SETPIECE_LABELS = { throw: 'LEMPARAN KE DALAM', corner: 'TENDANGAN SUDUT', goalkick: 'TENDANGAN GAWANG' };

// The set-piece scene: a banner naming the restart, and a pulsing aim
// arrow from the ball so the delivery direction is a visible decision.
export function drawSetpiece(ctx, match, time) {
  const s = match.setpiece;
  if (!s) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(20, 10, 40, 0.9)';
  ctx.strokeText(SETPIECE_LABELS[s.kind], CANVAS_W / 2, 140);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(SETPIECE_LABELS[s.kind], CANVAS_W / 2, 140);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(s.team.name + ' mengeksekusi — #' + s.taker.number + ' di titik bola mati', CANVAS_W / 2, 176);

  // Aim arrow from the ball toward the delivery target.
  const len = 150;
  const ax = s.spot.x + Math.cos(s.aim) * len;
  const ay = s.spot.y + Math.sin(s.aim) * len;
  const pulse = 0.6 + 0.4 * Math.sin(time * 5);
  ctx.strokeStyle = 'rgba(255, 209, 102, ' + pulse + ')';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(s.spot.x, s.spot.y);
  ctx.lineTo(ax, ay);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 209, 102, ' + pulse + ')';
  ctx.beginPath();
  ctx.moveTo(ax + Math.cos(s.aim) * 14, ay + Math.sin(s.aim) * 14);
  ctx.lineTo(ax + Math.cos(s.aim + 2.5) * 12, ay + Math.sin(s.aim + 2.5) * 12);
  ctx.lineTo(ax + Math.cos(s.aim - 2.5) * 12, ay + Math.sin(s.aim - 2.5) * 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ax, ay, 10, 0, Math.PI * 2);
  ctx.stroke();

  // Hint line on the same dark strip the bottom hint uses in open play,
  // so it stays readable over the crowd stand.
  ctx.fillStyle = 'rgba(20, 10, 40, 0.6)';
  ctx.fillRect(0, CANVAS_H - 22, CANVAS_W, 22);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (s.team === HOME) {
    const blink = 0.6 + 0.4 * Math.sin(time * 4);
    ctx.globalAlpha = blink;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('← → atur arah  ·  Spasi eksekusi  ·  Enter tendangan keras', CANVAS_W / 2, CANVAS_H - 11);
    ctx.globalAlpha = 1;
  } else {
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText(s.team.name + ' bersiap mengeksekusi…', CANVAS_W / 2, CANVAS_H - 11);
  }
}

export function drawCentreText(ctx, lines, y) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let cursor = y;
  for (const line of lines) {
    ctx.font = line.font;
    ctx.fillStyle = line.color;
    if (line.stroke) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(20, 10, 40, 0.85)';
      ctx.strokeText(line.text, CANVAS_W / 2, cursor);
    }
    ctx.fillText(line.text, CANVAS_W / 2, cursor);
    cursor += line.gap;
  }
}

export function drawMenu(ctx, time, difficultyIndex) {
  const selected = difficultyIndex === undefined ? 1 : difficultyIndex;
  ctx.fillStyle = 'rgba(20, 10, 40, 0.55)';
  ctx.fillRect(0, HUD_H, CANVAS_W, CANVAS_H - HUD_H);
  drawCentreText(ctx, [
    { text: 'DERBY SENJA', font: 'bold 72px system-ui, sans-serif', color: '#ffd166', stroke: true, gap: 76 },
    { text: 'Derby matahari terbenam di pelabuhan  ·  Senja FC vs Pelabuhan Utd', font: '20px system-ui, sans-serif', color: '#ffffff', gap: 44 },
    { text: '5 lawan 5  ·  2 babak 60 detik  ·  Charge shot, terobosan, goal-cam, bola mati', font: '16px system-ui, sans-serif', color: '#ffe9a8', gap: 64 },
  ], 190);
  // Difficulty picker: three boxes, the selected one lit up.
  const boxW = 150;
  const boxH = 38;
  const gapX = 18;
  const totalW = boxW * 3 + gapX * 2;
  const startX = (CANVAS_W - totalW) / 2;
  const boxY = 386;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < DIFFICULTY.length; i++) {
    const x = startX + i * (boxW + gapX);
    const on = i === selected;
    ctx.fillStyle = on ? '#ffd166' : 'rgba(20, 10, 40, 0.65)';
    ctx.fillRect(x, boxY, boxW, boxH);
    ctx.lineWidth = on ? 3 : 2;
    ctx.strokeStyle = on ? '#ffffff' : 'rgba(255, 255, 255, 0.5)';
    ctx.strokeRect(x, boxY, boxW, boxH);
    ctx.fillStyle = on ? '#241536' : '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(DIFFICULTY[i].label, x + boxW / 2, boxY + boxH / 2 - 7);
    ctx.fillStyle = on ? '#241536' : 'rgba(255, 255, 255, 0.75)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(DIFFICULTY[i].hint, x + boxW / 2, boxY + boxH / 2 + 11);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('← → pilih level  ·  1 / 2 / 3 langsung', CANVAS_W / 2, boxY + boxH + 20);
  const blink = 0.55 + 0.45 * Math.sin(time * 4);
  ctx.globalAlpha = blink;
  drawCentreText(ctx, [
    { text: 'Tekan ENTER untuk kick-off', font: 'bold 26px system-ui, sans-serif', color: '#ffffff', stroke: true, gap: 0 },
  ], 484);
  ctx.globalAlpha = 1;
  drawCentreText(ctx, [
    { text: 'Gerak: WASD / Panah      Umpan: Spasi / Klik kiri      Tembak: tahan Enter / J, lepas = keras', font: '15px system-ui, sans-serif', color: '#e8e8e8', gap: 26 },
    { text: 'Sprint: Shift (stamina)      Tackle: X      Ganti pemain: Q      Jeda: P      Suara: M', font: '15px system-ui, sans-serif', color: '#e8e8e8', gap: 0 },
  ], 524);
}

export function drawCountdown(ctx, count) {
  ctx.fillStyle = 'rgba(20, 10, 40, 0.45)';
  ctx.fillRect(0, HUD_H, CANVAS_W, CANVAS_H - HUD_H);
  drawCentreText(ctx, [
    { text: String(count), font: 'bold 120px system-ui, sans-serif', color: '#ffd166', stroke: true, gap: 0 },
  ], CANVAS_H / 2);
}

export function drawHalfTime(ctx, match) {
  ctx.fillStyle = 'rgba(20, 10, 40, 0.6)';
  ctx.fillRect(0, HUD_H, CANVAS_W, CANVAS_H - HUD_H);
  drawCentreText(ctx, [
    { text: 'BABAK PERTAMA SELESAI', font: 'bold 44px system-ui, sans-serif', color: '#ffd166', stroke: true, gap: 60 },
    { text: HOME.name + ' ' + match.homeGoals + '  -  ' + match.awayGoals + ' ' + AWAY.name, font: 'bold 30px system-ui, sans-serif', color: '#ffffff', gap: 46 },
    { text: 'Istirahat sebentar — babak kedua segera dimulai', font: '17px system-ui, sans-serif', color: '#e8e8e8', gap: 0 },
  ], 260);
}

export function drawCommentaryTicker(ctx, line) {
  // A play-by-play strip under the scoreboard, so every shot tells the story.
  ctx.fillStyle = 'rgba(20, 10, 40, 0.72)';
  ctx.fillRect(0, HUD_H, CANVAS_W, 24);
  ctx.fillStyle = 'rgba(255, 209, 102, 0.9)';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('KOMENTAR', 16, HUD_H + 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 13px system-ui, sans-serif';
  ctx.fillText(line.clock + '  —  ' + line.text, 96, HUD_H + 12);
}

export function drawFullTime(ctx, match) {
  ctx.fillStyle = 'rgba(20, 10, 40, 0.68)';
  ctx.fillRect(0, HUD_H, CANVAS_W, CANVAS_H - HUD_H);
  const winner = match.shootoutWinner
    ? match.shootoutWinner
    : match.homeGoals > match.awayGoals ? HOME : match.awayGoals > match.homeGoals ? AWAY : null;
  const title = match.shootoutWinner
    ? winner.name + ' MENANG ADU PENALTI!'
    : winner ? winner.name + ' MENANG!' : 'IMBANG!';
  const sub = match.shootoutWinner
    ? 'Skor ' + match.homeGoals + ' - ' + match.awayGoals + ' · adu penalti ' + match.shootoutScore + ' — senja jadi milik ' + winner.name
    : winner
      ? 'Skor akhir ' + match.homeGoals + ' - ' + match.awayGoals + ' — senja jadi milik ' + winner.name
      : 'Skor akhir ' + match.homeGoals + ' - ' + match.awayGoals + ' — tak ada yang pulang kalah';
  const stats = match.stats;
  const setPieces = stats.setPieces.throwIns + stats.setPieces.corners + stats.setPieces.goalKicks;
  const statsLine = 'Tembakan ' + stats.homeShots + '–' + stats.awayShots
    + '   ·   Penyelamatan ' + stats.homeSaves + '–' + stats.awaySaves
    + '   ·   Bola mati ' + setPieces;
  const motm = pickManOfTheMatch(match);
  const motmLine = motm
    ? 'Pemain Terbaik: #' + motm.number + ' ' + motm.team.name + ' — ' + motm.goals + ' gol, ' + motm.passes + ' umpan'
    : 'Pemain Terbaik: —';
  drawCentreText(ctx, [
    { text: 'FULL TIME', font: 'bold 30px system-ui, sans-serif', color: '#ffffff', gap: 58 },
    { text: title, font: 'bold 52px system-ui, sans-serif', color: '#ffd166', stroke: true, gap: 52 },
    { text: sub, font: '20px system-ui, sans-serif', color: '#ffffff', gap: 40 },
    { text: statsLine, font: '17px system-ui, sans-serif', color: '#ffe9a8', gap: 30 },
    { text: motmLine, font: 'bold 19px system-ui, sans-serif', color: '#7ee0e0', gap: 56 },
    { text: 'Tekan R untuk main lagi', font: 'bold 22px system-ui, sans-serif', color: '#ffe9a8', gap: 0 },
  ], 170);
}

// Man of the Match: most goals, then most passes, across both teams.
function pickManOfTheMatch(match) {
  const stats = match.stats;
  let best = null;
  for (const p of match.homePlayers.concat(match.awayPlayers)) {
    const goals = stats.playerGoals[p.id] || 0;
    const passes = stats.playerPasses[p.id] || 0;
    const score = goals * 3 + passes;
    if (score <= 0) continue;
    if (!best || score > best.score) best = { number: p.number, team: p.team, goals, passes, score };
  }
  return best;
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(20, 10, 40, 0.6)';
  ctx.fillRect(0, HUD_H, CANVAS_W, CANVAS_H - HUD_H);
  drawCentreText(ctx, [
    { text: 'JEDA', font: 'bold 56px system-ui, sans-serif', color: '#ffd166', stroke: true, gap: 50 },
    { text: 'Tekan P untuk lanjut  ·  R untuk mulai ulang', font: '18px system-ui, sans-serif', color: '#ffffff', gap: 0 },
  ], 300);
}

export function drawHelpOverlay(ctx) {
  ctx.fillStyle = 'rgba(20, 10, 40, 0.82)';
  ctx.fillRect(120, 120, CANVAS_W - 240, 360);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  ctx.strokeRect(120, 120, CANVAS_W - 240, 360);
  drawCentreText(ctx, [
    { text: 'CARA MAIN', font: 'bold 30px system-ui, sans-serif', color: '#ffd166', gap: 44 },
    { text: 'WASD / Panah — gerakkan pemain (lingkar kuning)', font: '16px system-ui, sans-serif', color: '#ffffff', gap: 28 },
    { text: 'Spasi / klik kiri — umpan ke rekan searah hadap', font: '16px system-ui, sans-serif', color: '#ffffff', gap: 28 },
    { text: 'Enter / J / klik kanan — tahan untuk charge, lepas untuk tembak keras', font: '16px system-ui, sans-serif', color: '#ffffff', gap: 28 },
    { text: 'Shift — sprint (pakai stamina)      X — tackle', font: '16px system-ui, sans-serif', color: '#ffffff', gap: 28 },
    { text: 'Q — ganti pemain      P — jeda      M — suara', font: '16px system-ui, sans-serif', color: '#ffffff', gap: 28 },
    { text: 'Adu penalti: ← / → pilih arah, Enter / klik untuk menembak', font: '16px system-ui, sans-serif', color: '#ffe9a8', gap: 28 },
    { text: 'Bola keluar: lemparan ke dalam, tendangan sudut, tendangan gawang.', font: '16px system-ui, sans-serif', color: '#ffe9a8', gap: 28 },
    { text: 'Bola mati: ← / → atur arah, Spasi eksekusi, Enter tendangan keras.', font: '16px system-ui, sans-serif', color: '#ffe9a8', gap: 40 },
    { text: 'Tekan H untuk menutup', font: '16px system-ui, sans-serif', color: '#ffffff', gap: 0 },
  ], 168);
}

export function drawBottomHint(ctx) {
  // A dark strip keeps the hint readable over the bottom crowd stand.
  ctx.fillStyle = 'rgba(20, 10, 40, 0.6)';
  ctx.fillRect(0, CANVAS_H - 22, CANVAS_W, 22);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillText('WASD gerak  ·  Spasi umpan  ·  Tahan Enter charge  ·  Shift sprint  ·  X tackle  ·  Q ganti pemain  ·  P jeda  ·  H bantuan', CANVAS_W / 2, CANVAS_H - 11);
}
