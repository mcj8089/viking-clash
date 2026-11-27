/**
 * src/game/battle.js — 战斗主控（圣水 / 计时 / 部署 / 结算 / 渲染）
 * ------------------------------------------------------------------
 * 还原原作核心规则：
 *  - 圣水：开局 3 / 上限 10 / 每 2.5s 回 1，120s 后双倍（1s 回 1）；
 *  - 计时：常规 180s；120s 双倍提示 / 150s 最后 1 分钟 / 170s 最后 10 秒；
 *  - 平局 → 猝死加时 60s，先摧毁箭塔者胜；
 *  - 胜负：皇冠（摧毁塔数）多者胜；摧毁主塔立即获胜；
 *  - 部署区：初始本方半场，敌方小塔被毁后逐级解锁（228 → 132）。
 * 渲染：战场背景 / 塔 / 部队（y 排序）/ 投射物 / 法术 / 特效全画布绘制。
 */

import { arenaBackground, drawWater } from "../art/battlefield.js";
import { Unit, Projectile } from "./troops.js";
import { Tower } from "./towers.js";
import { castSpell } from "./spells.js";
import { AIController } from "./ai.js";
import { Deck } from "./deck.js";
import { drawDeployRing, drawHitSpark as drawSpark, drawExplosion as drawExpl, drawPoof as drawPoofFx, drawElixirSplash as drawElixirFx, drawCrownBurst as drawCrownFx } from "../art/effects.js";
import { Painter } from "../art/sprites.js";

export class Battle {
  /**
   * @param {object} opt { canvas, audio, save, ads, ui, sdk, levelCfg }
   */
  constructor(opt) {
    this.canvas = opt.canvas;
    this.ctx = this.canvas.getContext("2d");
    this.audio = opt.audio;
    this.save = opt.save;
    this.ads = opt.ads;
    this.ui = opt.ui;
    this.sdk = opt.sdk;
    this.levelCfg = opt.levelCfg;

    const cfg = window.GAME_CONFIG;

    /* ---------- 阵营容器 ---------- */
    this.unitsBlue = [];  // 玩家部队
    this.unitsRed = [];   // AI 部队
    this.towersBlue = [];
    this.towersRed = [];
    this.projectiles = [];
    this.effects = [];    // { type,x,y,t,dur,... }
    this.spells = [];     // SpellRunner[]
    this.crowns = { blue: 0, red: 0 };

    /* ---------- 塔（按配置布阵）---------- */
    for (const t of cfg.arena.towers.blue) this.towersBlue.push(new Tower(t.kind, "blue", t.x, t.y, this));
    for (const t of cfg.arena.towers.red) this.towersRed.push(new Tower(t.kind, "red", t.x, t.y, this));

    /* ---------- 圣水 ---------- */
    this.manaBlue = cfg.mana.start;
    this.manaRed = cfg.mana.start;
    this.doubleActive = false;
    this.bannerFlags = { double: false, minute: false, ten: false };

    /* ---------- 计时 ---------- */
    this.phase = "preroll";       // preroll → running → (sudden) → over
    this.time = 0;                // 战斗进行秒数（含倒计时后的真实时长）
    this.prerollT = cfg.battle.preRollSec;
    this.suddenT = cfg.battle.suddenDeathSec;

    /* ---------- 卡组 ---------- */
    this.deck = new Deck(opt.save);                       // 玩家
    this.aiDeck = new Deck(opt.save, cfg.deck.aiPresets[opt.levelCfg.preset % cfg.deck.aiPresets.length]);
    this.ai = new AIController(this, opt.levelCfg);

    /* ---------- 拖拽预览 ---------- */
    this.drag = null; // { x, y, valid }

    /* ---------- 结果回调 ---------- */
    this.onEnd = null; // (result) => void
  }

  /* ============================================================
   * 生命周期
   * ============================================================ */
  start() {
    this.ads?.beginBattle();
    this.audio?.music("battle");
    this.sdk?.track("battle_start", { level: this.levelCfg.id });
    this.ui?.showBattleHud(this.levelCfg);
  }

