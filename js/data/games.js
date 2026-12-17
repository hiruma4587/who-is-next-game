// 《下一个是谁》第二季 35 个正片关卡 + 1 个加赛关卡，按综艺播出顺序原样编排。
// 规则描述整理自节目内容与公开游戏统计；网页版对少量环节做了轻量适配（见 note 字段）。

export const DAYS = [
  {
    day: 1,
    title: '没办法，这一季真的要拼命了！！！',
    goddess: '一只小仙若',
    gameIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  },
  {
    day: 2,
    title: '我 们 今 年 最 牛 的 节 目',
    goddess: '泡芙猫-PuFF',
    gameIds: [11, 12, 13, 14, 15, 16, 17, 18, 19],
    helperId: 100,
  },
  {
    day: 3,
    title: '对不起，这个节目拍不下去了...',
    goddess: '十音Shiyin',
    gameIds: [20, 21, 22, 23, 24, 25, 26],
  },
  {
    day: 4,
    title: '终于结束了，这些丧心病狂的挑战！',
    goddess: '欣小萌',
    gameIds: [27, 28, 29, 30, 31, 32, 33, 34, 35],
  },
];

// cat: 关卡类型标签；attrs: 属性权重（和为 1）；diff: 难度（影响耗时与罚时）
// engine 对应 js/minigames/ 下的玩法引擎：timing（判定条）、rhythm（节奏连击）、mash（连打）、
//   charge（按住蓄力/松手定格）、charge2（先锁定角度再蓄力，双参数）、chance/quiz/wheel/countdown/hidden/memory/duel。
// cfg.failMode 为技巧类关卡的失败机制：
//   streak ：连击清零型——失手从头再来并扣单次罚时，没有次数上限（rhythm 引擎）
//   single ：普通型——失手扣单次罚时后可以继续重试（timing/charge 默认）
//   quota  ：资源配额型——cfg.tries 次机会内需命中 cfg.rounds 次，机会用完才整关失败（飞镖 6 镖内 2、桌球 3 杆）
//   drift  ：状态累积型——每次失手都会让下一次更难（判定区变窄、中心偏移、摆动加快），累计 cfg.maxMiss 次才整关失败
// 判定分档：timing / rhythm / charge / charge2 的判定区中心都是「完美区」，多次完美或全程完美通关时回补倒计时。
// duo: true 表示「组内两人都需完成」的接力关——你先亲手完成自己的部分，通过后队友再亲手完成 TA 的部分
//   （由你代队友操作，判定区/成功率按队友自身属性与特长计算），两人都通过才算过关；通过后你与队友主属性各 +1。
//   其中 duoRounds 给出两回合各自覆盖的 cfg（如吹气球 3+2 个、爱莲说 3+2 句）；duoRelay 表示两人交替出手、共用一个引擎（踢毽子）。
// coop: true 表示双人配合但只算一次行动（一人完成/猜中即通关，如套圈儿、碰撞球、你画我猜、连连看），只需完成一回合。
// 其余关卡（含拔河、十连猜、加赛）由玩家亲手完成。
export const GAMES = [
  // ───────────── 第一天 ─────────────
  {
    id: 1, day: 1, name: '夹纸片', cat: '准度', engine: 'timing', diff: 1,
    attrs: { accuracy: 0.8, stamina: 0.2 }, bonusLabel: '夹取判定区',
    rule: '用头夹住从墙面落下的卡片，一人完成即可。',
    result: '雨哥率先完成',
    cfg: { failMode: 'single', cycle: 1.15, baseZone: 9, zoneGain: 16, marker: '🃏', target: '🙌', prompt: '卡片落下！按「空格」或点按钮，用头夹住它！' },
  },
  {
    id: 2, day: 1, name: '3 个 6', cat: '运气', engine: 'chance', diff: 1,
    attrs: { luck: 1 }, bonusLabel: '单次摇出概率',
    rule: '骰盅内有 3 枚骰子，一人同时摇出 3 个 6 即为成功。',
    result: '雨哥一摇即中',
    cfg: { mode: 'dice3six', baseP: 0.05, pGain: 0.30, rollPenalty: 1.5 },
  },
  {
    id: 3, day: 1, name: '吹气球', cat: '体力', engine: 'mash', diff: 1, duo: true,
    duoDesc: '你吹爆 3 个 → 队友吹爆 2 个（合计 5 个）',
    duoRounds: [{ targets: 3 }, { targets: 2 }],
    attrs: { stamina: 1 }, bonusLabel: '每只气球所需吹气次数',
    rule: '两人合计吹爆 5 个气球。',
    result: '莉莉三木组吹到超时',
    cfg: { targets: 5, baseClicks: 12, clickGain: 6, icon: '🎈', unit: '气球', verb: '吹气', burst: '💥' },
  },
  {
    id: 4, day: 1, name: '爱莲说', cat: '脑力', engine: 'quiz', diff: 2, duo: true,
    duoDesc: '你背 3 句 → 队友背 2 句（组内共 5 句）',
    duoRounds: [{ need: 3 }, { need: 2 }],
    attrs: { brain: 1 }, bonusLabel: '排除错误选项',
    rule: '一组成员一字不落地背诵《爱莲说》全文，组内背诵内容分配方式不作限制。',
    result: '大虾、雨哥轻松过关',
    cfg: { set: 'ailianshuo' },
  },
  {
    id: 5, day: 1, name: '拔河', cat: '对抗', engine: 'tug', diff: 1, special: 'tug',
    attrs: { stamina: 0.85, luck: 0.15 }, bonusLabel: '单次发力',
    rule: '按上一关通关顺序两两拔河，一局定胜负，失败组罚时 30 分钟。',
    result: '父子组胜雨虾，雨虾胜莉莉三木；两个败者组各罚时 30 分钟',
    cfg: { gainBase: 0.026, gainBonus: 0.022, oppBase: 0.09, oppBonus: 0.08, duration: 9 },
  },
  {
    id: 6, day: 1, name: '投乒乓', cat: '准度', engine: 'timing', diff: 1,
    attrs: { accuracy: 1 }, bonusLabel: '入杯判定区',
    rule: '在距离玻璃杯一定距离的位置，把乒乓球弹进玻璃杯（弹出不算，杯中可加水），一人完成即可。',
    cfg: { failMode: 'single', cycle: 1.0, baseZone: 8, zoneGain: 15, marker: '🏓', target: '🥤', prompt: '按下按钮，把乒乓球弹进玻璃杯！' },
  },
  {
    id: 7, day: 1, name: '扔飞镖', cat: '准度', engine: 'timing', diff: 2,
    attrs: { accuracy: 0.9, luck: 0.1 }, bonusLabel: '红心判定区',
    rule: '每组每次 6 个镖，全组累计命中红心 2 次为通关。',
    cfg: { failMode: 'quota', cycle: 0.9, baseZone: 8, zoneGain: 15, rounds: 2, tries: 6, marker: '🎯', target: '🔴', prompt: '6 支飞镖内命中红心 2 次，机会用完才失败！', roundLabel: '命中红心' },
  },
  {
    id: 8, day: 1, name: '呼啦圈', cat: '准度', engine: 'rhythm', diff: 2, duo: true,
    duoDesc: '你连续转 10 个 → 队友连续转 10 个',
    attrs: { accuracy: 0.6, stamina: 0.4 }, bonusLabel: '节奏判定区',
    rule: '用脖子转呼啦圈，连续 10 个不能断，组内两人皆需完成。',
    cfg: { failMode: 'streak', hits: 10, cycle: 1.0, baseZone: 13, zoneGain: 17, marker: '⭕', target: '💫', prompt: '跟着节奏连续转 10 个，不能断！' },
  },
  {
    id: 9, day: 1, name: '数 10s', cat: '脑力', engine: 'countdown', diff: 2,
    attrs: { brain: 0.8, luck: 0.2 }, bonusLabel: '容错区间',
    rule: '心里数十秒，与裁判计时器相差 0.1 秒之内即为通关（即 9.9s～10.1s 区间），每组一人完成即可。',
    note: '网页版：容错区间随脑力加宽',
    cfg: { tolBase: 0.12, tolGain: 0.9 },
  },
  {
    id: 10, day: 1, name: '十连投', cat: '准度', engine: 'rhythm', diff: 2,
    attrs: { accuracy: 1 }, bonusLabel: '投篮判定区',
    rule: '投篮连进 10 个，一人完成即可。',
    result: '雨哥率先完成，啊吗粽随后；莉莉三木未完成，接受染头',
    cfg: { failMode: 'streak', hits: 10, cycle: 0.85, baseZone: 12, zoneGain: 15, marker: '🏀', target: '🥅', prompt: '连续投进 10 个，一个都不能丢！' },
  },

  // ───────────── 第二天 ─────────────
  {
    id: 11, day: 2, name: '十连颠', cat: '准度', engine: 'rhythm', diff: 2,
    attrs: { accuracy: 0.7, stamina: 0.3 }, bonusLabel: '节奏判定区',
    rule: '用乒乓球拍把手连续颠球 15 下，一人完成即可。',
    cfg: { failMode: 'streak', hits: 15, cycle: 0.78, baseZone: 12, zoneGain: 14, marker: '🏓', target: '⚪', prompt: '连颠 15 下，稳住别掉！' },
  },
  {
    id: 12, day: 2, name: '踢毽子', cat: '体力', engine: 'rhythm', diff: 2, duo: true, duoRelay: true,
    duoDesc: '共 10 次交替接力：你一下、队友一下，每次都按当前出手者的属性判定',
    attrs: { stamina: 0.6, accuracy: 0.4 }, bonusLabel: '节奏判定区',
    rule: '两人互相踢毽子 5 个来回，共 10 次。',
    result: '莉莉三木组放弃，罚时 30 分钟',
    cfg: { failMode: 'streak', hits: 10, cycle: 0.95, baseZone: 12, zoneGain: 15, marker: '🪶', target: '👟', prompt: '你一脚我一脚，交替 10 次不能断！' },
  },
  {
    id: 13, day: 2, name: '套圈儿', cat: '准度', engine: 'timing', diff: 1, coop: true,
    attrs: { accuracy: 0.9, luck: 0.1 }, bonusLabel: '套中判定区',
    rule: '组内两人隔开一定距离，一人投掷呼啦圈套中队友即为通关。',
    cfg: { failMode: 'single', cycle: 1.15, baseZone: 9, zoneGain: 15, marker: '⭕', target: '🙋', prompt: '按下按钮，把呼啦圈套到队友身上！' },
  },
  {
    id: 14, day: 2, name: '扑克牌', cat: '运气', engine: 'chance', diff: 2,
    attrs: { luck: 1 }, bonusLabel: '抽中概率',
    rule: '先任意指定一张扑克牌，然后在一整套扑克牌中抽取一张，符合则通关，不符则放回所抽牌重新进行指定、抽取。',
    note: '网页版：指定一个花色，抽中同花色即通关',
    cfg: { mode: 'card', baseP: 0.26, pGain: 0.38, rollPenalty: 1.5 },
  },
  {
    id: 15, day: 2, name: '桌球', cat: '准度', engine: 'charge', diff: 3,
    attrs: { accuracy: 0.9, brain: 0.1 }, bonusLabel: '进球判定区',
    rule: '发射白球，在长边、短边两次反弹后，使球桌长边中心洞边上的黑球被撞进该洞，一人完成即可。',
    note: '网页版：按住空格蓄力、松手出杆，限 3 杆',
    cfg: { failMode: 'quota', chargeCycle: 1.25, baseZone: 9, zoneGain: 16, rounds: 1, tries: 3, unit: '力度', releaseVerb: '出杆', marker: '⚪', target: '🎱', prompt: '按住空格蓄力，松手出杆——让白球两库反弹把黑球撞进洞！' },
  },
  {
    id: 16, day: 2, name: '唱童话', cat: '准度', engine: 'timing', diff: 1,
    attrs: { accuracy: 0.5, stamina: 0.3, luck: 0.2 }, bonusLabel: 'SSS 判定区',
    rule: '组内完成一次全民 K 歌演唱《童话》评分到 SSS。',
    cfg: { failMode: 'single', cycle: 1.35, baseZone: 8, zoneGain: 16, marker: '🎤', target: '🎵', prompt: '高潮来了！在音准最佳处按下，飙到 SSS！' },
  },
  {
    id: 17, day: 2, name: '钓鱼', cat: '运气', engine: 'timing', diff: 2,
    attrs: { luck: 0.7, accuracy: 0.3 }, bonusLabel: '咬钩判定区',
    rule: '每组钓到一条鱼即可。',
    result: '无人通关 → 全体加时 30 分钟',
    cfg: { failMode: 'drift', cycle: 1.6, baseZone: 7, zoneGain: 15, maxMiss: 5, driftShrink: 0.88, driftShift: 14, driftSpeed: 0.05, driftHint: '鱼越来越警觉：判定区变窄、偏移、摆动加快', marker: '🎣', target: '🐟', prompt: '盯紧浮漂，下沉的一瞬间立刻收竿！' },
  },
  {
    id: 18, day: 2, name: '纸飞机', cat: '准度', engine: 'charge2', diff: 1,
    attrs: { accuracy: 0.7, brain: 0.3 }, bonusLabel: '穿窗判定区',
    rule: '折一个纸飞机穿过小窗口，一人完成即可。',
    note: '网页版：先按一下锁定出手角度，再按住蓄力、松手掷出',
    cfg: { failMode: 'single', angleCycle: 1.1, angleBaseZone: 20, angleZoneGain: 18, chargeCycle: 1.3, baseZone: 10, zoneGain: 16, angleMarker: '🧭', angleTarget: '📐', angleUnit: '角度', unit: '力度', releaseVerb: '掷出', marker: '✈️', target: '🪟', prompt: '先锁定角度，再按住蓄力、松手掷出纸飞机！' },
  },
  {
    id: 19, day: 2, name: '扔水瓶', cat: '准度', engine: 'rhythm', diff: 3,
    attrs: { accuracy: 0.6, luck: 0.4 }, bonusLabel: '节奏判定区',
    rule: '上扔水瓶旋转 360 度，连续直立落地 5 次即为通关。',
    result: '限时无人通关 → 触发「秒杀版扔水瓶」决胜',
    cfg: { failMode: 'streak', hits: 5, cycle: 1.0, baseZone: 11, zoneGain: 15, marker: '🍶', target: '✨', prompt: '连续 5 次稳稳立住，手感来了！' },
  },

  // ───────────── 第三天 ─────────────
  {
    id: 20, day: 3, name: '十连猜', cat: '运气', engine: 'chance', diff: 3, special: 'duel',
    attrs: { luck: 0.8, brain: 0.2 }, bonusLabel: '单次猜中概率',
    rule: '组间对抗，连续 10 次猜对骰子在哪只手即为通过，失败组需罚时 30 分钟。',
    result: '难度过大，经协商父子组失败罚时；莉莉三木放弃罚时 30 分钟',
    note: '网页版：你过关后，对手若挑战失败将被罚时 30 分钟',
    cfg: { mode: 'handStreak', rounds: 10, baseP: 0.66, pGain: 0.26 },
  },
  {
    id: 21, day: 3, name: '叠 5 层', cat: '准度', engine: 'timing', diff: 3,
    attrs: { accuracy: 0.8, brain: 0.2 }, bonusLabel: '叠放判定区',
    rule: '将纸牌叠五层高，每组一人完成即可。',
    result: '雨哥率先完成，哲别其次，莉莉三木卡关',
    cfg: { failMode: 'drift', cycle: 1.05, baseZone: 9, zoneGain: 15, maxMiss: 5, driftShrink: 0.88, driftShift: 16, driftSpeed: 0.05, driftHint: '手越来越抖：判定区变窄、偏移、加快', marker: '🃏', target: '🏗️', prompt: '屏住呼吸，把牌稳稳叠上去！' },
  },
  {
    id: 22, day: 3, name: '转到你', cat: '运气', engine: 'wheel', diff: 2, duo: true,
    duoDesc: '你转 1 次 → 队友转 1 次（组内 2 人皆需停在纸片区内）',
    duoRounds: [{ rounds: 1 }, { rounds: 1 }],
    attrs: { luck: 0.6, accuracy: 0.4 }, bonusLabel: '纸片宽度（判定区）',
    rule: '成员在大圆桌的非旋转面放置纸片，裁判旋转贴有箭头的玻璃旋转面；旋转停止时箭头留在纸片宽度内即为通关，组内 2 人皆需完成。',
    cfg: { rounds: 2, baseZone: 14, zoneGain: 26, cycle: 1.25 },
  },
  {
    id: 23, day: 3, name: '碰撞球', cat: '准度', engine: 'timing', diff: 2, coop: true,
    attrs: { accuracy: 1 }, bonusLabel: '击中判定区',
    rule: '两人间隔 3m，一人上抛乒乓球，另一人投掷乒乓球在空中击中该球即为通关。',
    cfg: { failMode: 'single', cycle: 1.15, baseZone: 8, zoneGain: 15, marker: '🏓', target: '⚪', prompt: '两球在空中相遇！抓住这一瞬！' },
  },
  {
    id: 24, day: 3, name: '找东西', cat: '运气', engine: 'hidden', diff: 3,
    attrs: { luck: 0.6, brain: 0.4 }, bonusLabel: '直觉探测范围',
    rule: '找到裁判在别墅内藏的迷你芭比鞋，每组找到 3 个中的 1 个即为通关。',
    result: '雨哥率先找到；哲别&啊吗粽同时找到剩余两个',
    note: '网页版：点错一次罚时 0.8 分钟，最多点 4 次',
    cfg: { cells: 25, tries: 4, missPenalty: 0.8 },
  },
  {
    id: 25, day: 3, name: '你画我猜', cat: '脑力', engine: 'quiz', diff: 2, coop: true,
    attrs: { brain: 1 }, bonusLabel: '排除错误选项',
    rule: '同组一人画裁判给定的词、一人猜，作画者不能用语言、肢体动作，猜中即通关。',
    result: '名场面答案：波涛汹涌',
    cfg: { set: 'drawguess' },
  },
  {
    id: 26, day: 3, name: '猜点数', cat: '运气', engine: 'chance', diff: 2, duo: true,
    duoDesc: '你猜 1 次 → 队友猜 1 次（各自猜自己的骰盅，都猜对才通过）',
    duoRounds: [{ rounds: 1 }, { rounds: 1 }],
    attrs: { luck: 1 }, bonusLabel: '猜中概率',
    rule: '每个骰盅有 3 个骰子，组内两人连续猜对各自骰子点数总和即可通关。',
    note: '网页版：猜大小（大 11-18 / 小 3-10）',
    cfg: { mode: 'diceSum', rounds: 2, baseP: 0.5, pGain: 0.32 },
  },

  // ───────────── 第四天 · 大结局 ─────────────
  {
    id: 27, day: 4, name: '擦边球', cat: '准度', engine: 'timing', diff: 2,
    attrs: { accuracy: 1 }, bonusLabel: '击出判定区',
    rule: '圆形区域圆心放置黑球，黑球上放置硬币，在圈外发射白球，将硬币打出圈外即为通关，硬币压线不算过关。',
    result: '徐大虾不仅率先完成，甚至让硬币进洞了',
    cfg: { failMode: 'single', cycle: 1.1, baseZone: 8, zoneGain: 15, marker: '⚪', target: '🪙', prompt: '把硬币干净利落地打出圈外！' },
  },
  {
    id: 28, day: 4, name: '高空投篮', cat: '准度', engine: 'charge', diff: 2,
    attrs: { accuracy: 0.9, stamina: 0.1 }, bonusLabel: '空心判定区',
    rule: '在二楼阳台投篮投中一楼的篮球框，每组进 1 个即可。',
    note: '网页版：按住空格蓄力，松手出手',
    cfg: { failMode: 'single', chargeCycle: 1.2, baseZone: 9, zoneGain: 16, rounds: 1, unit: '力度', releaseVerb: '出手', marker: '🏀', target: '🥅', prompt: '按住蓄力，松手投篮——一道弧线空心入网！' },
  },
  {
    id: 29, day: 4, name: '掷壶', cat: '准度', engine: 'charge', diff: 2,
    attrs: { accuracy: 0.9, luck: 0.1 }, bonusLabel: '入瓶判定区',
    rule: '坐在沙发上把笔旋转 180 度向前扔进有一定距离的细口水瓶，每组扔中 1 个即可。',
    note: '网页版：按住空格蓄力，松手掷出',
    cfg: { failMode: 'single', chargeCycle: 1.0, baseZone: 9, zoneGain: 16, rounds: 1, unit: '力度', releaseVerb: '掷出', marker: '🖊️', target: '🍶', prompt: '按住蓄力，松手把笔掷进瓶口！' },
  },
  {
    id: 30, day: 4, name: '打水漂', cat: '准度', engine: 'charge2', diff: 2,
    attrs: { accuracy: 0.8, stamina: 0.2 }, bonusLabel: '漂移判定区',
    rule: '一次连续打出 5 个水漂，每组完成 1 次即可。',
    note: '网页版：先按一下锁定入水角度，再按住蓄力、松手掷出',
    cfg: { failMode: 'single', angleCycle: 1.0, angleBaseZone: 22, angleZoneGain: 18, chargeCycle: 1.2, baseZone: 11, zoneGain: 16, angleMarker: '🧭', angleTarget: '📐', angleUnit: '入水角', unit: '初速度', releaseVerb: '掷出', marker: '🪨', target: '💦', prompt: '先锁定入水角度，再蓄力掷出——一、二、三、四、五个水漂！' },
  },
  {
    id: 31, day: 4, name: '吹杯子', cat: '运气', engine: 'charge', diff: 3,
    attrs: { accuracy: 0.5, luck: 0.5 }, bonusLabel: '吹入判定区',
    rule: '手持两个相套的杯子，将上方的杯子吹到前方放置的装水塑料杯中，每组完成 1 次即可。',
    result: '仅三木完成；雨虾、父子组放弃',
    note: '网页版：按住空格蓄气，松手吹出',
    cfg: { failMode: 'single', chargeCycle: 1.3, baseZone: 10, zoneGain: 16, rounds: 1, unit: '气息', releaseVerb: '吹出', marker: '🥤', target: '💧', prompt: '按住空格蓄气，松手把杯子吹进装水杯里！' },
  },
  {
    id: 32, day: 4, name: '连连看', cat: '脑力', engine: 'memory', diff: 3, coop: true,
    attrs: { brain: 1 }, bonusLabel: '记忆预览时长',
    rule: '组内两人将 26 张牌（A～K 各 2 张）按照 A～K 对应的顺序翻开。',
    result: '力元君&三木停留在此关',
    note: '网页版：4 组 8 张牌，按 A→A→B→B→C→C→D→D 翻开',
    cfg: { ranks: 4, previewBase: 2.2, previewGain: 2.4, mistakes: 2 },
  },
  {
    id: 33, day: 4, name: '夹骰子', cat: '准度', engine: 'timing', diff: 2,
    attrs: { accuracy: 0.8, luck: 0.2 }, bonusLabel: '夹取判定区',
    rule: '把骰子扔到空中，用筷子夹住，一人完成即可。',
    cfg: { failMode: 'drift', cycle: 0.85, baseZone: 7, zoneGain: 14, maxMiss: 5, driftShrink: 0.86, driftShift: 14, driftSpeed: 0.06, driftHint: '骰子越抛越快：判定区变窄、偏移、加速', marker: '🎲', target: '🥢', prompt: '骰子抛起来了，一筷子夹住！' },
  },
  {
    id: 34, day: 4, name: '停在这', cat: '准度', engine: 'charge', diff: 3,
    attrs: { accuracy: 0.9, brain: 0.1 }, bonusLabel: '停靠判定区',
    rule: '在桌面上滚动乒乓球使之停在对面的两条线之间，一人通关即可。',
    note: '网页版：按住空格蓄力，松手推球',
    cfg: { failMode: 'single', chargeCycle: 1.25, baseZone: 9, zoneGain: 16, rounds: 1, unit: '力度', releaseVerb: '推杆', marker: '🏓', target: '↔️', prompt: '按住蓄力，松手推出——让球刚好停在两条线之间！' },
  },
  {
    id: 35, day: 4, name: '砸水瓶', cat: '准度', engine: 'timing', diff: 2,
    attrs: { accuracy: 0.8, stamina: 0.2 }, bonusLabel: '全倒判定区',
    rule: '在一定距离外手扔足球，将 9 个水瓶全部击倒即可。',
    result: '徐大虾通过！雨虾组合成为第二季通关王',
    cfg: { failMode: 'single', cycle: 1.15, baseZone: 8, zoneGain: 15, marker: '⚽', target: '🧴', prompt: '大力出奇迹，把 9 个水瓶全部击倒！' },
  },

  // ───────────── 加赛（第二天限时无人通过第 19 关时触发） ─────────────
  {
    id: 100, day: 2, name: '秒杀版·扔水瓶', cat: '加赛', engine: 'sudden', diff: 2, helper: true, special: 'sudden', duo: true,
    duoDesc: '你扔 1 投 → 队友扔 1 投（两次都立住才通过）',
    attrs: { accuracy: 0.6, luck: 0.4 }, bonusLabel: '立住判定区',
    rule: '6 人按次序轮流扔水瓶，每人一次；组内两人都完成即小组通过，最后未通过的小组接受当天惩罚。',
    result: '啊吗粽、哲别、三木、大虾、莉莉完成，雨哥未完成 → 雨虾染头',
    cfg: { cycle: 1.0, baseZone: 7, zoneGain: 16, marker: '🍶', target: '✨', prompt: '一球定生死！看准时机松手！' },
  },
];

