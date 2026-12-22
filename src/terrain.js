/* ============================================================
 * 地形生成：种子驱动的平滑值噪声分形 + 边缘岛屿过渡 + 低洼积水 + 随机种树
 * ============================================================ */

import { SX, SY, SZ, AIR, WATER, SEA_LEVEL, COAL, IRON, SNOW } from './config.js';
import { world, surface, biomeMap, setBlock, getBlock, columnIndex } from './world.js';
import { seeded } from './util.js';
import { state } from './state.js';

// 平滑值噪声；octave 与全局种子共同决定结果
function smoothNoise(x, z, freq, octave) {
  const fx = x * freq, fz = z * freq;
  const x0 = Math.floor(fx), z0 = Math.floor(fz);
  const tx = fx - x0, tz = fz - z0;
  const u = tx * tx * (3 - 2 * tx), v = tz * tz * (3 - 2 * tz);
  const salt = state.seed + octave * 97 + 7;
  const a = seeded(x0, z0, salt), b = seeded(x0 + 1, z0, salt);
  const c = seeded(x0, z0 + 1, salt), d = seeded(x0 + 1, z0 + 1, salt);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function heightAt(x, z) {
  let sum = 0, amp = 1, total = 0, freq = 1 / 30;
  for (let o = 0; o < 4; o++) {
    sum += smoothNoise(x, z, freq, o) * amp;
    total += amp;
    amp *= 0.5;
    freq *= 2.13;
  }
  return sum / total;         // 0 .. 1
}

export function generateWorld() {
  world.fill(AIR);
  biomeMap.fill(0);

  for (let x = 0; x < SX; x++) {
    for (let z = 0; z < SZ; z++) {
      const n = heightAt(x, z);
      // 群系噪声：高偏沙漠、低偏雪地、中间草地
      const biome = smoothNoise(x, z, 1 / 16, 5);
      // 越靠边缘越低，形成自然的岛屿边界
      const edgeX = Math.min(x, SX - 1 - x) / (SX * 0.5);
      const edgeZ = Math.min(z, SZ - 1 - z) / (SZ * 0.5);
      const edge = Math.min(1, Math.min(edgeX, edgeZ) * 2.2);
      let h = Math.round(3 + Math.pow(n, 1.08) * 18 * (0.32 + edge * 0.92));
      h = Math.max(3, Math.min(SY - 7, h));

      for (let y = 0; y <= h; y++) {
        let type;
        if (y < h - 3) type = 3;                       // 石头
        else if (y < h) type = 2;                       // 泥土
        else if (h <= SEA_LEVEL + 1) type = 8;          // 近水沙滩
        else if (biome > 0.62) type = 8;                // 沙漠
        else if (biome < 0.38) type = SNOW;              // 雪地
        else type = 1;                                   // 草地

        // 矿石分层：铁矿深埋底层，煤矿在石头中层
        if (type === 3) {
          const r = seeded(x, y, z, state.seed + 31);
          if (y < 5 && r > 0.86) type = IRON;
          else if (y > 3 && r > 0.9) type = COAL;
        }
        setBlock(x, y, z, type);
      }

      // 低洼处积水到海平面
      if (h <= SEA_LEVEL) {
        for (let y = h + 1; y <= SEA_LEVEL; y++) setBlock(x, y, z, WATER);
      }
      surface[columnIndex(x, z)] = h;
      // 群系缓存：1 草地 / 2 沙漠 / 3 雪地 / 4 水域
      biomeMap[columnIndex(x, z)] = h <= SEA_LEVEL ? 4 : biome > 0.62 ? 2 : biome < 0.38 ? 3 : 1;
    }
  }

  // 种树：只长在高于水面的草地上，密度适度
  for (let x = 4; x < SX - 4; x += 1) {
    for (let z = 4; z < SZ - 4; z += 1) {
      if (seeded(x, z, state.seed + 71) > 0.982) {
        const top = surface[columnIndex(x, z)];
        if (top <= SEA_LEVEL + 1 || top > SY - 9 || getBlock(x, top, z) !== 1) continue;
        const trunk = 4 + Math.floor(seeded(x, z, state.seed + 89) * 3);
        for (let i = 1; i <= trunk; i++) setBlock(x, top + i, z, 5);
        const crownY = top + trunk;
        for (let dx = -2; dx <= 2; dx++) {
          for (let dz = -2; dz <= 2; dz++) {
            for (let dy = -1; dy <= 2; dy++) {
              const dist = Math.abs(dx) + Math.abs(dz) + Math.abs(dy);
              if (dist > 3) continue;
              const bx = x + dx, by = crownY + dy, bz = z + dz;
              if (getBlock(bx, by, bz) === AIR) setBlock(bx, by, bz, 7);
            }
          }
        }
      }
    }
  }

  // 洞穴：随机掏空若干球形空腔（保留水体与最底层）
  const caveCount = 7;
  for (let c = 0; c < caveCount; c++) {
    const cx = 5 + seeded(c, 1, state.seed) * (SX - 10);
    const cz = 5 + seeded(c, 2, state.seed) * (SZ - 10);
    const cy = 3 + seeded(c, 3, state.seed) * 6;
    const r = 2 + seeded(c, 4, state.seed) * 2.5;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.hypot(dx, dz, dy) > r) continue;
          const bx = Math.floor(cx + dx), by = Math.floor(cy + dy), bz = Math.floor(cz + dz);
          if (by <= 2 || by >= SY - 1) continue;
          if (getBlock(bx, by, bz) === WATER) continue;
          setBlock(bx, by, bz, AIR);
        }
      }
    }
  }
}
