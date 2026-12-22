/* ============================================================
 * 输入：键盘、鼠标、滚轮、指针锁定事件绑定
 * 只负责采集输入并转发到玩家逻辑 / 界面逻辑
 * ============================================================ */

import { HOTBAR, LOOK_SPEED, PLAYER } from './config.js';
import { state } from './state.js';
import { player, placeBlock, resetKeys } from './player.js';
import { selectBlock, flashName, toggleDebugPanel, toggleInventory } from './ui.js';
import { renderer, lockPointer } from './render.js';
import { toggleMute, startAmbient } from './audio.js';

export function initInput() {
  const canvas = renderer.domElement;
  const overlay = document.getElementById('overlay');
  const resumeBtn = document.getElementById('resumeBtn');

  canvas.addEventListener('mousedown', e => {
    startAmbient();
    if (!state.locked) return;
    if (e.button === 0) state.mining = true;
    else if (e.button === 2) placeBlock();
  });

  document.addEventListener('mouseup', e => {
    if (e.button === 0) state.mining = false;
  });

  document.addEventListener('contextmenu', e => e.preventDefault());

  // 锁定状态同步到界面：锁定时隐藏鼠标；遮罩仅在「已进入且锁定/兜底之一成立」时关闭
  function applyLockUI() {
    document.body.classList.toggle('locked', state.locked);
    if (overlay) overlay.hidden = state.entered && (state.locked || state.unlocked);
  }

  function syncLockWarn() {
    const warn = document.getElementById('lockWarn');
    if (warn) warn.hidden = state.pointerLockSupported && !state.unlocked;
  }

  // 进入世界：先尝试锁定指针；请求后短时间内仍未锁定，则以未锁定兜底模式进入，
  // 避免浏览器不支持/拒绝锁定时一直卡在开始面板
  function enterGame() {
    state.entered = true;
    state.started = true;
    lockPointer();
    applyLockUI();
    setTimeout(() => {
      if (!state.locked) {
        state.unlocked = true;
        state.pointerLockSupported = false;
        applyLockUI();
        syncLockWarn();
      }
    }, 300);
  }

  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === canvas;
    if (state.locked) {
      state.started = true;
      state.unlocked = false;
      if (resumeBtn) resumeBtn.hidden = true;
    } else {
      resetKeys(); state.mining = false;
    }
    applyLockUI();
  });

  // 锁定请求被浏览器拒绝（如权限/环境受限）：转入未锁定兜底，不留半锁定状态
  document.addEventListener('pointerlockerror', () => {
    state.locked = false;
    resetKeys();
    state.mining = false;
    if (state.entered) { state.unlocked = true; state.pointerLockSupported = false; }
    applyLockUI();
    syncLockWarn();
  });

  document.addEventListener('mousemove', e => {
    if (!state.locked) return;
    const mx = e.movementX || 0;
    const my = e.movementY || 0;
    state.yaw -= mx * LOOK_SPEED;
    state.pitch -= my * LOOK_SPEED;
    state.pitch = Math.max(-PLAYER.PITCH_LIMIT, Math.min(PLAYER.PITCH_LIMIT, state.pitch));
  });

  document.addEventListener('keydown', e => {
    state.keys[e.code] = true;
    startAmbient();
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
    if (e.code === 'F3') {
      e.preventDefault();                            // 拦截浏览器开发者工具默认快捷键
      const on = toggleDebugPanel();
      flashName(on ? '调试面板：开' : '调试面板：关');
    }
    if (e.code === 'KeyB') {
      toggleInventory();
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
  if (play) play.addEventListener('click', enterGame);
  // 未锁定时点击画面重新尝试锁定（兜底模式下也可再点一次）
  canvas.addEventListener('click', () => { if (!state.locked) enterGame(); });
}
