/**
 * src/game/ai.js — AI 领主（守塔 / 法术拦截 / 组合推进 / BOSS 召唤）
 * ------------------------------------------------------------------
 * 行为参数来自 config/levels.js（难度逐级递增）：
 *   reactSec   决策间隔（越小反应越快）
 *   iq         智商：法术命中概率 / 防守意识（0~1）
 *   efficiency 圣水效率：越高越会攒费打关键卡
 *   aggression 进攻欲望：越高越早越频繁渡桥进攻
 * BOSS 机制：第 5/9 关定时放出末日巨人；第 10 关领主亲征并周期召唤护卫。
 */

import { Unit } from "./troops.js";

export class AIController {
  /**
   * @param {object} battle 战斗主控（AI 属于红方）
   * @param {object} levelCfg levels.js 中该关配置
   */
  constructor(battle, levelCfg) {
    this.battle = battle;
    this.cfg = levelCfg;
    this.boss = levelCfg.boss || null;
    this.bossSpawned = false;
    this.escortT = 0;
    this.decisionT = 1.2;         // 首次决策延迟（给玩家缓冲）
  }

  /** AI 手牌（battle 持有 aiDeck） */
  get deck() {
    return this.battle.aiDeck;
  }

  update(dt) {
    const b = this.battle;
    if (b.phase !== "running" && b.phase !== "sudden") return;

    // —— BOSS 定时召唤 ——
    if (this.boss && !this.bossSpawned && b.time >= this.boss.atSec) {
      this.bossSpawned = true;
      this.spawnBoss();
    }
    // —— 领主护卫（第 10 关）：周期性派出护卫队 ——
    if (this.boss && this.boss.escorts && this.bossSpawned) {
      this.escortT += dt;
      if (this.escortT >= 16) {
        this.escortT = 0;
        this.spawnEscort();
      }
    }

    // —— 周期决策 ——
    this.decisionT -= dt;
    if (this.decisionT <= 0) {
      this.decisionT = this.cfg.reactSec * (0.85 + Math.random() * 0.3); // 加随机抖动
      this.think();
    }
  }

  /* ============================================================
   * 决策主流程（优先级：BOSS > 保塔 > 法术拦截 > 进攻推进）
   * ============================================================ */
  think() {
    const b = this.battle;
    const my = { units: b.unitsRed, towers: b.towersRed };
    const foe = { units: b.unitsBlue };

    // 1) 保塔：有敌人威胁我方塔时下兵防守（iq 越高越可靠）
    if (Math.random() < this.cfg.iq + 0.15) {
      if (this.defend()) return;
    }

    // 2) 法术拦截：玩家部队抱团时砸法术（iq 决定是否看得准）
    if (this.trySpellCombo()) return;

    // 3) 进攻：圣水足够时渡桥推塔
    if (this.tryAttack()) return;

    // 4) 圣水溢出保护：快满时随意出一张避免浪费
    if (b.manaRed >= 9 && this.playCheapest(144 + (Math.random() < 0.5 ? 0 : 184), 236)) return;
  }

  /* ---------- 保塔 ---------- */
  defend() {
    const b = this.battle;
    // 找受威胁的塔：附近 150 内有敌方部队
    for (const tower of b.towersRed) {
      if (tower.destroyed) continue;
      let threat = null, td = 1e9;
      for (const u of b.unitsBlue) {
        if (u.dead) continue;
        const d = Math.hypot(u.x - tower.x, u.y - tower.y);
        if (d < 150 && d < td) { threat = u; td = d; }
      }
      if (!threat) continue;

      // 在塔与威胁之间下兵（偏塔侧）
      const dx = (threat.x - tower.x) * 0.4, dy = (threat.y - tower.y) * 0.4;
      const px = tower.x + dx, py = tower.y + dy;
      // 优先手牌里的近战/高血卡，其次任意部队
      const troops = ["warrior", "hammer", "axeman", "axethrow", "archer", "mage", "bomb", "giant"];
      for (const t of troops) {
        const idx = this.deck.indexOf(t);
        if (idx >= 0 && b.manaRed >= b.cardCost(t)) {
          b.aiPlay(idx, clampX(px), clampY(py));
          return true;
        }
      }
    }
    return false;
  }

