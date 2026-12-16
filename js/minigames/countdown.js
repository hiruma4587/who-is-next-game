// 脑力类「数 10s」：不看任何计时，凭感觉默数 10 秒后按下；误差在容错区间内即通关。

import { h } from '../ui/dom.js';
import { clamp } from './util.js';
import { bindPress } from './track.js';

export default function countdown(game, ctx) {
  const cfg = game.cfg || {};
  const tol = (cfg.tolBase ?? 0.12) + (cfg.tolGain ?? 0.9) * clamp(ctx.bonus, 0, 1.25);

  let alive = true;
  let phase = 'idle'; // idle → counting → judged
  let t0 = 0;
  let offKey = () => {};

  const ring = h('div', { class: 'cd-rings' }, h('span', { class: 'cd-ring r1' }), h('span', { class: 'cd-ring r2' }), h('span', { class: 'cd-ring r3' }));
  const face = h('div', { class: 'cd-face' }, '10.0s');
  const orb = h('div', { class: 'cd-orb' }, ring, face);
  const hint = h('div', { class: 'mg-prompt' }, '心里默数 10 秒，觉得刚好到了就按下按钮——期间没有任何计时显示！');
  const btn = h('button', { class: 'btn btn-primary btn-big cd-btn', type: 'button' }, '▶ 开始默数');
  const info = h('div', { class: 'mg-info' }, `允许误差 ±${tol.toFixed(2)} 秒（${(10 - tol).toFixed(2)}s ～ ${(10 + tol).toFixed(2)}s）· 脑力越高，容错区间越宽`);
  const root = h('div', { class: 'mg mg-countdown' }, orb, hint, btn, info);
  ctx.root.append(root);

  function start() {
    phase = 'counting';
    t0 = performance.now();
    root.classList.add('counting');
    face.textContent = '…';
    btn.textContent = '⏱️ 到了！(空格)';
    hint.textContent = '别数错，凭感觉在 10.0 秒那一刻按下！';
    ctx.sfx('click');
  }

  function stop() {
    phase = 'judged';
    const elapsed = (performance.now() - t0) / 1000;
    root.classList.remove('counting');
    root.classList.add('judged');
    face.textContent = elapsed.toFixed(2) + 's';
    btn.disabled = true;
    btn.textContent = Math.abs(elapsed - 10) <= tol ? '✅ 命中区间！' : '❌ 偏了';
    const diff = Math.abs(elapsed - 10);
    if (diff <= tol) {
      root.classList.add('won');
      ctx.sfx('hit');
      setTimeout(() => {
        if (alive) ctx.finish({ success: true, detail: `你按在了 ${elapsed.toFixed(2)} 秒，误差仅 ${diff.toFixed(2)} 秒！` });
      }, 550);
    } else {
      root.classList.add('lost');
      ctx.sfx('miss');
      setTimeout(() => {
        if (alive) {
          ctx.finish({
            success: false,
            detail: `你按在了 ${elapsed.toFixed(2)} 秒（允许 ${(10 - tol).toFixed(2)}～${(10 + tol).toFixed(2)} 秒），${elapsed < 10 ? '快' : '慢'}了 ${diff.toFixed(2)} 秒`,
          });
        }
      }, 700);
    }
  }

  function press() {
    if (!alive) return;
    btn.blur();
    if (phase === 'idle') start();
    else if (phase === 'counting') stop();
  }
  btn.addEventListener('click', press);
  offKey = bindPress(['Space', 'Enter'], press);

  return {
    destroy() {
      alive = false;
      offKey();
    },
  };
}
