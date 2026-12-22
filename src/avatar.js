/* ============================================================
 * 玩家模型：方块人（头/躯干/双臂/双腿），第三人称下显示
 * 模型原点在脚底；随玩家朝向旋转，地面移动时四肢摆动，静止回正
 * ============================================================ */

import THREE from './three.js';
import { scene } from './render.js';
import { state } from './state.js';
import { player } from './player.js';
import { PLAYER, THIRD, AVATAR_COLORS, AVATAR } from './config.js';

const avatar = new THREE.Group();
const parts = {};

function makeBox(w, h, d, color) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshBasicMaterial({ color });
  return new THREE.Mesh(geo, mat);
}

function buildAvatar() {
  // 双腿（髋部为转轴，摆动绕 X 轴前后）
  parts.legL = new THREE.Group();
  parts.legL.position.set(-0.14, 0.72, 0);
  parts.legR = new THREE.Group();
  parts.legR.position.set(0.14, 0.72, 0);
  const legMeshL = makeBox(0.26, 0.72, 0.26, AVATAR_COLORS.leg);
  legMeshL.position.y = -0.36;
  const legMeshR = makeBox(0.26, 0.72, 0.26, AVATAR_COLORS.leg);
  legMeshR.position.y = -0.36;
  // 鞋：腿底部一块深色
  const shoeL = makeBox(0.27, 0.14, 0.28, AVATAR_COLORS.shoe);
  shoeL.position.y = -0.72;
  const shoeR = makeBox(0.27, 0.14, 0.28, AVATAR_COLORS.shoe);
  shoeR.position.y = -0.72;
  parts.legL.add(legMeshL, shoeL);
  parts.legR.add(legMeshR, shoeR);

  // 躯干
  parts.body = makeBox(0.5, 0.7, 0.26, AVATAR_COLORS.body);
  parts.body.position.y = 1.07;
  avatar.add(parts.body);

  // 双臂（肩部为转轴）
  parts.armL = new THREE.Group();
  parts.armL.position.set(-0.36, 1.42, 0);
  parts.armR = new THREE.Group();
  parts.armR.position.set(0.36, 1.42, 0);
  const armMeshL = makeBox(0.22, 0.7, 0.24, AVATAR_COLORS.arm);
  armMeshL.position.y = -0.35;
  const armMeshR = makeBox(0.22, 0.7, 0.24, AVATAR_COLORS.arm);
  armMeshR.position.y = -0.35;
  parts.armL.add(armMeshL);
  parts.armR.add(armMeshR);

  // 头部组：整体随蹲姿下沉与前倾
  parts.head = new THREE.Group();
  const head = makeBox(0.44, 0.44, 0.44, AVATAR_COLORS.head);
  head.position.y = 1.64;
  parts.head.add(head);

  // 头发：头顶一层 + 后脑一块
  const hairTop = makeBox(0.46, 0.14, 0.46, AVATAR_COLORS.hair);
  hairTop.position.y = 1.86;
  const hairBack = makeBox(0.46, 0.3, 0.1, AVATAR_COLORS.hair);
  hairBack.position.set(0, 1.72, 0.2);
  parts.head.add(hairTop, hairBack);

  // 眼睛：正面（局部 -Z）两枚深色小方块
  const eyeMat = '#1a1a1a';
  const eyeL = makeBox(0.07, 0.08, 0.02, eyeMat);
  eyeL.position.set(-0.11, 1.66, -0.225);
  const eyeR = makeBox(0.07, 0.08, 0.02, eyeMat);
  eyeR.position.set(0.11, 1.66, -0.225);
  parts.head.add(eyeL, eyeR);
  avatar.add(parts.head);

  avatar.add(parts.legL, parts.legR, parts.armL, parts.armR);
  avatar.visible = false;
  scene.add(avatar);
}

let swingPhase = 0;
let crouch = 0;

export { avatar };

export function initAvatar() {
  buildAvatar();
}

export function updateAvatar(dt) {
  const third = state.camMode === 'third';
  avatar.visible = third;
  if (!third) return;

  // 模型原点对齐玩家脚底
  avatar.position.set(player.pos.x, player.pos.y - PLAYER.EYE_HEIGHT, player.pos.z);
  avatar.rotation.y = state.yaw;

  // 蹲姿混合：平滑过渡到潜行姿态（躯干/头部/手臂下沉，身体前倾）
  const targetCrouch = state.sneaking ? 1 : 0;
  crouch += (targetCrouch - crouch) * Math.min(1, dt * AVATAR.CROUCH_LERP);
  parts.body.position.y = 1.07 - crouch * AVATAR.CROUCH_BODY;
  parts.head.position.y = -crouch * AVATAR.CROUCH_HEAD;
  parts.armL.position.y = 1.42 - crouch * AVATAR.CROUCH_ARM;
  parts.armR.position.y = 1.42 - crouch * AVATAR.CROUCH_ARM;
  avatar.rotation.x = crouch * AVATAR.CROUCH_TILT;

  const horiz = Math.hypot(player.vel.x, player.vel.z);
  const moving = horiz > AVATAR.MOVE_MIN && player.onGround && !player.fly && !state.inWater;

  if (moving) {
    const speedRatio = Math.min(1, horiz / PLAYER.WALK_SPEED);
    swingPhase += dt * THIRD.SWING_FREQ * speedRatio;
    const a = Math.sin(swingPhase) * THIRD.SWING_AMP * (1 - crouch * 0.35);
    // 对侧手脚同相
    parts.armL.rotation.x = a;
    parts.armR.rotation.x = -a;
    parts.legL.rotation.x = -a;
    parts.legR.rotation.x = a;
  } else {
    // 静止/飞行/游泳时四肢缓慢回正
    for (const p of [parts.armL, parts.armR, parts.legL, parts.legR]) {
      p.rotation.x *= AVATAR.RESTORE;
    }
  }
}
