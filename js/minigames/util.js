// 小游戏引擎公用工具：判定区宽度 / 失手罚时等

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 判定区宽度（百分比）：0 加成时为 base，正加成线性加宽，负加成按比例缩窄
export function zonePct(base, gain, bonus) {
  const b = clamp(bonus, -0.15, 1.25);
  const w = b >= 0 ? base + gain * b : base * (1 + b * 0.7);
  return clamp(w, 4, 76);
}

// 小失误（判定失手 / 运气关没摇中）的单次罚时（分钟）
export function missPen(game) {
  return Math.max(1, Math.round(game.diff * 0.8));
}

// 回合结束（整次挑战失败）的罚时（分钟）：难度 1/2/3 → 4/6/8
export function attemptPenalty(game) {
  return 2 + game.diff * 2;
}

// 往返摆动的三角波：phase 的整数部分为周期，返回 0..1
export function pingPong(phase) {
  const x = phase - Math.floor(phase);
  return x < 0.5 ? x * 2 : 2 - x * 2;
}

// 时刻 t(ms) 起、周期 cycle 秒、初相 phase0 的摆动位置（3% ~ 97%）
export function sweepPos(now, t0, cycle, phase0) {
  return 3 + pingPong((now - t0) / 1000 / cycle + phase0) * 94;
}
