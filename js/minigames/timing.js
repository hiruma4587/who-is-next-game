// 判定类（准度/综合）：标记在判定条上往返移动，在判定区内按下即命中
// 判定分档：判定区中心是「完美区」（perfect），外圈是「普通区」（good），只影响通关时的完美回补（见 perfectRefund）。
// 三种失败机制由 cfg.failMode 决定：
//   single（默认）：失手只扣单次罚时，可以一直重试直到通关 / 倒计时耗尽
//   quota ：资源配额型——cfg.tries 次机会内需命中 cfg.rounds 次，机会用完才整关失败（如扔飞镖 6 镖内中 2）
//   drift ：状态累积型——每次失手让下一次更难（判定区变窄、中心随机偏移、摆动加快），累计 cfg.maxMiss 次才整关失败

import { h } from '../ui/dom.js';
import { createTrack, bindPress } from './track.js';
import { clamp, zonePct, missPen, sweepPos, driftZone, driftCycle, quotaLeft, quotaFailed } from './util.js';

export default function timing(game, ctx) {
  const cfg = game.cfg || {};
  const rounds = cfg.rounds || 1;
  const failMode = cfg.failMode || 'single';
  const tries = failMode === 'quota' ? (cfg.tries ?? rounds + 4) : null;
  const maxMiss = failMode === 'drift' ? (cfg.maxMiss ?? 5) : null;
  const baseCycle = cfg.cycle || 1.1;
  const baseZone = cfg.baseZone ?? 9;
  const zoneGain = cfg.zoneGain ?? 15;
  const shrink = cfg.driftShrink ?? 0.86;
  const maxShift = cfg.driftShift ?? 16;
  const driftSpeed = cfg.driftSpeed ?? 0.05;

  let alive = true;
  let raf = 0;
  let hits = 0;
  let misses = 0;
  let perfects = 0;
  let locked = false;
  let driftShift = 0; // 判定区中心偏移（仅 drift 模式）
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

  const root = h('div', { class: 'mg mg-timing' }, rounds > 1 ? pips : null, track.wrap, info);
  ctx.root.append(root);

  function curZoneWidth() {
    const w = zonePct(baseZone, zoneGain, ctx.bonus);
    return failMode === 'drift' ? driftZone(w, misses, shrink, 4) : w;
  }
  function curCycle() {
    return failMode === 'drift' ? driftCycle(baseCycle, misses, driftSpeed) : baseCycle;
  }
  function syncZone() {
    const w = curZoneWidth();
    const center = clamp(50 + driftShift, 3 + w / 2, 97 - w / 2);
    track.setZone(w, { center });
  }
  syncZone();

  function renderInfo() {
    if (rounds > 1) {
      pips.innerHTML = '';
      for (let i = 0; i < rounds; i++) {
        pips.append(h('span', { class: 'pip' + (i < hits ? ' on' : '') }, '★'));
      }
    }
    const head = rounds > 1 ? `${cfg.roundLabel || '命中'} ${hits} / ${rounds} · ` : '';
    let text;
    if (failMode === 'quota') {
      text = `${head}剩余机会 ${quotaLeft({ hits, misses, tries })} / ${tries} · 机会用完才失败，失手照扣 ${missPen(game)} 分钟`;
    } else if (failMode === 'drift') {
      text = `${head}${cfg.driftHint || '每次失手都会让下一次更难'} · 已失手 ${misses} / ${maxMiss} 次 · 判定区 ${curZoneWidth().toFixed(0)}% · 失手罚时 ${missPen(game)} 分钟`;
    } else {
      text = `${head}在判定区内按下（金色完美区更佳）· 完美判定可回补倒计时 · 失手罚时 ${missPen(game)} 分钟`;
    }
    info.textContent = text;
  }
  renderInfo();

  function frame(now) {
    if (!alive) return;
    if (!locked) track.setPos(sweepPos(now, t0, curCycle(), phase0));
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const offKey = bindPress(['Space', 'Enter'], press);

  function press() {
    if (!alive || locked) return;
    track.nudge();
    const pos = sweepPos(performance.now(), t0, curCycle(), phase0);
    track.setPos(pos);
    const tier = track.judge(pos);
    if (tier !== 'miss') {
      hits++;
      if (tier === 'perfect') perfects++;
      track.flash(tier);
      track.pop(tier === 'perfect' ? '✨ 完美！' : '👍 命中', tier);
      ctx.sfx('hit', { streak: hits });
      locked = true;
      renderInfo();
      if (hits >= rounds) {
        root.classList.add('won');
        settleTimer = setTimeout(() => {
          if (alive) {
            ctx.finish({
              success: true,
              perfects,
              total: hits,
              detail: perfects ? `✨ 完美判定 ${perfects}/${hits}` : '',
            });
          }
        }, 300);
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
      if (failMode === 'drift') {
        // 状态累积：每失手一次，判定区中心随机偏移（累积、有上限），宽度与速度由 misses 计算
        driftShift = clamp(driftShift + (ctx.rng() * 2 - 1) * maxShift, -maxShift, maxShift);
        phase0 = ctx.rng();
        t0 = performance.now();
      }
      syncZone();
      renderInfo();
      if (failMode === 'quota' && quotaFailed({ hits, misses, rounds, tries })) {
        locked = true;
        settleTimer = setTimeout(() => {
          if (alive) ctx.finish({ success: false, detail: `${tries} 次机会用完了，只命中 ${hits} 次` });
        }, 440);
      } else if (failMode === 'drift' && misses >= maxMiss) {
        locked = true;
        settleTimer = setTimeout(() => {
          if (alive) ctx.finish({ success: false, detail: `连续失手 ${misses} 次，状态彻底崩了` });
        }, 440);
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
