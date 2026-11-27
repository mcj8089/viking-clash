/**
 * src/ui/ui.js — 全部 DOM 界面（开屏 / 主菜单 / 卡组 / HUD / 结算 / 弹窗）
 * ------------------------------------------------------------------
 * 界面层次（#ui 根节点内互斥切换）：
 *   boot(开屏) → menu(主菜单+竞技场选择) / deckEditor(卡组编辑) /
 *   battle HUD(战斗) → result(结算+分享) / pause(暂停) / howto(玩法)
 * 拖拽出兵：手牌卡 pointer 事件 → 逻辑坐标 → battle.playerPlay()
 */

import { t } from "../core/i18n.js";
import { cardIconURL } from "../art/cards.js";
import { Painter } from "../art/sprites.js";

const ALL_CARDS = () => Object.keys(window.GAME_CONFIG.cards);

export class UI {
  /**
   * @param {HTMLElement} root #ui 容器
   * @param {object} sys { audio, save, ads, sdk, assets, canvas }
   */
  constructor(root, sys) {
    this.root = root;
    this.audio = sys.audio;
    this.save = sys.save;
    this.ads = sys.ads;
    this.sdk = sys.sdk;
    this.canvas = sys.canvas;
    this.battle = null;          // 当前战斗实例（main.js 注入）
    this.selectedCard = -1;      // 点选待部署的手牌下标（-1 = 未选中）
    // 注意：构造时 save 可能尚未注入（main.js 在构造后才补赋值），
    // 这里只给默认值，真实进度在 showMenu() 里从存档同步。
    this.selectedLevel = 1;
    this.paused = false;
    this._crownImg = null;       // 皇冠图标（canvas 生成 dataURL）
    this._elixirImg = null;
    this._onMenuShown = null;

    // 广告遮罩绑定：构造时 ads 可能尚未注入（main.js 后补赋值），
    // 这里判空处理，ads 就绪后由 main.js 调用 bindAdsOverlay() 完成绑定。
    if (this.ads) this.bindAdsOverlay();

    // 画布侧的"点选部署"监听：整个生命周期只绑定一次
    // （若放进 _bindDrag，每次开局都会重复绑定，导致一次点击出多张牌）
    this._bindCanvasDeploy();
  }

  /** 客户端坐标 → 480x640 画布逻辑坐标（画布全屏铺满，需先减去战场子区域偏移） */
  _toLogic(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const v = window.__VC_VIEW || { s: 1, offX: 0, offY: 0 };
    return {
      x: (clientX - r.left - v.offX) / v.s,
      y: (clientY - r.top - v.offY) / v.s,
    };
  }

  /**
   * 点选模式第二步：卡片选中后，点击战场任意合法位置即可部署。
   * 监听绑定在画布上且只绑一次；运行时通过 this.hud / this.selectedCard 取当前状态。
   */
  _bindCanvasDeploy() {
    const ghostOf = () => this.hud?.querySelector(".deploy-ghost");

    this.canvas.addEventListener("pointerdown", (e) => {
      if (this.selectedCard < 0 || !this.battle || this.paused) return;
      const idx = this.selectedCard;
      const pt = this._toLogic(e.clientX, e.clientY);
      const ok = this.battle.playerPlay(idx, pt.x, pt.y);
      const ghost = ghostOf();
      if (ghost) ghost.style.display = "none";
      if (ok) {
        this._clearSelected();
        this.audio?.play("deploy");
        this.renderHand();
      } else {
        // 落点非法（敌方半场等）：保持选中，让玩家重新选择位置
        if (this.battle) this.battle.drag = null;
      }
    });

    // 选中态下，指针在战场上移动时同步显示部署预览 ghost
    this.canvas.addEventListener("pointermove", (e) => {
      if (this.selectedCard < 0 || !this.battle || this.paused) return;
      const id = this.battle.deck.hand[this.selectedCard];
      const ghost = ghostOf();
      if (!ghost || !id) return;
      ghost.src = cardIconURL(id);
      ghost.style.display = "block";
      this._moveGhost(e, this._toLogic, ghost, id);
    });

    this.canvas.addEventListener("pointerup", () => {
      if (this.selectedCard < 0 || !this.battle) return;
      const ghost = ghostOf();
      if (ghost) ghost.style.display = "none";
      if (this.battle.drag) this.battle.drag = null;
    });
  }

  /** 把广告遮罩回调挂到 Ads 实例上（ads.js 通过 overlay.show/hide 控制遮罩） */
  bindAdsOverlay() {
    if (!this.ads) return;
    this.ads.overlay = {
      show: (label) => this.showAdOverlay(label),
      hide: () => this.hideAdOverlay(),
    };
  }

