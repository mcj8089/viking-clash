/**
 * 多语言文案（英文 / 中文双语）
 * ------------------------------------------------------------------
 * - 默认语言由 defaultLang 控制（英文），游戏内不显示切换按钮；
 * - 临时调试可在 URL 加 ?lang=zh 覆盖；
 * - 运行时接口见 src/core/i18n.js：I18N.t("Game.Win")。
 */
(function (root) {
  const LOCALES = {
    en: {
      Boot: {
        Site: "pipygames.com",
        Advice: "Resist bad games, refuse pirated games.\nBeware of scams, moderate your play,\nand live a healthy life.",
        Loading: "Forging the war horns…",
        Tip: "Tip: Giants only attack towers — screen them with Warriors!"
      },
      Menu: {
        Title: "VIKING CLASH",
        Subtitle: "Real-Time Card Battle",
        Battle: "BATTLE",
        Deck: "MY DECK",
        HowTo: "HOW TO PLAY",
        Sound: "Sound",
        Fullscreen: "Fullscreen",
        Arena: "Arena",
        Locked: "Reach {n} trophies",
        BestDeck: "Battle Deck",
        Edit: "Edit"
      },
      Deck: {
        Title: "Battle Deck",
        Collection: "Card Collection",
        Hint: "Tap a collection card to swap it with the selected deck slot. Exactly 8 cards required.",
        AvgElixir: "Avg Elixir",
        Done: "CONFIRM",
        Home: "HOME",
        MustEight: "Your deck needs exactly 8 cards!"
      },
      Battle: {
        Vs: "VS",
        Time: "TIME",
        DoubleElixir: "DOUBLE ELIXIR!",
        OneMinute: "1 MINUTE LEFT!",
        SuddenDeath: "SUDDEN DEATH!",
        ExtraTime: "+60 SEC",
        FinalMinute: "FINAL MINUTE!",
        TenSeconds: "TEN SECONDS!",
        BeginIn: "Battle begins in",
        Go: "FIGHT!",
        Pause: "PAUSED",
        Resume: "RESUME",
        Quit: "SURRENDER",
        PausedTip: "The war drums are silent… for now.",
        BossIncoming: "BOSS WARLORD APPROACHES!"
      },
      Result: {
        Victory: "VICTORY!",
        Defeat: "DEFEAT",
        Draw: "DRAW",
        Crowns: "Crowns",
        Trophy: "Trophy",
        Next: "NEXT BATTLE",
        Home: "HOME",
        Share: "SHARE BATTLE",
        ShareTitle: "Brag about your conquest!",
        NamePlaceholder: "Your name (optional)",
        DoubleTrophy: "x2 TROPHIES",
        Doubled: "DOUBLED!"
      },
      HowTo: {
        Title: "How to Play",
        Lines: "- Drag cards onto your half of the arena to deploy troops.\n- Elixir refills over time; at 120s it DOUBLES.\n- Destroy more towers than the enemy in 3 minutes to win.\n- Tied at the end? Sudden death: first tower falls wins!\n- Giants ignore troops and smash only towers.\n- Beat all 10 warlords to rule the Northlands!"
      },
      Tutorial: {
        Welcome: "Welcome to the training grounds, chieftain!",
        Goal: "Drag cards below onto the grass to send troops at the enemy towers.",
        TowerHit: "Destroy enemy towers to earn crowns. Red towers first, then the King!",
        Done: "You are ready. Crush them all!"
      },
      Card: {
        archer: "Berserk Archer",
        ars: "Arrow Rain",
        warrior: "Raging Berserker",
        berserk: "Battle Frenzy",
        giant: "Defender Giant",
        bomb: "Bomb Goblin",
        fireball: "Fireball",
        freezer: "Frost Bloom",
        axeman: "Wild Axeman",
        axethrow: "Reaper Thrower",
        hammer: "Mad Hammer",
        lightning: "Sky Lightning",
        mage: "Pyromancer",
        tombcrush: "Thor's Hammer",
        boss_giant: "Doom Colossus",
        boss_king: "Viking Warlord"
      },
      Desc: {
        archer: "Ranged attacker pelting enemies with sharp arrows.",
        ars: "Arrows blot out the sun, dealing splash damage.",
        warrior: "A hired blade who cleaves foes with his sharp sword.",
        berserk: "Whips nearby allies into a frenzy — faster attacks!",
        giant: "Huge raider who only has eyes for towers.",
        bomb: "Goblin lobbing bombs that splash on impact.",
        fireball: "A blazing orb that scorchs everything in the field.",
        freezer: "A cold gust that freezes towers and units solid.",
        axeman: "Small, nimble and fast — fights like a maniac.",
        axethrow: "Killer famed for hurling axes across the field.",
        hammer: "A hammer hero with mighty swings and heavy blows.",
        lightning: "A bolt from the sky that zaps and stuns enemies.",
        mage: "A pyromancer burning her enemies with wild fire.",
        tombcrush: "A hammer from heaven that smashes and slows foes.",
        boss_giant: "Colossal war engine. Shakes the earth with every step.",
        boss_king: "The Warlord himself. Rallies escorts and enrages allies."
      },
      AI: {
        One: "Spriggan", Two: "Torko", Three: "Frosti", Four: "Sporax",
        Five: "Thrain", Six: "Loopseid", Seven: "Selja", Eight: "Skiphot",
        Nine: "Ransack", Ten: "King Bjorn"
      },
      Share: {
        Text: "{name} crushed {opp} {myCrowns}-{oppCrowns} in Viking Clash! {crowns} crowns of glory. Can you beat me?",
        TextNoName: "A chieftain crushed {opp} {myCrowns}-{oppCrowns} in Viking Clash! {crowns} crowns of glory. Can you beat me?"
      },
      Misc: {
        OK: "OK",
        Yes: "LET'S GO",
        No: "I'M A PRO",
        Cancel: "CANCEL",
        Close: "CLOSE"
      }
    },
    zh: {
      Boot: {
        Site: "pipygames.com",
        Advice: "抵制不良游戏，拒绝盗版游戏。\n注意自我保护，谨防受骗上当。\n适度游戏益脑，沉迷游戏伤身。\n合理安排时间，享受健康生活。",
        Loading: "正在锻造战争号角…",
        Tip: "小贴士：巨人只攻击箭塔——记得用战士掩护！"
      },
      Menu: {
        Title: "维京争霸",
        Subtitle: "实时卡牌对战",
        Battle: "开始战斗",
        Deck: "我的卡组",
        HowTo: "玩法说明",
        Sound: "声音",
        Fullscreen: "全屏",
        Arena: "竞技场",
        Locked: "需要 {n} 奖杯解锁",
        BestDeck: "出战卡组",
        Edit: "编辑"
      },
      Deck: {
        Title: "出战卡组",
        Collection: "卡牌收藏",
        Hint: "点击收藏卡牌即可与选中的卡组槽位交换，卡组必须恰好 8 张。",
        AvgElixir: "平均圣水",
        Done: "确 认",
        Home: "主 界 面",
        MustEight: "卡组必须恰好 8 张卡！"
      },
      Battle: {
        Vs: "对战",
        Time: "时间",
        DoubleElixir: "双倍圣水！",
        OneMinute: "最后 1 分钟！",
        SuddenDeath: "猝死加时！",
        ExtraTime: "加时 60 秒",
        FinalMinute: "最后 1 分钟！",
        TenSeconds: "最后 10 秒！",
        BeginIn: "战斗开始",
        Go: "开战！",
        Pause: "游戏暂停",
        Resume: "继续战斗",
        Quit: "放弃投降",
        PausedTip: "战鼓暂歇……养精蓄锐。",
        BossIncoming: "BOSS 领主登场！"
      },
      Result: {
        Victory: "胜 利！",
        Defeat: "失 败",
        Draw: "平 局",
        Crowns: "皇冠",
        Trophy: "奖杯",
        Next: "再战一场",
        Home: "主 界 面",
        Share: "分享战绩",
        ShareTitle: "炫耀一下你的战功！",
        NamePlaceholder: "你的昵称（可选）",
        DoubleTrophy: "奖杯翻倍",
        Doubled: "已翻倍！"
      },
      HowTo: {
        Title: "玩法说明",
        Lines: "- 将下方卡牌拖到我方场地即可部署部队。\n- 圣水随时间恢复，120 秒后变为双倍恢复。\n- 3 分钟内比对手摧毁更多箭塔即可获胜。\n- 平局进入猝死加时：先摧毁箭塔者胜！\n- 巨人无视部队，只会攻击箭塔。\n- 击败 10 位领主，统一北境！"
      },
      Tutorial: {
        Welcome: "欢迎来到训练营地，酋长！",
        Goal: "把下方的卡牌拖到草地上，向敌方箭塔发起进攻。",
        TowerHit: "摧毁敌方箭塔赢得皇冠，先打红色箭塔，再攻主塔！",
        Done: "你已经准备好了，去横扫他们吧！"
      },
      Card: {
        archer: "疯狂射手",
        ars: "万雨箭",
        warrior: "愤怒特工",
        berserk: "战斗阴霾",
        giant: "保卫者",
        bomb: "小矮人",
        fireball: "火球",
        freezer: "寒冰花",
        axeman: "狂暴者",
        axethrow: "收割者",
        hammer: "疯狂锤子",
        lightning: "闪电光",
        mage: "巫师",
        tombcrush: "雷神之锤",
        boss_giant: "末日巨人",
        boss_king: "维京领主"
      },
      Desc: {
        archer: "远程攻击者，用锋利的箭矢攻击敌人。",
        ars: "箭雨遮天蔽日，对敌人造成飞溅伤害。",
        warrior: "雇佣兵，用锋利的剑把敌人一分为二。",
        berserk: "让部队陷入疯狂，攻击速度大幅提升！",
        giant: "巨大的掠夺者，眼里只有敌方箭塔。",
        bomb: "小矮人向敌军投掷炸弹，造成飞溅伤害。",
        fireball: "炽热的火球飞溅在战场上，燃烧一切敌人。",
        freezer: "一股寒风，将箭塔和部队冻结成冰。",
        axeman: "体积小、速度快，打起架来像疯子。",
        axethrow: "以在战场上投掷斧头的暴怒而闻名。",
        hammer: "手持重锤的英雄，挥击势大力沉。",
        lightning: "一道闪电从天而降，击晕并重创敌人。",
        mage: "驱使自然之火焚烧敌人的修行法师。",
        tombcrush: "来自天堂的重锤，猛击敌人并使其减速。",
        boss_giant: "巨型战争机器，每一步都震颤大地。",
        boss_king: "领主亲征，召集护卫并激怒全军。"
      },
      AI: {
        One: "小精灵", Two: "塔科", Three: "滑溜冰", Four: "孢子虫",
        Five: "斯雷恩", Six: "循环效率", Seven: "芹菜属", Eight: "斯基普霍特",
        Nine: "劫掠者", Ten: "比约恩王"
      },
      Share: {
        Text: "{name} 在《维京争霸》中以 {myCrowns}:{oppCrowns} 击败了 {opp}！豪取 {crowns} 座皇冠，你敢来挑战吗？",
        TextNoName: "一位酋长在《维京争霸》中以 {myCrowns}:{oppCrowns} 击败了 {opp}！豪取 {crowns} 座皇冠，你敢来挑战吗？"
      },
      Misc: {
        OK: "确 定",
        Yes: "开始学习",
        No: "我是高手",
        Cancel: "取 消",
        Close: "关 闭"
      }
    }
  };

  const LANG_CONFIG = {
    defaultLang: "en",            // 默认语言：英文
    urlParam: "lang"              // 调试 URL 参数名（?lang=zh）
  };

  if (typeof window !== "undefined") {
    window.LOCALES = LOCALES;
    window.LANG_CONFIG = LANG_CONFIG;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { LOCALES, LANG_CONFIG };
  }
})(typeof window !== "undefined" ? window : globalThis);
