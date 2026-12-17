// 《下一个是谁》第二季 · 网页同人闯关赛 —— 主流程与界面

import { TEAMS, TEAM_MAP, CHARACTERS, ATTRS, ATTR_MAP, DYE_COLORS } from './data/characters.js';
import { DAYS, GAMES, GAME_MAP, TOTAL_GAMES, primaryAttr, attrWeightsText, isDuo, isCoop, roundGame } from './data/games.js';
import { clamp, gameStat, gameStatForChar, teamStat, charStat, charEffectiveStats } from './core/stats.js';
import {
  Season,
  DAY_LIMIT,
  GIVE_UP_COST,
  OVERTIME,
  MIN_PER_SEC,
  formatClock,
  describeBonus,
} from './core/race.js';
import { mountEngine } from './minigames/index.js';
import { attemptPenalty, perfectRefund } from './minigames/util.js';
import { avatarHTML, teamPairHTML, randomDyeKey } from './ui/avatars.js';
import { sfx, setMuted, isMuted } from './core/audio.js';
import { loadRecords, saveRun, loadMuted, saveMuted } from './core/storage.js';
import { esc, fmtStars } from './ui/dom.js';

const ATTR_ICONS = { stamina: '💪', accuracy: '🎯', brain: '🧠', luck: '🍀' };
const CAT_CLASS = { 准度: 'acc', 运气: 'luck', 体力: 'sta', 脑力: 'brain', 对抗: 'duel', 加赛: 'special' };
const catClass = (cat) => CAT_CLASS[cat] || 'acc';
const REAL_DAY_MIN = Math.round(DAY_LIMIT / MIN_PER_SEC / 60);

const app = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

const state = {
  screen: 'title',
  season: null,
  race: null,
  dayIndex: 0,
  modal: null,
  engine: null,
  tickTimer: 0,
  lastTick: 0,
  paused: false,
  endedHandled: false,
  records: loadRecords(),
  muted: loadMuted(),
  offRace: null,
  lastTrailing: null,
};
setMuted(state.muted);

// ════════════════════════ 小工具 ════════════════════════

function clockShort(min) {
  return formatClock(min).slice(3);
}

function toast(html, kind = 'info', ms = 2800) {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.innerHTML = html;
  toastRoot.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 320);
  }, ms);
}

function previewRuntime(def) {
  return { def, growth: {}, buffs: {}, failStreak: 0, trailing: false, raceElapsed: 100 };
}

function growthSummary(runtime) {
  const parts = [];
  for (const m of runtime.def.members) {
    const g = runtime.growth?.[m] || {};
    const items = ATTRS.filter((a) => (g[a.key] || 0) > 0).map((a) => `${a.name}+${Math.round(g[a.key] * 10) / 10}`);
    if (items.length) {
      const tag = runtime.playerCharId ? (m === runtime.playerCharId ? '（你）' : runtime.teammateId === m ? '（队友）' : '') : '';
      parts.push(`${CHARACTERS[m].short}${tag} ${items.join(' ')}`);
    }
  }
  return parts.length
    ? `<span class="growth-title">📈 成长</span> ${esc(parts.join(' · '))}`
    : `<span class="growth-title">📈 成长</span> 所有关卡都由你亲手操作：单人关你的主属性 +1；双人关你和队友各 +1（越玩越强）`;
}

function failPenaltyInfo(p, game) {
  const base = attemptPenalty(game);
  const zhebie = p.playerCharId === 'zhebie' && primaryAttr(game) === 'stamina';
  const daxiaFree = p.playerCharId === 'daxia' && !p.bugFailUsedToday;
  return { base, zhebie, daxiaFree, actual: daxiaFree ? 0 : Math.max(1, base - (zhebie ? 1 : 0)) };
}

// ════════════════════════ 弹窗系统 ════════════════════════

function openModal({ html, cls = '', kind = 'info', pauseClock = false, dismissible = false, onClose = null }) {
  closeModal(true);
  modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
  modalRoot.classList.add('show');
  const el = modalRoot.querySelector('.modal');
  state.modal = { kind, el, timers: new Set(), pauseClock, onClose, engine: null, game: null };
  if (dismissible) {
    modalRoot.querySelector('.modal-backdrop').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeModal();
    });
  }
  return el;
}

function modalLater(fn, ms) {
  const m = state.modal;
  const id = setTimeout(() => {
    if (m) m.timers.delete(id);
    fn();
  }, ms);
  if (m) m.timers.add(id);
  return id;
}

function closeModal(silent = false) {
  const m = state.modal;
  modalRoot.innerHTML = '';
  modalRoot.classList.remove('show');
  state.modal = null;
  state.engine = null;
  state.lastTick = performance.now();
  if (!m) return;
  if (m.engine) {
    try {
      m.engine.destroy();
    } catch {
      /* 忽略清理异常 */
    }
    m.engine = null;
  }
  m.timers.forEach(clearTimeout);
  if (m.pauseClock && state.race && !state.race.ended) state.paused = false;
  if (!silent && m.onClose) m.onClose();
}

// ════════════════════════ 标题页 ════════════════════════

function renderTitle() {
  state.screen = 'title';
  stopTicking();
  closeModal(true);
  if (state.offRace) {
    state.offRace();
    state.offRace = null;
  }
  const runs = state.records;
  const best = runs.reduce((m, r) => Math.max(m, r.cleared || 0), 0);
  const ticker = GAMES.filter((g) => !g.helper)
    .map((g) => `<span>${g.id}·${g.name}</span>`)
    .join('<i>✦</i>');
  const tickerLoop = `${ticker}<i>✦</i>${ticker}<i>✦</i>`;

  app.innerHTML = `
  <div class="screen title-screen">
    <div class="title-sparks" aria-hidden="true">
      <span>🎉</span><span>🎈</span><span>⭐</span><span>🏆</span><span>🎯</span><span>🃏</span><span>🥤</span><span>🍶</span><span>🎲</span><span>🏀</span>
    </div>
    <div class="title-poster">
      <div class="title-kicker">B 站综艺《下一个是谁》同人 · 网页闯关游戏</div>
      <h1 class="title-logo"><span class="t1">下一个</span><span class="t2">是谁</span><span class="t3">？</span></h1>
      <div class="title-sub">第二季 · 2v2v2 三组竞速 · 每天 3 小时 · 35 关按综艺原顺序重现</div>
      <p class="title-desc">六位 UP 主各有所长——按人设分配初始属性，属性在关卡里变成实打实的加成。选<b>一名角色</b>亲自操作：所有关卡都由你亲手挑战；双人接力关里，先由你完成自己的部分，通过后再轮到队友出手（仍由你代操作，判定按队友自己的属性）——两人都通过才算过关；踢毽子更是你一脚我一脚交替接力。在限时竞速里一关一关往前冲：每天最后一名的队伍要接受<b>半头染发</b>，四天后通关数最多的就是<b>通关王（素材王）</b>。</p>
      <div class="title-actions">
        <button class="btn btn-primary btn-huge" id="btn-start">🔥 开始新赛季</button>
        <button class="btn btn-ghost btn-big" id="btn-howto">📖 玩法说明</button>
      </div>
      <div class="title-meta">${best ? `🏅 你的最佳战绩：一季通过 <b>${best}</b> 关` : '还没有战绩，来创造第一条记录吧！'}</div>
    </div>
    <div class="title-ticker"><div class="ticker-track">${tickerLoop}</div></div>
    <footer class="title-foot">非官方同人作品 · 仅供学习交流 · 赛制与关卡顺序参考《下一个是谁》第二季</footer>
  </div>`;

  document.getElementById('btn-start').onclick = () => {
    sfx('click');
    renderSelect();
  };
  document.getElementById('btn-howto').onclick = () => {
    sfx('click');
    openHowTo();
  };
}