  /* ============================================================
   * 基础工具
   * ============================================================ */
  el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /** 清空并返回根节点 */
  _clearRoot() {
    this.root.innerHTML = "";
    return this.root;
  }

  /** 点击音效统一挂接 */
  _bindSfx(node) {
    node.addEventListener("pointerdown", () => this.audio?.play("ui_click"));
    return node;
  }

  /* ============================================================
   * 全屏切换（Fullscreen API）
   * ============================================================ */
  /** 当前是否处于全屏 */
  isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  /** 进入 / 退出全屏（Safari 兼容 webkit 前缀；无用户手势时浏览器会拒绝，静默降级） */
  toggleFullscreen() {
    const doc = document;
    const el = doc.documentElement;
    try {
      if (this.isFullscreen()) {
        const r = (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc);
        r?.catch?.(() => {});
      } else {
        const r = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
        r?.catch?.(() => {});
      }
    } catch { /* 全屏不可用（如 iframe 未授权）时静默忽略 */ }
  }

  /**
   * 生成全屏切换按钮（菜单顶栏 / 战斗 HUD 通用）。
   * 图标随全屏状态自动切换（⛶ 进入 / ⤢ 退出）。
   */
  makeFsBtn(cls) {
    const btn = this._bindSfx(this.el("button", cls, this.isFullscreen() ? "⤢" : "⛶"));
    btn.title = t("Menu.Fullscreen");
    btn.addEventListener("click", () => this.toggleFullscreen());
    // 全屏状态变化时统一刷新所有全屏按钮图标
    this._fsBtns = this._fsBtns || new Set();
    this._fsBtns.add(btn);
    if (!this._fsBound) {
      this._fsBound = true;
      const evName = "onfullscreenchange" in document ? "fullscreenchange" : "webkitfullscreenchange";
      document.addEventListener(evName, () => {
        const icon = this.isFullscreen() ? "⤢" : "⛶";
        (this._fsBtns || []).forEach((b) => { b.textContent = icon; });
      });
    }
    return btn;
  }

  /** 清除手牌点选状态 */
  _clearSelected() {
    this.selectedCard = -1;
    if (this.hud) this.hud.querySelectorAll(".hud-card.selected").forEach((c) => c.classList.remove("selected"));
    if (this.battle) this.battle.drag = null;
  }

  /** 生成皇冠 / 圣水图标 dataURL（canvas 程序化绘制） */
  _icons() {
    if (this._crownImg) return;
    // 皇冠
    const c1 = document.createElement("canvas");
    c1.width = c1.height = 48;
    new Painter(c1.getContext("2d")).crown(24, 40, 34, 30);
    this._crownImg = c1.toDataURL();
    // 圣水滴
    const c2 = document.createElement("canvas");
    c2.width = c2.height = 48;
    new Painter(c2.getContext("2d")).elixirDrop(24, 26, 13);
    this._elixirImg = c2.toDataURL();
  }

  /* ============================================================
   * 开屏：站点 → 健康忠告 → 加载进度条
   * ============================================================ */
  showBoot() {
    this._icons();
    const root = this._clearRoot();
    const boot = this.el("div", "boot");
    boot.innerHTML = `
      <div class="boot-site">${t("Boot.Site")}</div>
      <div class="boot-advice">${t("Boot.Advice")}</div>
      <div class="boot-bar"><div class="boot-fill"></div></div>
      <div class="boot-tip">${t("Boot.Loading")}</div>
    `;
    root.appendChild(boot);
    this.bootEl = boot;
    this.bootFill = boot.querySelector(".boot-fill");
    this.bootTip = boot.querySelector(".boot-tip");
  }

  /** 开屏进度（0~1） */
  setBootProgress(p, tip) {
    if (this.bootFill) this.bootFill.style.width = Math.round(p * 100) + "%";
    if (tip && this.bootTip) this.bootTip.textContent = tip;
  }

  hideBoot() {
    if (this.bootEl) {
      this.bootEl.classList.add("hide");
      setTimeout(() => this.bootEl?.remove(), 600);
      this.bootEl = null;
    }
  }

  /* ============================================================
   * 转场幕布
   * ============================================================ */
  wipeTo(switchFn) {
    const w = this.el("div", "wipe on in");
    w.appendChild(this.el("div", "leaf"));
    this.root.appendChild(w);
    setTimeout(() => {
      switchFn();
      w.classList.remove("in");
      w.classList.add("out");
      setTimeout(() => w.remove(), 460);
    }, 440);
  }

