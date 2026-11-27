/**
 * src/core/audio.js — 音频管理
 * ------------------------------------------------------------------
 * 1) 优先加载 assets/audio/*.wav（tools/gen_audio.py AI 合成，全部原创）；
 * 2) 加载失败（file:// 直开、资源缺失）自动退回 WebAudio 实时合成兜底，
 *    保证任何环境下声音都不消失；
 * 3) 音效覆盖：UI 点击 / 出卡 / 出兵 / 塔受击 / 塔倒塌 / 皇冠 /
 *    六种法术 / 胜负结算 / BOSS 登场 / 倒计时；BGM 分 menu / battle 两轨。
 */

const BASE = "assets/audio/";

/** 需要加载的音效清单（与 gen_audio.py 输出同名对应） */
const SFX_NAMES = [
  "ui_click", "card_pick", "card_deal", "deploy",
  "tower_hit", "tower_down", "crown",
  "spell_fireball", "spell_arrows", "spell_freeze",
  "spell_lightning", "spell_berserk", "spell_tomb",
  "boss_in", "countdown", "go_fight",
  "victory", "defeat",
];
const BGM_NAMES = ["bgm_menu", "bgm_battle"];

/* ============================================================
 * WebAudio 合成兜底原语（无 WAV 时实时生成相似听感）
 * ============================================================ */
let _ctx = null;
function ctx() {
  // 无 AudioContext 环境（无头测试/老浏览器）直接抛错，由调用方静默忽略
  if (!window.AudioContext && !window.webkitAudioContext) throw new Error("no-webaudio");
  if (!_ctx) _ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (_ctx.state === "suspended") _ctx.resume();
  return _ctx;
}
/** 短促单音（无音频环境静默返回，绝不让合成异常打断游戏） */
function blip(a, f, dur, vol, type = "sine", f1 = null) {
  let c;
  try { c = ctx(); } catch { return; }
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, c.currentTime);
  if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), c.currentTime + dur);
  g.gain.setValueAtTime(vol * a, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + dur);
}
/** 琶音（多个 blip 串行） */
function arp(a, freqs, step, vol, noteDur = 0.18, type = "triangle") {
  freqs.forEach((f, i) => setTimeout(() => blip(a, f, noteDur, vol, type), i * step * 1000));
}
/** 噪声爆发（爆炸/受击） */
function noiseHit(a, dur, vol, cutoff = 1200) {
  let c;
  try { c = ctx(); } catch { return; }
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff;
  const g = c.createGain(); g.gain.value = vol * a;
  s.connect(f).connect(g).connect(c.destination); s.start();
}
/** 低频重击（战鼓/巨人脚步） */
function thump(a, f, vol) {
  let c;
  try { c = ctx(); } catch { return; }
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(f, c.currentTime);
  o.frequency.exponentialRampToValueAtTime(f * 0.5, c.currentTime + 0.22);
  g.gain.setValueAtTime(vol * a, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.26);
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + 0.28);
}

/** 音效名 → 合成函数（vol 为总音量系数） */
const SFX_SYNTH = {
  ui_click:      (a) => blip(a, 1900, 0.06, 0.22, "triangle"),
  card_pick:     (a) => { blip(a, 900, 0.05, 0.2, "square"); setTimeout(() => blip(a, 1300, 0.07, 0.18, "square"), 45); },
  card_deal:     (a) => noiseHit(a, 0.09, 0.12, 2600),
  deploy:        (a) => { thump(a, 110, 0.4); noiseHit(a, 0.14, 0.2, 700); },
  tower_hit:     (a) => { noiseHit(a, 0.1, 0.3, 900); thump(a, 90, 0.3); },
  tower_down:    (a) => { thump(a, 70, 0.7); setTimeout(() => noiseHit(a, 0.7, 0.5, 500), 90); setTimeout(() => noiseHit(a, 0.9, 0.35, 320), 320); },
  crown:         (a) => arp(a, [784, 988, 1319], 0.09, 0.3, 0.35),
  spell_fireball:(a) => { noiseHit(a, 0.5, 0.5, 900); slide(a, 320, 70, 0.55, 0.4, "sawtooth"); },
  spell_arrows:  (a) => { for (let i = 0; i < 5; i++) setTimeout(() => noiseHit(a, 0.06, 0.16, 3800), i * 55); },
  spell_freeze:  (a) => arp(a, [1568, 1245, 932, 784], 0.09, 0.2, 0.3, "sine"),
  spell_lightning:(a) => { noiseHit(a, 0.22, 0.55, 5200); blip(a, 2200, 0.18, 0.3, "sawtooth", 120); },
  spell_berserk: (a) => { arp(a, [392, 494, 587], 0.07, 0.24, 0.24, "square"); thump(a, 140, 0.3); },
  spell_tomb:    (a) => { thump(a, 95, 0.6); setTimeout(() => thump(a, 80, 0.45), 180); setTimeout(() => noiseHit(a, 0.4, 0.3, 500), 260); },
  boss_in:       (a) => { thump(a, 55, 0.8); setTimeout(() => thump(a, 55, 0.8), 300); setTimeout(() => thump(a, 50, 0.9), 600); slide(a, 90, 180, 1.0, 0.3, "sawtooth"); },
  countdown:     (a) => blip(a, 660, 0.12, 0.3, "square"),
  go_fight:      (a) => { arp(a, [523, 784], 0.08, 0.35, 0.4, "square"); thump(a, 120, 0.5); },
  victory:       (a) => arp(a, [523, 659, 784, 1046, 1319], 0.13, 0.35, 0.5),
  defeat:        (a) => arp(a, [392, 330, 262, 196], 0.16, 0.32, 0.55, "sine"),
};
/** 滑音（boss_in 使用） */
function slide(a, f0, f1, dur, vol, type = "sine") {
  blip(a, f0, dur, vol, type, f1);
}

