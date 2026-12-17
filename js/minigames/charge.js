// 蓄力释放类（准度/综合）：按住空格（或按钮）蓄力，松手锁定力度——覆盖桌球、掷壶、停在这、高空投篮、吹杯子等
// 双参数变体 charge2：先按一下锁定角度（指针往返），再按住蓄力、松手锁定力度（纸飞机、打水漂）
// 判定同样分档：命中区中心为「完美区」，外圈为「普通区」；失手扣单次罚时，配置 cfg.tries 时机会用完即整关失败。

import { h } from '../ui/dom.js';
import { clamp, judgeTier, PERFECT_RATIO, zonePct, missPen, pingPong } from './util.js';
import { bindHold } from './track.js';

// 蓄力/刻度条组件：0–100 的横向条，判定区居中偏移可配置，内含完美区
function createGauge({ marker = '🎯', target = '🎯', fill = true } = {}) {
  const perfectEl = h('div', { class: 'ch-perfect' });
  const zoneEl = h('div', { class: 'ch-zone' }, perfectEl, h('span', { class: 'ch-target' }, target));
  const fillEl = fill ? h('div', { class: 'ch-fill' }) : null;
  const needleEl = h('div', { class: 'ch-needle' }, marker);
  const popEl = h('div', { class: 'ch-pop' });
  const el = h('div', { class: 'ch-gauge' }, fillEl, zoneEl, needleEl, popEl);
  const state = { w: 10, c: 50, ratio: PERFECT_RATIO };
  let flashTimer = 0;
  let popTimer = 0;

  return {
    el,
    zoneEl,
    setZone(w, center = 50, perfectRatio = PERFECT_RATIO) {
      const width = Math.max(4, Math.min(80, w));
      const c = clamp(center, 3 + width / 2, 97 - width / 2);
      const ratio = clamp(perfectRatio, 0, 1);
      zoneEl.style.width = width + '%';
      zoneEl.style.left = c - width / 2 + '%';
      zoneEl.dataset.w = String(width);
      zoneEl.dataset.c = String(c);
      perfectEl.style.width = ratio * 100 + '%';
      state.w = width;
      state.c = c;
      state.ratio = ratio;
    },
    setPos(p) {
      const v = clamp(p, 0, 100);
      needleEl.style.left = v + '%';
      if (fillEl) fillEl.style.width = v + '%';
    },
    judge(pos) {
      return judgeTier(pos, { width: state.w, center: state.c, perfectRatio: state.ratio });
    },
    mark(kind) {
      el.classList.remove('hit', 'perfect', 'miss');
      void el.offsetWidth;
      el.classList.add(kind);
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => el.classList.remove('hit', 'perfect', 'miss'), 380);
    },
    pop(text, kind = 'good') {
      popEl.textContent = text;
      popEl.className = `ch-pop show ${kind}`;
      clearTimeout(popTimer);
      popTimer = setTimeout(() => {
        popEl.className = 'ch-pop';
      }, 760);
    },
    destroy() {
      clearTimeout(flashTimer);
      clearTimeout(popTimer);
    },
  };
}

