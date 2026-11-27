/**
 * src/main.js — 启动流程与主循环
 * ------------------------------------------------------------------
 * 启动顺序：i18n → 开屏（站点/健康忠告/进度条）→ 域名校验 →
 * SDK/音频/素材/美术预热（进度联动）→ 主菜单 → 战斗循环。
 * 主循环：菜单态绘制主菜单背景；战斗态驱动 Battle.update/render。
 */

import { initI18n, t } from "./core/i18n.js";
import { DomainLock } from "./core/domain.js";
import { AudioMgr } from "./core/audio.js";
import { Ads } from "./core/ads.js";
import { Save } from "./core/save.js";
import { Assets } from "./core/assets.js";
import { UI } from "./ui/ui.js";
import { Battle } from "./game/battle.js";
import { homeBackground, drawHomeAnim } from "./art/home.js";
import { arenaBackground } from "./art/battlefield.js";
import { unitFrame } from "./art/units.js";
import { towerFrame } from "./art/towers.js";
import { cardIcon } from "./art/cards.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

let audio, save, ads, ui, sdk;
let battle = null;
let lastT = 0;
let menuTime = 0;

/* ============================================================
 * 画布自适应：全屏宽度铺满 + 战场等比居中
 * ------------------------------------------------------------
 * 画布铺满整个窗口（全屏宽度）；480x640 玩法战场等比完整居中，
 * 战场外围用同一场景图等比放大压暗延伸，形成"清晰前景 + 模糊
 * 环境"的沉浸式布局。VIEW 记录战场子区域（UI 层与坐标换算共用）。
 * ============================================================ */
const VIEW = { s: 1, offX: 0, offY: 0, cw: 0, ch: 0 }; // 战场子区域状态

function fitCanvas() {
  const vw = window.GAME_CONFIG.view;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = window.innerWidth;
  const ch = window.innerHeight;
  // 1) 画布铺满整个窗口（全屏宽度）
  canvas.width = cw * dpr;
  canvas.height = ch * dpr;
  canvas.style.width = cw + "px";
  canvas.style.height = ch + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 2) 战场 480x640 等比完整可见、居中
  const s = Math.min(cw / vw.width, ch / vw.height);
  VIEW.s = s;
  VIEW.offX = Math.floor((cw - vw.width * s) / 2);
  VIEW.offY = Math.floor((ch - vw.height * s) / 2);
  VIEW.cw = cw;
  VIEW.ch = ch;
  window.__VC_VIEW = VIEW; // 暴露给 UI 坐标换算（_toLogic）与调试
  // 3) UI 根层与战场子区域重合（HUD/菜单与玩法区域严格对齐）
  const uiRoot = document.getElementById("ui");
  if (uiRoot) {
    uiRoot.style.width = Math.round(vw.width * s) + "px";
    uiRoot.style.height = Math.round(vw.height * s) + "px";
  }
}
window.addEventListener("resize", fitCanvas);
// 进入/退出全屏后窗口尺寸变化，重新适配一次
document.addEventListener("fullscreenchange", fitCanvas);

/**
 * 底层延展背景：场景图等比放大铺满窗口（居中裁切、不变形）+ 压暗，
 * 用于战场/菜单外围的视觉延伸，避免宽屏两侧出现纯色留白。
 * @param {HTMLCanvasElement} bg 480x640 场景烘焙图
 * @param {number} dim 压暗强度（0~1，越大越暗越聚焦）
 */
function drawCoverBg(bg, dim) {
  const s = Math.max(VIEW.cw / 480, VIEW.ch / 640);
  const w = 480 * s;
  const h = 640 * s;
  ctx.drawImage(bg, (VIEW.cw - w) / 2, (VIEW.ch - h) / 2, w, h);
  ctx.fillStyle = "rgba(10,6,2," + (dim == null ? 0.42 : dim) + ")";
  ctx.fillRect(0, 0, VIEW.cw, VIEW.ch);
}

/**
 * 在战场子区域内绘制：外层调用者以 480x640 逻辑坐标作画，
 * 自动平移/缩放/裁剪到战场矩形，并为战场边缘加立体描边分层。
 * @param {Function} fn 战场内容绘制回调（ctx 已处于逻辑坐标系）
 */
