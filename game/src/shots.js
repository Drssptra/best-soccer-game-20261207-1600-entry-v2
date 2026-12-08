// Screenshot scenes behind ?shot=action|attack|goal|fulltime. Each stages a
// real match state (formations shifted to the ball, live xG/stats, feed,
// commentary, HUD) so the frame is exactly the game mid-derby. The cover is
// the action scene — a skill move under pressure, never a title screen.
import { PITCH } from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const CX = PITCH.x + PITCH.w / 2;
const CY = PITCH.y + PITCH.h / 2;

function place(state, team, slot, x, y, face) {
  const p = state.players[team * 11 + slot];
  p.x = x; p.y = y; p.vx = 0; p.vy = 0;
  if (face !== undefined) p.face = face;
  return p;
}
function shiftFormations(state, focusX, focusY) {
  for (const p of state.players) {
    const fx = state.dir[p.team] > 0 ? p.homeFx : 1 - p.homeFx;
    p.x = PITCH.x + fx * PITCH.w + (focusX - CX) * 0.36;
    p.y = PITCH.y + p.homeFy * PITCH.h + (focusY - CY) * 0.2;
    p.face = state.dir[p.team] > 0 ? 0.15 : Math.PI - 0.15;
    p.stamina = 55 + ((p.slot * 7 + p.team * 13) % 42);
    p.rating = 6.4 + ((p.slot * 3 + p.team * 5) % 18) / 10;
  }
}
function setStats(state, score, clock, half) {
  state.score = score; state.clock = clock; state.half = half;
  state.dir = half === 1 ? [1, -1] : [-1, 1];
  const s = state.stats;
  s.shots = [11, 9]; s.onTarget = [5, 4]; s.xg = [1.84, 1.21];
  s.passes = [238, 201]; s.passOk = [201, 164]; s.tackles = [15, 18];
  s.fouls = [7, 9]; s.corners = [5, 3]; s.saves = [3, 4];
  s.possession = [86, 68]; s.bigChances = [3, 2]; s.crosses = [9, 6];
  s.skills = [6, 4]; s.yellows = [1, 2]; s.offsides = [2, 1];
  state.momentumHist = Array.from({ length: 90 }, (_, i) =>
    Math.sin(i / 11) * 0.45 + (i > 62 ? 0.38 : 0) + Math.sin(i / 3.7) * 0.12);
  state.shotMap = [
    { team: 0, x: 980, y: 300, goal: true, onTarget: true, xg: 0.42 },
    { team: 0, x: 1040, y: 380, goal: false, onTarget: true, xg: 0.28 },
    { team: 0, x: 900, y: 250, goal: false, onTarget: false, xg: 0.09 },
    { team: 0, x: 1010, y: 430, goal: true, onTarget: true, xg: 0.51 },
    { team: 1, x: 300, y: 330, goal: true, onTarget: true, xg: 0.36 },
    { team: 1, x: 260, y: 420, goal: false, onTarget: true, xg: 0.22 },
    { team: 1, x: 420, y: 300, goal: false, onTarget: false, xg: 0.07 },
  ];
}
function feed(state, rows) {
  state.feed = rows.map(([min, team, text]) => ({ min, team, text }));
}

