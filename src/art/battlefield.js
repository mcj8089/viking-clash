/**
 * src/art/battlefield.js — 竞技场战场背景
 * ------------------------------------------------------------------
 * 480x640 逻辑战场：草地格纹 + 河道 + 双木桥 + 树木/石块/花草装饰。
 * 静态部分一次性烘焙成离屏画布；水面波光由 drawWater() 每帧叠加。
 * 装饰物避开出兵区与行军路径，只点缀边角，保证玩法区域干净可读。
 */

import { Painter, makeCanvas, shade, mixHex, seededRand } from "./sprites.js";

let _bg = null; // 背景缓存

/** 背景几何参数（与 game.config.js arena 对齐） */
const RIVER = { y: 264, h: 26 };
const BRIDGES = [144, 328];
const BRIDGE_W = 58;

/**
 * 取战场背景（懒构建缓存）。
 * @returns {HTMLCanvasElement} 480x640 完整背景
 */
export function arenaBackground() {
  if (!_bg) _bg = buildArena();
  return _bg;
}

function buildArena() {
  const W = 480, H = 640;
  const cv = makeCanvas(W, H);
  const ctx = cv.getContext("2d");
  const rnd = seededRand(20260501); // 固定种子：每次构建装饰布局一致

  /* ---------- 1. 草地基底：双色棋盘格 + 割草纹 ---------- */
  const tile = 40;
  const g1 = "#79a558", g2 = "#6f9c50";
  for (let ty = 0; ty < H / tile; ty++) {
    for (let tx = 0; tx < W / tile; tx++) {
      ctx.fillStyle = (tx + ty) % 2 === 0 ? g1 : g2;
      ctx.fillRect(tx * tile, ty * tile, tile, tile);
    }
  }
  // 草地柔和光晕（中路亮、四角暗，制造纵深）
  const vg = ctx.createRadialGradient(W / 2, H * 0.42, H * 0.18, W / 2, H * 0.5, H * 0.72);
  vg.addColorStop(0, "rgba(255,250,200,.10)");
  vg.addColorStop(0.6, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(10,30,10,.22)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  /* ---------- 2. 草地细节：草丛/小花/碎石（避开河道与桥）---------- */
  const inRiver = (y, pad = 18) => y > RIVER.y - pad && y < RIVER.y + RIVER.h + pad;
  const onBridge = (x, y) =>
    y > RIVER.y - 14 && y < RIVER.y + RIVER.h + 14 &&
    BRIDGES.some((bx) => Math.abs(x - bx) < BRIDGE_W / 2 + 8);

  for (let i = 0; i < 130; i++) {
    const x = rnd() * (W - 24) + 12;
    const y = rnd() * (H - 24) + 12;
    if (inRiver(y) || onBridge(x, y)) continue;
    const kind = rnd();
    if (kind < 0.52) drawGrassTuft(ctx, p2(x, y), 0.7 + rnd() * 0.6);
    else if (kind < 0.72) drawFlower(ctx, x, y, rnd() < 0.5 ? "#ffe98a" : rnd() < 0.5 ? "#ff9ab0" : "#cfe4ff");
    else if (kind < 0.86) drawPebble(ctx, x, y, 2 + rnd() * 2.5);
    else drawClover(ctx, x, y);
  }

  /* ---------- 3. 河道 ---------- */
  drawRiverBase(ctx, W);

  /* ---------- 4. 双木桥 ---------- */
  for (const bx of BRIDGES) drawBridge(ctx, bx);

  /* ---------- 5. 边角大树 / 石堆 / 灌木（避开部署区中央）---------- */
  // 顶部两侧（红方后排外侧）
  tree(ctx, 38, 26, 1.15, rnd);
  tree(ctx, 444, 30, 0.95, rnd);
  tree(ctx, 20, 108, 0.8, rnd);
  // 底部两侧（蓝方后排外侧）
  tree(ctx, 34, 616, 1.05, rnd);
  tree(ctx, 448, 608, 1.2, rnd);
  tree(ctx, 462, 520, 0.75, rnd);
  // 中部侧边点缀（河岸上下）
  bush(ctx, 20, 238, 1.0, rnd);
  bush(ctx, 462, 246, 1.1, rnd);
  bush(ctx, 22, 306, 0.9, rnd);
  bush(ctx, 460, 312, 0.85, rnd);
  // 石堆
  rocks(ctx, 452, 178, rnd);
  rocks(ctx, 30, 548, rnd);

  // 岸边芦苇（河道上下沿，非桥位）
  for (const bx of [58, 214, 260, 404]) {
    reeds(ctx, bx, RIVER.y - 4, rnd);
    reeds(ctx, bx + 14, RIVER.y + RIVER.h + 5, rnd);
  }

  /* ---------- 6. 木栅栏外框 ---------- */
  drawFence(ctx, W, H);

  /* ---------- 7. 半场淡染色（部署提示色，很淡）---------- */
  const blue = ctx.createLinearGradient(0, 330, 0, 560);
  blue.addColorStop(0, "rgba(70,130,220,0)");
  blue.addColorStop(1, "rgba(70,130,220,.07)");
  ctx.fillStyle = blue;
  ctx.fillRect(0, 330, W, 230);
  const red = ctx.createLinearGradient(0, 310, 0, 80);
  red.addColorStop(0, "rgba(220,80,60,0)");
  red.addColorStop(1, "rgba(220,80,60,.07)");
  ctx.fillStyle = red;
  ctx.fillRect(0, 80, W, 230);

  return cv;
}

/* ---------- 草丛：三笔弯叶 ---------- */
function drawGrassTuft(ctx, [x, y], s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineCap = "round";
  const blades = [[-4, -7, -6, -12], [-1, -8, 0, -14], [3, -7, 5, -11]];
  for (const [x1, y1, x2, y2] of blades) {
    ctx.beginPath();
    ctx.moveTo(x1, 0);
    ctx.quadraticCurveTo(x1 * 0.5, y1, x2, y2);
    ctx.strokeStyle = shade("#5d8a42", 0.05);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1 * 0.8, 0);
    ctx.quadraticCurveTo(x1 * 0.4, y1 * 0.8, x2 * 0.85, y2 * 0.85);
    ctx.strokeStyle = "rgba(140,190,100,.5)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- 小花：5 瓣 + 花心 ---------- */
function drawFlower(ctx, x, y, petal) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 2.4, Math.sin(a) * 2.4, 1.9, 1.4, a, 0, Math.PI * 2);
    ctx.fillStyle = petal;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
  ctx.fillStyle = "#f2b53c";
  ctx.fill();
  ctx.restore();
}

