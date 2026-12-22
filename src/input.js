/* ============================================================
 * 输入：键盘、鼠标、滚轮、指针锁定事件绑定
 * 只负责采集输入并转发到玩家逻辑 / 界面逻辑
 * ============================================================ */

import { HOTBAR, LOOK_SPEED } from './config.js';
import { state } from './state.js';
import { player, placeBlock, resetKeys } from './player.js';
import { selectBlock, flashName } from './ui.js';
import { renderer, lockPointer } from './render.js';
import { toggleMute } from './audio.js';

export function initInput() {
  const canvas = renderer.domElement;
  const overlay = document.getElementById('overlay');
  const resumeBtn = document.getElementById('resumeBtn');

  canvas.addEventListener('mousedown', e => {
    if (!state.locked) return;
    if (e.button === 0) state.mining = true;
    else if (e.button === 2) placeBlock();
  });

  document.addEventListener('mouseup', e => {
    if (e.button === 0) state.mining = false;
  });

  document.addEventListener('contextmenu', e => e.preventDefault());

  // 锁定状态同步到界面：隐藏遮罩、锁定时隐藏鼠标；解锁则清按键/挖掘状态
  function applyLockUI() {
    document.body.classList.toggle('locked', state.locked);
    if (overlay) overlay.hidden = state.locked;
  }

  function syncLockWarn() {
    const warn = document.getElementById('lockWarn');
    if (warn) warn.hidden = state.pointerLockSupported;
  }

  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === canvas;
    if (state.locked) {
      state.started = true;
      if (resumeBtn) resumeBtn.hidden = true;
    } else {
      resetKeys(); state.mining = false;
    }
    applyLockUI();
  });

  // 锁定请求被浏览器拒绝（如权限/环境受限）：回到未锁定兜底，不留半锁定状态
  document.addEventListener('pointerlockerror', () => {
    state.locked = false;
    resetKeys();
    state.mining = false;
    applyLockUI();
  });

  document.addEventListener('mousemove', e => {
    if (!state.locked) return;
    const mx = e.movementX || 0;
    const my = e.movementY || 0;
    state.yaw -= mx * LOOK_SPEED;
    state.pitch -= my * LOOK_SPEED;
    state.pitch = Math.max(-1.54, Math.min(1.54, state.pitch));
  });

  document.addEventListener('keydown', e => {
    state.keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;                            // 忽略按键自动重复，避免长按跳格/误切
    if (e.code === 'KeyF') {
      player.fly = !player.fly;
      player.vel.y = 0;
      flashName(player.fly ? '飞行模式：开' : '飞行模式：关');
    }
    if (e.code === 'KeyV') {
      state.camMode = state.camMode === 'third' ? 'first' : 'third';
      flashName(state.camMode === 'third' ? '第三人称视角' : '第一人称视角');
    }
    if (e.code === 'KeyM') {
      const muted = toggleMute();
      flashName(muted ? '音效：静音' : '音效：开启');
    }
    if (/^Digit[1-9]$/.test(e.code)) selectBlock(Number(e.code.slice(5)) - 1);
    else if (e.code === 'Digit0') selectBlock(9);
    else if (e.code === 'Minus') selectBlock(10);
    else if (e.code === 'Equal') selectBlock(11);
  });

  document.addEventListener('keyup', e => { state.keys[e.code] = false; });

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const step = e.deltaY > 0 ? 1 : -1;
    const idx = HOTBAR.indexOf(state.selected);
    selectBlock((idx + step + HOTBAR.length) % HOTBAR.length);
  }, { passive: false });

  const play = document.getElementById('play');
  const requestLock = () => { lockPointer(); syncLockWarn(); };
  if (play) play.addEventListener('click', requestLock);
  canvas.addEventListener('click', () => { if (!state.locked) requestLock(); });
}
