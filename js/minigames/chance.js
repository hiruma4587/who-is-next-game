// 运气类：3 个 6 / 抽扑克牌 / 十连猜（左右手连对 10 次）/ 猜点数（3 骰大小）
// 运气加成直接提升单次成功概率；失败按 cfg.rollPenalty 罚时，并累积连败（雨哥「正态分布」）。

import { h } from '../ui/dom.js';
import { clamp } from './util.js';
import { bindPress } from './track.js';

const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const SUITS = [
  { key: 'spade', sym: '♠', name: '黑桃', color: '#1f2937' },
  { key: 'heart', sym: '♥', name: '红桃', color: '#ef4444' },
  { key: 'club', sym: '♣', name: '梅花', color: '#1f2937' },
  { key: 'diamond', sym: '♦', name: '方块', color: '#ef4444' },
];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function chanceProb(cfg, bonus) {
  const b = clamp(bonus, -0.15, 1.25);
  return clamp((cfg.baseP ?? 0.3) + (cfg.pGain ?? 0.3) * b, 0.02, 0.96);
}

export default function chance(game, ctx) {
  const cfg = game.cfg || {};
  const p = chanceProb(cfg, ctx.bonus);
  const penalty = cfg.rollPenalty ?? 1;

  let alive = true;
  const timers = new Set();
  let offKey = () => {};

  const api = {
    p,
    bonus: ctx.bonus,
    penalty,
    alive: () => alive,
    later(fn, ms) {
      const id = setTimeout(() => {
        timers.delete(id);
        if (alive) fn();
      }, ms);
      timers.add(id);
    },
    bindPress(fn) {
      offKey();
      offKey = bindPress(['Space', 'Enter'], fn);
    },
    // 单次没中：罚时 + 记一次连败（触发雨哥「正态分布」）
    failRoll(target, text) {
      ctx.sfx('miss');
      ctx.softFail();
      ctx.addPenalty(penalty);
      if (target) {
        target.textContent = text || `没中… 罚时 +${penalty} 分钟，继续！`;
        target.classList.remove('pop');
        void target.offsetWidth;
        target.classList.add('pop');
      }
    },
    // 命中后延迟结束
    win(target, text, detail, ms = 700) {
      ctx.sfx('hit');
      if (target) target.textContent = text;
      api.later(() => ctx.finish({ success: true, detail }), ms);
    },
  };

  const mg = h('div', { class: 'mg mg-chance mg-' + (cfg.mode || 'dice3six') });
  mg.dataset.p = String(Math.round(p * 100));
  ctx.root.append(mg);

  const setups = { dice3six: setupDice3Six, card: setupCard, handStreak: setupHandStreak, diceSum: setupDiceSum };
  const setup = setups[cfg.mode] || setupDice3Six;
  setup(mg, cfg, ctx, api);

  return {
    destroy() {
      alive = false;
      timers.forEach(clearTimeout);
      timers.clear();
      offKey();
    },
  };
}

// ───────────── 3 个 6 ─────────────
function setupDice3Six(root, cfg, ctx, api) {
  const faces = [0, 1, 2].map(() => h('div', { class: 'die' }, '🎲'));
  const msg = h('div', { class: 'mg-msg' }, `单次摇出 3 个 6 的概率：${Math.round(api.p * 100)}%`);
  const rollsEl = h('div', { class: 'mg-info' }, '已摇 0 次');
  const btn = h('button', { class: 'btn btn-primary btn-big', type: 'button' }, '🎲 摇骰子！(空格)');
  root.append(h('div', { class: 'dice-row' }, faces), btn, msg, rollsEl);

  let rolls = 0;
  let busy = false;

  function roll() {
    if (busy || !api.alive()) return;
    busy = true;
    ctx.sfx('click');
    btn.blur();
    let n = 0;
    const spin = setInterval(() => {
      if (!api.alive()) {
        clearInterval(spin);
        return;
      }
      faces.forEach((d) => {
        d.textContent = DICE_FACES[Math.floor(ctx.rng() * 6)];
        d.classList.remove('six', 'shake');
      });
      if (++n >= 8) {
        clearInterval(spin);
        busy = false;
        rolls++;
        rollsEl.textContent = `已摇 ${rolls} 次`;
        const win = ctx.rng() < api.p;
        if (win) {
          faces.forEach((d) => {
            d.textContent = '⚅';
            d.classList.add('six');
          });
          api.win(msg, '🎉 三个 6！一摇即中！', `第 ${rolls} 次摇出 3 个 6`, 750);
        } else {
          let vals;
          do {
            vals = [0, 1, 2].map(() => Math.floor(ctx.rng() * 6));
          } while (vals[0] === 5 && vals[1] === 5 && vals[2] === 5);
          faces.forEach((d, i) => {
            d.textContent = DICE_FACES[vals[i]];
            d.classList.add('shake');
          });
          api.failRoll(msg, '差一点… 罚时 +' + api.penalty + ' 分钟，再摇一次！');
        }
      }
    }, 65);
  }

  btn.addEventListener('click', roll);
  api.bindPress(roll);
}

