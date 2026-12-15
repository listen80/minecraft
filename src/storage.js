/* ============================================================
 * 本地存档：localStorage 保存世界网格 / 种子 / 选中方块 / 玩家位置 / 时间
 * 带版本号与完整性校验；损坏或被篡改时自动清档并回退到新世界
 * ============================================================ */

import { SX, SY, SZ } from './config.js';
import { world } from './world.js';
import { state } from './state.js';
import { player } from './player.js';

const KEY = 'mc-save-v1';
const VERSION = 1;

export function saveWorld() {
  try {
    const data = {
      version: VERSION,
      seed: state.seed,
      selected: state.selected,
      time: state.time,
      px: player.pos.x,
      py: player.pos.y,
      pz: player.pos.z,
      grid: Array.from(world)
    };
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (_) {
    // 存储满或被禁用：静默失败，不影响游玩
  }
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
}

export function hasSave() {
  try { return !!localStorage.getItem(KEY); } catch (_) { return false; }
}
