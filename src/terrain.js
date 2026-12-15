/* ============================================================
 * 地形生成：平滑值噪声分形 + 边缘岛屿过渡 + 随机种树
 * ============================================================ */

import { SX, SY, SZ, AIR } from './config.js';
import { world, surface, setBlock, getBlock, columnIndex } from './world.js';
import { seeded } from './util.js';

// 平滑值噪声
function smoothNoise(x, z, freq, seed) {
  const fx = x * freq, fz = z * freq;
  const x0 = Math.floor(fx), z0 = Math.floor(fz);
  const tx = fx - x0, tz = fz - z0;
  const u = tx * tx * (3 - 2 * tx), v = tz * tz * (3 - 2 * tz);
  const a = seeded(x0, z0, seed), b = seeded(x0 + 1, z0, seed);
  const c = seeded(x0, z0 + 1, seed), d = seeded(x0 + 1, z0 + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function heightAt(x, z) {
  let sum = 0, amp = 1, total = 0, freq = 1 / 30;
  for (let o = 0; o < 4; o++) {
    sum += smoothNoise(x, z, freq, o * 97 + 7) * amp;
    total += amp;
    amp *= 0.5;
    freq *= 2.13;
  }
  return sum / total;         // 0 .. 1
}

export function generateWorld() {
  world.fill(AIR);

  for (let x = 0; x < SX; x++) {
    for (let z = 0; z < SZ; z++) {
      const n = heightAt(x, z);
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
        else type = h <= 9 ? 8 : 1;                     // 低处沙滩，其余草地
        setBlock(x, y, z, type);
      }
      surface[columnIndex(x, z)] = h;
    }
  }

  // 种树
  for (let x = 4; x < SX - 4; x += 1) {
    for (let z = 4; z < SZ - 4; z += 1) {
      if (seeded(x, z, 71) > 0.978) {
        const top = surface[columnIndex(x, z)];
        if (top < 10 || top > SY - 9 || getBlock(x, top, z) !== 1) continue;
        const trunk = 4 + Math.floor(seeded(x, z, 89) * 3);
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
}