function openHowTo() {
  const charRows = Object.values(CHARACTERS)
    .map(
      (c) => `<tr>
        <td><span class="ht-char">${c.emoji} ${c.name}</span></td>
        <td>${['stamina', 'accuracy', 'brain', 'luck'].map((k) => `<b>${c.base[k]}</b>`).join(' / ')}</td>
        <td><b>${c.passive.name}</b><br><span class="muted">${esc(c.passive.desc)}</span></td>
      </tr>`
    )
    .join('');
  const synRows = TEAMS.map((t) => `<li><b style="color:${t.color}">${t.name}</b>（${t.members.map((m) => CHARACTERS[m].name).join(' & ')}）：${t.synergy.name} — ${t.synergy.desc}</li>`).join('');
  openModal({
    kind: 'howto',
    cls: 'howto-modal',
    dismissible: true,
    html: `
      <div class="howto">
        <h2>📖 玩法说明</h2>
        <h3>赛制</h3>
        <ul>
          <li>六位 UP 主分成三队：<b>父子组</b>、<b>雨虾组合</b>、<b>莉莉三木</b>，2v2v2 竞速。你只操控其中 <b>1 名角色</b>，同队另一人就是你的队友。</li>
          <li>共 4 天，每天限时 <b>3 小时</b>（网页版 1 秒 ≈ ${MIN_PER_SEC} 游戏分钟，一天约现实 ${REAL_DAY_MIN} 分钟），按综艺原顺序逐关闯关，先过完全部关卡者领先。</li>
          <li><b>单人关</b>（大多数关卡，含拔河、十连猜、加赛第一投）：由你亲手操作，判定区宽度、成功率、容错都按<b>你操控的角色</b>的属性、特长与队伍羁绊计算。</li>
          <li><b>双人关</b>（吹气球 3+2 个、爱莲说 3+2 句、呼啦圈 10+10 个、转到你 1+1 次、猜点数 1+1 次，以及加赛里队友的那一投）：由你与队友<b>各完成自己的回合</b>——你先亲手完成，通过后队友再出手（仍由你代队友操作，判定区 / 成功率按队友自己的属性与特长计算），<b>两人都通过才算过关</b>，通过后你与队友的主属性各 +1；<b>踢毽子</b>是两人交替接力共 10 次，每一下按当前出手者的属性判定，断了从头再来。另有关卡只需双人配合一次（套圈儿、碰撞球、你画我猜、连连看），一人完成 / 猜中即通关。</li>
          <li>每队每天有 <b>1 次「放弃」</b>：选择关卡时或小游戏进行中都可以点「🏳️ 放弃本关」，<b>只跳过当前这一关</b>（不计通关），后续关卡照常继续；罚时 +${GIVE_UP_COST} 分钟，每个比赛日重置 1 次。</li>
          <li><b>罚时规则</b>：失误、失败、放弃、拔河失利等所有罚时都<b>直接从当天 3 小时倒计时里扣除</b>；<b>倒计时归零，当天竞速立即结束</b>并结算（还在进行的小游戏也会中止）。</li>
          <li>每天结算时进度最后一名接受 <b>半头染发</b>（玩家垫底可自选颜色），次日全属性 +5「知耻后勇」。</li>
          <li>四天结束，通关总数最多的队伍就是 <b>通关王（素材王）</b>。</li>
        </ul>
        <h3>属性与加成</h3>
        <ul>
          <li>四项属性 0–100：💪体力 / 🎯准度 / 🧠脑力 / 🍀运气。</li>
          <li>你操控的角色属性 = 自身初始/成长值 + 自身特长加成 + 队伍羁绊加成（AI 队伍仍按「62% 队内最高 + 38% 队友兜底」合成，保证三队在同一套模型下竞速）。</li>
          <li>单人关按属性权重合成后得到 <b>本关加成 =（生效值 − 50）/ 50</b>：加成越高，判定区越宽、成功率越高、容错越大；双人关里<b>每一回合都按当前出手者自己的加成计算</b>：你的回合按你的属性，队友的回合按队友的属性。</li>
          <li>每次通关，本关主属性 <b>+1</b>：单人关加在你操控的角色身上；双人关你与队友各 +1（成长上限 +40）。</li>
        </ul>
        <h3>六位嘉宾的初始属性与特长</h3>
        <table class="ht-table">
          <thead><tr><th>嘉宾</th><th>体力 / 准度 / 脑力 / 运气</th><th>人设特长</th></tr></thead>
          <tbody>${charRows}</tbody>
        </table>
        <h3>队伍羁绊</h3>
        <ul>${synRows}</ul>
        <h3>操作</h3>
        <ul>
          <li>判定条/节奏类：<b>空格 / 回车</b> 或点击按钮抓时机；判定区中心是金色<b>完美区</b>——完美判定越多，通关时回补的倒计时越多（每 3 次完美 +1 分钟、全程完美再 +1 分钟，封顶 3 分钟）。</li>
          <li><b>蓄力类</b>（桌球、掷壶、停在这、高空投篮、吹杯子）：<b>按住</b>空格或按钮蓄力，<b>松开</b>定格力度；纸飞机、打水漂是双参数——先<b>按一下</b>锁定角度，再<b>按住</b>蓄力、松手掷出。命中区同样带金色完美区。</li>
          <li>连打/拔河类：空格 / 回车或狂点按钮。</li>
          <li>技巧关有三种失败机制：<b>连击清零型</b>（节奏连击，失手就从 0 重来）、<b>资源配额型</b>（飞镖 6 镖内中 2、桌球 3 杆，机会用完才失败）、<b>状态累积型</b>（钓鱼、叠 5 层、夹骰子：每次失手让下一次判定区更窄、偏移、更快，连续失手才失败）。</li>
          <li>答题类：直接点击选项，或按键盘 <b>1–4</b>。</li>
          <li>小失误会立刻从当天倒计时里扣时间；整次挑战失败的罚时同样直接扣倒计时，倒计时归零当天就结束。失败后可「再来一次」或「放弃本关」。</li>
          <li>小游戏进行中，弹窗顶部也有 <b>🏳️ 放弃本关</b> 按钮，不用先退出或等失败。</li>
        </ul>
        <div class="rb-actions"><button class="btn btn-primary btn-big" id="ht-close">知道了，开冲！</button></div>
      </div>`,
  });
  document.getElementById('ht-close').onclick = () => closeModal();
}

// ════════════════════════ 选人页 ════════════════════════

function charCardHTML(c, teamDef) {
  const eff = charEffectiveStats(previewRuntime(teamDef), c.id);
  const stats = ATTRS.map(
    (a) => `<div class="stat-row">
      <span class="stat-name" style="color:${a.color}">${a.icon} ${a.name}</span>
      <div class="stat-bar"><i style="width:${clamp(eff[a.key].value, 0, 100)}%;background:${a.color}"></i></div>
      <span class="stat-val">${eff[a.key].value}</span>
    </div>`
  ).join('');
  const mate = CHARACTERS[teamDef.members.find((m) => m !== c.id)];
  return `<article class="team-card char-card" style="--c:${teamDef.color};--c2:${teamDef.color2}">
    <div class="team-card-top">
      <div class="team-avatars">${avatarHTML(c.id, { size: 'lg' })}</div>
      <div class="team-name">${c.emoji} ${c.name}</div>
      <div class="team-tag">${c.title} · ${teamDef.name}</div>
    </div>
    <div class="team-members">
      <div class="member">
        <div class="member-head"><span class="member-name">👤 你操作</span><span class="member-title">所有关卡亲手挑战</span></div>
        <div class="member-passive"><b>${c.passive.name}</b>：${esc(c.passive.desc)}</div>
      </div>
      <div class="member">
        <div class="member-head"><span class="member-name">队友 ${mate.emoji} ${mate.name}</span><span class="member-title">双人关接力回合</span></div>
        <div class="member-passive">双人关先由你完成自己的部分，通过后再由你代 ${mate.name} 出手，判定按 TA 的属性与特长计算，两人都通过才算通过</div>
      </div>
    </div>
    <div class="team-stats">${stats}</div>
    <div class="team-synergy">🤝 <b>${teamDef.synergy.name}</b>：${teamDef.synergy.desc}</div>
    <button class="btn btn-primary btn-big btn-pick" data-char="${c.id}">操作「${c.name}」出征</button>
  </article>`;
}

function renderSelect() {
  state.screen = 'select';
  stopTicking();
  app.innerHTML = `
  <div class="screen select-screen">
    <header class="select-head">
      <button class="btn btn-ghost btn-sm" id="btn-back">← 返回首页</button>
      <div class="select-title"><div class="kicker">第二季 · 选人</div><h2>选择你要操作的角色</h2></div>
      <div class="select-hint">六位 UP 主任选其一 · 所有关卡由你亲手操作 · 双人关你先出手、队友接力（按队友属性判定）</div>
    </header>
    <div class="team-grid char-grid">${TEAMS.map((t) => t.members.map((m) => charCardHTML(CHARACTERS[m], t)).join('')).join('')}</div>
    <footer class="select-foot">初始属性范围 0–100（按综艺人设设定）；你操控的角色按「自身属性 + 个人特长 + 队伍羁绊」计算加成。双人关先由你亲手完成自己的回合，再代队友出手（判定按队友自己的属性与特长计算），两人都通过才算过关；每次通关本关主属性 +1。</footer>
  </div>`;
  document.getElementById('btn-back').onclick = () => {
    sfx('click');
    renderTitle();
  };
  app.querySelectorAll('.btn-pick').forEach((btn) => {
    btn.onclick = () => {
      sfx('whistle');
      startSeason(btn.dataset.char);
    };
  });
}

// ════════════════════════ 赛季 / 每日流程 ════════════════════════

function startSeason(charId) {
  closeModal(true);
  stopTicking();
  state.season = new Season({ playerCharId: charId, rng: Math.random });
  state.dayIndex = 0;
  const c = CHARACTERS[state.season.playerCharId];
  const team = TEAM_MAP[state.season.playerTeamId];
  const mate = state.season.teammateId ? CHARACTERS[state.season.teammateId] : null;
  toast(`🚀 新赛季开始！你操作「${c.emoji} ${c.name}」${mate ? `，队友 ${mate.emoji} ${mate.name}` : ''} · 随「${team.name}」出征`, 'info', 3400);
  beginDay();
}

function beginDay() {
  const season = state.season;
  stopTicking();
  if (state.offRace) {
    state.offRace();
    state.offRace = null;
  }
  state.race = season.startDay(state.dayIndex);
  state.endedHandled = false;
  state.paused = true;
  state.lastTrailing = null;
  state.offRace = state.race.on(onRaceEvent);
  renderRace();
  showDayIntro();
}

function onRaceEvent(entry) {
  appendFeed(entry);
  const race = state.race;
  if (!race) return;
  if (entry.type === 'overtime') {
    sfx('whistle');
    toast('⏰ 三小时到！无人钓到鱼 → 全体加时 30 分钟！', 'warn', 3800);
  }
  if (entry.type === 'tug' && entry.pending) {
    maybeOpenTugModal();
  }
  if (entry.type === 'duel') {
    toast(entry.text, 'info', 3600);
  }
  if (entry.type === 'finish' && entry.teamId === race.player.id) {
    refreshPlayerPanel();
  }
}

// ════════════════════════ 每日开场 ════════════════════════

function showDayIntro() {
  const race = state.race;
  const day = race.dayCfg;
  const p = race.player;
  const games = race.games;
  const me = CHARACTERS[p.playerCharId];
  const mate = p.teammateId ? CHARACTERS[p.teammateId] : null;
  const specials = [];
  specials.push(`⏱️ 限时 ${DAY_LIMIT} 分钟（网页版 1 秒 ≈ ${MIN_PER_SEC} 分钟，约现实 ${REAL_DAY_MIN} 分钟），按顺序闯关，先过完全部关卡者领先。所有罚时都直接从倒计时里扣除，倒计时归零当天立即结束。`);
  specials.push(`👤 所有关卡都由你亲手操作；🤝 双人关你先完成自己的部分，再代队友${mate ? ` ${mate.emoji} ${mate.name}` : ''}出手（判定按队友自己的属性），两人都通过才算过关。`);
  specials.push(`🏳️ 每队每天 1 次「放弃」：选关时或小游戏进行中都能放弃当前关——只跳过这一关、后续照常继续，罚时 +${GIVE_UP_COST} 分钟；今天最后一名要接受「半头染发」。`);
  if (race.dayNumber === 1) specials.push('💪 第 5 关「拔河」：按到达顺序两两对阵，一局定胜负，败者罚时 +30 分钟；通过拔河节点即计入通关，拔河由你亲自上阵。');
  if (race.dayNumber === 2) specials.push('⏰ 特殊赛制：3 小时到若无人通过第 17 关「钓鱼」→ 全体加时 30 分钟；加时后仍无人通过第 19 关「扔水瓶」→ 触发「秒杀版·扔水瓶」加赛（你扔第一投，队友那一投按属性模拟）。');
  if (race.dayNumber === 3) specials.push('🤝 第 20 关「十连猜」：你过关后，运气最高的对手会进行对抗判定，失败罚时 +30 分钟。');
  if (race.dayNumber === 4) specials.push('🏆 大结局：今天结束后按四天通关总数决出「通关王（素材王）」！');

  const el = openModal({
    kind: 'dayintro',
    cls: 'confirm-modal dayintro-modal',
    html: `<div class="dayintro">
      <div class="kicker">第 ${race.dayNumber} / 4 天 · 今日女神 ${esc(day.goddess || '—')}</div>
      <h2 class="dayintro-title">${esc(day.title)}</h2>
      <div class="dayintro-team">${avatarHTML(me.id, { size: 'md', dye: p.seasonTeam.dyed })}${mate ? avatarHTML(mate.id, { size: 'md', dye: p.seasonTeam.dyed }) : ''}<span>你操作 <b>${me.emoji} ${me.name}</b>${mate ? ` · 队友 ${mate.emoji} ${mate.name}` : ''}（${p.def.name}）${p.buffs.punishedPrev ? ' · <i class="badge badge-gold">知耻后勇 全属性+5</i>' : ''}</span></div>
      <div class="dayintro-games">${games
        .map((g) => `<span class="dgame cat-${catClass(g.cat)}${isDuo(g) ? ' is-duo' : ''}" title="${esc(g.rule)}"><b>${g.id}</b>${g.name}${isDuo(g) ? ' 🤝' : ''}</span>`)
        .join('<i class="dgame-arrow">›</i>')}</div>
      <ul class="dayintro-notes">${specials.map((s) => `<li>${s}</li>`).join('')}</ul>
      <button class="btn btn-primary btn-huge" id="di-go">🚀 开跑！</button>
    </div>`,
  });
  el.querySelector('#di-go').onclick = () => {
    sfx('whistle');
    closeModal(true);
    state.paused = false;
    state.lastTick = performance.now();
    startTicking();
    refreshPlayerPanel();
    updateRaceHUD();
  };
}

