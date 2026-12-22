/* ============================================================
 * 入口：装配各模块、生成世界、启动主循环；提供世界重建（换种子）
 * ============================================================ */

import THREE from './three.js';
import { generateWorld } from './terrain.js';
import { buildAllChunks, rebuildAround, syncChunks, loadedChunkCount, renderer, scene, camera, handleResize, setSky, applyFog, getRenderStats } from './render.js';
import { initClouds, updateClouds } from './clouds.js';
import { DAY_LENGTH, HOTBAR, VIEW } from './config.js';
import { player, placeBlock, updatePlayer, updateTarget, resetPlayer, updateMining, resetKeys } from './player.js';
import { initAvatar, updateAvatar } from './avatar.js';
import { updateParticles } from './particles.js';
import { updateHeld } from './held.js';
import { buildVegetation } from './vegetation.js';
import { initMinimap, updateMinimap, redrawMinimap } from './minimap.js';
import { initTouch } from './touch.js';
import { selectBlock, renderCoords, setFps, setStats, renderDebug, setSaveTip, syncSeedLabel, initSeedUI, bindRegenerate, updateCrosshair, initSaveUI, initMenuUI, initSaveIO, initInventory } from './ui.js';
import { initInput } from './input.js';
import { state } from './state.js';
import { randomSeed, parseSeed } from './util.js';
import { saveWorld, loadWorld, clearSave, importSaveText, exportSaveText } from './storage.js';

// 按当前种子重新生成世界并重建网格、重置玩家
function regenerateWorld(seed) {
  if (seed !== undefined) state.seed = parseSeed(seed);
  clearSave();
  generateWorld();
  buildAllChunks();
  buildVegetation(state.seed);
  redrawMinimap();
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
buildVegetation(state.seed);
initAvatar();
initClouds();
initInput();
initMinimap();
initInventory();
initTouch(placeBlock);
initSeedUI();

// 视距滑杆：调节区块半径并立即装载/卸载对应网格
const radiusSlider = document.getElementById('viewRadius');
const viewLabel = document.getElementById('viewLabel');
function applyRadius() {
  if (!radiusSlider) return;
  state.renderRadius = Number(radiusSlider.value);
  if (viewLabel) viewLabel.textContent = state.renderRadius >= VIEW.MAX_RADIUS ? '全图' : '近景';
  syncChunks(player.pos.x, player.pos.z);
}
if (radiusSlider) radiusSlider.addEventListener('input', applyRadius);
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

// 导入存档：校验写回后重建网格、对齐快捷栏，再落盘一份本地存档
function handleImportSave(text) {
  const res = importSaveText(text);
  if (res.ok) {
    buildAllChunks();
    buildVegetation(state.seed);
    redrawMinimap();
    state.target = null;
    const idx = HOTBAR.indexOf(state.selected);
    selectBlock(idx >= 0 ? idx : 0);
    syncSeedLabel();
    saveWorld();
  }
  return res;
}
initSaveUI(newGame);
initMenuUI();
initSaveIO(handleImportSave);

// 自动保存与离开前兜底保存
let saveAcc = 0;
// 区块装载/卸载检查计时
let chunkAcc = 0;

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
  updateMinimap(performance.now());

  // 昼夜循环：推进世界时间并插值天空亮度
  state.time = (state.time + dt / DAY_LENGTH) % 1;
  const dayFactor = 0.5 + 0.5 * Math.cos((state.time - 0.25) * Math.PI * 2);
  setSky(dayFactor);
  applyFog(state.inWater);

  if (state.dirty) {
    rebuildAround(state.editX, state.editZ);
    state.dirty = false;
  }

  // 视距区块装载/卸载：按间隔检查一次，避免每帧遍历注册表
  chunkAcc += dt;
  if (chunkAcc >= VIEW.SYNC_INTERVAL) {
    syncChunks(player.pos.x, player.pos.z);
    chunkAcc = 0;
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
    renderDebug(st);
    setSaveTip(state.saveFull ? '本地存储空间不足，进度可能未保存' : '');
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

// 调试 / 自动化回归探针句柄：不影响正常游玩，仅供脚本读取内部状态
window.__mc = { state, player, scene, getRenderStats, syncChunks, loadedChunkCount, importSaveText, exportSaveText };
