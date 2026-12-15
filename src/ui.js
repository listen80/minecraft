/* ============================================================
 * 界面：快捷栏、坐标/FPS/种子提示、方块名称浮层、种子交互
 * ============================================================ */

import { BLOCKS, HOTBAR, TILE_PX } from './config.js';
import { atlasCanvas } from './atlas.js';
import { state } from './state.js';
import { player } from './player.js';
import { parseSeed, randomSeed } from './util.js';

const hotbarEl = document.getElementById('hotbar');
const nameEl = document.getElementById('selectedName');
const coordsEl = document.getElementById('coords');
const fpsEl = document.getElementById('fps');
const seedEl = document.getElementById('seed');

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
  flashName(BLOCKS[type].name);
}

export function flashName(text) {
  nameEl.textContent = text;
  nameEl.style.opacity = '1';
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => { nameEl.style.opacity = '0'; }, 1200);
}

// 坐标文本仅在变化时写入 DOM
export function renderCoords() {
  const p = player.pos;
  let text = `x ${p.x.toFixed(1)} · y ${p.y.toFixed(1)} · z ${p.z.toFixed(1)}`;
  if (player.fly) text += ' · 飞行';
  else if (state.inWater) text += ' · 水中';
  if (text !== lastCoordsText) {
    coordsEl.textContent = text;
    lastCoordsText = text;
  }
}

export function setFps(text) {
  fpsEl.textContent = text;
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
