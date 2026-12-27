const LAT = 26.9239, LON = 75.8267, R = 450; // Hawa Mahal
const $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fc4e8);
scene.fog = new THREE.Fog(0xe8c9a8, 120, 550);
const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 900);
scene.add(new THREE.HemisphereLight(0xfff1dd, 0x8a6a50, 0.65));
const sun = new THREE.DirectionalLight(0xffdcae, 0.85);
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, far: 300 });
scene.add(sun, sun.target);

let hd = true;
function quality() {
  renderer.setPixelRatio(hd ? Math.min(devicePixelRatio, 2) : 0.8);
  renderer.shadowMap.enabled = hd;
  sun.castShadow = hd;
  scene.fog.far = hd ? 550 : 260;
  camera.far = hd ? 900 : 300;
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  $('gfx').textContent = hd ? 'HD' : 'Low';
}
addEventListener('resize', quality);
$('gfx').onclick = () => { hd = !hd; quality(); };

const mat = c => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide });
function add(geo, color, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
add(new THREE.PlaneGeometry(2000, 2000).rotateX(-Math.PI / 2), 0xcdaa82, 0, -0.05).castShadow = false;

const blocks = [], roadPos = [], wallPos = [[], [], []];
let spawn = null;

function road(a, b, w) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  if (!l) return;
  const nx = -dz / l * w / 2, nz = dx / l * w / 2;
  const p = [[a[0] + nx, a[1] + nz], [a[0] - nx, a[1] - nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz]];
  for (const i of [0, 1, 2, 2, 1, 3]) roadPos.push(p[i][0], 0.03, p[i][1]);
  const d = Math.hypot(a[0], a[1]);
  if (!spawn || d < spawn.d) spawn = { x: a[0], z: a[1], a: Math.atan2(dx, dz), d };
}

