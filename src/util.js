/* 通用小工具 */

// 确定性伪随机：同一组输入恒定返回 [0, 1)，用于噪声与贴图调色
export function seeded(x, y, seed) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}
