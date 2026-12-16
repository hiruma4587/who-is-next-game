import test from 'node:test';
import assert from 'node:assert/strict';

import { GAMES, GAME_MAP, DAYS, gamesForDay, primaryAttr, TOTAL_GAMES } from '../js/data/games.js';
import { CHARACTERS, TEAMS, TEAM_MAP, CHARACTER_LIST } from '../js/data/characters.js';
import { QUIZ_SETS } from '../js/data/quizzes.js';
import { teamStat, gameStat, applyGrowth, effectiveStats, memberAttr } from '../js/core/stats.js';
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
  // 成长：准度 +1（夹纸片主属性为准度）
  assert.equal(p.growth.zhebie.accuracy, 1);
  assert.equal(p.growth.amazong.accuracy, 1);

  // 放弃第 2 关
  const ok = race.playerGiveUp();
  assert.equal(ok, true);
  assert.equal(p.gaveUpUsed, true);
  assert.equal(p.timeLeft, DAY_LIMIT - 4 - GIVE_UP_COST);
  assert.equal(p.idx, 2);
  // 同一天不能放弃第二次
  assert.equal(race.playerGiveUp(), false);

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
