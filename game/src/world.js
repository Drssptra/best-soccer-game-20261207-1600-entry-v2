// Match simulation for Floodlight Derby II. Two halves with a side swap,
// formations + pressing tactics you can change live, skill moves, crosses,
// through balls, fouls/cards/penalties, offside, substitutions, weather that
// changes ball friction, an xG model, shot map and player match ratings.
// Pure logic (no DOM) so screenshot scenes stage real states.
import {
  COMMENTARY, DEFAULT_MATCH_SECONDS, DIFFICULTIES, FORMATIONS, FORMATION_ORDER,
  GOAL_HALF, MATCH_MINUTES, PITCH, TACTICS, TEAMS, WEATHERS,
} from './config.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_FREEKICK = 'freekick';
export const PHASE_HALF = 'half';
export const PHASE_FULLTIME = 'fulltime';

const CX = PITCH.x + PITCH.w / 2;
const CY = PITCH.y + PITCH.h / 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function createWorld(rand) {
  const state = {
    players: [], bench: [[], []], ball: null, active: 9, manualSwitch: 0,
    score: [0, 0], clock: 0, half: 1, added: 2, dir: [1, -1],
    phase: PHASE_KICKOFF, phaseTimer: 1.4, banner: null, scorer: null,
    difficulty: 1, matchSeconds: DEFAULT_MATCH_SECONDS,
    formation: ['4-3-3', '4-4-2'], tactic: [0, 0], weather: 0,
    subsUsed: [0, 0], callPress: 0, power: 0, charging: false,
    commentary: 'Under the floodlights, the derby is alive!', commentaryTimer: 6,
    momentum: 0, momentumHist: [], crowdPulse: 0.4, lastTouch: 0,
    feed: [], particles: [], shotMap: [], events: [], restart: null,
    freeKick: null, assist: null, assistTimer: 0, aiClock: 0, subFlags: [false, false],
    stats: null,
  };

  function freshStats() {
    const z = () => [0, 0];
    return {
      shots: z(), onTarget: z(), xg: [0, 0], passes: z(), passOk: z(), tackles: z(),
      fouls: z(), corners: z(), saves: z(), possession: [0, 0], bigChances: z(),
      offsides: z(), crosses: z(), skills: z(), yellows: z(), reds: z(),
    };
  }
  function makePlayer(team, slot, spec) {
    return {
      team, slot, ...spec, x: CX, y: CY, vx: 0, vy: 0, face: team === 0 ? 0 : Math.PI,
      stamina: 100, rating: 6.5, goals: 0, assists: 0, yellow: 0, sentOff: false,
      celebrate: 0, skillCd: 0, tackleCd: 0, decide: rand.range(0.2, 0.9),
      runPhase: rand.range(0, 6.28), homeFx: 0.5, homeFy: 0.5, lunge: 0, dive: 0,
    };
  }
  function applyFormation(team) {
    const homes = FORMATIONS[state.formation[team]];
    for (const p of state.players) {
      if (p.team !== team) continue;
      [p.homeFx, p.homeFy] = homes[p.slot];
    }
  }
  function homePos(p) {
    const fx = state.dir[p.team] > 0 ? p.homeFx : 1 - p.homeFx;
    return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + p.homeFy * PITCH.h };
  }
  function goalX(team) { return state.dir[team] > 0 ? PITCH.x + PITCH.w : PITCH.x; }
  function ownGoalX(team) { return state.dir[team] > 0 ? PITCH.x : PITCH.x + PITCH.w; }
  function teamPlayers(team) { return state.players.filter((p) => p.team === team && !p.sentOff); }
  function activePlayer() { return state.players[state.active]; }

  function banner(title, sub, secs = 2.6) {
    state.banner = { title, sub, timer: secs, max: secs };
  }
  function say(kind) {
    const lines = COMMENTARY[kind];
    if (lines) { state.commentary = rand.pick(lines); state.commentaryTimer = 5.5; }
  }
  function feed(team, text) {
    state.feed.unshift({ min: Math.max(1, Math.floor(state.clock) + 1), team, text });
    state.feed = state.feed.slice(0, 6);
  }
  function burst(x, y, colors, n = 50, speed = 240) {
    for (let i = 0; i < n; i++) {
      const a = rand.range(0, Math.PI * 2), s = rand.range(speed * 0.25, speed);
      state.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90,
        life: rand.range(0.7, 1.9), max: 1.9, size: rand.range(2, 5),
        color: rand.pick(colors), rot: rand.range(0, 6.28),
      });
    }
  }

  function placeKickoff(kickTeam) {
    for (const p of state.players) {
      const h = homePos(p);
      p.x = h.x; p.y = h.y; p.vx = 0; p.vy = 0;
      p.face = state.dir[p.team] > 0 ? 0 : Math.PI;
    }
    const st = state.players[kickTeam * 11 + 9];
    const am = state.players[kickTeam * 11 + 7];
    st.x = CX - state.dir[kickTeam] * 12; st.y = CY - 8;
    am.x = CX - state.dir[kickTeam] * 34; am.y = CY + 26;
    state.ball = {
      x: CX, y: CY, vx: 0, vy: 0, z: 0, vz: 0, owner: st, lastKicker: st,
      lastTeam: kickTeam, target: null, shot: false, shooter: null, spin: 0,
      offsidePending: null, trail: [], curve: 0, isCross: false, isPass: false,
    };
    state.active = kickTeam === 0 ? 9 : nearestSlot(0, state.ball);
    state.power = 0; state.charging = false; state.freeKick = null; state.restart = null;
  }

  function reset(opts = {}) {
    state.difficulty = opts.difficulty ?? state.difficulty;
    state.matchSeconds = opts.matchSeconds ?? state.matchSeconds;
    state.players = [];
    TEAMS.forEach((t, team) => t.players.forEach((spec, slot) =>
      state.players.push(makePlayer(team, slot, spec))));
    state.bench = TEAMS.map((t) => t.bench.map((s) => ({ ...s })));
    state.formation = [TEAMS[0].formation, TEAMS[1].formation];
    state.tactic = [0, 0]; state.weather = opts.weather ?? 0;
    state.score = [0, 0]; state.clock = 0; state.half = 1; state.added = 2;
    state.dir = [1, -1]; state.subsUsed = [0, 0]; state.subFlags = [false, false];
    state.stats = freshStats(); state.feed = []; state.shotMap = [];
    state.particles = []; state.momentum = 0; state.momentumHist = [];
    state.scorer = null; state.assist = null;
    applyFormation(0); applyFormation(1);
    placeKickoff(0);
    state.phase = PHASE_KICKOFF; state.phaseTimer = 1.6;
    banner('FLOODLIGHT DERBY II', 'Neon Vale 4-3-3  ·  Ember City 4-4-2  ·  tactics night', 2.2);
    feed(0, 'Kick-off — Vale get the derby under way');
    say('kickoff');
  }

  function nearestSlot(team, point, excludeGk = true) {
    let best = team === 0 ? 9 : 9, bd = 1e9;
    for (const p of teamPlayers(team)) {
      if (excludeGk && p.slot === 0) continue;
      const d = dist(p, point);
      if (d < bd) { bd = d; best = p.slot; }
    }
    return best;
  }
  function nearestPlayer(team, point, excludeGk = true) {
    return state.players[team * 11 + nearestSlot(team, point, excludeGk)];
  }

  // ---- xG: distance + angle to goal, the way broadcast models sketch it ----
  function xgAt(team, x, y) {
    const gx = goalX(team);
    const d = Math.hypot(gx - x, CY - y);
    const a1 = Math.atan2(CY - GOAL_HALF - y, gx - x);
    const a2 = Math.atan2(CY + GOAL_HALF - y, gx - x);
    const angle = Math.abs(angDiff(a2, a1));
    return clamp(0.72 * Math.exp(-d / 165) * (0.28 + angle * 1.05), 0.01, 0.9);
  }
  function offsideLine(team) {
    // x of the second-last defender of the team defending against `team`
    const defs = teamPlayers(1 - team).map((p) => p.x)
      .sort((a, b) => (state.dir[team] > 0 ? b - a : a - b));
    return defs[1] ?? goalX(team);
  }
  function isOffside(team, p) {
    const dir = state.dir[team];
    const beyondHalf = dir > 0 ? p.x > CX : p.x < CX;
    if (!beyondHalf || p.slot === 0) return false;
    const line = offsideLine(team);
    const aheadBall = dir > 0 ? p.x > state.ball.x + 4 : p.x < state.ball.x - 4;
    const aheadLine = dir > 0 ? p.x > line + 4 : p.x < line - 4;
    return aheadBall && aheadLine;
  }

  function kickBall(p, tx, ty, speed, opts = {}) {
    const b = state.ball;
    const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1;
    b.vx = (dx / d) * speed; b.vy = (dy / d) * speed;
    b.owner = null; b.lastKicker = p; b.lastTeam = p.team; state.lastTouch = p.team;
    b.target = opts.target || null; b.shot = !!opts.shot; b.shooter = opts.shot ? p : null;
    b.isCross = !!opts.cross; b.isPass = !!opts.pass; b.curve = opts.curve || 0;
    b.z = opts.z || 0; b.vz = opts.vz || 0;
    b.offsidePending = (opts.pass || opts.cross) && opts.target && isOffside(p.team, opts.target)
      ? opts.target : null;
    p.face = Math.atan2(dy, dx);
    state.events.push(opts.shot ? 'kick' : 'pass');
  }

  function chooseReceiver(p, aim, through = false) {
    let best = null, bs = -1e9;
    for (const m of teamPlayers(p.team)) {
      if (m === p || m.slot === 0) continue;
      const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
      if (d < 36) continue;
      const align = (dx * aim.x + dy * aim.y) / (d || 1);
      const forward = state.dir[p.team] * dx / PITCH.w;
      const open = Math.min(...teamPlayers(1 - p.team).map((o) => dist(o, m)), 160) / 160;
      const score = align * 2.4 + forward * (through ? 1.6 : 0.7) + open * 0.55
        - d / 900 - (isOffside(p.team, m) ? 1.4 : 0);
      if (score > bs) { bs = score; best = m; }
    }
    return best;
  }

  function doPass(p, aim, kind = 'pass') {
    const mate = chooseReceiver(p, aim, kind === 'through');
    if (!mate) return false;
    const lead = kind === 'through' ? 0.85 : 0.32;
    const tx = mate.x + mate.vx * lead + (kind === 'through' ? state.dir[p.team] * 95 : 0);
    const ty = mate.y + mate.vy * lead;
    const d = Math.hypot(tx - state.ball.x, ty - state.ball.y);
    const speed = clamp(d * (kind === 'through' ? 1.85 : 1.55), 260, 640);
    state.stats.passes[p.team]++;
    if (kind === 'through') say('through');
    kickBall(p, clamp(tx, PITCH.x + 8, PITCH.x + PITCH.w - 8),
      clamp(ty, PITCH.y + 8, PITCH.y + PITCH.h - 8), speed, { target: mate, pass: true });
    return true;
  }
  function doCross(p) {
    const gx = goalX(p.team);
    const target = teamPlayers(p.team).filter((m) => m.slot >= 8)
      .sort((a, b) => Math.abs(a.y - CY) - Math.abs(b.y - CY))[0] || p;
    const tx = gx - state.dir[p.team] * rand.range(70, 130);
    const ty = CY + rand.range(-70, 70);
    state.stats.crosses[p.team]++; state.stats.passes[p.team]++;
    say('cross');
    kickBall(p, tx, ty, 620, { target, cross: true, pass: true, z: 4, vz: 265, curve: (ty > p.y ? -1 : 1) * 60 });
    return true;
  }
  function doShoot(p, tx, ty, power) {
    const b = state.ball;
    const xg = xgAt(p.team, b.x, b.y);
    const wild = power > 0.86 ? (power - 0.86) * 320 : 0;
    const err = (1 - p.shoot / 130) * 26 + wild;
    const aimY = ty + rand.range(-err, err);
    const speed = 560 + power * 620;
    state.stats.shots[p.team]++; state.stats.xg[p.team] += xg;
    if (xg > 0.32) state.stats.bigChances[p.team]++;
    // On target if the line to goal crosses the mouth.
    const gx = goalX(p.team);
    const t = (gx - b.x) / ((tx - b.x) || 1);
    const crossY = b.y + (aimY - b.y) * t;
    const onT = Math.abs(crossY - CY) < GOAL_HALF;
    if (onT) state.stats.onTarget[p.team]++;
    state.shotMap.push({ team: p.team, x: b.x, y: b.y, goal: false, onTarget: onT, xg });
    p.rating = clamp(p.rating + xg * 0.35, 4, 10);
    say('shot'); state.crowdPulse = Math.max(state.crowdPulse, 0.75);
    kickBall(p, tx, aimY, speed, { shot: true, curve: rand.range(-40, 40) });
    state.ball.shotXg = xg;
  }

  function awardFreeKick(team, x, y, label) {
    const taker = nearestPlayer(team, { x, y });
    const inBox = Math.abs(x - goalX(team)) < 150 && Math.abs(y - CY) < 150;
    const penalty = label === 'Penalty' && inBox;
    const bx = penalty ? goalX(team) - state.dir[team] * 132 : clamp(x, PITCH.x + 16, PITCH.x + PITCH.w - 16);
    const by = penalty ? CY : clamp(y, PITCH.y + 16, PITCH.y + PITCH.h - 16);
    taker.x = bx - state.dir[team] * 26; taker.y = by + 10;
    state.ball.x = bx; state.ball.y = by; state.ball.vx = 0; state.ball.vy = 0;
    state.ball.z = 0; state.ball.vz = 0; state.ball.owner = taker; state.ball.shot = false;
    state.ball.target = null; state.ball.offsidePending = null;
    // Defensive wall for shooting-range free kicks.
    const wall = [];
    if (!penalty && Math.abs(bx - goalX(team)) < 330) {
      const defs = teamPlayers(1 - team).filter((p) => p.slot >= 1 && p.slot <= 6)
        .sort((a, b) => dist(a, { x: bx, y: by }) - dist(b, { x: bx, y: by })).slice(0, 4);
      defs.forEach((p, i) => {
        p.x = bx + state.dir[team] * 62; p.y = by + (i - 1.5) * 21;
        p.face = Math.atan2(by - p.y, bx - p.x); wall.push(p);
      });
    }
    if (penalty) {
      const gk = state.players[(1 - team) * 11];
      gk.x = goalX(team) - state.dir[team] * 6; gk.y = CY;
    }
    state.freeKick = { team, x: bx, y: by, taker, penalty, wall, timer: team === 0 ? 14 : 1.5 };
    state.phase = PHASE_FREEKICK; state.phaseTimer = 999;
    if (team === 0) state.active = taker.slot;
    banner(penalty ? 'PENALTY!' : label.toUpperCase(),
      penalty ? `${taker.name} to take it — hold Space, aim with the mouse`
        : `${TEAMS[team].short} ball · ${taker.name} over it`, 2.0);
    state.events.push('whistle');
  }

  function commitFoul(fouler, victim) {
    const team = victim.team;
    state.stats.fouls[fouler.team]++;
    fouler.rating = clamp(fouler.rating - 0.25, 4, 10);
    const inBox = Math.abs(victim.x - ownGoalX(fouler.team)) < 150 && Math.abs(victim.y - CY) < 150;
    const cardChance = fouler.lunge > 0.2 ? 0.42 : 0.2;
    let cardText = '';
    if (rand.chance(cardChance)) {
      fouler.yellow++; state.stats.yellows[fouler.team]++;
      state.events.push('card');
      if (fouler.yellow >= 2) {
        fouler.sentOff = true; state.stats.reds[fouler.team]++;
        cardText = ` · ${fouler.name} sent off!`;
        feed(fouler.team, `RED CARD — ${fouler.name} walks`);
      } else {
        cardText = ` · yellow for ${fouler.name}`;
        feed(fouler.team, `Yellow card — ${fouler.name}`);
      }
    }
    feed(team, `${inBox ? 'Penalty' : 'Free kick'} — foul by ${fouler.name}${cardText}`);
    say('foul');
    awardFreeKick(team, victim.x, victim.y, inBox ? 'Penalty' : 'Free kick');
  }

  function tryTackle(p, slide = false) {
    const b = state.ball;
    if (!b.owner || b.owner.team === p.team || p.tackleCd > 0) return;
    p.tackleCd = slide ? 1.1 : 0.75;
    p.lunge = slide ? 0.42 : 0.24;
    const victim = b.owner;
    const d = dist(p, victim);
    const range = slide ? 58 : 42;
    const dirTo = Math.atan2(victim.y - p.y, victim.x - p.x);
    p.face = dirTo;
    p.vx += Math.cos(dirTo) * (slide ? 330 : 210);
    p.vy += Math.sin(dirTo) * (slide ? 330 : 210);
    if (d > range) return;
    const skillShield = victim.skillCd > 2.55 ? 0.25 : 0; // mid skill-move
    const winP = clamp(0.42 + (p.tackle - 75) / 130 - d / 260 - skillShield + (slide ? 0.1 : 0), 0.08, 0.88);
    state.events.push('tackle');
    if (rand.chance(winP)) {
      state.stats.tackles[p.team]++; p.rating = clamp(p.rating + 0.14, 4, 10);
      b.owner = null; b.target = null; b.shot = false;
      const a = rand.range(0, Math.PI * 2);
      b.vx = Math.cos(a) * 190 + p.vx * 0.4; b.vy = Math.sin(a) * 190 + p.vy * 0.4;
      b.lastTeam = p.team; state.lastTouch = p.team;
      say('tackle'); state.crowdPulse = Math.max(state.crowdPulse, 0.55);
    } else if (rand.chance(slide ? 0.36 : 0.16)) {
      commitFoul(p, victim);
    } else {
      victim.rating = clamp(victim.rating + 0.08, 4, 10);
    }
  }

  function doSkill(p) {
    if (p.skillCd > 0 || state.ball.owner !== p) return;
    p.skillCd = 3.0; p.stamina = clamp(p.stamina - 4, 0, 100);
    const a = p.face + (rand.chance(0.5) ? 0.65 : -0.65);
    p.vx += Math.cos(a) * 300; p.vy += Math.sin(a) * 300;
    p.face = a;
    state.stats.skills[p.team]++; p.rating = clamp(p.rating + 0.12, 4, 10);
    say('skill'); state.crowdPulse = Math.max(state.crowdPulse, 0.6);
    burst(p.x, p.y + 12, [TEAMS[p.team].kit, '#ffffff'], 12, 120);
  }

  function substitute(team, forcedSlot = null) {
    if (state.subsUsed[team] >= 3 || !state.bench[team].length) return false;
    const outfield = teamPlayers(team).filter((p) => p.slot > 0);
    const out = forcedSlot !== null
      ? state.players[team * 11 + forcedSlot]
      : outfield.sort((a, b) => a.stamina - b.stamina)[0];
    if (!out || out.slot === 0) return false;
    const benchIdx = Math.max(0, state.bench[team].findIndex((s) => s.role !== 'GK'));
    const [spec] = state.bench[team].splice(benchIdx, 1);
    const fresh = makePlayer(team, out.slot, spec);
    fresh.x = out.x; fresh.y = out.y; fresh.face = out.face;
    fresh.homeFx = out.homeFx; fresh.homeFy = out.homeFy; fresh.rating = 6.8;
    if (state.ball.owner === out) state.ball.owner = fresh;
    state.players[team * 11 + out.slot] = fresh;
    if (team === 0 && state.active === out.slot) state.active = fresh.slot;
    state.subsUsed[team]++;
    feed(team, `Sub — ${spec.name} on for ${out.name}`);
    say('sub'); state.events.push('ui');
    banner('SUBSTITUTION', `${spec.name} (#${spec.num}) replaces ${out.name} · ${3 - state.subsUsed[team]} subs left`, 1.8);
    return true;
  }

  function goalScored(team) {
    if (state.phase === PHASE_GOAL) return;
    const b = state.ball;
    state.score[team]++;
    const scorer = b.shooter || b.lastKicker;
    state.scorer = scorer;
    if (scorer) {
      scorer.goals++; scorer.rating = clamp(scorer.rating + 1.1, 4, 10);
      scorer.celebrate = 3;
    }
    if (state.assist && state.assist.team === team && state.assist !== scorer && state.assistTimer > 0) {
      state.assist.assists++; state.assist.rating = clamp(state.assist.rating + 0.6, 4, 10);
    }
    const last = state.shotMap[state.shotMap.length - 1];
    if (last && last.team === team) last.goal = true;
    for (const p of teamPlayers(team)) p.celebrate = Math.max(p.celebrate, 2.4);
    state.phase = PHASE_GOAL; state.phaseTimer = 3.4;
    state.crowdPulse = 1; state.momentum = clamp(state.momentum + (team === 0 ? 0.7 : -0.7), -1, 1);
    banner(`GOAL — ${TEAMS[team].name.toUpperCase()}!`,
      `${scorer ? scorer.name : ''} ${Math.floor(state.clock) + 1}' · VALE ${state.score[0]}–${state.score[1]} EMBER · xG ${state.stats.xg[0].toFixed(2)}–${state.stats.xg[1].toFixed(2)}`, 3.2);
    feed(team, `GOAL ${scorer ? scorer.name : ''} — ${state.score[0]}–${state.score[1]}`);
    say('goal'); state.events.push('goal');
    burst(goalX(team), b.y, [TEAMS[team].kit, '#ffffff', '#ffd94d'], 90, 300);
    burst(CX, PITCH.y + 30, ['#ffd94d', '#ffffff', TEAMS[team].kit], 70, 240);
    b.vx *= 0.25; b.vy *= 0.25;
  }

  function restartOut(kind, team, x, y) {
    // kind: throw | corner | goalkick — team gets the ball
    const taker = kind === 'goalkick' ? state.players[team * 11] : nearestPlayer(team, { x, y });
    taker.x = x; taker.y = y;
    state.ball.x = x; state.ball.y = y; state.ball.vx = 0; state.ball.vy = 0;
    state.ball.z = 0; state.ball.vz = 0; state.ball.owner = taker;
    state.ball.shot = false; state.ball.target = null; state.ball.offsidePending = null;
    state.restart = { kind, team, taker };
    state.phase = PHASE_RESTART; state.phaseTimer = kind === 'corner' ? 1.5 : 1.0;
    if (kind === 'corner') {
      state.stats.corners[team]++;
      banner('CORNER', `${TEAMS[team].short} swing it in — ${taker.name} to deliver`, 1.4);
      feed(team, `Corner to ${TEAMS[team].short}`);
    } else if (kind === 'goalkick') {
      banner('GOAL KICK', `${taker.name} restarts play`, 1.1);
    } else {
      say('out');
    }
    if (team === 0) state.active = taker.slot;
  }

  function executeRestart() {
    const r = state.restart;
    state.phase = PHASE_PLAY; state.restart = null;
    if (!r) return;
    if (r.kind === 'corner') doCross(r.taker);
    else if (r.kind === 'goalkick') {
      const mate = teamPlayers(r.team).filter((p) => p.slot >= 8)
        .sort((a, b) => Math.abs(a.y - CY) - Math.abs(b.y - CY))[0];
      state.stats.passes[r.team]++;
      kickBall(r.taker, mate.x, mate.y, 700, { target: mate, pass: true, z: 4, vz: 300 });
    } else if (r.team === 1) {
      doPass(r.taker, { x: -state.dir[1], y: (CY - r.taker.y) / 300 });
    }
    // Player throw-in: you keep it and play on.
  }

  // ---------------- AI ----------------
  function steer(p, tx, ty, speed, dt) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    const want = d > 6 ? Math.min(speed, d * 4.2) : 0;
    const wx = d ? (dx / d) * want : 0, wy = d ? (dy / d) * want : 0;
    const k = 1 - Math.exp(-dt * 7);
    p.vx += (wx - p.vx) * k; p.vy += (wy - p.vy) * k;
    if (Math.hypot(p.vx, p.vy) > 24) p.face = Math.atan2(p.vy, p.vx);
    return d;
  }
  function baseSpeed(p) {
    const diff = p.team === 1 ? DIFFICULTIES[state.difficulty].oppSpeed : 1;
    return (128 + p.pace * 0.95) * diff * (0.72 + p.stamina / 360);
  }

  function aiOwner(p, dt) {
    const gx = goalX(p.team);
    const dGoal = Math.hypot(gx - p.x, CY - p.y);
    const pressure = Math.min(...teamPlayers(1 - p.team).map((o) => dist(o, p)), 999);
    p.decide -= dt;
    // Dribble: toward goal, veering from the nearest defender, staying in bounds.
    let tx = gx, ty = CY + clamp((p.y - CY) * 0.55, -120, 120);
    const near = nearestPlayer(1 - p.team, p, false);
    if (dist(near, p) < 95) ty += (p.y < near.y ? -95 : 95);
    ty = clamp(ty, PITCH.y + 36, PITCH.y + PITCH.h - 36);
    steer(p, tx, ty, baseSpeed(p) * (pressure < 70 ? 1.08 : 0.96), dt);
    if (p.decide > 0) return;
    const diff = DIFFICULTIES[state.difficulty];
    const shotP = p.team === 1 ? diff.oppShot : 1;
    if (dGoal < 275 && rand.chance(0.5 * shotP)) {
      const corner = CY + (rand.chance(0.5) ? -1 : 1) * GOAL_HALF * rand.range(0.45, 0.85);
      doShoot(p, gx + state.dir[p.team] * 30, corner, clamp(1 - dGoal / 620, 0.45, 0.85));
      p.decide = 0.8; return;
    }
    const wide = Math.abs(p.y - CY) > 165;
    if (wide && Math.abs(p.x - gx) < 300 && rand.chance(0.62)) { doCross(p); p.decide = 0.9; return; }
    if (pressure < 92 || rand.chance(0.4)) {
      const aim = { x: state.dir[p.team], y: clamp((CY - p.y) / 320, -0.7, 0.7) };
      const through = rand.chance(state.tactic[p.team] === 2 ? 0.55 : 0.3);
      if (doPass(p, aim, through ? 'through' : 'pass')) { p.decide = rand.range(0.5, 1.0); return; }
    }
    if (pressure < 64 && rand.chance(0.4)) doSkill(p);
    p.decide = rand.range(0.35, 0.8);
  }

  function aiTeam(team, dt, ctrlTeam) {
    const b = state.ball;
    const owner = b.owner;
    const weHave = owner && owner.team === team;
    const theyHave = owner && owner.team !== team;
    const tactic = state.tactic[team];
    const pressBoost = team === 0 && state.callPress > 0 ? 1 : 0;
    const pressers = (tactic === 1 || pressBoost) ? 3 : tactic === 3 ? 1 : 2;
    const sortedByBall = teamPlayers(team).filter((p) => p.slot > 0)
      .sort((a, c) => dist(a, b) - dist(c, b));
    const pressSet = new Set(sortedByBall.slice(0, pressers).map((p) => p.slot));
    const shiftX = (b.x - CX) * (tactic === 3 ? 0.22 : tactic === 1 ? 0.44 : 0.36);
    const shiftY = (b.y - CY) * 0.24;
    const linePush = tactic === 1 ? state.dir[team] * 42 : tactic === 3 ? -state.dir[team] * 46 : 0;

    for (const p of teamPlayers(team)) {
      if (owner === p) {
        if (team !== ctrlTeam) {
          if (p.slot === 0) {
            p.decide -= dt;
            steer(p, ownGoalX(team) + state.dir[team] * 60, CY, baseSpeed(p) * 0.7, dt);
            if (p.decide <= 0) {
              const mate = teamPlayers(team).filter((m) => m.slot >= 5)
                .sort((a, c) => Math.abs(a.y - CY) - Math.abs(c.y - CY))[rand.int(0, 2)];
              state.stats.passes[team]++;
              kickBall(p, mate.x, mate.y, 680, { target: mate, pass: true, z: 4, vz: 290 });
              p.decide = 1;
            }
          } else aiOwner(p, dt);
        }
        continue;
      }
      if (team === ctrlTeam && p.slot === state.active) continue; // human-driven
      if (p.slot === 0) {
        // Keeper: arc between ball and goal, rush loose balls, spread on shots.
        const gx = ownGoalX(team);
        const looseClose = !owner && Math.abs(b.x - gx) < 190 && Math.abs(b.y - CY) < 190;
        const tx = looseClose ? b.x : gx + state.dir[team] * clamp(Math.abs(b.x - gx) * 0.14, 14, 74);
        const ty = looseClose ? b.y : CY + clamp((b.y - CY) * 0.42, -GOAL_HALF + 8, GOAL_HALF - 8);
        steer(p, tx, ty, baseSpeed(p) * (looseClose ? 1.15 : 0.95), dt);
        p.face = Math.atan2(b.y - p.y, b.x - p.x);
        continue;
      }
      const h = homePos(p);
      let tx = h.x + shiftX + linePush, ty = h.y + shiftY;
      if (weHave) {
        // Attacking runs: forwards stretch, wide men hug the line, fullback overlaps.
        if (p.slot >= 8) { tx += state.dir[team] * 88; ty += (p.y < CY ? -26 : 26); }
        if ((p.slot === 1 || p.slot === 4) && tactic !== 3) tx += state.dir[team] * 74;
        if (p.slot === 7) tx += state.dir[team] * 52;
        // Offer a passing angle near the ball.
        if (dist(p, owner) < 240) { tx = (tx + owner.x + state.dir[team] * 70) / 2; ty = (ty + p.y) / 2; }
      } else if (theyHave) {
        if (pressSet.has(p.slot)) {
          tx = owner.x + owner.vx * 0.22; ty = owner.y + owner.vy * 0.22;
          if (dist(p, owner) < 46 && p.tackleCd <= 0) {
            const diff = team === 1 ? DIFFICULTIES[state.difficulty].oppPress : 1;
            if (rand.chance(0.013 * diff * (tactic === 1 ? 1.5 : 1))) tryTackle(p, rand.chance(0.18));
          }
        } else if (p.slot <= 4) {
          // Mark goal-side of the nearest attacker.
          const mark = teamPlayers(1 - team).filter((o) => o.slot >= 7)
            .sort((a, c) => dist(a, p) - dist(c, p))[0];
          if (mark) { tx = (tx + mark.x - state.dir[team] * 30) / 2; ty = (ty + mark.y) / 2; }
        }
      } else if (b.target === p) {
        tx = b.x + b.vx * 0.18; ty = b.y + b.vy * 0.18;
      } else if (pressSet.has(p.slot) && dist(p, b) < 300) {
        tx = b.x; ty = b.y;
      }
      tx = clamp(tx, PITCH.x + 12, PITCH.x + PITCH.w - 12);
      ty = clamp(ty, PITCH.y + 12, PITCH.y + PITCH.h - 12);
      const urgency = pressSet.has(p.slot) && theyHave ? 1.12 : 0.92;
      steer(p, tx, ty, baseSpeed(p) * urgency, dt);
    }
  }

  // ---------------- ball ----------------
  function ballStep(dt) {
    const b = state.ball;
    if (b.owner) {
      const o = b.owner;
      const ahead = o.slot === 0 ? 4 : 15;
      b.x = o.x + Math.cos(o.face) * ahead;
      b.y = o.y + Math.sin(o.face) * ahead + 6;
      b.vx = o.vx; b.vy = o.vy; b.z = 0; b.vz = 0;
      state.stats.possession[o.team] += dt;
      return;
    }
    const friction = [0.42, 0.62, 0.58, 0.85][state.weather]; // rain slick, sleet heavy
    const damp = Math.exp(-dt * friction * (b.z > 2 ? 0.25 : 1));
    b.vx *= damp; b.vy *= damp;
    if (b.curve) { // Magnus-ish bend on crosses/shots
      const sp = Math.hypot(b.vx, b.vy) || 1;
      b.vx += (-b.vy / sp) * b.curve * dt; b.vy += (b.vx / sp) * b.curve * dt;
      b.curve *= Math.exp(-dt * 1.6);
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) {
      b.z += b.vz * dt; b.vz -= 620 * dt;
      if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 90 ? -b.vz * 0.42 : 0; }
    }
    b.trail.unshift({ x: b.x, y: b.y, z: b.z });
    b.trail = b.trail.slice(0, 14);
    const speed = Math.hypot(b.vx, b.vy);

    // Posts.
    for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
      for (const py of [CY - GOAL_HALF, CY + GOAL_HALF]) {
        if (Math.hypot(b.x - gx, b.y - py) < 11 && b.z < 46) {
          b.vx = -b.vx * 0.62; b.vy = (b.y - py) * 6 + b.vy * 0.4;
          b.x += Math.sign(CX - gx) * 8;
          state.events.push('post'); say('wide');
          feed(state.lastTouch, 'OFF THE POST!');
          state.crowdPulse = 0.9;
        }
      }
    }
    // Goals / out of bounds.
    if (b.x < PITCH.x - 6 || b.x > PITCH.x + PITCH.w + 6) {
      const rightGoal = b.x > CX;
      if (Math.abs(b.y - CY) < GOAL_HALF - 2 && b.z < 52) {
        const scoringTeam = state.dir[0] > 0 === rightGoal ? 0 : 1;
        goalScored(scoringTeam);
        return;
      }
      const attackingTeam = rightGoal ? (state.dir[0] > 0 ? 0 : 1) : (state.dir[0] > 0 ? 1 : 0);
      const lastTeam = b.lastTeam;
      if (lastTeam !== attackingTeam) {
        restartOut('corner', attackingTeam,
          rightGoal ? PITCH.x + PITCH.w - 14 : PITCH.x + 14,
          b.y < CY ? PITCH.y + 14 : PITCH.y + PITCH.h - 14);
      } else {
        restartOut('goalkick', 1 - attackingTeam,
          (rightGoal ? PITCH.x + PITCH.w : PITCH.x) + (rightGoal ? -86 : 86), CY);
      }
      return;
    }
    if (b.y < PITCH.y - 6 || b.y > PITCH.y + PITCH.h + 6) {
      const team = 1 - b.lastTeam;
      restartOut('throw', team, clamp(b.x, PITCH.x + 30, PITCH.x + PITCH.w - 30),
        b.y < CY ? PITCH.y + 12 : PITCH.y + PITCH.h - 12);
      return;
    }

    // Keeper save / catch.
    if (b.shot && b.shooter) {
      const gk = state.players[(1 - b.shooter.team) * 11];
      if (!gk.sentOff && dist(gk, b) < 40 && b.z < 56) {
        const diff = gk.team === 1 ? DIFFICULTIES[state.difficulty].gk : 1;
        const saveP = clamp((0.86 - speed / 2400) * diff + (gk.tackle - 70) / 220, 0.15, 0.95);
        gk.dive = 0.5;
        if (rand.chance(saveP)) {
          state.stats.saves[gk.team]++;
          gk.rating = clamp(gk.rating + 0.35, 4, 10);
          state.events.push('save'); say('save'); state.crowdPulse = 0.9;
          feed(gk.team, `SAVE — ${gk.name} keeps it out`);
          b.shot = false;
          if (speed < 640 && rand.chance(0.55)) {
            b.owner = gk; b.target = null; gk.decide = 1.1;
          } else {
            const away = b.y < CY ? -1 : 1;
            b.vx = -b.vx * 0.22; b.vy = away * rand.range(380, 640);
            b.lastTeam = gk.team; b.lastKicker = gk; state.lastTouch = gk.team;
          }
          return;
        }
      }
    }
    // Blocks and interceptions / reception.
    for (const p of state.players) {
      if (p.sentOff || p === b.lastKicker && speed > 200) continue;
      const d = dist(p, b);
      const reach = b.target === p ? 31 : 16;
      if (d > reach || b.z > 30) continue;
      if (b.shot && p.team !== b.shooter.team && p.slot !== 0) {
        if (rand.chance(0.75)) { // block
          b.vx = -b.vx * 0.28 + rand.range(-90, 90);
          b.vy = rand.range(-260, 260); b.shot = false;
          b.lastTeam = p.team; state.lastTouch = p.team;
          p.rating = clamp(p.rating + 0.18, 4, 10);
          feed(p.team, `Blocked by ${p.name}!`);
          state.events.push('tackle');
          return;
        }
        continue;
      }
      if (speed > 780 && b.target !== p) continue; // too hot to control
      // Reception.
      if (b.offsidePending === p) {
        state.stats.offsides[p.team]++;
        say('offside'); feed(1 - p.team, `Offside — ${p.name} flagged`);
        awardFreeKick(1 - p.team, p.x, p.y, 'Offside');
        return;
      }
      if (b.isPass && b.lastKicker && b.lastKicker.team === p.team && p !== b.lastKicker) {
        state.stats.passOk[p.team]++;
        state.assist = b.lastKicker; state.assistTimer = 6;
      }
      if (b.isCross && p.team === b.lastTeam && Math.abs(p.x - goalX(p.team)) < 190
        && rand.chance(0.62)) {
        // First-time header/volley from the cross!
        doShoot(p, goalX(p.team) + state.dir[p.team] * 26,
          CY + rand.range(-GOAL_HALF * 0.7, GOAL_HALF * 0.7), 0.62);
        return;
      }
      b.owner = p; b.target = null; b.shot = false; b.isPass = false; b.isCross = false;
      b.offsidePending = null; p.decide = Math.max(p.decide, rand.range(0.3, 0.7));
      if (p.team === 0 && p.slot > 0) state.active = p.slot;
      return;
    }
    if (speed < 26 && b.z === 0) { // dead ball: nearest collects
      const p = nearestPlayer(state.lastTouch, b, false);
      if (dist(p, b) < 60) { b.owner = p; b.target = null; b.shot = false; }
    }
  }

  // ---------------- human control ----------------
  function humanStep(dt, ctrl) {
    const b = state.ball;
    const pressed = ctrl.pressed || new Set();
    // Live management keys work in any phase.
    if (pressed.has('KeyF')) {
      const i = FORMATION_ORDER.indexOf(state.formation[0]);
      state.formation[0] = FORMATION_ORDER[(i + 1) % FORMATION_ORDER.length];
      applyFormation(0);
      banner('FORMATION', `Neon Vale switch to ${state.formation[0]}`, 1.5);
      state.events.push('ui');
    }
    if (pressed.has('KeyG')) {
      state.tactic[0] = (state.tactic[0] + 1) % TACTICS.length;
      banner('TACTIC', `Vale: ${TACTICS[state.tactic[0]]}`, 1.5);
      state.events.push('ui');
    }
    if (pressed.has('KeyB')) substitute(0);
    if (pressed.has('KeyV')) {
      state.weather = (state.weather + 1) % WEATHERS.length;
      banner('WEATHER', `${WEATHERS[state.weather]} over the derby — ball ${state.weather === 0 ? 'skids' : state.weather === 3 ? 'holds up' : 'runs true'}`, 1.5);
    }
    if (pressed.has('KeyE')) { state.callPress = 4; say('tackle'); }

    const owner = b.owner;
    if (owner && owner.team === 0 && owner.slot > 0) state.active = owner.slot;
    else if (state.manualSwitch <= 0 && (!owner || owner.team === 1)) {
      state.active = nearestSlot(0, b);
    }
    if (pressed.has('KeyQ') || pressed.has('Tab')) {
      const sorted = teamPlayers(0).filter((p) => p.slot > 0)
        .sort((a, c) => dist(a, b) - dist(c, b));
      const cur = sorted.findIndex((p) => p.slot === state.active);
      state.active = sorted[(cur + 1) % sorted.length].slot;
      state.manualSwitch = 1.6;
    }
    const p = activePlayer();
    if (!p || p.sentOff) return;

    const inFreeKick = state.phase === PHASE_FREEKICK && state.freeKick && state.freeKick.team === 0;
    if (state.phase !== PHASE_PLAY && !inFreeKick) return;
    const taker = inFreeKick ? state.freeKick.taker : p;
    const actor = owner === taker || owner === p ? (inFreeKick ? taker : p) : p;

    // Movement (not while standing over a free kick).
    if (!inFreeKick) {
      const sprint = ctrl.sprint && p.stamina > 2;
      const speed = baseSpeed(p) * (sprint ? 1.42 : 1) * (owner === p ? 0.94 : 1.04);
      if (ctrl.axis.x || ctrl.axis.y) {
        steer(p, p.x + ctrl.axis.x * 120, p.y + ctrl.axis.y * 120, speed, dt);
        if (sprint) p.stamina = clamp(p.stamina - dt * 7.5, 0, 100);
      } else {
        p.vx *= Math.exp(-dt * 8); p.vy *= Math.exp(-dt * 8);
      }
    }

    const aimFromInput = () => {
      if (ctrl.mouse) {
        const dx = ctrl.mouse.x - actor.x, dy = ctrl.mouse.y - actor.y;
        const m = Math.hypot(dx, dy) || 1;
        return { x: dx / m, y: dy / m };
      }
      return { x: Math.cos(actor.face), y: Math.sin(actor.face) };
    };

    if (owner === actor) {
      if (pressed.has('KeyJ') || pressed.has('KeyZ') || ctrl.click) {
        const aim = ctrl.click
          ? (() => { const dx = ctrl.click.x - actor.x, dy = ctrl.click.y - actor.y; const m = Math.hypot(dx, dy) || 1; return { x: dx / m, y: dy / m }; })()
          : (ctrl.axis.x || ctrl.axis.y) ? ctrl.axis : aimFromInput();
        if (doPass(actor, aim) && inFreeKick) { state.phase = PHASE_PLAY; state.freeKick = null; }
      } else if (pressed.has('KeyK') || pressed.has('KeyX')) {
        const aim = (ctrl.axis.x || ctrl.axis.y) ? ctrl.axis : { x: state.dir[0], y: 0 };
        if (doPass(actor, aim, 'through') && inFreeKick) { state.phase = PHASE_PLAY; state.freeKick = null; }
      } else if (pressed.has('KeyU') || pressed.has('KeyC') && false) {
        if (doCross(actor) && inFreeKick) { state.phase = PHASE_PLAY; state.freeKick = null; }
      } else if (pressed.has('KeyI')) {
        doSkill(actor);
      }
      // Charged shot.
      if (ctrl.shootHeld) {
        state.charging = true;
        state.power = clamp(state.power + dt / 0.95, 0, 1);
      } else if (state.charging) {
        const gx = goalX(0);
        const tx = ctrl.mouse ? ctrl.mouse.x : gx + state.dir[0] * 30;
        const ty = ctrl.mouse ? ctrl.mouse.y : CY;
        doShoot(actor, tx, ty, Math.max(0.25, state.power));
        state.charging = false; state.power = 0;
        if (inFreeKick) { state.phase = PHASE_PLAY; state.freeKick = null; }
      }
    } else {
      state.charging = false; state.power = 0;
      if (pressed.has('KeyL') || pressed.has('KeyC')) tryTackle(p, ctrl.sprint);
      if (pressed.has('KeyJ') && owner && owner.team === 1) tryTackle(p, false);
    }
  }

  function aiFreeKick(dt, hasHuman) {
    const fk = state.freeKick;
    if (!fk) return;
    fk.timer -= dt;
    // A human taker gets time to line it up; the clock (or no human at all,
    // e.g. the title-screen ambient match) eventually forces the restart.
    if (fk.timer > 0 && (fk.team !== 0 || hasHuman)) return;
    if (fk.team === 0 && hasHuman && fk.timer > 0) return;
    const taker = fk.taker;
    state.phase = PHASE_PLAY; state.freeKick = null;
    const dGoal = Math.abs(taker.x - goalX(fk.team));
    if (fk.penalty || dGoal < 340) {
      doShoot(taker, goalX(fk.team) + state.dir[fk.team] * 26,
        CY + (rand.chance(0.5) ? -1 : 1) * GOAL_HALF * rand.range(0.4, 0.85),
        fk.penalty ? 0.72 : 0.68);
    } else {
      doPass(taker, { x: state.dir[fk.team], y: clamp((CY - taker.y) / 300, -0.6, 0.6) });
    }
  }

  function integrate(dt) {
    for (const p of state.players) {
      if (p.sentOff) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.x = clamp(p.x, PITCH.x - 26, PITCH.x + PITCH.w + 26);
      p.y = clamp(p.y, PITCH.y - 18, PITCH.y + PITCH.h + 18);
      const sp = Math.hypot(p.vx, p.vy);
      p.runPhase += dt * (4 + sp / 16);
      if (sp < 60) p.stamina = clamp(p.stamina + dt * 1.5, 0, 100);
      else if (sp > 210) p.stamina = clamp(p.stamina - dt * 2.2, 0, 100);
      p.skillCd = Math.max(0, p.skillCd - dt);
      p.tackleCd = Math.max(0, p.tackleCd - dt);
      p.lunge = Math.max(0, p.lunge - dt);
      p.dive = Math.max(0, p.dive - dt);
      p.celebrate = Math.max(0, p.celebrate - dt);
    }
    // Separation so bodies do not stack.
    const ps = state.players.filter((p) => !p.sentOff);
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], c = ps[j];
        const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 21) {
          const push = (21 - d) / 2;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          c.x += (dx / d) * push; c.y += (dy / d) * push;
        }
      }
    }
  }

  function step(dt, ctrl) {
    state.events = [];
    state.aiClock += dt;
    state.manualSwitch = Math.max(0, state.manualSwitch - dt);
    state.callPress = Math.max(0, state.callPress - dt);
    state.assistTimer = Math.max(0, state.assistTimer - dt);
    state.crowdPulse = Math.max(0.25, state.crowdPulse - dt * 0.22);
    if (state.commentaryTimer > 0) state.commentaryTimer -= dt;
    if (state.banner) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0) state.banner = null;
    }
    for (const pt of state.particles) {
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += 300 * dt; pt.vx *= Math.exp(-dt * 1.4); pt.rot += dt * 6;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);

    if (state.phase === PHASE_FULLTIME) { integrate(dt); return; }

    if (state.phase === PHASE_KICKOFF || state.phase === PHASE_GOAL
      || state.phase === PHASE_RESTART || state.phase === PHASE_HALF) {
      state.phaseTimer -= dt;
      if (ctrl) humanStep(dt, ctrl); // management keys still live
      integrate(dt);
      if (state.phaseTimer <= 0) {
        if (state.phase === PHASE_GOAL) {
          placeKickoff(state.scorer ? 1 - state.scorer.team : 0);
          state.phase = PHASE_KICKOFF; state.phaseTimer = 1.1;
        } else if (state.phase === PHASE_HALF) {
          state.half = 2; state.dir = [-1, 1];
          if (state.weather === 1) state.weather = 0;
          placeKickoff(1);
          state.phase = PHASE_KICKOFF; state.phaseTimer = 1.4;
          banner('SECOND HALF', 'Sides swapped — Vale now attack LEFT · Ember kick off', 2.2);
          feed(1, 'Second half — Ember kick off, Vale attack left');
        } else if (state.phase === PHASE_RESTART) {
          executeRestart();
        } else {
          state.phase = PHASE_PLAY;
          state.events.push('whistle');
        }
      }
      return;
    }

    // Live play (or a free kick being lined up).
    state.clock += dt * (MATCH_MINUTES / state.matchSeconds);
    state.added = clamp(1 + Math.floor((state.stats.fouls[0] + state.stats.fouls[1]
      + state.score[0] + state.score[1]) / 3), 1, 5);
    if (state.half === 1 && state.clock >= 45) {
      state.clock = 45;
      state.phase = PHASE_HALF; state.phaseTimer = 3.0;
      banner('HALF-TIME', `VALE ${state.score[0]}–${state.score[1]} EMBER · xG ${state.stats.xg[0].toFixed(2)}–${state.stats.xg[1].toFixed(2)} · press F/G/B to adjust`, 2.9);
      feed(0, `Half-time ${state.score[0]}–${state.score[1]}`);
      say('half'); state.events.push('whistle');
      // AI half-time tweak.
      if (state.score[1] < state.score[0]) { state.formation[1] = '3-5-2'; state.tactic[1] = 1; }
      else if (state.score[1] > state.score[0]) { state.formation[1] = '5-3-2'; state.tactic[1] = 3; }
      applyFormation(1);
      return;
    }
    if (state.half === 2 && state.clock >= MATCH_MINUTES + state.added) {
      state.clock = MATCH_MINUTES + state.added;
      state.phase = PHASE_FULLTIME;
      const motm = [...state.players].sort((a, b) => b.rating - a.rating)[0];
      banner('FULL TIME', `VALE ${state.score[0]}–${state.score[1]} EMBER · Player of the match: ${motm.name} ${motm.rating.toFixed(1)}`, 99);
      feed(0, `Full time ${state.score[0]}–${state.score[1]}`);
      state.events.push('whistle');
      burst(CX - 260, PITCH.y + 40, ['#17c9ec', '#ffd94d', '#ffffff'], 70, 260);
      burst(CX + 260, PITCH.y + 40, ['#e83a4a', '#ffd94d', '#ffffff'], 70, 260);
      return;
    }
    // Late-game AI management + subs.
    if (state.clock > 68 && !state.subFlags[1]) {
      state.subFlags[1] = true; substitute(1);
      if (state.score[1] < state.score[0]) { state.formation[1] = '3-5-2'; state.tactic[1] = 1; applyFormation(1); }
      if (state.score[1] > state.score[0] && state.clock > 78) { state.formation[1] = '5-3-2'; state.tactic[1] = 3; applyFormation(1); }
    }
    if (state.clock > 78 && !state.subFlags[0]) { state.subFlags[0] = true; substitute(1); }

    if (ctrl) humanStep(dt, ctrl);
    if (state.phase === PHASE_FREEKICK) aiFreeKick(dt, !!ctrl);
    if (state.phase === PHASE_PLAY || state.phase === PHASE_FREEKICK) {
      aiTeam(0, dt, ctrl ? 0 : -1);
      aiTeam(1, dt, ctrl ? 0 : -1);
    }
    integrate(dt);
    if (state.phase === PHASE_PLAY) ballStep(dt);
    else if (state.ball.owner) ballStep(dt); // keep ball glued to taker

    // Momentum: territory + possession, sampled for the sparkline.
    const territory = (state.ball.x - CX) / (PITCH.w / 2) * state.dir[0];
    const poss = state.ball.owner ? (state.ball.owner.team === 0 ? 0.35 : -0.35) : 0;
    state.momentum += ((territory * 0.75 + poss) - state.momentum) * dt * 0.55;
    state.momentum = clamp(state.momentum, -1, 1);
    if (Math.floor(state.aiClock * 2) !== Math.floor((state.aiClock - dt) * 2)) {
      state.momentumHist.push(state.momentum);
      if (state.momentumHist.length > 90) state.momentumHist.shift();
    }
  }

  reset();
  return {
    state, reset, step, banner, burst, substitute,
    helpers: { goalX, ownGoalX, homePos, offsideLine, xgAt, applyFormation, placeKickoff },
  };
}
