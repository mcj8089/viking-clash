/**
 * 广告配置（预留位，支持后续快速接入广告账号）
 * ------------------------------------------------------------------
 * - enabled 置为 true 并填入 provider 与各广告位 ID 即可上线广告；
 * - 展示频率由 everyN* / cooldownMs / maxPerRun 控制；
 * - 运行时接口见 src/core/ads.js（showRewarded / showInterstitial）。
 */
(function (root) {
  const ADS_CONFIG = {
    // 广告总开关（拿到账号后改 true）
    enabled: false,

    // 渠道：none | mock | poki | crazygames | custom
    provider: "mock",
    testMode: true,

    // 全局策略
    global: {
      pauseGameDuringAd: true,   // 广告期间暂停游戏
      muteAudioDuringAd: true,   // 广告期间静音
      fillTimeoutMs: 9000,       // 拉取超时
      simulateMs: 1200           // mock 渠道模拟播放时长
    },

    // 广告位预设（ID 留空，接入时填入）
    placements: {
      // 战斗结束后插屏
      battleEnd: {
        format: "interstitial",
        id: "",
        enabled: true,
        everyNBattles: 2,        // 每 N 场战斗展示一次
        cooldownMs: 60000        // 冷却时间
      },
      // 结算页「双倍奖杯」激励视频
      doubleTrophy: {
        format: "rewarded",
        id: "",
        enabled: true,
        maxPerBattle: 1,
        cooldownMs: 0
      },
      // 主菜单插屏
      menuInterstitial: {
        format: "interstitial",
        id: "",
        enabled: false,
        everyNMenus: 5,
        cooldownMs: 120000
      }
    },

    // 各渠道 SDK 接入参数
    providerConfig: {
      poki: {
        sdkUrl: "https://game-cdn.poki.com/scripts/v2/poki-sdk.js",
        gameId: ""
      },
      crazygames: {
        sdkUrl: "https://sdk.crazygames.com/crazygames-sdk-v3.js"
      },
      custom: {
        scriptUrl: "",
        adapterGlobal: "GameAdAdapter"
      }
    },

    // mock 渠道提示文案
    mockText: "Ad playing…"
  };

  if (typeof window !== "undefined") window.ADS_CONFIG = ADS_CONFIG;
  if (typeof module !== "undefined" && module.exports) module.exports = ADS_CONFIG;
})(typeof window !== "undefined" ? window : globalThis);
