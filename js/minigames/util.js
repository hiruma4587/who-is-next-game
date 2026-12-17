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

// ───────────── 判定分档：完美区（perfect）/ 普通区（good）/ 失手（miss）─────────────
// 判定区中心划出「完美区」，宽度占整个判定区的 perfectRatio（默认 55%）；通过条件不变，只影响奖励。
export const PERFECT_RATIO = 0.55;

export function judgeTier(pos, { width, center = 50, perfectRatio = PERFECT_RATIO } = {}) {
  const half = Math.max(0, Number(width) || 0) / 2;
  const d = Math.abs(pos - center);
  if (d > half + 0.01) return 'miss';
  const core = half * clamp(Number(perfectRatio) || 0, 0, 1);
  if (core > 0 && d <= core) return 'perfect';
  return 'good';
}

// 完美判定回补倒计时：每 3 次完美返还 1 分钟，全程完美额外 +1 分钟，封顶 3 分钟。
export function perfectRefund(perfects, total = 0) {
  const p = Math.max(0, Math.floor(Number(perfects) || 0));
  if (p === 0) return 0;
  const all = total > 0 && p >= total;
  return Math.min(3, Math.floor(p / 3) + (all ? 1 : 0));
}

// ───────────── 失败机制辅助（状态累积型 drift / 资源配额型 quota）─────────────

// 状态累积：每次失手后判定区按 shrink 比例变窄（不低于 min）
export function driftZone(width, misses, shrink = 0.86, min = 4) {
  const m = Math.max(0, Math.floor(misses) || 0);
  return Math.max(min, width * Math.pow(clamp(shrink, 0.3, 1), m));
}

// 状态累积：每次失手后摆动周期按 speed 缩短（最快到 minFactor 倍）
export function driftCycle(cycle, misses, speed = 0.06, minFactor = 0.55) {
  const m = Math.max(0, Math.floor(misses) || 0);
  return cycle * Math.max(clamp(minFactor, 0.2, 1), 1 - Math.max(0, speed) * m);
}

// 资源配额：剩余机会数
export function quotaLeft({ hits = 0, misses = 0, tries = Infinity } = {}) {
  return Math.max(0, tries - hits - misses);
}

// 资源配额：机会用完且尚未达成目标次数即失败
export function quotaFailed({ hits = 0, misses = 0, rounds = 1, tries = Infinity } = {}) {
  return hits < rounds && hits + misses >= tries;
}
