// 判定类（准度/综合）：标记在判定条上往返移动，在判定区内按下即命中
// 适用于绝大多数「抓时机」关卡：夹纸片、投乒乓、扔飞镖、钓鱼、唱童话……

import { h } from '../ui/dom.js';
import { createTrack, bindPress } from './track.js';
import { zonePct, missPen, sweepPos } from './util.js';

export default function timing(game, ctx) {
  const cfg = game.cfg || {};
  const rounds = cfg.rounds || 1;
  const missLimit = cfg.missLimit ?? null;
  const cycle = cfg.cycle || 1.1;
  const zone = zonePct(cfg.baseZone ?? 9, cfg.zoneGain ?? 15, ctx.bonus);

  let alive = true;
  let raf = 0;
  let hits = 0;
  let misses = 0;
  let locked = false;
  let phase0 = ctx.rng();
  let t0 = performance.now();
  let settleTimer = 0;

  const pips = h('div', { class: 'mg-pips' });
  const info = h('div', { class: 'mg-info' });
  const track = createTrack({
    marker: cfg.marker || '🎯',
    target: cfg.target || '🎯',
    prompt: cfg.prompt || '',
    onPress: press,
  });
  track.setZone(zone);

  const root = h('div', { class: 'mg mg-timing' }, rounds > 1 ? pips : null, track.wrap, info);
  ctx.root.append(root);
  renderInfo();

  function renderInfo() {
    if (rounds > 1) {
      pips.innerHTML = '';
      for (let i = 0; i < rounds; i++) {
        pips.append(h('span', { class: 'pip' + (i < hits ? ' on' : '') }, '★'));
      }
    }
    let text = rounds > 1 ? `${cfg.roundLabel || '命中'} ${hits} / ${rounds}` : '在判定区内按下！';
    if (missLimit != null) text += ` · 失手 ${misses} / ${missLimit}`;
    text += ` · 单次失手罚时 ${missPen(game)} 分钟`;
    info.textContent = text;
  }

  function frame(now) {
    if (!alive) return;
    if (!locked) track.setPos(sweepPos(now, t0, cycle, phase0));
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const offKey = bindPress(['Space', 'Enter'], press);

  function press() {
    if (!alive || locked) return;
    track.nudge();
    const pos = sweepPos(performance.now(), t0, cycle, phase0);
    track.setPos(pos);
    const w = Number(track.zoneEl.dataset.w);
    const hit = Math.abs(pos - 50) <= w / 2 + 0.01;
    if (hit) {
      hits++;
      track.flash('hit');
      ctx.sfx('hit');
      locked = true;
      renderInfo();
      if (hits >= rounds) {
        root.classList.add('won');
        settleTimer = setTimeout(() => {
          if (alive) ctx.finish({ success: true });
        }, 280);
      } else {
        settleTimer = setTimeout(() => {
          if (!alive) return;
          locked = false;
          phase0 = ctx.rng();
          t0 = performance.now();
        }, 380);
      }
    } else {
      misses++;
      track.flash('miss');
      ctx.sfx('miss');
      ctx.addPenalty(missPen(game));
      renderInfo();
      if (missLimit != null && misses > missLimit) {
        locked = true;
        settleTimer = setTimeout(() => {
          if (alive) ctx.finish({ success: false, detail: `失手 ${misses} 次，机会用完了` });
        }, 420);
      }
    }
  }

  return {
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(settleTimer);
      offKey();
    },
  };
}
