/**
 * src/art/sprites.js — 程序化卡通精灵画笔核心
 * ------------------------------------------------------------------
 * 所有游戏单位 / 建筑 / 特效 / 卡面的绘制基座。
 * 目标：完全避开「几何图形拼接」的廉价感，产出具有：
 *   - 贝塞尔曲线轮廓（圆润体积感，非直线方块）
 *   - 赛璐璐式三层着色（固有色 + 暗部 + 高光）
 *   - 统一深色描边（美式卡通勾线）
 *   - 柔和椭圆投影
 * 的完整造型角色与场景。
 *
 * 用法：new Painter(ctx, { x, y, scale }) 后调用各种画笔方法；
 *      单位/建筑模块基于本模块组装出「分层身体部件」。
 */

/* ============================================================
 * 颜色工具：hex 互转 / 明暗调整
 * ============================================================ */

/**
 * 颜色字符串 → {r,g,b}
 * 兼容四种写法：#rgb / #rrggbb / rgb(...) / rgba(...)（alpha 忽略）。
 * 解析失败兜底返回白色——绝不让 addColorStop 因非法颜色抛异常。
 */
export function hexToRgb(hex) {
  const s = String(hex).trim();
  if (s.charAt(0) === "#") {
    const h = s.slice(1);
    // 简写 #abc → #aabbcc
    if (h.length === 3) {
      return {
        r: parseInt(h.charAt(0) + h.charAt(0), 16),
        g: parseInt(h.charAt(1) + h.charAt(1), 16),
        b: parseInt(h.charAt(2) + h.charAt(2), 16),
      };
    }
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }
  // rgb(255, 200, 100) / rgba(255, 200, 100, .8)
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const p = m[1].split(",").map(parseFloat);
    return { r: p[0] || 0, g: p[1] || 0, b: p[2] || 0 };
  }
  return { r: 255, g: 255, b: 255 }; // 兜底：白色
}

/** {r,g,b} → hex */
export function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}

/**
 * 颜色明暗调整。f>0 向白靠拢（提亮），f<0 向黑靠拢（压暗）。
 * 例：shade("#c46e5a", -0.25) 得到 25% 暗部色。
 */
export function shade(hex, f) {
  const { r, g, b } = hexToRgb(hex);
  if (f >= 0) return rgbToHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f);
  const k = 1 + f;
  return rgbToHex(r * k, g * k, b * k);
}

/** 两色插值（用于渐变中间色） */
export function mixHex(h1, h2, t) {
  const a = hexToRgb(h1), b = hexToRgb(h2);
  return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
}

/** 带随机种子的伪随机（保证每帧绘制一致，不闪烁） */
export function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 创建离屏画布（DPR=1，逻辑像素绘制） */
export function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}

/* ============================================================
 * Painter：画笔上下文
 * ============================================================ */
export class Painter {
  /**
   * @param {CanvasRenderingContext2D} ctx 目标上下文
   * @param {object} [opt] { x, y, scale, flip } 原点偏移 / 缩放 / 水平翻转
   */
  constructor(ctx, opt = {}) {
    this.ctx = ctx;
    this.x = opt.x || 0;
    this.y = opt.y || 0;
    this.s = opt.scale || 1;
    this.flip = !!opt.flip;
  }

  /** 建立局部坐标系（含翻转），返回结束后用 done() 还原 */
  begin() {
    const c = this.ctx;
    c.save();
    c.translate(this.x, this.y);
    c.scale(this.flip ? -this.s : this.s, this.s);
  }

  done() {
    this.ctx.restore();
  }

  /* ---------- 描边风格 ---------- */

  /** 卡通勾线：深棕描边 + 圆角连接 */
  ink(w = 2, color = "#3a2414") {
    const c = this.ctx;
    c.strokeStyle = color;
    c.lineWidth = w;
    c.lineJoin = "round";
    c.lineCap = "round";
  }

  /* ---------- 基础着色形状（自动描边可选） ---------- */

