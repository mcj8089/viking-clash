/**
 * src/core/save.js — 存档模块（localStorage + 校验和防篡改）
 * ------------------------------------------------------------------
 * 内容：奖杯数、当前关卡进度、卡组、玩家分享昵称、声音设置、累计统计。
 * 防护：写入时计算 djb2 校验和；有公共 SDK 时额外走 SDK.shield 基线校验，
 *       校验失败视为篡改，重置存档（防止改内存刷奖杯）。
 */
const SAVE_KEY = "viking_clash_save_v1";

/** 默认存档结构（新增字段务必在此补默认值） */
const DEFAULTS = {
  v: 1,
  trophies: 0,            // 当前奖杯数（解锁关卡的货币）
  bestTrophies: 0,        // 历史最高奖杯
  level: 1,               // 当前挑战到的关卡（1-10）
  levelsWon: {},          // { [levelId]: true } 已通关记录
  deck: null,             // 出战卡组（8 张卡 id 数组；null=用默认卡组）
  name: "",               // 玩家分享昵称（可选）
  settings: { sound: true, music: true },
  stats: { battles: 0, wins: 0, losses: 0, crowns: 0 },
};

/** djb2 字符串校验和（与公共 SDK 同算法风格） */
function checksum(obj) {
  const s = JSON.stringify(obj);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h);
}

export class Save {
  constructor() {
    this.data = this._load();
  }

  /** 读取并校验存档；损坏/被篡改时返回默认值 */
  _load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return structuredClone(DEFAULTS);
      const parsed = JSON.parse(raw);
      const body = parsed.d ?? parsed;
      const sum = parsed.c ?? checksum(body);
      if (sum !== checksum(body)) {
        console.warn("[Save] 校验和不匹配，重置存档");
        return structuredClone(DEFAULTS);
      }
      // 公共 SDK 防篡改基线（可选）
      const shield = window.GameSDK && window.GameSDK.shield;
      if (shield && shield.verify && shield.verify(body, "save").tampered) {
        console.warn("[Save] SDK shield 判定存档被篡改，重置");
        return structuredClone(DEFAULTS);
      }
      return { ...structuredClone(DEFAULTS), ...body };
    } catch {
      return structuredClone(DEFAULTS);
    }
  }

  /** 写盘（内存 → localStorage + SDK 基线） */
  flush() {
    try {
      const shield = window.GameSDK && window.GameSDK.shield;
      if (shield && shield.save) shield.save(this.data, "save");
      localStorage.setItem(SAVE_KEY, JSON.stringify({ d: this.data, c: checksum(this.data) }));
    } catch { /* 隐私模式等场景静默失败 */ }
  }

  /* ---------- 奖杯与关卡进度 ---------- */

  /** 战斗结算：胜利加奖杯 / 失败扣奖杯（不低于 0），推进关卡进度 */
  applyBattleResult(levelId, win, trophyWin, trophyLose) {
    const d = this.data;
    if (win) {
      d.trophies += trophyWin;
      d.bestTrophies = Math.max(d.bestTrophies, d.trophies);
      d.levelsWon[levelId] = true;
      // 通关后解锁下一关（levels.js 中按 unlock 奖杯数二次校验）
      const next = Math.min(10, Math.max(d.level, levelId + 1));
      if (levelId >= d.level) d.level = next;
      d.stats.wins += 1;
    } else {
      d.trophies = Math.max(0, d.trophies - trophyLose);
      d.stats.losses += 1;
    }
    d.stats.battles += 1;
    this.flush();
  }

  /** 记录本场获得皇冠数（累计统计） */
  addCrowns(n) {
    this.data.stats.crowns += n;
    this.flush();
  }

  /** 直接增减奖杯（双倍奖杯奖励补发用） */
  applyTrophyDelta(n) {
    this.data.trophies = Math.max(0, this.data.trophies + n);
    this.data.bestTrophies = Math.max(this.data.bestTrophies, this.data.trophies);
    this.flush();
  }

  /** 关卡是否已解锁：levelsWon 通关过 或 奖杯达到 unlock 门槛 */
  isLevelUnlocked(levelCfg) {
    if (this.data.levelsWon[levelCfg.id]) return true;
    return this.data.trophies >= (levelCfg.unlock || 0);
  }

  /* ---------- 卡组 ---------- */

  getDeck() {
    return this.data.deck || null; // null → game/deck.js 回退默认卡组
  }

  setDeck(ids) {
    this.data.deck = ids.slice(0, 8);
    this.flush();
  }

  /* ---------- 个人信息与设置 ---------- */

  setName(n) {
    this.data.name = String(n || "").slice(0, 24);
    this.flush();
  }

  setSetting(k, v) {
    this.data.settings[k] = v;
    this.flush();
  }

  /* ---------- 危险操作 ---------- */

  /** 清空存档（暂未暴露 UI，预留调试能力） */
  reset() {
    this.data = structuredClone(DEFAULTS);
    this.flush();
  }
}
