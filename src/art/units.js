/**
 * src/art/units.js — 兵种精灵工厂（卡通维京人完整造型）
 * ------------------------------------------------------------------
 * 覆盖 9 个常规兵种 + 2 个 BOSS 的全套动画帧：
 *   方向 3 种：down（面向镜头）/ side（侧面，朝右；朝左运行时翻转）/ up（背面）
 *   姿态 3 种：walk0 / walk1（行走两相摆动）/ attack（挥击蓄力）
 * 每帧烘焙进离屏画布缓存（含脚下柔影），运行时零成本 drawImage。
 *
 * 造型规则（红线）：所有身体部件由贝塞尔/胶囊/渐变构成完整造型，
 * 有描边、固有色、暗部、高光四层，绝不出现纯几何拼接感。
 * 外观参数全部来自 config/game.config.js 的 unitStyle。
 */

import { Painter, makeCanvas, shade, mixHex } from "./sprites.js";

/* ============================================================
 * 帧缓存：Map<"type:dir:pose", HTMLCanvasElement>
 * ============================================================ */
const cache = new Map();

const DIRS = ["down", "side", "up"];
const POSES = ["walk0", "walk1", "attack"];

/** 逻辑帧画布尺寸（随单位缩放），锚点 = 底部中心（脚底） */
function cellSize(scale) {
  return { w: Math.ceil(72 * scale), h: Math.ceil(92 * scale) };
}

/**
 * 取某一帧的离屏画布（懒构建 + 缓存）。
 * @param {string} type 兵种 id（对应 unitStyle 键）
 * @param {"down"|"side"|"up"} dir 朝向
 * @param {"walk0"|"walk1"|"attack"} pose 姿态
 */
export function unitFrame(type, dir, pose) {
  const key = type + ":" + dir + ":" + pose;
  let cv = cache.get(key);
  if (!cv) {
    cv = buildFrame(type, dir, pose);
    cache.set(key, cv);
  }
  return cv;
}

function buildFrame(type, dir, pose) {
  const style = (window.GAME_CONFIG.unitStyle)[type] || {};
  const s = style.scale || 1;
  const { w, h } = cellSize(s);
  const cv = makeCanvas(w, h);
  const ctx = cv.getContext("2d");
  const p = new Painter(ctx, { x: w / 2, y: h - 6 * s, scale: s });

  // 脚下柔影（烘焙进帧，运行时不用再画）
  const shR = (style.boss ? 20 : 13) * (type === "giant" ? 1.4 : 1);
  p.groundShadow(0, 0, shR, shR * 0.38, 0.3);

  // 预备：身体整体上下起伏（行走弹跳）
  const bob = pose === "walk0" ? -1.1 : pose === "walk1" ? 0.2 : -0.4;

  p.begin();
  ctx.translate(0, bob);
  drawBody(ctx, p, style, dir, pose, type);
  p.done();
  return cv;
}

/* ============================================================
 * 身体组装：按 dir/pose 驱动各部件
 * ============================================================ */
function drawBody(ctx, p, style, dir, pose, type) {
  const atk = pose === "attack";
  const swing = pose === "walk0" ? 1 : pose === "walk1" ? -1 : 0;

  // —— 关键坐标（根部 = 脚底中点，向上为负）——
  const hipY = -13;
  const torsoY = -22;          // 躯干中心
  const headY = -37;
  const headR = style.boss && type === "boss_giant" ? 13 : 10;

  // 腿部摆动幅度（侧面沿 x 摆，正面/背面交替抬脚）
  const legSpread = dir === "side" ? 4.2 : 2.4;
  const legA = swing * legSpread;
  const legB = -swing * legSpread;
  const liftA = dir !== "side" ? Math.max(0, swing) * 2.2 : 0;
  const liftB = dir !== "side" ? Math.max(0, -swing) * 2.2 : 0;

  // 躯干前倾（攻击蓄力）
  const lean = atk ? (dir === "side" ? 2 : 0) : 0;

  /* ---------- 远侧手臂（up/down 在身体后方）---------- */
  const armBack = { x: dir === "side" ? -8 : -10, y: -28 };
  drawArm(p, style, armBack.x, armBack.y, hipY + 2, swing, -1, dir, "back", atk);

  /* ---------- 双腿 ---------- */
  const pants = shade(style.cloth, -0.45);
  const boot = "#5a3a22";
  // 后腿
  drawLeg(p, -4 + legB * 0.6, hipY, -6.5 + legB, -liftB, pants, boot, dir);
  // 前腿
  drawLeg(p, 4 + legA * 0.6, hipY, 6.5 + legA, -liftA, pants, boot, dir);

  /* ---------- 披风（BOSS 专属，画在躯干后面）---------- */
  if (type === "boss_king") drawCape(p, torsoY, swing, style.trim);

  /* ---------- 躯干（含腰带/毛边/护甲）---------- */
  drawTorso(p, style, torsoY, lean, type);

  /* ---------- 头部 ---------- */
  drawHead(p, style, headY, headR, dir, type, atk);

  /* ---------- 近侧手臂 + 武器 ---------- */
  const armFront = { x: dir === "side" ? 8 : 10, y: -27 };
  drawWeaponArm(p, style, armFront.x, armFront.y, dir, pose, type, headY, headR);
}