  /* ============================================================
   * 主菜单
   * ============================================================ */
  showMenu() {
    this.battle = null;
    this.paused = false;
    // 从存档同步玩家进度（上次游玩的关卡作为默认选中关）
    if (this.save && this.save.data) {
      this.selectedLevel = Math.max(1, this.save.data.level || 1);
    }
    this._icons();
    const root = this._clearRoot();
    const s = this.save.data;

    const menu = this.el("div", "screen menu-screen");

    /* —— 顶栏：奖杯 + 声音 —— */
    const top = this.el("div", "topbar");
    const chip = this.el("div", "trophy-chip");
    chip.innerHTML = `<img src="${this._crownImg}" alt="trophy"/><span>${s.trophies}</span>`;
    top.appendChild(chip);
    const soundBtn = this._bindSfx(this.el("button", "vk-btn small sound-btn",
      (s.settings.sound ? "🔊" : "🔇") + " " + t("Menu.Sound")));
    soundBtn.addEventListener("click", () => {
      const on = !s.settings.sound;
      this.save.setSetting("sound", on);
      this.save.setSetting("music", on);
      this.audio?.setMuted(!on);
      soundBtn.innerHTML = (on ? "🔊" : "🔇") + " " + t("Menu.Sound");
    });
    top.appendChild(soundBtn);
    // 全屏切换按钮（菜单右上）
    top.appendChild(this.makeFsBtn("vk-btn red fs-btn"));
    menu.appendChild(top);

    /* —— 标题 —— */
    const title = this.el("div", "menu-title");
    title.innerHTML = `
      <div class="menu-title-main">${t("Menu.Title")}</div>
      <div class="menu-title-sub">${t("Menu.Subtitle")}</div>
    `;
    menu.appendChild(title);

    /* —— 竞技场选择（横向滚动 10 关）—— */
    const arenaWrap = this.el("div", "arena-row");
    for (const lv of window.GAME_LEVELS) {
      const unlocked = this.save.isLevelUnlocked(lv);
      const cell = this.el("div", "arena-cell" + (unlocked ? "" : " locked") + (lv.id === this.selectedLevel ? " current" : ""));
      const bossTag = lv.boss ? '<div class="arena-boss">BOSS</div>' : "";
      cell.innerHTML = `
        ${bossTag}
        <div class="arena-num">${lv.id}</div>
        <div class="arena-name">${t("AI." + lv.ai)}</div>
        ${unlocked
          ? `<div class="arena-trophy">🏆 ${lv.trophyWin}</div>`
          : `<div class="arena-lock">🔒<span>${t("Menu.Locked", { n: lv.unlock })}</span></div>`}
      `;
      this._bindSfx(cell);
      cell.addEventListener("click", () => {
        if (!unlocked) return;
        this.selectedLevel = lv.id;
        // 重渲染当前态
        this._refreshArenaRow(menu);
      });
      arenaWrap.appendChild(cell);
    }
    menu.appendChild(arenaWrap);

    /* —— 出战卡组预览条 —— */
    const deckStrip = this.el("div", "deck-strip");
    const deckTitle = this.el("div", "deck-strip-title");
    deckTitle.innerHTML = `<span>${t("Menu.BestDeck")}</span><button class="vk-btn small blue">${t("Menu.Edit")}</button>`;
    this._bindSfx(deckTitle.querySelector("button"));
    deckTitle.querySelector("button").addEventListener("click", () => this.wipeTo(() => this.showDeckEditor()));
    deckStrip.appendChild(deckTitle);
    const strip = this.el("div", "deck-strip-cards");
    const deck = this.save.getDeck() || window.GAME_CONFIG.deck.default;
    for (const id of deck) {
      const c = this.el("div", "strip-card");
      c.innerHTML = `<img src="${cardIconURL(id)}" alt="${id}"/>`;
      strip.appendChild(c);
    }
    deckStrip.appendChild(strip);
    menu.appendChild(deckStrip);

    /* —— 主按钮 —— */
    const btns = this.el("div", "menu-btns");
    const battleBtn = this._bindSfx(this.el("button", "vk-btn green menu-battle", "⚔ " + t("Menu.Battle")));
    battleBtn.addEventListener("click", () => {
      this.wipeTo(() => this.onStartBattle?.(this.selectedLevel));
    });
    btns.appendChild(battleBtn);

    const row = this.el("div", "menu-row");
    const deckBtn = this._bindSfx(this.el("button", "vk-btn", "🃏 " + t("Menu.Deck")));
    deckBtn.addEventListener("click", () => this.wipeTo(() => this.showDeckEditor()));
    const howBtn = this._bindSfx(this.el("button", "vk-btn", "❓ " + t("Menu.HowTo")));
    howBtn.addEventListener("click", () => this.showHowTo());
    row.appendChild(deckBtn);
    row.appendChild(howBtn);
    btns.appendChild(row);
    menu.appendChild(btns);

    root.appendChild(menu);
  }

