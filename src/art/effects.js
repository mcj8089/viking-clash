/**
 * src/art/effects.js — 战斗特效绘制库
 * ------------------------------------------------------------------
 * 所有特效均为「发生(0→0.3) - 存续(0.3→0.7) - 消散(0.7→1)」三段生命周期的
 * 完整动画绘制函数（t ∈ [0,1] 由 game/spells.js 与粒子系统驱动）：
 *   火爆 / 箭雨 / 冰冻绽放 / 天雷 / 狂暴光环 / 雷神之锤 /
 *   命中火花 / 死亡白烟 / 皇冠飞升 / 投射物（箭/斧/弹/火矢）
 * 禁止简单缩放+闪烁的敷衍表现，全部带粒子飞散与光影变化。
 */

import { Painter, makeCanvas, shade, mixHex, seededRand } from "./sprites.js";

/* ============================================================
 * 投射物
 * ============================================================ */

/** 箭矢（塔/弓箭手） */
export function drawArrow(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // 杆
  ctx.strokeStyle = "#c8a05a";
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(5, 0);
  ctx.stroke();
  // 箭头
  ctx.beginPath();
  ctx.moveTo(8.5, 0);
  ctx.lineTo(4, -2.4);
  ctx.lineTo(4, 2.4);
  ctx.closePath();
  ctx.fillStyle = "#dce2e8";
  ctx.fill();
  ctx.strokeStyle = "#4a4a52";
  ctx.lineWidth = 1;
  ctx.stroke();
  // 尾羽
  ctx.fillStyle = "#e86a5a";
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(-10, -2.6);
  ctx.lineTo(-5.5, -0.6);
  ctx.closePath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(-10, 2.6);
  ctx.lineTo(-5.5, 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 飞斧（投斧兵） */
export function drawAxeSpin(ctx, x, y, rot) {
  const p = new Painter(ctx);
  p.begin();
  p.axe(0, 0, 16, { rot });
  p.done();
}

/** 火矢（法师弹体：彗星状火焰） */
export function drawFirebolt(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y);
  // 尾焰（多节渐细光斑）
  for (let i = 4; i >= 1; i--) {
    const a = 0.5 - i * 0.09;
    ctx.globalAlpha = a * 0.9;
    ctx.beginPath();
    ctx.arc(-i * 4.5, Math.sin(t * 30 + i) * 1.5, 5.5 - i * 0.9, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? "#ff9a3c" : "#ffd257";
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 核心火球（径向白→橙→红）
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 8);
  g.addColorStop(0, "#fff6d8");
  g.addColorStop(0.4, "#ffcf5a");
  g.addColorStop(0.8, "#ff7a30");
  g.addColorStop(1, "#e8452a");
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

/* ============================================================
 * 爆炸类
 * ============================================================ */

/**
 * 火焰爆炸（火球/炸弹命中）。
 * 三阶段：冲击圆扩张 → 火舌翻腾 + 烟团 → 消散焦痕。
 */
export function drawExplosion(ctx, x, y, t, radius, opt = {}) {
  const cold = opt.cold || false; // 冰系爆炸换色
  const core = cold ? "#dff4ff" : "#fff3c0";
  const mid = cold ? "#9ed8f8" : "#ff9a3c";
  const outer = cold ? "#4a90c8" : "#e8452a";
  const r = radius * (0.4 + 0.6 * easeOut(t));

  ctx.save();
  ctx.translate(x, y);

  // —— 阶段1：冲击环 ——
  if (t < 0.4) {
    const rt = t / 0.4;
    ctx.globalAlpha = (1 - rt) * 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.strokeStyle = core;
    ctx.lineWidth = 5 * (1 - rt) + 1;
    ctx.stroke();
  }

  // —— 阶段2：火球主体（多层径向渐变 + 火舌）——
  if (t < 0.75) {
    const bt = t < 0.3 ? t / 0.3 : 1 - (t - 0.3) / 0.45;
    ctx.globalAlpha = Math.min(1, bt * 1.4);
    const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    g.addColorStop(0, core);
    g.addColorStop(0.45, mid);
    g.addColorStop(0.85, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    // 火舌（8 瓣随机圆跳动，种子固定）
    const rnd = seededRand(77);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rnd() * 0.5;
      const dist = r * (0.55 + rnd() * 0.35);
      const fr = r * (0.16 + rnd() * 0.16) * (t < 0.5 ? 1 : 1 - (t - 0.5));
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist * 0.8, Math.max(0.5, fr), 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? mid : outer;
      ctx.fill();
    }
  }

  // —— 阶段3：烟团消散 ——
  if (t > 0.45) {
    const st = (t - 0.45) / 0.55;
    const rnd = seededRand(31);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd() * 0.8;
      const dist = r * (0.5 + st * 0.9) * (0.7 + rnd() * 0.5);
      const sr = r * 0.22 * (1 + st);
      ctx.globalAlpha = (1 - st) * 0.34;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist * 0.75 - st * 8, Math.max(0.5, sr), 0, Math.PI * 2);
      ctx.fillStyle = cold ? "#cfe4f0" : "#6a6258";
      ctx.fill();
    }
  }
  ctx.restore();
}

/** 命中火花（近战/箭矢命中小特效） */
export function drawHitSpark(ctx, x, y, t, color = "#ffd257") {
  const r = 10 * easeOut(Math.min(1, t * 1.6));
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 1 - t;
  // 放射状 6 线火花
  ctx.strokeStyle = color;
  ctx.lineWidth = 2 * (1 - t) + 0.5;
  ctx.lineCap = "round";
  const rot0 = t * 1.2;
  for (let i = 0; i < 6; i++) {
    const a = rot0 + (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  // 中心亮点
  ctx.beginPath();
  ctx.arc(0, 0, 3 * (1 - t), 0, Math.PI * 2);
  ctx.fillStyle = "#fff8dc";
  ctx.fill();
  ctx.restore();
}

/** 死亡白烟（单位阵亡：烟团 + 冒泡的小星星） */
export function drawPoof(ctx, x, y, t, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  const grow = easeOut(Math.min(1, t * 1.5));
  const fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
  ctx.globalAlpha = fade;
  const rnd = seededRand(13);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd();
    const dist = 10 * scale * grow * (0.5 + rnd() * 0.6);
    const r = (5 + rnd() * 4) * scale * grow;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist * 0.7 - grow * 6, Math.max(0.5, r), 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? "rgba(245,240,230,.85)" : "rgba(220,214,200,.85)";
    ctx.fill();
  }
  // 小星星飞出
  if (t < 0.7) {
    const p = new Painter(ctx);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const dist = 16 * scale * easeOut(t);
      p.star(Math.cos(a) * dist, Math.sin(a) * dist * 0.6 - t * 10, 2.6 * scale * (1 - t), "#ffd257", t * 3);
    }
  }
  ctx.restore();
}

/** 圣水滴飞溅（单位死亡掉落） */
export function drawElixirSplash(ctx, x, y, t, scale = 1) {
  const p = new Painter(ctx);
  const rise = Math.sin(t * Math.PI) * 14 * scale;
  const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
  p.begin();
  p.elixirDrop(0, -rise, 5 * scale, alpha);
  // 光环
  ctx.globalAlpha = alpha * 0.35;
  ctx.beginPath();
  ctx.arc(0, 0, 8 * scale * (0.6 + t * 0.8), 0, Math.PI * 2);
  ctx.strokeStyle = "#e89aff";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  p.done();
}

/* ============================================================
 * 法术全场特效
 * ============================================================ */

/** 箭雨：目标区域持续落箭（t 全程），落地插箭渐消 */
export function drawArrowsRain(ctx, x, y, t, radius) {
  const rnd = seededRand(99);
  ctx.save();
  // 区域警示圈（淡红）
  ctx.globalAlpha = 0.16 * (1 - t * 0.5);
  ctx.beginPath();
  ctx.ellipse(x, y, radius, radius * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#e84a3c";
  ctx.fill();
  ctx.globalAlpha = 1;

  // 12 支箭依次落下（每支有自己的相位）
  for (let i = 0; i < 12; i++) {
    const px = x + (rnd() - 0.5) * radius * 1.7;
    const py = y + (rnd() - 0.5) * radius * 0.9;
    const phase = (t * 1.8 + i / 12) % 1;
    if (phase < 0.55) {
      // 下落段：从空中斜插
      const fall = phase / 0.55;
      const ay = py - (1 - fall) * 150;
      ctx.globalAlpha = 1;
      drawArrow(ctx, px + (1 - fall) * 14, ay, Math.PI / 2 - 0.18);
    } else {
      // 插地段：露出尾羽颤动
      const stick = 1 - (phase - 0.55) / 0.45;
      ctx.globalAlpha = stick;
      drawArrow(ctx, px, py - 2, Math.PI / 2 + 0.06);
      if (phase < 0.62) drawHitSpark(ctx, px, py, (phase - 0.55) / 0.07 * 0.5, "#ffe2a0");
    }
  }
  ctx.restore();
}

/** 冰冻绽放：冰晶爆发 + 霜圈扩散 + 雪花飘舞 */
export function drawFreezeBloom(ctx, x, y, t, radius) {
  const p = new Painter(ctx);
  const r = radius * (0.3 + 0.7 * easeOut(t));
  const fade = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = fade;

  // 霜圈
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.6, 0, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
  g.addColorStop(0, "rgba(210,240,255,.85)");
  g.addColorStop(0.7, "rgba(140,205,245,.55)");
  g.addColorStop(1, "rgba(90,160,220,0)");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(230,250,255,.9)";
  ctx.lineWidth = 2.4 * (1 - t) + 0.5;
  ctx.stroke();

  // 六向大冰晶
  if (t < 0.55) {
    const bt = t / 0.55;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const dist = r * bt;
      p.snowflake(Math.cos(a) * dist, Math.sin(a) * dist * 0.6 - bt * 6, 7 * (1 - bt * 0.4), "#dff2ff");
    }
  }
  // 飘雪粒子
  const rnd = seededRand(55);
  for (let i = 0; i < 8; i++) {
    const sx = (rnd() - 0.5) * radius * 1.8;
    const sy = -rnd() * 30 - (1 - t) * 20;
    p.snowflake(sx, sy + t * 26, 2 + rnd() * 2, "rgba(235,250,255,.9)");
  }
  ctx.restore();
}

/** 天雷：锯齿闪电 + 触电光环 + 地面焦痕 */
export function drawLightning(ctx, x, y, t) {
  ctx.save();
  // 闪电主干（三段折线，前期亮后期消散）
  const strike = t < 0.25 ? 1 : Math.max(0, 1 - (t - 0.25) / 0.4);
  if (strike > 0) {
    ctx.globalAlpha = strike;
    const rnd = seededRand(7);
    // 生成主干路径（从画面上方到目标）
    let lx = x + 14;
    let ly = y - 260;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    const segs = 6;
    for (let i = 1; i <= segs; i++) {
      const ny = y - 260 + (260 * i) / segs;
      const nx = x + (i === segs ? 0 : (rnd() - 0.5) * 36);
      ctx.lineTo(nx, ny);
      // 分叉
      if (i < segs && rnd() > 0.5) {
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + (rnd() - 0.5) * 30, ny + 18);
        ctx.moveTo(nx, ny);
      }
    }
    ctx.strokeStyle = "#bfe4ff";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.stroke();
    // 外辉
    ctx.strokeStyle = "rgba(140,200,255,.5)";
    ctx.lineWidth = 8;
    ctx.stroke();
  }

  // 落点电弧光环
  const ring = easeOut(Math.min(1, t * 2.2));
  ctx.globalAlpha = 1 - t * 0.85;
  ctx.beginPath();
  ctx.ellipse(x, y, 20 * ring + 6, (20 * ring + 6) * 0.5, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "#dff2ff";
  ctx.lineWidth = 3 * (1 - t) + 0.5;
  ctx.stroke();
  // 焦痕
  ctx.beginPath();
  ctx.ellipse(x, y, 12 * ring, 6 * ring, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(40,30,20,${0.4 * (1 - t)})`;
  ctx.fill();
  ctx.restore();
}

/** 狂暴光环：区域红雾 + 上升战纹 + 星火 */
export function drawBerserkAura(ctx, x, y, t, radius) {
  const p = new Painter(ctx);
  ctx.save();
  ctx.translate(x, y);
  const fade = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
  ctx.globalAlpha = fade;

  // 地面红雾圆
  const g = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius);
  g.addColorStop(0, "rgba(255,90,60,.4)");
  g.addColorStop(0.7, "rgba(230,60,40,.22)");
  g.addColorStop(1, "rgba(200,40,30,0)");
  ctx.beginPath();
  ctx.ellipse(0, 0, radius, radius * 0.62, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();

  // 旋转战纹环（虚线圆）
  ctx.rotate(t * 2.4);
  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 0.85, radius * 0.85 * 0.62, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,140,90,.8)";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(-t * 2.4);

  // 上升星火
  const rnd = seededRand(41);
  for (let i = 0; i < 6; i++) {
    const sx = (rnd() - 0.5) * radius * 1.6;
    const sy = -(t * 40 + rnd() * 30);
    p.star(sx, sy, 2.6 * (1 - t * 0.5), rnd() > 0.5 ? "#ffd257" : "#ff8a5a", t * 5 + i);
  }
  ctx.restore();
}

/** 雷神之锤：巨锤自天而降砸地 + 冲击波 + 减速寒纹 */
export function drawTombCrush(ctx, x, y, t, radius) {
  const p = new Painter(ctx);
  ctx.save();
  ctx.translate(x, y);

  // —— 落锤阶段（0~0.3）：锤从天而降 ——
  if (t < 0.3) {
    const ft = t / 0.3;
    const hy = -170 * (1 - easeIn(ft));
    p.begin();
    ctx.save();
    ctx.translate(0, hy);
    p.hammer(0, 0, 34, { rot: Math.PI / 2 + 0.15 });
    ctx.restore();
    p.done();
  }

  // —— 冲击波环（0.2 起）——
  const wave = Math.max(0, (t - 0.2) / 0.8);
  if (wave > 0) {
    const r = radius * easeOut(wave);
    ctx.globalAlpha = (1 - wave) * 0.9;
    // 双层环
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#cfe8ff";
    ctx.lineWidth = 4 * (1 - wave) + 0.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.7, r * 0.7 * 0.55, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(160,210,255,.7)";
    ctx.lineWidth = 2.5 * (1 - wave) + 0.4;
    ctx.stroke();
  }

  // —— 寒霜减速区（持续存在，末端消散）——
  const zoneFade = t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
  ctx.globalAlpha = zoneFade * 0.75;
  const g = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius);
  g.addColorStop(0, "rgba(190,230,255,.5)");
  g.addColorStop(1, "rgba(120,180,230,0)");
  ctx.beginPath();
  ctx.ellipse(0, 0, radius, radius * 0.58, 0, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  // 减速符纹（雪花）
  const rnd = seededRand(23);
  for (let i = 0; i < 5; i++) {
    p.snowflake((rnd() - 0.5) * radius * 1.5, (rnd() - 0.5) * radius * 0.8, 4 + rnd() * 3, "rgba(230,248,255,.85)");
  }

  // —— 落点飞石（0.25~0.6）——
  if (t > 0.25 && t < 0.6) {
    const st = (t - 0.25) / 0.35;
    ctx.globalAlpha = 1 - st;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const dist = easeOut(st) * radius * 0.6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist * 0.5 - Math.sin(st * Math.PI) * 16, 2.6 * (1 - st), 0, Math.PI * 2);
      ctx.fillStyle = "#8d8a80";
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ============================================================
 * 结算演出
 * ============================================================ */

/** 皇冠飞升（塔被摧毁：皇冠从塔顶飞向 HUD 计分区） */
export function drawCrownBurst(ctx, x, y, t, gold = "#ffd257") {
  const p = new Painter(ctx);
  const rise = easeOut(t) * 60;
  const alpha = t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2;
  ctx.save();
  ctx.globalAlpha = alpha;
  p.begin();
  p.crown(Math.cos(t * 4) * 6, -30 - rise, 26, 22);
  p.done();
  // 光环拖尾
  ctx.beginPath();
  ctx.arc(0, -30 - rise, 18 + t * 14, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,220,120,${(1 - t) * 0.6})`;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  p.star(-12, -40 - rise * 0.8, 3 * (1 - t) + 1, gold, t * 6);
  p.star(14, -36 - rise, 2.4 * (1 - t) + 1, "#fff2c0", -t * 5);
  ctx.restore();
}

/** 部署光环（出兵落点扩散圈） */
export function drawDeployRing(ctx, x, y, t, color = "#ffe9a0") {
  const r = 26 * easeOut(Math.min(1, t * 1.4));
  ctx.save();
  ctx.globalAlpha = 1 - t;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.5, 0, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 * (1 - t) + 0.5;
  ctx.stroke();
  ctx.restore();
}

/* ============================================================
 * 缓动
 * ============================================================ */
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
function easeIn(t) { return t * t; }