export function stageShot(name, world) {
  const state = world.state;
  world.reset({ difficulty: 1, matchSeconds: 240 });
  state.phase = PHASE_PLAY;
  state.banner = null;
  state.weather = 0;

  if (name === 'attack') {
    // 78', 1–1, second half so Vale attack LEFT: Voss charging a shot.
    setStats(state, [1, 1], 78.4, 2);
    state.formation = ['3-5-2', '4-4-2']; state.tactic = [1, 0];
    world.helpers.applyFormation(0); world.helpers.applyFormation(1);
    shiftFormations(state, 330, 330);
    const voss = place(state, 0, 9, 318, 336, Math.PI + 0.1);
    voss.goals = 1; voss.rating = 8.1;
    place(state, 0, 7, 402, 402, Math.PI + 0.4);
    place(state, 0, 10, 268, 448, Math.PI - 0.6);
    place(state, 0, 8, 452, 238, Math.PI - 0.2);
    place(state, 1, 3, 272, 372, 0.4);
    place(state, 1, 4, 246, 292, -0.4);
    place(state, 1, 0, 128, 338, 0);
    place(state, 1, 6, 372, 252, 0.3);
    state.ball.owner = voss; state.ball.x = 304; state.ball.y = 340;
    state.active = 9; state.power = 0.68; state.charging = true;
    state.commentary = 'Voss is through! The cyan end holds its breath…';
    state.commentaryTimer = 9; state.momentum = 0.74; state.crowdPulse = 0.9;
    state.lastTouch = 0; state.callPress = 2;
    feed(state, [[78, 0, 'Voss breaks the line — chance!'], [74, 0, 'Sub — Lark on for Brine'],
      [71, 1, 'Yellow card — Dahl'], [66, 1, 'SAVE — Hart keeps it out']]);
    return { screen: SCREEN_PLAY, mouse: { x: 82, y: 302 }, time: 12.4 };
  }

  if (name === 'goal') {
    // The winner hits the net in the second half: banner, confetti, xG.
    setStats(state, [2, 1], 79.2, 2);
    state.formation = ['3-5-2', '3-5-2']; state.tactic = [1, 1];
    world.helpers.applyFormation(0); world.helpers.applyFormation(1);
    shiftFormations(state, 300, 340);
    const voss = place(state, 0, 9, 238, 296, -0.8);
    voss.goals = 2; voss.rating = 9.2;
    place(state, 0, 7, 318, 372, Math.PI + 0.3).assists = 1;
    place(state, 0, 10, 196, 424, -1.1);
    place(state, 0, 8, 382, 240, Math.PI - 0.2);
    place(state, 1, 0, 112, 392, 0.6);
    place(state, 1, 3, 252, 402, 0);
    for (const p of state.players) if (p.team === 0) p.celebrate = 2.4;
    state.ball.owner = null;
    state.ball.x = PITCH.x - 14; state.ball.y = CY - 30;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.lastKicker = voss;
    state.ball.trail = [{ x: 96, y: CY - 28, z: 6 }, { x: 130, y: CY - 24, z: 4 },
      { x: 168, y: CY - 18, z: 2 }, { x: 208, y: CY - 10, z: 0 }];
    state.scorer = voss; state.active = 9;
    state.phase = PHASE_GOAL; state.phaseTimer = 3.2;
    world.banner('GOAL — NEON VALE!', "Andre Voss (ST #9) · 80' · VALE 2–1 EMBER · xG 1.84–1.21", 3.2);
    state.commentary = 'Buried into the top corner — no chance for the keeper!';
    state.commentaryTimer = 9; state.crowdPulse = 1; state.momentum = 0.9;
    feed(state, [[80, 0, 'GOAL Voss — 2–1'], [78, 0, 'Voss breaks the line — chance!'],
      [74, 0, 'Sub — Lark on for Brine'], [71, 1, 'Yellow card — Dahl']]);
    world.burst(PITCH.x + 8, CY - 24, ['#17c9ec', '#ffffff', '#ffd94d'], 85, 280);
    world.burst(CX, PITCH.y + 34, ['#ffd94d', '#ffffff', '#17c9ec', '#e83a4a'], 70, 240);
    world.burst(238, 272, ['#17c9ec', '#ffd94d', '#ffffff'], 48, 210);
    for (let i = 0; i < 12; i++) world.step(1 / 60, null);
    world.burst(180, 210, ['#17c9ec', '#ffffff', '#ffd94d'], 55, 220);
    world.burst(1060, 210, ['#ffd94d', '#17c9ec', '#ffffff'], 45, 200);
    state.phaseTimer = 3.2;
    if (state.banner) state.banner.timer = 2.6;
    return { screen: SCREEN_PLAY, mouse: { x: 238, y: 296 }, time: 21.7 };
  }

  if (name === 'fulltime') {
    setStats(state, [2, 1], 93, 2);
    state.added = 3;
    state.formation = ['3-5-2', '3-5-2'];
    world.helpers.applyFormation(0); world.helpers.applyFormation(1);
    shiftFormations(state, CX, CY);
    const voss = place(state, 0, 9, 700, 330, -0.4);
    voss.goals = 2; voss.rating = 9.2;
    place(state, 0, 7, 640, 398, 0.2).assists = 1;
    state.players[7].rating = 8.4;
    state.players[0].rating = 8.0;
    state.players[11 + 9].rating = 7.8; state.players[11 + 9].goals = 1;
    for (const p of state.players) if (p.team === 0) p.celebrate = 2;
    state.ball.owner = state.players[6]; state.ball.x = 560; state.ball.y = 320;
    state.scorer = voss; state.active = 9;
    state.phase = PHASE_FULLTIME; state.banner = null;
    state.commentary = 'Full time! Vale take the derby 2–1.';
    state.commentaryTimer = 9; state.crowdPulse = 1;
    feed(state, [[93, 0, 'Full time 2–1'], [80, 0, 'GOAL Voss — 2–1'],
      [74, 0, 'Sub — Lark on for Brine'], [52, 1, 'GOAL Ash — 1–1']]);
    world.burst(CX - 240, 180, ['#17c9ec', '#ffd94d', '#ffffff'], 60, 250);
    world.burst(CX + 240, 180, ['#e83a4a', '#ffd94d', '#ffffff'], 60, 250);
    for (let i = 0; i < 8; i++) world.step(1 / 60, null);
    world.burst(220, 210, ['#17c9ec', '#ffffff', '#ffd94d'], 50, 210);
    world.burst(1060, 210, ['#ffd94d', '#17c9ec', '#ffffff'], 50, 210);
    return { screen: SCREEN_OVER, mouse: { x: CX, y: CY }, time: 33.2 };
  }

  // action (cover): 63', 1–1, Verde skill move through midfield, press on.
  setStats(state, [1, 1], 63.4, 2);
  state.formation = ['4-3-3', '4-4-2']; state.tactic = [1, 1];
  world.helpers.applyFormation(0); world.helpers.applyFormation(1);
  shiftFormations(state, 620, 350);
  const verde = place(state, 0, 7, 624, 352, Math.PI + 0.12);
  verde.rating = 8.3; verde.skillCd = 2.6;
  place(state, 0, 9, 492, 318, Math.PI - 0.05).goals = 1;
  place(state, 0, 8, 556, 222, Math.PI + 0.25);
  place(state, 0, 10, 540, 472, Math.PI - 0.3);
  place(state, 0, 6, 742, 424, Math.PI + 0.2);
  place(state, 0, 5, 800, 292, Math.PI - 0.1);
  place(state, 1, 7, 578, 322, 0.45).yellow = 1;
  place(state, 1, 6, 584, 398, -0.5);
  place(state, 1, 3, 398, 306, 0);
  place(state, 1, 4, 392, 392, 0);
  place(state, 1, 9, 862, 330, Math.PI - 0.3).goals = 1;
  state.ball.owner = verde; state.ball.x = 608; state.ball.y = 358;
  state.active = 7; state.power = 0; state.charging = false;
  state.callPress = 3; state.subsUsed = [1, 1];
  state.commentary = 'Verde drops a shoulder and he is GONE — Vale smell blood!';
  state.commentaryTimer = 9; state.momentum = 0.46; state.crowdPulse = 0.72;
  state.lastTouch = 0;
  feed(state, [[63, 0, 'Skill move — Verde beats Sorin'], [58, 0, 'Corner to VALE'],
    [52, 1, 'GOAL Ash — 1–1'], [47, 0, 'Yellow card — Marchetti']]);
  world.burst(624, 374, ['#17c9ec', '#ffffff'], 16, 130);
  return { screen: SCREEN_PLAY, mouse: { x: 430, y: 300 }, time: 8.9 };
}