  /** 刷新竞技场行选中态 */
  _refreshArenaRow(menu) {
    menu.querySelectorAll(".arena-cell").forEach((cell, i) => {
      cell.classList.toggle("current", window.GAME_LEVELS[i].id === this.selectedLevel);
    });
  }

  /* ============================================================
   * 玩法说明弹窗
   * ============================================================ */
  showHowTo() {
    const m = this.el("div", "screen dim");
    const panel = this.el("div", "vk-panel modal");
    panel.innerHTML = `<h2>${t("HowTo.Title")}</h2>
      <div class="howto-lines">${t("HowTo.Lines").split("\n").map((l) => `<p>${l}</p>`).join("")}</div>`;
    const ok = this._bindSfx(this.el("button", "vk-btn green", t("Misc.OK")));
    ok.style.display = "block";
    ok.style.margin = "14px auto 0";
    ok.addEventListener("click", () => m.remove());
    panel.appendChild(ok);
    m.appendChild(panel);
    this.root.appendChild(m);
  }

  /* ============================================================
   * 卡组编辑器
   * ============================================================ */
  showDeckEditor() {
    const root = this._clearRoot();
    const scr = this.el("div", "screen deck-screen");
    const panel = this.el("div", "vk-panel modal deck-modal");

    const state = {
      deck: (this.save.getDeck() || window.GAME_CONFIG.deck.default).slice(),
      selectedSlot: 0,
    };

    const render = () => {
      panel.innerHTML = `
        <h2>${t("Deck.Title")}</h2>
        <div class="deck-avg">${t("Deck.AvgElixir")}: <b>${avg(state.deck)}</b> 💧</div>
        <div class="deck-slots"></div>
        <h3 class="deck-h3">${t("Deck.Collection")}</h3>
        <p class="deck-hint">${t("Deck.Hint")}</p>
        <div class="card-grid collection"></div>
      `;
      // —— 卡组槽（8）——
      const slots = panel.querySelector(".deck-slots");
      const gridS = this.el("div", "card-grid");
      state.deck.forEach((id, i) => {
        const cell = this.el("div", "card-cell" + (i === state.selectedSlot ? " selected" : ""));
        cell.innerHTML = `<img src="${cardIconURL(id)}" alt="${id}"/>`;
        this._bindSfx(cell);
        cell.addEventListener("click", () => {
          state.selectedSlot = i;
          render();
        });
        gridS.appendChild(cell);
      });
      slots.appendChild(gridS);
      // —— 收藏（全部卡）——
      const col = panel.querySelector(".collection");
      for (const id of ALL_CARDS()) {
        const cell = this.el("div", "card-cell");
        cell.innerHTML = `<img src="${cardIconURL(id)}" alt="${id}"/>`;
        this._bindSfx(cell);
        cell.addEventListener("click", () => {
          // 与选中槽位交换（同卡已存在则先移除旧位置）
          const existIdx = state.deck.indexOf(id);
          if (existIdx >= 0) {
            // 已在卡组：与选中槽互换位置
            [state.deck[state.selectedSlot], state.deck[existIdx]] = [state.deck[existIdx], state.deck[state.selectedSlot]];
          } else {
            state.deck[state.selectedSlot] = id;
            state.selectedSlot = Math.min(7, state.selectedSlot + 1);
          }
          render();
        });
        col.appendChild(cell);
      }
    };
    render();

    /* —— 底部按钮 —— */
    const btnRow = this.el("div", "deck-btnrow");
    const done = this._bindSfx(this.el("button", "vk-btn green", t("Deck.Done")));
    done.addEventListener("click", () => {
      if (state.deck.length !== 8) { this.toast(t("Deck.MustEight")); return; }
      this.save.setDeck(state.deck);
      this.wipeTo(() => this.showMenu());
    });
    const home = this._bindSfx(this.el("button", "vk-btn", t("Deck.Home")));
    home.addEventListener("click", () => this.wipeTo(() => this.showMenu()));
    btnRow.appendChild(done);
    btnRow.appendChild(home);
    panel.appendChild(btnRow);

    scr.appendChild(panel);
    root.appendChild(scr);
  }

