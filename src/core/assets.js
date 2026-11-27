/**
 * src/core/assets.js — 图片素材加载器
 * ------------------------------------------------------------------
 * 1) dist 单文件版：优先读取 window.__ASSET_BUNDLE__（build_web.py 把
 *    assets/images 下的图片 base64 内联进来），无网络请求即可显示；
 * 2) 开发版 / 目录版：走 fetch 相对路径加载 assets/images/*.png；
 * 3) 提供统一的 get(key) 取图接口，加载失败返回 null（调用方降级为
 *    程序化绘制，绝不让界面出现裂图）。
 *
 * 素材清单（键名 → 路径）见 ASSET_MANIFEST。
 */

const ASSET_MANIFEST = {
  logo: "assets/images/logo.png",           // 游戏 logo（favicon / 加载页）
  thumbnail: "assets/images/thumbnail.png", // 游戏缩略图（分享预览）
};

export class Assets {
  constructor() {
    /** key -> HTMLImageElement */
    this._images = new Map();
  }

  /**
   * 预加载全部清单素材。并行加载，单个失败不影响整体。
   * @returns {Promise<void>} 全部落定（无论成败）后 resolve
   */
  async preload() {
    const jobs = Object.entries(ASSET_MANIFEST).map(async ([key, path]) => {
      const img = await this._loadImage(key, path);
      if (img) this._images.set(key, img);
    });
    await Promise.all(jobs);
  }

  /** 取已加载图片；不存在返回 null（调用方自行降级） */
  get(key) {
    return this._images.get(key) || null;
  }

  /** 单图加载：dist 内联 bundle 优先，其次 fetch 相对路径 */
  async _loadImage(key, path) {
    try {
      // —— dist 内联 bundle（base64 dataURL）——
      const inlined = window.__ASSET_BUNDLE__ && window.__ASSET_BUNDLE__[path.replace("assets/", "")];
      const src = inlined ? "data:image/png;base64," + inlined : path;
      return await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    } catch {
      console.warn("[Assets] 图片加载失败（将使用程序化绘制兜底）:", key);
      return null;
    }
  }
}
