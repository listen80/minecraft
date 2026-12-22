/* ============================================================
 * 界面：快捷栏、坐标/FPS/种子提示、方块名称浮层、种子交互
 * ============================================================ */

import { BLOCKS, HOTBAR, TILE_PX, MINE_TIME } from './config.js';
import { atlasCanvas } from './atlas.js';
import { state } from './state.js';
import { player } from './player.js';
import { parseSeed, randomSeed } from './util.js';
import { playSelect } from './audio.js';
import { hasSave } from './storage.js';
import { lockPointer } from './render.js';

const hotbarEl = document.getElementById('hotbar');
const nameEl = document.getElementById('selectedName');
const coordsEl = document.getElementById('coords');
const fpsEl = document.getElementById('fps');
const statsEl = document.getElementById('stats');
const seedEl = document.getElementById('seed');
const crossEl = document.getElementById('crosshair');
const minebarEl = document.getElementById('minebar');
const mineFill = minebarEl ? minebarEl.querySelector('i') : null;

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
// initSeedUI 内部会调用 syncSeedLabel，探针无 seedEl 时已兜底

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
