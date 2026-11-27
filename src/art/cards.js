/**
 * src/art/cards.js — 卡牌美术（卡面图标生成器）
 * ------------------------------------------------------------------
 * 为 14 张常规卡 + 2 张 BOSS 卡生成完整卡面图标（离屏烘焙缓存）：
 *   - 部队卡：迷你单位立绘（复用 units.js 全套造型）+ 阵营色氛围背景
 *   - 法术卡：手绘法术图腾（火球/箭雨/冰花/闪电/狂暴/雷锤）
 * 输出 dataURL 供 DOM 卡牌使用，也输出 canvas 供战场拖影使用。
 */

import { Painter, makeCanvas, shade, mixHex } from "./sprites.js";
import { unitFrame } from "./units.js";

const cache = new Map();

/** 卡面图标尺寸（逻辑像素） */
export const CARD_ICON_W = 96;
export const CARD_ICON_H = 118;

/**
 * 取卡面图标画布（懒构建缓存）。
 * @param {string} id 卡牌 id（config/game.config.js cards 键）
 * @returns {HTMLCanvasElement}
 */
export function cardIcon(id) {
  let cv = cache.get(id);
  if (!cv) {
    cv = buildIcon(id);
    cache.set(id, cv);
  }
  return cv;
}

/** 取 dataURL（DOM 卡面 <img>/background 用，构建后自动缓存） */
export function cardIconURL(id) {
  return cardIcon(id).toDataURL("image/png");
}

/* ============================================================
 * 构建卡面
 * ============================================================ */
function buildIcon(id) {
  const W = CARD_ICON_W, H = CARD_ICON_H;
  const cv = makeCanvas(W, H);
  const ctx = cv.getContext("2d");
  const cfg = (window.GAME_CONFIG.cards || {})[id] || {};
  const style = (window.GAME_CONFIG.unitStyle || {})[id];

  // —— 背景：按卡牌主色渐变 + 放射光 ——
  const base = spellTheme(id) || (style ? style.cloth : "#5b7fae");
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(base, 0.32));
  g.addColorStop(0.55, base);
  g.addColorStop(1, shade(base, -0.42));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 放射光（左上角光源感）
  const rg = ctx.createRadialGradient(W * 0.32, H * 0.3, 4, W * 0.32, H * 0.3, W * 0.85);
  rg.addColorStop(0, "rgba(255,255,240,.32)");
  rg.addColorStop(1, "rgba(255,255,240,0)");
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  // 底部暗角
  const vg = ctx.createLinearGradient(0, H * 0.55, 0, H);
  vg.addColorStop(0, "rgba(10,10,20,0)");
  vg.addColorStop(1, "rgba(10,10,20,.42)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // —— BOSS 卡：暗紫边 + 红色氛围光 ——
  if (cfg.boss) {
    ctx.fillStyle = "rgba(120,20,20,.18)";
    ctx.fillRect(0, 0, W, H);
    const bg = ctx.createRadialGradient(W / 2, H * 0.4, 6, W / 2, H * 0.4, W * 0.8);
    bg.addColorStop(0, "rgba(255,70,40,.30)");
    bg.addColorStop(1, "rgba(120,10,10,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }

  // —— 主体 ——
  if (cfg.type === "spell") {
    drawSpellGlyph(ctx, cfg.spell, id, W, H);
  } else {
    drawTroopPortrait(ctx, id, W, H);
  }

  // —— 内框描边（金属质感细框）——
  ctx.strokeStyle = "rgba(255,235,180,.5)";
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, W - 6, H - 6);
  ctx.strokeStyle = "rgba(40,20,5,.55)";
  ctx.lineWidth = 1;
  ctx.strokeRect(5.5, 5.5, W - 11, H - 11);

  return cv;
}

/* ---------- 部队卡立绘 ---------- */
function drawTroopPortrait(ctx, id, W, H) {
  // 取单位正面站立帧放大绘制
  const frame = unitFrame(id, "down", "walk0");
  const style = (window.GAME_CONFIG.unitStyle[id] || {});
  const s = style.scale || 1;
  // 目标高度约占卡面 72%
  const targetH = H * 0.74;
  const k = targetH / (92 * s);
  const w = 72 * s * k;
  const h = targetH;
  const cx = W / 2, cy = H * 0.56;
  // 底座光圈
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.55);
  g.addColorStop(0, "rgba(255,240,200,.4)");
  g.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.5, w * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(frame, cx - w / 2, cy - h + 6 * s * k, w, h);
}