/* ---------- 腿：裤管胶囊 + 皮靴 ---------- */
function drawLeg(p, hx, hy, fx, lift, pants, boot, dir) {
  const fy = lift;
  p.capsule(hx, hy, fx, fy - 2.5, 3.4, pants, { strokeW: 1.8 });
  // 靴子（圆润鞋头）
  p.begin();
  p.ctx.beginPath();
  p.ctx.ellipse(fx + (dir === "side" ? 1.4 : 0), fy - 1.2, 4.2, 2.9, 0, 0, Math.PI * 2);
  const g = p.ctx.createLinearGradient(fx - 4, fy - 4, fx + 4, fy + 2);
  g.addColorStop(0, shade(boot, 0.25));
  g.addColorStop(1, shade(boot, -0.3));
  p.ctx.fillStyle = g;
  p.ctx.fill();
  p.ink(1.6);
  p.ctx.stroke();
  p.done();
}

/* ---------- 手臂：肤色/袖子胶囊 + 拳头 ---------- */
function drawArm(p, style, sx, sy, sy2, swing, side, dir, which, atk) {
  const skin = style.skin || "#f2c39a";
  // 攻击蓄力时手臂后摆上举
  const dx = atk ? -side * 3 : swing * side * (dir === "side" ? 3 : 1.5);
  const dy = atk ? -4 : 0;
  const sleeve = shade(style.cloth, -0.18);
  p.capsule(sx, sy, sx + dx, sy + 9 + dy, 3.1, sleeve, { strokeW: 1.8 });
  p.egg(sx + dx, sy + 11 + dy, 2.9, 2.9, skin, { strokeW: 1.6 });
}

/* ---------- 躯干：袍身 + 束腰 + 毛边 + 护甲 ---------- */
function drawTorso(p, style, ty, lean, type) {
  const cloth = style.cloth;
  const trim = style.trim;

  // 主体：钟形轮廓（上窄下宽，曲线收腰）
  p.blob([
    { x: -8.5, y: ty - 9.5 },
    { x: -11.5, y: ty - 1, cx: -12.5, cy: ty - 5.5 },
    { x: -10.5, y: ty + 8.5, cx: -12.8, cy: ty + 5 },
    { x: 10.5, y: ty + 8.5, cx: 0, cy: ty + 11 },
    { x: 11.5, y: ty - 1, cx: 12.8, cy: ty + 5 },
    { x: 8.5, y: ty - 9.5, cx: 12.5, cy: ty - 5.5 },
    { x: 0, y: ty - 11.5, cx: 4.5, cy: ty - 11.2 },
  ], cloth, { strokeW: 2.2 });

  // 毛皮围领（顶部）
  p.blob([
    { x: -9.5, y: ty - 7.5 },
    { x: -7, y: ty - 10.5, cx: -9, cy: ty - 10 },
    { x: 7, y: ty - 10.5, cx: 0, cy: ty - 12 },
    { x: 9.5, y: ty - 7.5, cx: 9, cy: ty - 10 },
    { x: 5, y: ty - 4.5, cx: 7, cy: ty - 5.5 },
    { x: 0, y: ty - 3.2, cx: 2.5, cy: ty - 4.2 },
    { x: -5, y: ty - 4.5, cx: -2.5, cy: ty - 4.2 },
  ], shade(trim, 0.12), { strokeW: 1.8, dark: shade(trim, -0.35) });
  // 毛皮绒点
  const rp = [[-7, ty - 8.2], [-3, ty - 9.2], [1.5, ty - 9], [5.5, ty - 8], [3, ty - 5.2], [-2.5, ty - 5.8]];
  p.ctx.fillStyle = shade(trim, 0.45);
  for (const [rx, ry] of rp) {
    p.ctx.beginPath();
    p.ctx.arc(rx, ry, 1.05, 0, Math.PI * 2);
    p.ctx.fill();
  }

  // 束腰带 + 金属扣
  p.band(0, ty + 5.5, 21, 3.6, shade(style.trim, -0.4), { bow: 0.7, strokeW: 1.5 });
  p.rivet(0, ty + 5.5, 2.4, "#e2c473");

  // 护甲肩片（warrior/hammer/boss 才有金属肩甲）
  if (type === "warrior" || type === "hammer" || type === "boss_king" || type === "boss_giant") {
    const metal = type === "boss_giant" ? "#5a5468" : "#b8c0cc";
    for (const sgn of [-1, 1]) {
      p.blob([
        { x: sgn * 6, y: ty - 9.8 },
        { x: sgn * 12.2, y: ty - 5.5, cx: sgn * 11.5, cy: ty - 9.5 },
        { x: sgn * 10.5, y: ty - 1.5, cx: sgn * 13, cy: ty - 3.5 },
        { x: sgn * 6.5, y: ty - 3.2, cx: sgn * 9, cy: ty - 1.8 },
      ], metal, { strokeW: 1.8 });
      p.shine(sgn * 9.2, ty - 6.2, 2.6, 2, "rgba(255,255,255,.5)");
    }
  }
}

