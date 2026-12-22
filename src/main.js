/* ============================================================
 * 入口：装配各模块、生成世界、启动主循环；提供世界重建（换种子）
 * ============================================================ */

import THREE from './three.js';
import { generateWorld } from './terrain.js';
import { buildAllChunks, rebuildAround, renderer, scene, camera, handleResize, setSky, applyFog, getRenderStats } from './render.js';
import { initClouds, updateClouds } from './clouds.js';
import { DAY_LENGTH, HOTBAR } from './config.js';
import { updatePlayer, updateTarget, resetPlayer, updateMining, resetKeys } from './player.js';
import { initAvatar, updateAvatar } from './avatar.js';
import { updateParticles } from './particles.js';
import { updateHeld } from './held.js';
import { selectBlock, renderCoords, setFps, setStats, initSeedUI, bindRegenerate, updateCrosshair, initSaveUI, initMenuUI } from './ui.js';
import { initInput } from './input.js';
import { state } from './state.js';
import { randomSeed, parseSeed } from './util.js';
import { saveWorld, loadWorld, clearSave } from './storage.js';

// 按当前种子重新生成世界并重建网格、重置玩家
function regenerateWorld(seed) {
  if (seed !== undefined) state.seed = parseSeed(seed);
  clearSave();
  generateWorld();
  buildAllChunks();
  resetPlayer();
  state.target = null;
  state.dirty = false;
  state.inWater = false;
}

// 启动：有存档则续档，否则生成新世界
const resumed = loadWorld();
if (!resumed) {
  state.seed = randomSeed();
  generateWorld();
}
buildAllChunks();
initAvatar();
initClouds();
initInput();
initSeedUI();
bindRegenerate(regenerateWorld);
if (resumed) {
  // 让快捷栏选中态与存档中的方块对齐
  const idx = HOTBAR.indexOf(state.selected);
  selectBlock(idx >= 0 ? idx : 0);
} else {
  selectBlock(0);
}

// 新建世界：清档后按随机种子重开
function newGame() {
  clearSave();
  regenerateWorld(randomSeed());
}
initSaveUI(newGame);
initMenuUI();

// 自动保存与离开前兜底保存
let saveAcc = 0;

const clock = new THREE.Clock();
let fpsAcc = 0, fpsFrames = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  updatePlayer(dt);
  updateAvatar(dt);
  updateMining(dt);
  updateTarget();
  updateParticles(dt);
  updateClouds(dt);
  updateHeld(dt);
  updateCrosshair();

  // 昼夜循环：推进世界时间并插值天空亮度
  state.time = (state.time + dt / DAY_LENGTH) % 1;
  const dayFactor = 0.5 + 0.5 * Math.cos((state.time - 0.25) * Math.PI * 2);
  setSky(dayFactor);
  applyFog(state.inWater);

  if (state.dirty) {
    rebuildAround(state.editX, state.editZ);
    state.dirty = false;
  }

  renderer.render(scene, camera);

  saveAcc += dt;
  if (saveAcc >= 5) { saveWorld(); saveAcc = 0; }

  fpsAcc += dt;
  fpsFrames++;
  if (fpsAcc >= 0.5) {
    setFps(Math.round(fpsFrames / fpsAcc) + ' FPS');
    const st = getRenderStats();
    let heap = '';
    if (performance.memory) heap = ' · 堆 ' + (performance.memory.usedJSHeapSize / 1048576).toFixed(1) + ' MB';
    setStats(`${st.blocks} 方块 · ${st.meshes} 网格 · ${st.calls} 调用 · ${(st.triangles / 1000).toFixed(1)}k 三角 · ${st.geometries} 几何${heap}`);
    fpsAcc = 0;
    fpsFrames = 0;
  }
  renderCoords();
}

addEventListener('resize', handleResize);
addEventListener('beforeunload', saveWorld);
// 失焦时清空按键，避免按键卡住
addEventListener('blur', () => resetKeys());
animate();
