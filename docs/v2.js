const loop0 = renderer.setAnimationLoop.bind(renderer);
renderer.setAnimationLoop = () => {};

for (const id of ['left', 'right', 'gas', 'brake']) $(id).style.display = 'none';
function ui(css, text) {
  const el = document.createElement('button');
  el.textContent = text || '';
  el.style.cssText = css;
  document.body.appendChild(el);
  return el;
}
const stick = ui('left:24px;bottom:24px;width:130px;height:130px;background:#0003');
const knob = document.createElement('div');
knob.style.cssText = 'position:absolute;left:37px;top:37px;width:52px;height:52px;border-radius:50%;background:#fff6e8;pointer-events:none';
stick.appendChild(knob);
let jx = 0, jy = 0, vy = 0, crouch = false, cy = null, pitch = 0.28, drag = null, dragged = 0, phase = 0, time = 0.15;
function move(e) {
  const r = stick.getBoundingClientRect();
  let x = (e.clientX - r.left - 65) / 50, y = (e.clientY - r.top - 65) / 50;
  const l = Math.max(1, Math.hypot(x, y));
  jx = x / l; jy = -y / l;
  knob.style.transform = `translate(${jx * 38}px,${-jy * 38}px)`;
}
stick.onpointerdown = e => { stick.setPointerCapture(e.pointerId); move(e); };
stick.onpointermove = e => { if (stick.hasPointerCapture(e.pointerId)) move(e); };
stick.onpointerup = stick.onpointercancel = () => { jx = jy = 0; knob.style.transform = ''; };
ui('right:104px;bottom:28px', 'Jump').onpointerdown = () => { if (!driving && man.position.y === 0) vy = 6; };
ui('right:20px;bottom:100px', 'Sit').onpointerdown = () => { crouch = !crouch; };

const view = renderer.domElement;
view.onpointerdown = e => { view.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; };
view.onpointermove = e => {
  if (!drag || drag.id !== e.pointerId) return;
  cy -= (e.clientX - drag.x) * 0.006;
  pitch = Math.max(0.05, Math.min(1.1, pitch + (e.clientY - drag.y) * 0.004));
  drag.x = e.clientX; drag.y = e.clientY; dragged = 1.5;
};
view.onpointerup = view.onpointercancel = () => { drag = null; };

man.clear();
const limbs = [];
function limb(x, y, len, w, color) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  add(box(w, len, w), color, 0, -len / 2, 0, g);
  man.add(g);
  limbs.push(g);
}
add(new THREE.CylinderGeometry(0.34, 0.24, 0.7, 10), 0xe8e4da, 0, 1.25, 0, man);
add(new THREE.SphereGeometry(0.21, 16, 12), 0xb07850, 0, 1.82, 0, man);
add(new THREE.SphereGeometry(0.22, 16, 8, 0, Math.PI * 2, 0, 1.4), 0x15100d, 0, 1.86, -0.02, man);
limb(-0.16, 0.9, 0.9, 0.22, 0x2a3240); limb(0.16, 0.9, 0.9, 0.22, 0x2a3240);
limb(-0.42, 1.55, 0.75, 0.15, 0xb07850); limb(0.42, 1.55, 0.75, 0.15, 0xb07850);

function onRoad(x, z) {
  for (let i = 0; i < roadPos.length; i += 18) {
    const ax = (roadPos[i] + roadPos[i + 3]) / 2, az = (roadPos[i + 2] + roadPos[i + 5]) / 2;
    const bx = (roadPos[i + 6] + roadPos[i + 15]) / 2, bz = (roadPos[i + 8] + roadPos[i + 17]) / 2;
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 9) return true;
  }
  return false;
}
function plant() {
  const spots = [];
  for (let i = 0; i < 6000 && spots.length < 700; i++) {
    const x = (Math.random() - 0.5) * 900, z = (Math.random() - 0.5) * 900;
    if (!inside(x, z) && !onRoad(x, z)) spots.push([x, z, 0.7 + Math.random() * 0.8]);
  }
  const m = new THREE.Object3D();
  for (const [geo, color, h] of [
    [new THREE.CylinderGeometry(0.2, 0.32, 3, 7), 0x6b4a2f, 1.5],
    [new THREE.IcosahedronGeometry(2, 1), 0x4f7f32, 4]]) {
    const trees = new THREE.InstancedMesh(geo, mat(color), spots.length);
    spots.forEach(([x, z, s], i) => {
      m.position.set(x, h * s, z); m.scale.setScalar(s); m.updateMatrix();
      trees.setMatrixAt(i, m.matrix);
    });
    trees.castShadow = true;
    trees.frustumCulled = false;
    scene.add(trees);
  }
}

