// 小游戏引擎注册表：按 game.engine 挂载对应玩法

import timing from './timing.js';
import rhythm from './rhythm.js';
import mash from './mash.js';
import chance from './chance.js';
import quiz from './quiz.js';
import wheel from './wheel.js';
import countdown from './countdown.js';
import hidden from './hidden.js';
import memory from './memory.js';
import { tug, sudden } from './duel.js';
import charge, { charge2 } from './charge.js';

export const ENGINES = { timing, rhythm, mash, chance, quiz, wheel, countdown, hidden, memory, tug, sudden, charge, charge2 };

export function mountEngine(game, ctx) {
  const factory = ENGINES[game.engine];
  if (!factory) throw new Error(`未注册的小游戏引擎：${game.engine}`);
  return factory(game, ctx) || { destroy() {} };
}
