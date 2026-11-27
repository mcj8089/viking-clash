/**
 * src/core/domain.js — 域名锁模块
 * ------------------------------------------------------------------
 * 游戏仅允许在「localhost / 127.0.0.1 / pipygames.com」白名单域名运行；
 * 其他域名加载完成后等待 3 秒自动跳转至 pipygames.com。
 *
 * 优先走公共 SDK（window.GameSDK.protect.guardDomain），
 * SDK 缺失时用 config/domains.config.js 做本地兜底，保证逻辑完整。
 * 锁定遮罩 UI 由 main.js / ui.js 通过 onLock / onTick 回调注入。
 */
export class DomainLock {
  constructor() {
    /** (delayMs) => void：白名单外域名，显示跳转倒计时遮罩 */
    this.onLock = null;
    /** (leftMs) => void：倒计时剩余毫秒刷新 */
    this.onTick = null;
    this.locked = false;
  }

  /**
   * 执行域名校验。
   * @returns {boolean} true=已锁定（将在倒计时后跳转），false=域名校验通过
   */
  check() {
    const cfg = window.DOMAIN_CONFIG || {};

    // —— 公共 SDK 优先（SDK 读取 sdk.config.js 中的同名白名单）——
    const sdk = window.GameSDK;
    if (sdk && sdk.protect && typeof sdk.protect.guardDomain === "function") {
      this.locked = sdk.protect.guardDomain({
        onLock: (delay) => { this.locked = true; this.onLock?.(delay); },
        onTick: (left) => this.onTick?.(left),
      });
      if (this.locked) return true;
      return false;
    }

    // —— 本地兜底实现 ——
    if (!cfg.enabled) return false;

    const host = (location.hostname || "").toLowerCase();
    // file:// 直开按配置放行（双击 dist/index.html 场景）
    if (location.protocol === "file:" && cfg.allowFileProtocol) return false;

    const ok = (cfg.allowedHosts || []).some((h) => {
      const n = String(h).toLowerCase().replace(/\.$/, "");
      return host === n || host.endsWith("." + n);
    });
    if (ok) return false;

    console.warn("[DomainLock] 未授权域名：", host, "，即将跳转", cfg.redirectUrl);
    this._countdown(cfg.redirectDelayMs || 3000, cfg.redirectUrl);
    return true;
  }

  /** 兜底倒计时：每帧刷新剩余秒数，归零后跳转 */
  _countdown(delayMs, url) {
    this.locked = true;
    this.onLock?.(delayMs);
    const start = performance.now();
    const step = () => {
      if (!this.locked) return; // 理论上不会提前解锁，防御性处理
      const left = Math.max(0, delayMs - (performance.now() - start));
      this.onTick?.(left);
      if (left > 0) requestAnimationFrame(step);
      else location.href = url || "https://pipygames.com";
    };
    requestAnimationFrame(step);
  }
}
