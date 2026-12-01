/**
 * 纯 Web Audio API 合成的恩尼格玛机械拟真音效（零外部音频依赖）
 */
export class EnigmaAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
  }

  _ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer) {
      const length = Math.floor(this.ctx.sampleRate * 0.15);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  _clickBurst(time, freq, q, gainPeak, duration) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq, time);
    filter.Q.setValueAtTime(q, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(gainPeak, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(time);
    src.stop(time + duration + 0.01);
  }

  _thump(time, startFreq, endFreq, gainPeak, duration) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(gainPeak, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + duration + 0.01);
  }

  /**
   * 机械键帽按压 + 棘爪推动转子卡嗒声
   * steppedCount: 本次步进的转子数量 (1, 2 或 3)
   */
  playKeyPress(steppedCount = 1) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 胶木按键触底低沉撞击
    this._thump(now, 165, 58, 0.22, 0.055);
    this._clickBurst(now, 1150, 2.2, 0.16, 0.032);

    // 棘轮卡嗒声：进位转子越多，金属齿碰撞层次越明显
    for (let i = 0; i < steppedCount; i += 1) {
      const t = now + 0.018 + i * 0.022;
      this._clickBurst(t, 2400 + i * 380, 4.5, 0.14 - i * 0.02, 0.024);
      this._thump(t, 420 - i * 40, 180, 0.07, 0.025);
    }
  }

  /** 键帽弹簧复位 */
  playKeyRelease() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._clickBurst(now, 1700, 3.0, 0.06, 0.022);
  }

  /** 手动拨动黄铜转子拨轮 */
  playRotorTick() {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._clickBurst(now, 2850, 5.2, 0.16, 0.022);
    this._thump(now, 310, 120, 0.09, 0.028);
  }

  /** 插线板插拔声音 */
  playPlug(inserted = true) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (inserted) {
      this._thump(now, 220, 92, 0.16, 0.045);
      this._clickBurst(now + 0.01, 1950, 3.4, 0.12, 0.028);
    } else {
      this._clickBurst(now, 1500, 2.5, 0.1, 0.03);
      this._thump(now + 0.008, 130, 70, 0.09, 0.035);
    }
  }

  /** 木箱盒盖开合 */
  playLid(opening = true) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    this._thump(now, opening ? 110 : 140, opening ? 62 : 48, 0.18, 0.11);
    this._clickBurst(now + 0.02, opening ? 920 : 680, 1.8, 0.08, 0.05);
  }
}
