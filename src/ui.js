/* ============================================================
 * 界面：快捷栏、坐标/FPS/种子提示、方块名称浮层、种子交互
 * ============================================================ */

import { BLOCKS, HOTBAR, GROUPS, TILE_PX, MINE_TIME } from './config.js';
import { atlasCanvas } from './atlas.js';
import { state } from './state.js';
import { player } from './player.js';
import { parseSeed, randomSeed } from './util.js';
import { playSelect } from './audio.js';
import { hasSave, exportSaveText } from './storage.js';
import { lockPointer } from './render.js';
import { getBiome, chunkOfX, chunkOfZ } from './world.js';

const hotbarEl = document.getElementById('hotbar');
const nameEl = document.getElementById('selectedName');
const coordsEl = document.getElementById('coords');
const fpsEl = document.getElementById('fps');
const statsEl = document.getElementById('stats');
const seedEl = document.getElementById('seed');
const crossEl = document.getElementById('crosshair');
const minebarEl = document.getElementById('minebar');
const mineFill = minebarEl ? minebarEl.querySelector('i') : null;
const debugEl = document.getElementById('debug');
const saveTipEl = document.getElementById('saveTip');

const BIOME_NAME = ['', '草地', '沙漠', '雪地', '水域'];

let nameTimer = 0;
let lastCoordsText = '';
let regenerateHandler = null;

// 构建快捷栏格子
HOTBAR.forEach((type, i) => {
  const def = BLOCKS[type];
  const slot = document.createElement('button');
  slot.className = 'slot';
  slot.type = 'button';
  slot.setAttribute('aria-selected', String(type === state.selected));
  slot.title = def.name;

  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const cx = c.getContext('2d');
  cx.imageSmoothingEnabled = false;
  const tx = (def.side % 4) * TILE_PX, ty = Math.floor(def.side / 4) * TILE_PX;
  cx.drawImage(atlasCanvas, tx, ty, TILE_PX, TILE_PX, 0, 0, 16, 16);

  const label = document.createElement('b');
  label.textContent = String(i + 1);

  slot.append(c, label);
  slot.addEventListener('click', () => selectBlock(i));
  hotbarEl.append(slot);
});

export function selectBlock(i) {
  const type = HOTBAR[i];
  if (!type) return;
  state.selected = type;
  [...hotbarEl.children].forEach((s, idx) => s.setAttribute('aria-selected', String(idx === i)));
  playSelect();
  flashName(BLOCKS[type].name);
  renderInventory();
}

/* 背包分组面板：仅分组展示与切换，不做合成链 */

const invEl = document.getElementById('inventory');
const invTabs = invEl ? invEl.querySelector('.inv-tabs') : null;
const invGrid = invEl ? invEl.querySelector('.inv-grid') : null;
let activeGroup = 0;

function drawSlotIcon(type, slot) {
  const def = BLOCKS[type];
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const cx = c.getContext('2d');
  cx.imageSmoothingEnabled = false;
  const tx = (def.side % 4) * TILE_PX, ty = Math.floor(def.side / 4) * TILE_PX;
  cx.drawImage(atlasCanvas, tx, ty, TILE_PX, TILE_PX, 0, 0, 16, 16);
  slot.append(c);
}

function renderInventory() {
  if (!invGrid) return;
  invGrid.innerHTML = '';
  const group = GROUPS[activeGroup];
  for (const type of group.items) {
    const def = BLOCKS[type];
    if (!def) continue;
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'slot';
    slot.setAttribute('aria-selected', String(type === state.selected));
    slot.title = def.name;
    drawSlotIcon(type, slot);
    slot.addEventListener('click', () => selectByType(type));
    invGrid.append(slot);
  }
}

function renderTabs() {
  if (!invTabs) return;
  invTabs.innerHTML = '';
  GROUPS.forEach((g, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = g.name;
    b.classList.toggle('active', i === activeGroup);
    b.addEventListener('click', () => { activeGroup = i; renderTabs(); renderInventory(); });
    invTabs.append(b);
  });
}