/* ---------- 法术卡图腾 ---------- */
function drawSpellGlyph(ctx, spell, id, W, H) {
  const p = new Painter(ctx);
  const cx = W / 2, cy = H * 0.52;

  switch (spell) {
    case "fireball": {
      // 炽热火球 + 拖尾焰星
      const g = ctx.createRadialGradient(cx - 4, cy - 6, 3, cx, cy, 26);
      g.addColorStop(0, "#fff6d8");
      g.addColorStop(0.35, "#ffd257");
      g.addColorStop(0.7, "#ff7a30");
      g.addColorStop(1, "rgba(200,50,30,0)");
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      // 火舌
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.4;
        const d = 22 + (i % 3) * 5;
        p.star(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 4 + (i % 2) * 2, i % 2 ? "#ffb04c" : "#ff7a30", a);
      }
      break;
    }
    case "arrows": {
      // 三支斜落箭
      for (let i = 0; i < 3; i++) {
        const ax = cx - 24 + i * 24;
        const ay = cy - 26 + i * 22;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(0.5);
        ctx.strokeStyle = "#e8dcc0";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(14, 0); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(22, 0); ctx.lineTo(12, -5); ctx.lineTo(12, 5);
        ctx.closePath();
        ctx.fillStyle = "#f2f6fa"; ctx.fill();
        ctx.strokeStyle = "#5a5a64"; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = "#e86a5a";
        ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-21, -4.5); ctx.lineTo(-14, 0); ctx.lineTo(-21, 4.5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      break;
    }
    case "freeze": {
      // 寒冰花：六瓣大雪花 + 冰珠
      p.snowflake(cx, cy, 30, "#cfeeff");
      p.snowflake(cx - 24, cy + 20, 13, "rgba(220,245,255,.85)");
      p.snowflake(cx + 26, cy - 18, 11, "rgba(220,245,255,.8)");
      ctx.beginPath(); ctx.arc(cx + 8, cy - 28, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.fill();
      break;
    }
    case "lightning": {
      // 闪电束
      ctx.beginPath();
      ctx.moveTo(cx + 12, cy - 38);
      ctx.lineTo(cx - 10, cy - 2);
      ctx.lineTo(cx + 4, cy);
      ctx.lineTo(cx - 12, cy + 38);
      ctx.lineTo(cx + 16, cy - 4);
      ctx.lineTo(cx + 2, cy - 6);
      ctx.lineTo(cx + 18, cy - 38);
      ctx.closePath();
      const g = ctx.createLinearGradient(cx, cy - 38, cx, cy + 38);
      g.addColorStop(0, "#fff8d0");
      g.addColorStop(0.5, "#ffe257");
      g.addColorStop(1, "#ffb02a");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "#8a5a10";
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();
      // 电光小叉
      ctx.strokeStyle = "rgba(255,255,220,.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 26, cy - 20); ctx.lineTo(cx - 18, cy - 12);
      ctx.moveTo(cx + 26, cy + 16); ctx.lineTo(cx + 18, cy + 24);
      ctx.stroke();
      break;
    }
    case "berserk": {
      // 狂暴图腾：红色双角面具
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
      g.addColorStop(0, "rgba(255,120,80,.55)");
      g.addColorStop(1, "rgba(200,40,20,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
      // 面具
      p.blob([
        { x: cx - 15, y: cy - 4 },
        { x: cx - 9, y: cy + 15, cx: cx - 16, cy: cy + 5 },
        { x: cx + 9, y: cy + 15, cx: 0, cy: cy + 19 },
        { x: cx + 15, y: cy - 4, cx: cx + 16, cy: cy + 5 },
        { x: cx, y: cy - 12, cx: cx + 6, cy: cy - 9 },
      ], "#8a3028", { strokeW: 2.2 });
      // 双角
      p.horn(cx - 13, cy - 6, 18, -1, 6);
      p.horn(cx + 13, cy - 6, 18, 1, 6);
      // 怒目
      ctx.fillStyle = "#ffd257";
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 1); ctx.lineTo(cx - 2, cy + 2); ctx.lineTo(cx - 10, cy + 5); ctx.closePath();
      ctx.moveTo(cx + 10, cy - 1); ctx.lineTo(cx + 2, cy + 2); ctx.lineTo(cx + 10, cy + 5); ctx.closePath();
      ctx.fill();
      break;
    }
    case "tombcrush": {
      // 雷神之锤下砸 + 冲击环
      const g = ctx.createRadialGradient(cx, cy + 12, 3, cx, cy + 12, 30);
      g.addColorStop(0, "rgba(210,240,255,.7)");
      g.addColorStop(1, "rgba(140,200,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(cx, cy + 12, 30, 16, 0, 0, Math.PI * 2); ctx.fill();
      p.hammer(cx, cy - 8, 36, { rot: Math.PI / 2 + 0.12 });
      // 冲击弧
      ctx.beginPath();
      ctx.ellipse(cx, cy + 14, 26, 10, 0, 0.15, Math.PI - 0.15);
      ctx.strokeStyle = "#e8f4ff";
      ctx.lineWidth = 3;
      ctx.stroke();
      break;
    }
    default: {
      // 兜底：问号图腾
      p.egg(cx, cy, 20, 20, "#888", {});
      break;
    }
  }

  // 法术卡通用：顶部星饰
  p.star(W - 14, 14, 5, "rgba(255,240,190,.9)", 0.4);
  p.star(14, H - 18, 4, "rgba(255,240,190,.7)", -0.6);
}

/** 法术卡主题色 */
function spellTheme(id) {
  return {
    ars: "#7a8a4a",
    fireball: "#c45828",
    berserk: "#a83a2a",
    freezer: "#4a86b8",
    lightning: "#8a7428",
    tombcrush: "#4a7a9e",
  }[id] || null;
}
