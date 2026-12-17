// 判定条：移动标记 + 居中判定区（内含完美区）+ 按下按钮 + 键盘监听（timing / rhythm / sudden 共用）

import { h } from '../ui/dom.js';
import { clamp, judgeTier, PERFECT_RATIO } from './util.js';

export function createTrack({ marker = '🎯', target = '🎯', onPress, prompt = '', buttonText = '按下！ (空格)' }) {
  const perfectEl = h('div', { class: 'tr-perfect' });
  const zoneEl = h('div', { class: 'tr-zone' }, perfectEl, h('span', { class: 'tr-target' }, target));
  const markerEl = h('div', { class: 'tr-marker' }, marker);
  const popEl = h('div', { class: 'tr-pop' });
  const bar = h('div', { class: 'tr-bar' }, h('div', { class: 'tr-center' }), zoneEl, markerEl, popEl);
  const btn = h('button', { class: 'btn btn-primary btn-big tr-btn', type: 'button' }, buttonText);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    btn.blur();
    onPress();
  });
  const wrap = h(
    'div',
    { class: 'mg-track' },
    prompt ? h('p', { class: 'mg-prompt' }, prompt) : null,
    bar,
    btn
  );

  let flashTimer = 0;
  let popTimer = 0;
  const state = { w: 10, c: 50, ratio: PERFECT_RATIO };

  return {
    wrap,
    bar,
    zoneEl,
    markerEl,
    btn,
    // 设置判定区：pct 为宽度百分比；opts.center 为中心位置（默认 50）；opts.perfectRatio 为完美区占比
    setZone(pct, opts = {}) {
      const w = Math.max(4, Math.min(80, pct));
      const c = clamp(opts.center ?? 50, 3 + w / 2, 97 - w / 2);
      const ratio = clamp(opts.perfectRatio ?? PERFECT_RATIO, 0, 1);
      zoneEl.style.width = w + '%';
      zoneEl.style.left = c - w / 2 + '%';
      zoneEl.dataset.w = String(w);
      zoneEl.dataset.c = String(c);
      perfectEl.style.width = ratio * 100 + '%';
      state.w = w;
      state.c = c;
      state.ratio = ratio;
    },
    zoneWidth() {
      return state.w;
    },
    zoneCenter() {
      return state.c;
    },
    // 判定当前位置：'perfect' | 'good' | 'miss'
    judge(pos) {
      return judgeTier(pos, { width: state.w, center: state.c, perfectRatio: state.ratio });
    },
    // 是否已经明显离开判定区（用于连击防连点锁的重置）
    outOfZone(pos, margin = 1) {
      return Math.abs(pos - state.c) > state.w / 2 + margin;
    },
    setPos(p) {
      markerEl.style.left = p + '%';
    },
    flash(kind) {
      bar.classList.remove('hit', 'perfect', 'miss');
      // 强制回流以便连续触发动画
      void bar.offsetWidth;
      bar.classList.add(kind);
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => bar.classList.remove('hit', 'perfect', 'miss'), 360);
    },
    pop(text, kind = 'hit') {
      popEl.textContent = text;
      popEl.className = `tr-pop show ${kind}`;
      clearTimeout(popTimer);
      popTimer = setTimeout(() => {
        popEl.className = 'tr-pop';
      }, 720);
    },
    nudge() {
      btn.classList.remove('pressed');
      void btn.offsetWidth;
      btn.classList.add('pressed');
    },
  };
}

// 键盘按下（忽略长按连发）；回车/空格触发
export function bindPress(codes, fn) {
  const handler = (e) => {
    if (e.repeat) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (!codes.includes(e.code)) return;
    e.preventDefault();
    fn(e);
  };
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}

// 按住 / 松手（蓄力引擎用）：长按连发忽略；窗口失焦视为松手，避免卡在蓄力中
export function bindHold(codes, onDown, onUp) {
  let down = false;
  const isCode = (e) => codes.includes(e.code);
  const keydown = (e) => {
    if (e.repeat) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (!isCode(e)) return;
    e.preventDefault();
    if (down) return;
    down = true;
    onDown(e);
  };
  const keyup = (e) => {
    if (!down || !isCode(e)) return;
    down = false;
    onUp(e);
  };
  const blur = () => {
    if (!down) return;
    down = false;
    onUp(null);
  };
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', blur);
  };
}
