// input.js — keyboard driving (WASD / arrows, Shift drift, Space item) plus
// mouse clicks for menus. Exposes a polled control state and one-shot presses.

export const keys = new Set();
const pressed = new Set();
export const pointer = { x: 0, y: 0, clicked: false };

export function installInput(canvas, onFirstGesture) {
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code); onFirstGesture();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) * (1280 / r.width);
    pointer.y = (e.clientY - r.top) * (720 / r.height);
  });
  canvas.addEventListener('pointerdown', () => { pointer.clicked = true; onFirstGesture(); });
}

export function playerControls() {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

export function consumePress(code) {
  if (!pressed.has(code)) return false;
  pressed.delete(code); return true;
}

export function consumeClick() {
  const c = pointer.clicked; pointer.clicked = false; return c;
}

export function endFrame() { pressed.clear(); pointer.clicked = false; }