/* ---------- 三叶草 ---------- */
function drawClover(ctx, x, y) {
  ctx.fillStyle = "#5f9448";
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2.2]]) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ---------- 碎石 ---------- */
function drawPebble(ctx, x, y, r) {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.72, 0.3, 0, Math.PI * 2);
  const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, "#b8b4a6");
  g.addColorStop(1, "#8a877c");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(60,58,48,.4)";
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

/* ---------- 河道基底 ---------- */
function drawRiverBase(ctx, W) {
  const { y, h } = RIVER;
  // 岸边沙土
  ctx.fillStyle = "#c9b078";
  ctx.fillRect(0, y - 5, W, h + 10);
  ctx.fillStyle = "rgba(150,120,70,.4)";
  ctx.fillRect(0, y - 5, W, 2);
  ctx.fillRect(0, y + h + 3, W, 2);
  // 水体（上深下浅的蓝绿渐变）
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#3a7ca8");
  g.addColorStop(0.45, "#4a96c2");
  g.addColorStop(1, "#5aacd0");
  ctx.fillStyle = g;
  ctx.fillRect(0, y - 1, W, h + 2);
  // 深水带
  ctx.fillStyle = "rgba(30,80,120,.35)";
  ctx.fillRect(0, y + h * 0.3, W, 3);
  // 睡莲
  for (const lx of [86, 236, 396]) {
    ctx.beginPath();
    ctx.ellipse(lx, y + h * 0.55, 7, 3.4, 0.15, 0.6, Math.PI * 2.2);
    ctx.fillStyle = "#5a9a4c";
    ctx.fill();
    ctx.strokeStyle = "#3f7a38";
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }
}

