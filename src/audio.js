/* ============================================================
 * 合成音效：WebAudio 振荡器短音，无外部资源；首次手势后解锁上下文
 * ============================================================ */

import { state } from './state.js';

let ctx = null;

function ensureCtx() {
  if (state.muted) return null;
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (_) {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// 播放一个短促音：频率、时长、波形、音量
function blip(freq, dur, type = 'square', vol = 0.08, slide = 0) {
  const ac = ensureCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ac.currentTime + dur);
  gain.gain.setValueAtTime(vol, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export function playBreak()  { blip(180, 0.12, 'square', 0.07, -90); }
export function playPlace()  { blip(320, 0.09, 'square', 0.07, 60); }
export function playSelect() { blip(520, 0.05, 'sine', 0.05, 0); }
export function playJump()   { blip(260, 0.1, 'sine', 0.06, 120); }
export function playMine()   { blip(140, 0.05, 'sawtooth', 0.03, -30); }

export function toggleMute() {
  state.muted = !state.muted;
  return state.muted;
}
