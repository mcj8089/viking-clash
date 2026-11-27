/**
 * src/core/ads.js — 广告管理（公共 SDK 适配 + 本地兜底）
 * ------------------------------------------------------------------
 * 广告统一走公共 SDK（window.GameSDK.ads），本模块负责：
 *  - 按配置（config/ads.config.js）判断广告位是否可展示（频控/冷却/次数）；
 *  - 绑定广告遮罩 UI（show/hide），SDK 缺失时本地 mock 模拟播放；
 *  - 广告期间通过 onAdStart/onAdEnd 钩子暂停并静音游戏；
 *  - 当前配置 enabled:false，所有请求自动降级为「直接成功/跳过」，
 *    拿到广告账号后只需改 config/ads.config.js 即可上线。
 *
 * 广告位：battleEnd（结算插屏）/ doubleTrophy（双倍奖杯激励视频）
 */
export class Ads {
  constructor() {
    /** { show(text), hide() } — 由 ui.js 注入的遮罩控制器 */
    this.overlay = null;
    /** 广告开始钩子（暂停游戏 + 静音） */
    this.onAdStart = null;
    /** 广告结束钩子（恢复游戏 + 取消静音） */
    this.onAdEnd = null;
    /** 每场战斗内各广告位已展示次数 */
    this._counts = {};
    this._lastShown = {};   // 各广告位上次展示时间戳（冷却）
    this._battleCount = 0;  // 累计战斗场次（everyNBattles 频控）
  }

  /** 每场战斗开始时重置次数 */
  beginBattle() {
    this._counts = {};
    this._battleCount += 1;
    if (window.GameSDK?.ads?.resetRun) window.GameSDK.ads.resetRun();
  }

  /** SDK 广告模块（可能不存在） */
  get sdk() {
    const a = window.GameSDK && window.GameSDK.ads;
    return a || null;
  }

  /** 读取配置（经典脚本注入的 window.ADS_CONFIG） */
  get cfg() {
    return window.ADS_CONFIG || { enabled: false, placements: {}, global: {} };
  }

  /**
   * 判断广告位当前是否可展示。
   * 依次检查：总开关 → 广告位开关 → 每场次数上限 → 冷却时间 → 插屏频控。
   */
  canShow(placement) {
    const c = this.cfg;
    if (!c.enabled) return false;                 // 总开关关闭：全部降级
    const p = (c.placements || {})[placement];
    if (!p || !p.enabled) return false;
    const used = this._counts[placement] || 0;
    if (p.maxPerBattle && used >= p.maxPerBattle) return false;
    const last = this._lastShown[placement] || 0;
    if (p.cooldownMs && Date.now() - last < p.cooldownMs) return false;
    if (p.format === "interstitial" && p.everyNBattles) {
      if (this._battleCount % p.everyNBattles !== 0) return false;
    }
    return true;
  }

  /**
   * 激励视频（双倍奖杯）。
   * @returns {Promise<boolean>} true=看完发奖；失败/跳过/关闭=false
   */
  async showRewarded(placement) {
    if (!this.canShow(placement)) return false;
    this._mark(placement);
    if (this.sdk && this.sdk.showRewarded) {
      return await this.sdk.showRewarded(placement);
    }
    // —— 本地 mock：模拟播放后视为看完 ——
    if ((this.cfg.provider || "none") === "none") return true;
    return await this._mock("rewarded", placement);
  }

  /**
   * 插屏广告（战斗结算）。失败自动跳过，不阻塞流程。
   */
  async showInterstitial(placement) {
    if (!this.canShow(placement)) return;
    this._mark(placement);
    if (this.sdk && this.sdk.showInterstitial) {
      await this.sdk.showInterstitial(placement, {});
      return;
    }
    if ((this.cfg.provider || "none") === "none") return;
    await this._mock("interstitial", placement);
  }

  _mark(placement) {
    this._counts[placement] = (this._counts[placement] || 0) + 1;
    this._lastShown[placement] = Date.now();
  }

  /** mock 渠道：遮罩 + 定时器模拟广告播放 */
  async _mock(format, placement) {
    const dur = this.cfg.global?.simulateMs || 1200;
    this.onAdStart?.();
    this.overlay?.show(format === "rewarded" ? "REWARDED · " + placement : "INTERSTITIAL");
    await new Promise((r) => setTimeout(r, dur));
    this.overlay?.hide();
    this.onAdEnd?.();
    return true;
  }
}