// ════════════════════════ 赛道页 ════════════════════════

function renderRace() {
  state.screen = 'race';
  const race = state.race;
  const season = state.season;
  const day = race.dayCfg;
  app.innerHTML = `
  <div class="screen race-screen" style="--pc:${season.player.def.color};--pc2:${season.player.def.color2}">
    <header class="race-top">
      <div class="race-day">
        <div class="kicker">第 ${race.dayNumber} / 4 天 · 今日共 ${race.games.length} 关 · 今日女神 ${esc(day.goddess || '—')}</div>
        <div class="race-title">DAY ${race.dayNumber} <span>${esc(day.title)}</span></div>
      </div>
      <div class="race-clock" id="race-clock">
        <span class="clock-label">你的剩余时间</span>
        <span class="clock-time" id="clock-time">${formatClock(race.player.timeLeft)}</span>
        <span class="clock-float" id="clock-float"></span>
        <div class="clock-bar"><i id="clock-bar-fill"></i></div>
      </div>
      <div class="race-actions">
        <button class="btn btn-ghost btn-sm" id="btn-mute" title="音效开关">${state.muted ? '🔇 静音' : '🔊 音效'}</button>
        <button class="btn btn-danger btn-sm" id="btn-giveup">🏳️ 放弃本关 (+${GIVE_UP_COST}′)</button>
        <button class="btn btn-ghost btn-sm" id="btn-ff" title="跳过今天剩余关卡，直接进入今日结算">⏩ 快进到结算</button>
      </div>
    </header>
    <main class="race-grid">
      <section class="lanes-col">
        <h3 class="col-title">🏁 实时赛道</h3>
        <div class="lanes" id="lanes"></div>
        <div class="tug-box" id="tug-box"></div>
      </section>
      <section class="play-col" id="player-panel"></section>
      <aside class="feed-col">
        <h3 class="col-title">📢 现场播报</h3>
        <ul class="feed-list" id="feed-list"></ul>
      </aside>
    </main>
  </div>`;

  document.getElementById('btn-mute').onclick = toggleMute;
  document.getElementById('btn-giveup').onclick = confirmGiveUp;
  document.getElementById('btn-ff').onclick = confirmFastForward;

  const feedList = document.getElementById('feed-list');
  feedList.innerHTML = '';
  state.race.log.slice(-16).forEach((e) => feedList.append(feedItemEl(e, false)));
  refreshPlayerPanel();
  updateRaceHUD();
}

function toggleMute() {
  state.muted = !isMuted();
  setMuted(state.muted);
  saveMuted(state.muted);
  const btn = document.getElementById('btn-mute');
  if (btn) btn.textContent = state.muted ? '🔇 静音' : '🔊 音效';
  if (!state.muted) sfx('click');
}

function feedItemEl(entry, prepend = true) {
  const li = document.createElement('li');
  li.className = `feed-item feed-${entry.type}`;
  li.innerHTML = `<span class="feed-time">${clockShort(entry.elapsed)}</span><span class="feed-text">${esc(entry.text)}</span>`;
  return li;
}

function appendFeed(entry) {
  const list = document.getElementById('feed-list');
  if (!list) return;
  const li = feedItemEl(entry);
  li.classList.add('fresh');
  list.prepend(li);
  while (list.children.length > 18) list.lastElementChild.remove();
  setTimeout(() => li.classList.remove('fresh'), 900);
}

function laneHTML(t) {
  const race = state.race;
  const total = race.games.length;
  const g = race.currentGame(t);
  const dye = t.seasonTeam.dyed;
  let nowText;
  if (t.finished) nowText = '🏁 全部通关！';
  else if (t.timeLeft <= 0) nowText = '⏰ 时间到';
  else if (!g) nowText = '—';
  else nowText = `第 ${g.id} 关 · ${g.name}`;
  const pct = clamp((t.clearedIds.length / total) * 100, 0, 100);
  const badges = [];
  if (t.trailing && !t.finished && !race.ended) badges.push('<span class="badge badge-pink">逆风</span>');
  if (t.buffs.punishedPrev) badges.push('<span class="badge badge-gold">知耻后勇</span>');
  if (t.gaveUpUsed) badges.push('<span class="badge badge-dim">已放弃</span>');
  if (t.finished) badges.push('<span class="badge badge-green">FINAL</span>');
  return `<div class="lane ${t.isPlayer ? 'is-player' : ''} ${t.finished ? 'is-finished' : ''} ${t.timeLeft <= 0 && !t.finished ? 'is-out' : ''}" style="--c:${t.def.color};--c2:${t.def.color2}">
    <div class="lane-avatars">${teamPairHTML(t.def.members, { size: 'sm', dye })}</div>
    <div class="lane-main">
      <div class="lane-top"><span class="lane-name">${t.def.name}${t.isPlayer ? ` <i>你·${CHARACTERS[t.playerCharId].short}</i>` : ''}</span><span class="lane-time">⏱ ${formatClock(t.timeLeft)}</span></div>
      <div class="lane-now">${nowText}</div>
      <div class="lane-bar"><i style="width:${pct}%"></i></div>
      <div class="lane-bottom"><span>已过 <b>${t.clearedIds.length}</b> / ${total} 关</span><span class="lane-badges">${badges.join('')}</span></div>
    </div>
  </div>`;
}

function renderTugBox() {
  const box = document.getElementById('tug-box');
  if (!box) return;
  const race = state.race;
  const tug = race.tug;
  const name = (id) => (id === race.player.id ? `你(${CHARACTERS[race.season.playerCharId].short})` : race.teamMap[id].def.name);
  const m1 = tug.match1 ? `第 1 局：${name(tug.match1.aId)} 胜 ${name(tug.match1.bId)}` : '';
  const m2 = tug.match2 ? `第 2 局：${name(tug.match2.aId)} 胜 ${name(tug.match2.bId)}` : '';
  box.innerHTML = `<div class="tugbox-title">💪 第 5 关 · 拔河对阵</div>
    <div class="tugbox-line">到达顺序：${
      tug.order.length
        ? tug.order.map((id, i) => `<span class="torder">${i + 1}. ${name(id)}</span>`).join('')
        : '<span class="muted">还没有队伍通过第 4 关到达这里</span>'
    }</div>
    ${m1 ? `<div class="tugbox-res">${m1}</div>` : ''}
    ${m2 ? `<div class="tugbox-res">${m2}</div>` : ''}
    <div class="tugbox-tip">按到达顺序两两对阵，一局定胜负，败者罚时 +30 分钟</div>`;
}

function updateRaceHUD() {
  const race = state.race;
  if (!race) return;
  const p = race.player;
  const tEl = document.getElementById('clock-time');
  if (!tEl) return;
  tEl.textContent = formatClock(p.timeLeft);
  const fill = document.getElementById('clock-bar-fill');
  if (fill) fill.style.width = clamp((p.timeLeft / DAY_LIMIT) * 100, 0, 100) + '%';
  const clock = document.getElementById('race-clock');
  if (clock) {
    clock.classList.toggle('low', p.timeLeft <= 30 && !p.finished && !race.ended);
    clock.classList.toggle('done', p.finished);
  }
  const lanes = document.getElementById('lanes');
  if (lanes) lanes.innerHTML = race.teams.map(laneHTML).join('');
  renderTugBox();
  const gu = document.getElementById('btn-giveup');
  if (gu) gu.disabled = p.gaveUpUsed || p.finished || race.ended || !race.playerGame || (state.modal && state.modal.kind === 'engine');
  const ff = document.getElementById('btn-ff');
  if (ff) ff.disabled = race.ended;
  const ppc = document.getElementById('pp-cleared');
  if (ppc) ppc.textContent = p.clearedIds.length;
  // 逆风状态变化时刷新选手面板（三木被动会随垫底变化）
  if (state.race && state.lastTrailing !== p.trailing) {
    state.lastTrailing = p.trailing;
    if (!state.modal && !race.ended) refreshPlayerPanel();
  }
}

function partChipHTML(part) {
  const a = ATTR_MAP[part.attr];
  const ms = part.mults.length ? ` <em>${part.mults.map((m) => `${m.label}+${Math.round(m.mult * 100)}%`).join(' ')}</em>` : '';
  return `<span class="part" style="--c:${a.color}">${a.icon} ${a.name} <b>${part.value}</b>${ms}</span>`;
}

