// 节奏连击类（失败机制：连击清零型 / streak）：连续命中 N 次不能断（呼啦圈、十连投、十连颠、踢毽子、扔水瓶……）
// 判定分档：判定区中心为「完美区」（perfect），外圈为「普通区」（good）；完美判定在通关时可回补倒计时。

import { h } from '../ui/dom.js';
import { createTrack, bindPress } from './track.js';
import { zonePct, sweepPos } from './util.js';

export default function rhythm(game, ctx) {
  const cfg = game.cfg || {};
  const need = cfg.hits || 10;
  const cycle = cfg.cycle || 1.0;
  // 交替接力（踢毽子）：每一次出手按当前出手者（你 / 队友）的加成决定判定区宽度
  const relay = !!(game.duoRelay && ctx.relay);
  const relayBonuses = relay ? ctx.relay.bonuses : null;
  const relayNames = relay ? ctx.relay.names : null;
  const zoneFor = (idx) => zonePct(cfg.baseZone ?? 12, cfg.zoneGain ?? 15, relay ? relayBonuses[idx % 2] : ctx.bonus);
  const zone = zoneFor(0);
  const missCost = cfg.missPenalty ?? 1;

  let alive = true;
  let raf = 0;
  let streak = 0;
  let perfects = 0;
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
    const perfectText = perfects > 0 ? ` · ✨ 完美 ${perfects}` : '';
    if (relay) {
      info.textContent = `连击 ${streak} / ${need} · ${Math.min(streak + 1, need)} / ${need} 这一下由 ${relayNames[streak % 2]} 出手${perfectText} · 断了从头再来（失手罚时 ${missCost} 分钟）`;
    } else {
      info.textContent = `连击 ${streak} / ${need}${perfectText} · 断了从头再来（失手罚时 ${missCost} 分钟）`;
    }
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
      if (zoneLocked && track.outOfZone(pos, 1)) zoneLocked = false;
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
    const tier = track.judge(pos);
    if (tier !== 'miss') {
      // 同一次经过判定区只算一击，防止原地连点空格刷连击
      if (zoneLocked) return;
      zoneLocked = true;
      streak++;
      if (tier === 'perfect') perfects++;
      if (relay) track.setZone(zoneFor(streak)); // 下一下换另一名队友出手，判定区按 TA 的属性
      track.flash(tier);
      track.pop(tier === 'perfect' ? '✨ 完美！' : '👍 命中', tier);
      ctx.sfx('hit', { streak });
      renderInfo();
      if (streak >= need) {
        locked = true;
        mgRoot.classList.add('won');
        settleTimer = setTimeout(() => {
          if (alive) {
            ctx.finish({
              success: true,
              perfects,
              total: need,
              detail: relay
                ? `${relayNames[0]} 与 ${relayNames[1]} 交替接力 ${need} 次全部成功！`
                : `连续 ${need} 次一气呵成！`,
            });
          }
        }, 300);
      }
    } else {
      zoneLocked = false;
      track.flash('miss');
      ctx.sfx('miss');
      streak = 0;
      if (relay) track.setZone(zoneFor(0));
      ctx.addPenalty(missCost);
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
