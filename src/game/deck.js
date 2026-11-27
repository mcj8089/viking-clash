/**
 * src/game/deck.js — 卡组与手牌循环（还原原作规则）
 * ------------------------------------------------------------------
 * - 卡组 8 张，手牌 4 张，另显示 1 张「下一张」预览；
 * - 打出手中某张后：该卡沉底，队首的下一张补进手牌（皇室式循环）；
 * - 默认卡组来自 config/game.config.js deck.default；
 * - 玩家自定义卡组存于 Save（save.getDeck()）。
 */
import { Save } from "../core/save.js";

export class Deck {
  /**
   * @param {Save} save 存档模块（读取自定义卡组）
   * @param {string[]} preset 可选覆盖卡组（AI 预设用）
   */
  constructor(save, preset = null) {
    const cfg = window.GAME_CONFIG.deck;
    const ids = preset || save.getDeck() || cfg.default;
    // 防御：卡组不足/超出 8 张时回退默认
    this.cards = (ids && ids.length === cfg.size) ? ids.slice() : cfg.default.slice();
    this.hand = this.cards.slice(0, cfg.handSize);      // 当前手牌（4）
    this.queue = this.cards.slice(cfg.handSize);        // 等待队列（4）
    this.onCycle = null; // (hand) => void 手牌变化回调（UI 刷新）
  }

  /** 打出手牌中第 i 张：循环补牌，返回卡牌 id */
  playIndex(i) {
    const id = this.hand[i];
    if (!id) return null;
    this.hand.splice(i, 1);
    const next = this.queue.shift();
    this.hand.push(next);
    this.queue.push(id);
    this.onCycle?.(this.hand);
    return id;
  }

  /** 手牌中是否存在某卡（AI 校验用） */
  has(id) {
    return this.hand.includes(id);
  }

  /** 手牌中某卡的槽位下标；不存在返回 -1 */
  indexOf(id) {
    return this.hand.indexOf(id);
  }

  /** 卡组平均圣水费用（UI 显示） */
  avgMana() {
    const defs = window.GAME_CONFIG.cards;
    const sum = this.cards.reduce((a, id) => a + ((defs[id] || {}).mana || 0), 0);
    return (sum / this.cards.length).toFixed(1);
  }
}
