// 赛季 / 单日竞速引擎（纯逻辑，不依赖 DOM，可在 Node 中直接测试）
// 赛制：6 人 3 队，玩家只操作其中 1 名角色（同队另一人是队友）；每天限时 3 小时(180 分钟)按顺序竞速闯关；
// 单人关由玩家亲手完成（按操控角色的属性加成），双人关由队友按自身属性/特长模拟成功率；
// 每组每天 1 次「放弃」（罚时 30 分钟）；当天进度最后一名接受「半头染发」；四天结束后通关数最多的队伍就是「通关王（素材王）」。

import { DAYS, gamesForDay, primaryAttr } from '../data/games.js';
import { TEAMS, CHARACTERS, DYE_COLORS, ATTR_MAP } from '../data/characters.js';
import { gameStat, gameStatForChar, teamStat, applyGrowth, clamp } from './stats.js';

export const DAY_LIMIT = 180; // 每天 3 小时 = 180 游戏分钟
export const GIVE_UP_COST = 30; // 放弃罚时
export const OVERTIME = 30; // 第二天「无人钓鱼」全体加时
export const MIN_PER_SEC = 0.6; // 现实 1 秒 = 游戏内 0.6 分钟（一天 180 分钟 ≈ 现实 5 分钟）

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 双人关队友后手成功率：由队友在本关的生效属性（与难度）决定
export function duoSuccessChance(value, diff = 1) {
  const v = clamp((value - 50) / 50, -1.2, 1.2);
  return clamp(0.42 + 0.55 * v - 0.05 * (diff - 1), 0.12, 0.94);
}

const teamLabel = (t) => (t.isPlayer ? '你' : t.def.name);

export class Season {
  constructor({ playerCharId = null, playerTeamId = null, rng = Math.random } = {}) {
    const teamDef =
      (playerTeamId && TEAMS.find((t) => t.id === playerTeamId)) ||
      (playerCharId && TEAMS.find((t) => t.members.includes(playerCharId))) ||
      TEAMS[0];
    const charId = playerCharId && CHARACTERS[playerCharId] ? playerCharId : teamDef.members[0];
    this.playerCharId = charId;
    this.teammateId = teamDef.members.find((m) => m !== charId) || null;
    this.playerTeamId = teamDef.id;
    this.rng = rng;
    this.teams = TEAMS.map((def) => ({
      id: def.id,
      def,
      isPlayer: def.id === this.playerTeamId,
      growth: {},
      punishedPrev: false,
      seasonCleared: 0,
      dyed: null,
      dyeCount: 0,
      dayResults: [],
    }));
    this.teamMap = Object.fromEntries(this.teams.map((t) => [t.id, t]));
    this.history = []; // 每天结算结果（供 UI 展示）
  }

  get player() {
    return this.teamMap[this.playerTeamId];
  }

  startDay(dayIndex) {
    return new DayRace(this, dayIndex);
  }

  applyDye(teamId, colorKey) {
    const st = this.teamMap[teamId];
    const color =
      DYE_COLORS.find((c) => c.key === colorKey) || DYE_COLORS[Math.floor(this.rng() * DYE_COLORS.length)];
    st.dyed = color;
    st.dyeCount += 1;
    return color;
  }

  finalRanking() {
    return [...this.teams].sort((a, b) => {
      if (b.seasonCleared !== a.seasonCleared) return b.seasonCleared - a.seasonCleared;
      const la = a.dayResults[3];
      const lb = b.dayResults[3];
      const lac = la ? la.cleared : 0;
      const lbc = lb ? lb.cleared : 0;
      if (lbc !== lac) return lbc - lac;
      const lai = la ? la.idx : 0;
      const lbi = lb ? lb.idx : 0;
      if (lbi !== lai) return lbi - lai;
      return a.id.localeCompare(b.id);
    });
  }

  champion() {
    return this.finalRanking()[0];
  }
}