function gameCardHTML(game, p) {
  const pen = failPenaltyInfo(p, game);
  const penText = pen.daxiaFree
    ? '🦐 徐大虾「规则漏洞」：今天第一次失败不罚时'
    : `整次挑战失败罚时 <b>-${pen.actual} 分钟</b>（从今日倒计时扣除）${pen.zhebie ? '（哲别「撒撒的」体力关 -1）' : ''}`;

  if (isDuo(game)) {
    const info = state.race.duoInfo(p);
    const mate = CHARACTERS[info.mateId];
    const stat = gameStatForChar(p, p.playerCharId, game);
    const parts = stat.parts.map(partChipHTML).join('');
    return `<div class="pp-game duo-game">
      <div class="game-kicker">当前关卡 · 第 ${game.id} 关
        <span class="chip chip-${catClass(game.cat)}">${game.cat}</span>
        <span class="chip chip-duo">🤝 双人关 · ${game.duoRelay ? '交替接力' : '两回合接力'}</span>
        <span class="stars" title="难度 ${game.diff}/3">${fmtStars(game.diff)}</span>
      </div>
      <h2 class="game-name">${game.name}</h2>
      <p class="game-rule">${esc(game.rule)}</p>
      ${game.note ? `<p class="game-note">📝 ${esc(game.note)}</p>` : ''}
      <div class="game-bonus duo-bonus">
        <div class="bonus-main">
          <span class="bonus-label">先手：你（${CHARACTERS[p.playerCharId].short}）的本关加成 · 再接力：队友 ${mate.emoji} ${esc(mate.name)}</span>
          <span class="bonus-value ${stat.bonus >= 0 ? 'pos' : 'neg'}">${describeBonus(game, stat.bonus)}</span>
          <span class="bonus-sub">${game.duoDesc ? `流程：<b>${esc(game.duoDesc)}</b> · ` : ''}队友回合由你代队友操作，判定区 / 成功率按队友自己的属性与特长计算 · 两人都通过才算过关，通过后你与队友主属性各 +1 · 属性权重 ${attrWeightsText(game)}</span>
        </div>
        <div class="bonus-parts">${parts}</div>
      </div>
      <div class="game-pen">${penText}</div>
      <button class="btn btn-primary btn-huge" id="btn-play">🎮 开始挑战（双人关 · ${game.duoRelay ? '交替接力' : '2 回合'}）</button>
    </div>`;
  }

  const stat = gameStatForChar(p, p.playerCharId, game);
  const bonus = stat.bonus;
  const parts = stat.parts.map(partChipHTML).join('');
  const soloChip = isCoop(game)
    ? `<span class="chip chip-duo">🤝 双人配合 · 一次通过</span>`
    : `<span class="chip chip-solo">👤 单人关 · 你亲手操作</span>`;
  return `<div class="pp-game">
    <div class="game-kicker">当前关卡 · 第 ${game.id} 关
      <span class="chip chip-${catClass(game.cat)}">${game.cat}</span>
      ${soloChip}
      <span class="stars" title="难度 ${game.diff}/3">${fmtStars(game.diff)}</span>
    </div>
    <h2 class="game-name">${game.name}</h2>
    <p class="game-rule">${esc(game.rule)}</p>
    ${game.note ? `<p class="game-note">📝 ${esc(game.note)}</p>` : ''}
    <div class="game-bonus">
      <div class="bonus-main">
        <span class="bonus-label">本关加成</span>
        <span class="bonus-value ${bonus >= 0 ? 'pos' : 'neg'}">${describeBonus(game, bonus)}</span>
        <span class="bonus-sub">影响「${game.bonusLabel}」 · 属性权重 ${attrWeightsText(game)}</span>
      </div>
      <div class="bonus-parts">${parts}</div>
    </div>
    <div class="game-pen">${penText}</div>
    <button class="btn btn-primary btn-huge" id="btn-play">🎮 开始挑战</button>
  </div>`;
}

function refreshPlayerPanel() {
  const panel = document.getElementById('player-panel');
  const race = state.race;
  if (!panel || !race) return;
  const p = race.player;
  const team = p.def;
  const runTeam = p.seasonTeam;
  const game = race.playerGame;
  const me = CHARACTERS[p.playerCharId];
  const mate = p.teammateId ? CHARACTERS[p.teammateId] : null;
  const hasSanmu = p.playerCharId === 'sanmu' || p.teammateId === 'sanmu';

  const header = `<div class="pp-head">
    <div class="pp-team">
      ${teamPairHTML(team.members, { size: 'md', dye: runTeam.dyed })}
      <div>
        <div class="pp-name">${team.name} <span class="pp-you">你 · ${me.emoji} ${me.name}</span></div>
        <div class="pp-sub">${mate ? `队友 ${mate.emoji} ${mate.name}（双人关接力回合） · ` : ''}今日已通关 <b id="pp-cleared">${p.clearedIds.length}</b> / ${race.games.length} 关 · ${p.gaveUpUsed ? '已用掉放弃' : '放弃机会还在'}</div>
      </div>
    </div>
    <div class="pp-badges">
      ${p.buffs.punishedPrev ? '<span class="badge badge-gold">知耻后勇 全属性+5</span>' : ''}
      ${p.trailing && !race.ended && hasSanmu ? '<span class="badge badge-pink">今日垫底 · 在场的神+15%</span>' : ''}
      ${race.overtimeUsed ? '<span class="badge">已加时30′</span>' : ''}
    </div>
  </div>`;

  let body = '';
  if (race.ended) {
    body = `<div class="pp-done"><div class="pp-done-emoji">🏁</div><h3>今天的竞速结束啦</h3><p>正在结算今日成绩…</p></div>`;
  } else if (p.finished || !game) {
    body = `<div class="pp-done">
      <div class="pp-done-emoji">🎉</div>
      <h3>你已通关今天全部关卡！</h3>
      <p>其他队伍还在赛道上，点击右上角「⏩ 快进到结算」看看今天的名次吧。</p>
    </div>`;
  } else {
    body = gameCardHTML(game, p);
  }

  panel.innerHTML = header + body + `<div class="pp-foot">${growthSummary(p)}</div>`;
  const playBtn = document.getElementById('btn-play');
  if (playBtn) {
    playBtn.onclick = () => {
      playBtn.blur();
      startAttempt();
    };
  }
}

// ════════════════════════ 时钟推进 ════════════════════════

function startTicking() {
  stopTicking();
  state.lastTick = performance.now();
  let n = 0;
  state.tickTimer = setInterval(() => {
    const race = state.race;
    if (!race) return;
    if (state.paused || race.ended) {
      state.lastTick = performance.now();
      return;
    }
    const now = performance.now();
    const dtSec = Math.min(1, (now - state.lastTick) / 1000);
    state.lastTick = now;
    race.tick(dtSec * MIN_PER_SEC);
    n++;
    if (n % 2 === 0 || race.ended) updateRaceHUD();
    if (race.ended) {
      if (state.modal && state.modal.kind === 'engine') closeModal(true);
      onRaceEnded();
    }
  }, 100);
}

function stopTicking() {
  if (state.tickTimer) {
    clearInterval(state.tickTimer);
    state.tickTimer = 0;
  }
}

function flashClockPenalty(mins) {
  if (!(mins > 0)) return;
  const clock = document.getElementById('race-clock');
  const floatEl = document.getElementById('clock-float');
  if (!clock) return;
  clock.classList.remove('hit', 'bonus');
  void clock.offsetWidth;
  clock.classList.add('hit');
  if (floatEl) {
    floatEl.textContent = `-${mins}′`;
    floatEl.classList.remove('show', 'bonus');
    void floatEl.offsetWidth;
    floatEl.classList.add('show');
  }
}

// 完美判定回补倒计时：时钟绿色闪烁 + 绿色 +N′ 浮字
function flashClockBonus(mins) {
  if (!(mins > 0)) return;
  const clock = document.getElementById('race-clock');
  const floatEl = document.getElementById('clock-float');
  if (!clock) return;
  clock.classList.remove('hit', 'bonus');
  void clock.offsetWidth;
  clock.classList.add('bonus');
  if (floatEl) {
    floatEl.textContent = `+${mins}′`;
    floatEl.classList.remove('show', 'bonus');
    void floatEl.offsetWidth;
    floatEl.classList.add('show', 'bonus');
  }
}

// 完美判定奖励：把引擎上报的 perfects / total 折算成倒计时回补
function applyPerfectReward(res) {
  const race = state.race;
  if (!race) return null;
  const perfects = Number(res && res.perfects) || 0;
  const total = Number(res && res.total) || 0;
  const mins = perfectRefund(perfects, total);
  if (!mins) return null;
  const applied = race.refundTime(race.player, mins);
  if (!(applied > 0)) return null;
  flashClockBonus(applied);
  updateRaceHUD();
  return { perfects, total, mins, applied };
}

// ════════════════════════ 玩家操作：开始挑战 / 结算 / 失败 / 放弃 ════════════════════════

function startAttempt() {
  const race = state.race;
  if (!race || race.ended || state.modal) return;
  if (race.tug.pending) {
    maybeOpenTugModal();
    return;
  }
  const p = race.player;
  const game = race.playerGame;
  if (!game || p.finished || p.timeLeft <= 0) return;
  // 三木「在场的神」：每天第一次尝试 15% 直接通关
  if (race.rollPresent()) {
    openPresentModal();
    return;
  }
  openGameModal(game);
}

function openPresentModal() {
  sfx('hit');
  openModal({
    kind: 'banner',
    cls: 'banner-modal',
    html: `<div class="result-banner win">
      <div class="rb-emoji">🌀</div>
      <h2>在场的神！</h2>
      <p>三木今天第一次尝试——「当胜利女神天平倾斜的瞬间」——<b>直接通关</b>！</p>
      <div class="rb-detail">不战而胜，成长照常 +1</div>
      <div class="rb-actions"><button class="btn btn-primary btn-big" id="rb-present">收下这一关</button></div>
    </div>`,
    onClose: () => afterModalClosed(),
  });
  document.getElementById('rb-present').onclick = () => {
    const race = state.race;
    const game = race.playerGame;
    if (!game) {
      closeModal(true);
      afterModalClosed();
      return;
    }
    const out = doPlayerClear(game);
    sfx('clear');
    closeModal(true);
    if (out.cleared) toast(`🌀 在场的神！第 ${game.id} 关「${game.name}」直接通过，${ATTR_MAP[out.cleared.growthAttr].name} +1`, 'ok', 3200);
    afterModalClosed();
  };
}

function doPlayerClear(game) {
  const race = state.race;
  const cleared = race.playerClearCurrent();
  if (!cleared) return { cleared: null, duel: null };
  let duel = null;
  if (game.special === 'duel') duel = race.resolveHandDuel();
  return { cleared, duel };
}

// ── 小游戏进行中的「放弃本关」UI（弹窗内确认条，不打断当前引擎） ──