/* ---------- 头部：脸/发/胡/盔 按方向切换 ---------- */
function drawHead(p, style, hy, hr, dir, type, atk) {
  const skin = style.skin || "#f2c39a";
  const hair = style.hair || "#7a4a22";

  // 脑袋（略蛋形，上宽下窄）
  p.egg(0, hy, hr, hr * 1.06, skin, { strokeW: 2.2 });

  // —— 面部特征 ——
  if (dir === "down") {
    drawFaceFront(p, style, hy, hr, type, atk);
  } else if (dir === "side") {
    drawFaceSide(p, style, hy, hr, type, atk);
  } else {
    // 背面：后脑头发覆盖
    p.blob([
      { x: -hr * 0.92, y: hy - hr * 0.15 },
      { x: 0, y: hy + hr * 0.5, cx: -hr * 0.7, cy: hy + hr * 0.75 },
      { x: hr * 0.92, y: hy - hr * 0.15, cx: hr * 0.7, cy: hy + hr * 0.75 },
      { x: 0, y: hy - hr * 1.02, cx: hr * 0.5, cy: hy - hr * 0.9 },
    ], hair, { strokeW: 1.8, dark: shade(hair, -0.3) });
    if (type === "boss_giant") {
      // 末日巨人背面的背脊骨刺
      p.blob([
        { x: -2.4, y: hy + hr * 0.1 },
        { x: 0, y: hy + hr * 0.62, cx: -2.2, cy: hy + hr * 0.4 },
        { x: 2.4, y: hy + hr * 0.1, cx: 2.2, cy: hy + hr * 0.4 },
      ], shade(style.glow || "#ff5a3c", -0.1), { strokeW: 1.4 });
    }
  }

  // 胡子（侧面/正面可见，长垂胡）
  if (style.beard && dir !== "up") {
    drawBeard(p, hy, hr, style.hair, dir);
  }

  // 头盔 / 帽子
  drawHelm(p, style, hy, hr, dir, type);
}