export class DayRace {
  constructor(season, dayIndex) {
    this.season = season;
    this.dayIndex = dayIndex;
    this.dayNumber = dayIndex + 1;
    this.dayCfg = DAYS[dayIndex];
    this.games = gamesForDay(this.dayNumber);
    this.rng = season.rng;
    this.overtimeUsed = false;
    this.quiet = false;
    this._finalized = false;
    this.ended = false;
    this.result = null;
    this.log = [];
    this.listeners = new Set();
    this.tug = { order: [], match1: null, match2: null, pending: null, done: false };
    this.teams = season.teams.map((st) => this._makeRuntime(st));
    this.teamMap = Object.fromEntries(this.teams.map((t) => [t.id, t]));
    this.player = this.teams.find((t) => t.isPlayer);
    this._updateTrailing();
    for (const t of this.teams) {
      if (!t.isPlayer) this._scheduleAI(t);
    }
  }

  _makeRuntime(st) {
    const rt = {
      id: st.id,
      def: st.def,
      isPlayer: st.isPlayer,
      seasonTeam: st,
      growth: st.growth, // 与赛季数据共享引用
      buffs: { punishedPrev: st.punishedPrev },
      timeLeft: DAY_LIMIT,
      raceElapsed: 0,
      idx: 0,
      clearedIds: [],
      gaveUpIds: [],
      gaveUpUsed: false,
      finished: false,
      finishedAt: null,
      penaltyMinutes: 0,
      failStreak: 0,
      trailing: false,
      presentUsedToday: false,
      bugFailUsedToday: false,
      aiRemaining: null,
      aiRetries: 0,
      aiStuckAt: null,
    };
    if (st.isPlayer) {
      rt.playerCharId = this.season.playerCharId;
      rt.teammateId = this.season.teammateId;
    }
    return rt;
  }

  // ───────────── 事件 ─────────────
  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(type, text, extra = {}) {
    if (this.quiet) return;
    const entry = { type, text, elapsed: Math.round(DAY_LIMIT - this.player.timeLeft), ...extra };
    this.log.push(entry);
    if (this.log.length > 200) this.log.shift();
    for (const fn of this.listeners) fn(entry);
  }

  get elapsedToday() {
    return DAY_LIMIT - this.player.timeLeft;
  }

  // ───────────── 进度与 Buff ─────────────
  currentGame(team) {
    return this.games[team.idx] || null;
  }

  progressKey(team) {
    return team.clearedIds.length * 1000 + team.idx;
  }

  _updateTrailing() {
    const keys = this.teams.map((t) => this.progressKey(t));
    const min = Math.min(...keys);
    const countMin = keys.filter((k) => k === min).length;
    this.teams.forEach((t, i) => {
      t.trailing = countMin === 1 && keys[i] === min;
    });
  }

  isTrailing(team) {
    this._updateTrailing();
    return team.trailing;
  }

  // ───────────── 罚时 ─────────────
  applyPenalty(team, mins) {
    if (!(mins > 0)) return 0;
    const before = team.timeLeft;
    team.timeLeft = Math.max(0, team.timeLeft - mins);
    team.penaltyMinutes += mins;
    return before - team.timeLeft;
  }

  // ───────────── AI 模拟 ─────────────
  _aiClearTime(team, game) {
    const st = gameStat(team, game);
    const norm = clamp((st.value - 35) / 65, 0.15, 1.25);
    const factor = Math.max(0.55, 1.55 - 0.85 * norm);
    const base = 11 + game.diff * 5;
    return base * factor * (0.62 + this.rng() * 0.8);
  }

  _aiRetryDelay(team, game) {
    const base = 11 + game.diff * 5;
    return base * 0.42 * (0.7 + this.rng() * 0.6);
  }

  _scheduleAI(team) {
    let game = this.currentGame(team);
    let guard = 0;
    while (game && game.special === 'tug' && guard++ < 5) {
      team.idx++;
      this._onTugGate(team);
      game = this.currentGame(team);
    }
    if (!game) {
      this._finishTeam(team);
      return;
    }
    if (team.timeLeft <= 0) {
      team.aiRemaining = null;
      return;
    }
    team.aiRemaining = this._aiClearTime(team, game);
  }