function withArena(fn) {
  ctx.save();
  ctx.translate(VIEW.offX, VIEW.offY);
  ctx.scale(VIEW.s, VIEW.s);
  ctx.beginPath();
  ctx.rect(0, 0, 480, 640);
  ctx.clip();
  fn();
  ctx.restore();
  // 战场边缘暗色描边：让前景玩法区与延展背景产生层次分离
  ctx.strokeStyle = "rgba(0,0,0,.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(VIEW.offX + 1, VIEW.offY + 1, 480 * VIEW.s - 2, 640 * VIEW.s - 2);
}

/* ============================================================
 * 开屏进度辅助
 * ============================================================ */
function bootProgress(p, tip) {
  ui?.setBootProgress(p, tip);
  return new Promise((r) => setTimeout(r, 160)); // 每步稍作停留让动画可见
}

/* ============================================================
 * URL 调试参数（?autoplay=1&level=1&seed=42）
 * —— autoplay：跳过菜单直接进入指定关卡（headless 截图/演示用）
 * —— seed：种子化 Math.random，保证同参数下战斗完全可复现
 *           （录屏 GIF 帧连续性的关键）
 * ============================================================ */
const QS = new URLSearchParams(location.search);
const AUTO_LEVEL = QS.get("autoplay") ? parseInt(QS.get("level") || "1", 10) : null;
{
  const seed = QS.get("seed");
  if (seed !== null) {
    let s = (parseInt(seed, 10) || 1) >>> 0;
    // mulberry32：轻量可复现 PRNG，替换全局 Math.random
    Math.random = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
}

/* ============================================================
 * 启动
 * ============================================================ */
async function boot() {
  initI18n();
  fitCanvas();

  /* —— 公共 SDK —— */
  sdk = window.GameSDK || null;
  try { sdk?.init?.(window.SDK_CONFIG || {}); } catch { /* SDK 自身兜底 */ }

  /* —— 开屏：站点 → 健康忠告 —— */
  const lock = new DomainLock();
  ui = new UI(document.getElementById("ui"), { audio: null, save: null, ads: null, sdk, canvas });
  window.__VC_UI = ui; // 调试句柄：控制台可直接访问 UI 实例（自动化测试/排查用）
  ui.showBoot();

  // 域名锁：非白名单域名 → 遮罩 + 倒计时跳转
  const locked = lock.check();
  if (locked) {
    lock.onTick = (left) => ui.updateDomainLock(left);
  }

  /* —— 核心系统 —— */
  save = new Save();
  audio = new AudioMgr();
  if (!save.data.settings.sound) audio.setMuted(true);
  ads = new Ads();
  ui.audio = audio;
  ui.save = save;
  ui.ads = ads;
  ui.bindAdsOverlay(); // 广告系统就绪后再挂遮罩回调

  /* —— 分阶段加载（进度联动）—— */
  await bootProgress(0.12, t("Boot.Loading"));
  const assets = new Assets();
  await assets.preload();
  await bootProgress(0.35, t("Boot.Loading"));

  // 美术预热：战场 / 主菜单 / 默认卡组单位帧 / 塔架 / 卡面
  arenaBackground();
  homeBackground();
  const cfg = window.GAME_CONFIG;
  for (const id of cfg.deck.default) {
    // 部队卡才预热单位帧（法术卡没有战场造型，unitStyle 中无对应键）
    if (cfg.unitStyle[id]) unitFrame(id, "down", "walk0");
    cardIcon(id);
  }
  towerFrame("small", "blue", false);
  towerFrame("big", "red", false);
  await bootProgress(0.72, t("Boot.Loading"));

  // 音频预热（异步后台，不阻塞）
  await bootProgress(0.95, t("Boot.Loading"));

  /* —— 首次进入（新手引导弹窗；autoplay 演示模式跳过）—— */
  ui.hideBoot();
  if (!save.data.stats.battles && !AUTO_LEVEL) {
    ui.showHowTo();
  }

  /* —— 主菜单 —— */
  ui.onStartBattle = startBattle;
  ui.showMenu();
  audio.music("menu");

  /* —— 演示模式：直接开一场指定关卡的战斗 —— */
  if (AUTO_LEVEL) startBattle(AUTO_LEVEL);

  /* —— 首次交互解锁音频（浏览器自动播放策略）—— */
  const unlock = () => { audio.unlock(); window.removeEventListener("pointerdown", unlock); };
  window.addEventListener("pointerdown", unlock);

  /* —— 广告遮罩绑定 —— */

  /* —— 主循环驱动方式（二选一，切勿两者同时）——
     ?timer=1（headless 截图模式）：无头浏览器虚拟时间不推进 rAF，
       用 setInterval 驱动才能让战斗推进；
     正常模式：rAF 链式自续（每帧调 loop 后申请下一帧）。 */
  if (AUTO_LEVEL && QS.get("timer")) {
    setInterval(() => loop(performance.now()), 16);
  } else {
    const raf = (t) => { loop(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
}

/* ============================================================
 * 开一场战斗
 * ============================================================ */
function startBattle(levelId) {
  const levelCfg = window.GAME_LEVELS.find((l) => l.id === levelId) || window.GAME_LEVELS[0];
  battle = new Battle({ canvas, audio, save, ads, ui, sdk, levelCfg });
  ui.battle = battle; // 关键：把战斗实例挂到 UI（手牌渲染/拖拽/计时/圣水都依赖它）
  battle.onEnd = (result) => {
    // 基础胜负先入档（双倍奖杯补发走 applyTrophyDelta）
    save.applyBattleResult(result.levelCfg.id, result.win, result.trophyDelta, Math.abs(result.trophyDelta));
    // 插屏广告（频控由 ads.js 决定）
    ads.showInterstitial("battleEnd").catch(() => {});
    setTimeout(() => {
      ui.showResult(result, {
        onNext: () => startBattle(result.levelCfg.id),
        onHome: () => { battle = null; ui.showMenu(); audio.music("menu"); },
      });
    }, 900);
  };
  battle.start();
}

/* ============================================================
 * 演示机器人（autoplay 模式专用）：像真实玩家一样持续出牌施法，
 * 让 headless 录屏/GIF 画面里攻防双方都有戏。
 * ============================================================ */
let botCd = 3; // 出牌冷却（秒）
function demoBot(dt) {
  if (!battle || battle.phase !== "running") return;
  botCd -= dt;
  if (botCd > 0) return;
  botCd = 2.2 + Math.random() * 1.6; // 节奏抖动，更像真人
  const W = window.GAME_CONFIG.view.width;
  const H = window.GAME_CONFIG.view.height;
  // 依次尝试手牌：圣水够就出（部队下我方半场，法术砸敌塔群）
  for (let h = 0; h < 4; h++) {
    const id = battle.deck.hand[h];
    const def = window.GAME_CONFIG.cards[id];
    if (!def || battle.manaBlue < battle.cardCost(id)) continue;
    const isSpell = def.type === "spell";
    const x = W * (0.3 + Math.random() * 0.4);
    const y = isSpell
      ? H * (0.1 + Math.random() * 0.35)   // 法术丢上半场（敌方区）
      : H * (0.52 + Math.random() * 0.32); // 部队落在我方半场（y≥336 起合法）
    if (battle.playerPlay(h, x, y)) { ui.renderHand?.(); return; }
  }
}

/* ============================================================
 * 主循环
 * ============================================================ */
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastT) / 1000 || 0.016);
  lastT = ts;

  if (battle) {
    // —— 战斗态 ——
    if (!ui.paused) battle.update(dt);
    // 全屏延展背景（战场图放大压暗）+ 战场子区域清晰绘制
    drawCoverBg(arenaBackground(), 0.5);
    withArena(() => battle.render());
    ui.tickBattle();
    if (AUTO_LEVEL) demoBot(dt); // 演示模式：机器人替玩家出牌
  } else {
    // —— 菜单态：主菜单场景铺满全屏 + 村落动画 ——
    menuTime += dt;
    const bg = homeBackground();
    drawCoverBg(bg, 0.3);
    withArena(() => {
      ctx.drawImage(bg, 0, 0);
      drawHomeAnim(ctx, menuTime);
    });
  }

  // 驱动方式由 boot() 决定（rAF 或 headless 的 setInterval），此处不再自续
}

/* ============================================================
 * 全局错误兜底（保证不白屏）
 * ============================================================ */
window.addEventListener("error", (e) => {
  console.error("[VikingClash]", e.message);
});

boot();
