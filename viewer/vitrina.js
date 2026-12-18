// Navigation for the public gallery. All distances are relative to the visible scene.
const element = id => document.getElementById(id);
const bound = (v, limit) => Math.max(-limit, Math.min(v, limit));
const keys = new Map([
  ["w", [0, 1]], ["s", [0, -1]], ["a", [-1, 0]], ["d", [1, 0]],
  ["arrowup", [0, 1]], ["arrowdown", [0, -1]],
  ["arrowleft", [-1, 0]], ["arrowright", [1, 0]]
]);

export function makeGallery({ exhibit, view, surface, box, origin, animate, home, interrupt, inTour, immersive }) {
  const overlay = element("gallery");
  const stick = element("stick");
  const action = element("illustrate");
  const switcher = element("walk");
  const held = new Set();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let press = null;
  function cancelPress() {
    press = null;
    exhibit.hold(false);
  }
  const eye = view.position;
  const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const edge = span * 1.45;
  const clearance = span * .115;
  const velocity = eye.clone().set(0, 0, 0);
  const aim = eye.clone();
  let enabled = false, yaw = 0, pitch = 0;
  let pointer = null, finger = null, horizontal = 0, vertical = 0;

  function releaseStick() {
    finger = null;
    horizontal = vertical = 0;
    stick.firstElementChild.style.transform = "";
  }

  function halt() {
    releaseStick();
    pointer = null;
    cancelPress();
    held.clear();
    velocity.set(0, 0, 0);
  }

  function resize() {
    view.fov = Math.min(74, 54 / Math.min(1, view.aspect));
    view.updateProjectionMatrix();
  }

  function activate(on) {
    halt();
    enabled = on;
    overlay.hidden = !on;
    action.hidden = true;
    switcher.textContent = on ? "Vistas y XR" : "Recorrer";
    document.body.classList.toggle("gallery-mode", on);
    if (!on) return;
    eye.fromArray(origin.position);
    eye.z *= 1.38;
    eye.x = exhibit.target.x + span * .031;
    aim.copy(exhibit.target).sub(eye);
    aim.x = 0;
    yaw = Math.atan2(-aim.x, -aim.z);
    pitch = Math.atan2(aim.y, Math.hypot(aim.x, aim.z)) - .045;
    view.rotation.set(pitch, yaw, 0, "YXZ");
    resize();
  }

  function free() {
    return enabled && !immersive() && !document.querySelector("dialog[open]");
  }

  function play() {
    if (free() && !action.hidden) animate();
  }

  action.onclick = play;
  window.addEventListener("keydown", event => {
    if (event.metaKey || event.ctrlKey || event.altKey || immersive() || document.querySelector("dialog[open]")) return;
    const key = event.key.toLowerCase();
    if (key === "escape" && !event.repeat && (inTour() || enabled)) home();
    if (!enabled) return;
    if (key === "f" && !event.repeat) play();
    if (keys.has(key)) {
      event.preventDefault();
      if (!event.repeat) held.add(key);
    }
  });
  window.addEventListener("keyup", event => held.delete(event.key.toLowerCase()));
  window.addEventListener("blur", halt);
  document.addEventListener("visibilitychange", halt);

  function steer(event) {
    if (finger !== event.pointerId) return;
    const rect = stick.getBoundingClientRect();
    const radius = rect.width * .32;
    const x = (event.clientX - rect.left - rect.width / 2) / radius;
    const y = (event.clientY - rect.top - rect.height / 2) / radius;
    const distance = Math.hypot(x, y);
    const factor = distance < .12 ? 0 : Math.min(1, (distance - .12) / .88) / distance;
    horizontal = x * factor;
    vertical = -y * factor;
    stick.firstElementChild.style.transform =
      "translate(" + horizontal * radius + "px," + -vertical * radius + "px)";
  }
  stick.onpointerdown = e => {
    if (!free() || finger !== null) return;
    e.preventDefault();
    finger = e.pointerId;
    stick.setPointerCapture(finger);
    steer(e);
  };
  stick.onpointermove = steer;
  stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture = e => {
    if (finger === e.pointerId) releaseStick();
  };
  surface.addEventListener("wheel", interrupt, { passive: true });
  surface.addEventListener("touchstart", e => {
    if (free() && e.cancelable) e.preventDefault();
  }, { passive: false });
  surface.addEventListener("pointerdown", e => {
    interrupt();
    if (pointer) { cancelPress(); return; }
    if (!free() || e.button !== 0) return;
    pointer = e;
    if (exhibit.hit(e, view, surface)) {
      press = e;
      exhibit.hold(true);
    }
    surface.setPointerCapture(e.pointerId);
  });
  surface.addEventListener("pointermove", e => {
    if (pointer?.pointerId !== e.pointerId || !free()) return;
    if (press) {
      if (Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) <= 6) return;
      cancelPress();
    }
    const sensitivity = e.pointerType === "touch" ? .005 : .0035;
    yaw -= (e.clientX - pointer.clientX) * sensitivity;
    pitch = bound(pitch - (e.clientY - pointer.clientY) * sensitivity, 1.22);
    pointer = e;
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    surface.addEventListener(name, e => {
      if (e.pointerId !== pointer?.pointerId) return;
      pointer = null;
      const tap = press && name === "pointerup" && free() &&
        Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) <= 6 &&
        exhibit.hit(e, view, surface);
      cancelPress();
      if (tap) {
        exhibit.click();
        animate();
      }
    });
  }

  function frame(seconds, pad, playing) {
    if (!free()) return;
    const dt = Math.max(0, Math.min(seconds, .05));
    let x = horizontal, z = vertical;
    for (const key of held) {
      const [dx, dz] = keys.get(key);
      x += dx;
      z += dz;
    }
    if (pad.connected) {
      x += pad.moveX;
      z -= pad.moveZ;
      yaw -= pad.lookX * dt * 1.6;
      pitch = bound(pitch - pad.lookY * dt * 1.2, 1.22);
    }
    view.rotation.set(pitch, yaw, 0, "YXZ");
    const speed = span * (reduced.matches ? .20 : .275) / Math.max(1, Math.hypot(x, z));
    aim.set(x, 0, -z).applyAxisAngle(view.up, yaw).multiplyScalar(speed);
    // Integrate the speed ramp over the frame; keep stopping distance stable at low FPS.
    const damping = x || z ? 8 : 19;
    const blend = 1 - Math.exp(-dt * damping);
    eye.addScaledVector(velocity, blend / damping);
    eye.addScaledVector(aim, dt - blend / damping);
    velocity.lerp(aim, blend);
    if (velocity.lengthSq() < 1e-6) velocity.set(0, 0, 0);
    eye.y = origin.position[1];
    if (Math.abs(eye.x) >= edge) velocity.x = 0;
    if (Math.abs(eye.z) >= edge) velocity.z = 0;
    eye.x = bound(eye.x, edge);
    eye.z = bound(eye.z, edge);

    // Project the visitor out of the display footprint, sliding around corners.
    box.clampPoint(eye, aim);
    aim.y = eye.y;
    aim.sub(eye);
    const distance = aim.length();
    if (distance < clearance && distance > 0) {
      aim.divideScalar(distance);
      eye.addScaledVector(aim, distance - clearance);
      velocity.addScaledVector(aim, -Math.max(0, velocity.dot(aim)));
    }
    const nearby = distance < clearance * 2.5;
    if (action.hidden === nearby) action.hidden = !nearby;
    const close = eye.distanceTo(exhibit.target) <= exhibit.reach;
    if (overlay.classList.contains("reachable") !== close) {
      overlay.classList.toggle("reachable", close);
      overlay.querySelector(".tap-tip").textContent = close ?
        "Toca el pulsador rojo para animar o pausar" : "Acércate y toca el pulsador rojo";
    }
    if (action.getAttribute("aria-pressed") !== String(playing)) {
      action.setAttribute("aria-pressed", String(playing));
      action.querySelector("span").textContent = playing ? "Pausar" : "Animar";
    }
  }
  return { activate, halt, frame, resize };
}
