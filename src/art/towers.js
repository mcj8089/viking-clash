/**
 * src/art/towers.js — 塔建筑精灵（小箭塔 / 主塔 / 废墟）
 * ------------------------------------------------------------------
 * 每座塔 = 石砌基座 + 木质塔楼 + 锥形屋顶 + 队伍旗帜 + 徽记盾牌，
 * 全部件带描边 / 渐变 / 明暗，蓝红两队各有配色。
 * 静态塔身烘焙缓存；旗帜与受损烟尘由 drawTowerFlag / drawRuinSmoke 每帧叠加。
 */

import { Painter, makeCanvas, shade, mixHex } from "./sprites.js";

const cache = new Map();

/** 塔逻辑尺寸（锚点=底边中点） */
export function towerSize(kind) {
  return kind === "big" ? { w: 76, h: 100 } : { w: 60, h: 80 };
}

/**
 * 取塔身画布（kind: small|big, team: blue|red, ruined: 是否废墟）
 */
export function towerFrame(kind, team, ruined = false) {
  const key = kind + ":" + team + ":" + (ruined ? "ruin" : "ok");
  let cv = cache.get(key);
  if (!cv) {
    cv = ruined ? buildRuin(kind, team) : buildTower(kind, team);
    cache.set(key, cv);
  }
  return cv;
}

/* ============================================================
 * 完好塔身
 * ============================================================ */
