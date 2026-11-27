/**
 * 关卡配置：10 座竞技场（难度递增）+ BOSS 战机制
 * ------------------------------------------------------------------
 * - 每关一位 AI 领主：出牌风格 preset / 反应速度 reactSec / 出牌智商 iq /
 *   圣水效率 efficiency（数值越高越会卡费） progressively 递增；
 * - 第 5 关起出现 BOSS 专属单位，第 10 关双 BOSS 终局战；
 * - 奖杯达到 unlock 即可挑战下一关，胜利 +trophyWin / 失败 -trophyLose。
 */
(function (root) {
  const LEVELS = [
    {
      id: 1,
      ai: "One",                // 领主名（locales.AI.One）
      preset: 0,                // AI 卡组预设（config/game.config.js deck.aiPresets）
      reactSec: 3.2,            // AI 反应延迟（秒）
      iq: 0.25,                 // 出牌智商（法术命中概率/防守意识）
      efficiency: 0.45,         // 圣水利用效率（越高越不浪费）
      aggression: 0.28,         // 进攻欲望
      aiManaMul: 0.55,          // AI 圣水回复倍率（前期压制 AI 节奏，保证新手体验）
      trophyWin: 30, trophyLose: 15, unlock: 0
    },
    { id: 2,  ai: "Two",       preset: 1, reactSec: 2.8, iq: 0.35, efficiency: 0.52, aggression: 0.38, aiManaMul: 0.65, trophyWin: 30, trophyLose: 15, unlock: 30 },
    { id: 3,  ai: "Three",     preset: 2, reactSec: 2.4, iq: 0.45, efficiency: 0.6,  aggression: 0.45, aiManaMul: 0.75, trophyWin: 32, trophyLose: 16, unlock: 80 },
    { id: 4,  ai: "Four",      preset: 3, reactSec: 2.0, iq: 0.55, efficiency: 0.68, aggression: 0.52, aiManaMul: 0.85, trophyWin: 32, trophyLose: 16, unlock: 140 },
    {
      id: 5,
      ai: "Five", preset: 0,
      reactSec: 1.7, iq: 0.65, efficiency: 0.76, aggression: 0.6, aiManaMul: 0.9,
      trophyWin: 35, trophyLose: 18, unlock: 210,
      boss: { card: "boss_giant", atSec: 8, announce: true }  // 开局 8 秒放出末日巨人
    },
    { id: 6,  ai: "Six",       preset: 1, reactSec: 1.5,  iq: 0.72, efficiency: 0.82, aggression: 0.66, aiManaMul: 0.95, trophyWin: 35, trophyLose: 18, unlock: 300 },
    { id: 7,  ai: "Seven",     preset: 2, reactSec: 1.3,  iq: 0.78, efficiency: 0.86, aggression: 0.7,  aiManaMul: 1.0, trophyWin: 38, trophyLose: 19, unlock: 400 },
    { id: 8,  ai: "Eight",     preset: 3, reactSec: 1.1,  iq: 0.84, efficiency: 0.9,  aggression: 0.75, aiManaMul: 1.05, trophyWin: 38, trophyLose: 19, unlock: 520 },
    {
      id: 9,
      ai: "Nine", preset: 2,
      reactSec: 1.0, iq: 0.9, efficiency: 0.94, aggression: 0.8, aiManaMul: 1.1,
      trophyWin: 40, trophyLose: 20, unlock: 660,
      boss: { card: "boss_giant", atSec: 20, announce: true }
    },
    {
      id: 10,
      ai: "Ten", preset: 3,
      reactSec: 0.85, iq: 0.95, efficiency: 1.0, aggression: 0.85, aiManaMul: 1.15,
      trophyWin: 50, trophyLose: 20, unlock: 820,
      boss: { card: "boss_king", atSec: 12, announce: true, escorts: true }  // 领主亲征 + 周期性召唤护卫
    }
  ];

  if (typeof window !== "undefined") window.GAME_LEVELS = LEVELS;
  if (typeof module !== "undefined" && module.exports) module.exports = LEVELS;
})(typeof window !== "undefined" ? window : globalThis);
