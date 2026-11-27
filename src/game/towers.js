/**
 * src/game/towers.js — 箭塔实体（射击 / 激活 / 摧毁）
 * ------------------------------------------------------------------
 * 还原原作塔规则：
 *  - 小箭塔持续警戒（射程 90），主塔需敌人进入激活圈（160）才开火；
 *  - 塔按 atkInterval 循环射击箭矢投射物，可被冰冻暂停；
 *  - 血量归零变废墟：对方 +1 皇冠，并解锁相应部署区。
 */

import { towerFrame, towerSize, drawTowerFlag, towerDamageTint } from "../art/towers.js";

export class Tower {
  /**
   * @param {"small"|"big"} kind 塔类型
   * @param {"blue"|"red"} team 阵营
   * @param {number} x,y 位置（config arena.towers 给定的基准点）
   * @param {object} battle 战斗主控
   */
  constructor(kind, team, x, y, battle) {
    const cfg = window.GAME_CONFIG.towers;
    const st = cfg[kind];
    this.kind = kind;
    this.team = team;
    this.isTower = true;
    this.battle = battle;
    this.x = x;
    this.y = y;
    this.hpMax = st.hp;
    this.hp = st.hp;
    this.atk = st.atk;
    this.rangeShot = st.rangeShot;
    this.atkInterval = st.atkInterval;
    this.activateRange = cfg.activateRange;

    this.destroyed = false;
    this.frozen = 0;
    this.atkT = 0;         // 射击计时
    this.activated = kind === "small"; // 小塔常驻激活
  }

  /** 是否在本回合可开火 */
  get canFire() {
    return !this.destroyed && this.frozen <= 0 && this.activated;
  }

  update(dt) {
    if (this.destroyed) return;
    if (this.frozen > 0) { this.frozen -= dt; return; }

    const b = this.battle;
    const enemies = this.team === "blue" ? b.unitsRed : b.unitsBlue;

    // —— 主塔激活判定：敌人进入激活圈或已受损 ——
    if (!this.activated) {
      for (const u of enemies) {
        if (!u.dead && Math.hypot(u.x - this.x, u.y - this.y) < this.activateRange) {
          this.activated = true;
          break;
        }
      }
      if (this.hp < this.hpMax) this.activated = true;
    }
    if (!this.canFire) return;

    // —— 索敌：射程内最近敌人 ——
    let target = null, bestD = 1e9;
    for (const u of enemies) {
      if (u.dead) continue;
      const d = Math.hypot(u.x - this.x, u.y - this.y);
      if (d < this.rangeShot && d < bestD) { target = u; bestD = d; }
    }
    if (!target) return;

    // —— 循环射击 ——
    this.atkT += dt;
    if (this.atkT >= this.atkInterval) {
      this.atkT = 0;
      b.spawnProjectile({
        kind: "arrow",
        x: this.x, y: this.y - (this.kind === "big" ? 52 : 40),
        target,
        team: this.team,
        dmg: this.atk,
        splash: 0,
        speed: 380,
      });
      b.audio?.play("ui_click");
    }
  }

  takeDamage(dmg) {
    if (this.destroyed) return;
    this.hp -= dmg;
    if (this.hp <= 0) {
      this.hp = 0;
      this.destroyed = true;
      this.battle.onTowerDestroyed(this);
    }
  }

  applyFreeze(sec) {
    if (!this.destroyed) this.frozen = Math.max(this.frozen, sec);
  }

  /** 受击冒烟阈值 */
  get hpRatio() {
    return this.hp / this.hpMax;
  }

  render(ctx) {
    const { w, h } = towerSize(this.kind);
    const bx = this.x;          // 底边锚点
    const by = this.y + h * 0.45;

    if (this.destroyed) {
      // 废墟
      const frame = towerFrame(this.kind, this.team, true);
      ctx.drawImage(frame, bx - w / 2, by - towerSize(this.kind).h * 0.62);
      return;
    }

    // 塔身
    const frame = towerFrame(this.kind, this.team, false);
    ctx.drawImage(frame, bx - w / 2, by - h);
    // 受损焦痕
    towerDamageTint(ctx, this.kind, this.hpRatio);
    // 旗（覆盖在塔尖）
    ctx.save();
    ctx.translate(bx, by);
    drawTowerFlag(ctx, this.kind, this.team, this.battle.time);
    ctx.restore();

    // 血条（受击后显示）
    if (this.hp < this.hpMax) {
      const bw = this.kind === "big" ? 44 : 34;
      const y0 = by - h - 12;
      ctx.fillStyle = "rgba(20,14,10,.82)";
      ctx.beginPath(); ctx.roundRect(bx - bw / 2 - 1.5, y0 - 1.5, bw + 3, 8, 4); ctx.fill();
      ctx.fillStyle = "#5a3a22";
      ctx.beginPath(); ctx.roundRect(bx - bw / 2, y0, bw, 5, 2.5); ctx.fill();
      ctx.fillStyle = this.team === "blue" ? "#4a9ae8" : "#e85a4a";
      ctx.beginPath(); ctx.roundRect(bx - bw / 2, y0, bw * this.hpRatio, 5, 2.5); ctx.fill();
      // 血量数字刻度小高光
      ctx.fillStyle = "rgba(255,255,255,.35)";
      ctx.beginPath(); ctx.roundRect(bx - bw / 2, y0, bw * this.hpRatio, 2, 1); ctx.fill();
    }
  }
}
