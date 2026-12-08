// Boot + loop for Floodlight Derby II. Screens: title (lineups + controls),
// play (kickoff / live / goal / free kick / half-time), paused, full time.
// Fixed 1/60 simulation steps; rendering every animation frame.
// ?seed=N fixes match randomness. ?shot=action|attack|goal|fulltime stages
// that scene for a screenshot and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, PHASE_FULLTIME } from './world.js';
import { ACTION_CONFIRM, ACTION_HELP, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const MATCH_LENGTHS = [150, 240, 360];
let matchLengthIdx = 1;
world.state.matchSeconds = MATCH_LENGTHS[matchLengthIdx];

function readBest() {
  try { return window.localStorage.getItem(BEST_KEY) || ''; } catch { return ''; }
}
function saveBest(state) {
  const [a, b] = state.score;
  const label = `${a}–${b} ${a > b ? 'win' : a === b ? 'draw' : 'loss'}`;
  try {
    const prev = readBest();
    const prevDiff = prev ? Number.parseInt(prev, 10) - Number.parseInt(prev.split('–')[1], 10) : -99;
    if (a - b >= prevDiff) window.localStorage.setItem(BEST_KEY, label);
  } catch { /* storage may be off; the result still shows */ }
  return readBest();
}

function drainAudio() {
  for (const ev of world.state.events) {
    if (ev === 'kick') audio.kick(1);
    else if (ev === 'pass') audio.pass();
    else if (ev === 'tackle') audio.tackle();
    else if (ev === 'post') { audio.post(); audio.cheer(false); }
    else if (ev === 'save') { audio.save(); audio.cheer(false); }
    else if (ev === 'whistle') audio.whistle(1);
    else if (ev === 'card') audio.card();
    else if (ev === 'goal') audio.cheer(true);
    else if (ev === 'ui') audio.ui();
  }
  audio.setCrowd(world.state.crowdPulse);
}

if (shot) {
  const scene = stageShot(shot, world);
  const paint = () => renderer.draw(world.state, scene.screen,
    { mouse: scene.mouse, time: scene.time, best: '2–1 win', muted: false });
  paint();
  paint();
  window.__shotReady = true;
  requestAnimationFrame(paint);
} else {
  const input = createInput(canvas, renderer.toLogical);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let elapsed = 0;
  let prevScore = '0-0';
  let announcedFullTime = false;

  const announce = (msg) => { status.textContent = msg; };
  announce('Floodlight Derby II. Neon Vale versus Ember City. Press Enter or click for kick-off.');

  function startMatch() {
    audio.unlock();
    world.reset({ difficulty: world.state.difficulty, matchSeconds: MATCH_LENGTHS[matchLengthIdx] });
    screen = SCREEN_PLAY;
    accumulator = 0; prevScore = '0-0'; announcedFullTime = false;
    audio.whistle(1); audio.cheer(false);
    announce('Kick-off. You are Neon Vale in cyan, attacking right in the first half. WASD to move, J to pass, hold Space to shoot, F changes formation, G changes tactic.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, 0.25);
    last = now;
    elapsed += frameDt;
    const actions = input.takeActions();
    const pressed = input.takePressed();
    const click = input.takeClick();

    if (actions & ACTION_MUTE) { audio.unlock(); announce(audio.toggleMute() ? 'Sound muted.' : 'Sound on.'); }
    if (pressed.has('Digit1')) world.state.difficulty = 0;
    if (pressed.has('Digit2')) world.state.difficulty = 1;
    if (pressed.has('Digit3')) world.state.difficulty = 2;
    if (pressed.has('KeyT') && screen === SCREEN_TITLE) {
      matchLengthIdx = (matchLengthIdx + 1) % MATCH_LENGTHS.length;
      world.state.matchSeconds = MATCH_LENGTHS[matchLengthIdx];
      audio.ui();
    }

    if (screen === SCREEN_TITLE) {
      world.state.phaseTimer = 1.8;
      world.step(frameDt, null);
      if (actions & ACTION_CONFIRM) startMatch();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) { screen = SCREEN_PLAY; announce('Play resumed.'); }
      if (actions & ACTION_RESTART) startMatch();
    } else if (screen === SCREEN_OVER) {
      world.step(frameDt, null);
      if (actions & (ACTION_RESTART | ACTION_CONFIRM)) startMatch();
    } else {
      if (actions & ACTION_PAUSE) { screen = SCREEN_PAUSED; announce('Paused. Team talk.'); }
      else if (actions & ACTION_RESTART) startMatch();
      else if (actions & ACTION_HELP) { screen = SCREEN_PAUSED; announce('Paused. Controls are on screen.'); }
      else {
        accumulator += frameDt;
        let first = true;
        while (accumulator >= STEP) {
          const ctrl = {
            axis: input.axis(),
            sprint: input.sprint(),
            shootHeld: input.shootHeld(),
            pressed: first ? pressed : new Set(),
            click: first ? click : null,
            mouse: input.mouse,
          };
          world.step(STEP, ctrl);
          drainAudio();
          first = false;
          accumulator -= STEP;
          const s = world.state;
          const scoreKey = `${s.score[0]}-${s.score[1]}`;
          if (scoreKey !== prevScore) {
            prevScore = scoreKey;
            announce(`Goal! Neon Vale ${s.score[0]}, Ember City ${s.score[1]}. ${s.scorer ? s.scorer.name + ' scores.' : ''}`);
          }
          if (s.phase === PHASE_FULLTIME && !announcedFullTime) {
            announcedFullTime = true;
            screen = SCREEN_OVER;
            best = saveBest(s);
            audio.whistle(3);
            announce(`Full time. Neon Vale ${s.score[0]}, Ember City ${s.score[1]}. Press R for a rematch.`);
            break;
          }
        }
      }
    }
    renderer.draw(world.state, screen, { mouse: input.mouse, time: elapsed, best, muted: audio.muted });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
  });
  requestAnimationFrame(frame);
}