function giveUpUiHTML({ btnLabel, confirmText, yesLabel, noLabel = '继续挑战', disabled = false }) {
  return {
    btn: `<button class="btn btn-danger btn-sm em-giveup" id="em-giveup" type="button"${disabled ? ' disabled title="今天已经用过放弃机会了"' : ''}>${btnLabel}</button>`,
    confirm: `<div class="em-giveup-confirm" id="em-giveup-confirm" hidden>
      <span class="egc-text">${confirmText}</span>
      <span class="egc-actions">
        <button class="btn btn-danger btn-sm" id="em-giveup-yes" type="button">${yesLabel}</button>
        <button class="btn btn-ghost btn-sm" id="em-giveup-no" type="button">${noLabel}</button>
      </span>
    </div>`,
  };
}

function gameGiveUpUi(p, game) {
  return giveUpUiHTML({
    btnLabel: p.gaveUpUsed ? '🏳️ 已用掉放弃' : `🏳️ 放弃本关 (+${GIVE_UP_COST}′)`,
    disabled: p.gaveUpUsed,
    confirmText: `🏳️ 放弃第 ${game.id} 关「${esc(game.name)}」？只跳过当前这一关（不计通关），后续关卡照常继续；罚时 <b>+${GIVE_UP_COST} 分钟</b>（直接从今日倒计时扣除）。`,
    yesLabel: `确认放弃 (+${GIVE_UP_COST}′)`,
    noLabel: '继续挑战',
  });
}

function bindGiveUpUi(el, onConfirm) {
  const btn = el.querySelector('#em-giveup');
  const bar = el.querySelector('#em-giveup-confirm');
  if (!btn || !bar || btn.disabled) return;
  const yes = el.querySelector('#em-giveup-yes');
  const no = el.querySelector('#em-giveup-no');
  btn.onclick = () => {
    btn.blur();
    bar.hidden = !bar.hidden;
  };
  no.onclick = () => {
    no.blur();
    bar.hidden = true;
  };
  yes.onclick = () => {
    yes.blur();
    bar.hidden = true;
    onConfirm();
  };
}

function bindFailButtons() {
  const retry = document.getElementById('rb-retry');
  if (retry)
    retry.onclick = () => {
      retry.blur();
      closeModal(true);
      if (state.race && state.race.ended) onRaceEnded();
      else if (state.race && !state.race.tug.pending) startAttempt();
      else afterModalClosed();
    };
  const giveUpBtn = document.getElementById('rb-giveup');
  if (giveUpBtn)
    giveUpBtn.onclick = () => {
      giveUpBtn.blur();
      doGiveUp();
    };
}

// turn: 0 = 你的回合，1 = 队友回合（双人关第二回合，由你代队友操作，判定按队友属性）
function openGameModal(game, opts = {}) {
  const race = state.race;
  const p = race.player;
  const duo = isDuo(game);
  const turn = duo && opts.turn === 1 ? 1 : 0;
  const mateTurn = turn === 1;
  const actorId = mateTurn ? p.teammateId : p.playerCharId;
  const actor = CHARACTERS[actorId];
  const mateInfo = duo ? race.duoInfo(p) : null;
  const mate = mateInfo ? CHARACTERS[mateInfo.mateId] : null;
  const stat = gameStatForChar(p, actorId, game);
  const playGame = roundGame(game, turn);
  const pen = failPenaltyInfo(p, game);
  const penNote = pen.daxiaFree ? '🦐 规则漏洞：今日首次失败免罚' : `失败罚时 -${pen.actual} 分钟（扣倒计时）${pen.zhebie ? '（撒撒的 -1）' : ''}`;
  const gu = gameGiveUpUi(p, game);

  const chipHTML = duo
    ? game.duoRelay
      ? `<span class="chip chip-duo">🤝 双人关 · 交替接力</span>`
      : `<span class="chip chip-duo">🤝 双人关 · ${mateTurn ? '队友回合 2/2' : '你的回合 1/2'}</span>`
    : isCoop(game)
      ? `<span class="chip chip-duo">🤝 双人配合 · 一次通过</span>`
      : `<span class="chip chip-solo">👤 单人关</span>`;
  const bonusTitle = mateTurn ? `队友 ${actor.emoji} ${esc(actor.name)} 本关加成` : duo ? '你的本关加成' : '本关加成';
  const bonusSub =
    (duo
      ? mateTurn
        ? `按队友 ${esc(actor.name)} 自己的属性、特长与队伍羁绊计算，影响「${game.bonusLabel}」`
        : `按你自己的属性、特长与队伍羁绊计算，影响「${game.bonusLabel}」`
      : `影响「${game.bonusLabel}」`) +
    (['timing', 'rhythm', 'charge', 'charge2'].includes(game.engine)
      ? ' · 命中区中心金色为完美区，完美判定可回补倒计时'
      : '');

  let duoNote = '';
  if (duo) {
    const who = mate || actor;
    let head = '';
    let body = '';
    if (game.duoRelay) {
      head = `🤝 双人关 · 交替接力（共 ${playGame.cfg?.hits || 10} 次）`;
      body = `${esc(game.duoDesc || '你与队友交替出手')}：两人轮流出手、由你全程按键，<b>每一次判定区宽度都按当前出手者自己的属性与特长计算</b>；中途断了从头再来。`;
    } else if (mateTurn) {
      head = `✅ 你的部分已通过 · 轮到队友 ${who.emoji} ${esc(who.name)} 出手（回合 2/2）`;
      body = `现在由你代队友操作，判定区 / 成功率按 <b>队友自己的属性与特长</b> 计算；<b>通过即本关通过</b>，你与队友的主属性各 +1。失手同样整组失败（从你的回合重新开始）。`;
    } else {
      head = `🤝 双人关 · 你的回合 1/2：先由你亲手完成自己的部分`;
      body = `${game.duoDesc ? `本关流程：<b>${esc(game.duoDesc)}</b>。` : ''}你通过后，轮到队友 ${who.emoji} ${esc(who.name)} 出手（由你代队友操作，判定按队友属性）；<b>两人都通过才算过关</b>，通过后你与队友主属性各 +1。`;
    }
    duoNote = `<div class="duo-note" id="duo-note">
        <div class="duo-note-avatar">${avatarHTML(who.id, { size: 'md' })}</div>
        <div class="duo-note-main">
          <b>${head}</b>
          <span>${body}</span>
        </div>
      </div>`;
  }

  const el = openModal({
    kind: 'engine',
    cls: 'engine-modal',
    html: `
      <header class="em-head">
        <div class="em-title">
          <span class="em-no">第 ${game.id} 关</span>
          <h2>${game.name}</h2>
          <span class="chip chip-${catClass(game.cat)}">${game.cat}</span>
          ${chipHTML}
          <span class="stars">${fmtStars(game.diff)}</span>
        </div>
        <div class="em-meta">
          <span class="em-bonus">${bonusTitle} <b>${describeBonus(playGame, stat.bonus)}</b></span>
          <span class="em-pen">${penNote}</span>
          <span class="em-stats">${stat.parts.map((pp) => `${ATTR_ICONS[pp.attr]}${pp.value}`).join(' ')}</span>
          ${gu.btn}
        </div>
      </header>
      ${gu.confirm}
      ${duoNote}
      <div class="em-root" id="engine-root"></div>
      <div class="em-banner" id="attempt-banner" hidden></div>`,
  });
  el.classList.add('engine-shell');
  bindGiveUpUi(el, () => {
    closeModal(true);
    doGiveUp();
  });

  const root = el.querySelector('#engine-root');
  const ctx = {
    root,
    game: playGame,
    bonus: stat.bonus,
    stat,
    actor: { id: actorId, name: actor.name, short: actor.short, isMate: mateTurn },
    rng: Math.random,
    sfx,
    addPenalty(mins) {
      const applied = race.applyPenalty(race.player, mins);
      flashClockPenalty(applied);
      return applied;
    },
    softFail() {
      race.player.failStreak++;
    },
    finish(res) {
      onEngineFinish(res, { game, turn });
    },
  };
  if (game.duoRelay && mate) {
    ctx.relay = {
      bonuses: [stat.bonus, mateInfo.bonus],
      names: [CHARACTERS[p.playerCharId].short, mate.short],
    };
  }
  state.modal.game = game;
  state.modal.engine = mountEngine(playGame, ctx);
}

function onEngineFinish(res, meta = {}) {
  const m = state.modal;
  if (!m || m.kind !== 'engine' || m.finished) return;
  m.finished = true;
  if (m.engine) {
    try {
      m.engine.destroy();
    } catch {
      /* 忽略 */
    }
    m.engine = null;
  }
  state.engine = null;
  const race = state.race;
  const game = meta.game || m.game;
  const turn = meta.turn || 0;
  if (!race || race.ended) {
    closeModal(true);
    onRaceEnded();
    return;
  }
  if (res && res.success) {
    if (isDuo(game) && game.special !== 'sudden') {
      // 双人关：你的回合通过后，队友回合也是真实可玩的一回合（按队友属性判定）
      if (!game.duoRelay && turn === 0) {
        openGameModal(game, { turn: 1 });
        return;
      }
      handleDuoClearFromEngine(game, res);
      return;
    }
    handleClearFromEngine(game, res);
  } else handleFailFromEngine(game, res || {}, { turn });
}

// 双人关两人都通过（或交替接力完成）：你与队友各成长主属性 +1
function handleDuoClearFromEngine(game, res) {
  const race = state.race;
  const p = race.player;
  const out = race.playerDuoClearCurrent();
  sfx('clear');
  if (!out) {
    closeModal(true);
    afterModalClosed();
    return;
  }
  const mate = CHARACTERS[p.teammateId];
  const growthName = ATTR_MAP[out.growthAttr].name;
  const nextGame = race.playerGame;
  const how = game.duoRelay ? `你与队友 ${esc(mate.short)} 交替接力成功` : `你与队友 ${esc(mate.name)} 都通过了`;
  const reward = applyPerfectReward(res);
  const perfectLine = reward ? `<br>✨ 完美判定 ${reward.perfects}/${reward.total} → 倒计时回补 ${reward.applied} 分钟` : '';
  const detail = `${res.detail ? esc(res.detail) + ' · ' : ''}🤝 ${how} · 成长：你与队友 ${esc(mate.short)} ${growthName} 各 +1${perfectLine}`;
  updateRaceHUD();
  refreshPlayerPanel();
  showAttemptResult('win', {
    emoji: '🤝',
    title: `第 ${game.id} 关「${game.name}」通过！`,
    detail,
    note: p.finished || !nextGame ? '你已通关今天全部关卡！等待其他队伍结束…' : `下一关：第 ${nextGame.id} 关「${nextGame.name}」`,
    showNext: true,
  });
}