  /** 主循环每帧调用（dt 秒） */
  update(dt) {
    if (this.phase === "over") return;

    if (this.phase === "preroll") {
      this.prerollT -= dt;
      // 倒计时音（每整秒）
      if (Math.ceil(this.prerollT) !== Math.ceil(this.prerollT + dt)) this.audio?.play("countdown");
      if (this.prerollT <= 0) {
        this.phase = "running";
        this.audio?.play("go_fight");
        this.ui?.announce("Battle.Go", 0.9);
      }
      return;
    }

    // —— 计时推进 ——
    this.time += dt;
    const bt = window.GAME_CONFIG.battle;

    // 阶段提示
    if (!this.bannerFlags.double && this.time >= window.GAME_CONFIG.mana.doubleAtSec) {
      this.bannerFlags.double = true;
      this.doubleActive = true;
      this.ui?.announce("Battle.DoubleElixir", 1.6);
      this.audio?.play("crown");
    }
    if (!this.bannerFlags.minute && this.time >= bt.oneMinuteAt) {
      this.bannerFlags.minute = true;
      this.ui?.announce("Battle.FinalMinute", 1.4);
    }
    if (!this.bannerFlags.ten && this.time >= bt.tenSecondsAt) {
      this.bannerFlags.ten = true;
      this.ui?.announce("Battle.TenSeconds", 1.2);
    }

    // —— 圣水回复（双方同速率）——
    const regen = this.doubleActive ? window.GAME_CONFIG.mana.doubleRegenSec : window.GAME_CONFIG.mana.regenSec;
    this.manaBlue = Math.min(window.GAME_CONFIG.mana.max, this.manaBlue + dt / regen);
    // AI 圣水按关卡难度系数回复（aiManaMul<1 压慢节奏，降低新手关压力）
    const aiMul = this.levelCfg.aiManaMul || 1;
    this.manaRed = Math.min(window.GAME_CONFIG.mana.max, this.manaRed + (dt / regen) * aiMul);

    // —— AI ——
    this.ai.update(dt);

    // —— 实体更新 ——
    for (const u of [...this.unitsBlue, ...this.unitsRed]) u.update(dt);
    this.unitsBlue = this.unitsBlue.filter((u) => !u.dead);
    this.unitsRed = this.unitsRed.filter((u) => !u.dead);
    for (const t of [...this.towersBlue, ...this.towersRed]) t.update(dt);
    for (const p of this.projectiles) p.update(dt);
    this.projectiles = this.projectiles.filter((p) => !p.dead);
    for (const s of this.spells) s.update(dt);
    this.spells = this.spells.filter((s) => !s.done);
    for (const e of this.effects) e.t += dt;
    this.effects = this.effects.filter((e) => e.t < e.dur);

    // —— 常规时间到：结算或进入猝死 ——
    if (this.phase === "running" && this.time >= bt.durationSec) {
      if (this.crowns.blue === this.crowns.red) {
        this.phase = "sudden";
        this.suddenT = bt.suddenDeathSec;
        this.ui?.announce("Battle.SuddenDeath", 2);
        this.audio?.play("boss_in");
      } else {
        this.finish(this.crowns.blue > this.crowns.red ? "blue" : "red");
      }
    }
    // —— 猝死倒计时 ——
    else if (this.phase === "sudden") {
      this.suddenT -= dt;
      if (this.suddenT <= 0) this.finish(null); // 仍平 → 平局
    }
  }

  /* ============================================================
   * 玩家 / AI 出牌
   * ============================================================ */

  /** 卡牌费用（BOSS 卡 AI 免费召唤，不做费用校验） */
  cardCost(id) {
    return (window.GAME_CONFIG.cards[id] || {}).mana || 0;
  }

  /** 当前玩家可部署 y 下界（随摧毁红方小塔推进） */
  playerDeployYMin() {
    const destroyed = this.towersRed.filter((t) => t.kind === "small" && t.destroyed).length;
    return destroyed >= 2 ? 132 : destroyed === 1 ? 228 : window.GAME_CONFIG.arena.deployBlue.yMin;
  }