// ───────────── 扑克牌：指定花色，抽中同花色即通关 ─────────────
function setupCard(root, cfg, ctx, api) {
  let chosen = null;
  let busy = false;
  let draws = 0;

  const suitRow = h('div', { class: 'suit-row' });
  const suitBtns = SUITS.map((s) =>
    h(
      'button',
      {
        class: 'suit-btn',
        type: 'button',
        style: { color: s.color },
        title: `指定${s.name}`,
        onclick: () => {
          if (busy) return;
          chosen = s.key;
          ctx.sfx('click');
          renderSuits();
        },
      },
      s.sym,
      h('span', { class: 'suit-name' }, s.name)
    )
  );
  suitRow.append(...suitBtns);

  const cardRank = h('span', { class: 'dc-rank' });
  const cardSuit = h('span', { class: 'dc-suit' });
  const cardBack = h('span', { class: 'dc-back' }, '🂠');
  const cardEl = h('div', { class: 'draw-card' }, cardBack, h('span', { class: 'dc-face' }, cardRank, cardSuit));
  const msg = h('div', { class: 'mg-msg' }, '先指定一个花色，再抽一张牌');
  const drawsEl = h('div', { class: 'mg-info' }, `单次命中概率：${Math.round(api.p * 100)}% · 已抽 0 次`);
  const btn = h('button', { class: 'btn btn-primary btn-big', type: 'button' }, '🃏 抽一张牌！(空格)');
  root.append(h('div', { class: 'mg-prompt' }, '① 指定花色 → ② 抽牌'), suitRow, cardEl, btn, msg, drawsEl);

  function renderSuits() {
    suitBtns.forEach((b, i) => b.classList.toggle('on', SUITS[i].key === chosen));
  }

  function draw() {
    if (busy || !api.alive()) return;
    busy = true;
    btn.blur();
    if (!chosen) {
      chosen = SUITS[Math.floor(ctx.rng() * SUITS.length)].key;
      renderSuits();
    }
    ctx.sfx('click');
    cardEl.classList.remove('flip');
    void cardEl.offsetWidth;
    cardEl.classList.add('flip');
    api.later(() => {
      draws++;
      const win = ctx.rng() < api.p;
      let suit = SUITS.find((s) => s.key === chosen);
      if (!win) {
        const others = SUITS.filter((s) => s.key !== chosen);
        suit = others[Math.floor(ctx.rng() * others.length)];
      }
      const rank = RANKS[Math.floor(ctx.rng() * RANKS.length)];
      cardRank.textContent = rank;
      cardSuit.textContent = suit.sym;
      cardRank.style.color = suit.color;
      cardSuit.style.color = suit.color;
      cardEl.classList.add('revealed');
      drawsEl.textContent = `单次命中概率：${Math.round(api.p * 100)}% · 已抽 ${draws} 次`;
      const chosenSuit = SUITS.find((s) => s.key === chosen);
      if (win) {
        api.win(msg, `🎉 抽中${chosenSuit.name} ${suit.sym}${rank}！`, `第 ${draws} 次抽中指定花色`, 800);
      } else {
        api.failRoll(msg, `抽到${suit.name} ${suit.sym}${rank}，不是指定的${chosenSuit.name}… 罚时 +${api.penalty} 分钟`);
        api.later(() => {
          busy = false;
          cardEl.classList.remove('revealed', 'flip');
        }, 650);
      }
    }, 480);
  }

  btn.addEventListener('click', draw);
  api.bindPress(draw);
}