  _advanceAI(team, mins) {
    if (team.aiRemaining == null) return;
    team.aiRemaining -= mins;
    let guard = 0;
    while (!team.finished && team.aiRemaining != null && team.aiRemaining <= 0 && guard++ < 60) {
      this._resolveAI(team);
    }
  }

  _resolveAI(team) {
    const game = this.currentGame(team);
    if (!game) {
      this._finishTeam(team);
      return;
    }
    if (team.timeLeft <= 0) {
      team.aiRemaining = null;
      return;
    }
    const success = this.rng() < 0.8;
    if (success) {
      team.clearedIds.push(game.id);
      applyGrowth(team, game, 0.7);
      team.idx++;
      team.aiRetries = 0;
      team.failStreak = 0;
      team.aiStuckAt = null;
      this.emit('clear', `✅ ${teamLabel(team)} 通过了第 ${game.id} 关「${game.name}」`, {
        teamId: team.id,
        gameId: game.id,
      });
      this._updateTrailing();
      this._scheduleAI(team);
    } else {
      team.aiRetries++;
      if (!team.gaveUpUsed && (team.aiRetries >= 3 || (team.aiRetries >= 1 && team.timeLeft < 42))) {
        this._aiGiveUp(team, game);
      } else {
        team.aiRemaining = this._aiRetryDelay(team, game);
        if (team.aiRetries >= 2 && team.aiStuckAt !== game.id) {
          team.aiStuckAt = game.id;
          this.emit('stuck', `😵 ${teamLabel(team)} 在第 ${game.id} 关「${game.name}」卡关了！`, {
            teamId: team.id,
            gameId: game.id,
          });
        }
      }
    }
  }

  _aiGiveUp(team, game) {
    team.gaveUpUsed = true;
    team.gaveUpIds.push(game.id);
    this.applyPenalty(team, GIVE_UP_COST);
    this.emit('giveup', `🏳️ ${teamLabel(team)} 放弃第 ${game.id} 关「${game.name}」，罚时 +${GIVE_UP_COST} 分钟`, {
      teamId: team.id,
      gameId: game.id,
    });
    team.idx++;
    team.aiRetries = 0;
    team.failStreak = 0;
    team.aiStuckAt = null;
    this._updateTrailing();
    this._scheduleAI(team);
  }

  _finishTeam(team) {
    if (team.finished) return;
    team.finished = true;
    team.finishedAt = DAY_LIMIT - team.timeLeft;
    team.aiRemaining = null;
    this.emit('finish', `🏁 ${teamLabel(team)} 通关了今天的全部关卡！`, { teamId: team.id });
  }

  // ───────────── 拔河对阵（第 5 关） ─────────────
  _canPlayTug(team) {
    return !team.finished && team.timeLeft > 0;
  }

  _onTugGate(team) {
    if (this.tug.order.includes(team.id)) return;
    this.tug.order.push(team.id);
    const tugGame = this.games.find((g) => g.special === 'tug');
    if (tugGame && !team.clearedIds.includes(tugGame.id)) {
      team.clearedIds.push(tugGame.id);
      this.emit('clear', `🤼 ${teamLabel(team)} 通过第 ${tugGame.id} 关「${tugGame.name}」，进入拔河对阵`, {
        teamId: team.id,
        gameId: tugGame.id,
      });
    }
    this._processTug();
  }

