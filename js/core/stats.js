// 属性与加成计算：初始属性（人设） + 成长 + 动态 Buff → 本关生效属性 → 引擎加成系数

import { CHARACTERS, ATTRS } from '../data/characters.js';
import { primaryAttr } from '../data/games.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 单名成员某项属性的当前值（初始 + 成长 + 知耻后勇 + 啊吗粽被动）
export function memberAttr(memberId, attr, teamRuntime) {
  const c = CHARACTERS[memberId];
  const growth = teamRuntime?.growth?.[memberId]?.[attr] || 0;
  let v = c.base[attr] + growth;
  const notes = [{ label: '初始', value: c.base[attr] }];
  if (growth > 0) notes.push({ label: '成长', value: Math.round(growth * 10) / 10 });
  if (teamRuntime?.buffs?.punishedPrev) {
    v += 5;
    notes.push({ label: '知耻后勇', value: 5 });
  }
  if (c.passive.key === 'kaitian') {
    v += 4;
    notes.push({ label: '开天辟地', value: 4 });
  }
  return { value: clamp(v, 0, 100), notes };
}

// 全队在某项属性上的“生效值”：62% 由队内最高者 carry + 38% 队友兜底，再乘上特长/羁绊/临场 Buff
export function teamStat(teamRuntime, attrKey) {
  const def = teamRuntime.def;
  const [a, b] = def.members;
  const av = memberAttr(a, attrKey, teamRuntime).value;
  const bv = memberAttr(b, attrKey, teamRuntime).value;
  const hi = Math.max(av, bv);
  const lo = Math.min(av, bv);
  const raw = 0.62 * hi + 0.38 * lo;

  const mults = [];
  for (const m of def.members) {
    const key = CHARACTERS[m].passive.key;
    if (key === 'bug' && attrKey === 'brain') mults.push({ label: '规则漏洞', mult: 0.12 });
    if (key === 'shadow' && attrKey === 'accuracy') mults.push({ label: '暗影射手', mult: 0.12 });
    if (key === 'sasa' && attrKey === 'stamina') mults.push({ label: '撒撒的', mult: 0.12 });
    if (key === 'normal' && attrKey === 'luck' && (teamRuntime.failStreak || 0) > 0) {
      mults.push({ label: '正态分布', mult: Math.min(3, teamRuntime.failStreak) * 0.12 });
    }
    if (key === 'kaitian' && (teamRuntime.raceElapsed ?? 0) < 60) {
      mults.push({ label: '开天辟地·开局', mult: 0.08 });
    }
    if (key === 'present' && teamRuntime.trailing) {
      mults.push({ label: '在场的神·逆风', mult: 0.15 });
    }
  }
  const syn = def.synergy;
  if (syn && syn.key === attrKey) mults.push({ label: syn.name, mult: syn.mult });

  const multTotal = mults.reduce((s, m) => s + m.mult, 0);
  const value = raw * (1 + multTotal);
  return {
    attr: attrKey,
    raw: Math.round(raw * 10) / 10,
    value: Math.round(value * 10) / 10,
    mults,
    bonus: clamp((value - 50) / 50, -0.15, 1.25),
    members: { [a]: Math.round(av * 10) / 10, [b]: Math.round(bv * 10) / 10 },
  };
}

// 本关生效属性：按关卡 attrs 权重合成；bonus ∈ [-0.15, 1.25]，0 代表“普通水平(50)”
export function gameStat(teamRuntime, game) {
  const parts = [];
  let weighted = 0;
  for (const [k, w] of Object.entries(game.attrs)) {
    const st = teamStat(teamRuntime, k);
    weighted += st.value * w;
    parts.push({ ...st, weight: w });
  }
  const primary = primaryAttr(game);
  const bonus = clamp((weighted - 50) / 50, -0.15, 1.25);
  return {
    value: Math.round(weighted * 10) / 10,
    bonus,
    parts,
    primary,
    primaryStat: parts.find((p) => p.attr === primary),
  };
}

// 过关成长：每个成员的主属性 +amount（首页展示为“属性在游戏过程中成长”）
export function applyGrowth(teamRuntime, game, amount = 1) {
  const attr = primaryAttr(game);
  for (const m of teamRuntime.def.members) {
    if (!teamRuntime.growth[m]) teamRuntime.growth[m] = { stamina: 0, accuracy: 0, brain: 0, luck: 0 };
    teamRuntime.growth[m][attr] = Math.min(40, teamRuntime.growth[m][attr] + amount);
  }
  return attr;
}

export function effectiveStats(teamRuntime) {
  const out = {};
  for (const a of ATTRS) {
    const st = teamStat(teamRuntime, a.key);
    out[a.key] = { value: Math.round(st.value), raw: Math.round(st.raw), mults: st.mults };
  }
  return out;
}

export function multsText(mults) {
  if (!mults || !mults.length) return '';
  return mults.map((m) => `${m.label} +${Math.round(m.mult * 100)}%`).join(' · ');
}