export function selectByType(type) {
  if (!BLOCKS[type]) return;
  state.selected = type;
  [...hotbarEl.children].forEach((s, idx) => s.setAttribute('aria-selected', String(HOTBAR[idx] === type)));
  playSelect();
  flashName(BLOCKS[type].name);
  renderInventory();
}

export function toggleInventory() {
  state.inventoryOpen = !state.inventoryOpen;
  if (invEl) invEl.hidden = !state.inventoryOpen;
  if (state.inventoryOpen) { renderTabs(); renderInventory(); }
}

export function initInventory() {
  renderTabs();
  renderInventory();
}

// 准星命中态 + 挖掘进度条
export function updateCrosshair() {
  if (!crossEl) return;
  const hit = !!state.target;
  crossEl.classList.toggle('hit', hit);
  const mining = state.mining && hit;
  if (minebarEl) minebarEl.hidden = !mining;
  if (mining && mineFill) {
    const type = state.targetType || state.selected;
    const need = MINE_TIME[type] ?? 0.5;
    const p = Math.min(1, state.mineProgress / need);
    mineFill.style.width = (p * 100).toFixed(0) + '%';
  }
}

export function flashName(text) {
  if (!nameEl) return;
  nameEl.textContent = text;
  nameEl.style.opacity = '1';
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => { nameEl.style.opacity = '0'; }, 1200);
}

// 坐标文本仅在变化时写入 DOM
export function renderCoords() {
  if (!coordsEl) return;
  const p = player.pos;
  let text = `x ${p.x.toFixed(1)} · y ${p.y.toFixed(1)} · z ${p.z.toFixed(1)}`;
  if (player.fly) text += ' · 飞行';
  else if (state.inWater) text += ' · 水中';
  if (state.sneaking) text += ' · 潜行';
  else if (state.sprinting) text += ' · 奔跑';
  if (text !== lastCoordsText) {
    coordsEl.textContent = text;
    lastCoordsText = text;
  }
}

// 朝向 → 中文方位（南北 + 东西组合）
function compass(yaw) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const ew = fx > 0 ? '东' : fx < 0 ? '西' : '';
  const ns = fz > 0 ? '南' : fz < 0 ? '北' : '';
  return ns + ew || '—';
}

// F3 调试面板：坐标 / 朝向 / 区块 / 群系 / 选中块 / 渲染统计
let lastStats = {};
export function renderDebug(stats) {
  if (!debugEl) return;
  if (stats) lastStats = stats;
  if (!state.debug) { debugEl.hidden = true; return; }
  const p = player.pos;
  const bx = Math.floor(p.x), by = Math.floor(p.y), bz = Math.floor(p.z);
  const yawDeg = ((state.yaw * 180 / Math.PI) % 360 + 360) % 360;
  const pitchDeg = state.pitch * 180 / Math.PI;
  let target = '—';
  if (state.target) {
    const def = BLOCKS[state.targetType];
    target = `${def ? def.name : state.targetType} (${state.target.x},${state.target.y},${state.target.z})`;
  }
  const s = stats || lastStats;
  const lines = [
    `XYZ: ${p.x.toFixed(1)} / ${p.y.toFixed(1)} / ${p.z.toFixed(1)}  (${bx}, ${by}, ${bz})`,
    `朝向: ${yawDeg.toFixed(0)}° 俯仰 ${pitchDeg.toFixed(0)}°  ${compass(state.yaw)}`,
    `区块: ${chunkOfX(p.x)},${chunkOfZ(p.z)} · 已装载 ${s.chunks ?? '—'}`,
    `群系: ${BIOME_NAME[getBiome(bx, bz)]}`,
    `目标: ${target}`,
    `方块 ${s.blocks ?? '—'} · 网格 ${s.meshes ?? '—'} · 调用 ${s.calls ?? '—'} · ${(s.triangles / 1000 || 0).toFixed(1)}k 三角 · ${s.geometries ?? '—'} 几何`
  ];
  debugEl.textContent = lines.join('\n');
  debugEl.hidden = false;
}