function buildTower(kind, team) {
  const big = kind === "big";
  const W = big ? 76 : 60;
  const H = big ? 100 : 80;
  const cv = makeCanvas(W, H);
  const ctx = cv.getContext("2d");
  const p = new Painter(ctx, { x: W / 2, y: H - 2, scale: 1 });

  const teamCol = team === "blue" ? "#3f7fd4" : "#d8483c";
  const teamDark = team === "blue" ? "#2a5490" : "#922f28";
  const roof = teamCol;
  // 暖石色（偏棕灰），避免浅灰在浅色草地上读作"白纸"
  const stone = "#8a7660";
  const stoneDark = "#5f4c38";
  const wood = "#8a5a2c";

  // 底部影
  p.groundShadow(0, 0, (big ? 26 : 21), 8, 0.32);

  p.begin();

  /* ---------- 石砌基座（梯形收分 + 砖缝）---------- */
  const bw = big ? 25 : 20;   // 半宽（收紧，避免基座比塔楼宽太多像"斗篷"）
  const bh = big ? 27 : 21;   // 基座高
  p.blob([
    { x: -bw - 5, y: 0 },
    { x: -bw, y: -bh, cx: -bw - 5.5, cy: -bh * 0.45 },
    { x: bw, y: -bh, cx: 0, cy: -bh - 4 },
    { x: bw + 5, y: 0, cx: bw + 5.5, cy: -bh * 0.45 },
  ], stone, { strokeW: 2.4, dark: stoneDark });
  // 砖缝横线
  p.ink(1, "rgba(60,60,72,.4)");
  for (let i = 1; i <= 3; i++) {
    const yy = -(bh * i) / 4;
    const halfw = bw + 5 - (5 * i) / 4;
    p.ctx.beginPath();
    p.ctx.moveTo(-halfw + 1, yy);
    p.ctx.lineTo(halfw - 1, yy);
    p.ctx.stroke();
  }
  // 砖缝竖线（交错）
  for (let i = 0; i < 3; i++) {
    const yy = -(bh * (i + 0.5)) / 4;
    const halfw = bw + 5 - (5 * (i + 0.5)) / 4;
    const off = i % 2 === 0 ? -halfw / 3 : halfw / 3;
    p.ctx.beginPath();
    p.ctx.moveTo(off, yy + 3);
    p.ctx.lineTo(off, yy - 3);
    p.ctx.stroke();
  }
  // 基座大门（big 才有拱门）
  if (big) {
    p.blob([
      { x: -8, y: -2 },
      { x: -8, y: -16 },
      { x: 8, y: -16, cx: 0, cy: -24 },
      { x: 8, y: -2 },
    ], "#3a2a18", { strokeW: 2, dark: "#241809" });
    // 门板木纹
    p.ink(1, "rgba(120,90,50,.5)");
    p.ctx.beginPath();
    p.ctx.moveTo(-2.7, -3); p.ctx.lineTo(-2.7, -16);
    p.ctx.moveTo(2.7, -3); p.ctx.lineTo(2.7, -16);
    p.ctx.stroke();
  }

  /* ---------- 木质塔楼主体 ---------- */
  const tw = big ? 20 : 17;      // 半宽
  const ty0 = -bh;               // 塔楼底部
  const th = big ? 34 : 28;      // 塔楼高
  p.blob([
    { x: -tw, y: ty0 + 2 },
    { x: -tw + 1.5, y: ty0 - th, cx: -tw - 1, cy: ty0 - th * 0.45 },
    { x: tw - 1.5, y: ty0 - th, cx: 0, cy: ty0 - th - 3 },
    { x: tw, y: ty0 + 2, cx: tw + 1, cy: ty0 - th * 0.45 },
  ], wood, { strokeW: 2.4, dark: shade(wood, -0.4) });
  // 木板横纹
  p.ink(1, "rgba(50,30,10,.4)");
  for (let i = 1; i <= 4; i++) {
    const yy = ty0 - (th * i) / 5;
    p.ctx.beginPath();
    p.ctx.moveTo(-tw + 3, yy);
    p.ctx.lineTo(tw - 3, yy);
    p.ctx.stroke();
  }
  // 窗户（拱形黑洞 + 木框）
  const wy = ty0 - th * 0.55;
  p.blob([
    { x: -4.5, y: wy + 6 },
    { x: -4.5, y: wy - 2 },
    { x: 4.5, y: wy - 2, cx: 0, cy: wy - 7 },
    { x: 4.5, y: wy + 6 },
  ], "#2c1e10", { strokeW: 1.8, dark: "#1a1208" });
  // 队伍色盾徽挂饰
  p.shield(0, ty0 - th * 0.16, 5.2, team === "blue" ? "#2a5490" : "#922f28", { trim: "#e2c473" });

  /* ---------- 城齿围栏（塔楼顶）---------- */
  const cy0 = ty0 - th;
  const cw = tw + 3.5;
  for (let i = -2; i <= 2; i++) {
    const mx = i * (cw / 2.4);
    if (Math.abs(mx) > cw - 4) continue;
    p.blob([
      { x: mx - 3, y: cy0 },
      { x: mx - 3.4, y: cy0 - 7, cx: mx - 3.6, cy: cy0 - 3.5 },
      { x: mx + 3.4, y: cy0 - 7, cx: mx + 3.6, cy: cy0 - 3.5 },
      { x: mx + 3, y: cy0 },
    ], shade(wood, 0.12), { strokeW: 1.6, dark: shade(wood, -0.3) });
  }

  /* ---------- 锥形屋顶 ---------- */
  const roofY = cy0 - 6;
  const roofH = big ? 26 : 21;
  const roofW = tw + 6.5;
  p.blob([
    { x: -roofW, y: roofY },
    { x: -1.6, y: roofY - roofH, cx: -roofW * 0.75, cy: roofY - roofH * 0.55 },
    { x: 1.6, y: roofY - roofH, cx: roofW * 0.2, cy: roofY - roofH * 0.92 },
    { x: roofW, y: roofY, cx: roofW * 0.78, cy: roofY - roofH * 0.55 },
  ], roof, { strokeW: 2.4, dark: teamDark });
  // 瓦片弧纹
  p.ink(1.1, "rgba(255,255,255,.22)");
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    const yy = roofY - roofH * t;
    const halfw = roofW * (1 - t) + 1.5;
    p.ctx.beginPath();
    p.ctx.moveTo(-halfw, yy);
    p.ctx.quadraticCurveTo(0, yy + 2.5, halfw, yy);
    p.ctx.stroke();
  }
  // 屋顶高光边
  p.ctx.beginPath();
  p.ctx.moveTo(-roofW * 0.55, roofY - roofH * 0.24);
  p.ctx.quadraticCurveTo(-roofW * 0.3, roofY - roofH * 0.62, -2, roofY - roofH * 0.82);
  p.ctx.strokeStyle = "rgba(255,255,255,.4)";
  p.ctx.lineWidth = 2;
  p.ctx.stroke();

  /* ---------- 塔尖金球 + 旗杆 ---------- */
  p.rivet(0, roofY - roofH - 1.5, big ? 4 : 3.2, "#e8c874");
  const poleH = big ? 20 : 15;
  p.capsule(0, roofY - roofH - 2, 0, roofY - roofH - 2 - poleH, 1.4, "#5a3c1e", { strokeW: 1.2 });
  // 旗杆顶饰
  p.star(0, roofY - roofH - 4 - poleH, 3.4, "#ffd257", 0.2);

  p.done();
  return cv;
}

/* ============================================================
 * 废墟（塔被摧毁后的残骸）
 * ============================================================ */