/* ============================================================
 * 主类
 * ============================================================ */
export class AudioMgr {
  constructor() {
    this.sfxVolume = 1;
    this.musicVolume = 0.6;
    this.muted = false;
    this._buffers = new Map();  // name -> AudioBuffer（WAV 解码缓存）
    this._bgm = null;           // 当前 BGM 播放节点
    this._bgmName = null;
    this._loadWavs();
  }

  /** 异步加载全部 WAV；失败静默（合成兜底接管） */
  async _loadWavs() {
    const names = [...SFX_NAMES, ...BGM_NAMES];
    for (const n of names) {
      try {
        // dist 内联 bundle 优先（build_web.py 注入 window.__ASSET_BUNDLE__）
        const inlined = window.__ASSET_BUNDLE__ && window.__ASSET_BUNDLE__["audio/" + n + ".wav"];
        let ab = null;
        if (inlined) {
          ab = this._base64ToArrayBuffer(inlined);
        } else {
          const res = await fetch(BASE + n + ".wav");
          if (!res.ok) continue;
          ab = await res.arrayBuffer();
        }
        this._buffers.set(n, await ctx().decodeAudioData(ab));
      } catch { /* file:// 或缺失 → 合成兜底 */ }
    }
  }

  _base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  /** 静音开关（设置菜单 / 广告期间） */
  setMuted(m) {
    this.muted = m;
    this._applyBgmGain();
  }

  /** 播放一次性音效：有 WAV 用 WAV，否则实时合成（音频故障绝不打断游戏逻辑） */
  play(name) {
    if (this.muted) return;
    try {
      const buf = this._buffers.get(name);
      if (buf) {
        const c = ctx();
        const s = c.createBufferSource();
        s.buffer = buf;
        const g = c.createGain();
        g.gain.value = this.sfxVolume;
        s.connect(g).connect(c.destination);
        s.start();
      } else if (SFX_SYNTH[name]) {
        SFX_SYNTH[name](this.sfxVolume);
      }
    } catch { /* 无音频环境静默 */ }
  }

  /** BGM 切换：menu（主菜单）/ battle（战斗）；同名重复调用不重启 */
  music(name) {
    if (this._bgmName === name) return;
    this._stopBgm();
    this._bgmName = name;
    if (!name || this.muted) return;
    try {
      const buf = this._buffers.get("bgm_" + name);
      if (!buf) return; // 无素材且 BGM 不做合成兜底（避免干扰），WAV 正常后自动生效
      const c = ctx();
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      const g = c.createGain();
      g.gain.value = this.musicVolume;
      s.connect(g).connect(c.destination);
      s.start();
      this._bgm = { source: s, gain: g };
    } catch { this._bgmName = null; }
  }

  _stopBgm() {
    if (this._bgm?.source) { try { this._bgm.source.stop(); } catch { /* 已停止 */ } }
    this._bgm = null;
    this._bgmName = null;
  }

  _applyBgmGain() {
    if (this._bgm?.gain) this._bgm.gain.gain.value = this.muted ? 0 : this.musicVolume;
  }

  /** 首次用户交互后恢复 AudioContext（浏览器自动播放策略） */
  unlock() {
    try { ctx(); } catch { /* 无 AudioContext 环境 */ }
  }
}
