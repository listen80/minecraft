/* ============================================================
 * 玩家模型：方块人（头/躯干/双臂/双腿），第三人称下显示
 * 模型原点在脚底；随玩家朝向旋转，地面移动时四肢摆动，静止回正
 * ============================================================ */

import THREE from './three.js';
import { scene } from './render.js';
import { state } from './state.js';
import { player } from './player.js';
import { PLAYER, THIRD, AVATAR_COLORS } from './config.js';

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
  parts.legL.add(legMeshL);
  parts.legR.add(legMeshR);

  // 躯干
  const body = makeBox(0.5, 0.7, 0.26, AVATAR_COLORS.body);
  body.position.y = 1.07;
  avatar.add(body);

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

  // 头部
  const head = makeBox(0.44, 0.44, 0.44, AVATAR_COLORS.head);
  head.position.y = 1.64;
  avatar.add(head);

  avatar.add(parts.legL, parts.legR, parts.armL, parts.armR);
  avatar.visible = false;
  scene.add(avatar);
}

let swingPhase = 0;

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

  const horiz = Math.hypot(player.vel.x, player.vel.z);
  const moving = horiz > 0.6 && player.onGround && !player.fly && !state.inWater;

  if (moving) {
    const speedRatio = Math.min(1, horiz / PLAYER.WALK_SPEED);
    swingPhase += dt * THIRD.SWING_FREQ * speedRatio;
    const a = Math.sin(swingPhase) * THIRD.SWING_AMP;
    // 对侧手脚同相
    parts.armL.rotation.x = a;
    parts.armR.rotation.x = -a;
    parts.legL.rotation.x = -a;
    parts.legR.rotation.x = a;
  } else {
    // 静止/飞行/游泳时四肢缓慢回正
    for (const p of [parts.armL, parts.armR, parts.legL, parts.legR]) {
      p.rotation.x *= 0.8;
    }
  }
}