// ───────────── 十连猜：猜骰子在哪只手，连续猜对 rounds 次 ─────────────
function setupHandStreak(root, cfg, ctx, api) {
  const rounds = cfg.rounds || 10;
  let streak = 0;
  let busy = false;
  let wrongs = 0;

  const pips = h('div', { class: 'mg-pips' });
  const leftHand = h('div', { class: 'guess-hand' }, h('span', { class: 'hand-icon' }, '✊'), h('span', { class: 'hand-die' }));
  const rightHand = h('div', { class: 'guess-hand' }, h('span', { class: 'hand-icon' }, '✊'), h('span', { class: 'hand-die' }));
  const stage = h('div', { class: 'hands-stage' }, leftHand, rightHand);
  const msg = h('div', { class: 'mg-msg' }, `连续猜对 ${rounds} 次即通关！`);
  const info = h('div', { class: 'mg-info' });
  const btnL = h('button', { class: 'btn btn-hand btn-left', type: 'button' }, '✊ 左手');
  const btnR = h('button', { class: 'btn btn-hand btn-right', type: 'button' }, '✋ 右手');
  const btnRow = h('div', { class: 'hand-btns' }, btnL, btnR);
  root.append(pips, stage, btnRow, msg, info);

  function render() {
    pips.innerHTML = '';
    const shown = Math.min(rounds, 20);
    const per = rounds / shown;
    for (let i = 0; i < shown; i++) {
      const on = streak >= Math.ceil((i + 1) * per - 0.001);
      pips.append(h('span', { class: 'pip dot' + (on ? ' on' : '') }));
    }
    info.textContent = `当前连对 ${streak} / ${rounds} · 猜错清零 · 单次命中概率 ${Math.round(api.p * 100)}% · 失败 ${wrongs} 次`;
  }
  render();

  function resetHands() {
    for (const hand of [leftHand, rightHand]) {
      hand.classList.remove('open', 'correct', 'wrong');
      hand.querySelector('.hand-icon').textContent = '✊';
      hand.querySelector('.hand-die').textContent = '';
    }
  }

  function guess(side) {
    if (busy || !api.alive()) return;
    busy = true;
    btnL.blur();
    btnR.blur();
    resetHands();
    ctx.sfx('click');
    const win = ctx.rng() < api.p;
    const dieSide = win ? side : 1 - side;
    const dieHand = dieSide === 0 ? leftHand : rightHand;
    const pickedHand = side === 0 ? leftHand : rightHand;
    dieHand.classList.add('open');
    dieHand.querySelector('.hand-icon').textContent = '🖐️';
    dieHand.querySelector('.hand-die').textContent = '🎲';

    if (win) {
      pickedHand.classList.add('correct');
      streak++;
      render();
      ctx.sfx('hit', { streak });
      if (streak >= rounds) {
        api.win(msg, `🎉 十连猜全中！`, `连续猜对 ${rounds} 次！`, 700);
      } else {
        msg.textContent = `猜对了！连对 ${streak} / ${rounds}`;
        api.later(() => {
          resetHands();
          busy = false;
        }, 520);
      }
    } else {
      wrongs++;
      pickedHand.classList.add('wrong');
      streak = 0;
      render();
      api.failRoll(msg, `骰子在${dieSide === 0 ? '左' : '右'}手！连击清零，罚时 +${api.penalty} 分钟`);
      api.later(() => {
        resetHands();
        busy = false;
      }, 850);
    }
  }

  btnL.addEventListener('click', () => guess(0));
  btnR.addEventListener('click', () => guess(1));
  api.bindPress(() => {
    // 空格 = 交替猜？固定猜左手，避免空格误触不可控
    guess(0);
  });
}

