// 运气/脑力类「找东西」：在 5×5 房间格子中找出藏着的迷你芭比鞋 👟
// 点错罚时，剩最后几次机会时脑力/运气加成会给出「直觉探测」高亮提示。

import { h, shuffle } from '../ui/dom.js';
import { clamp } from './util.js';

const ITEMS = [
  '🛋️', '🪑', '🛏️', '📚', '🧸', '🧦', '🎁', '🪞', '🪴', '🕯️',
  '📦', '🧺', '🥿', '🪆', '🎒', '🖼️', '🛒', '🧹', '🪟', '🍵',
  '👜', '📺', '🧴', '🪆', '🎐',
];

export default function hidden(game, ctx) {
  const cfg = game.cfg || {};
  const total = cfg.cells || 25;
  const cols = Math.round(Math.sqrt(total));
  const triesMax = cfg.tries || 4;
  const missPenalty = cfg.missPenalty ?? 0.8;
  const bonus = clamp(ctx.bonus, -0.15, 1.25);

  let alive = true;
  let tries = triesMax;
  let locked = false;
  const target = Math.floor(ctx.rng() * total);
  const deco = shuffle(ITEMS, ctx.rng).slice(0, total);

  const triesEl = h('div', { class: 'mg-pips' });
  const grid = h('div', { class: 'hidden-grid' });
  const msg = h('div', { class: 'mg-msg' }, `裁判把迷你芭比鞋藏在了某个角落，你有 ${triesMax} 次机会！`);
  const info = h('div', { class: 'mg-info' }, `点错一次罚时 ${missPenalty} 分钟 · 直觉探测：${bonus >= 0.75 ? '十字邻格' : bonus >= 0.3 ? '九宫格' : '无'}`);
  const root = h('div', { class: 'mg mg-hidden' }, triesEl, grid, msg, info);
  ctx.root.append(root);

  const cells = [];
  for (let i = 0; i < total; i++) {
    const cell = h('button', { class: 'hcell', type: 'button', 'aria-label': '格子 ' + (i + 1) }, h('span', { class: 'hcell-inner' }));
    cell.addEventListener('click', () => {
      cell.blur();
      pick(i);
    });
    cells.push(cell);
    grid.append(cell);
  }
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

  function renderTries() {
    triesEl.innerHTML = '';
    for (let i = 0; i < triesMax; i++) {
      triesEl.append(h('span', { class: 'pip heart' + (i < tries ? ' on' : '') }, i < tries ? '🔍' : '🕳️'));
    }
  }
  renderTries();

  function inHint(i) {
    const dx = Math.abs((i % cols) - (target % cols));
    const dy = Math.abs(Math.floor(i / cols) - Math.floor(target / cols));
    if (bonus >= 0.75) return dx + dy <= 1;
    if (bonus >= 0.3) return Math.max(dx, dy) <= 1;
    return false;
  }

  function pick(i) {
    if (!alive || locked) return;
    const cell = cells[i];
    if (cell.classList.contains('opened') || cell.classList.contains('miss')) return;
    if (i === target) {
      locked = true;
      cell.classList.add('opened', 'found');
      cell.querySelector('.hcell-inner').textContent = '👟';
      ctx.sfx('hit');
      msg.textContent = '🎉 找到啦！迷你芭比鞋就藏在这里！';
      root.classList.add('won');
      setTimeout(() => {
        if (alive) ctx.finish({ success: true, detail: `第 ${triesMax - tries + 1} 次搜索找到迷你芭比鞋` });
      }, 650);
      return;
    }
    // 点错
    tries--;
    cell.classList.add('miss');
    cell.querySelector('.hcell-inner').textContent = deco[i];
    ctx.sfx('miss');
    ctx.softFail();
    ctx.addPenalty(missPenalty);
    renderTries();
    if (tries <= 0) {
      locked = true;
      // 揭晓答案
      cells[target].classList.add('opened', 'found', 'reveal');
      cells[target].querySelector('.hcell-inner').textContent = '👟';
      msg.textContent = `机会用完了… 迷你芭比鞋其实藏在这里！`;
      root.classList.add('lost');
      setTimeout(() => {
        if (alive) ctx.finish({ success: false, detail: `${triesMax} 次机会全部用光，没找到迷你芭比鞋` });
      }, 900);
      return;
    }
    let hinted = 0;
    for (let k = 0; k < total; k++) {
      if (inHint(k) && !cells[k].classList.contains('opened')) {
        cells[k].classList.add('hot');
        hinted++;
      }
    }
    msg.textContent = hinted ? `空的… 罚时 +${missPenalty} 分钟。👃 直觉：鞋子就在发光的区域里！` : `空的… 罚时 +${missPenalty} 分钟，还剩 ${tries} 次机会`;
  }

  return {
    destroy() {
      alive = false;
    },
  };
}
