/* ============================================================
 * 跨模块共享的可变状态
 * 用普通对象承载，避免 ES Module 导出的 `let` 绑定被外部直接赋值受限
 * ============================================================ */

export const state = {
  // 按键按下状态（code -> boolean）
  keys: Object.create(null),
  // 视角
  yaw: -Math.PI * 0.75,
  pitch: -0.12,
  // 指针是否锁定
  locked: false,
  // 射线当前命中的方块（{ x, y, z, normal } 或 null）
  target: null,
  // 当前选中的方块 ID
  selected: 1,
  // 世界是否被改动、待重建网格；editX/editZ 记录编辑坐标
  dirty: false,
  editX: 0,
  editZ: 0,
  // 世界种子（同种子复现相同地形）
  seed: 1,
  // 玩家是否处于水中
  inWater: false,
  // 视角模式：first 第一人称 / third 第三人称
  camMode: 'first'
};