  _processTug() {
    const tug = this.tug;
    if (tug.pending) return;
    if (!tug.match1 && tug.order.length >= 2) {
      const a = this.teamMap[tug.order[0]];
      const b = this.teamMap[tug.order[1]];
      const pTeam = a.isPlayer ? a : b.isPlayer ? b : null;
      if (pTeam && this._canPlayTug(pTeam)) {
        const opp = a.isPlayer ? b : a;
        tug.pending = { matchNo: 1, opponentId: opp.id, aId: a.id, bId: b.id };
        this.emit('tug', `💪 拔河第一局：你 vs ${opp.def.name}！`, { pending: true, opponentId: opp.id });
        return;
      }
      const winner = this._simTug(a, b);
      const loser = winner === a ? b : a;
      this.applyPenalty(loser, 30);
      tug.match1 = { aId: a.id, bId: b.id, winnerId: winner.id };
      this.emit('tug', `💪 拔河第一局：${winner.def.name} 战胜 ${loser.def.name}，${loser.def.name} 罚时 +30 分钟`, {
        winnerId: winner.id,
      });
    }
    if (tug.match1 && !tug.match2 && tug.order.length >= 3) {
      const a = this.teamMap[tug.match1.winnerId];
      const b = this.teamMap[tug.order[2]];
      const pTeam2 = a.isPlayer ? a : b.isPlayer ? b : null;
      if (pTeam2 && this._canPlayTug(pTeam2)) {
        const opp = a.isPlayer ? b : a;
        tug.pending = { matchNo: 2, opponentId: opp.id, aId: a.id, bId: b.id };
        this.emit('tug', `💪 拔河第二局：你 vs ${opp.def.name}！`, { pending: true, opponentId: opp.id });
        return;
      }
      const winner = this._simTug(a, b);
      const loser = winner === a ? b : a;
      this.applyPenalty(loser, 30);
      tug.match2 = { aId: a.id, bId: b.id, winnerId: winner.id };
      tug.done = true;
      this.emit('tug', `💪 拔河第二局：${winner.def.name} 战胜 ${loser.def.name}，${loser.def.name} 罚时 +30 分钟`, {
        winnerId: winner.id,
      });
    }
  }

  _simTug(a, b) {
    const sa = teamStat(a, 'stamina').value;
    const sb = teamStat(b, 'stamina').value;
    return this.rng() < sa / (sa + sb) ? a : b;
  }

  _applyTugResult(winnerId) {
    const tug = this.tug;
    const p = tug.pending;
    if (!p) return;
    const a = this.teamMap[p.aId];
    const b = this.teamMap[p.bId];
    const winner = this.teamMap[winnerId];
    const loser = winnerId === a.id ? b : a;
    this.applyPenalty(loser, 30);
    if (p.matchNo === 1) tug.match1 = { aId: p.aId, bId: p.bId, winnerId };
    else {
      tug.match2 = { aId: p.aId, bId: p.bId, winnerId };
      tug.done = true;
    }
    tug.pending = null;
    this._processTug();
  }

  // 玩家拔河结果（由小游戏回传）
  applyPlayerTug(win) {
    const p = this.tug.pending;
    if (!p) return;
    const winnerId = win ? this.player.id : p.opponentId;
    const loserId = win ? p.opponentId : this.player.id;
    const loser = this.teamMap[loserId];
    this.emit(
      'tug',
      win
        ? `💪 拔河获胜！${loser.def.name} 罚时 +30 分钟`
        : `💪 拔河失利，你被罚时 +30 分钟`,
      { byPlayer: true, win, loserId }
    );
    this._applyTugResult(winnerId);
  }

  _autoPendingTug() {
    const p = this.tug.pending;
    if (!p) return;
    const a = this.teamMap[p.aId];
    const b = this.teamMap[p.bId];
    const w = this._simTug(a, b);
    this._applyTugResult(w.id);
  }

  // ───────────── 玩家操作 ─────────────
  get playerGame() {
    return this.currentGame(this.player);
  }

  // 每天首次尝试前调用：操控的是三木时触发「在场的神」15% 直接通关
  rollPresent() {
    const t = this.player;
    if (t.presentUsedToday) return false;
    t.presentUsedToday = true;
    if (t.playerCharId !== 'sanmu') return false;
    return this.rng() < 0.15;
  }

  // 指定角色在某关的成功率（双人关队友后手、加赛队友那一投用）
  charChanceFor(team, charId, game) {
    const stat = gameStatForChar(team, charId, game);
    return { chance: duoSuccessChance(stat.value, game.diff), stat, charId };
  }

  // 当前关若是双人关：返回队友后手信息 { mateId, chance, stat, game }
  duoInfo(team = this.player) {
    const game = this.currentGame(team);
    if (!game || !game.duo) return null;
    const mateId = team.teammateId;
    if (!mateId) return null;
    return { ...this.charChanceFor(team, mateId, game), mateId, game };
  }