// ───────────── 单参数：按住蓄力 → 松手定格力度 ─────────────
export default function charge(game, ctx) {
  const cfg = game.cfg || {};
  const rounds = cfg.rounds || 1;
  const tries = cfg.tries != null ? cfg.tries : null;
  const chargeCycle = cfg.chargeCycle || cfg.chargeTime || 1.3;
  const zone = zonePct(cfg.baseZone ?? 10, cfg.zoneGain ?? 16, ctx.bonus);
  const unit = cfg.unit || '力度';
  const releaseVerb = cfg.releaseVerb || '松手';

  let alive = true;
  let raf = 0;
  let hits = 0;
  let misses = 0;
  let perfects = 0;
  let charging = false;
  let locked = false;
  let chargeT0 = 0;
  let settle = 0;
  let center = 50;

  const pips = h('div', { class: 'mg-pips' });
  const info = h('div', { class: 'mg-info' });
  const gauge = createGauge({ marker: cfg.marker || '🎯', target: cfg.target || '🎯' });
  const promptEl = cfg.prompt ? h('p', { class: 'mg-prompt' }, cfg.prompt) : null;
  const btn = h('button', { class: 'btn btn-primary btn-big ch-btn', type: 'button' }, `🔋 按住蓄力，${releaseVerb}（空格）`);
  const root = h('div', { class: 'mg mg-charge' }, pips, promptEl, gauge.el, btn, info);
  ctx.root.append(root);

  function pickCenter() {
    return cfg.targetPos != null ? cfg.targetPos : 32 + ctx.rng() * 36;
  }
  function syncZone() {
    gauge.setZone(zone, center);
  }
  function curPower(now) {
    return pingPong((now - chargeT0) / 1000 / chargeCycle) * 100;
  }

  function render() {
    pips.innerHTML = '';
    if (rounds > 1) {
      for (let i = 0; i < rounds; i++) pips.append(h('span', { class: 'pip' + (i < hits ? ' on' : '') }, '🔋'));
    }
    let text = `按住空格 / 按钮蓄力，${releaseVerb}锁定${unit} · 命中区宽度 ${zone.toFixed(0)}%（金色完美区更佳）`;
    if (rounds > 1) text = `${cfg.roundLabel || '命中'} ${hits} / ${rounds} · ` + text;
    if (tries != null) text += ` · 剩余机会 ${Math.max(0, tries - hits - misses)} / ${tries}`;
    text += ` · 失手罚时 ${missPen(game)} 分钟`;
    info.textContent = text;
  }

  center = pickCenter();
  syncZone();
  gauge.setPos(0);
  render();

  function frame(now) {
    if (!alive) return;
    if (charging && !locked) gauge.setPos(curPower(now));
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function startCharge() {
    if (!alive || locked || charging) return;
    charging = true;
    chargeT0 = performance.now();
    btn.classList.add('pressed');
    root.classList.add('charging');
    ctx.sfx('click', { pitch: 0.9 });
  }

  function release() {
    if (!alive || locked || !charging) return;
    charging = false;
    btn.classList.remove('pressed');
    root.classList.remove('charging');
    const pos = curPower(performance.now());
    gauge.setPos(pos);
    judge(pos);
  }

  function judge(pos) {
    const tier = gauge.judge(pos);
    if (tier !== 'miss') {
      hits++;
      if (tier === 'perfect') perfects++;
      locked = true;
      gauge.mark(tier);
      gauge.pop(tier === 'perfect' ? '✨ 完美！' : '👍 命中', tier);
      ctx.sfx('hit');
      render();
      if (hits >= rounds) {
        root.classList.add('won');
        settle = setTimeout(() => {
          if (alive) {
            ctx.finish({
              success: true,
              perfects,
              total: hits,
              detail: `${unit} ${pos.toFixed(0)}% ${tier === 'perfect' ? '完美命中' : '命中'}`,
            });
          }
        }, 340);
      } else {
        settle = setTimeout(() => {
          if (!alive) return;
          locked = false;
          center = pickCenter();
          syncZone();
          gauge.setPos(0);
          render();
        }, 500);
      }
    } else {
      misses++;
      gauge.mark('miss');
      ctx.sfx('miss');
      ctx.addPenalty(missPen(game));
      render();
      if (tries != null && hits + misses >= tries && hits < rounds) {
        locked = true;
        settle = setTimeout(() => {
          if (alive) ctx.finish({ success: false, detail: `${tries} 次机会用完了，${unit}始终没对上` });
        }, 460);
      } else {
        settle = setTimeout(() => {
          if (!alive) return;
          gauge.setPos(0);
        }, 380);
      }
    }
  }

  // 键盘：按住开始蓄力、松手结算；按钮：pointerdown 开始、pointerup 结算（松到按钮外也能结算）
  const offKey = bindHold(['Space', 'Enter'], startCharge, release);
  const onPointerDown = (e) => {
    e.preventDefault();
    startCharge();
  };
  const onPointerUp = () => release();
  btn.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  return {
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      offKey();
      btn.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      gauge.destroy();
    },
  };
}

