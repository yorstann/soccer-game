[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/yorstann/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/yorstann/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Derby Senja — a 2D sunset harbour soccer game

A complete 5-a-side soccer game that plays offline in a desktop browser.
**Senja FC** (sunset orange) meets **Pelabuhan Utd** (harbour teal) in a derby
played as the sun sets over the harbour — cranes on the skyline, a crowd in
the stands, and a ball that rises when you strike it well.

Two 60-second halves. Pass, press, sprint on stamina, shoot, tackle, and
watch the crowd erupt when the ball crosses the line. The match can end:
full-time brings a winner banner and a restart.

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
| Enter / J / right click | Shoot at the opponent's goal |
| Shift | Sprint (drains the stamina bar) |
| X | Tackle the ball carrier |
| Q | Switch to another player |
| P | Pause · R: restart · M: sound on/off · H: help |

## How it plays

- **Passing with intent:** a pass travels to the teammate best placed in the
  direction you face, and the receiver is highlighted until it arrives.
- **Shooting with lift:** shots rise off the grass and dip; goalkeepers dive
  at shots on target and can parry them.
- **Stamina:** sprinting drains the bar, standing off refills it — shape the
  move instead of chasing the ball.
- **AI on both sides:** teammates make support runs, opponents press the
  carrier, tackle, and shoot when they get in range.
- **Crowd and sound:** the stands jump and confetti falls on every goal,
  with a synthesised whistle, kick thump and crowd roar (WebAudio, no files).

## Layout

- `game/index.html` — page and canvas shell
- `game/src/config.js` — pitch geometry, teams, formations, seeded RNG
- `game/src/audio.js` — synthesised WebAudio sounds
- `game/src/pitch.js` — sunset backdrop, marked pitch, goals, crowd stands
- `game/src/players.js` — formations, AI movement, switching, tackling
- `game/src/ball.js` — ball physics, passing, shooting, goal detection
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — players, ball, scoreboard, banners, screens
- `game/src/game.js` — match state machine, clock, goals, halves, presets
- `game/src/main.js` — entrypoint and game loop
- `main.ts` — the make.fun hand-in program (Node 22, stdlib only)

Original names, art and sounds only — nothing copied from a commercial game.
