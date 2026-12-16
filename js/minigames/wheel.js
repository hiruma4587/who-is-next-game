// 运气/准度类「转到你」：旋转面的箭头停在上方纸片区（金色弧段）内即成功，组内 2 人各一次。

import { h } from '../ui/dom.js';
import { zonePct, missPen } from './util.js';
import { bindPress } from './track.js';

const NS = 'http://www.w3.org/2000/svg';
const R = 118;
const C = 2 * Math.PI * R;

export default function wheel(game, ctx) {
  const cfg = game.cfg || {};
  const rounds = cfg.rounds || 2;
  const cycle = cfg.cycle || 1.25;
  const zoneW = Math.min(64, zonePct(cfg.baseZone ?? 14, cfg.zoneGain ?? 26, ctx.bonus));
  const arcLen = (C * zoneW) / 100;

  let alive = true;
  let raf = 0;
  let done = 0;
  let locked = false;
  let phase0 = ctx.rng();
  let t0 = performance.now();
  let settleTimer = 0;

  // ── SVG 转盘 ──
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 300 300');
  svg.setAttribute('class', 'wheel-svg');
  svg.innerHTML = `
    <defs>
      <radialGradient id="wheelBg" cx="50%" cy="45%" r="65%">
        <stop offset="0%" stop-color="#312e81"/>
        <stop offset="100%" stop-color="#120c2e"/>
      </radialGradient>
    </defs>
    <circle cx="150" cy="150" r="140" fill="url(#wheelBg)" stroke="#ffd93d" stroke-width="9"/>
    <g stroke="rgba(255,255,255,.14)" stroke-width="2">
      ${Array.from({ length: 24 }, (_, i) => {
        const a = ((i * 15) * Math.PI) / 180;
        return `<line x1="${150 + 22 * Math.sin(a)}" y1="${150 - 22 * Math.cos(a)}" x2="${150 + 132 * Math.sin(a)}" y2="${150 - 132 * Math.cos(a)}"/>`;
      }).join('')}
    </g>
    <g>${Array.from({ length: 12 }, (_, i) => {
      const a = ((i * 30) * Math.PI) / 180;
      return `<text x="${150 + 86 * Math.sin(a)}" y="${150 - 86 * Math.cos(a) + 6}" text-anchor="middle" font-size="18" fill="rgba(255,255,255,.35)">${['✨', '🍀', '⭐', '💫'][i % 4]}</text>`;
    }).join('')}</g>
    <circle cx="150" cy="150" r="${R}" fill="none" stroke="#ffd93d" stroke-width="26" stroke-opacity=".92"
      stroke-dasharray="${arcLen} ${C - arcLen}" transform="rotate(${-90 - zoneW / 2} 150 150)" class="wheel-zone-arc"/>
    <circle cx="150" cy="150" r="${R}" fill="none" stroke="#fff" stroke-width="26" stroke-opacity=".0" class="wheel-flash"/>
    <g class="wheel-pointer" transform="rotate(0 150 150)">
      <line x1="150" y1="150" x2="150" y2="30" stroke="#ff5da2" stroke-width="9" stroke-linecap="round"/>
      <circle cx="150" cy="26" r="13" fill="#ff5da2" stroke="#fff" stroke-width="3"/>
    </g>
    <circle cx="150" cy="150" r="24" fill="#ffd93d" stroke="#fff" stroke-width="4"/>
    <text x="150" y="158" text-anchor="middle" font-size="22">🔄</text>
  `;
  const pointer = svg.querySelector('.wheel-pointer');
  const flashCircle = svg.querySelector('.wheel-flash');

  const pips = h('div', { class: 'mg-pips' });
  const info = h('div', { class: 'mg-info' });
  const btn = h('button', { class: 'btn btn-primary btn-big', type: 'button' }, '停！(空格)');
  const stage = h('div', { class: 'wheel-stage' }, svg);
  const root = h('div', { class: 'mg mg-wheel' }, pips, stage, btn, info);
  ctx.root.append(root);

  function render() {
    pips.innerHTML = '';
    for (let i = 0; i < rounds; i++) pips.append(h('span', { class: 'pip' + (i < done ? ' on' : '') }, '🎯'));
    info.textContent = `纸片区宽度 ${zoneW.toFixed(0)}°（占整圈 ${zoneW.toFixed(0)}%）· 第 ${Math.min(done + 1, rounds)} / ${rounds} 人 · 失手罚时 ${missPen(game)} 分钟`;
  }
  render();

  function curPhase(now) {
    return (now - t0) / 1000 / cycle + phase0;
  }
  function angleAt(now) {
    const ph = curPhase(now);
    return (ph - Math.floor(ph)) * 360;
  }
  function frame(now) {
    if (!alive) return;
    if (!locked) pointer.setAttribute('transform', `rotate(${angleAt(now).toFixed(2)} 150 150)`);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function flash(kind) {
    const color = kind === 'hit' ? '#ffd93d' : '#ef4444';
    flashCircle.setAttribute('stroke', color);
    flashCircle.setAttribute('stroke-opacity', '.85');
    setTimeout(() => {
      if (alive) flashCircle.setAttribute('stroke-opacity', '0');
    }, 260);
  }

  function press() {
    if (!alive || locked) return;
    btn.blur();
    const a = angleAt(performance.now());
    pointer.setAttribute('transform', `rotate(${a.toFixed(2)} 150 150)`);
    const dist = Math.min(a, 360 - a);
    if (dist <= zoneW / 2 + 0.01) {
      done++;
      flash('hit');
      ctx.sfx('hit');
      locked = true;
      render();
      if (done >= rounds) {
        root.classList.add('won');
        settleTimer = setTimeout(() => {
          if (alive) ctx.finish({ success: true, detail: `箭头停在 ${a.toFixed(0)}°，正中纸片区！` });
        }, 300);
      } else {
        settleTimer = setTimeout(() => {
          if (!alive) return;
          locked = false;
          phase0 = ctx.rng();
          t0 = performance.now();
        }, 450);
      }
    } else {
      flash('miss');
      ctx.sfx('miss');
      ctx.addPenalty(missPen(game));
      phase0 = ctx.rng();
      t0 = performance.now();
    }
  }
  btn.addEventListener('click', press);
  const offKey = bindPress(['Space', 'Enter'], press);

  return {
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(settleTimer);
      offKey();
    },
  };
}