/** 正脸：双眼 + 鼻 + 嘴 + 腮红 */
function drawFaceFront(p, style, hy, hr, type, atk) {
  const c = p.ctx;
  const eyeY = hy + hr * 0.08;
  const ex = hr * 0.42;
  // 战吼表情（攻击）：眉毛压低、嘴张大
  const angry = atk;
  for (const sgn of [-1, 1]) {
    // 眼白 + 瞳孔
    p.egg(sgn * ex, eyeY, 2.6, angry ? 2.1 : 2.7, "#ffffff", { strokeW: 1.3, dark: "#d8cfc0" });
    c.beginPath();
    c.arc(sgn * ex + (angry ? sgn * 0.5 : 0), eyeY + 0.3, 1.25, 0, Math.PI * 2);
    c.fillStyle = "#2e1c10";
    c.fill();
    c.beginPath();
    c.arc(sgn * ex + sgn * 0.1, eyeY - 0.4, 0.45, 0, Math.PI * 2);
    c.fillStyle = "#ffffff";
    c.fill();
    // 眉毛
    c.beginPath();
    c.moveTo(sgn * (ex - 2.6), eyeY - (angry ? 4.4 : 4.8) + (angry ? sgn === 1 ? 1.2 : -0.6 : 0));
    c.lineTo(sgn * (ex + 2.6), eyeY - (angry ? 3.4 : 4.8) + (angry ? sgn === 1 ? -0.6 : 1.2 : 0));
    p.ink(1.7, "#3a2414");
    c.stroke();
  }
  // 鼻头（小圆凸）
  p.egg(0, eyeY + 2.4, 1.7, 1.4, shade(style.skin, -0.08), { strokeW: 1.2 });
  // 嘴
  c.beginPath();
  if (angry) {
    c.ellipse(0, eyeY + 5.4, 2.4, 1.9, 0, 0, Math.PI * 2);
    c.fillStyle = "#7a2a20";
    c.fill();
    p.ink(1.3);
    c.stroke();
    // 咬牙白齿
    c.beginPath();
    c.roundRect(-1.7, eyeY + 4.4, 3.4, 1.2, 0.5);
    c.fillStyle = "#ffffff";
    c.fill();
  } else {
    c.moveTo(-2.2, eyeY + 4.8);
    c.quadraticCurveTo(0, eyeY + 6.3, 2.2, eyeY + 4.8);
    p.ink(1.4);
    c.stroke();
  }
  // 腮红
  c.fillStyle = "rgba(240,130,110,.28)";
  for (const sgn of [-1, 1]) {
    c.beginPath();
    c.ellipse(sgn * hr * 0.68, eyeY + 2.8, 2.1, 1.4, 0, 0, Math.PI * 2);
    c.fill();
  }
  // BOSS glow：末日巨人的橙红瞳孔
  if (style.boss && style.glow) {
    c.fillStyle = style.glow;
    for (const sgn of [-1, 1]) {
      c.beginPath();
      c.arc(sgn * ex, eyeY + 0.3, 1.35, 0, Math.PI * 2);
      c.fill();
    }
  }
}

/** 侧脸：单眼 + 鼻梁凸起 */
function drawFaceSide(p, style, hy, hr, type, atk) {
  const c = p.ctx;
  const eyeX = hr * 0.45;
  const eyeY = hy + hr * 0.05;
  p.egg(eyeX, eyeY, 2.5, 2.6, "#ffffff", { strokeW: 1.3, dark: "#d8cfc0" });
  c.beginPath();
  c.arc(eyeX + 0.7, eyeY + 0.3, 1.2, 0, Math.PI * 2);
  c.fillStyle = style.boss && style.glow ? style.glow : "#2e1c10";
  c.fill();
  // 鼻梁
  c.beginPath();
  c.moveTo(eyeX + 1.8, eyeY - 0.6);
  c.quadraticCurveTo(hr * 0.88, eyeY + 1.6, hr * 0.62, eyeY + 3.2);
  p.ink(1.4);
  c.stroke();
  // 嘴
  c.beginPath();
  if (atk) {
    c.moveTo(hr * 0.42, eyeY + 5.6);
    c.quadraticCurveTo(hr * 0.6, eyeY + 7.4, hr * 0.2, eyeY + 6.6);
    c.closePath();
    c.fillStyle = "#7a2a20";
    c.fill();
  } else {
    c.moveTo(hr * 0.22, eyeY + 5.2);
    c.quadraticCurveTo(hr * 0.5, eyeY + 6.4, hr * 0.68, eyeY + 5);
    p.ink(1.3);
    c.stroke();
  }
  // 眉毛
  c.beginPath();
  c.moveTo(eyeX - 2.4, eyeY - (atk ? 3.6 : 4.6));
  c.lineTo(eyeX + 2.6, eyeY - (atk ? 3 : 4.6));
  p.ink(1.7, "#3a2414");
  c.stroke();
}