function building(pts, h, i) {
  const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], -p[1])));
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const out = wallPos[i % 3];
  for (const v of g.attributes.position.array) out.push(v);
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  blocks.push({ pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
}

function mesh(pos, color, cast) {
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  add(g, color).castShadow = cast;
}

async function loadMap() {
  const around = `(around:${R},${LAT},${LON})`;
  const q = `[out:json][timeout:25];(way[highway]${around};way[building]${around};);out geom;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error(res.status);
  const data = await res.json();
  const k = 111320 * Math.cos(LAT * Math.PI / 180);
  data.elements.forEach((e, i) => {
    if (!e.geometry) return;
    const pts = e.geometry.map(p => [(p.lon - LON) * k, -(p.lat - LAT) * 110540]);
    const t = e.tags || {};
    if (t.building) {
      if (pts.length > 3) building(pts.slice(0, -1), (+t['building:levels'] || 2 + i % 3) * 3.2, i);
    } else {
      const w = /trunk|primary|secondary/.test(t.highway) ? 14 : /tertiary|residential/.test(t.highway) ? 8 : 4;
      for (let j = 1; j < pts.length; j++) road(pts[j - 1], pts[j], w);
    }
  });
  if (!roadPos.length) throw new Error('empty');
}

function demoMap() {
  for (let c = -240; c <= 240; c += 80) {
    road([c, -280], [c, 280], 12);
    road([-280, c], [280, c], 12);
  }
  let i = 0;
  for (let x = -200; x <= 200; x += 80)
    for (let z = -200; z <= 200; z += 80, i++)
      building([[x - 26, z - 26], [x + 26, z - 26], [x + 26, z + 26], [x - 26, z + 26]], 7 + i % 4 * 2, i);
}

function inside(x, z) {
  return blocks.some(b => {
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
    let hit = false;
    for (let i = 0, j = b.pts.length - 1; i < b.pts.length; j = i++) {
      const [ax, az] = b.pts[i], [bx, bz] = b.pts[j];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit;
    }
    return hit;
  });
}

const car = new THREE.Group(), man = new THREE.Group();
add(box(2, 0.7, 4.2), 0xc8231c, 0, 0.8, 0, car);
add(box(1.7, 0.7, 2), 0x22303a, 0, 1.5, -0.3, car);
for (const x of [-1, 1]) for (const z of [-1.4, 1.4])
  add(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 14).rotateZ(Math.PI / 2), 0x181818, x, 0.45, z, car);
add(box(0.6, 0.8, 0.35), 0x1f4e8c, 0, 1.15, 0, man);
add(new THREE.SphereGeometry(0.23, 12, 10), 0xb98260, 0, 1.8, 0, man);
for (const x of [-0.16, 0.16]) add(box(0.22, 0.75, 0.25), 0x2b2b2b, x, 0.38, 0, man);
scene.add(car, man);

const keys = {};
for (const id of ['left', 'right', 'gas', 'brake']) {
  const el = $(id);
  el.onpointerdown = e => { el.setPointerCapture(e.pointerId); keys[id] = true; };
  el.onpointerup = el.onpointercancel = () => { keys[id] = false; };
}
const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'gas', ArrowDown: 'brake' };
addEventListener('keydown', e => { if (map[e.key]) keys[map[e.key]] = true; if (e.key === 'e') toggleCar(); });
addEventListener('keyup', e => { if (map[e.key]) keys[map[e.key]] = false; });

let driving = false, speed = 0;
function toggleCar() {
  if (driving) {
    const a = car.rotation.y;
    for (const s of [3, -3]) {
      const x = car.position.x + Math.cos(a) * s, z = car.position.z - Math.sin(a) * s;
      if (inside(x, z)) continue;
      man.position.set(x, 0, z); man.rotation.y = a; man.visible = true; driving = false; speed = 0;
      return;
    }
  } else if (man.position.distanceTo(car.position) < 6) {
    driving = true; man.visible = false; speed = 0;
  }
}
$('car').onclick = toggleCar;

const clock = new THREE.Clock(), target = new THREE.Vector3();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const who = driving ? car : man;
  const go = (keys.gas ? 1 : 0) - (keys.brake ? 1 : 0);
  const turn = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
  if (driving) {
    speed += go * 14 * dt;
    speed *= Math.pow(go ? 0.8 : 0.35, dt);
    speed = Math.max(-8, Math.min(30, speed));
    who.rotation.y += turn * dt * 1.8 * Math.max(-1, Math.min(1, speed / 8));
  } else {
    speed = go * 6;
    who.rotation.y += turn * dt * 2.6;
  }
  const a = who.rotation.y, fx = Math.sin(a), fz = Math.cos(a);
  const x = who.position.x + fx * speed * dt, z = who.position.z + fz * speed * dt;
  const nose = driving ? 2.2 * Math.sign(speed) : 0;
  if (inside(x + fx * nose, z + fz * nose)) speed = 0;
  else who.position.set(x, 0, z);
  const back = driving ? 10 : 6, up = driving ? 4.5 : 3.5;
  target.set(who.position.x - fx * back, up, who.position.z - fz * back);
  camera.position.lerp(target, 1 - Math.pow(0.002, dt));
  camera.lookAt(who.position.x + fx * 4, 1.5, who.position.z + fz * 4);
  sun.position.set(who.position.x + 60, 90, who.position.z + 40);
  sun.target.position.copy(who.position);
  renderer.render(scene, camera);
}

(async () => {
  let note = 'Jaipur: Hawa Mahal area';
  try { await loadMap(); }
  catch (e) { demoMap(); note = 'Real map did not load. This is a demo grid; reopen to retry.'; }
  mesh(roadPos, 0x4a4648, false);
  [0xd98b73, 0xc9735c, 0xe3a48a].forEach((c, i) => mesh(wallPos[i], c, true));
  car.position.set(spawn.x, 0, spawn.z);
  car.rotation.y = man.rotation.y = spawn.a;
  man.position.set(spawn.x - Math.sin(spawn.a) * 4, 0, spawn.z - Math.cos(spawn.a) * 4);
  camera.position.set(man.position.x, 6, man.position.z);
  $('hud').textContent = note;
  quality();
  renderer.setAnimationLoop(tick);
})();