  /** 坐标是否可部署（玩家） */
  canDeployAt(x, y) {
    const a = window.GAME_CONFIG.arena;
    return x > 20 && x < 460 && y >= this.playerDeployYMin() && y <= a.deployBlue.yMax;
  }

  /**
   * 玩家打出卡牌（UI 拖拽松手调用）。
   * @returns {boolean} 是否成功
   */
  playerPlay(handIndex, x, y) {
    if (this.phase !== "running" && this.phase !== "sudden") return false;
    const id = this.deck.hand[handIndex];
    if (!id) return false;
    const cost = this.cardCost(id);
    if (this.manaBlue < cost) { this.ui?.toast("Deck.MustEight"); return false; }
    const def = window.GAME_CONFIG.cards[id];
    if (def.type === "spell") {
      // 法术：全场任意位置可放
      this.manaBlue -= cost;
      this.deck.playIndex(handIndex);
      castSpell(id, "blue", x, y, this);
      this.addEffect({ type: "deployRing", x, y, dur: 0.5 });
      this.sdk?.track("card_play", { card: id, by: "player" });
      return true;
    }
    if (!this.canDeployAt(x, y)) return false;
    this.manaBlue -= cost;
    this.deck.playIndex(handIndex);
    this.deployTroop(id, "blue", x, y);
    return true;
  }

  /** AI 出牌（ai.js 调用，已选好手牌下标与坐标） */
  aiPlay(handIndex, x, y) {
    const id = this.aiDeck.hand[handIndex];
    if (!id) return;
    const cost = this.cardCost(id);
    const def = window.GAME_CONFIG.cards[id];
    if (def.type === "spell") {
      if (this.manaRed < cost) return;
      this.manaRed -= cost;
      this.aiDeck.playIndex(handIndex);
      castSpell(id, "red", x, y, this);
      return;
    }
    if (this.manaRed < cost) return;
    // AI 部署区（本方半场 y <= 320，蓝塔被毁后推进）
    const yMax = 340 + this.towersBlue.filter((t) => t.kind === "small" && t.destroyed).length * 84;
    const cx = Math.max(24, Math.min(456, x));
    const cy = Math.max(120, Math.min(yMax, y));
    this.manaRed -= cost;
    this.aiDeck.playIndex(handIndex);
    this.deployTroop(id, "red", cx, cy);
  }

  /** 部署一支部队（含 count 展开与落点特效） */
  deployTroop(id, team, x, y) {
    const def = window.GAME_CONFIG.cards[id];
    // 多单位卡在落点附近散开（当前配置 count 均为 1，保留扩展能力）
    const n = def.count || 1;
    for (let i = 0; i < n; i++) {
      const ox = n > 1 ? (i - (n - 1) / 2) * 18 : 0;
      const u = new Unit(id, team, x + ox, y, this);
      (team === "blue" ? this.unitsBlue : this.unitsRed).push(u);
    }
    this.addEffect({ type: "deployRing", x, y, dur: 0.5 });
    this.audio?.play("deploy");
    this.sdk?.track("card_play", { card: id, by: team === "blue" ? "player" : "ai" });
  }

  /* ============================================================
   * 伤害结算
   * ============================================================ */

  /** 单体伤害（target: Unit | Tower） */
  damage(target, dmg, fromTeam) {
    if (!target || target.dead || target.destroyed) return;
    target.takeDamage(dmg);
  }

  /** 范围伤害（部队 + 可选塔） */
  aoeDamage(x, y, radius, dmg, fromTeam, hitTowers) {
    const enemies = this.enemiesOf(fromTeam);
    for (const u of enemies.units) {
      if (!u.dead && Math.hypot(u.x - x, u.y - y) <= radius) u.takeDamage(dmg);
    }
    if (hitTowers) {
      for (const t of enemies.towers) {
        if (!t.destroyed && Math.hypot(t.x - x, t.y - y) <= radius + 16) t.takeDamage(dmg);
      }
    }
  }