/** 大胡子：分绺垂胡 */
function drawBeard(p, hy, hr, hairColor, dir) {
  const c = p.ctx;
  const by = hy + hr * 0.42;
  const col = dir === "side" ? hairColor : hairColor;
  p.blob([
    { x: -hr * 0.72, y: by - 2 },
    { x: -hr * 0.5, y: by + hr * 0.85, cx: -hr * 0.85, cy: by + hr * 0.35 },
    { x: -hr * 0.18, y: by + hr * 0.62, cx: -hr * 0.32, cy: by + hr * 0.95 },
    { x: 0, y: by + hr * 1.02, cx: -hr * 0.08, cy: by + hr * 0.78 },
    { x: hr * 0.18, y: by + hr * 0.62, cx: hr * 0.08, cy: by + hr * 0.78 },
    { x: hr * 0.5, y: by + hr * 0.85, cx: hr * 0.32, cy: by + hr * 0.95 },
    { x: hr * 0.72, y: by - 2, cx: hr * 0.85, cy: by + hr * 0.35 },
  ], col, { strokeW: 1.7, dark: shade(col, -0.35) });
  // 胡绺高光
  c.strokeStyle = shade(col, 0.3);
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(-hr * 0.3, by + 1);
  c.quadraticCurveTo(-hr * 0.34, by + hr * 0.5, -hr * 0.2, by + hr * 0.8);
  c.moveTo(hr * 0.3, by + 1);
  c.quadraticCurveTo(hr * 0.34, by + hr * 0.5, hr * 0.2, by + hr * 0.8);
  c.stroke();
}

