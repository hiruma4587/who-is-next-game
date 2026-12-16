// 判定条：移动标记 + 居中判定区 + 按下按钮 + 键盘监听（timing / rhythm / sudden 共用）

import { h } from '../ui/dom.js';

export function createTrack({ marker = '🎯', target = '🎯', onPress, prompt = '', buttonText = '按下！ (空格)' }) {
  const markerEl = h('div', { class: 'tr-marker' }, marker);
  const zoneEl = h('div', { class: 'tr-zone' }, h('span', { class: 'tr-target' }, target));
  const bar = h('div', { class: 'tr-bar' }, h('div', { class: 'tr-center' }), zoneEl, markerEl);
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
  return {
    wrap,
    bar,
    zoneEl,
    markerEl,
    btn,
    setZone(pct) {
      const w = Math.max(4, Math.min(80, pct));
      zoneEl.style.width = w + '%';
      zoneEl.style.left = 50 - w / 2 + '%';
      zoneEl.dataset.w = String(w);
    },
    setPos(p) {
      markerEl.style.left = p + '%';
    },
    flash(kind) {
      bar.classList.remove('hit', 'miss');
      // 强制回流以便连续触发动画
      void bar.offsetWidth;
      bar.classList.add(kind);
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => bar.classList.remove('hit', 'miss'), 320);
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
