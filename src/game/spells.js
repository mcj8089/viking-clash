/**
 * src/game/spells.js — 法术结算器（六种法术的完整生命周期）
 * ------------------------------------------------------------------
 * 每个法术 = 一个 SpellRunner（update 驱动逻辑）+ 对应美术特效：
 *   arrows     箭雨：延迟 0.35s 后范围伤害，1.6s 落箭动画
 *   fireball   火球：投射物飞行 0.5s → 爆炸范围伤害
 *   freeze     冰冻：瞬间冻结范围内敌部队与箭塔 3s
 *   berserk    狂暴：范围友军 4s 攻速/移速提升
 *   lightning  天雷：单体重创 + 0.4s 眩晕
 *   tombcrush  雷锤：砸地冲击 + 3s 减速持续伤害区
 */

import { drawArrowsRain, drawExplosion, drawFreezeBloom, drawLightning, drawBerserkAura, drawTombCrush } from "../art/effects.js";
import { drawFirebolt } from "../art/effects.js";

export class SpellRunner {
  constructor(id, team, x, y, battle) {
    this.id = id;
    this.team = team;
    this.x = x;
    this.y = y;
    this.battle = battle;
    this.cfg = window.GAME_CONFIG.cards[id];
    this.done = false;
    this.t = 0;

    switch (this.cfg.spell) {
      case "arrows":
        this.dur = 1.6;
        this.hitAt = 0.35;
        this.fired = false;
        break;
      case "fireball": {
        // 火球从施法方底线飞向目标点
        this.dur = 0.55;
        this.fy = team === "blue" ? 640 : 0;
        this.fx = x;
        break;
      }
      case "freeze":
        this.dur = 0.9;
        this.instant();
        break;
      case "berserk":
        this.dur = this.cfg.duration; // 光环存续 = 增益时长
        this.buff();
        break;
      case "lightning":
        this.dur = 0.9;
        this.strike();
        break;
      case "tombcrush":
        this.dur = this.cfg.duration + 0.6;
        this.zoneT = this.cfg.duration;
        break;
      default:
        this.dur = 1;
    }
  }

  update(dt) {
    this.t += dt;
    const cfg = this.cfg;
    const b = this.battle;

    switch (cfg.spell) {
      case "arrows":
        if (!this.fired && this.t >= this.hitAt) {
          this.fired = true;
          b.aoeDamage(this.x, this.y, cfg.radius, cfg.dmg, this.team, cfg.hitTowers);
          b.audio?.play("spell_arrows");
        }
        break;

      case "fireball":
        if (!this.fired && this.t >= this.dur) {
          this.fired = true;
          b.addEffect({ type: "explosion", x: this.x, y: this.y, dur: 0.75, radius: cfg.radius * 1.15 });
          b.aoeDamage(this.x, this.y, cfg.radius, cfg.dmg, this.team, cfg.hitTowers);
          b.audio?.play("spell_fireball");
          this.done = true;
        }
        break;

      case "tombcrush": {
        // 持续区：对范围内敌人每帧按 dps 结算 + 减速
        if (this.zoneT > 0) {
          this.zoneT -= dt;
          const enemies = b.enemiesOf(this.team);
          for (const u of enemies.units) {
            if (u.dead) continue;
            if (Math.hypot(u.x - this.x, u.y - this.y) <= cfg.radius) {
              u.takeDamage(cfg.dps * dt);
              u.applySlow(0.3, cfg.slow);
            }
          }
          if (cfg.hitTowers) {
            for (const t of enemies.towers) {
              if (!t.destroyed && Math.hypot(t.x - this.x, t.y - this.y) <= cfg.radius + 14) {
                t.takeDamage(cfg.dps * dt);
              }
            }
          }
        } else if (this.t >= this.dur) {
          this.done = true;
        }
        break;
      }

      default:
        if (this.t >= this.dur) this.done = true;
    }
    if (this.t >= this.dur && cfg.spell !== "tombcrush") this.done = true;
  }

  /** 即时法术：冰冻 */
  instant() {
    const cfg = this.cfg;
    const b = this.battle;
    const enemies = b.enemiesOf(this.team);
    for (const u of enemies.units) {
      if (!u.dead && Math.hypot(u.x - this.x, u.y - this.y) <= cfg.radius) {
        u.applyFreeze(cfg.duration);
        b.addEffect({ type: "freezePop", x: u.x, y: u.y - 20, dur: 0.5 });
      }
    }
    if (cfg.hitTowers) {
      for (const t of enemies.towers) {
        if (!t.destroyed && Math.hypot(t.x - this.x, t.y - this.y) <= cfg.radius + 14) {
          t.applyFreeze(cfg.duration);
        }
      }
    }
    b.audio?.play("spell_freeze");
  }

  /** 即时法术：狂暴 */
  buff() {
    const cfg = this.cfg;
    const b = this.battle;
    const allies = b.alliesOf(this.team);
    for (const u of allies.units) {
      if (!u.dead && Math.hypot(u.x - this.x, u.y - this.y) <= cfg.radius) {
        u.applyBerserk(cfg.duration);
      }
    }
    b.audio?.play("spell_berserk");
  }

  /** 即时法术：天雷 */
  strike() {
    const cfg = this.cfg;
    const b = this.battle;
    // 命中落点附近最强目标（优先部队，其次塔）
    const enemies = b.enemiesOf(this.team);
    let victim = null, bestHp = -1;
    for (const u of enemies.units) {
      if (u.dead) continue;
      const d = Math.hypot(u.x - this.x, u.y - this.y);
      if (d <= 56 && u.hp > bestHp) { victim = u; bestHp = u.hp; }
    }
    if (!victim) {
      for (const t of enemies.towers) {
        if (t.destroyed) continue;
        const d = Math.hypot(t.x - this.x, t.y - this.y);
        if (d <= 74 && t.hp > bestHp) { victim = t; bestHp = t.hp; }
      }
    }
    if (victim) {
      b.damage(victim, cfg.dmg, this.team);
      if (victim.applyFreeze) victim.applyFreeze(cfg.stun); // 眩晕复用冰冻计时
    }
    b.audio?.play("spell_lightning");
  }

  /** 法术视觉绘制（t: 0~1 归一化进度） */
  render(ctx) {
    const cfg = this.cfg;
    const k = Math.min(1, this.t / this.dur);
    switch (cfg.spell) {
      case "arrows":
        drawArrowsRain(ctx, this.x, this.y, k, cfg.radius);
        break;
      case "fireball": {
        // 飞行火球
        const kk = Math.min(1, this.t / this.dur);
        const fx = this.fx + (this.x - this.fx) * kk;
        const fy = this.fy + (this.y - this.fy) * kk - Math.sin(kk * Math.PI) * 60;
        drawFirebolt(ctx, fx, fy, this.t);
        break;
      }
      case "freeze":
        drawFreezeBloom(ctx, this.x, this.y, k, cfg.radius);
        break;
      case "berserk":
        drawBerserkAura(ctx, this.x, this.y, k, cfg.radius);
        break;
      case "lightning":
        drawLightning(ctx, this.x, this.y, k);
        break;
      case "tombcrush": {
        // 前 0.9s 落锤 + 冲击，之后持续霜区
        const slam = Math.min(1, this.t / 0.9);
        drawTombCrush(ctx, this.x, this.y, slam, cfg.radius);
        break;
      }
    }
  }
}

/**
 * 施放法术入口（battle 调用）。
 * @returns {SpellRunner}
 */
export function castSpell(id, team, x, y, battle) {
  const runner = new SpellRunner(id, team, x, y, battle);
  battle.spells.push(runner);
  return runner;
}
