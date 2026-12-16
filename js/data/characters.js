// 六位常驻嘉宾的初始属性与「人设特长」，依据公开节目表现与粉丝共识设定。
// 属性范围 0-100：体力 / 准度 / 脑力 / 运气。

export const ATTRS = [
  { key: 'stamina', name: '体力', icon: '💪', color: '#ff9f43', desc: '吹气球、拔河、踢毽子等体力关卡的加成' },
  { key: 'accuracy', name: '准度', icon: '🎯', color: '#4dd6ff', desc: '投篮、飞镖、掷壶、夹骰子等准度关卡的加成' },
  { key: 'brain', name: '脑力', icon: '🧠', color: '#c08bff', desc: '爱莲说、你画我猜、连连看等脑力关卡的加成' },
  { key: 'luck', name: '运气', icon: '🍀', color: '#5be08a', desc: '摇骰子、抽牌、猜点数等运气关卡的加成' },
];

export const ATTR_MAP = Object.fromEntries(ATTRS.map((a) => [a.key, a]));

export const CHARACTERS = {
  daxia: {
    id: 'daxia',
    name: '徐大虾咯',
    short: '大虾',
    emoji: '🦐',
    title: '规则漏洞发掘者',
    color: '#38bdf8',
    color2: '#0284c7',
    base: { stamina: 62, accuracy: 78, brain: 92, luck: 70 },
    passive: { key: 'bug', name: '规则漏洞', desc: '脑力关加成 +12%；每天第一次失败不罚时。' },
    bio: '人送外号“bug 发现者”。脑子转得比谁都快，总能在规则里抠出漏洞。',
  },
  amazong: {
    id: 'amazong',
    name: '啊吗粽',
    short: '啊吗粽',
    emoji: '🍙',
    title: '开天辟地全能王',
    color: '#fb7185',
    color2: '#e11d48',
    base: { stamina: 80, accuracy: 82, brain: 82, luck: 84 },
    passive: { key: 'kaitian', name: '开天辟地', desc: '全属性 +4；每天开跑后的前 60 分钟全属性额外 +8%。' },
    bio: '“开天辟地，追名逐利”。双商在线的全能核心，越到关键时刻越稳。',
  },
  yuge: {
    id: 'yuge',
    name: '雨哥到处跑',
    short: '雨哥',
    emoji: '🌧️',
    title: '正态分布解题学霸',
    color: '#60a5fa',
    color2: '#2563eb',
    base: { stamina: 68, accuracy: 72, brain: 90, luck: 85 },
    passive: { key: 'normal', name: '正态分布', desc: '运气关同一关连续失败时，每次失败后本关加成 +12%（最多 +36%）。' },
    bio: '“喝水！喝水！”“也该正态分布了”。解题学霸，均值终会回归。',
  },
  liyuanjun: {
    id: 'liyuanjun',
    name: '力元君',
    short: '力元君',
    emoji: '🏹',
    title: '暗影射手',
    color: '#fbbf24',
    color2: '#d97706',
    base: { stamina: 78, accuracy: 95, brain: 76, luck: 42 },
    passive: { key: 'shadow', name: '暗影射手', desc: '准度关加成 +12%；但天生非酋，运气只有 42。' },
    bio: '“我不是混子。”准度一出手就是暗影射手，可惜运气常年不在线。',
  },
  zhebie: {
    id: 'zhebie',
    name: '在下哲别',
    short: '哲别',
    emoji: '⚡',
    title: '撒撒的活力担当',
    color: '#34d399',
    color2: '#059669',
    base: { stamina: 93, accuracy: 84, brain: 74, luck: 66 },
    passive: { key: 'sasa', name: '撒撒的', desc: '体力关加成 +12%；体力关失败罚时 -1 分钟。' },
    bio: '“人家真的走了啦”。年轻有活力，体力关永远冲在最前面。',
  },
  sanmu: {
    id: 'sanmu',
    name: '自来卷三木',
    short: '三木',
    emoji: '🌀',
    title: '在场的神',
    color: '#a78bfa',
    color2: '#7c3aed',
    base: { stamina: 70, accuracy: 68, brain: 74, luck: 90 },
    passive: { key: 'present', name: '在场的神', desc: '本队当天垫底时全属性 +15%；每天首次尝试有 15% 概率直接通关。' },
    bio: '“当胜利女神天平倾斜的瞬间”——他就在场。逆风翻盘的神。',
  },
};

export const CHARACTER_LIST = Object.values(CHARACTERS);

// 第二季官方分组（女神小仙若配对）：父子组 / 雨虾组合 / 莉莉三木
export const TEAMS = [
  {
    id: 'T1',
    name: '父子组',
    members: ['zhebie', 'amazong'],
    color: '#34d399',
    color2: '#059669',
    tag: '体力 × 全能',
    synergy: { key: 'stamina', name: '上阵父子兵', desc: '体力关加成 +6%', mult: 0.06 },
  },
  {
    id: 'T2',
    name: '雨虾组合',
    members: ['daxia', 'yuge'],
    color: '#38bdf8',
    color2: '#2563eb',
    tag: '脑力 × 运气',
    synergy: { key: 'brain', name: '双核大脑', desc: '脑力关加成 +6%', mult: 0.06 },
  },
  {
    id: 'T3',
    name: '莉莉三木',
    members: ['liyuanjun', 'sanmu'],
    color: '#fbbf24',
    color2: '#d97706',
    tag: '准度 × 反转',
    synergy: { key: 'accuracy', name: '一准一神', desc: '准度关加成 +6%', mult: 0.06 },
  },
];

export const TEAM_MAP = Object.fromEntries(TEAMS.map((t) => [t.id, t]));

export const DYE_COLORS = [
  { key: 'green', name: '原谅绿', hex: '#22c55e' },
  { key: 'blue', name: '精神蓝', hex: '#3b82f6' },
  { key: 'red', name: '爆炸红', hex: '#ef4444' },
];
