/* ============================================================
 * 触控降级：左半屏虚拟摇杆移动，右半屏拖动转视角；右侧挖/放/跳按钮
 * 仅在触屏设备初始化；非触屏环境不创建任何监听，不影响键鼠闭环
 * ============================================================ */

import { LOOK_SPEED, PLAYER } from './config.js';
import { state } from './state.js';

export const IS_TOUCH = typeof window !== 'undefined' && (
  navigator.maxTouchPoints > 0 ||
  (window.matchMedia && matchMedia('(pointer: coarse)').matches)
);

const STICK_R = 48;
let stickTouchId = null;
let lookTouchId = null;
let stickCenter = { x: 0, y: 0 };
let lastLook = { x: 0, y: 0 };

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function initTouch(placeBlock) {
  if (!IS_TOUCH) return;

  const ui = document.getElementById('touchUI');
  const stick = document.getElementById('stick');
  const knob = document.getElementById('stickKnob');
  // 控件默认隐藏，首次触摸后再显出，避免触屏设备上键鼠混用时常驻遮挡
  let revealed = false;

  function moveKnob(dx, dy) {
    if (!knob) return;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  document.addEventListener('touchstart', (e) => {
    if (!revealed) { revealed = true; if (ui) ui.hidden = false; }
    for (const t of e.changedTouches) {
      const btn = e.target.closest && e.target.closest('button[data-touch]');
      if (btn) continue;                                // 按钮自有处理
      if (t.clientX < innerWidth * 0.45 && stickTouchId === null) {
        stickTouchId = t.identifier;
        stickCenter = { x: t.clientX, y: t.clientY };
        if (stick) stick.style.left = `${t.clientX - 60}px`;
        if (stick) stick.style.bottom = `${innerHeight - t.clientY - 60}px`;
        state.touch.active = true;
      } else if (lookTouchId === null) {
        lookTouchId = t.identifier;
        lastLook = { x: t.clientX, y: t.clientY };
      }
    }
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickTouchId) {
        let dx = t.clientX - stickCenter.x;
        let dy = t.clientY - stickCenter.y;
        const len = Math.hypot(dx, dy);
        if (len > STICK_R) { dx = dx / len * STICK_R; dy = dy / len * STICK_R; }
        moveKnob(dx, dy);
        state.touch.right = clamp(dx / STICK_R, -1, 1);
        state.touch.forward = clamp(-dy / STICK_R, -1, 1);
      } else if (t.identifier === lookTouchId) {
        const mx = t.clientX - lastLook.x;
        const my = t.clientY - lastLook.y;
        lastLook = { x: t.clientX, y: t.clientY };
        state.yaw -= mx * LOOK_SPEED;
        state.pitch = clamp(state.pitch - my * LOOK_SPEED, -PLAYER.PITCH_LIMIT, PLAYER.PITCH_LIMIT);
      }
    }
  }, { passive: true });

  function endTouch(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === stickTouchId) {
        stickTouchId = null;
        state.touch.forward = 0;
        state.touch.right = 0;
        state.touch.active = false;
        moveKnob(0, 0);
      } else if (t.identifier === lookTouchId) {
        lookTouchId = null;
      }
    }
  }
  document.addEventListener('touchend', endTouch);
  document.addEventListener('touchcancel', endTouch);

  // 动作按钮：挖（按住）、放（点按）、跳（按住）
  const bind = (id, { start, end }) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); start(); }, { passive: false });
    el.addEventListener('touchend', (e) => { e.preventDefault(); if (end) end(); });
    el.addEventListener('touchcancel', () => { if (end) end(); });
  };

  bind('tMine', {
    start: () => { state.mining = true; },
    end: () => { state.mining = false; }
  });
  bind('tPlace', {
    start: () => { if (placeBlock) placeBlock(); }
  });
  bind('tJump', {
    start: () => { state.keys['Space'] = true; },
    end: () => { state.keys['Space'] = false; }
  });
}