function handleClearFromEngine(game, res) {
  const race = state.race;
  const p = race.player;
  const out = doPlayerClear(game);
  sfx('clear');
  if (!out.cleared) {
    closeModal(true);
    afterModalClosed();
    return;
  }
  let extra = '';
  if (out.duel) {
    const rv = race.teamMap[out.duel.rivalId];
    extra = out.duel.rivalPassed ? `🤝 ${rv.def.name} 也连对 10 次，对手无罚时` : `🤝 ${rv.def.name} 对抗失败，罚时 +30 分钟！`;
  }
  const growthName = ATTR_MAP[out.cleared.growthAttr].name;
  const nextGame = race.playerGame;
  const isLast = p.finished || !nextGame;
  const reward = applyPerfectReward(res);
  const perfectLine = reward ? `<br>✨ 完美判定 ${reward.perfects}/${reward.total} → 倒计时回补 ${reward.applied} 分钟` : '';
  const detail = `${res.detail ? esc(res.detail) + ' · ' : ''}成长：你 ${growthName} +1${extra ? '<br>' + extra : ''}${perfectLine}`;
  updateRaceHUD();
  refreshPlayerPanel();
  showAttemptResult('win', {
    emoji: '🎉',
    title: `第 ${game.id} 关「${game.name}」通过！`,
    detail,
    note: p.finished || !nextGame ? '你已通关今天全部关卡！等待其他队伍结束…' : `下一关：第 ${nextGame.id} 关「${nextGame.name}」`,
    showNext: true,
  });
}

function handleFailFromEngine(game, res, opts = {}) {
  const race = state.race;
  const p = race.player;
  const mateTurn = opts.turn === 1 && !!p.teammateId;
  const r = race.playerFailCurrent(attemptPenalty(game), { duo: mateTurn });
  sfx('fail');
  flashClockPenalty(r.penalty);
  updateRaceHUD();
  refreshPlayerPanel();

  if (race.ended || p.timeLeft <= 0) {
    showAttemptResult('lose', {
      emoji: '⏰',
      title: '时间耗尽！',
      detail: res.detail ? esc(res.detail) : '',
      note: '三小时用完了，正在结算今日成绩…',
      auto: 1600,
    });
    return;
  }
  const penLine = r.free ? '🦐 徐大虾「规则漏洞」发动：本次失败不罚时！' : `⏱️ 倒计时扣除 ${r.penalty} 分钟`;
  const remain = p.gaveUpUsed ? '今天已经用过「放弃」机会了，只能再来一次。' : `也可以放弃本关：只跳过这一关、后续照常继续，罚时 +${GIVE_UP_COST} 分钟。`;
  const buttons = [{ id: 'rb-retry', label: '🔁 再来一次', cls: 'btn-primary btn-big' }];
  if (!p.gaveUpUsed) buttons.push({ id: 'rb-giveup', label: `🏳️ 放弃本关 (+${GIVE_UP_COST}′)`, cls: 'btn-danger' });
  const mateShort = mateTurn ? CHARACTERS[p.teammateId].short : '';
  const detail = mateTurn
    ? `✅ 你的部分已通过 · ${penLine}<br><span class="duo-fail-sub">本关需要两人都通过，再来一次将从你的回合重新开始。</span>`
    : penLine;
  showAttemptResult('lose', {
    emoji: r.free ? '🦐' : '❌',
    title: mateTurn
      ? `队友 ${esc(mateShort)} 失手了！${res.detail ? '「' + esc(res.detail) + '」' : ''}`
      : `失手了！${res.detail ? '「' + esc(res.detail) + '」' : ''}`,
    detail,
    note: remain,
    buttons,
  });
  bindFailButtons();
}

function showAttemptResult(kind, { emoji, title, detail, note, showNext = false, auto = 0, buttons = [] }) {
  const m = state.modal;
  if (!m) return;
  m.el.className = 'modal engine-modal result';
  m.el.innerHTML = `<div class="result-banner ${kind}">
    <div class="rb-emoji">${emoji}</div>
    <h2>${title}</h2>
    ${detail ? `<div class="rb-detail">${detail}</div>` : ''}
    ${note ? `<div class="rb-note">${note}</div>` : ''}
    <div class="rb-actions">
      ${buttons.map((b) => `<button class="btn ${b.cls || 'btn-ghost'}" id="${b.id}">${b.label}</button>`).join('')}
      ${showNext ? `<button class="btn ${buttons.length ? 'btn-ghost' : 'btn-primary btn-big'}" id="rb-next">继续 ▶</button>` : ''}
    </div>
  </div>`;
  const next = m.el.querySelector('#rb-next');
  if (next)
    next.onclick = () => {
      next.blur();
      closeModal();
    };
  if (m.kind === 'engine' && !buttons.length && !showNext) m.onClose = () => afterModalClosed();
  else if (m.kind === 'engine') m.onClose = () => afterModalClosed();
  if (auto) {
    modalLater(() => {
      if (state.modal === m) closeModal();
    }, auto);
  }
}

function afterModalClosed() {
  const race = state.race;
  if (!race) return;
  if (!race.ended) {
    refreshPlayerPanel();
    updateRaceHUD();
  }
  if (race.ended) {
    onRaceEnded();
    return;
  }
  maybeOpenTugModal();
}

// ════════════════════════ 放弃 / 快进 ════════════════════════

function confirmGiveUp() {
  const race = state.race;
  if (!race || race.ended) return;
  const p = race.player;
  if (p.gaveUpUsed) {
    toast('今天已经用过「放弃」了，每队每天只有 1 次', 'warn');
    return;
  }
  if (!race.playerGame || p.finished) {
    toast('当前没有可放弃的关卡', 'warn');
    return;
  }
  if (state.modal && state.modal.kind === 'engine') {
    toast('请先完成或结束当前的小游戏', 'warn');
    return;
  }
  const game = race.playerGame;
  openModal({
    kind: 'confirm',
    cls: 'confirm-modal',
    dismissible: true,
    html: `<div class="confirm-box">
      <div class="rb-emoji">🏳️</div>
      <h3>放弃第 ${game.id} 关「${game.name}」？</h3>
      <p><b>只跳过当前这一关</b>（不计通关），后续关卡照常继续；从今日 3 小时倒计时里<b>扣除 ${GIVE_UP_COST} 分钟</b>，倒计时归零当天立即结束。每队每天只有 1 次放弃机会。</p>
      <div class="rb-actions">
        <button class="btn btn-danger btn-big" id="cf-yes">确认放弃 (+${GIVE_UP_COST}′)</button>
        <button class="btn btn-ghost" id="cf-no">再想想</button>
      </div>
    </div>`,
    onClose: () => afterModalClosed(),
  });
  document.getElementById('cf-no').onclick = () => closeModal();
  document.getElementById('cf-yes').onclick = () => {
    closeModal(true);
    doGiveUp();
  };
}

function doGiveUp() {
  const race = state.race;
  if (!race || race.ended) return;
  const skipped = race.playerGame;
  const ok = race.playerGiveUp();
  if (!ok) {
    toast('现在无法放弃', 'warn');
    closeModal(true);
    afterModalClosed();
    return;
  }
  sfx('penalty');
  const next = race.playerGame;
  const tail = race.ended || !next
    ? '今天已没有更多关卡'
    : `下一关：第 ${next.id} 关「${esc(next.name)}」照常继续`;
  toast(`🏳️ 已跳过第 ${skipped.id} 关「${esc(skipped.name)}」，倒计时扣除 ${GIVE_UP_COST} 分钟 · ${tail}`, 'warn', 3600);
  closeModal(true);
  if (race.ended) onRaceEnded();
  else afterModalClosed();
}

function confirmFastForward() {
  const race = state.race;
  if (!race || race.ended) return;
  if (state.modal && state.modal.kind === 'engine') {
    toast('请先完成或结束当前的小游戏', 'warn');
    return;
  }
  openModal({
    kind: 'confirm',
    cls: 'confirm-modal',
    dismissible: true,
    html: `<div class="confirm-box">
      <div class="rb-emoji">⏩</div>
      <h3>快进到今日结算？</h3>
      <p>剩余时间会直接流逝：<b>你今天还没通过的关卡将全部跳过、不再计分</b>（与「放弃本关」不同，这是结束今天剩余赛程），其他队伍按模拟结果跑完剩下的赛程。</p>
      <div class="rb-actions">
        <button class="btn btn-primary btn-big" id="ff-yes">确认快进</button>
        <button class="btn btn-ghost" id="ff-no">继续比赛</button>
      </div>
    </div>`,
    onClose: () => {
      if (state.race && state.race.ended) onRaceEnded();
    },
  });
  document.getElementById('ff-no').onclick = () => closeModal();
  document.getElementById('ff-yes').onclick = () => {
    closeModal(true);
    const r = state.race;
    if (!r || r.ended) return;
    sfx('whistle');
    r.fastForward();
    if (r.ended) onRaceEnded();
  };
}

// ════════════════════════ 拔河对阵 ════════════════════════

function maybeOpenTugModal() {
  const race = state.race;
  if (!race || race.ended || state.modal) return;
  const pending = race.tug.pending;
  if (!pending) return;
  openTugModal(pending);
}