/** 头盔：按 style.helm / style.hood 分支绘制 */
function drawHelm(p, style, hy, hr, dir, type) {
  const c = p.ctx;
  const metal = type === "boss_giant" ? "#4a4458" : type === "boss_king" ? "#c8a23c" : "#aeb8c4";

  // 兜帽（archer/bomb）：包裹头部只露脸
  if (style.hood) {
    p.blob([
      { x: -hr * 1.12, y: hy + hr * 0.42 },
      { x: -hr * 0.72, y: hy - hr * 1.18, cx: -hr * 1.15, cy: hy - hr * 0.6 },
      { x: hr * 0.72, y: hy - hr * 1.18, cx: 0, cy: hy - hr * 1.42 },
      { x: hr * 1.12, y: hy + hr * 0.42, cx: hr * 1.15, cy: hy - hr * 0.6 },
      { x: hr * 0.66, y: hy + hr * 0.05, cx: hr * 0.95, cy: hy + hr * 0.25 },
      { x: 0, y: hy - hr * 0.55, cx: hr * 0.3, cy: hy - hr * 0.1 },
      { x: -hr * 0.66, y: hy + hr * 0.05, cx: -hr * 0.3, cy: hy - hr * 0.1 },
    ], style.hood, { strokeW: 2, dark: shade(style.hood, -0.35) });
    // 帽尖坠饰
    p.rivet(0, hy - hr * 1.18, 1.6, style.trim);
    return;
  }

  const helm = style.helm;

  if (helm === "horns" || helm === "great" || helm === "darkhorn") {
    // 金属半盔
    p.blob([
      { x: -hr * 1.05, y: hy + 1 },
      { x: -hr * 0.82, y: hy - hr * 0.98, cx: -hr * 1.1, cy: hy - hr * 0.5 },
      { x: hr * 0.82, y: hy - hr * 0.98, cx: 0, cy: hy - hr * 1.25 },
      { x: hr * 1.05, y: hy + 1, cx: hr * 1.1, cy: hy - hr * 0.5 },
      { x: 0, y: hy - hr * 0.28, cx: hr * 0.55, cy: hy + hr * 0.05 },
    ], metal, { strokeW: 2.2, dark: shade(metal, -0.4) });
    // 盔沿
    p.band(0, hy + 1, hr * 2.15, 2.8, shade(metal, -0.3), { bow: 0.5, strokeW: 1.4 });
    p.shine(-hr * 0.42, hy - hr * 0.55, hr * 0.5, hr * 0.32);
    // 铆钉
    p.rivet(-hr * 0.72, hy - hr * 0.2, 1.3);
    p.rivet(hr * 0.72, hy - hr * 0.2, 1.3);
    // 牛角（darkhorn 更粗更长带红纹）
    if (helm === "darkhorn") {
      p.horn(-hr * 0.85, hy - hr * 0.35, hr * 1.75, -1, 8.5);
      p.horn(hr * 0.85, hy - hr * 0.35, hr * 1.75, 1, 8.5);
      // 角上血纹
      c.strokeStyle = style.glow || "#ff5a3c";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-hr * 1.05, hy - hr * 0.8);
      c.quadraticCurveTo(-hr * 1.45, hy - hr * 1.1, -hr * 1.6, hy - hr * 1.6);
      c.moveTo(hr * 1.05, hy - hr * 0.8);
      c.quadraticCurveTo(hr * 1.45, hy - hr * 1.1, hr * 1.6, hy - hr * 1.6);
      c.stroke();
    } else if (helm === "great") {
      p.horn(-hr * 0.85, hy - hr * 0.3, hr * 1.15, -1, 6.5);
      p.horn(hr * 0.85, hy - hr * 0.3, hr * 1.15, 1, 6.5);
    } else {
      p.horn(-hr * 0.8, hy - hr * 0.35, hr * 1.3, -1, 7);
      p.horn(hr * 0.8, hy - hr * 0.35, hr * 1.3, 1, 7);
    }
    // 侧面时鼻梁护片
    if (dir === "side") {
      p.band(hr * 0.4, hy - hr * 0.1, hr * 0.34, hr * 0.85, shade(metal, -0.15), { bow: 0.2, strokeW: 1.2 });
    }
  } else if (helm === "band") {
    // 皮额带 + 侧翼小辫
    p.band(0, hy - hr * 0.42, hr * 2.16, 3.4, "#7a4a2a", { bow: 0.6, strokeW: 1.6 });
    p.rivet(-hr * 0.55, hy - hr * 0.42, 1.2, "#c8a86a");
    p.rivet(hr * 0.55, hy - hr * 0.42, 1.2, "#c8a86a");
  } else if (helm === "cap") {
    // 软布帽 + 帽檐
    p.blob([
      { x: -hr * 1.02, y: hy - hr * 0.35 },
      { x: -hr * 0.7, y: hy - hr * 1.15, cx: -hr * 1.05, cy: hy - hr * 0.75 },
      { x: hr * 0.7, y: hy - hr * 1.15, cx: 0, cy: hy - hr * 1.4 },
      { x: hr * 1.02, y: hy - hr * 0.35, cx: hr * 1.05, cy: hy - hr * 0.75 },
    ], style.cloth, { strokeW: 2, dark: shade(style.cloth, -0.4) });
    // 帽檐（侧面更明显）
    p.egg(dir === "side" ? hr * 0.7 : 0, hy - hr * 0.38, hr * 0.85, hr * 0.24, shade(style.cloth, -0.25), { strokeW: 1.6 });
    p.rivet(0, hy - hr * 1.1, 1.4, style.trim);
  } else if (helm === "wizard") {
    // 法师尖顶帽（弯折帽尖 + 星纹帽身 + 宽檐）
    p.blob([
      { x: -hr * 1.28, y: hy - hr * 0.42 },
      { x: 0, y: hy - hr * 0.52, cx: -hr * 0.6, cy: hy - hr * 0.62 },
      { x: hr * 1.28, y: hy - hr * 0.42, cx: hr * 0.6, cy: hy - hr * 0.62 },
    ], shade(style.cloth, -0.25), { strokeW: 1.8 });
    // 帽身（斜尖）
    p.blob([
      { x: -hr * 0.95, y: hy - hr * 0.45 },
      { x: -hr * 0.28, y: hy - hr * 1.75, cx: -hr * 1.05, cy: hy - hr * 1.05 },
      { x: hr * 0.32, y: hy - hr * 1.35, cx: hr * 0.05, cy: hy - hr * 1.65 },
      { x: hr * 0.95, y: hy - hr * 0.45, cx: hr * 0.9, cy: hy - hr * 0.95 },
    ], style.cloth, { strokeW: 2, dark: shade(style.cloth, -0.38) });
    // 星星装饰
    p.star(-hr * 0.25, hy - hr * 0.95, hr * 0.18, style.trim, 0.4);
    p.star(hr * 0.3, hy - hr * 0.62, hr * 0.13, style.trim, -0.3);
    // 帽尖小球
    p.egg(hr * 0.34, hy - hr * 1.42, hr * 0.14, hr * 0.14, style.trim, { strokeW: 1.2 });
  } else if (helm === "crown") {
    // 领主金冠 + 飘扬白发
    p.crown(0, hy - hr * 0.5, hr * 1.9, hr * 1.05);
    // 侧后长发
    if (dir !== "up") {
      p.blob([
        { x: -hr * 0.95, y: hy - hr * 0.2 },
        { x: -hr * 0.75, y: hy + hr * 1.05, cx: -hr * 1.05, cy: hy + hr * 0.4 },
        { x: -hr * 0.35, y: hy + hr * 0.85, cx: -hr * 0.62, cy: hy + hr * 0.95 },
      ], style.hair, { strokeW: 1.6, dark: shade(style.hair, -0.3) });
    }
  } else if (helm === "none") {
    // 光头/散发：蓬松发顶
    p.blob([
      { x: -hr * 1.0, y: hy - hr * 0.18 },
      { x: -hr * 0.62, y: hy - hr * 1.12, cx: -hr * 1.0, cy: hy - hr * 0.68 },
      { x: 0, y: hy - hr * 1.28, cx: -hr * 0.3, cy: hy - hr * 1.22 },
      { x: hr * 0.62, y: hy - hr * 1.12, cx: hr * 0.3, cy: hy - hr * 1.22 },
      { x: hr * 1.0, y: hy - hr * 0.18, cx: hr * 1.0, cy: hy - hr * 0.68 },
    ], style.hair, { strokeW: 2, dark: shade(style.hair, -0.35) });
    // 发丝
    c.strokeStyle = shade(style.hair, 0.28);
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-hr * 0.45, hy - hr * 0.75);
    c.quadraticCurveTo(-hr * 0.4, hy - hr * 1.0, -hr * 0.2, hy - hr * 1.1);
    c.moveTo(hr * 0.3, hy - hr * 0.8);
    c.quadraticCurveTo(hr * 0.35, hy - hr * 1.02, hr * 0.5, hy - hr * 1.05);
    c.stroke();
  }
}