export const GAME_MAP = Object.fromEntries(GAMES.map((g) => [g.id, g]));

export function getGame(id) {
  return GAME_MAP[id];
}

export function gamesForDay(day) {
  return DAYS[day - 1].gameIds.map(getGame);
}

export function dayConfig(day) {
  return DAYS[day - 1];
}

export function primaryAttr(game) {
  return Object.entries(game.attrs).sort((a, b) => b[1] - a[1])[0][0];
}

export function isDuo(game) {
  return !!(game && game.duo);
}

export function isCoop(game) {
  return !!(game && game.coop);
}

// 双人关某一回合（0 = 你，1 = 队友）实际使用的小游戏配置：按 duoRounds 覆盖 cfg 字段
export function roundGame(game, turn = 0) {
  const r = Array.isArray(game.duoRounds) ? game.duoRounds[turn] : null;
  return r ? { ...game, cfg: { ...(game.cfg || {}), ...r } } : game;
}

export function attrWeightsText(game) {
  const NAMES = { stamina: '体力', accuracy: '准度', brain: '脑力', luck: '运气' };
  return Object.entries(game.attrs)
    .map(([k, v]) => `${NAMES[k]} ${Math.round(v * 100)}%`)
    .join(' · ');
}

export const TOTAL_GAMES = GAMES.filter((g) => !g.helper).length;