function openTugModal(pending) {
  const race = state.race;
  const opp = race.teamMap[pending.opponentId];
  const player = race.player;
  const tugGame = GAME_MAP[5];
  const me = CHARACTERS[player.playerCharId];
  const myStat = gameStatForChar(player, player.playerCharId, tugGame);
  const myStamina = charStat(player, player.playerCharId, 'stamina').value;
  const oppStat = gameStat(opp, tugGame);
  state.paused = true;
  const gu = giveUpUiHTML({
    btnLabel: '🏳️ 放弃拔河 (+30′)',
    confirmText: '🏳️ 放弃拔河？直接判负，你的计时器罚时 <b>+30 分钟</b>，对手直接获胜。',
    yesLabel: '确认放弃 (+30′)',
    noLabel: '继续拔河',
  });

  const el = openModal({
    kind: 'engine',
    cls: 'engine-modal tug-modal',
    pauseClock: true,
    html: `
      <header class="em-head">
        <div class="em-title">
          <span class="em-no">💪 拔河 · 第 ${pending.matchNo} 局</span>
          <h2>你（${me.emoji} ${esc(me.short)}） vs ${opp.def.name}</h2>
          <span class="chip chip-duel">对抗</span>
          <span class="chip chip-solo">👤 单人关</span>
        </div>
        <div class="em-meta">
          <span class="em-bonus">你的体力 <b>${myStamina}</b></span>
          <span class="em-pen">对手体力 <b>${teamStat(opp, 'stamina').value}</b></span>
          <span class="em-stats">${pending.matchNo === 1 ? '第一局：最先到达的两队' : '第二局：第一局胜者 vs 第 3 支到达的队伍'}</span>
          ${gu.btn}
        </div>
      </header>
      ${gu.confirm}
      <div class="em-root" id="engine-root"></div>`,
  });
  el.classList.add('engine-shell');

  let finished = false;
  const finishTug = (win, opts = {}) => {
    if (finished) return;
    finished = true;
    if (state.modal && state.modal.engine) {
      try {
        state.modal.engine.destroy();
      } catch {
        /* 忽略 */
      }
      state.modal.engine = null;
    }
    race.applyPlayerTug(win);
    sfx(opts.giveUp ? 'penalty' : win ? 'clear' : 'fail');
    updateRaceHUD();
    refreshPlayerPanel();
    showAttemptResult(win ? 'win' : 'lose', {
      emoji: opts.giveUp ? '🏳️' : win ? '💪' : '😵',
      title: opts.giveUp
        ? `放弃拔河…${opp.def.name} 获胜，你被罚时 +30 分钟`
        : win
          ? `拔河获胜！${opp.def.name} 罚时 +30 分钟`
          : '拔河失利…你被罚时 +30 分钟',
      detail: opts.giveUp
        ? '主动放弃对阵，按规则直接判负并罚时 30 分钟。'
        : win
          ? `你把 ${opp.def.name} 拉过了中线，对手的计时器直接罚掉 30 分钟！`
          : `${opp.def.name} 把你拉了过去，你的计时器被罚掉 30 分钟。`,
      showNext: true,
    });
  };
  bindGiveUpUi(el, () => finishTug(false, { giveUp: true }));

  const ctx = {
    root: el.querySelector('#engine-root'),
    game: tugGame,
    bonus: myStat.bonus,
    stat: myStat,
    rng: Math.random,
    sfx,
    oppName: opp.def.name,
    oppBonus: oppStat.bonus,
    addPenalty() {
      return 0;
    },
    softFail() {},
    finish(res) {
      finishTug(!!res.success);
    },
  };
  state.modal.game = tugGame;
  state.modal.engine = mountEngine(tugGame, ctx);
}

// ════════════════════════ 第二天加赛：秒杀版·扔水瓶 ════════════════════════

function openSuddenModal() {
  const race = state.race;
  const game = GAME_MAP[100];
  const player = race.player;
  const me = CHARACTERS[player.playerCharId];
  const mate = player.teammateId ? CHARACTERS[player.teammateId] : null;
  const stat = gameStatForChar(player, player.playerCharId, game);
  const mateStat = player.teammateId ? gameStatForChar(player, player.teammateId, game) : null;
  state.paused = true;
  const gu = giveUpUiHTML({
    btnLabel: '🏳️ 放弃加赛',
    confirmText: '🏳️ 放弃加赛？直接视为未通过加赛，其他队伍照常判定。',
    yesLabel: '确认放弃加赛',
    noLabel: '继续加赛',
  });

  const el = openModal({
    kind: 'engine',
    cls: 'engine-modal',
    pauseClock: true,
    html: `
      <header class="em-head">
        <div class="em-title">
          <span class="em-no">⏰ 加时结束 · 仍无人通过第 19 关</span>
          <h2>${game.name}</h2>
          <span class="chip chip-special">加赛</span>
          <span class="chip chip-duo">🤝 双人关</span>
        </div>
        <div class="em-meta">
          <span class="em-bonus">你（${me.emoji} ${esc(me.name)}）本关加成 <b>${describeBonus(game, stat.bonus)}</b></span>
          <span class="em-stats">${mate ? `队友 ${mate.emoji} ${esc(mate.short)} 第二投按 TA 自己的加成判定（${describeBonus(game, mateStat.bonus)}）` : '组内两人都立住才算通过'}</span>
          ${gu.btn}
        </div>
      </header>
      ${gu.confirm}
      <div class="em-root" id="engine-root"></div>`,
  });
  el.classList.add('engine-shell');
  bindGiveUpUi(el, () => resolveSudden({ success: false, detail: '你放弃了加赛' }));

  const root = el.querySelector('#engine-root');
  root.innerHTML = `<div class="sudden-intro">
      <p>限时 3 小时 + 加时 ${OVERTIME} 分钟，仍然没有任何队伍通过第 19 关「扔水瓶」！</p>
      <p>按照赛制进入 <b>秒杀版·扔水瓶</b> 加赛：三队依次上场，<b>组内两人都立住</b> 才算小组通过；没有通过的队伍里，今日进度最靠后的接受染头。</p>
      <p class="sudden-warn">组内两人<b>各亲手扔一投</b>：先由你操控的 ${me.emoji} ${esc(me.name)} 出手，立住后轮到队友 ${mate ? `${mate.emoji} ${esc(mate.name)}` : '队友'} 出手（由你代队友按键，判定区按 TA 自己的属性与特长计算）——两人都立住才算小组通过。</p>
      <button class="btn btn-primary btn-huge" id="sudden-go">🍶 开始加赛</button>
    </div>`;
  root.querySelector('#sudden-go').onclick = () => {
    sfx('whistle');
    root.innerHTML = '';
    let finished = false;
    const ctx = {
      root,
      game,
      bonus: stat.bonus,
      stat,
      rng: Math.random,
      sfx,
      memberNames: [me.short, mate ? mate.short : '队友'],
      bonuses: [stat.bonus, mateStat ? mateStat.bonus : stat.bonus],
      addPenalty() {
        return 0;
      },
      softFail() {},
      finish(res) {
        if (finished) return;
        finished = true;
        resolveSudden(res || {});
      },
    };
    state.modal.engine = mountEngine(game, ctx);
  };
}

function resolveSudden(playerRes) {
  const race = state.race;
  if (state.modal && state.modal.engine) {
    try {
      state.modal.engine.destroy();
    } catch {
      /* 忽略 */
    }
    state.modal.engine = null;
  }
  const sudden = {};
  for (const t of race.teams) {
    if (t.isPlayer) sudden[t.id] = !!playerRes.success;
    else sudden[t.id] = race.simulateSuddenAI(t);
  }
  race.applySuddenDeath(sudden);
  sfx(playerRes.success ? 'clear' : 'fail');
  updateRaceHUD();
  const meShort = CHARACTERS[race.season.playerCharId]?.short || '你';
  const rows = race.teams
    .map((t) => {
      const pass = sudden[t.id];
      const c19 = t.clearedIds.includes(19);
      return `<li class="${pass ? 'ok' : 'bad'}"><span class="s-name">${t.isPlayer ? `你·${meShort} · ` : ''}${t.def.name}</span><span class="s-res">${pass ? '✅ 通过' : '❌ 未通过'}${c19 ? '（限时内已通过第 19 关）' : ''}</span></li>`;
    })
    .join('');
  showAttemptResult(playerRes.success ? 'win' : 'lose', {
    emoji: '🍶',
    title: playerRes.success ? '加赛通过！' : '加赛未通过…',
    detail: `${playerRes.detail ? esc(playerRes.detail) + '<br>' : ''}<ul class="sudden-list">${rows}</ul>`,
    note: '通过加赛的队伍排在前面；未通过的按今日进度决定今天的最后一名。',
    buttons: [{ id: 'rb-sudden-done', label: '查看今日结算 🏁', cls: 'btn-primary btn-big' }],
  });
  const done = document.getElementById('rb-sudden-done');
  done.onclick = () => {
    done.blur();
    closeModal(true);
    showDayResult();
  };
}

// ════════════════════════ 每日结算 ════════════════════════

function onRaceEnded() {
  const race = state.race;
  if (!race || !race.result) return;
  if (state.endedHandled) return;
  state.endedHandled = true;
  stopTicking();
  state.paused = true;
  if (state.modal) closeModal(true);
  const res = race.result;
  if (res.suddenNeeded && !res.sudden) {
    openSuddenModal();
    return;
  }
  showDayResult();
}

function showDayResult() {
  const race = state.race;
  const season = state.season;
  const res = race.result;
  if (!res) return;
  stopTicking();
  state.paused = true;
  closeModal(true);

  const punished = season.teamMap[res.punishedTeamId];
  if (res.dyeColor) {
    renderDayResult();
    return;
  }
  if (punished.isPlayer) {
    openDyeModal(res);
    return;
  }
  res.dyeColor = season.applyDye(punished.id, randomDyeKey());
  renderDayResult();
}

function openDyeModal(res) {
  const season = state.season;
  const race = state.race;
  const team = season.player;
  const total = race.games.length;
  const cleared = team.dayResults[res.dayNumber - 1]?.cleared ?? 0;
  const isLastDay = race.dayNumber >= DAYS.length;
  const progressLine = cleared >= total
    ? `第 ${res.dayNumber} 天你通过了全部 <b>${total}</b> 关，但罚时更多，最终排名垫底。`
    : `第 ${res.dayNumber} 天你只通过了 <b>${cleared} / ${total}</b> 关，排名垫底。`;
  const tail = isLastDay
    ? '挑一个颜色染上半边头发吧——赛季收官，留个纪念！'
    : '挑一个颜色染上半边头发吧——明天全队全属性 +5「知耻后勇」。';
  const el = openModal({
    kind: 'dye',
    cls: 'confirm-modal dye-modal',
    html: `<div class="confirm-box">
      <div class="rb-emoji">🎨</div>
      <h3>今天是最后一名…接受「半头染发」！</h3>
      <p>${progressLine}${tail}</p>
      <div class="dye-row">
        ${DYE_COLORS.map((c) => `<button class="dye-btn" data-dye="${c.key}" style="--dye:${c.hex}"><span class="dye-dot"></span><span>${c.name}</span></button>`).join('')}
      </div>
    </div>`,
  });
  el.querySelectorAll('.dye-btn').forEach((btn) => {
    btn.onclick = () => {
      res.dyeColor = season.applyDye(team.id, btn.dataset.dye);
      res.dyeChosenByPlayer = true;
      sfx('penalty');
      closeModal(true);
      renderDayResult();
    };
  });
}