// F3 开关：切换后立即刷新面板，不必等待下一个统计节拍
export function toggleDebugPanel() {
  state.debug = !state.debug;
  renderDebug(lastStats);
  return state.debug;
}

// 存档提示条（导出/导入结果、存储满提示）
export function setSaveTip(msg) {
  if (!saveTipEl) return;
  if (!msg) { saveTipEl.hidden = true; saveTipEl.textContent = ''; return; }
  saveTipEl.textContent = msg;
  saveTipEl.hidden = false;
}

export function setFps(text) {
  if (fpsEl) fpsEl.textContent = text;
}

// 性能统计行：方块数 / 网格数 / 绘制调用 / 三角形 / 存活几何体
export function setStats(text) {
  if (statsEl) statsEl.textContent = text;
}

/* 种子交互 */

// 注册世界重建回调（由入口模块注入，避免循环依赖）
export function bindRegenerate(fn) {
  regenerateHandler = fn;
}

export function syncSeedLabel() {
  if (seedEl) seedEl.textContent = `种子 ${state.seed}`;
  const input = document.getElementById('seedInput');
  if (input && document.activeElement !== input) input.value = state.seed;
}

function applySeed(value) {
  state.seed = parseSeed(value);
  syncSeedLabel();
  if (regenerateHandler) regenerateHandler(state.seed);
}

// 存档入口：有存档时开始按钮显示「继续世界」；新建世界回调由入口注入
export function initSaveUI(onNewGame) {
  const play = document.getElementById('play');
  const newBtn = document.getElementById('newGame');
  if (play && hasSave()) play.textContent = '继续世界';
  if (newBtn) newBtn.addEventListener('click', onNewGame);
}

// 存档导出 / 导入：导出下载 JSON；导入走文件读取，校验回调由入口注入
export function initSaveIO(onImport) {
  const exp = document.getElementById('exportSave');
  const imp = document.getElementById('importSave');

  if (exp) exp.addEventListener('click', () => {
    const text = exportSaveText();
    if (!text) { setSaveTip('导出失败：世界数据无法序列化'); return; }
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minecraft-save-${state.seed}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaveTip('存档已导出为 JSON 文件');
  });

  if (imp) imp.addEventListener('change', () => {
    const file = imp.files && imp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImport ? onImport(String(reader.result || '')) : { ok: false, msg: '导入未就绪' };
      setSaveTip(res.ok ? res.msg : '导入失败：' + res.msg);
    };
    reader.onerror = () => setSaveTip('读取文件失败');
    reader.readAsText(file);
    imp.value = '';
  });
}

// 游戏内菜单：按钮唤出/收起遮罩；打开时退出指针锁定，收起时重新锁定
export function initMenuUI() {
  const overlay = document.getElementById('overlay');
  const menuBtn = document.getElementById('menuBtn');
  const resumeBtn = document.getElementById('resumeBtn');

  function openMenu() {
    if (document.exitPointerLock) document.exitPointerLock();
    state.locked = false;
    state.unlocked = false;
    if (overlay) overlay.hidden = false;
    if (resumeBtn) resumeBtn.hidden = !state.started;
    syncSeedLabel();
  }

  function closeMenu() {
    state.entered = true;
    state.unlocked = false;
    if (overlay) overlay.hidden = true;
    if (resumeBtn) resumeBtn.hidden = true;
    lockPointer();
  }

  if (menuBtn) menuBtn.addEventListener('click', openMenu);
  if (resumeBtn) resumeBtn.addEventListener('click', closeMenu);
}

export function initSeedUI() {
  const input = document.getElementById('seedInput');
  const applyBtn = document.getElementById('seedApply');
  const rollBtn = document.getElementById('seedRoll');
  if (!input) return;

  if (applyBtn) applyBtn.addEventListener('click', () => applySeed(input.value));
  if (rollBtn) rollBtn.addEventListener('click', () => {
    const seed = randomSeed();
    input.value = seed;
    applySeed(seed);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') applySeed(input.value);
  });
  syncSeedLabel();
}