// ───────────── 猜点数：3 枚骰子总和猜大小（大 11-18 / 小 3-10），连续猜对 rounds 轮 ─────────────
function setupDiceSum(root, cfg, ctx, api) {
  const rounds = cfg.rounds || 2;
  let streak = 0;
  let busy = false;

  const pips = h('div', { class: 'mg-pips' });
  const faces = [0, 1, 2].map(() => h('div', { class: 'die' }, '🎲'));
  const sumEl = h('div', { class: 'dice-sum' }, '总和：？');
  const msg = h('div', { class: 'mg-msg' }, '猜 3 枚骰子的点数是「大」还是「小」！');
  const btnBig = h('button', { class: 'btn btn-hand', type: 'button' }, '🔴 大（11-18）');
  const btnSmall = h('button', { class: 'btn btn-hand', type: 'button' }, '🔵 小（3-10）');
  const btnRow = h('div', { class: 'hand-btns' }, btnSmall, btnBig);
  const info = h('div', { class: 'mg-info' });
  root.append(pips, h('div', { class: 'dice-row' }, faces), sumEl, btnRow, msg, info);

  function render() {
    pips.innerHTML = '';
    for (let i = 0; i < rounds; i++) pips.append(h('span', { class: 'pip' + (i < streak ? ' on' : '') }, '🎲'));
    info.textContent = `已连续猜对 ${streak} / ${rounds} 人 · 单次命中概率 ${Math.round(api.p * 100)}% · 猜错从第 1 人重来（罚时 +${api.penalty} 分钟）`;
  }
  render();

  function rollDice(wantBig) {
    // 拒绝采样：直到 3 枚骰子的总和落入想要的大小区间
    for (let guard = 0; guard < 400; guard++) {
      const v = [0, 0, 0].map(() => 1 + Math.floor(ctx.rng() * 6));
      const s = v[0] + v[1] + v[2];
      if ((s >= 11) === wantBig) return { v, s };
    }
    return wantBig ? { v: [6, 6, 5], s: 17 } : { v: [1, 2, 3], s: 6 };
  }

  function guess(big) {
    if (busy || !api.alive()) return;
    busy = true;
    btnBig.blur();
    btnSmall.blur();
    ctx.sfx('click');
    const win = ctx.rng() < api.p;
    const wantBig = win ? big : !big;
    const { v, s } = rollDice(wantBig);
    sumEl.textContent = '总和：…';
    let n = 0;
    const spin = setInterval(() => {
      if (!api.alive()) {
        clearInterval(spin);
        return;
      }
      faces.forEach((d) => (d.textContent = DICE_FACES[Math.floor(ctx.rng() * 6)]));
      if (++n >= 7) {
        clearInterval(spin);
        faces.forEach((d, i) => {
          d.textContent = DICE_FACES[v[i] - 1];
          d.classList.add('shake');
          setTimeout(() => d.classList.remove('shake'), 320);
        });
        sumEl.textContent = `总和：${s}（${s >= 11 ? '大' : '小'}）`;
        const label = big ? '大' : '小';
        if (win) {
          streak++;
          render();
          if (streak >= rounds) {
            api.win(msg, rounds > 1 ? `🎉 连续 ${rounds} 人全部猜中！` : `🎉 猜对了！总和 ${s}`, `总和 ${s}，猜「${label}」命中`, 750);
          } else {
            ctx.sfx('hit');
            msg.textContent = `✅ 猜对了！总和 ${s}，下一位队友继续！`;
            api.later(() => {
              busy = false;
            }, 650);
          }
        } else {
          streak = 0;
          render();
          api.failRoll(msg, `❌ 总和 ${s}（${s >= 11 ? '大' : '小'}），你猜的是「${label}」… 从第 1 人重来`);
          api.later(() => {
            busy = false;
          }, 850);
        }
      }
    }, 65);
  }

  btnBig.addEventListener('click', () => guess(true));
  btnSmall.addEventListener('click', () => guess(false));
}
