[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/yorstann/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/yorstann/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Derby Senja — a 2D sunset harbour soccer game

A complete 5-a-side soccer game that plays offline in a desktop browser.
**Senja FC** (sunset orange) meets **Pelabuhan Utd** (harbour teal) in a derby
played as the sun sets over the harbour — cranes on the skyline, a crowd in
the stands, and a ball that rises when you strike it well.

Two 60-second halves. Pass, press, sprint on stamina, charge your shot,
thread a through ball, and watch the goal-cam zoom in when the ball
crosses the line. The ball no longer bounces off the lines: it goes out
for a throw-in, a corner or a goal kick, and you aim the restart yourself.
Pick your level on the menu — PEMULA, PRO or LEGENDA — and the away side
plays to match. The match can end: full-time brings a winner banner, match
stats and a Man of the Match — and when the derby finishes level, it is
decided from the penalty spot: a five-round shootout, then sudden death.

## How to run

```sh
node serve.ts
```

Then open http://localhost:8080 — or serve `game/` with any static server
and open `game/index.html`. No network requests, no build step.

## Controls

| Key / mouse | Action |
| --- | --- |
| WASD / arrow keys | Move the highlighted player |
| Space / left click | Pass to a teammate in your facing direction |
| Enter / J / right click (hold) | Charge the shot — the ring fills, release to strike hard |
| Enter / J / right click (tap) | Shoot at the opponent's goal |
| Shift | Sprint (drains the stamina bar) |
| X | Tackle the ball carrier |
| Q | Switch to another player |
| P | Pause · R: restart · M: sound on/off · H: help |
| ← / → or 1 / 2 / 3 (on the menu) | Pick a difficulty: PEMULA, PRO, LEGENDA |
| ← / → (at a set piece) | Aim the restart — the arrow shows the direction |
| Space (at a set piece) | Deliver the throw-in, corner or goal kick |
| Enter (at a set piece) | Driven delivery — faster and flatter |
| ← / → (in a shootout) | Aim at a corner: left, centre, right |
| Enter / click (in a shootout) | Take the penalty |

## How it plays

- **Passing with intent:** a pass travels to the teammate best placed in the
  direction you face, and the receiver is highlighted until it arrives.
  Dashed lanes show your two best passing options while you hold the ball,
  and a brighter lane with an arrowhead marks a through ball — a runner
  free in space ahead. Pressed AI carriers slip through balls to runners
  instead of dribbling into a tackle.
- **Shooting with lift:** hold the shoot key and a ring fills around the
  striker — release for a rising power shot, with a "MAX" flare at full
  charge. A quick tap still shoots, so the one-touch finish still works.
  Goalkeepers dive at shots on target and can parry them.
- **Goal-cam:** when the ball crosses the line, the camera zooms into the
  goal and the celebration plays in slow motion — confetti drifts, the
  crowd wave sweeps the stands, and the GOOOL! banner lands on top.
- **Stamina:** sprinting drains the bar, standing off refills it — shape the
  move instead of chasing the ball.
- **AI on both sides:** teammates make support runs, opponents press the
  carrier, tackle, and shoot when they get in range.
- **Set pieces:** the ball leaves the pitch for real now. A touchline exit
  is a throw-in for the team that did not touch it last; over a goal line
  it is a corner when a defender touched it last, a goal kick when an
  attacker did. The taker stands on the spot, both teams set up, and you
  aim the delivery with the arrow — floated with Space, driven with Enter.
  The away taker delivers on his own after a short pause.
- **Difficulty:** PEMULA, PRO and LEGENDA on the menu, picked with ← / →
  or 1 / 2 / 3. The away side gets faster, shoots from further out and its
  keeper guesses closer to the ball on higher levels; your own team always
  plays the same, so the level is a fair fight, not a handicap.
- **Crowd and sound:** the stands jump and confetti falls on every goal,
  and a wave sweeps across the crowd while it erupts, with a synthesised
  whistle, kick thump and crowd roar (WebAudio, no files).
- **Penalty shootout:** a level derby goes to five rounds from the spot —
  aim at a corner, beat the keeper's guess, then sudden death if it is still
  level. The keeper dives at your shot; a well-placed corner beats him.
- **Commentary ticker:** a play-by-play line under the scoreboard narrates
  kick-off, goals, tackles, saves and the shootout as they happen.
- **Full-time story:** shots, saves and a Man of the Match (goals, then
  passes) on the final screen, so the ending reads like a match report.

## Layout

- `game/index.html` — page and canvas shell
- `game/src/config.js` — pitch geometry, teams, formations, difficulty levels, set-piece timing, seeded RNG
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/pitch.js` — sunset backdrop, marked pitch, goals, crowd stands and the goal wave
- `game/src/players.js` — formations, AI movement, difficulty scaling, switching, tackling
- `game/src/ball.js` — ball physics, passing, shooting, goal detection, out-of-play detection, set-piece delivery
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — players, ball, scoreboard, banners, screens, set-piece aim arrow
- `game/src/commentary.js` — play-by-play ticker lines
- `game/src/shootout.js` — penalty shootout: kicks, dives, tally, winner
- `game/src/game.js` — match state machine, clock, goals, halves, set pieces, difficulty, shootout, presets
- `game/src/main.js` — entrypoint and game loop
- `main.ts` — the make.fun hand-in program (Node 22, stdlib only)

Original names, art and sounds only — nothing copied from a commercial game.
