/**
 * src/art/home.js — 主菜单背景（北境峡湾村落全景）
 * ------------------------------------------------------------------
 * 480x640 完整场景画：黄昏天光 + 远山层叠 + 峡湾海面 + 龙头战船 +
 * 维京村落（草顶长屋 / 图腾柱 / 木栅栏 / 篝火）+ 前景草地崖沿。
 * 静态烘焙缓存；篝火与海浪由 drawHomeAnim() 每帧叠加微动效果。
 */

import { Painter, makeCanvas, shade, mixHex, seededRand } from "./sprites.js";

let _bg = null;

/** 取主菜单背景（懒构建） */
export function homeBackground() {
  if (!_bg) _bg = buildHome();
  return _bg;
}

function buildHome() {
  const W = 480, H = 640;
  const cv = makeCanvas(W, H);
  const ctx = cv.getContext("2d");
  const rnd = seededRand(88);

  /* ---------- 1. 黄昏天空 ---------- */
  const sky = ctx.createLinearGradient(0, 0, 0, 330);
  sky.addColorStop(0, "#2c3a66");
  sky.addColorStop(0.4, "#6a5a8e");
  sky.addColorStop(0.72, "#c86a5a");
  sky.addColorStop(1, "#f0a05a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 330);

  // 落日
  const sun = ctx.createRadialGradient(240, 268, 6, 240, 268, 60);
  sun.addColorStop(0, "rgba(255,235,190,.95)");
  sun.addColorStop(0.35, "rgba(255,190,120,.5)");
  sun.addColorStop(1, "rgba(255,150,90,0)");
  ctx.fillStyle = sun;
  ctx.beginPath(); ctx.arc(240, 268, 60, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(240, 268, 26, 0, Math.PI * 2);
  ctx.fillStyle = "#ffe8b0"; ctx.fill();

  // 星辰（上半夜深蓝区的小亮点，增强天空细节）
  ctx.fillStyle = "rgba(255,244,214,.9)";
  for (let i = 0; i < 16; i++) {
    const sx = rnd() * W;
    const sy = 12 + rnd() * 120;
    const sr = 0.7 + rnd() * 1.3;
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
  }
  // 月牙（右上角）
  ctx.save();
  ctx.beginPath(); ctx.arc(418, 54, 17, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,240,200,.92)"; ctx.fill();
  ctx.beginPath(); ctx.arc(424, 48, 15, 0, Math.PI * 2);
  ctx.globalCompositeOperation = "destination-out"; ctx.fill();
  ctx.restore();

  // 云带（多层长条云，暖边）
  for (let i = 0; i < 7; i++) {
    const cy = 40 + i * 32 + rnd() * 14;
    const cw = 90 + rnd() * 160;
    const cx = rnd() * (W - cw);
    ctx.beginPath();
    ctx.ellipse(cx + cw / 2, cy, cw / 2, 7 + rnd() * 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${230 - i * 10},${150 - i * 6},${140 - i * 4},${0.24 + rnd() * 0.14})`;
    ctx.fill();
  }
  // 飞鸟
  ctx.strokeStyle = "rgba(40,35,50,.7)";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  for (const [bx, by, bs] of [[86, 92, 1], [110, 104, 0.8], [370, 70, 0.9], [396, 82, 0.7]]) {
    ctx.beginPath();
    ctx.moveTo(bx - 6 * bs, by);
    ctx.quadraticCurveTo(bx - 2 * bs, by - 4 * bs, bx, by);
    ctx.quadraticCurveTo(bx + 2 * bs, by - 4 * bs, bx + 6 * bs, by);
    ctx.stroke();
  }

  /* ---------- 2. 远山两层 ---------- */
  drawRange(ctx, W, 250, 90, "#4a4468", 0);
  drawRange(ctx, W, 278, 70, "#5d5478", 3);
  // 雪顶
  ctx.fillStyle = "rgba(240,240,250,.5)";
  ctx.beginPath();
  ctx.moveTo(84, 208); ctx.lineTo(102, 176); ctx.lineTo(122, 208);
  ctx.quadraticCurveTo(103, 198, 84, 208);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(330, 226); ctx.lineTo(352, 192); ctx.lineTo(372, 226);
  ctx.quadraticCurveTo(351, 214, 330, 226);
  ctx.fill();

  /* ---------- 3. 峡湾海面 ---------- */
  const sea = ctx.createLinearGradient(0, 296, 0, 420);
  sea.addColorStop(0, "#3a5a8e");
  sea.addColorStop(0.5, "#2e4a78");
  sea.addColorStop(1, "#22365c");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 296, W, 130);
  // 落日倒影光路
  ctx.fillStyle = "rgba(255,190,120,.28)";
  for (let i = 0; i < 9; i++) {
    const wy = 302 + i * 13;
    const ww = 44 - i * 3.5;
    ctx.beginPath();
    ctx.ellipse(240 + Math.sin(i * 2.1) * 10, wy, ww, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 波纹
  ctx.strokeStyle = "rgba(180,210,240,.2)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 14; i++) {
    const wy = 304 + rnd() * 116;
    const wx = rnd() * W;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 10, wy - 2, wx + 20, wy);
    ctx.stroke();
  }

  /* ---------- 4. 龙头战船 ---------- */
  drawShip(ctx, 148, 352, 0.9, false);
  drawShip(ctx, 356, 332, 0.62, true);

  /* ---------- 5. 村庄台地（中景草地）---------- */
  const ground = ctx.createLinearGradient(0, 410, 0, 640);
  ground.addColorStop(0, "#4c7440");
  ground.addColorStop(0.4, "#547f44");
  ground.addColorStop(1, "#33552e");
  ctx.beginPath();
  ctx.moveTo(0, 640);
  ctx.lineTo(0, 470);
  ctx.quadraticCurveTo(120, 414, 240, 416);
  ctx.quadraticCurveTo(370, 418, 480, 468);
  ctx.lineTo(480, 640);
  ctx.closePath();
  ctx.fillStyle = ground;
  ctx.fill();
  ctx.strokeStyle = "rgba(30,50,26,.5)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 草顶长屋 x2
  drawLonghouse(ctx, 128, 448, 1.05, "#6a8a4a");
  drawLonghouse(ctx, 348, 470, 0.88, "#7a965a");
  // 图腾柱
  drawTotem(ctx, 250, 430, 0.9);
  // 木栅栏一段
  drawPalisade(ctx, 30, 500, 3, 1);
  drawPalisade(ctx, 420, 520, 3, 1);
  // 盾牌装饰架
  const p = new Painter(ctx);
  p.shield(212, 520, 13, "#8a5a2c", { trim: "#c8b06a" });
  p.shield(262, 540, 11, "#7a4a3a", { trim: "#c8b06a", rot: 0.1 });

  /* ---------- 6. 篝火 ---------- */
  drawCampfire(ctx, 312, 585);

  /* ---------- 7. 前景崖沿草坡 ---------- */
  ctx.beginPath();
  ctx.moveTo(0, 640);
  ctx.lineTo(0, 588);
  ctx.quadraticCurveTo(90, 566, 200, 586);
  ctx.quadraticCurveTo(340, 610, 480, 580);
  ctx.lineTo(480, 640);
  ctx.closePath();
  const fg = ctx.createLinearGradient(0, 566, 0, 640);
  fg.addColorStop(0, "#3f6436");
  fg.addColorStop(1, "#2a4526");
  ctx.fillStyle = fg;
  ctx.fill();
  // 前景草丛
  for (let i = 0; i < 26; i++) {
    const gx = rnd() * W;
    const gy = 586 + rnd() * 48;
    tuft(ctx, gx, Math.min(636, gy), 0.8 + rnd() * 0.8);
  }

  // 全画面暗角（聚焦中心）
  const vg = ctx.createRadialGradient(W / 2, H * 0.42, H * 0.3, W / 2, H * 0.5, H * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(8,10,20,.42)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  return cv;
}

/* ---------- 山脉剪影层 ---------- */
function drawRange(ctx, W, baseY, amp, color, seed) {
  ctx.beginPath();
  ctx.moveTo(0, baseY + amp);
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const x = (W * i) / n;
    const y = baseY - amp * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + seed)));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, baseY + amp + 60);
  ctx.lineTo(0, baseY + amp + 60);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/* ---------- 维京长屋 ---------- */
function drawLonghouse(ctx, x, y, s, grass) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // 影
  ctx.fillStyle = "rgba(15,25,12,.35)";
  ctx.beginPath(); ctx.ellipse(6, 6, 58, 12, 0, 0, Math.PI * 2); ctx.fill();

  // 屋身（弧形侧壁木墙）
  const g = ctx.createLinearGradient(0, -30, 0, 8);
  g.addColorStop(0, "#7a5230");
  g.addColorStop(0.6, "#6a4426");
  g.addColorStop(1, "#4e3118");
  ctx.beginPath();
  ctx.moveTo(-52, 6);
  ctx.quadraticCurveTo(-54, -26, -44, -34);
  ctx.lineTo(44, -34);
  ctx.quadraticCurveTo(54, -26, 52, 6);
  ctx.quadraticCurveTo(0, 12, -52, 6);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "#33200e";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // 木板竖纹
  ctx.strokeStyle = "rgba(40,24,10,.45)";
  ctx.lineWidth = 1.2;
  for (let i = -4; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 11, -32);
    ctx.lineTo(i * 11.6, 6);
    ctx.stroke();
  }
  // 草皮屋顶（大弧拱 + 草纹）
  ctx.beginPath();
  ctx.moveTo(-58, -32);
  ctx.quadraticCurveTo(0, -78, 58, -32);
  ctx.quadraticCurveTo(48, -40, 0, -44);
  ctx.quadraticCurveTo(-48, -40, -58, -32);
  ctx.closePath();
  const gg = ctx.createLinearGradient(0, -76, 0, -34);
  gg.addColorStop(0, shade(grass, 0.3));
  gg.addColorStop(1, shade(grass, -0.35));
  ctx.fillStyle = gg;
  ctx.fill();
  ctx.strokeStyle = "#3c5a2e";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 屋脊横梁 + 雕花龙头端头
  ctx.beginPath();
  ctx.moveTo(-60, -36);
  ctx.quadraticCurveTo(0, -84, 60, -36);
  ctx.strokeStyle = "#4a2e14";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#c8a86a";
  ctx.beginPath();
  ctx.arc(-60, -38, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#4a2e14";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // 门 + 窗（暖光）
  ctx.beginPath();
  ctx.roundRect(-8, -18, 16, 24, 7);
  ctx.fillStyle = "#2a1a0c";
  ctx.fill();
  ctx.strokeStyle = "#c8a86a";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-5.5, -15, 11, 20, 5);
  const glow = ctx.createLinearGradient(0, -15, 0, 5);
  glow.addColorStop(0, "#ffce7a");
  glow.addColorStop(1, "#c8782a");
  ctx.fillStyle = glow;
  ctx.fill();
  // 圆窗
  ctx.beginPath(); ctx.arc(-30, -14, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = "#2a1a0c"; ctx.fill();
  ctx.beginPath(); ctx.arc(-30, -14, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = "#ffb85a"; ctx.fill();
  ctx.beginPath(); ctx.arc(30, -14, 5.4, 0, Math.PI * 2);
  ctx.fillStyle = "#2a1a0c"; ctx.fill();
  ctx.beginPath(); ctx.arc(30, -14, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = "#ffb85a"; ctx.fill();
  ctx.restore();
}

/* ---------- 图腾柱 ---------- */
function drawTotem(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // 柱身（三段雕刻）
  const segs = [
    { h: 30, col: "#8a5a2c", face: "#e2c473" },
    { h: 26, col: "#7a4a24", face: "#c8783a" },
    { h: 24, col: "#6a4020", face: "#8ab0c8" },
  ];
  let cy = 0;
  for (const seg of segs) {
    ctx.beginPath();
    ctx.roundRect(-11, cy - seg.h, 22, seg.h, 5);
    const g = ctx.createLinearGradient(-11, 0, 11, 0);
    g.addColorStop(0, shade(seg.col, 0.2));
    g.addColorStop(0.5, seg.col);
    g.addColorStop(1, shade(seg.col, -0.4));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#3a2410";
    ctx.lineWidth = 2;
    ctx.stroke();
    // 面部雕纹（眼睛 + 嘴）
    ctx.fillStyle = seg.face;
    ctx.beginPath();
    ctx.arc(-4.4, cy - seg.h * 0.62, 2.2, 0, Math.PI * 2);
    ctx.arc(4.4, cy - seg.h * 0.62, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-4, cy - seg.h * 0.38, 8, 2.6, 1.3);
    ctx.fill();
    cy -= seg.h;
  }
  // 柱顶双翼
  ctx.beginPath();
  ctx.moveTo(-11, cy + 4);
  ctx.quadraticCurveTo(-26, cy - 8, -20, cy - 18);
  ctx.quadraticCurveTo(-12, cy - 10, -8, cy + 2);
  ctx.closePath();
  ctx.fillStyle = "#9a6a38";
  ctx.fill();
  ctx.strokeStyle = "#3a2410";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(11, cy + 4);
  ctx.quadraticCurveTo(26, cy - 8, 20, cy - 18);
  ctx.quadraticCurveTo(12, cy - 10, 8, cy + 2);
  ctx.closePath();
  ctx.fillStyle = "#8a5c30";
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* ---------- 木栅栏 ---------- */
function drawPalisade(ctx, x, y, n, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  for (let i = 0; i < n; i++) {
    const px = i * 17;
    const hgt = 40 - Math.abs(i - 1) * 5;
    ctx.beginPath();
    ctx.moveTo(px - 7, 4);
    ctx.quadraticCurveTo(px - 8, -hgt * 0.5, px - 5, -hgt);
    ctx.quadraticCurveTo(px, -hgt - 7, px + 5, -hgt);
    ctx.quadraticCurveTo(px + 8, -hgt * 0.5, px + 7, 4);
    ctx.closePath();
    const g = ctx.createLinearGradient(px - 7, 0, px + 7, 0);
    g.addColorStop(0, "#7a5228");
    g.addColorStop(0.5, "#8f6234");
    g.addColorStop(1, "#5a3a1c");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#33200e";
    ctx.lineWidth = 2;
    ctx.stroke();
    // 尖端
    ctx.beginPath();
    ctx.moveTo(px - 4.5, -hgt + 1);
    ctx.lineTo(px, -hgt - 7);
    ctx.lineTo(px + 4.5, -hgt + 1);
    ctx.fillStyle = "#a87840";
    ctx.fill();
    ctx.stroke();
  }
  // 横梁
  ctx.beginPath();
  ctx.roundRect(-8, -22, n * 17 + 2, 5, 2);
  ctx.fillStyle = "#6a4426";
  ctx.fill();
  ctx.strokeStyle = "#33200e";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

/* ---------- 龙头战船 ---------- */
function drawShip(ctx, x, y, s, small) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // 船体（弯月形）
  ctx.beginPath();
  ctx.moveTo(-40, -6);
  ctx.quadraticCurveTo(-30, 12, 0, 14);
  ctx.quadraticCurveTo(30, 12, 40, -6);
  ctx.quadraticCurveTo(24, 2, 0, 3);
  ctx.quadraticCurveTo(-24, 2, -40, -6);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -6, 0, 14);
  g.addColorStop(0, "#8a5a2c");
  g.addColorStop(1, "#4e3118");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "#2e1c0a";
  ctx.lineWidth = 2;
  ctx.stroke();
  // 盾牌舷
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(i * 13, 1, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 ? "#c8a23c" : "#3f7fd4";
    ctx.fill();
    ctx.strokeStyle = "#2e1c0a";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // 桅杆 + 方帆
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, -34);
  ctx.strokeStyle = "#5a3c1e"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-17, -33);
  ctx.quadraticCurveTo(0, -28, 17, -33);
  ctx.lineTo(15, -12);
  ctx.quadraticCurveTo(0, -8, -15, -12);
  ctx.closePath();
  const sg = ctx.createLinearGradient(-15, 0, 15, 0);
  sg.addColorStop(0, "#e8dcc0");
  sg.addColorStop(0.5, "#f2ead4");
  sg.addColorStop(1, "#d0c2a2");
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.strokeStyle = "#8a7a5a";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // 帆上徽记（条纹）
  ctx.strokeStyle = small ? "rgba(200,80,60,.55)" : "rgba(60,100,170,.55)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.moveTo(-14, -26 + i * 8);
    ctx.quadraticCurveTo(0, -22 + i * 8, 14, -26 + i * 8);
    ctx.stroke();
  }
  // 船首龙头
  ctx.beginPath();
  ctx.moveTo(38, -8);
  ctx.quadraticCurveTo(52, -14, 48, -26);
  ctx.quadraticCurveTo(45, -20, 40, -20);
  ctx.quadraticCurveTo(44, -16, 38, -14);
  ctx.closePath();
  ctx.fillStyle = "#a87840";
  ctx.fill();
  ctx.strokeStyle = "#2e1c0a";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // 龙眼
  ctx.beginPath(); ctx.arc(45, -21, 1.1, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd257"; ctx.fill();
  ctx.restore();
}

/* ---------- 篝火 ---------- */
function drawCampfire(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // 石圈
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 15, Math.sin(a) * 5.5, 3.6, 2.6, a, 0, Math.PI * 2);
    ctx.fillStyle = "#8d897e";
    ctx.fill();
    ctx.strokeStyle = "#4e4a42";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // 柴堆
  ctx.strokeStyle = "#5a3a1e";
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-9, -2); ctx.lineTo(9, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(8, -1); ctx.stroke();
  // 火焰（三层泪滴，内白外红）
  const flames = [
    { r: 13, h: 24, col: "#ff6a2a" },
    { r: 9, h: 18, col: "#ffa43c" },
    { r: 5, h: 11, col: "#ffe89a" },
  ];
  for (const f of flames) {
    ctx.beginPath();
    ctx.moveTo(0, -f.h);
    ctx.bezierCurveTo(f.r, -f.h * 0.35, f.r * 0.8, 0, 0, 1);
    ctx.bezierCurveTo(-f.r * 0.8, 0, -f.r, -f.h * 0.35, 0, -f.h);
    ctx.fillStyle = f.col;
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- 草丛 ---------- */
function tuft(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineCap = "round";
  for (const [x1, y1, x2, y2] of [[-4, 0, -6, -9], [0, 0, 0, -12], [4, 0, 6, -8]]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(x1 * 0.6, y2 * 0.7, x2, y2);
    ctx.strokeStyle = "#2e4a28";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================
 * 运行时动画叠加（篝火闪烁 / 海面波光）
 * ============================================================ */
export function drawHomeAnim(ctx, time) {
  // 海面闪光
  ctx.save();
  ctx.globalAlpha = 0.2 + 0.12 * Math.sin(time * 2);
  ctx.fillStyle = "#ffe0a0";
  for (let i = 0; i < 5; i++) {
    const wy = 308 + i * 22;
    ctx.beginPath();
    ctx.ellipse(240 + Math.sin(time * 1.4 + i) * 26, wy, 20 - i * 2.6, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 篝火光晕呼吸
  ctx.save();
  const glowR = 26 + Math.sin(time * 6) * 4;
  const g = ctx.createRadialGradient(312, 566, 4, 312, 566, glowR);
  g.addColorStop(0, "rgba(255,170,80,.3)");
  g.addColorStop(1, "rgba(255,140,60,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(312, 566, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
