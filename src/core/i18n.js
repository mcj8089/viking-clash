/**
 * src/core/i18n.js — 多语言模块（英文默认，中文备选）
 * ------------------------------------------------------------------
 * 规则：
 *  - 游戏内不显示语言切换按钮，语言统一由 config/locales.js 的
 *    LANG_CONFIG.defaultLang 决定（默认英文）；
 *  - 调试时可在 URL 加 ?lang=zh 临时切换中文；
 *  - 文案全部来自 window.LOCALES（config/locales.js 经典脚本注入）。
 */
const SEP = "."; // 键名分隔符，例如 "Menu.Battle"

let _lang = "en";

/**
 * 检测当前语言：
 * 1) URL 参数 ?lang=zh / ?lang=en 优先（调试用）；
 * 2) 否则使用 LANG_CONFIG.defaultLang。
 */
function detect() {
  const cfg = window.LANG_CONFIG || {};
  try {
    const q = new URLSearchParams(location.search);
    const p = (q.get(cfg.urlParam || "lang") || "").toLowerCase();
    if (p === "zh" || p === "cn" || p === "zh-cn") return "zh";
    if (p === "en") return "en";
  } catch { /* 非浏览器环境忽略 */ }
  return cfg.defaultLang === "zh" ? "zh" : "en";
}

/** 初始化语言（main.js 启动时调用一次） */
export function initI18n() {
  _lang = detect();
  document.documentElement.lang = _lang === "zh" ? "zh-CN" : "en";
  return _lang;
}

/** 当前语言代码 */
export function lang() {
  return _lang;
}

/** 是否中文 */
export function isZh() {
  return _lang === "zh";
}

/**
 * 取文案。支持点分层级键（"Menu.Battle"）与 {n}/{s} 占位符替换。
 * 找不到时回退英文，再找不到返回键名本身（便于发现缺文案）。
 * @param {string} key  形如 "Result.Victory"
 * @param {object} [vars] 占位符变量，如 { n: 30 }
 */
export function t(key, vars) {
  const pack = (window.LOCALES || {})[_lang] || (window.LOCALES || {}).en || {};
  const fb = (window.LOCALES || {}).en || {};
  const walk = (obj) => key.split(SEP).reduce((o, k) => (o == null ? o : o[k]), obj);
  let s = walk(pack);
  if (s == null) s = walk(fb);
  if (s == null) return key;
  if (vars) {
    for (const k of Object.keys(vars)) {
      s = String(s).split("{" + k + "}").join(String(vars[k]));
    }
  }
  return s;
}

/**
 * 取整段多行文案（HowTo.Lines 等），同样支持占位符。
 */
export function tLines(key, vars) {
  return t(key, vars);
}