  /**
   * 椭圆：垂直渐变固有色（上亮下暗）+ 可选描边。
   * 这是体积感的基础——禁止使用纯色 fill 的扁平圆。
   */
  egg(cx, cy, rx, ry, base, opt = {}) {
    const c = this.ctx;
    const dark = opt.dark || shade(base, -0.3);
    const light = opt.light || shade(base, 0.25);
    const g = c.createRadialGradient(
      cx - rx * 0.35, cy - ry * 0.45, Math.max(1, ry * 0.2),
      cx, cy, Math.max(rx, ry) * 1.15
    );
    g.addColorStop(0, light);
    g.addColorStop(0.55, base);
    g.addColorStop(1, dark);
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, opt.rot || 0, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    if (opt.stroke !== false) {
      this.ink(opt.strokeW || 2, opt.strokeColor);
      c.stroke();
    }
  }

  /**
   * 胶囊（圆头长条）：用于四肢 / 手柄 / 柱子。
   * 两端圆头 + 沿轴渐变，绝无生硬直角。
   */
  capsule(x1, y1, x2, y2, r, base, opt = {}) {
    const c = this.ctx;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const grad = c.createLinearGradient(
      x1 - Math.cos(ang + Math.PI / 2) * r, y1 - Math.sin(ang + Math.PI / 2) * r,
      x1 + Math.cos(ang + Math.PI / 2) * r, y1 + Math.sin(ang + Math.PI / 2) * r
    );
    grad.addColorStop(0, shade(base, 0.28));
    grad.addColorStop(0.5, base);
    grad.addColorStop(1, opt.dark || shade(base, -0.32));
    c.beginPath();
    c.lineCap = "round";
    c.lineWidth = r * 2;
    c.strokeStyle = grad;
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    // 描边：先画粗深色底再画细亮色，模拟勾线
    if (opt.stroke !== false) {
      c.strokeStyle = opt.strokeColor || "#3a2414";
      c.lineWidth = r * 2 + (opt.strokeW || 2);
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
      c.strokeStyle = grad;
      c.lineWidth = r * 2;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    }
  }

  /**
   * 贝塞尔多边形：points 为 [x,y] 数组，每点可选控制点。
   * points: [{x,y, cx?, cy?}] — cx/cy 为到达该点的二次曲线控制点。
   * 用来画披风、旗帜、胡子等有机轮廓。
   */
  blob(points, base, opt = {}) {
    const c = this.ctx;
    const n = points.length;
    c.beginPath();
    const p0 = points[0];
    c.moveTo(p0.x, p0.y);
    for (let i = 1; i <= n; i++) {
      const p = points[i % n];
      const prev = points[i - 1];
      if (prev.cx != null) {
        c.quadraticCurveTo(prev.cx, prev.cy, p.x, p.y);
      } else {
        c.lineTo(p.x, p.y);
      }
    }
    c.closePath();
    const bb = this._bounds(points);
    const g = c.createLinearGradient(bb.x0, bb.y0, bb.x0, bb.y1);
    g.addColorStop(0, opt.light || shade(base, 0.22));
    g.addColorStop(0.6, base);
    g.addColorStop(1, opt.dark || shade(base, -0.3));
    c.fillStyle = opt.flat ? base : g;
    c.fill();
    if (opt.stroke !== false) {
      this.ink(opt.strokeW || 2, opt.strokeColor);
      c.stroke();
    }
    return g;
  }

