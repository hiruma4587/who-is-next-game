// 连打类（体力）：疯狂点击把气球吹爆，共 N 个。体力加成降低每个所需次数。

import { h } from '../ui/dom.js';
import { clamp } from './util.js';
import { bindPress } from './track.js';

export default function mash(game, ctx) {
  const cfg = game.cfg || {};
  const targets = cfg.targets || 5;
  const perItem = Math.max(4, Math.round((cfg.baseClicks || 12) - (cfg.clickGain || 6) * clamp(ctx.bonus, -0.15, 1.25)));
  const icon = cfg.icon || '🎈';
  const burst = cfg.burst || '💥';
  const verb = cfg.verb || '吹气';
  const unit = cfg.unit || '气球';

  let alive = true;
  let done = 0;
  let clicks = 0;
  let busy = false;
  let burstTimer = 0;

  const doneRow = h('div', { class: 'mg-pips' });
  const stageIcon = h('div', { class: 'mash-icon' }, icon);
  const stage = h('div', { class: 'mash-stage' }, stageIcon);
  const meterFill = h('div', { class: 'meter-fill' });
  const meter = h('div', { class: 'meter' }, meterFill);
  const countEl = h('div', { class: 'mash-count' });
  const btn = h('button', { class: 'btn btn-primary btn-big mash-btn', type: 'button' }, `💨 ${verb}！(空格)`);
  const info = h('div', { class: 'mg-info' });
  const root = h('div', { class: 'mg mg-mash' }, doneRow, stage, meter, countEl, btn, info);
  ctx.root.append(root);

  function render() {
    doneRow.innerHTML = '';
    for (let i = 0; i < targets; i++) doneRow.append(h('span', { class: 'pip' + (i < done ? ' on' : '') }, i < done ? burst : icon));
    const p = Math.min(1, clicks / perItem);
    meterFill.style.width = p * 100 + '%';
    countEl.textContent = `第 ${Math.min(done + 1, targets)} 个${unit}：${verb} ${clicks} / ${perItem}`;
    info.textContent = `体力加成后每个${unit}只需 ${perItem} 次${verb} · 已吹爆 ${done} / ${targets}`;
    stageIcon.style.transform = `scale(${1 + p * 0.85}) rotate(${p * 6 - 3}deg)`;
    stageIcon.style.filter = `hue-rotate(${p * 40}deg) saturate(${1 + p * 0.6})`;
  }

  function press() {
    if (!alive || busy) return;
    clicks++;
    ctx.sfx('click', { pitch: 1 + clicks / perItem });
    root.classList.remove('bump');
    void root.offsetWidth;
    root.classList.add('bump');
    if (clicks >= perItem) {
      busy = true;
      stageIcon.textContent = burst;
      stageIcon.style.transform = 'scale(1.7)';
      ctx.sfx('hit');
      done++;
      clearTimeout(burstTimer);
      burstTimer = setTimeout(() => {
        if (!alive) return;
        if (done >= targets) {
          render();
          root.classList.add('won');
          burstTimer = setTimeout(() => {
            if (alive) ctx.finish({ success: true, detail: `${targets} 个${unit}全部${burst}！` });
          }, 350);
        } else {
          clicks = 0;
          busy = false;
          stageIcon.textContent = icon;
          render();
        }
      }, 380);
    }
    render();
  }

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    btn.blur();
    press();
  });
  const offKey = bindPress(['Space', 'Enter'], press);
  render();

  return {
    destroy() {
      alive = false;
      clearTimeout(burstTimer);
      offKey();
    },
  };
}
