/* ============================================================
 * 全局配置：世界尺寸、方块定义、图集、分块与玩家物理常量
 * 纯数据，无副作用，可被任意模块引用
 * ============================================================ */

// 世界尺寸（x, 高度, z）
export const SX = 56;
export const SY = 26;
export const SZ = 56;

export const AIR = 0;

// 方块类型 ID
export const WATER = 9;
export const BRICK = 10;
export const GLASS = 11;
export const COAL = 12;
export const IRON = 13;
export const SNOW = 14;
export const SLAB = 15;
export const STAIR = 16;

// 图集编号：4x4 共 16 格，每格 16x16 像素
export const TILE = {
  GRASS_TOP: 0, DIRT: 1, GRASS_SIDE: 2, STONE: 3,
  WOOD_SIDE: 4, WOOD_TOP: 5, LEAVES: 6, SAND: 7,
  COBBLE: 8, PLANK: 9, BRICK: 10, WATER: 11, GLASS: 12,
  COAL_ORE: 13, IRON_ORE: 14, SNOW: 15
};

export const BLOCKS = {
  1: { name: '草方块', top: TILE.GRASS_TOP, side: TILE.GRASS_SIDE, bottom: TILE.DIRT },
  2: { name: '泥土', top: TILE.DIRT, side: TILE.DIRT, bottom: TILE.DIRT },
  3: { name: '石头', top: TILE.STONE, side: TILE.STONE, bottom: TILE.STONE },
  4: { name: '圆石', top: TILE.COBBLE, side: TILE.COBBLE, bottom: TILE.COBBLE },
  5: { name: '原木', top: TILE.WOOD_TOP, side: TILE.WOOD_SIDE, bottom: TILE.WOOD_TOP },
  6: { name: '木板', top: TILE.PLANK, side: TILE.PLANK, bottom: TILE.PLANK },
  7: { name: '树叶', top: TILE.LEAVES, side: TILE.LEAVES, bottom: TILE.LEAVES },
  8: { name: '沙子', top: TILE.SAND, side: TILE.SAND, bottom: TILE.SAND },
  [WATER]: { name: '水', top: TILE.WATER, side: TILE.WATER, bottom: TILE.WATER },
  [BRICK]: { name: '砖块', top: TILE.BRICK, side: TILE.BRICK, bottom: TILE.BRICK },
  [GLASS]: { name: '玻璃', top: TILE.GLASS, side: TILE.GLASS, bottom: TILE.GLASS },
  [COAL]: { name: '煤矿石', top: TILE.COAL_ORE, side: TILE.COAL_ORE, bottom: TILE.COAL_ORE },
  [IRON]: { name: '铁矿石', top: TILE.IRON_ORE, side: TILE.IRON_ORE, bottom: TILE.IRON_ORE },
  [SNOW]: { name: '雪块', top: TILE.SNOW, side: TILE.SNOW, bottom: TILE.SNOW },
  [SLAB]: { name: '木板台阶', top: TILE.PLANK, side: TILE.PLANK, bottom: TILE.PLANK },
  [STAIR]: { name: '圆石楼梯', top: TILE.COBBLE, side: TILE.COBBLE, bottom: TILE.COBBLE }
};

// 半高方块形状：若干 AABB 盒子 [minX,minY,minZ, maxX,maxY,maxZ]（方块局部坐标 0..1）
// 楼梯拆成三个半高盒：后下、前下、后上，相邻接触均为整面，便于剔除内部面
export const SHAPES = {
  [SLAB]: [[0, 0, 0, 1, 0.5, 1]],
  [STAIR]: [
    [0, 0, 0, 1, 0.5, 0.5],
    [0, 0, 0.5, 1, 0.5, 1],
    [0, 0.5, 0, 1, 1, 0.5]
  ]
};

export const HOTBAR = [1, 2, 3, 4, 5, 6, 7, 8, BRICK, GLASS, COAL, IRON, SLAB, STAIR];

// 背包分组（仅展示与切换，不含合成链）
export const GROUPS = [
  { name: '自然', items: [1, 2, 3, 4, 5, 7, 8, SNOW] },
  { name: '建造', items: [6, BRICK, GLASS, SLAB, STAIR] },
  { name: '材料', items: [COAL, IRON] }
];

// 挖掘硬度（秒）：数值越大越难挖
export const MINE_TIME = {
  1: 0.5, 2: 0.5, 3: 1.2, 4: 1.0, 5: 0.9, 6: 0.7, 7: 0.3, 8: 0.6,
  [BRICK]: 1.1, [GLASS]: 0.3, [COAL]: 1.1, [IRON]: 1.4,
  [SLAB]: 0.7, [STAIR]: 1.0
};

// 实心（不透明）方块集合，用于面剔除与 AO 遮挡判断
export const OPAQUE = new Set([1, 2, 3, 4, 5, 6, 7, 8, BRICK, COAL, IRON, SNOW]);
// 不可穿过的实心方块（玻璃也算实心，水可穿过；半高台阶/楼梯按形状盒参与碰撞）
export const SOLID = new Set([1, 2, 3, 4, 5, 6, 7, 8, BRICK, GLASS, COAL, IRON, SNOW, SLAB, STAIR]);
// 半高（非整立方）方块：几何由 SHAPES 拼装
export const HALF = new Set([SLAB, STAIR]);

