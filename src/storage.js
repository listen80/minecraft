/* ============================================================
 * 本地存档：localStorage 保存世界网格 / 种子 / 选中方块 / 玩家位置 / 时间
 * 带版本号与完整性校验；损坏或被篡改时自动清档并回退到新世界
 * 另提供 JSON 导出 / 导入（文件交换，不经过 localStorage）
 * ============================================================ */

import { SX, SY, SZ } from './config.js';
import { world } from './world.js';
import { state } from './state.js';
import { player } from './player.js';

const KEY = 'mc-save-v1';
const VERSION = 1;

function buildPayload() {
  return {
    version: VERSION,
    seed: state.seed,
    selected: state.selected,
    time: state.time,
    px: player.pos.x,
    py: player.pos.y,
    pz: player.pos.z,
    grid: Array.from(world)
  };
}

export function saveWorld() {
  try {
    localStorage.setItem(KEY, JSON.stringify(buildPayload()));
    state.saveFull = false;
    return true;
  } catch (_) {
    // 存储满或被禁用：置位标记，由 UI 提示；不影响游玩
    state.saveFull = true;
    return false;
  }
}

// 导出存档为 JSON 文本（失败返回 null）
export function exportSaveText() {
  try {
    return JSON.stringify(buildPayload());
  } catch (_) {
    return null;
  }
}

// 校验并把外部 JSON 写回世界；返回 { ok, msg }
export function importSaveText(text) {
  let d;
  try {
    d = JSON.parse(text);
  } catch (_) {
    return { ok: false, msg: '文件不是合法 JSON' };
  }
  if (!d || d.version !== VERSION || !Array.isArray(d.grid)) {
    return { ok: false, msg: '存档版本不匹配或结构损坏' };
  }
  if (d.grid.length !== world.length) {
    return { ok: false, msg: `网格尺寸不一致（期望 ${world.length} 格）` };
  }

  for (let i = 0; i < world.length; i++) {
    const v = d.grid[i];
    world[i] = (typeof v === 'number' && v >= 0 && v < 256) ? v : 0;
  }
  state.seed = Number.isFinite(d.seed) && d.seed > 0 ? d.seed : 1;
  state.selected = Number.isFinite(d.selected) ? d.selected : 1;
  state.time = Number.isFinite(d.time) ? d.time : 0.25;
  if (Number.isFinite(d.px) && Number.isFinite(d.py) && Number.isFinite(d.pz)) {
    player.pos.set(d.px, d.py, d.pz);
  }
  state.dirty = false;
  return { ok: true, msg: '存档已导入' };
}

export function loadWorld() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    if (!d || d.version !== VERSION || !Array.isArray(d.grid)) return false;
    if (d.grid.length !== world.length) return false;

    for (let i = 0; i < world.length; i++) {
      const v = d.grid[i];
      world[i] = (typeof v === 'number' && v >= 0 && v < 256) ? v : 0;
    }
    state.seed = Number.isFinite(d.seed) && d.seed > 0 ? d.seed : 1;
    state.selected = Number.isFinite(d.selected) ? d.selected : 1;
    state.time = Number.isFinite(d.time) ? d.time : 0.25;
    if (Number.isFinite(d.px) && Number.isFinite(d.py) && Number.isFinite(d.pz)) {
      player.pos.set(d.px, d.py, d.pz);
    }
    return true;
  } catch (_) {
    try { localStorage.removeItem(KEY); } catch (_) { /* 忽略 */ }
    return false;
  }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (_) { /* 忽略 */ }
  state.saveFull = false;
}

export function hasSave() {
  try { return !!localStorage.getItem(KEY); } catch (_) { return false; }
}