  /* ============================================================
   * 战斗 HUD
   * ============================================================ */
  showBattleHud(levelCfg) {
    const root = this._clearRoot();
    const hud = this.el("div", "hud active");
    hud.innerHTML = `
      <div class="hud-top">
        <div class="hud-timer"><span class="hud-timer-label">${t("Battle.Time")}</span><span class="hud-time">3:00</span></div>
      </div>
      <div class="hud-crowns mine"></div>
      <div class="hud-crowns enemy"></div>
      <button class="vk-btn red hud-pause">⏸</button>
      <div class="hud-announce"></div>
      <div class="hud-deck">
        <div class="hud-deck-row">
          <div class="hud-cards"></div>
        </div>
        <div class="hud-mana">
          <div class="hud-mana-fill"></div>
          <div class="hud-mana-text"></div>
        </div>
      </div>
      <img class="deploy-ghost" alt=""/>
    `;
    root.appendChild(hud);
    this.hud = hud;
    this.selectedCard = -1;

    // 皇冠槽（我方 3 + 敌方 3）
    for (let i = 0; i < 3; i++) {
      hud.querySelector(".hud-crowns.mine").appendChild(this.el("img", "crown-slot"));
      hud.querySelector(".hud-crowns.enemy").appendChild(this.el("img", "crown-slot"));
    }
    this._setCrownImgs();
    this.updateCrowns({ blue: 0, red: 0 });

    // 对手信息条（顶部计时下方）
    const vs = this.el("div", "hud-vs");
    vs.innerHTML = `<span class="vs-blue">${t("Menu.Title")}</span><b>${t("Battle.Vs")}</b><span class="vs-red">${t("AI." + levelCfg.ai)}</span>`;
    hud.querySelector(".hud-top").appendChild(vs);

    // 暂停
    this._bindSfx(hud.querySelector(".hud-pause"));
    hud.querySelector(".hud-pause").addEventListener("click", () => this.showPause());

    // 全屏切换（战斗 HUD 右上角，与暂停键对称）
    hud.appendChild(this.makeFsBtn("vk-btn red hud-fs"));

    // 手牌渲染
    this.renderHand();

    // 拖拽出兵
    this._bindDrag();
  }

  /** 渲染手牌 4 张 + 下一张预览 */
  renderHand() {
    if (!this.hud || !this.battle) return;
    const wrap = this.hud.querySelector(".hud-cards");
    // 移除旧的"下一张"预览（它插在 grid 之前的行首，不在 wrap 内）
    this.hud.querySelectorAll(".hud-card.next").forEach((n) => n.remove());
    wrap.innerHTML = "";
    const deck = this.battle.deck;
    deck.hand.forEach((id, i) => {
      const card = this.el("div", "hud-card");
      card.dataset.idx = i;
      card.innerHTML = `
        <img draggable="false" src="${cardIconURL(id)}" alt="${id}"/>
        <span class="hud-cost">${this.battle.cardCost(id)}</span>
      `;
      wrap.appendChild(card);
    });
    // 下一张预览：插到手牌行行首（flex 布局独立占位，不与手牌重叠）
    const next = this.el("div", "hud-card next");
    next.innerHTML = `<img draggable="false" src="${cardIconURL(deck.queue[0])}" alt="next"/>`;
    wrap.parentNode.insertBefore(next, wrap);
    this._refreshAfford();
  }

  /** 圣水不足的卡置灰 */
  _refreshAfford() {
    if (!this.hud || !this.battle) return;
    this.hud.querySelectorAll(".hud-card:not(.next)").forEach((c) => {
      const id = this.battle.deck.hand[+c.dataset.idx];
      const ok = this.battle.manaBlue >= this.battle.cardCost(id);
      c.classList.toggle("unaffordable", !ok);
    });
    // 圣水条
    const mana = this.battle.manaBlue;
    const max = window.GAME_CONFIG.mana.max;
    this.hud.querySelector(".hud-mana-fill").style.width = (mana / max) * 100 + "%";
    this.hud.querySelector(".hud-mana-text").textContent = Math.floor(mana) + " / " + max;
  }

