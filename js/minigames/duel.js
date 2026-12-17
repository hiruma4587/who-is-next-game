// 对抗类：拔河（狂按发力把红绳拉过中线）与第二天加赛「秒杀版·扔水瓶」（组内两人各一次机会，都立住才通过）

import { h } from '../ui/dom.js';
import { createTrack, bindPress } from './track.js';
import { clamp, zonePct, sweepPos } from './util.js';

// ───────────── 拔河 ─────────────
export function tug(game, ctx) {
  const cfg = game.cfg || {};
  const duration = cfg.duration || 9;
  const gain = (cfg.gainBase ?? 0.026) + (cfg.gainBonus ?? 0.022) * clamp(ctx.bonus, 0, 1.25);
  const oppRate = (cfg.oppBase ?? 0.09) + (cfg.oppBonus ?? 0.08) * clamp(ctx.oppBonus ?? 0, 0, 1.25);

  let alive = true;
  let raf = 0;
  let p = 0; // -1 对手胜 ↔ +1 我方胜
  let t = 0;
  let last = performance.now();
  let ended = false;
  let settle = 0;

  const oppName = ctx.oppName || '对手';
  const knot = h('div', { class: 'tug-knot' }, '🔴');
  const bar = h('div', { class: 'tug-bar' }, h('div', { class: 'tug-center' }), knot);
  const timeFill = h('div', { class: 'meter-fill' });
  const timerEl = h('span', { class: 'tug-timer' }, `${duration.toFixed(1)}s`);
  const btn = h('button', { class: 'btn btn-primary btn-big tug-btn', type: 'button' }, '💪 发力！(空格)');
  const sideOpp = h('div', { class: 'tug-side tug-opp' }, h('span', { class: 'tug-who' }, oppName), h('span', { class: 'tug-tag' }, `对手拉力 ×${(oppRate / (cfg.oppBase ?? 0.09)).toFixed(2)}`));
  const sideMe = h('div', { class: 'tug-side tug-me' }, h('span', { class: 'tug-who' }, '你'), h('span', { class: 'tug-tag' }, `单次发力 ×${(gain / (cfg.gainBase ?? 0.026)).toFixed(2)}`));
  const msg = h('div', { class: 'mg-msg' }, `${duration} 秒内狂按「发力」，把红绳拉过中线！`);
  const info = h('div', { class: 'mg-info' }, `输的一方罚时 +30 分钟 · 对手也在拼命往后拉…`);
  const root = h('div', { class: 'mg mg-tug' }, h('div', { class: 'tug-row' }, sideOpp, bar, sideMe), h('div', { class: 'meter' }, timeFill), h('div', { class: 'tug-timeline' }, timerEl, h('span', {}, '剩余时间')), btn, msg, info);
  ctx.root.append(root);

  function setKnot() {
    knot.style.left = 50 + p * 46 + '%';
    knot.style.setProperty('--tilt', p * 14 + 'deg');
  }
  setKnot();

  function finish(win) {
    if (ended || !alive) return;
    ended = true;
    root.classList.add(win ? 'won' : 'lost');
    msg.textContent = win ? '🎉 拉过来了！你赢下了拔河！' : '😵 被对手拉过去了…';
    ctx.sfx(win ? 'hit' : 'miss');
    settle = setTimeout(() => {
      if (alive) ctx.finish({ success: win, detail: win ? '拔河获胜' : '拔河失利' });
    }, 520);
  }

  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!ended) {
      t += dt;
      p -= oppRate * dt;
      p = clamp(p, -1, 1);
      setKnot();
      const left = Math.max(0, duration - t);
      timeFill.style.width = (left / duration) * 100 + '%';
      timerEl.textContent = left.toFixed(1) + 's';
      if (p >= 1) finish(true);
      else if (p <= -1) finish(false);
      else if (t >= duration) finish(p > 0);
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function press() {
    if (!alive || ended) return;
    p = clamp(p + gain, -1, 1);
    setKnot();
    ctx.sfx('click', { pitch: 0.8 + Math.random() * 0.3 });
    btn.classList.remove('pressed');
    void btn.offsetWidth;
    btn.classList.add('pressed');
    root.classList.remove('tug-bump');
    void root.offsetWidth;
    root.classList.add('tug-bump');
  }
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    btn.blur();
    press();
  });
  const offKey = bindPress(['Space', 'Enter'], press);

  return {
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      offKey();
    },
  };
}

