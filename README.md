# Floodlight Derby II — Tactics Night

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Drssptra/best-soccer-game-20261207-1600-entry-v2/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Drssptra/best-soccer-game-20261207-1600-entry-v2/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original 11-v-11 arcade soccer derby where you **manage and play**:
**Neon Vale** (cyan, you) vs **Ember City** (crimson) under the floodlights,
over **two halves with a side swap** at half-time. All 22 starters plus
5-man benches are named, numbered and rated (pace / shooting / passing /
tackling), and every player carries a live match rating.

New in this edition: **live tactics** — cycle formations
(4-3-3 / 4-4-2 / 3-5-2 / 5-3-2) and team tactics (Balanced / High Press /
Counter / Park the Bus) mid-match while Ember adapt to the scoreline;
**skill moves** to burst past a marker; **crosses** that invite first-time
headers; **fouls, yellow/red cards, free kicks with a wall, and penalties**;
a real **offside line** with flags; **substitutions** for fresh legs;
**weather** (rain skids, sleet holds the ball up, fog rolls in); and a
broadcast **xG model** feeding the HUD and the full-time shot map.

Broadcast HUD throughout: score bug with half and added time, xG and shots,
possession bar, momentum sparkline, match feed, active-player card with
stamina and skill cooldown, charged shot-power meter with a green sweet
spot, commentary ticker, live stat strip and a formation radar. The stadium
has tiered animated crowds, supporter banners, floodlight towers, rotating
ad boards, corner flags and netted goals. Sound is synthesized live with
WebAudio — a crowd bed that swells with danger, kicks, tackles, post clang,
whistles, card stings and a goal roar. No external files, no network.

## How to play

- **WASD / arrows** — move the highlighted Vale player
- **Shift** — sprint (drains stamina) · **Shift+L** — slide tackle (risky!)
- **J / Z or left-click** — pass toward your aim / the clicked spot
- **K / X** — through ball into space (watch the offside line!)
- **U** — cross from wide areas (teammates attack it first-time)
- **I** — skill move: burst past your marker (3s cooldown)
- **Hold Space / right-mouse, release** — charge a shot, fire toward the
  mouse (release in the green sweet spot; into the red it can fly wild)
- **L / C** — tackle when Ember have the ball
- **Q / Tab** — switch player · **E** — call a team press
- **F** — formation · **G** — tactic · **B** — substitute · **V** — weather
- **P / Esc** pause (team talk) · **R** restart · **M** mute · **H** help
- **1 / 2 / 3** — difficulty: Amateur / Pro / Legend
- **T** (title screen) — match length: 2.5 / 4 / 6 real minutes = 90 match
  minutes

Throw-ins, corners, goal kicks, free kicks and penalties keep the match
flowing; goals trigger confetti, a scorer banner with the xG line, and a
kick-off reset. Full time brings the full stat sheet, a shot map sized by
xG, and the top player ratings. Best Vale result is remembered between
visits.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Static files only (`game/index.html` + ES modules in `game/src/`), playable
offline in desktop Chrome with keyboard and mouse. `main.ts` hands the entry
in: it copies `game/` and `screenshots/` to `/output` (or
`$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via `vendor/makefun-game.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