/* ---------- 披风（boss_king）---------- */
function drawCape(p, ty, swing, trim) {
  const red = "#8a2432";
  const pts = [
    { x: -9, y: ty - 8.5 },
    { x: -13.5 - swing * 1.5, y: ty + 2, cx: -14.5, cy: ty - 3.5 },
    { x: -11 - swing * 2.5, y: ty + 13, cx: -14.8 - swing, cy: ty + 8 },
    { x: -4 - swing, y: ty + 10.5, cx: -8 - swing, cy: ty + 13.5 },
    { x: -2, y: ty - 4, cx: -6.5, cy: ty + 4 },
  ];
  p.blob(pts, red, { strokeW: 2, dark: shade(red, -0.4) });
  // 披风内衬金边
  p.ctx.strokeStyle = trim;
  p.ctx.lineWidth = 1.2;
  p.ctx.beginPath();
  p.ctx.moveTo(-12.2 - swing * 1.5, ty + 2);
  p.ctx.quadraticCurveTo(-12.6 - swing * 2.2, ty + 8, -10.2 - swing * 2.2, ty + 11.6);
  p.ctx.stroke();
  // 肩扣
  p.rivet(-7.5, ty - 7.6, 1.8, "#ffd257");
}

/* ============================================================
 * 武器手臂：各兵种专属武器 + 攻击蓄力姿态
 * ============================================================ */
function drawWeaponArm(p, style, sx, sy, dir, pose, type, headY, headR) {
  const atk = pose === "attack";
  const skin = style.skin || "#f2c39a";
  const c = p.ctx;
  const side = dir === "side" ? 1 : 1;

  // 手臂姿态：攻击时上举后摆，平时自然下垂微摆
  const raiseY = atk ? -7 : 0;
  const handX = sx + (atk ? 3.5 : 2.5);
  const handY = sy + 9 + raiseY;

  // 袖 + 拳
  p.capsule(sx, sy, handX, handY, 3.1, shade(style.cloth, -0.18), { strokeW: 1.8 });
  p.egg(handX + 0.5, handY + 1, 2.9, 2.9, skin, { strokeW: 1.6 });

  // —— 按武器类型绘制（武器锚点在拳头处）——
  const weapon = style.weapon;
  const hx = handX + 0.5, hy = handY + 1;

  switch (weapon) {
    case "sword":
      if (atk) p.sword(hx + 1, hy - 2, 26, { rot: -1.15 });
      else p.sword(hx + 1, hy, 24, { rot: dir === "side" ? -0.25 : -0.5 });
      break;

    case "greatsword":
      // 双手持巨剑（另一只手扶柄）
      p.sword(hx + 2, hy - (atk ? 5 : 0), 34, { rot: atk ? -1.35 : -0.45 });
      p.egg(hx + (atk ? -6 : 0), hy + (atk ? 3 : 8), 2.7, 2.7, skin, { strokeW: 1.5 });
      break;

    case "dualaxe":
      p.axe(hx + 0.5, hy - (atk ? 3 : 0), 17, { rot: atk ? -1.5 : -0.5, face: 1 });
      // 反手短斧
      p.axe(-sx - 0.5, sy + 9.5, 14, { rot: 0.5, face: -1 });
      break;

    case "throwaxe":
      if (atk) {
        // 投掷姿势：斧举过头顶
        p.axe(hx - 1, hy - 5, 16, { rot: -2.2, face: 1 });
      } else {
        p.axe(hx + 1, hy, 15, { rot: -0.4, face: 1 });
      }
      break;

    case "hammer":
      if (atk) p.hammer(hx + 1, hy - 4, 30, { rot: -1.3 });
      else p.hammer(hx + 1.5, hy + 1, 27, { rot: dir === "side" ? -0.35 : -0.55 });
      break;

    case "bow":
      // 弓在体前，攻击时搭箭满弦
      p.bow(hx + (dir === "side" ? 3.5 : 5), hy - (atk ? 1 : -1), 22, {
        rot: dir === "side" ? 0 : -0.15,
        arrow: atk,
      });
      break;

    case "bomb":
      if (atk) {
        // 举弹过顶准备投掷
        p.bomb(hx - 1, hy - 9, 6.5);
        p.egg(hx - 1, hy - 2, 2.8, 2.8, skin, { strokeW: 1.5 });
      } else {
        p.bomb(hx + 1.5, hy + 1.5, 5.5);
      }
      break;

    case "fists":
      // 巨人：巨大双拳（攻击时前砸）
      {
        const fr = type === "boss_giant" ? 6.2 : 4.6;
        const fx = atk ? hx + 4 : hx + 1;
        const fy = atk ? hy - 3 : hy + 1;
        p.egg(fx, fy, fr, fr * 0.92, skin, { strokeW: 2 });
        // 指节
        c.strokeStyle = shade(skin, -0.3);
        c.lineWidth = 1.2;
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.arc(fx - fr * 0.3 + i * fr * 0.34, fy - fr * 0.25, fr * 0.22, Math.PI * 1.1, Math.PI * 1.9);
          c.stroke();
        }
        p.shine(fx - fr * 0.3, fy - fr * 0.3, fr * 0.5, fr * 0.4);
      }
      break;

    case "staff":
      p.staff(hx + 1, hy - (atk ? 4 : 0), 30, { rot: atk ? -0.9 : -0.3, gem: style.glow || "#ff7a3c" });
      break;

    default:
      // 无武器：只有拳头
      break;
  }

  // —— 盾牌（warrior 反手）——
  if (style.shield) {
    p.shield(-sx - 4, sy + 5.5, 8.5, "#8a5a2c", { rot: -0.15, trim: style.trim });
  }
}

