/**
 * src/game/troops.js — 兵种实体（移动 / 索敌 / 攻击 / 状态效果）
 * ------------------------------------------------------------------
 * 还原原作战斗规则：
 *  - 索敌：rangeSpot 范围内最近敌方部队 → 否则最近敌方箭塔；
 *  - 巨人类（target:"towers"）无视部队，直奔箭塔；
 *  - 跨河行军必经双桥航点（与原作航点一致）；
 *  - 攻击循环：进入射程后按 atkInterval 循环，动画中段触发伤害；
 *  - 远程兵发射投射物（箭/斧/弹/火矢），命中结算溅射；
 *  - 状态效果：冰冻（完全停止）/ 减速 / 狂暴（攻速移速提升）。
 */

import { drawUnit, drawFrozenShell, drawBerserkGlow } from "../art/units.js";
import { drawArrow, drawAxeSpin, drawFirebolt, drawHitSpark, drawPoof } from "../art/effects.js";
import { Painter } from "../art/sprites.js";

/** 桥航点（与 config/game.config.js arena.waypoints 一致） */
const BRIDGES = [144, 328];
const RIVER_Y = 264;
const RIVER_H = 26;

export class Unit {
  /**
   * @param {string} type 卡牌 id（对应 GAME_CONFIG.cards）
   * @param {"blue"|"red"} team 所属阵营（blue=玩家）
   * @param {number} x,y 出生点（脚底坐标）
   * @param {object} battle 战斗主控引用（取敌人列表/投射物/特效）
   */
  constructor(type, team, x, y, battle) {
    const def = window.GAME_CONFIG.cards[type];
    this.type = type;
    this.team = team;
    this.battle = battle;
    this.def = def;
    this.boss = !!def.boss;

    // —— 数值 ——
    this.hpMax = def.hp;
    this.hp = def.hp;
    this.atk = def.atk;
    this.spd = def.spd;
    this.rangeShot = def.rangeShot || 0;
    this.rangeSpot = def.rangeSpot || 70;
    this.atkInterval = def.atkInterval;
    this.splash = def.splash || 0;

    // —— 状态 ——
    this.dead = false;
    this.x = x;
    this.y = y;
    this.dir = team === "blue" ? "up" : "down"; // 初始面向敌方
    this.pose = "walk0";
    this.walkT = 0;              // 行走相位（切 pose 用）
    this.atkT = -1;              // 攻击循环计时（-1 = 未在攻击）
    this.atkFired = false;       // 本次攻击是否已结算伤害
    this.target = null;          // 当前目标（Unit | Tower）
    this.retargetT = 0;          // 索敌重估计时
    this.frozen = 0;             // 冰冻剩余秒
    this.slowT = 0; this.slowAmt = 0;
    this.berserkT = 0;
    this.age = 0;                // 出生时间（入场缩放动画）
    this.bridge = null;          // 跨河时使用的桥 x
  }

  /** 是否处于无法行动状态 */
  get stunned() {
    return this.frozen > 0;
  }

