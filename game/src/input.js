// Keyboard and pointer input. Held keys give a steering vector; the mouse aims and
// fires; one-shot presses (start, restart, pause, mute) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and never
// counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const DASH_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const BOMB_KEYS = new Set(['KeyB', 'KeyX']);

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let clicked = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code) || DASH_KEYS.has(event.code) || BOMB_KEYS.has(event.code)) {
      keys.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
  });

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  }
  canvas.addEventListener('pointermove', trackPointer);
  canvas.addEventListener('pointerdown', (event) => {
    trackPointer(event);
    mouseDown = true;
    clicked = { x: mouseX, y: mouseY };
    event.preventDefault();
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  function axis(negative, positive) {
    let value = 0;
    for (const code of negative) if (keys.has(code)) value -= 1;
    for (const code of positive) if (keys.has(code)) value += 1;
    return value;
  }

  return {
    /** Steering vector, each component -1, 0 or 1 (diagonals are not normalised here). */
    move() {
      return { x: axis(LEFT, RIGHT), y: axis(UP, DOWN) };
    },
    /** True while Space is held or the mouse button is held. */
    firing() {
      return keys.has('Space') || mouseDown;
    },
    /** True while either Shift key is held: the dash trigger. The world watches
     *  for the press edge, so holding Shift does not re-dash on its own. */
    dash() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    /** True while B (or X) is held: the bomb trigger, edge-watched by the world
     *  exactly like the dash, so one press spends exactly one bomb. */
    bomb() {
      return keys.has('KeyB') || keys.has('KeyX');
    },
    /** The mouse position in canvas (CSS) pixels. */
    mouse() {
      return { x: mouseX, y: mouseY };
    },
    /** The last click since the last call, in canvas pixels, or null. */
    takeClick() {
      const taken = clicked;
      clicked = null;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
