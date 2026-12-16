// 脑力类「连连看」：先预览全部牌面若干秒（脑力越高越久），然后按 A→A→B→B→C→C→D→D 的顺序翻开。

import { h, shuffle } from '../ui/dom.js';
import { clamp } from './util.js';

const META = {
  A: { emoji: '🍎', color: '#ef4444' },
  B: { emoji: '🍌', color: '#f59e0b' },
  C: { emoji: '🍇', color: '#8b5cf6' },
  D: { emoji: '🍀', color: '#22c55e' },
  E: { emoji: '🍑', color: '#ec4899' },
  F: { emoji: '🥝', color: '#84cc16' },
};

export default function memory(game, ctx) {
  const cfg = game.cfg || {};
  const ranks = cfg.ranks || 4;
  const allowed = cfg.mistakes ?? 2;
  const missPenalty = cfg.missPenalty ?? 1.5;
  const previewMs = Math.round(((cfg.previewBase ?? 2.2) + (cfg.previewGain ?? 2.4) * clamp(ctx.bonus, 0, 1.25)) * 1000);

  const labels = 'ABCDEF'.slice(0, ranks).split('');
  const expected = [];
  labels.forEach((l) => expected.push(l, l)); // A,A,B,B,...
  const deck = shuffle(expected, ctx.rng);

  let alive = true;
  let step = 0;
  let mistakes = 0;
  let locked = true;
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (alive) fn();
    }, ms);
    timers.add(id);
  };

  const statusEl = h('div', { class: 'mg-pips mem-status' });
  const seqEl = h('div', { class: 'mem-seq' });
  const grid = h('div', { class: 'mem-grid' });
  const msg = h('div', { class: 'mg-msg' }, `记住所有牌的位置！预览 ${(previewMs / 1000).toFixed(1)} 秒`);
  const root = h('div', { class: 'mg mg-memory' }, statusEl, seqEl, grid, msg);
  ctx.root.append(root);

  const cards = deck.map((label, i) => {
    const meta = META[label] || META.A;
    const front = h(
      'span',
      { class: 'mem-front', style: { '--lc': meta.color } },
      h('span', { class: 'mem-emoji' }, meta.emoji),
      h('span', { class: 'mem-label' }, label)
    );
    const back = h('span', { class: 'mem-back' }, '?');
    const card = h('button', { class: 'mem-card up preview', type: 'button' }, back, front);
    card.addEventListener('click', () => {
      card.blur();
      flip(i);
    });
    grid.append(card);
    return card;
  });

  function renderStatus() {
    statusEl.innerHTML = '';
    for (let i = 0; i <= allowed; i++) {
      const ok = i >= mistakes;
      statusEl.append(h('span', { class: 'pip heart' + (ok ? ' on' : '') }, ok ? '❤️' : '🖤'));
    }
    statusEl.append(h('span', { class: 'mem-status-text' }, `失误 ${mistakes} / ${allowed}`));

    seqEl.innerHTML = '';
    expected.forEach((lab, i) => {
      const cls = i < step ? 'done' : i === step ? 'cur' : '';
      seqEl.append(h('span', { class: 'seq-chip ' + cls, style: { '--lc': (META[lab] || META.A).color } }, lab));
    });
  }
  renderStatus();

  // 预览结束，全部翻面
  later(() => {
    if (!alive) return;
    cards.forEach((c) => c.classList.remove('up', 'preview'));
    locked = false;
    msg.textContent = `开始！按顺序翻开：${expected.join(' → ')}（点错扣 1 条命并罚时 ${missPenalty} 分钟）`;
    ctx.sfx('click');
  }, previewMs);

  function flip(i) {
    if (!alive || locked) return;
    const card = cards[i];
    if (card.classList.contains('done')) return;
    const label = deck[i];
    card.classList.add('up');
    if (label === expected[step]) {
      card.classList.add('done');
      card.classList.remove('wrong');
      ctx.sfx('hit', { streak: step + 1 });
      step++;
      renderStatus();
      if (step >= expected.length) {
        root.classList.add('won');
        later(() => ctx.finish({ success: true, detail: `失误 ${mistakes} 次，按顺序全部翻开！` }), 420);
      }
    } else {
      mistakes++;
      card.classList.add('wrong');
      ctx.sfx('miss');
      ctx.softFail();
      ctx.addPenalty(missPenalty);
      renderStatus();
      locked = true;
      if (mistakes > allowed) {
        root.classList.add('lost');
        later(() => ctx.finish({ success: false, detail: `失误 ${mistakes} 次，记忆链断了（第 ${step + 1} 张应该翻「${expected[step]}」）` }), 800);
      } else {
        later(() => {
          card.classList.remove('up', 'wrong');
          locked = false;
        }, 620);
      }
    }
  }

  return {
    destroy() {
      alive = false;
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };
}
