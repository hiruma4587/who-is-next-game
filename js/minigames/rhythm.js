// 节奏连击类：连续命中 N 次不能断（呼啦圈、十连投、十连颠、踢毽子、扔水瓶、打水漂……）

import { h } from '../ui/dom.js';
import { createTrack, bindPress } from './track.js';
import { zonePct, sweepPos } from './util.js';

export default function rhythm(game, ctx) {
  const cfg = game.cfg || {};
  const need = cfg.hits || 10;
  const cycle = cfg.cycle || 1.0;
  const zone = zonePct(cfg.baseZone ?? 12, cfg.zoneGain ?? 15, ctx.bonus);

  let alive = true;
  let raf = 0;
  let streak = 0;
  let locked = false;
  let zoneLocked = false;
  let phase0 = ctx.rng();
  let t0 = performance.now();
  let settleTimer = 0;

  const pips = h('div', { class: 'mg-pips' });
  const info = h('div', { class: 'mg-info' });
  const track = createTrack({
    marker: cfg.marker || '🏀',
    target: cfg.target || '🥅',
    prompt: cfg.prompt || '',
    buttonText: '出手！ (空格)',
    onPress: press,
  });
  track.setZone(zone);
  const mgRoot = h('div', { class: 'mg mg-rhythm' }, pips, track.wrap, info);
  ctx.root.append(mgRoot);

  function renderInfo() {
    pips.innerHTML = '';
    const shown = Math.min(need, 20);
    const per = need / shown;
    for (let i = 0; i < shown; i++) {
      const on = streak >= Math.ceil((i + 1) * per - 0.001);
      pips.append(h('span', { class: 'pip dot' + (on ? ' on' : '') }));
    }
    info.textContent = `连击 ${streak} / ${need} · 断了从头再来（失手罚时 1 分钟）`;
  }
  renderInfo();

  function curCycle() {
    // 连击越高节奏略微加快，制造紧张感
    return cycle * (1 - Math.min(0.22, streak * 0.018));
  }

  function frame(now) {
    if (!alive) return;
    if (!locked) {
      const pos = sweepPos(now, t0, curCycle(), phase0);
      if (zoneLocked && Math.abs(pos - 50) > Number(track.zoneEl.dataset.w) / 2 + 1) zoneLocked = false;
      track.setPos(pos);
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const offKey = bindPress(['Space', 'Enter'], press);

  function press() {
    if (!alive || locked) return;
    track.nudge();
    const pos = sweepPos(performance.now(), t0, curCycle(), phase0);
    track.setPos(pos);
    const w = Number(track.zoneEl.dataset.w);
    if (Math.abs(pos - 50) <= w / 2 + 0.01) {
      // 同一次经过判定区只算一击，防止原地连点空格刷连击
      if (zoneLocked) return;
      zoneLocked = true;
      streak++;
      track.flash('hit');
      ctx.sfx('hit', { streak });
      renderInfo();
      if (streak >= need) {
        locked = true;
        mgRoot.classList.add('won');
        settleTimer = setTimeout(() => {
          if (alive) ctx.finish({ success: true, detail: `连续 ${need} 次一气呵成！` });
        }, 300);
      }
    } else {
      zoneLocked = false;
      track.flash('miss');
      ctx.sfx('miss');
      streak = 0;
      ctx.addPenalty(1);
      renderInfo();
      // 失手后重新起拍
      phase0 = ctx.rng();
      t0 = performance.now();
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