  // 加赛「秒杀版扔水瓶」里队友那一投的成功率
  teammateChanceFor(game) {
    const t = this.player;
    if (!t.teammateId) return duoSuccessChance(50, game.diff);
    return this.charChanceFor(t, t.teammateId, game).chance;
  }

  // 玩家亲手通过当前关：只成长操控的角色
  playerClearCurrent() {
    const t = this.player;
    const game = this.currentGame(t);
    if (!game || game.special === 'tug' || this._finalized) return null;
    t.clearedIds.push(game.id);
    const attr = applyGrowth(t, game, 1, t.playerCharId);
    t.idx++;
    t.failStreak = 0;
    this.emit('clear', `🎉 你通过了第 ${game.id} 关「${game.name}」，${ATTR_MAP[attr].name} +1`, {
      teamId: t.id,
      gameId: game.id,
      byPlayer: true,
      growthAttr: attr,
    });
    this._afterPlayerAdvance();
    return { game, growthAttr: attr };
  }

  // 双人关「队友后手」也成功后过关：你与队友各成长主属性 +1
  playerDuoClearCurrent() {
    const t = this.player;
    const game = this.currentGame(t);
    if (!game || game.special === 'tug' || this._finalized) return null;
    const mateId = t.teammateId;
    const attr = primaryAttr(game);
    t.clearedIds.push(game.id);
    applyGrowth(t, game, 1, t.playerCharId);
    if (mateId) applyGrowth(t, game, 1, mateId);
    t.idx++;
    t.failStreak = 0;
    const mate = CHARACTERS[mateId];
    this.emit(
      'clear',
      `🤝 双人关「${game.name}」：你与队友 ${mate ? mate.name : '队友'} 都过关了，${ATTR_MAP[attr].name} 各 +1`,
      { teamId: t.id, gameId: game.id, byPlayer: true, duo: true, mateId, growthAttr: attr }
    );
    this._afterPlayerAdvance();
    return { game, growthAttr: attr, playerGrowthAttr: attr, mateId };
  }

  // 双人关：你亲手通过自己的部分后，掷骰判定队友后手是否成功（失败罚时规则与亲手操作一致）
  playerDuoAttempt(penalty) {
    const t = this.player;
    const game = this.currentGame(t);
    if (!game || this._finalized) return null;
    const info = this.duoInfo(t);
    if (!info) return null;
    const success = this.rng() < info.chance;
    if (!success) {
      const fail = this.playerFailCurrent(penalty, { duo: true });
      return { success: false, game, chance: info.chance, mateId: info.mateId, stat: info.stat, fail };
    }
    const cleared = this.playerDuoClearCurrent();
    return { success: true, game, chance: info.chance, mateId: info.mateId, stat: info.stat, cleared };
  }

  playerFailCurrent(penalty, opts = {}) {
    const t = this.player;
    const game = this.currentGame(t);
    if (!game || this._finalized) return { penalty: 0, free: false };
    t.failStreak++;
    const duo = !!opts.duo;
    let p = penalty;
    let free = false;
    if (primaryAttr(game) === 'stamina' && t.playerCharId === 'zhebie') p = Math.max(1, p - 1);
    // 徐大虾「规则漏洞」：每天第一次失败不罚时（由你操控时生效）
    if (t.playerCharId === 'daxia' && !t.bugFailUsedToday) {
      t.bugFailUsedToday = true;
      p = 0;
      free = true;
    }
    if (p > 0) this.applyPenalty(t, p);
    const mate = t.teammateId ? CHARACTERS[t.teammateId] : null;
    const who = duo && mate ? `队友 ${mate.short}` : '你';
    this.emit(
      'fail',
      free ? '🦐 徐大虾抓住规则漏洞：这次失败不罚时！' : `😵 ${who} 在「${game.name}」失手，罚时 +${p} 分钟`,
      { teamId: t.id, gameId: game.id, byPlayer: true, duo, penalty: p }
    );
    return { penalty: p, free };
  }