  /**
   * 手牌出兵交互（HUD 侧）：支持两种操作方式
   *   1) 拖拽：按住卡片拖到战场松手部署（pointer capture 保证拖出 HUD 也能收到抬起事件）
   *   2) 点选：轻点卡片选中（金色高亮）→ 再点战场部署（画布侧监听见 _bindCanvasDeploy）
   */
  _bindDrag() {
    const hud = this.hud;
    const ghost = hud.querySelector(".deploy-ghost");
    let dragIdx = -1;       // 当前拖拽中的手牌下标
    let downX = 0, downY = 0; // 按下起点（判断"轻点"还是"拖拽"）

    hud.addEventListener("pointerdown", (e) => {
      const cardEl = e.target.closest(".hud-card:not(.next)");
      if (!cardEl || !this.battle || this.paused) return;
      // 换手牌前先清掉上一次的点选态
      this._clearSelected();
      dragIdx = +cardEl.dataset.idx;
      downX = e.clientX; downY = e.clientY;
      const id = this.battle.deck.hand[dragIdx];
      if (!id) return;
      const def = window.GAME_CONFIG.cards[id];
      if (this.battle.manaBlue < this.battle.cardCost(id)) { dragIdx = -1; return; }
      // 捕获指针：后续 move/up 即使移出 HUD 也派发回 hud，避免"拖丢"
      try { hud.setPointerCapture(e.pointerId); } catch { /* 旧浏览器忽略 */ }
      cardEl.classList.add("dragging");
      ghost.src = cardIconURL(id);
      ghost.style.display = "block";
      this.audio?.play("card_pick");
      this.battle.drag = { x: null, y: null, valid: false, spell: def.type === "spell" };
      this._moveGhost(e, this._toLogic, ghost, id);
      e.preventDefault();
    });

    hud.addEventListener("pointermove", (e) => {
      if (dragIdx < 0) return;
      this._moveGhost(e, this._toLogic, ghost, this.battle.deck.hand[dragIdx]);
    });

    const finish = (e) => {
      if (dragIdx < 0) return;
      const idx = dragIdx;
      const cardEl = hud.querySelector('.hud-card[data-idx="' + idx + '"]');
      cardEl?.classList.remove("dragging");
      // 轻点（几乎无位移）→ 进入"点选待部署"模式，不立即出牌
      if (Math.hypot(e.clientX - downX, e.clientY - downY) < 10) {
        if (this.selectedCard === idx) {
          // 再次轻点同一张 = 取消选中
          this._clearSelected();
        } else {
          this._clearSelected();
          this.selectedCard = idx;
          cardEl?.classList.add("selected");
        }
        dragIdx = -1;
        ghost.style.display = "none";
        if (this.selectedCard < 0 && this.battle) this.battle.drag = null;
        return;
      }
      // 拖拽部署：以抬起位置为落点
      dragIdx = -1;
      ghost.style.display = "none";
      hud.querySelectorAll(".hud-card").forEach((c) => c.classList.remove("dragging"));
      const pt = this._toLogic(e.clientX, e.clientY);
      const ok = this.battle?.playerPlay(idx, pt.x, pt.y);
      this.battle.drag = null;
      if (ok) this.renderHand();
    };
    hud.addEventListener("pointerup", finish);
    hud.addEventListener("pointercancel", () => {
      dragIdx = -1;
      ghost.style.display = "none";
      hud.querySelectorAll(".hud-card").forEach((c) => c.classList.remove("dragging"));
      if (this.battle) this.battle.drag = null;
    });
  }

  _moveGhost(e, toLogic, ghost, id) {
    if (!id || !this.battle) return;
    const pt = toLogic(e.clientX, e.clientY);
    const def = window.GAME_CONFIG.cards[id];
    const valid = def.type === "spell" ? pt.x > 0 : this.battle.canDeployAt(pt.x, pt.y);
    if (this.battle.drag) {
      this.battle.drag.x = pt.x;
      this.battle.drag.y = pt.y;
      this.battle.drag.valid = valid;
    }
    ghost.style.left = e.clientX - this.root.getBoundingClientRect().left + "px";
    ghost.style.top = e.clientY - this.root.getBoundingClientRect().top + "px";
    ghost.classList.toggle("invalid", !valid);
  }

  /* ---------- HUD 运行时刷新（主循环每帧调用） ---------- */
  tickBattle() {
    if (!this.hud || !this.battle || this.battle.phase === "over") return;
    const b = this.battle;
    // 计时
    const bt = window.GAME_CONFIG.battle;
    let left;
    if (b.phase === "preroll") left = bt.durationSec;
    else if (b.phase === "sudden") left = b.suddenT;
    else left = Math.max(0, bt.durationSec - b.time);
    const mm = Math.floor(left / 60), ss = Math.floor(left % 60);
    const timeEl = this.hud.querySelector(".hud-time");
    if (timeEl) {
      timeEl.textContent = `${mm}:${String(ss).padStart(2, "0")}`;
      timeEl.classList.toggle("urgent", b.phase === "sudden" || left < 15);
    }
    this._refreshAfford();
  }

  /** 皇冠计分刷新 */
  updateCrowns(crowns) {
    if (!this.hud) return;
    const mine = this.hud.querySelectorAll(".hud-crowns.mine .crown-slot");
    const enemy = this.hud.querySelectorAll(".hud-crowns.enemy .crown-slot");
    mine.forEach((img, i) => img.classList.toggle("lit", i < crowns.blue));
    enemy.forEach((img, i) => img.classList.toggle("lit", i < crowns.red));
  }

  /** 中央公告 */
  announce(key, dur = 1.5) {
    if (!this.hud) return;
    const a = this.hud.querySelector(".hud-announce");
    if (!a) return;
    a.textContent = t(key);
    a.classList.remove("show");
    void a.offsetWidth; // 重启动画
    a.style.animationDuration = Math.max(1, dur) + "s";
    a.classList.add("show");
  }

