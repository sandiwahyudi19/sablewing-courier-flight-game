// Keyboard, mouse and touch all feed one small input struct the flight model
// reads. Mouse steering is relative to screen centre (move right to bank
// right, pull down to climb, like a stick); keys always override the mouse.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false };
  const touch = { roll: 0, pitch: 0, throttle: 0 };
  const pressed = new Set();

  addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (!e.repeat) pressed.add(k);
    keys.add(k);
  });
  addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  addEventListener("blur", () => keys.clear());

  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener("pointerleave", () => { mouse.active = false; });

  const bindHold = (id, on, off) => {
    const el = document.getElementById(id);
    if (!el) return;
    const start = (e) => { e.preventDefault(); on(); };
    const end = (e) => { e.preventDefault(); off(); };
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", end);
  };
  bindHold("tLeft", () => touch.roll = -1, () => touch.roll = 0);
  bindHold("tRight", () => touch.roll = 1, () => touch.roll = 0);
  bindHold("tUp", () => touch.pitch = 1, () => touch.pitch = 0);
  bindHold("tDown", () => touch.pitch = -1, () => touch.pitch = 0);
  bindHold("tThr", () => touch.throttle = 1, () => touch.throttle = 0);

  const dead = (v, zone = 0.14) => (Math.abs(v) < zone ? 0 : (v - Math.sign(v) * zone) / (1 - zone));

  return {
    // One-frame key presses (pause, camera, mute…) consumed by the caller.
    takePress(k) {
      if (pressed.has(k)) { pressed.delete(k); return true; }
      return false;
    },
    read() {
      let roll = 0, pitch = 0, rudder = 0, throttleDelta = 0;
      if (keys.has("a") || keys.has("arrowleft")) roll -= 1;
      if (keys.has("d") || keys.has("arrowright")) roll += 1;
      if (keys.has("arrowup")) pitch -= 1;    // push the nose down
      if (keys.has("arrowdown")) pitch += 1;  // pull back to climb
      if (keys.has("q")) rudder -= 1;
      if (keys.has("e")) rudder += 1;
      if (keys.has("w")) throttleDelta += 1;
      if (keys.has("s")) throttleDelta -= 1;
      if (roll === 0 && mouse.active) roll = dead(mouse.x) * 0.95;
      if (pitch === 0 && mouse.active) pitch = dead(mouse.y) * 0.85;
      if (touch.roll) roll = touch.roll;
      if (touch.pitch) pitch = touch.pitch;
      if (touch.throttle) throttleDelta = 1;
      return {
        roll, pitch, rudder, throttleDelta,
        brake: keys.has("b") || keys.has(" "),
      };
    },
  };
}