/* ============================================================
 * 冻结外壳 / 狂暴辉光（状态叠加，运行时按需叠加绘制）
 * ============================================================ */

/**
 * 给单位叠加冰冻外壳：半透明冰蓝色包体 + 冰晶。
 * @param {CanvasRenderingContext2D} ctx 目标上下文（已平移到单位脚底）
 * @param {number} s 单位 scale
 */
export function drawFrozenShell(ctx, s) {
  ctx.save();
  ctx.scale(s, s);
  // 包体冰壳
  const g = ctx.createLinearGradient(0, -50, 0, 0);
  g.addColorStop(0, "rgba(190,235,255,.72)");
  g.addColorStop(0.6, "rgba(150,205,245,.55)");
  g.addColorStop(1, "rgba(120,175,225,.4)");
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(-16, -30, -8, -44);
  ctx.quadraticCurveTo(0, -52, 8, -44);
  ctx.quadraticCurveTo(16, -30, 14, 0);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(220,245,255,.85)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 冰晶纹
  ctx.strokeStyle = "rgba(255,255,255,.7)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-6, -8); ctx.lineTo(-2, -22); ctx.lineTo(3, -34);
  ctx.moveTo(6, -6); ctx.lineTo(8, -18);
  ctx.stroke();
  ctx.restore();
}

/**
 * 给单位叠加狂暴红色辉光（呼吸脉动由调用方传 alpha）。
 */
export function drawBerserkGlow(ctx, s, alpha) {
  ctx.save();
  ctx.scale(s, s);
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(0, -24, 4, 0, -24, 26);
  g.addColorStop(0, "rgba(255,90,60,.34)");
  g.addColorStop(1, "rgba(255,90,60,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -24, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ============================================================
 * 便捷绘制接口（供 troops.js / battle.js 使用）
 * ============================================================ */

/**
 * 在战场坐标 (x, y)（脚底）绘制单位帧。
 * dir 传 "left" 时自动水平翻转 side 帧。
 */
export function drawUnit(ctx, type, dir, pose, x, y) {
  const d = dir === "left" ? "side" : dir;
  const frame = unitFrame(type, d, pose);
  const flip = dir === "left";
  const s = (window.GAME_CONFIG.unitStyle[type] || {}).scale || 1;
  const { w, h } = cellSize(s);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(frame, -w / 2, -h);
  ctx.restore();
}
