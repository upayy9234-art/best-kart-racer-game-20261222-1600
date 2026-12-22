// Sunspill Grand Prix — keyboard and mouse input.
// Drive with WASD or arrows, Shift to drift, Space/E (or click) for the
// item, P/Esc pause, R restart, M mute. Menu buttons are mouse targets
// registered by the HUD each frame; clicks are queued for the main loop.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();      // edge-triggered, cleared per frame
    this.clicks = [];              // queued {x, y} in canvas coordinates
    this.mouse = { x: 0, y: 0 };
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k))
        e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    const toCanvas = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height),
      };
    };
    canvas.addEventListener('mousemove', (e) => { this.mouse = toCanvas(e); });
    canvas.addEventListener('mousedown', (e) => this.clicks.push(toCanvas(e)));
    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      if (t) this.clicks.push(toCanvas(t));
    }, { passive: true });
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }
  hit(...names) { return names.some((n) => this.pressed.has(n)); }

  // Driving control snapshot for the player kart.
  control() {
    const throttle = (this.down('w', 'arrowup') ? 1 : 0) +
                     (this.down('s', 'arrowdown') ? -1 : 0);
    const steer = (this.down('d', 'arrowright') ? 1 : 0) +
                  (this.down('a', 'arrowleft') ? -1 : 0);
    return { throttle, steer, drift: this.down('shift') };
  }

  itemPressed() { return this.hit(' ', 'e', 'enter'); }

  // Consume queued clicks; returns them oldest-first.
  takeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }

  endFrame() { this.pressed.clear(); }
}