  playerGiveUp() {
    const t = this.player;
    if (t.gaveUpUsed || t.finished || t.timeLeft <= 0 || this._finalized) return false;
    const game = this.currentGame(t);
    if (!game) return false;
    t.gaveUpUsed = true;
    t.failStreak = 0;
    t.gaveUpIds.push(game.id);
    this.applyPenalty(t, GIVE_UP_COST);
    this.emit('giveup', `🏳️ 你放弃了第 ${game.id} 关「${game.name}」，罚时 +${GIVE_UP_COST} 分钟`, {
      teamId: t.id,
      gameId: game.id,
      byPlayer: true,
    });
    t.idx++;
    this._afterPlayerAdvance();
    return true;
  }

  _afterPlayerAdvance() {
    const t = this.player;
    this._updateTrailing();
    let game = this.currentGame(t);
    let guard = 0;
    while (game && game.special === 'tug' && guard++ < 5) {
      t.idx++;
      this._onTugGate(t);
      game = this.currentGame(t);
    }
    if (!game) this._finishTeam(t);
    this._checkDayEnd();
  }

  // 玩家通过第 20 关「十连猜」后，与运气最高的对手进行对抗判定
  resolveHandDuel() {
    const rivals = this.teams.filter((t) => !t.isPlayer && !t.finished && t.timeLeft > 0);
    if (!rivals.length) return null;
    rivals.sort((a, b) => teamStat(b, 'luck').value - teamStat(a, 'luck').value);
    const rival = rivals[0];
    const luck = teamStat(rival, 'luck').value;
    const p = clamp(0.58 + 0.34 * ((luck - 50) / 50), 0.35, 0.95);
    const passed = this.rng() < Math.pow(p, 10);
    if (!passed) this.applyPenalty(rival, 30);
    this.emit(
      'duel',
      passed
        ? `🤝 十连猜对抗：${rival.def.name} 也连续猜对 10 次，对手无罚时`
        : `🤝 十连猜对抗：${rival.def.name} 挑战失败，罚时 +30 分钟！`,
      { rivalId: rival.id, rivalPassed: passed }
    );
    return { rivalId: rival.id, rivalPassed: passed };
  }

  // 第二天加赛「秒杀版扔水瓶」：AI 是否通过
  simulateSuddenAI(team) {
    const st = gameStat(team, { attrs: { accuracy: 0.6, luck: 0.4 } });
    const p = clamp(0.36 + 0.44 * st.bonus, 0.2, 0.86);
    return this.rng() < p;
  }

  // ───────────── 时间推进 ─────────────
  tick(dtMin) {
    if (this.ended || this._finalized || !(dtMin > 0)) return;
    const dt = Math.min(dtMin, 60);
    for (const t of this.teams) {
      if (t.finished) continue;
      const active = Math.min(dt, t.timeLeft);
      if (active <= 0) continue;
      t.raceElapsed += active;
      t.timeLeft -= active;
      if (!t.isPlayer) this._advanceAI(t, active);
    }
    this._checkOvertime();
    this._updateTrailing();
    this._checkDayEnd();
  }

  _checkOvertime() {
    if (this.dayNumber !== 2 || this.overtimeUsed) return;
    const p = this.player;
    if (p.timeLeft > 0 || p.finished) return;
    if (this.teams.some((t) => t.clearedIds.includes(17))) return;
    this.overtimeUsed = true;
    for (const t of this.teams) {
      if (!t.finished) t.timeLeft += OVERTIME;
    }
    this.emit('overtime', '⏰ 三小时到！无人钓到鱼 → 全体加时 30 分钟！', {});
  }

  _checkDayEnd() {
    if (this._finalized) return;
    const p = this.player;
    if (p.timeLeft <= 0) {
      this.finalizeDay();
      return;
    }
    if (this.teams.every((t) => t.finished || t.timeLeft <= 0)) this.finalizeDay();
  }

