// 脑力类：题库答题（《爱莲说》默写 / 你画我猜）
// 一次挑战连续答对 need 题通关（默认 5 题，双人关按 duoRounds 拆分），答错即本次挑战失败；脑力加成可排除错误选项。
// 选项顺序每次渲染随机打乱，正确答案不会固定在同一个位置。

import { h, esc, shuffle } from '../ui/dom.js';
import { QUIZ_SETS } from '../data/quizzes.js';
import { bindPress } from './track.js';

const LETTERS = ['A', 'B', 'C', 'D'];

export default function quiz(game, ctx) {
  const set = QUIZ_SETS[game.cfg?.set];
  if (!set) {
    ctx.finish({ success: false, detail: '题库缺失' });
    return { destroy() {} };
  }
  const need = Math.min(game.cfg?.need || 5, set.questions.length);
  const elim = ctx.bonus <= 0 ? 0 : Math.min(2, Math.floor(1 + ctx.bonus * 1.6));
  const questions = shuffle(set.questions, ctx.rng).slice(0, need);

  let alive = true;
  let qi = 0;
  let locked = false;
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (alive) fn();
    }, ms);
    timers.add(id);
  };

  const progressEl = h('div', { class: 'quiz-progress' });
  const bodyEl = h('div', { class: 'quiz-body' });
  const root = h('div', { class: 'mg mg-quiz' }, progressEl, bodyEl);
  ctx.root.append(root);
  let currentClick = () => {};

  function render() {
    const q = questions[qi];
    // 选项随机洗牌：正确答案的位置每题随机，不再固定为第 1 个
    const opts = shuffle(q.options, ctx.rng);
    const answerIdx = opts.indexOf(q.answer);
    const wrongIdx = shuffle(
      opts.map((_, i) => i).filter((i) => i !== answerIdx),
      ctx.rng
    ).slice(0, elim);
    const optionButtons = [];

    function choose(i) {
      if (locked || !alive || wrongIdx.includes(i)) return;
      locked = true;
      const isRight = i === answerIdx;
      optionButtons.forEach((b) => b.classList.add('locked'));
      optionButtons[i].classList.add(isRight ? 'correct' : 'wrong');
      if (isRight) {
        ctx.sfx('hit');
        optionButtons[i].classList.add('picked');
        later(() => {
          qi++;
          if (qi >= need) {
            ctx.finish({ success: true, detail: `连续答对 ${need} 题！` });
          } else {
            locked = false;
            render();
          }
        }, 340);
      } else {
        ctx.sfx('miss');
        if (answerIdx >= 0) optionButtons[answerIdx].classList.add('correct');
        later(() => {
          ctx.finish({ success: false, detail: `第 ${qi + 1} 题答错了，正确答案是「${q.answer}」` });
        }, 1100);
      }
    }
    currentClick = choose;

    progressEl.innerHTML = '';
    for (let i = 0; i < need; i++) {
      progressEl.append(h('span', { class: 'pip dot' + (i < qi ? ' on' : i === qi ? ' cur' : '') }));
    }
    progressEl.append(
      h('span', { class: 'quiz-count' }, `第 ${qi + 1} / ${need} 题`),
      elim > 0 ? h('span', { class: 'quiz-elim' }, `🧠 脑力加成：排除 ${elim} 个错误选项`) : null
    );

    const promptHTML = esc(q.prompt).replace(/_{4,}/g, '<span class="quiz-blank">＿＿＿＿＿</span>');
    bodyEl.innerHTML = '';
    bodyEl.append(h('div', { class: 'quiz-title' }, set.title, h('span', { class: 'quiz-hint' }, set.hint)));
    if (q.svg) {
      bodyEl.append(h('div', { class: 'quiz-prompt' }, q.prompt));
      bodyEl.append(h('div', { class: 'quiz-doodle', html: q.svg }));
    } else {
      bodyEl.append(h('div', { class: 'quiz-prompt', html: promptHTML }));
    }
    const optWrap = h('div', { class: 'quiz-options' });
    opts.forEach((opt, i) => {
      const eliminated = wrongIdx.includes(i);
      const btn = h(
        'button',
        {
          class: 'quiz-opt' + (eliminated ? ' eliminated' : ''),
          type: 'button',
          disabled: eliminated,
          onclick: () => {
            btn.blur();
            choose(i);
          },
        },
        h('span', { class: 'opt-key' }, LETTERS[i]),
        h('span', { class: 'opt-text' }, opt),
        eliminated ? h('span', { class: 'opt-out' }, '已排除') : null
      );
      optionButtons.push(btn);
      optWrap.append(btn);
    });
    bodyEl.append(optWrap);
  }
  render();

  const offKey = bindPress(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'], (e) => {
    const code = e && e.code ? Number(e.code.replace(/\D/g, '')) - 1 : 0;
    if (code >= 0 && code < 4) currentClick(code);
  });

  return {
    destroy() {
      alive = false;
      timers.forEach(clearTimeout);
      timers.clear();
      offKey();
    },
  };
}
