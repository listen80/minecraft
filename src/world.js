/* ============================================================
 * 世界数据：体素网格存储、地表高度缓存与读写访问
 * ============================================================ */

import { SX, SY, SZ, AIR } from './config.js';

// 全部方块类型，0 为空气
export const world = new Uint8Array(SX * SY * SZ);
// 地表高度缓存：生成地形时记录，供种树、出生点复用，避免逐列反复向下扫描
export const surface = new Int16Array(SX * SZ);

export const blockIndex = (x, y, z) => (y * SZ + z) * SX + x;
export const columnIndex = (x, z) => x * SZ + z;

export function getBlock(x, y, z) {
  if (y < 0) return 3;                                   // 底部视作基岩，防止掉出世界
  if (x < 0 || x >= SX || z < 0 || z >= SZ || y >= SY) return AIR;
  return world[blockIndex(x, y, z)];
}

export function setBlock(x, y, z, type) {
  if (x < 0 || x >= SX || z < 0 || z >= SZ || y < 0 || y >= SY) return false;
  world[blockIndex(x, y, z)] = type;
  return true;
}