  /** BOSS 登场公告 */
  bossIncoming() {
    this.announce("Battle.BossIncoming", 2.2);
  }

  /** 轻提示 */
  toast(msg) {
    const old = this.root.querySelector(".vk-toast");
    if (old) old.remove();
    const tt = this.el("div", "vk-toast", msg);
    this.root.appendChild(tt);
    setTimeout(() => tt.remove(), 1600);
  }

  /* ============================================================
   * 暂停
   * ============================================================ */
  showPause() {
    if (!this.battle || this.battle.phase === "over") return;
    this.paused = true;
    this._clearSelected(); // 暂停时清掉点选待部署状态
    this.audio?.play("ui_click");
    const m = this.el("div", "screen dim");
    const panel = this.el("div", "vk-panel modal");
    panel.innerHTML = `<h2>${t("Battle.Pause")}</h2><p class="pause-tip">${t("Battle.PausedTip")}</p>`;
    const resume = this._bindSfx(this.el("button", "vk-btn green", "▶ " + t("Battle.Resume")));
    resume.style.margin = "6px auto";
    resume.style.display = "flex";
    resume.addEventListener("click", () => { m.remove(); this.paused = false; });
    const quit = this._bindSfx(this.el("button", "vk-btn red", t("Battle.Quit")));
    quit.style.margin = "6px auto";
    quit.style.display = "flex";
    quit.addEventListener("click", () => {
      m.remove();
      this.paused = false;
      this.battle?.finish("red"); // 投降 = 判负
    });
    panel.appendChild(resume);
    panel.appendChild(quit);
    m.appendChild(panel);
    this.root.appendChild(m);
  }

  /* ============================================================
   * 结算 + 社媒分享
   * ============================================================ */
  showResult(result, cb) {
    const root = this._clearRoot();
    this.hud = null;
    const m = this.el("div", "screen dim");
    const panel = this.el("div", "vk-panel modal result-panel");

    const titleKey = result.draw ? "Result.Draw" : result.win ? "Result.Victory" : "Result.Defeat";
    let crownsHtml = "";
    for (let i = 0; i < 3; i++) {
      crownsHtml += `<img src="${this._crownImg}" class="${i < result.crowns ? "lit" : ""}" style="animation-delay:${0.15 + i * 0.18}s"/>`;
    }
    panel.innerHTML = `
      <h2 class="${result.win ? "win" : result.draw ? "" : "lose"}">${t(titleKey)}</h2>
      <div class="result-score">${result.crowns} : ${result.oppCrowns}</div>
      <div class="result-crowns">${crownsHtml}</div>
      <div class="result-trophy">
        <img src="${this._crownImg}"/>
        <span class="${result.trophyDelta >= 0 ? "gain" : "loss"}">${result.trophyDelta >= 0 ? "+" : ""}${result.trophyDelta}</span>
        <span class="result-trophy-label">${t("Result.Trophy")}</span>
        ${result.doubled ? `<b class="doubled">${t("Result.Doubled")}</b>` : ""}
      </div>
    `;

    // 按钮行
    const btns = this.el("div", "result-btns");
    const next = this._bindSfx(this.el("button", "vk-btn green", "⚔ " + t("Result.Next")));
    next.addEventListener("click", () => { m.remove(); cb.onNext?.(); });
    const home = this._bindSfx(this.el("button", "vk-btn", t("Result.Home")));
    home.addEventListener("click", () => { m.remove(); cb.onHome?.(); });
    btns.appendChild(next);
    btns.appendChild(home);
    panel.appendChild(btns);

    // 双倍奖杯（激励视频）
    if (result.win && !result.doubled) {
      const dbl = this._bindSfx(this.el("button", "vk-btn blue result-double", "▶ " + t("Result.DoubleTrophy")));
      dbl.addEventListener("click", async () => {
        const granted = await this.ads.showRewarded("doubleTrophy");
        if (granted) {
          result.trophyDelta *= 2;
          result.doubled = true;
          // 基础胜负已在 main.js 结算；此处只补发翻倍差额
          this.save.applyTrophyDelta(result.levelCfg.trophyWin);
          dbl.remove();
          panel.querySelector(".result-trophy .gain").textContent = "+" + result.trophyDelta;
          this.toast(t("Result.Doubled"));
        }
      });
      panel.appendChild(dbl);
    }

    // 分享战绩
    const share = this._bindSfx(this.el("button", "vk-btn small result-share", "📣 " + t("Result.Share")));
    share.addEventListener("click", () => this.showShareModal(result));
    panel.appendChild(share);

    m.appendChild(panel);
    root.appendChild(m);
  }