  /** 计算点集包围盒（渐变用） */
  _bounds(points) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of points) {
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    return { x0, y0, x1, y1 };
  }

  /* ---------- 光影装饰 ---------- */

  /** 高光弯月：画在球状物体左上方的细弯月（mercy light） */
  shine(cx, cy, rx, ry, color = "rgba(255,255,255,.55)") {
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, -0.5, Math.PI * 0.9, Math.PI * 1.75);
    c.strokeStyle = color;
    c.lineWidth = Math.max(1.5, rx * 0.22);
    c.lineCap = "round";
    c.stroke();
    c.restore();
  }

  /** 柔和椭圆投影（角色脚下 / 建筑底部），径向渐变淡出 */
  groundShadow(cx, cy, rx, ry, alpha = 0.28) {
    const c = this.ctx;
    const g = c.createRadialGradient(cx, cy, ry * 0.2, cx, cy, rx);
    g.addColorStop(0, "rgba(20,16,8," + alpha + ")");
    g.addColorStop(1, "rgba(20,16,8,0)");
    c.save();
    c.translate(cx, cy);
    c.scale(1, ry / rx);
    c.beginPath();
    c.arc(0, 0, rx, 0, Math.PI * 2);
    c.translate(-cx, -cy);
    c.fillStyle = g;
    c.fill();
    c.restore();
  }

  /**
   * 织物纹理条：衣服上的一圈横向色带（束腰/袍边），
   * 用微弯矩形模拟布料弧度。
   */
  band(cx, cy, w, h, base, opt = {}) {
    const c = this.ctx;
    const bow = opt.bow != null ? opt.bow : h * 0.35;
    c.beginPath();
    c.moveTo(cx - w / 2, cy - h / 2);
    c.quadraticCurveTo(cx, cy - h / 2 + bow * 2, cx + w / 2, cy - h / 2);
    c.lineTo(cx + w / 2, cy + h / 2);
    c.quadraticCurveTo(cx, cy + h / 2 + bow * 2, cx - w / 2, cy + h / 2);
    c.closePath();
    c.fillStyle = base;
    c.fill();
    if (opt.stroke !== false) {
      this.ink(1.5, opt.strokeColor);
      c.stroke();
    }
  }

  /** 铆钉 / 珠点：金属件上的小圆凸点（高光+暗边） */
  rivet(x, y, r, base = "#e8c874") {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = shade(base, -0.35);
    c.fill();
    c.beginPath();
    c.arc(x - r * 0.2, y - r * 0.25, r * 0.72, 0, Math.PI * 2);
    c.fillStyle = base;
    c.fill();
    c.beginPath();
    c.arc(x - r * 0.3, y - r * 0.35, r * 0.28, 0, Math.PI * 2);
    c.fillStyle = shade(base, 0.55);
    c.fill();
  }

  /* ---------- 高级部件 ---------- */

  /**
   * 牛角：维京头盔标志性弯角。
   * 从 (x,y) 基部出发，dir=±1 控制左右，弯向外上方，
   * 乳白底 + 尖端焦糖色 + 三段明暗。
   */
  horn(x, y, len, dir, baseW = 7) {
    const c = this.ctx;
    const tipX = x + dir * len * 0.62;
    const tipY = y - len * 0.92;
    const ctrlX = x + dir * len * 0.78;
    const ctrlY = y - len * 0.28;

    // 角身：沿路径变宽的月牙形
    c.beginPath();
    c.moveTo(x - baseW * 0.5 * (dir > 0 ? 0.6 : 1), y + 2);
    c.quadraticCurveTo(x + dir * baseW, y - baseW * 0.8, ctrlX, ctrlY);
    c.quadraticCurveTo(tipX + dir * 2, tipY + len * 0.12, tipX, tipY);
    c.quadraticCurveTo(tipX - dir * 3.2, tipY + len * 0.2, x + dir * baseW * 0.35, y - baseW * 0.55);
    c.quadraticCurveTo(x + dir * baseW * 0.2, y, x - baseW * 0.5 * (dir > 0 ? 0.6 : 1), y + 2);
    c.closePath();
    const g = c.createLinearGradient(x, y, tipX, tipY);
    g.addColorStop(0, "#f2e8d4");
    g.addColorStop(0.55, "#e8d8b8");
    g.addColorStop(0.82, "#d0a86a");
    g.addColorStop(1, "#a87840");
    c.fillStyle = g;
    c.fill();
    this.ink(1.6, "#4a3020");
    c.stroke();

    // 角面高光
    c.beginPath();
    c.moveTo(x + dir * baseW * 0.1, y - 2);
    c.quadraticCurveTo(x + dir * baseW * 0.7, y - baseW * 0.7, x + dir * len * 0.42, y - len * 0.5);
    c.strokeStyle = "rgba(255,255,255,.4)";
    c.lineWidth = 1.4;
    c.stroke();
  }

  /**
   * 斧头：单刃战斧（含斧柄与双面刃口高光）。
   * blade: 侧向新月刃；edge: 刃口白亮线。
   */
  axe(x, y, size, opt = {}) {
    const c = this.ctx;
    const rot = opt.rot || 0;
    c.save();
    c.translate(x, y);
    c.rotate(rot);

    // 柄
    this.capsule(0, size * 0.55, 0, -size * 0.5, size * 0.09, "#8a5a30", { strokeW: 1.6 });
    // 柄尾缠绳
    c.strokeStyle = "#5a3820";
    c.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(-size * 0.08, size * (0.36 + i * 0.09));
      c.lineTo(size * 0.08, size * (0.4 + i * 0.09));
      c.stroke();
    }

    // 刃：新月形金属（左右朝向由 opt.face 控制）
    const face = opt.face || 1;
    const bx = -size * 0.06;
    const by = -size * 0.42;
    c.beginPath();
    c.moveTo(bx, by - size * 0.16);
    c.quadraticCurveTo(bx + face * size * 0.55, by - size * 0.4, bx + face * size * 0.5, by + size * 0.02);
    c.quadraticCurveTo(bx + face * size * 0.55, by + size * 0.4, bx, by + size * 0.2);
    c.closePath();
    const g = c.createLinearGradient(bx, by - size * 0.3, bx + face * size * 0.5, by + size * 0.2);
    g.addColorStop(0, "#f4f6f8");
    g.addColorStop(0.5, "#c2ccd6");
    g.addColorStop(1, "#8a97a6");
    c.fillStyle = g;
    c.fill();
    this.ink(1.6, "#3a3a44");
    c.stroke();

    // 刃口白亮线
    c.beginPath();
    c.moveTo(bx + face * size * 0.48, by - size * 0.3);
    c.quadraticCurveTo(bx + face * size * 0.58, by, bx + face * size * 0.48, by + size * 0.3);
    c.strokeStyle = "rgba(255,255,255,.85)";
    c.lineWidth = 1.6;
    c.stroke();

    // 斧箍
    this.rivet(0, -size * 0.5, size * 0.08, "#e8c874");
    c.restore();
  }

  /**
   * 剑：十字护手 + 血槽 + 剑刃中缝高光。
   */
  sword(x, y, size, opt = {}) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(opt.rot || 0);
    const L = size;

    // 剑刃（细长六角轮廓 + 中缝）
    c.beginPath();
    c.moveTo(0, -L * 0.62);
    c.lineTo(L * 0.11, -L * 0.4);
    c.lineTo(L * 0.09, L * 0.18);
    c.lineTo(-L * 0.09, L * 0.18);
    c.lineTo(-L * 0.11, -L * 0.4);
    c.closePath();
    const g = c.createLinearGradient(-L * 0.11, 0, L * 0.11, 0);
    g.addColorStop(0, "#eef2f6");
    g.addColorStop(0.45, "#c8d2dc");
    g.addColorStop(1, "#8492a2");
    c.fillStyle = g;
    c.fill();
    this.ink(1.5, "#3a3a44");
    c.stroke();
    // 中缝
    c.beginPath();
    c.moveTo(0, -L * 0.55);
    c.lineTo(0, L * 0.14);
    c.strokeStyle = "rgba(60,70,80,.4)";
    c.lineWidth = 1;
    c.stroke();

    // 护手 + 缠柄 + 配重球
    this.capsule(0, L * 0.16, 0, L * 0.3, L * 0.055, "#6e4a26", { strokeW: 1.2 });
    c.beginPath();
    c.roundRect(-L * 0.16, L * 0.13, L * 0.32, L * 0.06, L * 0.03);
    c.fillStyle = "#d8b24c";
    c.fill();
    this.ink(1.2, "#6a4a1a");
    c.stroke();
    this.egg(0, L * 0.34, L * 0.07, L * 0.07, "#d8b24c", { strokeW: 1.2 });
    c.restore();
  }

  /**
   * 锤：方头战锤（带楔痕与金属渐变），柄缠绳。
   */
  hammer(x, y, size, opt = {}) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(opt.rot || 0);
    this.capsule(0, size * 0.5, 0, -size * 0.3, size * 0.08, "#7a5230", { strokeW: 1.6 });
    // 锤头主体（略呈梯形的厚重块面，非纯矩形）
    const w = size * 0.46, h = size * 0.4;
    c.beginPath();
    c.moveTo(-w / 2, -h / 2 - size * 0.28);
    c.lineTo(w / 2, -h / 2 - size * 0.28 + 2);
    c.lineTo(w / 2 - 2, h / 2 - size * 0.28);
    c.lineTo(-w / 2 + 2, h / 2 - size * 0.28);
    c.closePath();
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, "#d4dce4");
    g.addColorStop(0.5, "#9aa6b4");
    g.addColorStop(1, "#68727e");
    c.fillStyle = g;
    c.fill();
    this.ink(1.8, "#33333c");
    c.stroke();
    // 楔痕装饰
    c.strokeStyle = "rgba(40,44,52,.5)";
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-w * 0.3, -size * 0.28 - h * 0.22);
    c.lineTo(-w * 0.3, -size * 0.28 + h * 0.22);
    c.moveTo(w * 0.3, -size * 0.28 - h * 0.22);
    c.lineTo(w * 0.3, -size * 0.28 + h * 0.22);
    c.stroke();
    this.rivet(0, -size * 0.3 - h * 0.34, size * 0.06);
    c.restore();
  }

  /**
   * 弓：弯弓 + 弦 + 可选搭箭。
   */
  bow(x, y, size, opt = {}) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(opt.rot || 0);
    const r = size * 0.5;
    // 弓身：外弧木色渐变
    c.beginPath();
    c.arc(0, 0, r, -Math.PI * 0.82, Math.PI * 0.82);
    const g = c.createLinearGradient(-r, 0, r * 0.3, 0);
    g.addColorStop(0, "#a8783e");
    g.addColorStop(0.6, "#8a5a2c");
    g.addColorStop(1, "#6a4020");
    c.strokeStyle = g;
    c.lineWidth = size * 0.11;
    c.lineCap = "round";
    c.stroke();
    this.ink(1.4, "#4a3018");
    c.stroke();
    // 弦
    c.beginPath();
    c.moveTo(Math.cos(-Math.PI * 0.82) * r, Math.sin(-Math.PI * 0.82) * r);
    c.lineTo(Math.cos(Math.PI * 0.82) * r, Math.sin(Math.PI * 0.82) * r);
    c.strokeStyle = "#e8e0cc";
    c.lineWidth = 1.2;
    c.stroke();
    // 箭
    if (opt.arrow) {
      this.capsule(-r * 0.3, 0, r * 0.75, 0, size * 0.035, "#c8a05a", { strokeW: 0.8 });
      c.beginPath();
      c.moveTo(r * 0.95, 0);
      c.lineTo(r * 0.68, -size * 0.07);
      c.lineTo(r * 0.68, size * 0.07);
      c.closePath();
      c.fillStyle = "#d8dde2";
      c.fill();
      this.ink(1, "#4a4a52");
      c.stroke();
    }
    c.restore();
  }

  /**
   * 法杖：木柄 + 顶端宝石（径向辉光）。
   * gem 颜色随 mage / boss 变化。
   */
  staff(x, y, size, opt = {}) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(opt.rot || 0);
    // 杖身微弯
    c.beginPath();
    c.moveTo(0, size * 0.55);
    c.quadraticCurveTo(size * 0.08, 0, 0, -size * 0.34);
    const g = c.createLinearGradient(-3, 0, 4, 0);
    g.addColorStop(0, "#9a6a38");
    g.addColorStop(1, "#6e4822");
    c.strokeStyle = g;
    c.lineWidth = size * 0.09;
    c.lineCap = "round";
    c.stroke();
    this.ink(1.3, "#4a3018");
    c.stroke();
    // 卡座
    this.egg(0, -size * 0.38, size * 0.1, size * 0.07, "#8a6a3a", { strokeW: 1.2 });
    // 宝石 + 辉光
    const gem = opt.gem || "#ff7a3c";
    const glow = c.createRadialGradient(0, -size * 0.5, 1, 0, -size * 0.5, size * 0.22);
    glow.addColorStop(0, mixHex(gem, "#ffffff", 0.55));
    glow.addColorStop(0.5, gem);
    glow.addColorStop(1, shade(gem, -0.45));
    c.beginPath();
    c.arc(0, -size * 0.5, size * 0.11, 0, Math.PI * 2);
    c.fillStyle = glow;
    c.fill();
    this.ink(1.2, shade(gem, -0.55));
    c.stroke();
    // 星形高光
    c.beginPath();
    c.moveTo(-size * 0.03, -size * 0.54);
    c.lineTo(size * 0.02, -size * 0.47);
    c.moveTo(size * 0.02, -size * 0.54);
    c.lineTo(-size * 0.03, -size * 0.47);
    c.strokeStyle = "rgba(255,255,255,.9)";
    c.lineWidth = 1;
    c.stroke();
    c.restore();
  }

  /**
   * 盾牌：圆形木纹盾 + 金属箍 + 中央凸钉。
   */
  shield(x, y, r, base = "#8a5a2c", opt = {}) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    if (opt.rot) c.rotate(opt.rot);
    // 盾体
    this.egg(0, 0, r, r * 1.08, base, { strokeW: 2.2 });
    // 木纹弧线
    c.save();
    c.beginPath();
    c.ellipse(0, 0, r, r * 1.08, 0, 0, Math.PI * 2);
    c.clip();
    c.strokeStyle = "rgba(60,38,18,.35)";
    c.lineWidth = 1.2;
    for (let i = 1; i <= 3; i++) {
      c.beginPath();
      c.ellipse(0, 0, r * (0.25 + i * 0.24), r * 1.08 * (0.25 + i * 0.24), 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
    // 金属箍（十字）
    c.strokeStyle = opt.trim || "#c8b06a";
    c.lineWidth = r * 0.14;
    c.beginPath();
    c.moveTo(-r * 0.86, 0); c.lineTo(r * 0.86, 0);
    c.moveTo(0, -r * 0.94); c.lineTo(0, r * 0.94);
    c.stroke();
    c.strokeStyle = "rgba(0,0,0,.25)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-r * 0.86, r * 0.07); c.lineTo(r * 0.86, r * 0.07);
    c.stroke();
    // 中央凸钉
    this.rivet(0, 0, r * 0.2, "#e2c473");
    c.restore();
  }

  /**
   * 炸弹：圆黑弹体 + 引信火花 + 高光。
   */
  bomb(x, y, r, opt = {}) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    if (opt.rot) c.rotate(opt.rot);
    // 弹体
    this.egg(0, 0, r, r, "#3c4048", { strokeW: 2 });
    // 高光
    this.shine(-r * 0.3, -r * 0.35, r * 0.5, r * 0.4);
    // 顶部引信座
    this.egg(0, -r * 0.92, r * 0.28, r * 0.2, "#8a7a5a", { strokeW: 1.4 });
    // 引信（弯曲线）
    c.beginPath();
    c.moveTo(0, -r * 1.05);
    c.quadraticCurveTo(r * 0.25, -r * 1.3, r * 0.05, -r * 1.5);
    c.strokeStyle = "#c8a86a";
    c.lineWidth = 1.6;
    c.stroke();
    // 火花（跳动小星）
    if (opt.spark !== false) {
      const s = r * 0.22;
      c.beginPath();
      c.moveTo(r * 0.05 - s, -r * 1.5);
      c.lineTo(r * 0.05 + s, -r * 1.5);
      c.moveTo(r * 0.05, -r * 1.5 - s);
      c.lineTo(r * 0.05, -r * 1.5 + s);
      c.strokeStyle = "#ffd257";
      c.lineWidth = 2;
      c.stroke();
      c.beginPath();
      c.arc(r * 0.05, -r * 1.5, s * 0.5, 0, Math.PI * 2);
      c.fillStyle = "#fff2c0";
      c.fill();
    }
    c.restore();
  }

  /**
   * 雪花六芒（冰冻特效粒子 / 图标用）。
   */
  snowflake(x, y, r, color = "#bfe8ff") {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.strokeStyle = color;
    c.lineWidth = Math.max(1.2, r * 0.16);
    c.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      c.stroke();
      // 分叉
      c.beginPath();
      c.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      c.lineTo(Math.cos(a + 0.5) * r * 0.8, Math.sin(a + 0.5) * r * 0.8);
      c.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      c.lineTo(Math.cos(a - 0.5) * r * 0.8, Math.sin(a - 0.5) * r * 0.8);
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 0, r * 0.18, 0, Math.PI * 2);
    c.fillStyle = mixHex(color, "#ffffff", 0.5);
    c.fill();
    c.restore();
  }

  /**
   * 星形闪光（狂暴/胜利粒子）。
   */
  star(x, y, r, color = "#ffd257", rot = 0) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      i === 0 ? c.moveTo(px, py) : c.lineTo(px, py);
    }
    c.closePath();
    const g = c.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
    g.addColorStop(0, mixHex(color, "#ffffff", 0.5));
    g.addColorStop(1, color);
    c.fillStyle = g;
    c.fill();
    c.restore();
  }

  /**
   * 皇冠（HUD / 结算 / 塔顶装饰）。
   * 三尖金冠 + 珠宝镶嵌 + 底环铆钉。
   */
  crown(x, y, w, h, opt = {}) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    const gold = opt.gold || "#ffd257";
    const dark = shade(gold, -0.35);
    // 冠体（三尖波浪轮廓，非直线三角）
    c.beginPath();
    c.moveTo(-w / 2, 0);
    c.lineTo(-w / 2, -h * 0.45);
    c.quadraticCurveTo(-w / 2 - h * 0.1, -h * 0.62, -w * 0.30, -h * 0.52);
    c.lineTo(-w * 0.26, -h * 0.86);
    c.quadraticCurveTo(-w * 0.17, -h * 1.02, -w * 0.08, -h * 0.84);
    c.quadraticCurveTo(0, -h * 1.08, w * 0.08, -h * 0.84);
    c.quadraticCurveTo(w * 0.17, -h * 1.02, w * 0.26, -h * 0.86);
    c.lineTo(w * 0.30, -h * 0.52);
    c.quadraticCurveTo(w / 2 + h * 0.1, -h * 0.62, w / 2, -h * 0.45);
    c.lineTo(w / 2, 0);
    c.closePath();
    const g = c.createLinearGradient(0, -h, 0, 0);
    g.addColorStop(0, mixHex(gold, "#ffffff", 0.4));
    g.addColorStop(0.55, gold);
    g.addColorStop(1, dark);
    c.fillStyle = g;
    c.fill();
    this.ink(2, "#6a4a10");
    c.stroke();
    // 底环
    c.beginPath();
    c.roundRect(-w / 2 - 1.5, -1.5, w + 3, h * 0.18 + 3, 3);
    c.fillStyle = shade(gold, -0.15);
    c.fill();
    this.ink(1.5, "#6a4a10");
    c.stroke();
    // 珠宝
    this.rivet(-w * 0.28, -h * 0.28, h * 0.1, "#ff5a5a");
    this.rivet(0, -h * 0.24, h * 0.1, "#5ad4ff");
    this.rivet(w * 0.28, -h * 0.28, h * 0.1, "#7aff7a");
    c.restore();
  }

  /**
   * 圣水滴（HUD / 掉落特效）。
   * 泪滴形轮廓 + 内部气泡高光 + 紫罗兰渐变。
   */
  elixirDrop(x, y, r, alpha = 1) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.globalAlpha *= alpha;
    // 水滴轮廓（顶尖圆底的泪滴）
    c.beginPath();
    c.moveTo(0, -r * 1.35);
    c.bezierCurveTo(r * 0.9, -r * 0.45, r, r * 0.25, 0, r);
    c.bezierCurveTo(-r, r * 0.25, -r * 0.9, -r * 0.45, 0, -r * 1.35);
    c.closePath();
    const g = c.createRadialGradient(-r * 0.3, -r * 0.2, r * 0.1, 0, 0, r * 1.3);
    g.addColorStop(0, "#f0a8ff");
    g.addColorStop(0.5, "#c85ce8");
    g.addColorStop(1, "#7c2f9e");
    c.fillStyle = g;
    c.fill();
    this.ink(1.8, "#4a1668");
    c.stroke();
    // 气泡高光
    c.beginPath();
    c.ellipse(-r * 0.3, r * 0.15, r * 0.22, r * 0.32, 0.4, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,255,255,.65)";
    c.fill();
    c.beginPath();
    c.arc(r * 0.25, -r * 0.3, r * 0.1, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,255,255,.5)";
    c.fill();
    c.restore();
  }

  /**
   * 心形（血量图标）。
   */
  heart(x, y, r, color = "#ff4a5a") {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.moveTo(0, r * 0.9);
    c.bezierCurveTo(-r * 1.3, r * 0.05, -r * 0.9, -r * 0.9, 0, -r * 0.3);
    c.bezierCurveTo(r * 0.9, -r * 0.9, r * 1.3, r * 0.05, 0, r * 0.9);
    c.closePath();
    const g = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.2);
    g.addColorStop(0, mixHex(color, "#ffffff", 0.45));
    g.addColorStop(0.6, color);
    g.addColorStop(1, shade(color, -0.35));
    c.fillStyle = g;
    c.fill();
    this.ink(1.6, "#6a1420");
    c.stroke();
    c.beginPath();
    c.ellipse(-r * 0.34, -r * 0.28, r * 0.16, r * 0.24, -0.5, 0, Math.PI * 2);
    c.fillStyle = "rgba(255,255,255,.6)";
    c.fill();
    c.restore();
  }
}