function renderDayResult() {
  state.screen = 'result';
  const race = state.race;
  const season = state.season;
  const res = race.result;
  const day = race.dayCfg;
  const games = race.games;
  const total = games.length;
  const medals = ['🥇', '🥈', '🥉'];
  const isLastDay = race.dayNumber >= DAYS.length;
  const pChar = CHARACTERS[season.playerCharId];
  const pMate = season.teammateId ? CHARACTERS[season.teammateId] : null;

  const rows = res.ranking
    .map((r, i) => {
      const def = TEAM_MAP[r.teamId];
      const st = season.teamMap[r.teamId];
      const isP = r.isPlayer;
      const punished = r.teamId === res.punishedTeamId;
      const chips = games
        .map((g) => {
          if (r.clearedIds.includes(g.id)) return `<span class="gchip ok" title="${esc(g.name)}：通过">${g.id}</span>`;
          if (r.gaveUpIds.includes(g.id)) return `<span class="gchip skip" title="${esc(g.name)}：放弃">${g.id}</span>`;
          return `<span class="gchip no" title="${esc(g.name)}：未完成">${g.id}</span>`;
        })
        .join('');
      const sub = isP
        ? `你操作 ${pChar.emoji} ${pChar.name}${pMate ? ` · 队友 ${pMate.emoji} ${pMate.name}` : ''}`
        : def.tag;
      return `<li class="res-row ${isP ? 'is-player' : ''} ${punished ? 'is-punished' : ''}" style="--c:${def.color};--c2:${def.color2}">
        <div class="res-rank">${medals[i] || i + 1}</div>
        <div class="res-team">
          ${teamPairHTML(def.members, { size: 'md', dye: st.dyed })}
          <div><div class="res-name">${def.name}${isP ? ' <i>你</i>' : ''}</div><div class="res-sub">${sub}</div></div>
        </div>
        <div class="res-score"><b>${r.cleared}</b><span>/ ${total} 关</span></div>
        <div class="res-pen">${r.penaltyMinutes ? `罚时 ${r.penaltyMinutes} 分钟` : '无罚时'}${r.finished ? ' · 全部完成 🏁' : ''}</div>
        <div class="res-chips">${chips}</div>
        ${punished ? `<div class="res-punish">🎨 半头染发：<b style="color:${st.dyed?.hex}">${st.dyed?.name || ''}</b>${res.dyeChosenByPlayer && isP ? '（你选的）' : ''} · ${isLastDay ? '赛季收官，染个头留作纪念 🎉' : '明天「知耻后勇」全属性 +5'}</div>` : ''}
      </li>`;
    })
    .join('');

  const special = [];
  if (res.overtimeUsed) special.push(`⏰ 三小时到无人通过第 17 关「钓鱼」→ 全体加时 ${OVERTIME} 分钟`);
  if (res.sudden) special.push('🍶 加时结束仍无人通过第 19 关 → 触发加赛「秒杀版·扔水瓶」：' + race.teams.map((t) => `${t.def.name} ${res.sudden[t.id] ? '通过' : '未通过'}`).join(' / '));
  if (res.tieForLast) special.push('🤝 最后一名出现同为进度的情况，按规则判定垫底队伍染头');

  const pTeam = season.player;
  const pRank = res.ranking.findIndex((r) => r.isPlayer) + 1;

  app.innerHTML = `
  <div class="screen result-screen" style="--pc:${pTeam.def.color};--pc2:${pTeam.def.color2}">
    <header class="result-head">
      <div class="kicker">第 ${race.dayNumber} / 4 天 · 今日女神 ${esc(day.goddess || '—')}</div>
      <h1>DAY ${race.dayNumber} 结算</h1>
      <div class="result-sub">${esc(day.title)}</div>
    </header>
    <div class="result-banner-line">
      ${pRank === 1 ? '👑 今天你是第一名！' : pRank === 2 ? '🥈 今天你排第二，咬得很紧！' : '🎨 今天你排最后，半头染发安排上了…'}
    </div>
    <ul class="res-list">${rows}</ul>
    ${special.length ? `<div class="res-special">${special.map((s) => `<div>${s}</div>`).join('')}</div>` : ''}
    <div class="res-growth">${growthSummary(race.player)}</div>
    <div class="res-actions">
      <button class="btn btn-primary btn-huge" id="btn-next-day">${isLastDay ? '查看赛季总榜 🏆' : `进入第 ${race.dayNumber + 1} 天 →`}</button>
    </div>
  </div>`;

  document.getElementById('btn-next-day').onclick = () => {
    sfx('click');
    if (isLastDay) {
      showFinal();
    } else {
      state.dayIndex = race.dayNumber; // 下一天的下标
      beginDay();
    }
  };
}

// ════════════════════════ 赛季总榜 ════════════════════════

function showFinal() {
  state.screen = 'final';
  stopTicking();
  state.paused = true;
  closeModal(true);
  const season = state.season;
  const ranking = season.finalRanking();
  const champ = ranking[0];
  const pTeam = season.player;
  const pChar = CHARACTERS[season.playerCharId];
  const pMate = season.teammateId ? CHARACTERS[season.teammateId] : null;
  const pRank = ranking.indexOf(pTeam) + 1;
  const isChamp = champ.isPlayer;
  sfx(isChamp ? 'win' : 'whistle');

  const rec = {
    teamId: pTeam.id,
    teamName: pTeam.def.name,
    charId: pChar.id,
    charName: pChar.name,
    cleared: pTeam.seasonCleared,
    rank: pRank,
    championId: champ.id,
    championName: champ.def.name,
    championCleared: champ.seasonCleared,
    isChampion: isChamp,
    clearedByDay: pTeam.dayResults.map((r) => (r ? r.cleared : 0)),
  };
  state.records = saveRun(rec);

  const medals = ['🥇', '🥈', '🥉'];
  const champCard = `<div class="champ-card" style="--c:${champ.def.color};--c2:${champ.def.color2}">
    <div class="champ-crown">👑</div>
    <div class="champ-avatars">${teamPairHTML(champ.def.members, { size: 'xl', dye: champ.dyed })}</div>
    <div class="champ-kicker">第二季 · 通关王（素材王）</div>
    <div class="champ-name">${champ.def.name}</div>
    <div class="champ-sub">${champ.def.members.map((m) => CHARACTERS[m].name).join(' & ')} · 四天共通过 <b>${champ.seasonCleared}</b> 关${champ.isPlayer ? ' · 就是你！🎉' : ''}</div>
  </div>`;

  const headDays = DAYS.map((d) => `<th>第 ${d.day} 天</th>`).join('');
  const tableRows = ranking
    .map((st, i) => {
      const days = DAYS.map((d) => {
        const r = st.dayResults[d.day - 1];
        return `<td>${r ? r.cleared : 0}</td>`;
      }).join('');
      return `<tr class="${st.isPlayer ? 'is-player' : ''} ${st === champ ? 'is-champ' : ''}" style="--c:${st.def.color}">
        <td class="ft-team"><span class="ft-medal">${medals[i] || i + 1}</span>${st.def.name}${st.isPlayer ? ' <i>你</i>' : ''}</td>
        ${days}
        <td class="ft-total">${st.seasonCleared}</td>
        <td>${st.dyeCount ? `🎨×${st.dyeCount}${st.dyed ? `（${st.dyed.name}）` : ''}` : '—'}</td>
      </tr>`;
    })
    .join('');

  const shareText = `我在《下一个是谁》第二季网页同人版里操作「${pChar.emoji} ${pChar.name}」（${pTeam.def.name}），四天通过 ${pTeam.seasonCleared} 关，位列第 ${pRank} 名${isChamp ? '，随队拿下通关王 🏆' : ''}！你能超过我吗？`;

  app.innerHTML = `
  <div class="screen final-screen" style="--pc:${pTeam.def.color};--pc2:${pTeam.def.color2}">
    <header class="final-head">
      <div class="kicker">《下一个是谁》第二季 · 网页同人版</div>
      <h1>🏆 赛季总榜</h1>
    </header>
    <div class="final-top">
      ${champCard}
      <div class="final-you ${isChamp ? 'is-champ' : ''}">
        <div class="fy-label">你的战绩</div>
        <div class="fy-main">${avatarHTML(pChar.id, { size: 'lg', dye: pTeam.dyed })}<div><b>${pChar.emoji} ${pChar.name}</b><span>随「${pTeam.def.name}」出战 · 第 ${pRank} 名 · 共通过 ${pTeam.seasonCleared} 关</span></div></div>
        <div class="fy-sub">${pMate ? `队友 ${pMate.emoji} ${pMate.name}（双人关接力回合） · ` : ''}每日通关：${pTeam.dayResults.map((r, i) => `第${i + 1}天 ${r ? r.cleared : 0} 关`).join(' · ')}</div>
        ${!isChamp ? `<div class="fy-sub">距离通关王「${champ.def.name}」还差 <b>${Math.max(0, champ.seasonCleared - pTeam.seasonCleared)}</b> 关，再来一季试试！</div>` : '<div class="fy-sub">恭喜！你就是这一季的通关王！</div>'}
      </div>
    </div>
    <div class="final-table-wrap">
      <table class="final-table">
        <thead><tr><th>名次 / 队伍</th>${headDays}<th>总计</th><th>染发</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
      <div class="final-note">📺 综艺原版结局：第二季通关王（素材王）是 <b>雨虾组合（徐大虾咯 & 雨哥到处跑）</b>。你复刻了吗？</div>
    </div>
    <div class="final-share">
      <div class="share-label">📣 分享你的战绩</div>
      <div class="share-box" id="share-text">${esc(shareText)}</div>
      <button class="btn btn-ghost btn-sm" id="btn-copy">📋 复制战绩文案</button>
    </div>
    <div class="final-actions">
      <button class="btn btn-primary btn-huge" id="btn-again">🔄 再来一季（换角色）</button>
      <button class="btn btn-ghost btn-big" id="btn-home">🏠 返回首页</button>
    </div>
  </div>`;

  document.getElementById('btn-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      toast('📋 战绩文案已复制到剪贴板！', 'ok');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(document.getElementById('share-text'));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      toast('已选中文案，按 Ctrl+C 复制', 'info');
    }
  };
  document.getElementById('btn-again').onclick = () => renderSelect();
  document.getElementById('btn-home').onclick = () => renderTitle();
}

// ════════════════════════ 启动 ════════════════════════

renderTitle();

// 调试/测试钩子（不影响正常游玩）
window.__WISN__ = { state, renderTitle, renderSelect, startSeason };