const hemi = scene.children.find(o => o.isHemisphereLight);
const day = new THREE.Color(0x8fc4e8), night = new THREE.Color(0x101a33), dusk = new THREE.Color(0xf0a070);
function sky(dt, p) {
  time = (time + dt / 300) % 1;
  const h = Math.sin(time * Math.PI * 2);
  const light = Math.max(0, Math.min(1, h * 2 + 0.3));
  scene.background.copy(night).lerp(day, light).lerp(dusk, Math.max(0, 0.6 - Math.abs(h) * 2));
  scene.fog.color.copy(scene.background);
  sun.intensity = 0.9 * light;
  hemi.intensity = 0.2 + 0.5 * light;
  sun.position.set(p.x + Math.cos(time * Math.PI * 2) * 80, 20 + Math.max(0, h) * 90, p.z + 40);
  sun.target.position.copy(p);
}

const timer = new THREE.Clock(), aim = new THREE.Vector3();
let planted = false;
loop0(() => {
  const dt = Math.min(timer.getDelta(), 0.05);
  if (!spawn || $('hud').textContent.startsWith('Loading')) return;
  if (!planted) { plant(); planted = true; cy = man.rotation.y; }
  const who = driving ? car : man;
  let fx, fz;
  if (driving) {
    speed += jy * (jy * speed < 0 ? 18 : 9) * dt;
    speed *= Math.pow(jy ? 0.85 : 0.5, dt);
    speed = Math.max(-8, Math.min(32, speed));
    car.rotation.y -= jx * dt * 1.6 * Math.max(-1, Math.min(1, speed / 9));
    fx = Math.sin(car.rotation.y); fz = Math.cos(car.rotation.y);
    if (!drag && (dragged -= dt) < 0) cy += Math.atan2(Math.sin(car.rotation.y - cy), Math.cos(car.rotation.y - cy)) * dt * 3;
  } else {
    const dx = Math.sin(cy) * jy - Math.cos(cy) * jx, dz = Math.cos(cy) * jy + Math.sin(cy) * jx;
    const push = Math.min(1, Math.hypot(dx, dz));
    speed = push > 0.92 && !crouch ? 9 : push * (crouch ? 2 : 4.5);
    if (push > 0.1) man.rotation.y = Math.atan2(dx, dz);
    fx = Math.sin(man.rotation.y); fz = Math.cos(man.rotation.y);
  }
  const x = who.position.x + fx * speed * dt, z = who.position.z + fz * speed * dt;
  const nose = driving ? 2.2 * Math.sign(speed) : 0.4;
  if (inside(x + fx * nose, z + fz * nose)) speed = 0;
  else { who.position.x = x; who.position.z = z; }
  vy -= 16 * dt;
  man.position.y = Math.max(0, man.position.y + vy * dt);
  if (man.position.y === 0) vy = 0;
  man.scale.y = crouch ? 0.7 : 1;
  phase += dt * speed * 1.8;
  const swing = driving ? 0 : Math.sin(phase) * Math.min(1, speed / 6);
  limbs.forEach((l, i) => { l.rotation.x = swing * (i === 0 || i === 3 ? 1 : -1); });
  let d = driving ? 10 : 5.5;
  const p = who.position;
  while (d > 1.5 && inside(p.x - Math.sin(cy) * d * Math.cos(pitch), p.z - Math.cos(cy) * d * Math.cos(pitch))) d -= 0.5;
  aim.set(p.x - Math.sin(cy) * d * Math.cos(pitch), p.y + 1.6 + Math.sin(pitch) * d, p.z - Math.cos(cy) * d * Math.cos(pitch));
  camera.position.lerp(aim, 1 - Math.pow(0.0005, dt));
  camera.lookAt(p.x, p.y + 1.6, p.z);
  sky(dt, p);
  renderer.render(scene, camera);
});