// 海平面（低洼处积水到该高度）
export const SEA_LEVEL = 8;

// 图集像素规格
export const ATLAS_SIZE = 64;
export const TILE_PX = 16;

// 分块横向尺寸（56 可整除）
export const CX = 14;
export const CZ = 14;

// 视距（按区块半径）：以玩家所在区块为中心，半径内保留网格，超出则卸载回收；
// 当前固定世界 4×4 区块，半径 2 覆盖全图，机制为后续扩规模预留
export const VIEW = {
  CHUNK_RADIUS: 2,       // 默认半径（运行时可由菜单滑杆改到 state.renderRadius）
  MIN_RADIUS: 1,
  MAX_RADIUS: 2,
  SYNC_INTERVAL: 1       // 区块装载/卸载检查间隔（秒）
};

// 低矮植被：实例化草簇 / 花的数量上限与尺寸
export const VEGETATION = {
  MAX: 380,
  PLANE_W: 0.5,
  PLANE_H: 0.72,
  GRASS: [0x4f9e3a, 0x67b84a, 0x3f8630],
  FLOWER: [0xe85d5d, 0xf2c14e, 0xf3f0e6, 0xb678e0]
};

// 玩家物理常量
export const PLAYER = {
  EYE_HEIGHT: 1.62,
  HALF_WIDTH: 0.3,
  HEAD_ROOM: 0.18,
  GRAVITY: 26,
  JUMP_SPEED: 8.4,
  WALK_SPEED: 5.0,
  FLY_SPEED: 10,
  SPRINT_MULT: 1.55,
  SNEAK_MULT: 0.55,
  MAX_FALL_SPEED: -55,
  STEP_LENGTH: 0.16,
  // 游泳/入水
  SWIM_SPEED: 3.2,
  SWIM_GRAVITY: 9,
  SWIM_RISE: 5.6,
  MAX_SINK_SPEED: -3.2,
  FLY_RISE: 8,      // 飞行上升/下降速度
  PITCH_LIMIT: 1.54, // 俯仰角限位（弧度）
  EDGE_MARGIN: 0.3, // 世界边界内缩余量
  FALL_RESET: -8    // 低于该高度判定掉出世界并重生
};

// 第三人称视角参数
export const THIRD = {
  DIST: 3.2,        // 相机到玩家的水平距离
  LIFT: 0.6,        // 相机相对眼部抬高量
  SHOULDER: 0.32,   // 过肩横向偏移（右肩）
  MIN_DIST: 0.4,    // 遮挡收近后的最近距离
  SWING_FREQ: 9.5,  // 摆臂摆腿频率（弧度/秒）
  SWING_AMP: 0.75   // 摆动幅度（弧度）
};

// 动态 FOV：基础视场角与姿态增量、平滑系数
export const FOV = {
  BASE: 72,
  SPRINT: 6,
  FLY: 4,
  LERP: 8
};

// 雾：常规与水下收紧后的能见度、水染色
export const FOG = {
  NEAR: 46,
  FAR: 104,
  WATER_NEAR: 5,
  WATER_FAR: 20,
  WATER_COLOR: 0x2a6f9e
};

// 玩家模型配色
export const AVATAR_COLORS = {
  head: '#c98d5e',
  body: '#1f8f8f',
  arm: '#c98d5e',
  leg: '#3a4a8c',
  hair: '#4a3320',
  shoe: '#2b2b2b'
};

// 挖放粒子参数
export const PARTICLE = { MAX: 120, LIFE: 0.7, GRAVITY: 10, SIZE: 0.09 };

// 手持方块：模型尺寸、基准位姿、行走摆动与挖掘敲击节奏
export const HELD = {
  SIZE: 0.34,
  BASE_POS: { x: 0.33, y: -0.27, z: -0.52 },
  BASE_ROT: { x: 0.12, y: -0.4, z: 0 },
  MOVE_MIN: 0.6,        // 水平速度超过该值才算行走
  WALK_FREQ: 9,         // 步频摆动角频率
  BOB_X: 0.012,
  BOB_Y: 0.015,
  CHOP_FREQ: 0.018,     // 挖掘敲击正弦频率（performance.now 归一）
  CHOP_AMP: 0.18,
  CHOP_LIFT: 0.06,
  CHOP_ROT: 0.35
};

// 第三人称模型姿态：蹲姿过渡与回正参数
export const AVATAR = {
  MOVE_MIN: 0.6,
  CROUCH_LERP: 10,      // 蹲姿混合平滑系数（/秒）
  CROUCH_BODY: 0.16,
  CROUCH_HEAD: 0.18,
  CROUCH_ARM: 0.14,
  CROUCH_TILT: 0.12,
  RESTORE: 0.8          // 静止时四肢姿态每帧回正系数
};

// 昼夜循环：一昼夜时长（秒）
export const DAY_LENGTH = 120;
// 白天 / 夜晚天空与雾色
export const SKY_DAY = 0x9fd0ff;
export const SKY_NIGHT = 0x10182e;

// 视角鼠标灵敏度
export const LOOK_SPEED = 0.0023;
// 射线选取最大距离（格）
export const RAY_DIST = 7;

// 天空与雾
export const SKY = 0x9fd0ff;
