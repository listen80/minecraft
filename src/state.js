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
  // 是否已离开开始面板进入世界（决定遮罩是否还应显示）
  entered: false,
  // 是否已开始过游戏（决定菜单是否显示「返回游戏」）
  started: false,
  // 指针锁定未成功，以未锁定兜底模式进入（鼠标视角不可用，仍可走动）
  unlocked: false,
  // 浏览器是否支持指针锁定（不支持时做兜底，不抛错）
  pointerLockSupported: true,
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
  // 当前是否潜行（蹲）/ 奔跑（由玩家逻辑每帧回写）
  sneaking: false,
  sprinting: false,
  // 视角模式：first 第一人称 / third 第三人称
  camMode: 'first',
  // 静音
  muted: false,
  // 长按挖掘：是否按住左键、当前目标与累计进度
  mining: false,
  mineKey: '',
  mineProgress: 0,
  targetType: 0,
  // 世界时间（昼夜循环，0..1）
  time: 0.25,
  // F3 调试面板开关
  debug: false,
  // 本地存储已满/不可用：保存失败时置位，UI 给出提示
  saveFull: false,
  // 视距区块半径（菜单滑杆可调）
  renderRadius: 2,
  // 背包分组面板开关
  inventoryOpen: false,
  // 触控输入向量（摇杆）：forward/right ∈ [-1,1]
  touch: { forward: 0, right: 0, active: false }
};
