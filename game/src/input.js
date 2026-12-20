// FIRELINE input: keyboard flight controls plus mouse steering and
// clickable screen buttons. Produces the input object the engine steps.
export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.mouse = { x: 640, y: 400, active: false, down: false, movedAt: -1e9 };
    this.hooks = hooks;
    addEventListener("keydown", (e) => {
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      hooks.onKey(e.code);
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    canvas.addEventListener("mousemove", (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) / r.width * 1280;
      this.mouse.y = (e.clientY - r.top) / r.height * 800;
      this.mouse.active = true;
      this.mouse.movedAt = performance.now();
    });
    canvas.addEventListener("mousedown", (e) => {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * 1280;
      const y = (e.clientY - r.top) / r.height * 800;
      this.mouse.down = true;
      hooks.onClick(x, y);
    });
    addEventListener("mouseup", () => { this.mouse.down = false; });
  }
  read() {
    const k = this.keys;
    let pitch = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    let bank = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    // Mouse steer only while the pointer is actually being moved: a
    // mouse parked at the screen edge after one click used to bank and
    // pitch the aircraft forever whenever the keys were released.
    if (pitch === 0 && bank === 0 && this.mouse.active &&
        performance.now() - this.mouse.movedAt < 2500) {
      // Mouse steer: pointer offset from centre is the stick.
      bank = Math.max(-1, Math.min(1, (this.mouse.x - 640) / 340));
      pitch = Math.max(-1, Math.min(1, (400 - this.mouse.y) / 260));
      if (Math.abs(bank) < 0.08) bank = 0;
      if (Math.abs(pitch) < 0.08) pitch = 0;
    }
    return {
      pitch, bank,
      throttleDelta: (k.has("ShiftLeft") || k.has("ShiftRight") ? 0.55 : 0) -
        (k.has("ControlLeft") || k.has("ControlRight") ? 0.55 : 0),
      scoop: k.has("KeyF"),
    };
  }
}