function buildRuin(kind, team) {
  const big = kind === "big";
  const W = big ? 76 : 60;
  const H = big ? 60 : 48;
  const cv = makeCanvas(W, H);
  const ctx = cv.getContext("2d");
  const p = new Painter(ctx, { x: W / 2, y: H - 2, scale: 1 });
  const stone = "#8d8a80";
  const teamCol = team === "blue" ? "#3f7fd4" : "#d8483c";

  p.groundShadow(0, 0, big ? 26 : 21, 8, 0.3);
  p.begin();

  // 碎石堆（多块不规则石头交叠）
  const rocks = big
    ? [[-18, -4, 11, 8, .3], [12, -3, 10, 7.5, -.4], [0, -9, 13, 10, .1], [-8, -14, 8, 6.5, .5], [7, -15, 7, 5.5, -.3], [0, -19, 5.5, 4.5, 0]]
    : [[-12, -3, 9, 6.5, .3], [9, -2, 8, 6, -.4], [0, -7, 10, 8, .1], [-4, -12, 6, 4.5, .4], [5, -11, 5, 4, -.3]];
  for (const [rx, ry, rwx, rwy, rot] of rocks) {
    p.blob([
      { x: rx - rwx, y: ry },
      { x: rx - rwx * 0.7, y: ry - rwy * 2, cx: rx - rwx * 1.1, cy: ry - rwy },
      { x: rx + rwx * 0.6, y: ry - rwy * 1.7, cx: rx + rwx * 0.2, cy: ry - rwy * 2.1 },
      { x: rx + rwx, y: ry, cx: rx + rwx * 1.1, cy: ry - rwy * 0.6 },
    ], stone, { strokeW: 1.8, dark: "#5f5c55", rot });
  }
  // 断裂木梁
  p.capsule(-14, -6, -4, -18, 2.6, "#6a4522", { strokeW: 1.6 });
  p.capsule(16, -5, 6, -14, 2.2, "#7a5228", { strokeW: 1.6 });
  // 半截队伍旗倒在瓦砾上
  p.capsule(4, -16, 12, -26, 1.2, "#5a3c1e", { strokeW: 1 });
  p.blob([
    { x: 12, y: -26 },
    { x: 19, y: -24.5, cx: 15.5, cy: -26.5 },
    { x: 18, y: -20, cx: 19.5, cy: -22.5 },
    { x: 12, y: -21.5, cx: 15, cy: -21.5 },
  ], teamCol, { strokeW: 1.4, dark: shade(teamCol, -0.35) });

  p.done();
  return cv;
}

/* ============================================================
 * 运行时叠加元素
 * ============================================================ */

/**
 * 塔顶飘扬旗帜（每帧绘制，随时间波动）。
 * @param {CanvasRenderingContext2D} ctx 已平移到塔底中点的画笔
 * @param {"blue"|"red"} team
 * @param {number} time 秒
 * @param {number} s 缩放（小塔 0.85）
 */
export function drawTowerFlag(ctx, kind, team, time) {
  const big = kind === "big";
  const s = big ? 1 : 0.85;
  const topY = big ? -100 : -78;   // 与 towerSize 呼应（旗杆顶）
  const col = team === "blue" ? "#3f7fd4" : "#d8483c";
  const dark = team === "blue" ? "#2a5490" : "#922f28";

  ctx.save();
  ctx.scale(s, s);
  ctx.translate(0, topY + (big ? 4 : 3)); // 杆顶稍下
  const wob = Math.sin(time * 5) * 2.2;
  const wob2 = Math.sin(time * 5 + 1.2) * 2.8;
  // 旗面（双段波动，尾端燕尾切口）
  ctx.beginPath();
  ctx.moveTo(1.4, 0);
  ctx.quadraticCurveTo(9, wob * 0.5, 18, wob);
  ctx.quadraticCurveTo(15, wob + 3, 17.5, wob2 + 5);
  ctx.lineTo(12, wob2 + 3.6);
  ctx.lineTo(13.5, wob2 + 7.5);
  ctx.quadraticCurveTo(7, wob2 + 4.5, 1.4, 7.5);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 18, 6);
  g.addColorStop(0, shade(col, 0.15));
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "#3a2414";
  ctx.lineWidth = 1.3;
  ctx.lineJoin = "round";
  ctx.stroke();
  // 旗面徽记（小皇冠剪影）
  ctx.beginPath();
  ctx.moveTo(5.5, wob2 * 0.4 + 4.4);
  ctx.lineTo(5.5, wob2 * 0.4 + 2.2);
  ctx.lineTo(7.2, wob2 * 0.4 + 3.2);
  ctx.lineTo(9, wob2 * 0.4 + 1.6);
  ctx.lineTo(10.8, wob2 * 0.4 + 3.2);
  ctx.lineTo(12.5, wob2 * 0.4 + 2.2);
  ctx.lineTo(12.5, wob2 * 0.4 + 4.4);
  ctx.closePath();
  ctx.fillStyle = "#ffd257";
  ctx.fill();
  ctx.restore();
}

/**
 * 受损塔冒烟（hpRatio < 0.5 时叠加，灰烟+火光粒子由 game 层粒子系统负责，
 * 此处只画塔身焦黑痕迹）。
 */
export function towerDamageTint(ctx, kind, hpRatio) {
  if (hpRatio >= 0.5) return;
  const big = kind === "big";
  const H = big ? 100 : 80;
  ctx.save();
  ctx.globalAlpha = Math.min(0.5, (0.5 - hpRatio) * 1.6);
  // 焦黑渐变（自底部向上）
  const g = ctx.createLinearGradient(0, -H * 0.55, 0, 0);
  g.addColorStop(0, "rgba(30,20,10,0)");
  g.addColorStop(1, "rgba(30,20,10,.6)");
  ctx.fillStyle = g;
  ctx.fillRect(big ? -38 : -30, -H * 0.55, big ? 76 : 60, H * 0.55);
  ctx.restore();
}