  /* ============================================================
   * 每帧更新
   * ============================================================ */
  update(dt) {
    if (this.dead) return;
    this.age += dt;

    // —— 状态计时 ——
    if (this.frozen > 0) {
      this.frozen -= dt;
      return; // 冰冻中完全不行动
    }
    if (this.slowT > 0) this.slowT -= dt;
    if (this.berserkT > 0) this.berserkT -= dt;

    // —— 索敌（周期性 + 目标死亡立即）——
    this.retargetT -= dt;
    if (!this.target || this.target.dead || this.target.destroyed || this.retargetT <= 0) {
      this.target = this.acquireTarget();
      this.retargetT = 0.4;
      this.bridge = null; // 换目标重新规划过河路线
    }

    // —— 攻击循环进行中 ——
    if (this.atkT >= 0) {
      this.atkT += dt;
      const interval = this.berserkT > 0 ? this.atkInterval * 0.65 : this.atkInterval;
      // 动画中段（60%）触发伤害/发射投射物
      if (!this.atkFired && this.atkT >= interval * 0.6) {
        this.atkFired = true;
        this.strike();
      }
      if (this.atkT >= interval) {
        this.atkT = -1; // 收招
      }
      return;
    }

    if (!this.target) { this.pose = "walk0"; return; }

    // —— 与目标距离 ——
    const tx = this.target.x, ty = this.target.y - (this.target.isTower ? 8 : 0);
    const dx = tx - this.x, dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    const reach = this.rangeShot > 0 ? this.rangeShot : 26; // 近战攻击距离

    if (dist <= reach) {
      // 进入射程：转身开打
      this.faceTo(dx, dy);
      this.pose = "attack";
      this.atkT = 0;
      this.atkFired = false;
    } else {
      // —— 行军（含过桥绕行）——
      const [mx, my] = this.moveTarget(tx, ty);
      let vx = mx - this.x, vy = my - this.y;
      const md = Math.hypot(vx, vy) || 1;
      let speed = this.spd;
      if (this.slowT > 0) speed *= (1 - this.slowAmt);
      if (this.berserkT > 0) speed *= 1.35;
      const step = speed * dt;
      if (md <= step) {
        this.x = mx; this.y = my;
      } else {
        this.x += (vx / md) * step;
        this.y += (vy / md) * step;
      }
      // 行走动画相位
      this.walkT += dt * (speed / 26) * 6;
      this.pose = Math.floor(this.walkT) % 2 === 0 ? "walk0" : "walk1";
      this.faceTo(vx, vy);
    }
  }

  /** 面向速度向量决定 4 方向绘制朝向 */
  faceTo(dx, dy) {
    if (Math.abs(dx) > Math.abs(dy) * 1.2) {
      this.dir = dx > 0 ? "right" : "left";
    } else {
      this.dir = dy > 0 ? "down" : "up";
    }
  }

  /**
   * 行军路径点：若需跨河则先绕到桥航点。
   * 蓝方（y 大）从桥南端 [bx, 300] 过到北端 [bx, 228]；红方相反。
   */
  moveTarget(tx, ty) {
    const mySide = this.y > RIVER_Y + RIVER_H / 2 ? "S" : "N";
    const tSide = ty > RIVER_Y + RIVER_H / 2 ? "S" : "N";
    const crossing = mySide !== tSide &&
      this.y > RIVER_Y - 10 && this.y < RIVER_Y + RIVER_H + 10 ? true : mySide !== tSide;

    if (!crossing) return [tx, ty];

    // 选桥：离自己 x 最近的（定桥后保持，避免来回折返）
    if (this.bridge == null) {
      this.bridge = Math.abs(this.x - BRIDGES[0]) <= Math.abs(this.x - BRIDGES[1]) ? BRIDGES[0] : BRIDGES[1];
    }
    const bx = this.bridge;
    // 南北端航点（含桥宽内收，避免掉河里）
    const sY = 300, nY = 228;
    if (mySide === "S") {
      // 还没上桥 → 先到南入口；已在桥上 → 走到北出口
      if (this.y > sY - 6 && Math.abs(this.x - bx) > 12) return [bx, sY];
      if (this.y > nY + 8) return [bx, nY];
    } else {
      if (this.y < nY + 6 && Math.abs(this.x - bx) > 12) return [bx, nY];
      if (this.y < sY - 8) return [bx, sY];
    }
    return [tx, ty];
  }

  /* ============================================================
   * 索敌
   * ============================================================ */
  acquireTarget() {
    const b = this.battle;
    const enemyUnits = this.team === "blue" ? b.unitsRed : b.unitsBlue;
    const enemyTowers = this.team === "blue" ? b.towersRed : b.towersBlue;

    // 巨人/攻城单位：只打塔
    if (this.def.target === "towers") {
      return this.nearest(enemyTowers.filter((t) => !t.destroyed));
    }

    // 常规：rangeSpot 内最近敌兵优先
    let best = null, bestD = 1e9;
    for (const u of enemyUnits) {
      if (u.dead) continue;
      const d = Math.hypot(u.x - this.x, u.y - this.y);
      if (d < this.rangeSpot && d < bestD) { best = u; bestD = d; }
    }
    if (best) return best;

    // 否则最近敌塔
    return this.nearest(enemyTowers.filter((t) => !t.destroyed));
  }

