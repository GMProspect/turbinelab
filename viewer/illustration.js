// The two paths refer only to the anonymous nodes in the public gallery asset.
// Work in the model's own frame so placement and scaling in XR remain independent.
export function makeIllustration(root, T) {
  const objects = root.children[0].children;
  const rim = objects[4].children[0].children[1];
  const controls = objects[13].children;
  const cap = controls[3];
  const trim = controls[4];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const button = new T.Box().setFromObject(cap);
  const target = button.getCenter(new T.Vector());
  const size = button.getSize(new T.Vector());
  const reach = size.x * 8.5;
  const capY = cap.position.y;
  const trimY = trim.position.y;
  const cast = new T.Ray();
  const rayPoint = new T.Vector();
  const buttonParts = new Set([cap, trim]);
  const accent = new T.Basic({ color: "#ffd697", toneMapped: false });
  const ring = new T.Mesh(new T.Ring(size.x * .54, size.x * .64, 48), accent);
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(cap.position);
  ring.position.y -= size.y * .6;
  ring.raycast = () => {};
  cap.parent.add(ring);
  cap.material = cap.material.clone();

  // Derive the outer face and free aperture from the actual front ring.
  const bounds = new T.Box().setFromObject(rim);
  const center = bounds.getCenter(new T.Vector());
  center.x = bounds.min.x;
  const vertex = new T.Vector();
  const positions = rim.geometry.attributes.position;
  let radius = Infinity;
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i).applyMatrix4(rim.matrixWorld);
    if (Math.abs(vertex.x - center.x) < 1e-5) radius = Math.min(radius, vertex.distanceTo(center));
  }
  if (!(radius > 0 && Number.isFinite(radius))) throw Error("Invalid gallery outline");

  // A short, stylised stream. Each instance stays on the near side of the lip.
  const dots = new T.Instances(new T.Sphere(1, 8, 6),
    new T.Basic({ color: "#74f5e1", toneMapped: false }), 54);
  const pose = new T.Transform();
  dots.visible = false;
  dots.raycast = () => {};
  dots.frustumCulled = false;
  root.add(dots);
  let time = 0, pulse = 0, held = false;
  function draw() {
    for (let i = 0; i < dots.count; i++) {
      const lane = i % 9;
      const progress = ((Math.floor(i / 9) + (lane * .38197) % 1) / 6 + time * (.77 + (lane % 4) * .043)) % 1;
      const angle = lane * Math.PI * 2 / 9;
      const r = radius * (.46 + .19 * (lane % 2) + .10 * (1 - progress) ** 2);
      const gap = radius * 2.45 * (1 - progress);
      const fade = Math.min(1, progress * 7, (1 - progress) * 10);
      const width = radius * .024 * fade;
      const half = Math.min(width * 1.85, gap * .8);
      pose.position.set(center.x - gap, center.y + r * Math.cos(angle), center.z + r * Math.sin(angle));
      pose.scale.set(half, width, width);
      pose.updateMatrix();
      dots.setMatrixAt(i, pose.matrix);
    }
    dots.instanceMatrix.needsUpdate = true;
  }
  draw();

  function hit(event, view, surface) {
    if (view.position.distanceTo(target) > reach) return false;
    const rect = surface.getBoundingClientRect();
    rayPoint.set(2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height, 0);
    view.updateMatrixWorld();
    cast.setFromCamera(rayPoint, view);
    // Only the first visible surface is eligible. Never activate through other objects.
    const nearest = cast.intersectObject(root, true)[0];
    return nearest && buttonParts.has(nearest.object);
  }

  function setActive(on) {
    dots.visible = on;

  }
  function update(dt, rate) {
    if (dots.visible && !reduced.matches) {
      time += dt * rate;
      draw();
    }
    pulse = Math.max(0, pulse - dt);
    const strength = held ? 1 : Math.min(1, pulse * 6);
    const offset = reduced.matches ? 0 : size.y * .47 * strength;
    cap.position.y = capY - offset;
    trim.position.y = trimY - offset;
    if (held) accent.color.set("#ffffff");
    else accent.color.set(dots.visible ? "#63ffcc" : "#ffd697");
    cap.material.emissive.set(dots.visible ? "#7d1c0d" : "#490d06");
    cap.material.emissiveIntensity = .55 + strength * 1.7;
  }
  return {
    target, reach, hit, update, setActive, cycleCount: 0,
    hold(on) { held = on; },
    click() { pulse = .32; }
  };
}
