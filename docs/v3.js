// Do not trap the player: if already inside a footprint, let them walk out
const insideReal = inside;
inside = (x, z) => {
  const p = driving ? car.position : man.position;
  return insideReal(x, z) && !insideReal(p.x, p.z);
};

// Fullscreen landscape on first touch
addEventListener('pointerup', async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    await screen.orientation.lock('landscape');
  } catch (e) {}
});

// Rigged, animated human model (three.js sample asset)
new THREE.GLTFLoader().load('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r149/examples/models/gltf/Soldier.glb', gltf => {
  const model = gltf.scene;
  model.rotation.y = Math.PI;
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.frustumCulled = false;
    if (o.material.map) o.material.map.encoding = THREE.LinearEncoding;
  });
  man.clear();
  man.add(model);
  const mixer = new THREE.AnimationMixer(model), acts = {};
  gltf.animations.forEach(c => { acts[c.name] = mixer.clipAction(c); });
  let now = acts.Idle;
  now.play();
  const clock = new THREE.Clock(), last = man.position.clone();
  (function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const v = Math.hypot(man.position.x - last.x, man.position.z - last.z) / (dt || 1);
    last.copy(man.position);
    const next = v > 6 ? acts.Run : v > 0.3 ? acts.Walk : acts.Idle;
    if (next !== now) {
      next.reset().fadeIn(0.2).play();
      now.fadeOut(0.2);
      now = next;
    }
    mixer.update(dt);
  })();
}, undefined, () => { $('hud').textContent = '3D character did not load. Reopen to retry.'; });