  /** 分享弹窗：昵称（可选）→ 生成文案 → 5 平台 */
  showShareModal(result) {
    const m = this.el("div", "screen dim");
    const panel = this.el("div", "vk-panel modal");
    panel.innerHTML = `
      <h2>${t("Result.ShareTitle")}</h2>
      <input class="vk-input" maxlength="24" placeholder="${t("Result.NamePlaceholder")}" value="${this.save.data.name || ""}"/>
      <div class="share-row"></div>
    `;
    const input = panel.querySelector(".vk-input");

    const buildText = () => {
      const name = input.value.trim();
      this.save.setName(name);
      const key = name ? "Share.Text" : "Share.TextNoName";
      return t(key, {
        name,
        opp: t("AI." + result.levelCfg.ai),
        myCrowns: result.crowns,
        oppCrowns: result.oppCrowns,
        crowns: result.crowns,
      }) + " #VikingClash pipygames.com";
    };

    // 五大平台分享按钮
    const platforms = [
      { id: "facebook", url: (txt) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.origin)}&quote=${encodeURIComponent(txt)}` },
      { id: "reddit", url: (txt) => `https://www.reddit.com/submit?url=${encodeURIComponent(location.origin)}&title=${encodeURIComponent(txt)}` },
      { id: "tiktok", url: () => `https://www.tiktok.com/` },
      { id: "instagram", url: () => `https://www.instagram.com/` },
      { id: "youtube", url: () => `https://www.youtube.com/` },
    ];
    const row = panel.querySelector(".share-row");
    for (const p of platforms) {
      const b = this.el("button", "share-btn pf-" + p.id);
      b.title = p.id;
      b.innerHTML = `<span class="pf-icon">${SHARE_GLYPH[p.id] || p.id[0].toUpperCase()}</span>`;
      b.addEventListener("click", async () => {
        const txt = buildText();
        // 无网页分享接口的平台：复制文案后打开平台
        try {
          if (navigator.clipboard) await navigator.clipboard.writeText(txt);
        } catch { /* 忽略 */ }
        window.open(p.url(txt), "_blank");
        this.toast("✓ " + txt.slice(0, 40) + "…");
        m.remove();
      });
      row.appendChild(b);
    }

    const close = this._bindSfx(this.el("button", "vk-btn small", t("Misc.Close")));
    close.style.margin = "14px auto 0";
    close.style.display = "flex";
    close.addEventListener("click", () => m.remove());
    panel.appendChild(close);
    m.appendChild(panel);
    this.root.appendChild(m);
  }

  /* ============================================================
   * 遮罩类
   * ============================================================ */

  /** 域名锁遮罩（main.js 调用） */
  showDomainLock() {
    const m = this.el("div", "screen dim domain-lock");
    m.style.zIndex = "999";
    m.innerHTML = `
      <div class="vk-panel modal">
        <h2>⚠ Unauthorized Domain</h2>
        <p class="domain-msg">This game only runs on pipygames.com.<br/>Redirecting in <b class="domain-sec">3</b>s…</p>
      </div>`;
    this.root.appendChild(m);
    this.domainSecEl = m.querySelector(".domain-sec");
  }

  updateDomainLock(secLeft) {
    if (this.domainSecEl) this.domainSecEl.textContent = Math.ceil(secLeft / 1000);
  }

  /** 广告遮罩（ads.js overlay 绑定） */
  showAdOverlay(label) {
    const old = this.root.querySelector(".ad-overlay");
    if (old) old.remove();
    const o = this.el("div", "screen dim ad-overlay");
    o.style.zIndex = "998";
    o.innerHTML = `<div class="ad-box">${window.ADS_CONFIG?.mockText || "Ad playing…"}<div class="ad-label">${label || ""}</div></div>`;
    this.root.appendChild(o);
  }

  hideAdOverlay() {
    this.root.querySelector(".ad-overlay")?.remove();
  }

  /* ---------- 内部小工具 ---------- */
  _setCrownImgs() {
    if (!this.hud) return;
    this.hud.querySelectorAll(".crown-slot").forEach((img) => { img.src = this._crownImg; });
  }
}

/* 卡组平均费 */
function avg(deck) {
  const defs = window.GAME_CONFIG.cards;
  return (deck.reduce((a, id) => a + ((defs[id] || {}).mana || 0), 0) / Math.max(1, deck.length)).toFixed(1);
}

/* 平台图标（emoji 占位，避免外链） */
const SHARE_GLYPH = {
  facebook: "f",
  reddit: "👽",
  tiktok: "♪",
  instagram: "◎",
  youtube: "▶",
};