// ───────────── 秒杀版·扔水瓶 ─────────────
// 玩家亲手扔第一投；若传入 ctx.teammateChance，队友那一投按该成功率自动模拟（双人关规则）
export function sudden(game, ctx) {
  const cfg = game.cfg || {};
  const cycle = cfg.cycle || 1.0;
  const zone = zonePct(cfg.baseZone ?? 7, cfg.zoneGain ?? 16, ctx.bonus);
  const members = ctx.memberNames && ctx.memberNames.length === 2 ? ctx.memberNames : ['队员 1', '队员 2'];
  const autoMate = typeof ctx.teammateChance === 'number';
  const mateChance = clamp(ctx.teammateChance ?? 0, 0, 1);

  let alive = true;
  let raf = 0;
  let round = 0;
  let locked = false;
  let phase0 = ctx.rng();
  let t0 = performance.now();
  let settle = 0;

  const pips = h('div', { class: 'mg-pips' });
  const info = h('div', { class: 'mg-info' });
  const track = createTrack({
    marker: cfg.marker || '🍶',
    target: cfg.target || '✨',
    prompt: cfg.prompt || '一球定生死！',
    buttonText: '松手！(空格)',
    onPress: press,
  });
  track.setZone(zone);
  const root = h('div', { class: 'mg mg-sudden' }, pips, track.wrap, info);
  ctx.root.append(root);

  function render() {
    pips.innerHTML = '';
    members.forEach((name, i) => {
      const icon = i < round ? '✅' : autoMate && i === 1 && round === 1 ? '⏳' : '🍶';
      pips.append(h('span', { class: 'pip' + (i < round ? ' on' : i === round ? ' cur' : '') }, `${icon} ${name}`));
    });
    info.textContent = autoMate
      ? `你（${members[0]}）亲手扔一投；队友 ${members[1]} 自动出手，成功率 ${Math.round(mateChance * 100)}%（按队友属性模拟）· 两人都立住才通过`
      : `组内两人都立住才通过 · 每人只有一次机会 · 判定区宽度 ${zone.toFixed(0)}%`;
  }
  render();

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
    if (Math.abs(pos - 50) <= w / 2 + 0.01) {
      round++;
      track.flash('hit');
      ctx.sfx('hit');
      locked = true;
      render();
      if (round >= members.length) {
        root.classList.add('won');
        settle = setTimeout(() => {
          if (alive) ctx.finish({ success: true, detail: `${members.join('、')} 都立住了！小组通过` });
        }, 400);
      } else if (autoMate && round === members.length - 1) {
        // 队友一投：按成功率自动判定
        settle = setTimeout(() => {
          if (!alive) return;
          if (ctx.rng() < mateChance) {
            round = members.length;
            track.flash('hit');
            ctx.sfx('hit');
            render();
            root.classList.add('won');
            settle = setTimeout(() => {
              if (alive) ctx.finish({ success: true, detail: `${members.join('、')} 都立住了！小组通过` });
            }, 400);
          } else {
            track.flash('miss');
            ctx.sfx('miss');
            root.classList.add('lost');
            settle = setTimeout(() => {
              if (alive) ctx.finish({ success: false, detail: `${members[1]} 没立住… 小组未通过` });
            }, 550);
          }
        }, 850);
      } else {
        settle = setTimeout(() => {
          if (!alive) return;
          locked = false;
          phase0 = ctx.rng();
          t0 = performance.now();
        }, 520);
      }
    } else {
      locked = true;
      track.flash('miss');
      ctx.sfx('miss');
      root.classList.add('lost');
      const who = members[round];
      settle = setTimeout(() => {
        if (alive) ctx.finish({ success: false, detail: `${who} 没立住… 小组未通过` });
      }, 550);
    }
  }

  return {
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      offKey();
    },
  };
}