  /**
   * 溅射伤害（近战重击 / 投射物落点）。
   * exclude 主目标（已单独结算），towersToo 是否波及塔。
   */
  splashDamage(x, y, radius, dmg, fromTeam, exclude, towersToo = false) {
    const enemies = this.enemiesOf(fromTeam);
    for (const u of enemies.units) {
      if (u.dead || u === exclude) continue;
      if (Math.hypot(u.x - x, u.y - y) <= radius) u.takeDamage(dmg);
    }
    if (towersToo) {
      for (const t of enemies.towers) {
        if (!t.destroyed && t !== exclude && Math.hypot(t.x - x, t.y - y) <= radius + 14) t.takeDamage(dmg);
      }
    }
  }

  /** 落点附近最近敌人（投射物目标丢失时兜底） */
  nearestEnemyAt(x, y, radius, fromTeam) {
    const enemies = this.enemiesOf(fromTeam);
    let best = null, bestD = radius;
    for (const u of enemies.units) {
      if (u.dead) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bestD) { best = u; bestD = d; }
    }
    return best;
  }

  /** 敌我集合 */
  enemiesOf(team) {
    return team === "blue"
      ? { units: this.unitsRed, towers: this.towersRed }
      : { units: this.unitsBlue, towers: this.towersBlue };
  }

  alliesOf(team) {
    return this.enemiesOf(team === "blue" ? "red" : "blue");
  }

  /** 投射物生成（自动注入战斗引用，命中结算依赖它） */
  spawnProjectile(opt) {
    this.projectiles.push(new Projectile({ battle: this, ...opt }));
  }

  /** 特效队列 */
  addEffect(e) {
    e.t = 0;
    this.effects.push(e);
  }

  /* ============================================================
   * 事件：单位死亡 / 塔被毁
   * ============================================================ */
  onUnitDeath(u) {
    this.addEffect({ type: "poof", x: u.x, y: u.y - 16, dur: 0.6, scale: u.boss ? 2 : (window.GAME_CONFIG.unitStyle[u.type]?.scale || 1) });
    this.addEffect({ type: "elixir", x: u.x, y: u.y - 8, dur: 0.55 });
    this.audio?.play("ui_click");
  }

  onTowerDestroyed(tower) {
    const winner = tower.team === "blue" ? "red" : "blue";
    const before = this.crowns[winner];
    this.crowns[winner] += 1;
    // 主塔被毁：按皇室规则直接记满 3 冠
    if (tower.kind === "big") this.crowns[winner] = 3;
    this.addEffect({ type: "towerDown", x: tower.x, y: tower.y, dur: 0.9 });
    this.addEffect({ type: "crownBurst", x: tower.x, y: tower.y - 40, dur: 1.2 });
    this.audio?.play("tower_down");
    this.audio?.play("crown");
    this.save?.addCrowns(this.crowns[winner] - before); // 皇冠差额入档
    this.ui?.updateCrowns(this.crowns);
    this.sdk?.track("tower_down", { by: winner, kind: tower.kind });

    // 主塔被毁：立即终局
    if (tower.kind === "big") {
      this.finish(winner);
      return;
    }
    // 猝死期：任何塔倒即分胜负
    if (this.phase === "sudden") {
      this.finish(winner);
    }
  }

  /* ============================================================
   * 结算
   * ============================================================ */
  finish(winner) {
    if (this.phase === "over") return;
    this.phase = "over";
    const win = winner === "blue";
    const draw = winner == null;
    this.audio?.music(null);
    this.audio?.play(draw ? "ui_click" : win ? "victory" : "defeat");
    this.sdk?.track(win ? "win" : "fail", {
      level: this.levelCfg.id,
      crowns: this.crowns.blue,
      oppCrowns: this.crowns.red,
    });
    const lc = this.levelCfg;
    const result = {
      win,
      draw,
      crowns: this.crowns.blue,
      oppCrowns: this.crowns.red,
      trophyDelta: draw ? 0 : win ? lc.trophyWin : -lc.trophyLose,
      levelCfg: lc,
    };
    this.onEnd?.(result);
  }

  /* ============================================================
   * 渲染
   * ============================================================ */
  render() {
    const ctx = this.ctx;
    const W = window.GAME_CONFIG.view.width;
    const H = window.GAME_CONFIG.view.height;

    // —— 背景 + 水面 ——
    ctx.drawImage(arenaBackground(), 0, 0);
    drawWater(ctx, this.time);

    // —— 部署预览（拖拽中）——
    if (this.drag) {
      const { yMin } = { yMin: this.playerDeployYMin() };
      ctx.save();
      ctx.fillStyle = "rgba(120,200,255,.12)";
      ctx.fillRect(0, yMin, W, window.GAME_CONFIG.arena.deployBlue.yMax - yMin);
      ctx.strokeStyle = "rgba(160,220,255,.5)";
      ctx.setLineDash([8, 7]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, yMin);
      ctx.lineTo(W, yMin);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // 落点圈
      if (this.drag.x != null) {
        const p = new Painter(ctx);
        p.begin();
        ctx.globalAlpha = 0.85;
        drawDeployRing(ctx, this.drag.x, this.drag.y, 0.35, this.drag.valid ? "#ffe9a0" : "#ff6a5a");
        ctx.globalAlpha = 1;
        p.done();
      }
    }

    // —— 塔（先画，部队在其前方行走）——
    for (const t of [...this.towersBlue, ...this.towersRed]) t.render(ctx);

    // —— 法术地面层（霜区/狂暴/箭雨警示）——
    for (const s of this.spells) s.render(ctx);

    // —— 部队（y 排序，近处遮远处）——
    const all = [...this.unitsBlue, ...this.unitsRed].sort((a, b) => a.y - b.y);
    for (const u of all) u.render(ctx);

    // —— 投射物 ——
    for (const p of this.projectiles) p.render(ctx);

    // —— 通用特效 ——
    for (const e of this.effects) this.renderEffect(ctx, e);

    // —— 顶部法术层（闪电在所有单位之上）——
    // （SpellRunner.render 已在地面层调用过；此处补火球/闪电优先级）
    for (const s of this.spells) {
      if (s.cfg.spell === "lightning" || s.cfg.spell === "fireball") s.render(ctx);
    }
  }

  /** 特效分发渲染 */
  renderEffect(ctx, e) {
    const k = Math.min(1, e.t / e.dur);
    switch (e.type) {
      case "spark": {
        drawSpark(ctx, e.x, e.y, k, e.color);
        break;
      }
      case "explosion": {
        drawExpl(ctx, e.x, e.y, k, e.radius);
        break;
      }
      case "poof":
        drawPoofFx(ctx, e.x, e.y, k, e.scale);
        break;
      case "elixir": {
        drawElixirFx(ctx, e.x, e.y, k);
        break;
      }
      case "deployRing":
        drawDeployRing(ctx, e.x, e.y, k);
        break;
      case "towerDown": {
        // 塔倒尘暴（用爆炸的烟尘模式）
        drawExpl(ctx, e.x, e.y - 20, k, 46);
        break;
      }
      case "crownBurst":
        drawCrownFx(ctx, e.x, e.y, k);
        break;
      case "freezePop": {
        const p = new Painter(ctx);
        p.begin();
        p.snowflake(e.x, e.y - k * 12, 6 * (1 - k) + 2, "#dff2ff");
        p.done();
        break;
      }
      case "bossWarn": {
        // BOSS 登场地表预警圈（红雾脉动）
        const pulse = 0.5 + 0.5 * Math.sin(e.t * 8);
        ctx.save();
        ctx.globalAlpha = (1 - k) * (0.4 + pulse * 0.4);
        const g = ctx.createRadialGradient(e.x, e.y, 4, e.x, e.y, 40);
        g.addColorStop(0, "rgba(255,80,50,.7)");
        g.addColorStop(1, "rgba(255,80,50,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(e.x, e.y, 40, 18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
    }
  }
}
