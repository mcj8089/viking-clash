/**
 * 域名锁配置
 * ------------------------------------------------------------------
 * 游戏仅允许在白名单域名（本地 localhost 与 pipygames.com）下运行；
 * 其他域名加载完成后等待 redirectDelayMs 毫秒，自动跳转至 redirectUrl。
 * 实际校验逻辑见 src/core/domain.js（由公共 SDK 在启动时调用）。
 */
(function (root) {
  const DOMAIN_CONFIG = {
    // 是否启用域名锁（上线前确保为 true）
    enabled: true,

    // 允许正常运行的主机名白名单
    allowedHosts: [
      "localhost",
      "127.0.0.1",
      "::1",
      "pipygames.com",
      "www.pipygames.com"
    ],

    // 非白名单域名下：展示提示后延迟跳转的目标站点
    redirectUrl: "https://pipygames.com",
    redirectDelayMs: 3000,

    // 本地双击 file:// 直开是否放行（发布前可改为 false）
    allowFileProtocol: true,

    // 是否允许被 iframe 嵌入
    allowIframe: true,

    // 控制台调试输出
    debug: false
  };

  if (typeof window !== "undefined") window.DOMAIN_CONFIG = DOMAIN_CONFIG;
  if (typeof module !== "undefined" && module.exports) module.exports = DOMAIN_CONFIG;
})(typeof window !== "undefined" ? window : globalThis);
