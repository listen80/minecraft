/* ============================================================
 * 入口：装配各模块、生成世界、启动主循环
 * ============================================================ */

import THREE from './three.js';
import { generateWorld } from './terrain.js';
import { buildAllChunks, rebuildAround, renderer, scene, camera, handleResize } from './render.js';
import { updatePlayer, updateTarget } from './player.js';
import { selectBlock, renderCoords, setFps } from './ui.js';
import { initInput } from './input.js';
import { state } from './state.js';

generateWorld();
buildAllChunks();
initInput();
selectBlock(0);

const clock = new THREE.Clock();
let fpsAcc = 0, fpsFrames = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  updatePlayer(dt);
  updateTarget();

  if (state.dirty) {
    rebuildAround(state.editX, state.editZ);
    state.dirty = false;
  }

  renderer.render(scene, camera);

  fpsAcc += dt;
  fpsFrames++;
  if (fpsAcc >= 0.5) {
    setFps(Math.round(fpsFrames / fpsAcc) + ' FPS');
    fpsAcc = 0;
    fpsFrames = 0;
  }
  renderCoords();
}

addEventListener('resize', handleResize);
animate();