// ───────────── 双参数：① 按一下锁定角度 → ② 按住蓄力、松手锁定力度 ─────────────
export function charge2(game, ctx) {
  const cfg = game.cfg || {};
  const tries = cfg.tries != null ? cfg.tries : null;
  const angleCycle = cfg.angleCycle || 1.1;
  const angleZone = zonePct(cfg.angleBaseZone ?? 20, cfg.angleZoneGain ?? 18, ctx.bonus);
  const powerCycle = cfg.chargeCycle || cfg.chargeTime || 1.3;
  const powerZone = zonePct(cfg.baseZone ?? 10, cfg.zoneGain ?? 16, ctx.bonus);
  const angleUnit = cfg.angleUnit || '角度';
  const powerUnit = cfg.unit || '力度';
  const releaseVerb = cfg.releaseVerb || '掷出';

  let alive = true;
  let raf = 0;
  let hits = 0;
  let misses = 0;
  let perfects = 0;
  let stage = 0; // 0 = 角度，1 = 力度
  let locked = false;
  let charging = false;
  let settle = 0;
  let angleT0 = performance.now();
  let anglePhase = ctx.rng();
  let angleCenter = 50;
  let anglePos = 0;
  let angleTier = 'good';
  let chargeT0 = 0;
  let powerCenter = 50;

  const promptEl = cfg.prompt ? h('p', { class: 'mg-prompt' }, cfg.prompt) : null;
  const stagesEl = h('div', { class: 'ch-stages' });
  const angleGauge = createGauge({ marker: cfg.angleMarker || '🧭', target: cfg.angleTarget || '📐', fill: false });
  const powerGauge = createGauge({ marker: cfg.marker || '✈️', target: cfg.target || '🪟', fill: true });
  const btn = h('button', { class: 'btn btn-primary btn-big ch-btn', type: 'button' }, '');
  const info = h('div', { class: 'mg-info' });
  const root = h('div', { class: 'mg mg-charge mg-charge2' }, promptEl, stagesEl, angleGauge.el, powerGauge.el, btn, info);
  ctx.root.append(root);

  function pickPowerCenter() {
    return cfg.targetPos != null ? cfg.targetPos : 34 + ctx.rng() * 32;
  }
  function curAngle(now) {
    return pingPong((now - angleT0) / 1000 / angleCycle + anglePhase) * 100;
  }
  function curPower(now) {
    return pingPong((now - chargeT0) / 1000 / powerCycle) * 100;
  }

  function renderStages() {
    stagesEl.innerHTML = '';
    const a = h('span', { class: 'ch-stage' + (stage === 0 ? ' cur' : ' done') }, `① 锁定${angleUnit}`);
    const b = h('span', { class: 'ch-stage' + (stage === 1 ? ' cur' : '') }, `② 蓄力${powerUnit}`);
    stagesEl.append(a, b);
    btn.textContent = stage === 0 ? `🎯 按下锁定${angleUnit}（空格）` : `🔋 按住蓄力，${releaseVerb}（空格）`;
    angleGauge.el.classList.toggle('active', stage === 0);
    powerGauge.el.classList.toggle('active', stage === 1);
  }

  function renderInfo() {
    let text =
      stage === 0
        ? `第 1 步：指针在刻度上往返，按一下空格 / 按钮锁定${angleUnit}（命中区宽度 ${angleZone.toFixed(0)}%）`
        : `第 2 步：按住空格 / 按钮蓄力，松手锁定${powerUnit}（命中区宽度 ${powerZone.toFixed(0)}%）· 两步都命中才算完成一次投掷`;
    if (tries != null) text += ` · 剩余机会 ${Math.max(0, tries - hits - misses)} / ${tries}`;
    text += ` · 任一失手罚时 ${missPen(game)} 分钟`;
    info.textContent = text;
  }

  angleCenter = cfg.angleTargetPos != null ? cfg.angleTargetPos : 50;
  powerCenter = pickPowerCenter();
  angleGauge.setZone(angleZone, angleCenter);
  powerGauge.setZone(powerZone, powerCenter);
  angleGauge.setPos(curAngle(angleT0));
  powerGauge.setPos(0);
  renderStages();
  renderInfo();

  function frame(now) {
    if (!alive) return;
    if (!locked) {
      if (stage === 0) angleGauge.setPos(curAngle(now));
      else if (charging) powerGauge.setPos(curPower(now));
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function resetToAngle() {
    stage = 0;
    angleTier = 'good';
    anglePhase = ctx.rng();
    angleT0 = performance.now();
    angleGauge.setPos(curAngle(angleT0));
    powerGauge.setPos(0);
    renderStages();
    renderInfo();
  }

  function failAttempt(detail) {
    misses++;
    locked = true;
    charging = false;
    btn.classList.remove('pressed');
    root.classList.remove('charging');
    ctx.sfx('miss');
    ctx.addPenalty(missPen(game));
    renderInfo();
    if (tries != null && hits + misses >= tries) {
      settle = setTimeout(() => {
        if (alive) ctx.finish({ success: false, detail: `${tries} 次机会用完了：${detail}` });
      }, 520);
    } else {
      settle = setTimeout(() => {
        if (!alive) return;
        locked = false;
        resetToAngle();
      }, 520);
    }
  }

  function lockAngle() {
    if (!alive || locked || stage !== 0) return;
    anglePos = curAngle(performance.now());
    angleGauge.setPos(anglePos);
    const tier = angleGauge.judge(anglePos);
    if (tier === 'miss') {
      angleGauge.mark('miss');
      failAttempt(`${angleUnit}偏了…`);
      return;
    }
    angleTier = tier;
    locked = true;
    angleGauge.mark(tier);
    angleGauge.pop(tier === 'perfect' ? '✨ 完美！' : '👍 命中', tier);
    ctx.sfx('hit');
    settle = setTimeout(() => {
      if (!alive) return;
      locked = false;
      stage = 1;
      charging = false;
      powerCenter = pickPowerCenter();
      powerGauge.setZone(powerZone, powerCenter);
      powerGauge.setPos(0);
      renderStages();
      renderInfo();
    }, 460);
  }

  function startCharge() {
    if (!alive || locked || stage !== 1 || charging) return;
    charging = true;
    chargeT0 = performance.now();
    btn.classList.add('pressed');
    root.classList.add('charging');
    ctx.sfx('click', { pitch: 0.9 });
  }

  function releasePower() {
    if (!alive || locked || stage !== 1 || !charging) return;
    charging = false;
    btn.classList.remove('pressed');
    root.classList.remove('charging');
    const pos = curPower(performance.now());
    powerGauge.setPos(pos);
    const tier = powerGauge.judge(pos);
    if (tier === 'miss') {
      powerGauge.mark('miss');
      failAttempt(`${powerUnit}没对上…`);
      return;
    }
    hits++;
    const twoPerfect = angleTier === 'perfect' && tier === 'perfect';
    perfects += (angleTier === 'perfect' ? 1 : 0) + (tier === 'perfect' ? 1 : 0);
    locked = true;
    powerGauge.mark(tier);
    powerGauge.pop(twoPerfect ? '✨✨ 双完美！' : tier === 'perfect' || angleTier === 'perfect' ? '✨ 完美！' : '👍 命中', tier);
    ctx.sfx('hit');
    root.classList.add('won');
    renderInfo();
    settle = setTimeout(() => {
      if (alive) {
        ctx.finish({
          success: true,
          perfects,
          total: 2,
          detail: `${angleUnit} ${anglePos.toFixed(0)} · ${powerUnit} ${pos.toFixed(0)}%${twoPerfect ? '✨ 双完美' : ' 命中'}`,
        });
      }
    }, 420);
  }

  function onDown(e) {
    if (e && e.repeat) return;
    if (stage === 0) lockAngle();
    else startCharge();
  }
  function onUp() {
    releasePower();
  }
  const onKeyDown = (e) => {
    if (e.repeat) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    e.preventDefault();
    onDown(e);
  };
  const onKeyUp = (e) => {
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    onUp();
  };
  const onBlur = () => onUp();
  const onPointerDown = (e) => {
    e.preventDefault();
    onDown(null);
  };
  const onPointerUp = () => onUp();
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  btn.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  return {
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      btn.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      angleGauge.destroy();
      powerGauge.destroy();
    },
  };
}
