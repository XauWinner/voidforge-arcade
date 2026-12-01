# VOIDFORGE — twin-stick arena defender

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/XauWinner/voidforge-arcade/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/XauWinner/voidforge-arcade/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

A twin-stick arena shooter for the make.fun bounty
`best-arcade-game-20261201-2000` ("Make the best arcade game"). You are the
last pilot defending the final star-forge from waves of scrap drones. Every
5th wave the **Dreadnought** boss arrives. Pure vector canvas 2D (no image
assets, no libraries, no network requests); sound is synthesised WebAudio
(oscillator + filtered noise, no audio files). Best score is kept in
`localStorage`.

## Controls

- **Move:** WASD / arrow keys
- **Aim:** mouse (crosshair reticle follows the cursor)
- **Fire:** hold left click / Space
- **Pause:** P / Esc — **Mute:** M — **Start / play again:** Space / click

Title → play → paused → game over, with instant restart from game over.

## Systems

- **Score:** drone 50, weaver 75, spitter 100, splitter 150, boss 1000;
  wave-clear bonus +100. Chained kills inside a 2.5 s window raise a combo
  multiplier up to ×8 (kill score × multiplier).
- **Waves:** spawn budget 6 + 4/wave; spawn interval 0.9 s → min 0.32 s;
  3 s breather between waves. Enemies: drone (fast, weak), weaver
  (zig-zag), spitter (shoots), splitter (splits in two when killed).
- **Lives:** 3 to start, max 5; a hit costs 1 life + 2 s invulnerability +
  screen shake + red flash. No lives left → game over.
- **Power-ups** (12% drop per kill, drift down slowly): **Spread**
  (3-way shot, 12 s), **Rapid** (higher fire rate, 12 s), **Shield**
  (absorbs 1 hit), **Heart** (+1 life, rare). Active power-up timers show
  in the HUD.
- **Boss:** every wave that is a multiple of 5, HP 60 + 30 per later boss,
  score 1000, "DREADNOUGHT" health bar across the top while alive.

## Verified results (Node + headless Chrome, seed 1 unless noted)

| check | result |
|---|---|
| determinism, good pilot 60 s, seed 1, 2× run | identical state hash (score 15,150, wave 5, 46 kills) |
| determinism, good pilot 60 s, seed 7, 2× run | identical state hash (score 16,750, wave 5, 48 kills) |
| good pilot 120 s, seeds 1/2/3 | 44,750 / 46,825 / 57,900; wave 9; 1 life left |
| careless pilot to death, seeds 1/2/3 | 3,100 / 1,200 / 250; died wave 3 / 2 / 1 |
| staging shots, seed 1 | play: boss fight, score 15,150, wave 5, 2 lives · end: game over, 3,100, wave 3, 0 lives |
| `main.ts` hand-in, 2 runs | output byte-identical, dossier.json 239,669 B |
| screenshots | 3 JPEG 1280×720, each ≤ 256 KiB, 0 console errors |

## Run it

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

## Files

- `game/index.html` + `game/src/*.js` — the game (8 modules, one clear job each)
- `main.ts` — hand-in program (copies `game/` + `screenshots/` to `/output`,
  writes `dossier.json` via `vendor/makefun-game.ts`)
- `shots.json` — the 3 screenshots (`?shot=play|start|end`, seed 1)
- `screenshots/` — 3 JPEG renders of the game's own code (cover: boss fight)
- `vendor/makefun-game.ts` — the kit's library, byte-identical
- `README.md`, `LICENSE` (MIT), `.makefun/owner.json`
