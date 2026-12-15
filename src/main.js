/* ============================================================
 * 入口：装配各模块、生成世界、启动主循环；提供世界重建（换种子）
 * ============================================================ */

import THREE from './three.js';
import { generateWorld } from './terrain.js';
import { buildAllChunks, rebuildAround, renderer, scene, camera, handleResize } from './render.js';
import { updatePlayer, updateTarget, resetPlayer } from './player.js';
import { initAvatar, updateAvatar } from './avatar.js';
import { selectBlock, renderCoords, setFps, initSeedUI, bindRegenerate } from './ui.js';
import { initInput } from './input.js';
import { state } from './state.js';
import { randomSeed, parseSeed } from './util.js';

// 按当前种子重新生成世界并重建网格、重置玩家
function regenerateWorld(seed) {
  if (seed !== undefined) state.seed = parseSeed(seed);
  generateWorld();
  buildAllChunks();
  resetPlayer();
  state.target = null;
  state.dirty = false;
  state.inWater = false;
}

state.seed = randomSeed();
generateWorld();
buildAllChunks();
initAvatar();
initInput();
initSeedUI();
bindRegenerate(regenerateWorld);
selectBlock(0);

const clock = new THREE.Clock();
let fpsAcc = 0, fpsFrames = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  updatePlayer(dt);
  updateAvatar(dt);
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
