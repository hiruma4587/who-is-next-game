import test from 'node:test';
import assert from 'node:assert/strict';

import { GAMES, GAME_MAP, DAYS, gamesForDay, primaryAttr, TOTAL_GAMES, isDuo, isCoop, roundGame } from '../js/data/games.js';
import { PERFECT_RATIO, judgeTier, perfectRefund, driftZone, driftCycle, quotaLeft, quotaFailed } from '../js/minigames/util.js';
import { shuffle } from '../js/ui/dom.js';
import { CHARACTERS, TEAMS, TEAM_MAP, CHARACTER_LIST } from '../js/data/characters.js';
import { QUIZ_SETS } from '../js/data/quizzes.js';
import {
  teamStat,
  gameStat,
  charStat,
  gameStatForChar,
  charEffectiveStats,
  applyGrowth,
  effectiveStats,
  memberAttr,
} from '../js/core/stats.js';
import {
  Season,
  DayRace,
  DAY_LIMIT,
  GIVE_UP_COST,
  mulberry32,
  formatClock,
  OVERTIME,
} from '../js/core/race.js';

test('关卡数据：第二季 35 关 + 1 个加赛，按综艺顺序编排', () => {
  assert.equal(TOTAL_GAMES, 35);
  assert.equal(GAMES.length, 36);
  assert.deepEqual(DAYS.map((d) => d.gameIds.length), [10, 9, 7, 9]);
  const ordered = DAYS.flatMap((d) => d.gameIds);
  assert.deepEqual(ordered, Array.from({ length: 35 }, (_, i) => i + 1));
  // 抽查顺序与综艺一致
  assert.equal(GAME_MAP[1].name, '夹纸片');
  assert.equal(GAME_MAP[4].name, '爱莲说');
  assert.equal(GAME_MAP[5].name, '拔河');
  assert.equal(GAME_MAP[10].name, '十连投');
  assert.equal(GAME_MAP[11].name, '十连颠');
  assert.equal(GAME_MAP[17].name, '钓鱼');
  assert.equal(GAME_MAP[20].name, '十连猜');
  assert.equal(GAME_MAP[24].name, '找东西');
  assert.equal(GAME_MAP[26].name, '猜点数');
  assert.equal(GAME_MAP[27].name, '擦边球');
  assert.equal(GAME_MAP[32].name, '连连看');
  assert.equal(GAME_MAP[35].name, '砸水瓶');
  assert.equal(GAME_MAP[100].name, '秒杀版·扔水瓶');

  for (const g of GAMES) {
    const sum = Object.values(g.attrs).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${g.name} attrs sum = ${sum}`);
    assert.ok(['stamina', 'accuracy', 'brain', 'luck'].includes(primaryAttr(g)));
    assert.ok(g.rule.length > 4);
    assert.ok(g.engine);
  }
});

test('题库：爱莲说与你画我猜每题都有正确答案', () => {
  for (const set of Object.values(QUIZ_SETS)) {
    assert.ok(set.questions.length >= 5);
    for (const q of set.questions) {
      assert.equal(q.options.length, 4);
      assert.ok(q.options.includes(q.answer));
      assert.equal(new Set(q.options).size, 4);
    }
  }
});

test('人物属性：六位 UP 主初始属性符合人设特长', () => {
  assert.equal(CHARACTER_LIST.length, 6);
  assert.equal(TEAMS.length, 3);
  assert.equal(CHARACTERS.liyuanjun.base.accuracy, 95);
  assert.equal(CHARACTERS.zhebie.base.stamina, 93);
  assert.equal(CHARACTERS.daxia.base.brain, 92);
  assert.equal(CHARACTERS.sanmu.base.luck, 90);
  assert.ok(CHARACTERS.liyuanjun.base.luck < 50, '力元君非酋');
  assert.ok(CHARACTERS.yuge.base.brain >= 90);
  // 每队 2 人、覆盖 6 人
  const all = TEAMS.flatMap((t) => t.members).sort();
  assert.deepEqual(all, Object.keys(CHARACTERS).sort());
});

test('属性加成：特长 / 羁绊 / 逆风 / 成长 均生效', () => {
  const mkTeam = (id) => {
    const def = TEAM_MAP[id];
    return { def, growth: {}, buffs: {}, failStreak: 0, trailing: false, raceElapsed: 100 };
  };
  // 雨虾组合：脑力吃「规则漏洞 +12%」与「双核大脑 +6%」
  const t2 = mkTeam('T2');
  const brain = teamStat(t2, 'brain');
  assert.ok(brain.value > 100, `T2 brain = ${brain.value}`);
  assert.ok(brain.mults.some((m) => m.label === '规则漏洞'));
  assert.ok(brain.mults.some((m) => m.label === '双核大脑'));

  // 莉莉三木：准度吃「暗影射手 +12%」与「一准一神 +6%」
  const t3 = mkTeam('T3');
  const acc = teamStat(t3, 'accuracy');
  assert.ok(acc.mults.some((m) => m.label === '暗影射手'));
  assert.ok(acc.value > 95);

  // 三木「在场的神」：垫底时全属性 +15%
  const t3Calm = teamStat(t3, 'stamina').value;
  t3.trailing = true;
  const t3Trailing = teamStat(t3, 'stamina').value;
  assert.ok(t3Trailing > t3Calm * 1.14, `${t3Calm} -> ${t3Trailing}`);

  // 啊吗粽「开天辟地」：前 60 分钟额外 +8%，60 分钟后消失
  const t1 = mkTeam('T1');
  t1.raceElapsed = 10;
  const early = teamStat(t1, 'accuracy').value;
  t1.raceElapsed = 61;
  const late = teamStat(t1, 'accuracy').value;
  assert.ok(early > late);
  assert.ok(Math.abs(early / late - 1.08) < 0.01);

  // 雨哥「正态分布」：运气关连败加成递增
  const t2b = mkTeam('T2');
  const l0 = teamStat(t2b, 'luck').value;
  t2b.failStreak = 1;
  const l1 = teamStat(t2b, 'luck').value;
  t2b.failStreak = 2;
  const l2 = teamStat(t2b, 'luck').value;
  t2b.failStreak = 10;
  const l10 = teamStat(t2b, 'luck').value;
  assert.ok(l1 > l0 && l2 > l1);
  assert.ok(Math.abs(l10 / l0 - 1.36) < 0.01, '正态分布最多 +36%');

  // 过关成长：主属性 +1
  const before = memberAttr('daxia', 'brain', t2).value;
  applyGrowth(t2, GAME_MAP[4], 1);
  const after = memberAttr('daxia', 'brain', t2).value;
  assert.equal(after - before, 1);

  const st = gameStat(t2, GAME_MAP[4]);
  assert.equal(st.primary, 'brain');
  assert.ok(st.bonus > 1);
  const eff = effectiveStats(t2);
  assert.equal(Object.keys(eff).length, 4);
});

test('完整赛季模拟：AI 竞速 — 每天 3 小时、产生排名与惩罚、四天结算', () => {
  const season = new Season({ playerTeamId: 'T2', rng: mulberry32(20211201) });
  for (let d = 0; d < 4; d++) {
    const race = season.startDay(d);
    race.fastForward();
    const res = race.result;
    assert.ok(res, 'day result exists');
    assert.equal(res.ranking.length, 3);
    assert.ok(res.punishedTeamId);
    assert.equal(race.ended, true);
    // 玩家没做任何操作：通关数必然为 0
    const pRank = res.ranking.find((r) => r.isPlayer);
    assert.equal(pRank.cleared, 0);
    for (const r of res.ranking) {
      assert.ok(r.cleared <= race.games.length);
      assert.ok(r.idx <= race.games.length);
    }
  }
  assert.equal(season.history.length, 4);
  const ranking = season.finalRanking();
  assert.equal(ranking.length, 3);
  // AI 队伍总通关数应该在合理区间
  for (const st of season.teams) {
    const sum = st.dayResults.reduce((s, r) => s + r.cleared, 0);
    assert.equal(st.seasonCleared, sum);
    if (!st.isPlayer) {
      assert.ok(sum >= 8 && sum <= 35, `${st.id} seasonCleared=${sum}`);
    }
  }
  const champion = season.champion();
  assert.ok(champion.seasonCleared >= 10);
});

test('玩家流程：通关 / 失败罚时 / 放弃 / 拔河 / 成长', () => {
  const season = new Season({ playerTeamId: 'T1', rng: mulberry32(7) });
  const race = season.startDay(0);
  const p = race.player;

  // 初始时间
  assert.equal(p.timeLeft, DAY_LIMIT);
  assert.equal(race.playerGame.id, 1);

  // 失败：第一次失败不罚时（队里没有大虾）→ 正常罚时
  const f1 = race.playerFailCurrent(4);
  assert.equal(f1.penalty, 4);
  assert.equal(p.timeLeft, DAY_LIMIT - 4);
  assert.equal(p.failStreak, 1);

  // 通关第 1 关
  const cleared = race.playerClearCurrent();
  assert.equal(cleared.game.id, 1);
  assert.equal(p.idx, 1);
  assert.equal(p.clearedIds.length, 1);
  assert.equal(race.playerGame.id, 2);
  assert.equal(p.failStreak, 0);
  // 成长：只成长玩家操控的角色（准度 +1，夹纸片主属性为准度），队友不吃成长
  assert.equal(p.growth.zhebie.accuracy, 1);
  assert.equal(p.growth.amazong, undefined);

  // 放弃第 2 关
  const ok = race.playerGiveUp();
  assert.equal(ok, true);
  assert.equal(p.gaveUpUsed, true);
  assert.equal(p.timeLeft, DAY_LIMIT - 4 - GIVE_UP_COST);
  assert.equal(p.idx, 2);
  // 同一天不能放弃第二次
  assert.equal(race.playerGiveUp(), false);
  // 放弃只跳过当前这一关，后续关卡照常继续
  assert.equal(race.playerGame.id, 3, '放弃第 2 关后，第 3 关照常继续');
  assert.equal(p.idx, 2, '放弃只让进度前进 1 关');
  // 每天 1 次：第二天放弃次数重置
  assert.equal(season.startDay(1).player.gaveUpUsed, false, '新的一天放弃机会重置');

  // 连过 2、3、4 关 → 自动通过第 5 关拔河节点，进入第 6 关；对手到达拔河节点后挂起玩家对阵
  race.playerClearCurrent(); // 3
  race.playerClearCurrent(); // 4（随后自动跨过拔河节点）
  assert.equal(race.playerGame.id, 6, '拔河后进入第 6 关投乒乓');
  let waitGuard = 0;
  while (!race.tug.pending && !race.ended && waitGuard++ < 200) race.tick(2);
  assert.ok(race.tug.pending, '拔河应有玩家对局待进行');
  assert.ok(p.clearedIds.includes(5), '通过拔河节点计入通关');
  const opp = race.teamMap[race.tug.pending.opponentId];
  assert.ok(opp && !opp.isPlayer);
  const oppBefore = opp.timeLeft;
  race.applyPlayerTug(true);
  assert.equal(opp.timeLeft, Math.max(0, oppBefore - 30), '对手输掉拔河罚时 30 分钟');

  // 模拟玩家高光：一直通关直到结束
  let guard = 0;
  while (!race.ended && guard++ < 50) {
    if (race.tug.pending) {
      race.applyPlayerTug(true);
      continue;
    }
    race.tick(6);
    if (race.ended) break;
    const g = race.playerGame;
    if (!g) break;
    if (g.special === 'tug') {
      race.playerClearCurrent();
      continue;
    }
    race.playerClearCurrent();
  }
  if (!race.ended) race.fastForward();
  assert.ok(race.result);
  const pRank = race.result.ranking.find((r) => r.isPlayer);
  assert.equal(pRank.cleared, 9, '放弃 1 关，其余 9 关（含 10 个编号中的 9 个可通关关卡）全部通过');
  // 玩家应该排第一
  assert.equal(race.result.ranking[0].isPlayer, true);
  // 第一天的惩罚不是玩家
  assert.notEqual(race.result.punishedTeamId, 'T1');
});

test('罚时扣减当天 3 小时倒计时，倒计时归零立即结束当天', () => {
  const season = new Season({ playerTeamId: 'T1', rng: mulberry32(21) });
  const race = season.startDay(0);
  const p = race.player;
  // 放弃/失误/失败的罚时都直接作用于同一个 timeLeft（当天 3 小时倒计时）
  race.applyPenalty(p, GIVE_UP_COST);
  assert.equal(p.timeLeft, DAY_LIMIT - GIVE_UP_COST);
  const beforeFail = p.timeLeft;
  const f = race.playerFailCurrent(4);
  assert.equal(f.penalty, 4);
  assert.equal(p.timeLeft, beforeFail - 4);
  assert.equal(race.ended, false);
  // 倒计时一旦归零，当天竞速立即结束并产出结算
  let guard = 0;
  while (!race.ended && guard++ < 10) race.tick(60);
  assert.equal(p.timeLeft, 0);
  assert.equal(race.ended, true, '倒计时归零后当天应立即结束');
  assert.ok(race.result, '应产出当天结算结果');
  assert.equal(race.result.dayNumber, 1);
});

test('徐大虾规则漏洞：每天第一次失败不罚时；哲别体力关罚时 -1', () => {
  const season = new Season({ playerTeamId: 'T2', rng: mulberry32(11) });
  const race = season.startDay(0);
  const p = race.player;
  // 第 1 关夹纸片主属性准度 → 正常罚时 4，但大虾首次失败免罚
  const r1 = race.playerFailCurrent(4);
  assert.equal(r1.penalty, 0);
  assert.equal(r1.free, true);
  assert.equal(p.timeLeft, DAY_LIMIT);
  // 第二次失败正常罚时
  const r2 = race.playerFailCurrent(4);
  assert.equal(r2.penalty, 4);
  assert.equal(r2.free, false);
  assert.equal(p.timeLeft, DAY_LIMIT - 4);

  // 哲别队：吹气球（主属性体力）失败罚时 -1
  const season2 = new Season({ playerTeamId: 'T1', rng: mulberry32(12) });
  const race2 = season2.startDay(0);
  race2.playerClearCurrent(); // 1
  race2.playerClearCurrent(); // 2
  assert.equal(race2.playerGame.id, 3);
  const before = race2.player.timeLeft;
  const rf = race2.playerFailCurrent(4);
  assert.equal(rf.penalty, 3);
  assert.equal(race2.player.timeLeft, before - 3);
});

test('第二天加时与秒杀版加赛', () => {
  const season = new Season({ playerTeamId: 'T3', rng: mulberry32(99) });
  const race = season.startDay(1); // 第二天
  assert.equal(race.dayNumber, 2);
  // 手动制造“三小时到、无人过 17 关钓鱼”：清空所有通关记录
  for (const t of race.teams) {
    t.clearedIds = [];
    t.idx = 0;
    t.finished = false;
  }
  race.player.timeLeft = 2;
  race.tick(2);
  assert.equal(race.overtimeUsed, true, '无人钓到鱼应触发全体加时');
  assert.equal(race.player.timeLeft, OVERTIME, '玩家获得 30 分钟加时');
  assert.equal(race.ended, false);
  // 加时用完后结算，且无人通过 19 关 → 需要秒杀加赛
  race.tick(OVERTIME);
  assert.equal(race.ended, true);
  assert.ok(race.result);
  assert.equal(race.result.overtimeUsed, true);
  assert.equal(race.result.suddenNeeded, true);
  // 加赛：玩家通过，T1 失败，T2 通过 → 最后一名是 T1
  const res = race.applySuddenDeath({ T1: false, T2: true, T3: true });
  assert.equal(res.punishedTeamId, 'T1');
  assert.equal(res.ranking[2].teamId, 'T1');
});

test('十连猜对抗与 AI 加赛模拟', () => {
  const season = new Season({ playerTeamId: 'T2', rng: mulberry32(5) });
  const race = season.startDay(2); // 第三天
  // 推进玩家到第 20 关：直接跳过前 19 关
  race.player.idx = race.games.findIndex((g) => g.id === 20);
  const duel = race.resolveHandDuel();
  assert.ok(duel);
  assert.ok(['T1', 'T3'].includes(duel.rivalId));
  assert.equal(typeof duel.rivalPassed, 'boolean');
  // AI 秒杀加赛模拟结果类型
  const pass = race.simulateSuddenAI(race.teamMap.T1);
  assert.equal(typeof pass, 'boolean');
});

test('耐力：200 个随机种子快速模拟不崩溃，且数值稳定', () => {
  const totals = [];
  for (let seed = 1; seed <= 200; seed++) {
    const season = new Season({ playerTeamId: 'T2', rng: mulberry32(seed) });
    for (let d = 0; d < 4; d++) {
      const race = season.startDay(d);
      race.fastForward();
    }
    const rank = season.finalRanking();
    assert.equal(rank.length, 3);
    assert.ok(rank[0].seasonCleared >= rank[1].seasonCleared);
    totals.push(rank[0].seasonCleared);
  }
  const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
  assert.ok(avg > 18 && avg < 35, `champion avg = ${avg}`);
});

test('时钟格式化', () => {
  assert.equal(formatClock(180), '03:00:00');
  assert.equal(formatClock(95.5), '01:35:30');
  assert.equal(formatClock(0), '00:00:00');
});

test('双人关标记：7 个接力关（你 + 队友各一回合）与 4 个双人配合一次关', () => {
  // 需要两人各自通过：吹气球、爱莲说、呼啦圈、踢毽子、转到你、猜点数、加赛
  assert.deepEqual(GAMES.filter((g) => isDuo(g)).map((g) => g.id), [3, 4, 8, 12, 22, 26, 100]);
  // 只需双人配合一次行动：套圈儿、碰撞球、你画我猜、连连看
  assert.deepEqual(GAMES.filter((g) => isCoop(g)).map((g) => g.id), [13, 23, 25, 32]);
  // 拔河、十连猜之外的单人代表关卡既不是接力关也不是配合关
  assert.equal(isDuo(GAME_MAP[1]), false);
  assert.equal(isCoop(GAME_MAP[1]), false);
  assert.equal(isDuo(GAME_MAP[5]), false);
  assert.equal(isDuo(GAME_MAP[20]), false);
  assert.equal(isDuo(GAME_MAP[100]), true);
});

test('选人：只操作一名角色，属性按本人 + 特长 + 羁绊计算', () => {
  const s = new Season({ playerCharId: 'liyuanjun', rng: mulberry32(3) });
  assert.equal(s.playerCharId, 'liyuanjun');
  assert.equal(s.playerTeamId, 'T3');
  assert.equal(s.teammateId, 'sanmu');
  assert.equal(s.player.id, 'T3');

  // 任选一名角色都能正确定位队伍与队友
  for (const [charId, teamId] of [
    ['daxia', 'T2'],
    ['yuge', 'T2'],
    ['zhebie', 'T1'],
    ['amazong', 'T1'],
    ['liyuanjun', 'T3'],
    ['sanmu', 'T3'],
  ]) {
    const x = new Season({ playerCharId: charId, rng: mulberry32(1) });
    assert.equal(x.playerTeamId, teamId);
    assert.ok(x.teammateId && x.teammateId !== charId);
    assert.ok(TEAM_MAP[teamId].members.includes(x.teammateId));
  }

  const mkRuntime = (charId) => {
    const x = new Season({ playerCharId: charId, rng: mulberry32(9) });
    return { def: x.player.def, growth: {}, buffs: {}, failStreak: 0, trailing: false, raceElapsed: 100 };
  };
  // 力元君：准度 95 × (1 + 暗影射手 0.12 + 一准一神 0.06) = 112.1
  const lAcc = charStat(mkRuntime('liyuanjun'), 'liyuanjun', 'accuracy');
  assert.ok(Math.abs(lAcc.value - 112.1) < 0.2, `liyuanjun accuracy = ${lAcc.value}`);
  assert.ok(lAcc.mults.some((m) => m.label === '暗影射手'));
  assert.ok(lAcc.mults.some((m) => m.label === '一准一神'));
  // 大虾：脑力 92 × 规则漏洞 1.12 × 双核大脑 1.06
  const dBrain = charStat(mkRuntime('daxia'), 'daxia', 'brain');
  assert.ok(dBrain.value > 105, `daxia brain = ${dBrain.value}`);
  // 三木：垫底时全属性 +15%
  const sanmuRt = mkRuntime('sanmu');
  const calm = charStat(sanmuRt, 'sanmu', 'stamina').value;
  sanmuRt.trailing = true;
  const trailing = charStat(sanmuRt, 'sanmu', 'stamina').value;
  assert.ok(Math.abs(trailing / calm - 1.15) < 0.01);
  // 啊吗粽：前 60 分钟 +8%
  const aRt = mkRuntime('amazong');
  aRt.raceElapsed = 10;
  const early = charStat(aRt, 'amazong', 'accuracy').value;
  aRt.raceElapsed = 61;
  const late = charStat(aRt, 'amazong', 'accuracy').value;
  assert.ok(Math.abs(early / late - 1.08) < 0.01);
  // 雨哥：运气关连败加成
  const yRt = mkRuntime('yuge');
  const y0 = charStat(yRt, 'yuge', 'luck').value;
  yRt.failStreak = 3;
  const y3 = charStat(yRt, 'yuge', 'luck').value;
  assert.ok(Math.abs(y3 / y0 - 1.36) < 0.01);

  // 本关属性 / 生效面板
  const st = gameStatForChar(mkRuntime('daxia'), 'daxia', GAME_MAP[4]);
  assert.equal(st.primary, 'brain');
  assert.ok(st.bonus > 1);
  assert.equal(Object.keys(charEffectiveStats(mkRuntime('daxia'), 'daxia')).length, 4);

  // 成长只给指定角色
  const rt = mkRuntime('daxia');
  applyGrowth(rt, GAME_MAP[1], 1, 'daxia');
  assert.equal(rt.growth.daxia.accuracy, 1);
  assert.equal(rt.growth.yuge, undefined);
});

test('双人关：按规则拆成你的回合与队友回合，两人都通过才算过关', () => {
  // 需要两人各自完成的关卡（进入队友回合）
  assert.deepEqual(GAMES.filter(isDuo).map((g) => g.id), [3, 4, 8, 12, 22, 26, 100]);
  // 只需双人配合一次（一人完成/猜中即通关）的关卡不进入队友回合
  assert.deepEqual(GAMES.filter(isCoop).map((g) => g.id), [13, 23, 25, 32]);

  // 各关两回合的拆分配置：你的回合 + 队友回合 = 规则要求的合计
  assert.equal(roundGame(GAME_MAP[3], 0).cfg.targets, 3);
  assert.equal(roundGame(GAME_MAP[3], 1).cfg.targets, 2);
  assert.equal(roundGame(GAME_MAP[3], 0).cfg.targets + roundGame(GAME_MAP[3], 1).cfg.targets, GAME_MAP[3].cfg.targets);
  assert.equal(roundGame(GAME_MAP[4], 0).cfg.need, 3);
  assert.equal(roundGame(GAME_MAP[4], 1).cfg.need, 2);
  for (const id of [22, 26]) {
    assert.equal(roundGame(GAME_MAP[id], 0).cfg.rounds, 1);
    assert.equal(roundGame(GAME_MAP[id], 1).cfg.rounds, 1);
  }
  // 呼啦圈两回合各自连续 10 个；踢毽子是交替接力（duoRelay），不拆回合
  assert.equal(roundGame(GAME_MAP[8], 0).cfg.hits, 10);
  assert.equal(roundGame(GAME_MAP[8], 1).cfg.hits, 10);
  assert.ok(GAME_MAP[12].duoRelay && GAME_MAP[12].cfg.hits === 10);
  // 原始关卡配置不被改写
  assert.equal(GAME_MAP[3].cfg.targets, 5);
  assert.equal(GAME_MAP[4].cfg.set, 'ailianshuo');

  const season = new Season({ playerCharId: 'daxia', rng: mulberry32(21) });
  const race = season.startDay(0);
  const p = race.player;
  assert.equal(p.teammateId, 'yuge');
  assert.equal(race.player.playerCharId, 'daxia');

  // 通过第 1、2 关后进入第 3 关「吹气球」（双人关，体力）
  assert.equal(isDuo(race.playerGame), false);
  race.playerClearCurrent();
  race.playerClearCurrent();
  assert.equal(race.playerGame.id, 3);
  const info = race.duoInfo();
  assert.ok(info);
  assert.equal(info.mateId, 'yuge');
  assert.equal(info.game.id, 3);
  // 队友回合按队友自己的生效属性判定（不再折算成固定成功率）
  const mateStat = gameStatForChar(p, 'yuge', GAME_MAP[3]);
  assert.ok(Math.abs(info.bonus - mateStat.bonus) < 1e-9);
  assert.equal(info.stat.charId, 'yuge');

  // 队友回合失手：罚时照常从倒计时扣，不推进、不成长队友（大虾当天首次失败免罚，第二次正常罚）
  const beforeTime = p.timeLeft;
  const failOut = race.playerFailCurrent(4, { duo: true });
  assert.equal(failOut.free, true);
  assert.equal(p.timeLeft, beforeTime);
  const failOut2 = race.playerFailCurrent(4, { duo: true });
  assert.equal(failOut2.penalty, 4);
  assert.equal(p.timeLeft, beforeTime - 4);
  assert.equal(p.growth.yuge, undefined);
  assert.equal(p.idx, 2);

  // 你的回合与队友回合都通过后：推进到第 4 关，你与队友各成长主属性（体力 +1）
  const okOut = race.playerDuoClearCurrent();
  assert.equal(okOut.mateId, 'yuge');
  assert.equal(okOut.growthAttr, 'stamina');
  assert.equal(p.growth.yuge.stamina, 1);
  // 前两关单人关成长大虾本人（准度、运气各 +1），本次双人关大虾与雨哥体力各 +1
  assert.deepEqual(p.growth.daxia, { stamina: 1, accuracy: 1, brain: 0, luck: 1 });
  assert.equal(p.idx, 3);
  assert.equal(race.playerGame.id, 4);
  assert.ok(isDuo(race.playerGame));
});

test('答题：选项可乱序，正确答案不固定在第一个位置', () => {
  for (const set of Object.values(QUIZ_SETS)) {
    for (const q of set.questions) {
      assert.equal(q.options.length, 4);
      assert.ok(q.options.includes(q.answer));
      assert.equal(new Set(q.options).size, 4);
    }
  }
  // 与 quiz.js 相同的洗牌方式：正确答案落点随 rng 变化
  const q = QUIZ_SETS.ailianshuo.questions[0];
  const pos = new Set();
  for (let seed = 1; seed <= 30; seed++) pos.add(shuffle(q.options, mulberry32(seed)).indexOf(q.answer));
  assert.ok(pos.size >= 3, `正确答案位置只出现了 ${[...pos]}，仍然过于固定`);
});

test('在场的神：只有操控三木时才有每天首次 15% 直接通关', () => {
  const s = new Season({ playerCharId: 'daxia', rng: mulberry32(31) });
  const r = s.startDay(0);
  assert.equal(r.rollPresent(), false);
  const s2 = new Season({ playerCharId: 'sanmu', rng: () => 0.01 });
  const r2 = s2.startDay(0);
  assert.equal(r2.rollPresent(), true);
  // 每天只触发一次判定
  assert.equal(r2.rollPresent(), false);
});

test('判定分档：完美区 / 普通区 / 失手，支持偏移中心', () => {
  const z = { width: 20, center: 50 };
  assert.equal(PERFECT_RATIO, 0.55);
  assert.equal(judgeTier(50, z), 'perfect');
  // 完美区半宽 = 10 * 0.55 = 5.5
  assert.equal(judgeTier(50 + 5.4, z), 'perfect');
  assert.equal(judgeTier(50 - 5.6, z), 'good');
  assert.equal(judgeTier(50 + 9.9, z), 'good');
  assert.equal(judgeTier(50 + 10.2, z), 'miss');
  // 偏移中心（状态累积型判定区偏移后仍按新中心判定）
  assert.equal(judgeTier(69, { width: 20, center: 70 }), 'perfect');
  assert.equal(judgeTier(62, { width: 20, center: 70 }), 'good');
  assert.equal(judgeTier(59, { width: 20, center: 70 }), 'miss');
  // perfectRatio 可配为 0（整区都是普通命中）
  assert.equal(judgeTier(50, { width: 20, center: 50, perfectRatio: 0 }), 'good');
});

test('完美回补：每 3 次完美 +1 分钟，全程完美再 +1，封顶 3 分钟', () => {
  assert.equal(perfectRefund(0, 0), 0);
  assert.equal(perfectRefund(1, 1), 1);
  assert.equal(perfectRefund(2, 2), 1);
  assert.equal(perfectRefund(2, 0), 0);
  assert.equal(perfectRefund(3, 5), 1);
  assert.equal(perfectRefund(4, 10), 1);
  assert.equal(perfectRefund(5, 5), 2);
  assert.equal(perfectRefund(9, 10), 3);
  assert.equal(perfectRefund(10, 10), 3);
  assert.equal(perfectRefund(12, 12), 3);
  assert.equal(perfectRefund(-3, 5), 0);
});

test('失败机制：资源配额与状态累积的纯逻辑', () => {
  // 资源配额：6 次机会内需命中 2 次
  assert.equal(quotaLeft({ hits: 0, misses: 0, tries: 6 }), 6);
  assert.equal(quotaLeft({ hits: 1, misses: 3, tries: 6 }), 2);
  assert.equal(quotaFailed({ hits: 1, misses: 4, rounds: 2, tries: 6 }), false);
  assert.equal(quotaFailed({ hits: 1, misses: 5, rounds: 2, tries: 6 }), true);
  assert.equal(quotaFailed({ hits: 2, misses: 4, rounds: 2, tries: 6 }), false, '已达成目标次数不算失败');
  assert.equal(quotaFailed({ hits: 0, misses: 0, rounds: 1, tries: Infinity }), false, '无次数上限时不会失败');

  // 状态累积：失手越多判定区越窄、摆动越快，但都有下限
  assert.equal(driftZone(20, 0), 20);
  assert.ok(driftZone(20, 1) < 20 && driftZone(20, 2) < driftZone(20, 1));
  assert.ok(Math.abs(driftZone(20, 1) / 20 - 0.86) < 1e-9);
  assert.equal(driftZone(20, 99), 4);
  assert.equal(driftCycle(1, 0), 1);
  assert.ok(driftCycle(1, 1) < 1);
  assert.ok(Math.abs(driftCycle(1, 2) - 0.88) < 1e-9);
  assert.ok(Math.abs(driftCycle(1, 99) - 0.55) < 1e-9);
});

test('技巧关配置：判定分档 + 三种失败机制 + 蓄力引擎各就各位', () => {
  const ids = (engine) => GAMES.filter((g) => g.engine === engine).map((g) => g.id);
  assert.deepEqual(ids('timing'), [1, 6, 7, 13, 16, 17, 21, 23, 27, 33, 35]);
  assert.deepEqual(ids('rhythm'), [8, 10, 11, 12, 19]);
  assert.deepEqual(ids('charge'), [15, 28, 29, 31, 34]);
  assert.deepEqual(ids('charge2'), [18, 30]);

  // 连击清零型（rhythm）
  for (const id of ids('rhythm')) {
    assert.equal(GAME_MAP[id].cfg.failMode, 'streak', `${GAME_MAP[id].name} 应为连击清零型`);
  }
  // 资源配额型：飞镖 6 镖内中 2，桌球 3 杆内进 1
  assert.equal(GAME_MAP[7].cfg.failMode, 'quota');
  assert.equal(GAME_MAP[7].cfg.rounds, 2);
  assert.equal(GAME_MAP[7].cfg.tries, 6);
  assert.equal(GAME_MAP[15].cfg.failMode, 'quota');
  assert.equal(GAME_MAP[15].cfg.tries, 3);
  // 状态累积型：钓鱼、叠 5 层、夹骰子
  const driftIds = GAMES.filter((g) => g.cfg && g.cfg.failMode === 'drift').map((g) => g.id);
  assert.deepEqual(driftIds, [17, 21, 33]);
  for (const id of driftIds) {
    const c = GAME_MAP[id].cfg;
    assert.ok(c.maxMiss >= 3 && c.driftShrink > 0 && c.driftShrink < 1 && c.driftSpeed > 0);
  }
  // 所有技巧关都显式声明了失败机制；旧的 missLimit 雏形已移除
  for (const g of GAMES) {
    if (['timing', 'rhythm', 'charge', 'charge2'].includes(g.engine)) {
      assert.ok(['single', 'streak', 'quota', 'drift'].includes(g.cfg.failMode), `${g.name} 缺少 failMode`);
      assert.equal(g.cfg.missLimit, undefined, `${g.name} 仍残留 missLimit`);
    }
  }
  // 蓄力引擎参数完整
  for (const id of ids('charge')) {
    const c = GAME_MAP[id].cfg;
    assert.ok((c.chargeCycle || c.chargeTime) > 0 && c.baseZone > 0 && c.zoneGain > 0);
  }
  for (const id of ids('charge2')) {
    const c = GAME_MAP[id].cfg;
    assert.ok(c.angleCycle > 0 && c.angleBaseZone > 0 && c.angleZoneGain >= 0 && (c.chargeCycle || c.chargeTime) > 0);
    assert.ok(c.baseZone > 0 && c.zoneGain >= 0);
  }
  // 打水漂从节奏连击改为双参数蓄力
  assert.equal(GAME_MAP[30].engine, 'charge2');
  assert.equal(GAME_MAP[30].cfg.hits, undefined);
});

test('完美回补写入倒计时：不超当天 3 小时上限，结束后不再回补', () => {
  const season = new Season({ playerTeamId: 'T1', rng: mulberry32(41) });
  const race = season.startDay(0);
  const p = race.player;
  race.applyPenalty(p, 10);
  assert.equal(p.timeLeft, DAY_LIMIT - 10);
  assert.equal(race.refundTime(p, 4), 4);
  assert.equal(p.timeLeft, DAY_LIMIT - 6);
  // 超出上限只回补到 DAY_LIMIT
  assert.equal(race.refundTime(p, 100), 6);
  assert.equal(p.timeLeft, DAY_LIMIT);
  assert.equal(race.refundTime(p, 0), 0);
  assert.equal(race.refundTime(p, -3), 0);
  // 当天结束后不再回补
  let guard = 0;
  while (!race.ended && guard++ < 20) race.tick(60);
  const frozen = p.timeLeft;
  assert.equal(race.refundTime(p, 5), 0);
  assert.equal(p.timeLeft, frozen);
});
