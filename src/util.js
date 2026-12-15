/* 通用小工具 */

// 确定性伪随机：同一组输入恒定返回 [0, 1)，用于噪声与贴图调色
export function seeded(x, y, seed) {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

// 字符串 → 32 位整数种子（同字符串恒定结果）
export function hashSeed(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// 解析用户输入的种子：纯数字按整数，其余哈希成整数
export function parseSeed(input) {
  const t = String(input).trim();
  if (/^-?\d+$/.test(t)) return Math.abs(parseInt(t, 10)) || 1;
  return hashSeed(t) || 1;
}

// 生成随机整数种子
export function randomSeed() {
  return Math.floor(Math.random() * 1e9) + 1;
}