/** 水面波光（每帧叠加，随时间流动） */
export function drawWater(ctx, time) {
  const { y, h } = RIVER;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, 480, h);
  ctx.clip();
  // 两层流动高光波纹
  for (let layer = 0; layer < 2; layer++) {
    const speed = layer === 0 ? 26 : 40;
    const amp = layer === 0 ? 2.2 : 1.4;
    const yy = y + h * (layer === 0 ? 0.35 : 0.68);
    ctx.beginPath();
    for (let x = 0; x <= 480; x += 12) {
      const wy = yy + Math.sin((x / 46) + (time * speed) / 40 + layer * 2) * amp;
      x === 0 ? ctx.moveTo(x, wy) : ctx.lineTo(x, wy);
    }
    ctx.strokeStyle = layer === 0 ? "rgba(220,245,255,.5)" : "rgba(180,225,250,.32)";
    ctx.lineWidth = layer === 0 ? 1.6 : 1.1;
    ctx.stroke();
  }
  // 闪烁光斑
  for (let i = 0; i < 6; i++) {
    const sx = (i * 97 + (time * 30) % 480) % 480;
    const sy = y + 4 + ((i * 53) % (h - 8));
    ctx.globalAlpha = 0.35 + 0.3 * Math.sin(time * 3 + i * 1.7);
    ctx.fillStyle = "#eaf8ff";
    ctx.beginPath();
    ctx.ellipse(sx, sy, 3.2, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- 木桥 ---------- */
function drawBridge(ctx, cx) {
  const { y, h } = RIVER;
  const w = BRIDGE_W;
  const x0 = cx - w / 2;
  const y0 = y - 14;        // 两端各压到岸上 14px，形成"跨河"观感
  const bh = h + 28;

  // 桥体底座（深木色）
  ctx.beginPath();
  ctx.roundRect(x0 - 3, y0 - 3, w + 6, bh + 6, 3);
  ctx.fillStyle = "#5a3a1e";
  ctx.fill();
  ctx.strokeStyle = "#3a2410";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 桥面板（横板条 + 木纹渐变交替；加密板条弱化"圆桶感"）
  const planks = 9;
  for (let i = 0; i < planks; i++) {
    const py = y0 + 2 + i * ((bh - 4) / planks);
    const ph = (bh - 4) / planks - 1.2;
    const g = ctx.createLinearGradient(x0, py, x0 + w, py);
    g.addColorStop(0, "#a87840");
    g.addColorStop(0.5, i % 2 === 0 ? "#c09058" : "#b48850");
    g.addColorStop(1, "#8a6030");
    ctx.beginPath();
    ctx.roundRect(x0 + 2, py, w - 4, ph, 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(50,30,12,.55)";
    ctx.lineWidth = 1;
    ctx.stroke();
    // 板条钉子
    ctx.fillStyle = "#5a4226";
    ctx.beginPath();
    ctx.arc(x0 + 6, py + ph / 2, 1, 0, Math.PI * 2);
    ctx.arc(x0 + w - 6, py + ph / 2, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 两侧缆绳栏杆（立柱 + 垂绳）
  for (const rx of [x0 + 3, x0 + w - 3]) {
    for (const ry of [y0 + 2, y0 + bh - 2]) {
      ctx.beginPath();
      ctx.roundRect(rx - 2.4, ry - 6, 4.8, 12, 2);
      const g = ctx.createLinearGradient(rx - 3, 0, rx + 3, 0);
      g.addColorStop(0, "#8a5a2c");
      g.addColorStop(1, "#5f3c1c");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "#3a2410";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // 中段垂缆
    ctx.beginPath();
    ctx.moveTo(rx, y0 + 2);
    ctx.quadraticCurveTo(rx + (rx < cx ? 3 : -3), y + h / 2, rx, y0 + bh - 2);
    ctx.strokeStyle = "#c8a86a";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

/* ---------- 松树 ---------- */
function tree(ctx, x, y, s, rnd) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // 影
  ctx.fillStyle = "rgba(20,30,15,.3)";
  ctx.beginPath();
  ctx.ellipse(4, 4, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // 树干（渐变+根脚）
  const tg = ctx.createLinearGradient(-6, 0, 6, 0);
  tg.addColorStop(0, "#7a4e26");
  tg.addColorStop(0.5, "#96683a");
  tg.addColorStop(1, "#6a4020");
  ctx.beginPath();
  ctx.moveTo(-5.5, 2);
  ctx.quadraticCurveTo(-3.5, -18, -4, -34);
  ctx.lineTo(4, -34);
  ctx.quadraticCurveTo(3.5, -18, 5.5, 2);
  ctx.closePath();
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = "#4a2e14";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 三层树冠（每层为云朵状贝塞尔团，三阶绿色）
  const layers = [
    { cy: -34, r: 17, col: "#4c7c3a" },
    { cy: -50, r: 14, col: "#568c42" },
    { cy: -64, r: 10.5, col: "#63a04c" },
  ];
  for (const L of layers) {
    ctx.beginPath();
    const pts = 8;
    for (let i = 0; i <= pts; i++) {
      const a = Math.PI + (i / pts) * Math.PI;
      const wob = 1 + Math.sin(i * 2.3) * 0.14;
      const px = Math.cos(a) * L.r * wob;
      const py = L.cy + Math.sin(a) * L.r * 0.82 * wob;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(-4, L.cy - 4, 2, 0, L.cy, L.r * 1.3);
    g.addColorStop(0, shade(L.col, 0.28));
    g.addColorStop(0.65, L.col);
    g.addColorStop(1, shade(L.col, -0.3));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#33582a";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  // 顶部高光雪线感
  ctx.beginPath();
  ctx.arc(-2.5, -66, 3, 0.2, 2.4);
  ctx.strokeStyle = "rgba(230,255,220,.55)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/* ---------- 灌木 ---------- */
function bush(ctx, x, y, s, rnd) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = "rgba(20,30,15,.25)";
  ctx.beginPath();
  ctx.ellipse(2, 3, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // 三个交叠圆团（带渐变描边）
  const balls = [[-8, -6, 8.5, "#4f8238"], [6, -7, 9, "#5a9040"], [0, -12, 8, "#69a44c"]];
  for (const [bx, by, br, col] of balls) {
    const g = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.4, 1, bx, by, br * 1.2);
    g.addColorStop(0, shade(col, 0.3));
    g.addColorStop(1, shade(col, -0.28));
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#38602c";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // 浆果
  for (const [bx, by] of [[-6, -10], [5, -12], [9, -4]]) {
    ctx.beginPath();
    ctx.arc(bx, by, 1.7, 0, Math.PI * 2);
    ctx.fillStyle = "#d84848";
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.6)";
    ctx.beginPath();
    ctx.arc(bx - 0.5, by - 0.6, 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- 石堆 ---------- */
function rocks(ctx, x, y, rnd) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(20,25,15,.28)";
  ctx.beginPath();
  ctx.ellipse(3, 5, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const stones = [[-9, 0, 9, 7, 0.3], [8, 1, 8, 6.4, -0.2], [0, -5, 10, 8, 0.1]];
  for (const [sx, sy, rx, ry, rot] of stones) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, rot, 0, Math.PI * 2);
    const g = ctx.createLinearGradient(sx - rx, sy - ry, sx + rx, sy + ry);
    g.addColorStop(0, "#a8a49a");
    g.addColorStop(0.6, "#8d897e");
    g.addColorStop(1, "#6e6a60");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#4e4a42";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 苔藓
    ctx.beginPath();
    ctx.ellipse(sx - rx * 0.3, sy - ry * 0.45, rx * 0.42, ry * 0.32, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(90,140,60,.55)";
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- 芦苇 ---------- */
function reeds(ctx, x, y, rnd) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  const n = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const dx = (i - n / 2) * 3.4;
    const hgt = 9 + rnd() * 8;
    ctx.beginPath();
    ctx.moveTo(dx, 0);
    ctx.quadraticCurveTo(dx + 2, -hgt * 0.6, dx + 4 + rnd() * 2, -hgt);
    ctx.strokeStyle = i % 2 ? "#7a9a4a" : "#5f8440";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // 穗
    ctx.beginPath();
    ctx.ellipse(dx + 4.4, -hgt - 1.5, 1.5, 3.4, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = "#a8823e";
    ctx.fill();
  }
  ctx.restore();
}

/* ---------- 木栅栏外框 ---------- */
function drawFence(ctx, W, H) {
  // 外框深色描边（画面最外圈）
  ctx.strokeStyle = "#4a3118";
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, W - 10, H - 10);
  ctx.strokeStyle = "#754e22";
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  // 四角铆钉装饰
  for (const [cx, cy] of [[11, 11], [W - 11, 11], [11, H - 11], [W - 11, H - 11]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = "#d8b24c";
    ctx.fill();
    ctx.strokeStyle = "#6a4a10";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // 河道开口处栅栏断开遮罩（让河贯穿画面边框的视觉被弱化）
  // —— 实际上河在画面内部，不与外框相交，无需处理
}

function p2(x, y) { return [x, y]; }