  /* ---------- 法术拦截 ---------- */
  trySpellCombo() {
    const b = this.battle;
    const spells = ["fireball", "ars", "lightning", "tombcrush", "freezer"];
    // 找玩家单位密度最高点
    let bestPt = null, bestN = 0;
    const step = 30;
    for (let gx = 60; gx < 420; gx += step) {
      for (let gy = 90; gy < 520; gy += step) {
        let n = 0;
        for (const u of b.unitsBlue) {
          if (!u.dead && Math.hypot(u.x - gx, u.y - gy) < 52) n++;
        }
        if (n > bestN) { bestN = n; bestPt = [gx, gy]; }
      }
    }
    if (!bestPt || bestN < 2) return false;
    if (Math.random() > this.cfg.iq + 0.1) return false;

    for (const s of spells) {
      const idx = this.deck.indexOf(s);
      if (idx >= 0 && b.manaRed >= b.cardCost(s)) {
        b.aiPlay(idx, bestPt[0], bestPt[1]);
        return true;
      }
    }
    return false;
  }

  /* ---------- 进攻推进 ---------- */
  tryAttack() {
    const b = this.battle;
    const agg = this.cfg.aggression;
    const efficiency = this.cfg.efficiency;
    // 进攻门槛：圣水高于 (6.5 - agg*2.5)，且有效率加成（攒到关键费）
    const threshold = 6.5 - agg * 2.5 + (1 - efficiency) * 1.5;
    if (b.manaRed < threshold) return false;

    // 选进攻兵种：优先巨人/战士做前排
    const push = ["giant", "warrior", "hammer", "mage", "archer", "axeman", "axethrow", "bomb"];
    // 若场上有己方前排，补远程输出（combo 意识）
    const hasTank = b.unitsRed.some((u) => !u.dead && (u.type === "giant" || u.type === "boss_giant" || u.type === "warrior"));
    const order = hasTank ? ["archer", "mage", "axethrow", "axeman", "warrior", "hammer"] : push;

    // 双路随机选一（144 或 328 桥），落后一路优先
    const bx = Math.random() < 0.5 ? 144 : 328;
    const py = 226 - Math.random() * 30;

    for (const t of order) {
      const idx = this.deck.indexOf(t);
      if (idx >= 0 && b.manaRed >= b.cardCost(t)) {
        b.aiPlay(idx, bx + (Math.random() - 0.5) * 30, py);
        return true;
      }
    }
    return false;
  }

  /* ---------- 兜底：出最便宜的可出卡 ---------- */
  playCheapest(x, y) {
    const b = this.battle;
    let best = -1, bestCost = 1e9;
    this.deck.hand.forEach((id, i) => {
      const c = b.cardCost(id);
      if (c <= b.manaRed && c < bestCost) { best = i; bestCost = c; }
    });
    if (best < 0) return false;
    b.aiPlay(best, x, y);
    return true;
  }

  /* ---------- BOSS / 护卫 ---------- */
  spawnBoss() {
    const b = this.battle;
    const card = this.boss.card;
    const bx = Math.random() < 0.5 ? 144 : 328;
    const u = new Unit(card, "red", bx, 150, b);
    b.unitsRed.push(u);
    b.addEffect({ type: "bossWarn", x: bx, y: 170, dur: 2.2 });
    b.audio?.play("boss_in");
    b.ui?.bossIncoming();
    b.sdk?.track("boss_spawn", { level: this.cfg.id, card });
  }

  spawnEscort() {
    const b = this.battle;
    const bx = Math.random() < 0.5 ? 144 : 328;
    for (const t of ["axeman", "axethrow"]) {
      const u = new Unit(t, "red", bx + (t === "axeman" ? -14 : 14), 190, b);
      b.unitsRed.push(u);
    }
    // 护卫登场小提示
    b.addEffect({ type: "spark", x: bx, y: 195, dur: 0.4, color: "#ff8a5a" });
  }
}

/* 部署点合法化（AI 也只能在可部署区下兵） */
function clampX(x) { return Math.max(24, Math.min(456, x)); }
function clampY(y) { return Math.max(100, Math.min(320, y)); }
