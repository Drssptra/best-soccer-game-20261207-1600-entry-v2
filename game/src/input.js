// Keyboard + mouse input. Held state for movement/sprint/shoot-charge,
// edge-triggered pressed set for passes/tackles/tactics, click aim points.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_HELP = 16;

export function createInput(canvas, toLogical) {
  const keys = new Set();
  const pressed = new Set();
  let actions = 0;
  let click = null;
  let mouseDown = false, rightDown = false;
  const mouse = { x: 900, y: 344 };

  const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);
  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) {
      pressed.add(e.code);
      if (e.code === 'Enter' || e.code === 'Space') actions |= ACTION_CONFIRM;
      if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
      if (e.code === 'KeyR') actions |= ACTION_RESTART;
      if (e.code === 'KeyM') actions |= ACTION_MUTE;
      if (e.code === 'KeyH') actions |= ACTION_HELP;
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); mouseDown = false; rightDown = false; });

  canvas.addEventListener('pointermove', (e) => {
    const p = toLogical(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = toLogical(e.clientX, e.clientY);
    mouse.x = p.x; mouse.y = p.y;
    actions |= ACTION_CONFIRM;
    if (e.button === 2) rightDown = true;
    else { mouseDown = true; click = { x: p.x, y: p.y }; }
  });
  window.addEventListener('pointerup', (e) => {
    if (e.button === 2) rightDown = false; else mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    mouse,
    axis() {
      let x = 0, y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      const m = Math.hypot(x, y);
      return m ? { x: x / m, y: y / m } : { x: 0, y: 0 };
    },
    sprint: () => keys.has('ShiftLeft') || keys.has('ShiftRight'),
    shootHeld: () => keys.has('Space') || rightDown,
    takeActions() { const a = actions; actions = 0; return a; },
    takePressed() { const p = new Set(pressed); pressed.clear(); return p; },
    takeClick() { const c = click; click = null; return c; },
  };
}
