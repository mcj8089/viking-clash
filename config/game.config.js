/**
 * 游戏核心配置：战场几何 / 圣水 / 计时 / 卡牌数值 / 兵种外观参数
 * ------------------------------------------------------------------
 * 数值 1:1 还原原作（Viking Wars），集中在此便于调参。
 * 坐标系：逻辑分辨率 480x640，蓝方（玩家）在下半场，红方（AI）在上半场。
 */
(function (root) {
  const GAME_CONFIG = {
    /* ---------- 画布与相机 ---------- */
    view: {
      width: 480,              // 逻辑宽度
      height: 640,             // 逻辑高度
      maxDpr: 2                // 渲染倍率上限（高清屏省电）
    },

    /* ---------- 战场几何 ---------- */
    arena: {
      // 河道（横向），双桥为通行点
      river: { y: 264, h: 26, bridgeL: 144, bridgeR: 328, bridgeW: 46 },
      // 寻路航点（桥两端），与原作 getBestDistace 一致
      waypoints: [[328, 300], [328, 228], [144, 300], [144, 228]],
      // 兵线中场的禁区采样点（用于直线穿河检测）
      crossGateY: [264, 290],
      // 塔：small=箭塔，big=主塔（蓝方玩家 / 红方 AI）
      towers: {
        blue: [
          { kind: "big",   x: 218, y: 428 },
          { kind: "small", x: 132, y: 396 },
          { kind: "small", x: 316, y: 396 }
        ],
        red: [
          { kind: "big",   x: 216, y: 60 },
          { kind: "small", x: 132, y: 124 },
          { kind: "small", x: 316, y: 124 }
        ]
      },
      // 出兵可部署区：本方半场（y 边界），塔破后解锁敌方对应 1/4 区
      deployBlue: { yMin: 300, yMax: 508 },
      deployRed:  { yMin: 132, yMax: 340 }
    },

    /* ---------- 圣水（Elixir）---------- */
    mana: {
      start: 3,            // 开局圣水
      max: 10,             // 上限
      regenSec: 2.5,       // 每 2.5 秒回 1
      doubleAtSec: 120,    // 120 秒后双倍（regenSec 变 1）
      doubleRegenSec: 1
    },

    /* ---------- 战斗计时 ---------- */
    battle: {
      durationSec: 180,        // 常规 3 分钟
      suddenDeathSec: 60,      // 平局加时
      oneMinuteAt: 150,        // “最后 1 分钟”提示
      tenSecondsAt: 170,       // “最后 10 秒”提示
      preRollSec: 3            // 开战倒数
    },

    /* ---------- 塔数值 ---------- */
    towers: {
      small: { hp: 2100, atk: 50,  rangeShot: 90,  atkInterval: 0.9 },
      big:   { hp: 3500, atk: 65,  rangeShot: 110, atkInterval: 1.1 },
      activateRange: 160       // 主塔被激活的敌人接近范围
    },

    /* ---------- 卡牌数值（还原原作 _GAME.Card）---------- */
    cards: {
      archer:    { mana: 3, type: "troop", target: "any",    hp: 360,  atk: 45, spd: 30, rangeShot: 70,  rangeSpot: 110, atkInterval: 1.1, splash: 0,  count: 1 },
      ars:       { mana: 3, type: "spell", spell: "arrows",  dmg: 300, radius: 62, hitTowers: true },
      warrior:   { mana: 4, type: "troop", target: "any",    hp: 850,  atk: 95, spd: 25, rangeShot: 0,   rangeSpot: 70,  atkInterval: 1.0, splash: 0,  count: 1 },
      berserk:   { mana: 3, type: "spell", spell: "berserk", duration: 4, radius: 66 },
      giant:     { mana: 5, type: "troop", target: "towers", hp: 2100, atk: 75, spd: 15, rangeShot: 0,   rangeSpot: 70,  atkInterval: 1.4, splash: 0,  count: 1 },
      bomb:      { mana: 3, type: "troop", target: "any",    hp: 300,  atk: 50, spd: 20, rangeShot: 50,  rangeSpot: 90,  atkInterval: 1.3, splash: 34, count: 1 },
      fireball:  { mana: 4, type: "spell", spell: "fireball",dmg: 500, radius: 56, hitTowers: true },
      freezer:   { mana: 4, type: "spell", spell: "freeze",  duration: 3, radius: 58, hitTowers: true },
      axeman:    { mana: 2, type: "troop", target: "any",    hp: 420,  atk: 65, spd: 32, rangeShot: 0,   rangeSpot: 70,  atkInterval: 0.9, splash: 0,  count: 1 },
      axethrow:  { mana: 3, type: "troop", target: "any",    hp: 300,  atk: 65, spd: 32, rangeShot: 50,  rangeSpot: 80,  atkInterval: 1.1, splash: 0,  count: 1 },
      hammer:    { mana: 4, type: "troop", target: "any",    hp: 1050, atk: 35, spd: 25, rangeShot: 0,   rangeSpot: 70,  atkInterval: 1.2, splash: 30, count: 1 },
      lightning: { mana: 2, type: "spell", spell: "lightning", dmg: 200, stun: 0.4, hits: 1, hitTowers: true },
      mage:      { mana: 4, type: "troop", target: "any",    hp: 420,  atk: 75, spd: 25, rangeShot: 60,  rangeSpot: 90,  atkInterval: 1.3, splash: 26, count: 1 },
      tombcrush: { mana: 4, type: "spell", spell: "tombcrush", dps: 10, duration: 3, radius: 70, slow: 0.3, hitTowers: true },
      /* BOSS 专属单位（第 5/10 关解锁，AI 专用 + 终局卡组彩蛋） */
      boss_giant:{ mana: 7, type: "troop", target: "towers", hp: 4200, atk: 160, spd: 12, rangeShot: 0, rangeSpot: 80, atkInterval: 1.6, splash: 0, count: 1, boss: "giant" },
      boss_king: { mana: 8, type: "troop", target: "any",    hp: 3600, atk: 140, spd: 18, rangeShot: 0, rangeSpot: 78, atkInterval: 1.2, splash: 40, count: 1, boss: "king" }
    },

    /* ---------- 卡组 ---------- */
    deck: {
      handSize: 4,            // 手牌数
      size: 8,                // 卡组张数
      default: ["giant", "archer", "fireball", "warrior", "mage", "hammer", "axeman", "axethrow"],
      aiPresets: [
        ["giant", "archer", "fireball", "warrior", "mage", "hammer", "axeman", "axethrow"],
        ["axeman", "axethrow", "warrior", "mage", "freezer", "hammer", "fireball", "archer"],
        ["bomb", "fireball", "warrior", "giant", "axeman", "axethrow", "hammer", "freezer"],
        ["axethrow", "ars", "warrior", "giant", "archer", "mage", "hammer", "freezer"]
      ]
    },

    /* ---------- 兵种外观绘制参数（src/art/units.js 使用）---------- */
    unitStyle: {
      archer:   { scale: 1.0, hood: "#4f8a3d", cloth: "#6aa84f", trim: "#3c6b2f", skin: "#f2c39a", hair: "#7a4a22", weapon: "bow" },
      warrior:  { scale: 1.05, helm: "horns", cloth: "#5b7fae", trim: "#d8d2c4", skin: "#f2c39a", hair: "#c8763a", beard: true, weapon: "sword", shield: true },
      giant:    { scale: 1.55, helm: "none",  cloth: "#7d5a9e", trim: "#e8b64c", skin: "#f2b98d", hair: "#e8e2d0", beard: true, weapon: "fists" },
      bomb:     { scale: 0.85, hood: "#a84f4f", cloth: "#c46e5a", trim: "#6e3226", skin: "#9fd06a", hair: "#3c2a1a", weapon: "bomb" },
      axeman:   { scale: 0.95, helm: "band",  cloth: "#c46e5a", trim: "#8a4a3a", skin: "#f2c39a", hair: "#e8c84c", weapon: "dualaxe" },
      axethrow: { scale: 1.0,  helm: "cap",   cloth: "#8a6a4a", trim: "#5a4028", skin: "#e8b088", hair: "#2e2418", weapon: "throwaxe" },
      hammer:   { scale: 1.15, helm: "great", cloth: "#d8a13c", trim: "#8a5a24", skin: "#f2c39a", hair: "#b8443a", beard: true, weapon: "hammer" },
      mage:     { scale: 1.05, helm: "wizard",cloth: "#7d4fae", trim: "#e8c84c", skin: "#f2d0b0", hair: "#e8763a", weapon: "staff" },
      boss_giant:{ scale: 2.1, helm: "darkhorn", cloth: "#3a3444", trim: "#e84c3c", skin: "#8a92b8", hair: "#20202e", glow: "#ff5a3c", weapon: "fists", boss: true },
      boss_king:{ scale: 1.7,  helm: "crown", cloth: "#7a2430", trim: "#ffd257", skin: "#e8b088", hair: "#e8e2d0", beard: true, glow: "#ffb03c", weapon: "greatsword", boss: true }
    },

    /* ---------- 特效粒子参数 ---------- */
    fx: {
      elixirDropLife: 0.55,
      hitSparkLife: 0.3,
      explosionLife: 0.7,
      freezeLife: 0.6,
      lightningLife: 0.45
    }
  };

  if (typeof window !== "undefined") window.GAME_CONFIG = GAME_CONFIG;
  if (typeof module !== "undefined" && module.exports) module.exports = GAME_CONFIG;
})(typeof window !== "undefined" ? window : globalThis);