  fastForward() {
    if (this.ended || this._finalized) return;
    const wasQuiet = this.quiet;
    this.quiet = true;
    let guard = 0;
    while (!this._finalized && guard++ < 3000) {
      if (this.tug.pending) this._autoPendingTug();
      const step = Math.max(0.05, Math.min(5, this.player.timeLeft || 5));
      this.tick(step);
    }
    this.quiet = wasQuiet;
    if (!this._finalized) this.finalizeDay();
  }

  // ───────────── 结算 ─────────────
  _progressSorted(sudden = null) {
    const prog = (t) => [t.clearedIds.length, t.idx];
    return [...this.teams].sort((a, b) => {
      if (sudden) {
        const sa = sudden[a.id] ? 1 : 0;
        const sb = sudden[b.id] ? 1 : 0;
        if (sb !== sa) return sb - sa;
      }
      const [ac, ai] = prog(a);
      const [bc, bi] = prog(b);
      if (bc !== ac) return bc - ac;
      if (bi !== ai) return bi - ai;
      if (b.seasonTeam.seasonCleared !== a.seasonTeam.seasonCleared) {
        return b.seasonTeam.seasonCleared - a.seasonTeam.seasonCleared;
      }
      return a.id.localeCompare(b.id);
    });
  }

  _commit(sorted, meta = {}) {
    const last = sorted[sorted.length - 1];
    for (const t of this.teams) {
      const st = t.seasonTeam;
      st.dayResults[this.dayNumber - 1] = {
        day: this.dayNumber,
        cleared: t.clearedIds.length,
        idx: t.idx,
        penaltyMinutes: Math.round(t.penaltyMinutes),
        punished: t.id === last,
        clearedIds: [...t.clearedIds],
        gaveUpIds: [...t.gaveUpIds],
      };
      st.seasonCleared = st.dayResults.reduce((s, r) => s + (r ? r.cleared : 0), 0);
      st.punishedPrev = t.id === last.id;
    }
    const tieForLast = (() => {
      if (sorted.length < 2) return false;
      const a = sorted[sorted.length - 2];
      const b = sorted[sorted.length - 1];
      return a.clearedIds.length === b.clearedIds.length && a.idx === b.idx;
    })();
    this.result = {
      dayNumber: this.dayNumber,
      ranking: sorted.map((t) => ({
        teamId: t.id,
        isPlayer: t.isPlayer,
        cleared: t.clearedIds.length,
        idx: t.idx,
        penaltyMinutes: Math.round(t.penaltyMinutes),
        finished: t.finished,
        gaveUpUsed: t.gaveUpUsed,
        clearedIds: [...t.clearedIds],
        gaveUpIds: [...t.gaveUpIds],
        timeLeft: Math.round(t.timeLeft),
      })),
      punishedTeamId: last.id,
      tieForLast,
      overtimeUsed: this.overtimeUsed,
      sudden: meta.sudden || null,
      suddenNeeded: this.dayNumber === 2 && !this.teams.some((t) => t.clearedIds.includes(19)),
    };
    this.season.history[this.dayNumber - 1] = this.result;
    return this.result;
  }

  finalizeDay() {
    if (this._finalized) return this.result;
    if (this.tug.pending) this._autoPendingTug();
    this._finalized = true;
    this.ended = true;
    const sorted = this._progressSorted();
    const res = this._commit(sorted);
    this.emit('dayEnd', `🏁 第 ${this.dayNumber} 天结束！最后一名：${this.teamMap[res.punishedTeamId].isPlayer ? '你' : this.teamMap[res.punishedTeamId].def.name}`, {});
    return res;
  }

  // 加赛结果回传：sudden = { T1: bool, T2: bool, T3: bool }
  applySuddenDeath(sudden) {
    const sorted = this._progressSorted(sudden);
    return this._commit(sorted, { sudden });
  }
}

export function formatClock(minutes) {
  const total = Math.max(0, Math.ceil(minutes * 60));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function describeBonus(game, bonus) {
  const b = clamp(bonus, -0.15, 1.25);
  const sign = b >= 0 ? '+' : '';
  return `${sign}${Math.round(b * 100)}%`;
}
