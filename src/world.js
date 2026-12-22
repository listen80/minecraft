/* ============================================================
 * 世界数据：体素网格存储、地表高度缓存与读写访问
 * ============================================================ */

import { SX, SY, SZ, AIR, CX, CZ } from './config.js';

// 全部方块类型，0 为空气
export const world = new Uint8Array(SX * SY * SZ);
// 地表高度缓存：生成地形时记录，供种树、出生点复用，避免逐列反复向下扫描
export const surface = new Int16Array(SX * SZ);
// 群系缓存（按列）：1 草地 / 2 沙漠 / 3 雪地 / 4 水域；生成时写入，调试面板读取
export const biomeMap = new Uint8Array(SX * SZ);

export const blockIndex = (x, y, z) => (y * SZ + z) * SX + x;
export const columnIndex = (x, z) => x * SZ + z;

/* ---- 区块寻址：为后续无限世界预留的 chunk 边界，数据访问仍走 getBlock/setBlock ---- */

export const CHUNKS_X = Math.ceil(SX / CX);
export const CHUNKS_Z = Math.ceil(SZ / CZ);

// 世界坐标 → 区块坐标
export const chunkOfX = (x) => Math.floor(x / CX);
export const chunkOfZ = (z) => Math.floor(z / CZ);
// 区块键名（稳定字符串，用作网格注册表 Map 的 key）
export const chunkKey = (cx, cz) => cx + ',' + cz;
// 区块坐标 → 世界坐标包围盒 [x0, z0, x1, z1]（x1/z1 为不含端点）
export function chunkBounds(cx, cz) {
  return [cx * CX, cz * CZ, Math.min(SX, cx * CX + CX), Math.min(SZ, cz * CZ + CZ)];
}
// 世界坐标是否落在区块范围内
export function inChunkBounds(cx, cz, x, z) {
  const [x0, z0, x1, z1] = chunkBounds(cx, cz);
  return x >= x0 && x < x1 && z >= z0 && z < z1;
}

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

// 读取某列群系（越界按草地兜底）
export function getBiome(x, z) {
  if (x < 0 || x >= SX || z < 0 || z >= SZ) return 1;
  return biomeMap[columnIndex(x, z)] || 1;
}