  nearest(list) {
    let best = null, bestD = 1e9;
    for (const e of list) {
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  /* ============================================================
   * 攻击结算（动画中段调用一次）
   * ============================================================ */
  strike() {
    if (!this.target || this.target.dead || this.target.destroyed) return;
    const t = this.target;
    const dist = Math.hypot(t.x - this.x, (t.y - (t.isTower ? 8 : 0)) - this.y);
    if (dist > (this.rangeShot > 0 ? this.rangeShot + 14 : 34)) return; // 目标跑出射程则空挥

    const b = this.battle;
    if (this.rangeShot > 0) {
      // —— 远程：发射投射物（类型按兵种外观）——
      const kind = this.type === "mage" ? "firebolt" : this.type === "axethrow" ? "axe"
        : this.type === "bomb" ? "bombshot" : "arrow";
      b.spawnProjectile({
        kind,
        x: this.x, y: this.y - 30 * (this.def.scale || 1) * 0.5,
        target: t,
        team: this.team,
        dmg: this.atk,
        splash: this.splash,
        arc: kind === "bombshot" || kind === "axe",
      });
      // 弓箭手/投斧出手音
      b.audio?.play(kind === "bombshot" ? "ui_click" : "ui_click");
    } else {
      // —— 近战：直接结算 ——
      b.damage(t, this.atk, this.team);
      if (this.splash > 0) b.splashDamage(t.x, t.y, this.splash, this.atk, this.team, t);
      b.addEffect({ type: "spark", x: (this.x + t.x) / 2, y: (this.y + t.y) / 2 - 18, dur: 0.3 });
      b.audio?.play("tower_hit");
    }
  }

  /* ============================================================
   * 受击 / 死亡 / 状态施加
   * ============================================================ */
  takeDamage(dmg) {
    if (this.dead) return;
    this.hp -= dmg;
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.battle.onUnitDeath(this);
    }
  }

  applyFreeze(sec) {
    this.frozen = Math.max(this.frozen, sec);
    this.atkT = -1;
  }

  applySlow(sec, amt) {
    this.slowT = Math.max(this.slowT, sec);
    this.slowAmt = Math.max(this.slowAmt, amt);
  }

  applyBerserk(sec) {
    this.berserkT = Math.max(this.berserkT, sec);
  }

  /* ============================================================
   * 绘制
   * ============================================================ */
  render(ctx) {
    if (this.dead) return;

    // 出生入场缩放（前 0.25 秒从 0.6 弹到 1）
    let scale = 1;
    if (this.age < 0.25) scale = 0.6 + 0.4 * (this.age / 0.25);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(scale, scale);

    // BOSS 光环底圈
    if (this.boss) {
      ctx.save();
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 22);
      g.addColorStop(0, this.type === "boss_king" ? "rgba(255,176,60,.4)" : "rgba(255,90,60,.4)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 本体
    drawUnit(ctx, this.type, this.dir, this.pose, 0, 0);

    // 冰冻外壳
    if (this.frozen > 0) {
      const st = (window.GAME_CONFIG.unitStyle[this.type] || {}).scale || 1;
      drawFrozenShell(ctx, st);
    }
    // 狂暴红光（呼吸）
    if (this.berserkT > 0) {
      const st = (window.GAME_CONFIG.unitStyle[this.type] || {}).scale || 1;
      drawBerserkGlow(ctx, st, 0.5 + 0.3 * Math.sin(this.age * 10));
    }

    // 血条（受损才显示）
    if (this.hp < this.hpMax) {
      const w = this.boss ? 34 : 22;
      const y0 = -(this.boss ? 58 : 50) * ((window.GAME_CONFIG.unitStyle[this.type] || {}).scale || 1);
      ctx.fillStyle = "rgba(20,14,10,.8)";
      ctx.beginPath(); ctx.roundRect(-w / 2 - 1, y0 - 1, w + 2, 5, 2.5); ctx.fill();
      ctx.fillStyle = this.team === "blue" ? "#4a9ae8" : "#e85a4a";
      ctx.beginPath(); ctx.roundRect(-w / 2, y0, w * (this.hp / this.hpMax), 3, 1.5); ctx.fill();
    }

    ctx.restore();
  }
}

/* ============================================================
 * 投射物实体（箭 / 斧 / 炸弹 / 火矢）
 * ============================================================ */
export class Projectile {
  constructor(opt) {
    Object.assign(this, {
      kind: "arrow",
      speed: 320,
      arc: false,
      splash: 0,
      t: 0,
      hitDone: false,
    }, opt);
    // 弧线抛物参数
    if (this.arc) {
      const d = Math.hypot(this.target.x - this.x, this.target.y - this.y);
      this.duration = Math.max(0.35, d / this.speed);
      this.sx = this.x; this.sy = this.y;
    }
    this.rot = 0;
  }

  update(dt) {
    this.t += dt;
    if (this.arc) {
      // 抛物线飞向目标点（目标死了打原地）
      const k = Math.min(1, this.t / this.duration);
      const tx = this.target && !this.target.dead && !this.target.destroyed ? this.target.x : this.tx ?? this.sx;
      const ty = this.target && !this.target.dead && !this.target.destroyed ? this.target.y - 10 : this.ty ?? this.sy;
      this.x = this.sx + (tx - this.sx) * k;
      this.y = this.sy + (ty - this.sy) * k - Math.sin(k * Math.PI) * 42;
      this.rot += dt * 12;
      if (k >= 1) this.arrive();
    } else {
      // 直线追踪
      if (this.target && !this.target.dead && !this.target.destroyed) {
        this.tx = this.target.x; this.ty = this.target.y - 14;
      }
      const dx = this.tx - this.x, dy = this.ty - this.y;
      const d = Math.hypot(dx, dy);
      if (d < 10) { this.arrive(); return; }
      this.x += (dx / d) * this.speed * dt;
      this.y += (dy / d) * this.speed * dt;
      this.rot = Math.atan2(dy, dx);
    }
  }

  /** 到达目标点：结算伤害与特效 */
  arrive() {
    if (this.hitDone) return;
    this.hitDone = true;
    const b = this.battle;
    const tx = this.x, ty = this.y;

    if (this.kind === "bombshot") {
      // 炸弹落地溅射
      b.addEffect({ type: "explosion", x: tx, y: ty, dur: 0.7, radius: this.splash || 30 });
      b.splashDamage(tx, ty, this.splash || 30, this.dmg, this.team, null, true);
      b.audio?.play("spell_fireball");
    } else {
      // 单体命中
      let victim = this.target;
      if (!victim || victim.dead || victim.destroyed) {
        // 目标已死：找落点附近任意敌人
        victim = b.nearestEnemyAt(tx, ty, 24, this.team);
      }
      if (victim) b.damage(victim, this.dmg, this.team);
      b.addEffect({ type: "spark", x: tx, y: ty, dur: 0.3, color: this.kind === "firebolt" ? "#ffb04c" : "#ffe9a0" });
      if (this.kind === "firebolt" && this.splash > 0) {
        b.splashDamage(tx, ty, this.splash, this.dmg, this.team, victim, true);
      }
    }
    this.dead = true;
  }

  render(ctx) {
    if (this.dead) return;
    switch (this.kind) {
      case "arrow": drawArrow(ctx, this.x, this.y, this.rot); break;
      case "axe": drawAxeSpin(ctx, this.x, this.y, this.rot); break;
      case "firebolt": drawFirebolt(ctx, this.x, this.y, this.t); break;
      case "bombshot": {
        const p = new Painter(ctx);
        p.begin();
        p.bomb(this.x, this.y, 5.5, { rot: this.rot });
        p.done();
        break;
      }
    }
  }
}
