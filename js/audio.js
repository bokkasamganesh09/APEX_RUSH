/* ============================================================================
   APEX RUSH — Upgraded Procedural Web Audio Synthesizer
   Punchy Master Compressor, Per-Car Engine Voices (GT/JDM/V8/Hyper/F1),
   Blow-Off Valve, Backfire Pops, Gravel Rumble, Wind/Slipstream, Rain,
   Car Horn, Drift Tier Chimes, Countdown Revs & Full Synthwave Soundtrack
   ============================================================================ */

(function () {
  const CAR_ENGINE_PROFILES = {
    coupe:   { base: 62,  mult: 1.99,  sub: 0.5, cutoff: 1950, wave1: 'sawtooth', wave2: 'triangle' },
    tuner:   { base: 74,  mult: 2.02,  sub: 0.5, cutoff: 2450, wave1: 'sawtooth', wave2: 'sawtooth' },
    muscle:  { base: 46,  mult: 1.50,  sub: 0.5, cutoff: 1450, wave1: 'sawtooth', wave2: 'square'   },
    hyper:   { base: 86,  mult: 1.498, sub: 0.5, cutoff: 2700, wave1: 'sawtooth', wave2: 'triangle' },
    formula: { base: 122, mult: 1.995, sub: 1.0, cutoff: 3400, wave1: 'sawtooth', wave2: 'sawtooth' },
  };

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.compressor = null;
      this.makeupGain = null;
      this.limiter = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.musicGain = null;
      this.initialized = false;
      this.muted = false;
      this.sfxVol = 1.0;
      this.musicVol = 0.85;
      this.masterBoost = 1.4; // User-controllable loudness boost (1.0 - 2.2)
      this.noiseBuf = null;

      // Continuous loop nodes
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineSub = null;
      this.engineFilter = null;
      this.engineGain = null;

      this.turboOsc = null;
      this.turboGain = null;

      this.screechFilter = null;
      this.screechGain = null;

      this.gravelFilter = null;
      this.gravelGain = null;

      this.windFilter = null;
      this.windGain = null;

      this.nitroFilter = null;
      this.nitroGain = null;

      this.rainGain = null;

      // Police siren loop
      this.sirenOsc = null;
      this.sirenLfo = null;
      this.sirenGain = null;

      // Track state for transition SFX
      this.lastGear = 1;
      this.wasNitro = false;
      this.currentProfile = 'coupe';

      // Music sequencer
      this.musicTimer = null;
      this.musicStep = 0;
      this.musicPlaying = false;
      this.inMenuMusic = false;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;

      this.ctx = new AC();

      // High-loudness mastering chain: Compressor -> Makeup Boost -> Soft Limiter -> Output
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.12;

      this.makeupGain = this.ctx.createGain();
      this.makeupGain.gain.value = 2.6;

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.0;
      this.limiter.knee.value = 2;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.001;
      this.limiter.release.value = 0.08;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.compressor);
      this.musicGain.connect(this.compressor);
      this.compressor.connect(this.makeupGain);
      this.makeupGain.connect(this.limiter);
      this.limiter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuf = this._createNoiseBuffer(2);

      this.applyVolumes();
      this._setupEngine();
      this._setupNoiseLoops();
      this.initialized = true;

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    applyVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1.0, now, 0.025);
      if (this.makeupGain) {
        this.makeupGain.gain.setTargetAtTime(2.0 * (this.masterBoost || 1.4), now, 0.03);
      }
      this.sfxGain.gain.setTargetAtTime(this.sfxVol * 1.6, now, 0.03);
      this.musicGain.gain.setTargetAtTime(this.musicVol * (this.inMenuMusic ? 0.55 : 0.95), now, 0.05);
    }

    setSettings({ muted, sfxVol, musicVol, masterBoost }) {
      if (typeof muted === 'boolean') this.muted = muted;
      if (typeof sfxVol === 'number') this.sfxVol = sfxVol;
      if (typeof musicVol === 'number') this.musicVol = musicVol;
      if (typeof masterBoost === 'number') this.masterBoost = masterBoost;
      this.applyVolumes();
    }

    setMusicContext(isMenu) {
      this.inMenuMusic = isMenu;
      this.applyVolumes();
    }

    _createNoiseBuffer(seconds = 2) {
      const length = Math.floor(this.ctx.sampleRate * seconds);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    _setupEngine() {
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineSub = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.engineSub.type = 'sine';
      this.engineOsc1.frequency.value = 62;
      this.engineOsc2.frequency.value = 124;
      this.engineSub.frequency.value = 31;

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.55;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 480;
      this.engineFilter.Q.value = 3.2;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineSub.connect(subGain);
      subGain.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.sfxGain);

      // Turbo whistle
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 900;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.sfxGain);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.engineSub.start();
      this.turboOsc.start();
    }

    _setupNoiseLoops() {
      // Tire screech loop
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = this.noiseBuf;
      screechSrc.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1750;
      this.screechFilter.Q.value = 7.5;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechSrc.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.sfxGain);
      screechSrc.start();

      // Off-road gravel rumble
      const gravelSrc = this.ctx.createBufferSource();
      gravelSrc.buffer = this.noiseBuf;
      gravelSrc.loop = true;
      this.gravelFilter = this.ctx.createBiquadFilter();
      this.gravelFilter.type = 'bandpass';
      this.gravelFilter.frequency.value = 260;
      this.gravelFilter.Q.value = 0.9;
      this.gravelGain = this.ctx.createGain();
      this.gravelGain.gain.value = 0;
      gravelSrc.connect(this.gravelFilter);
      this.gravelFilter.connect(this.gravelGain);
      this.gravelGain.connect(this.sfxGain);
      gravelSrc.start();

      // High-speed wind & slipstream rush
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 520;
      this.windFilter.Q.value = 0.7;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.sfxGain);
      windSrc.start();

      // Nitro afterburner whoosh
      const nitroSrc = this.ctx.createBufferSource();
      nitroSrc.buffer = this.noiseBuf;
      nitroSrc.loop = true;
      this.nitroFilter = this.ctx.createBiquadFilter();
      this.nitroFilter.type = 'bandpass';
      this.nitroFilter.frequency.value = 720;
      this.nitroFilter.Q.value = 1.4;
      this.nitroGain = this.ctx.createGain();
      this.nitroGain.gain.value = 0;
      nitroSrc.connect(this.nitroFilter);
      this.nitroFilter.connect(this.nitroGain);
      this.nitroGain.connect(this.sfxGain);
      nitroSrc.start();

      // Rain ambience loop
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuf;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1350;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.sfxGain);
      rainSrc.start();

      // Police Wail Siren
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'sawtooth';
      this.sirenOsc.frequency.value = 680;
      const sirenFilter = this.ctx.createBiquadFilter();
      sirenFilter.type = 'lowpass';
      sirenFilter.frequency.value = 1800;
      this.sirenLfo = this.ctx.createOscillator();
      this.sirenLfo.type = 'sine';
      this.sirenLfo.frequency.value = 1.65;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 240;
      this.sirenLfo.connect(lfoGain);
      lfoGain.connect(this.sirenOsc.frequency);
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(sirenFilter);
      sirenFilter.connect(this.sirenGain);
      this.sirenGain.connect(this.sfxGain);
      this.sirenOsc.start();
      this.sirenLfo.start();
    }

    _setProfile(style) {
      if (this.currentProfile === style || !this.engineOsc1) return;
      this.currentProfile = style;
      const p = CAR_ENGINE_PROFILES[style] || CAR_ENGINE_PROFILES.coupe;
      this.engineOsc1.type = p.wave1;
      this.engineOsc2.type = p.wave2;
    }

    updateDrive({ active, speedRatio = 0, rpm = 0, gear = 1, driftIntensity = 0, nitroActive = false, rainIntensity = 0, offRoad = false, slipstream = false, carStyle = 'coupe', airborne = false, sirenLevel = 0 }) {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;

      if (!active) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
        this.turboGain.gain.setTargetAtTime(0, now, 0.08);
        this.screechGain.gain.setTargetAtTime(0, now, 0.05);
        this.gravelGain.gain.setTargetAtTime(0, now, 0.05);
        this.windGain.gain.setTargetAtTime(0, now, 0.08);
        this.nitroGain.gain.setTargetAtTime(0, now, 0.05);
        this.rainGain.gain.setTargetAtTime(0, now, 0.2);
        if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
        this.wasNitro = false;
        return;
      }

      this._setProfile(carStyle);
      const p = CAR_ENGINE_PROFILES[carStyle] || CAR_ENGINE_PROFILES.coupe;

      // Engine harmonic pitch & bright filter sweep
      const baseFreq = p.base + rpm * (p.base * 2.55) + (nitroActive ? 34 : 0);
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.035);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * p.mult, now, 0.035);
      this.engineSub.frequency.setTargetAtTime(baseFreq * p.sub, now, 0.04);

      const cutoff = 680 + rpm * (p.cutoff + 700) + (nitroActive ? 1100 : 0);
      this.engineFilter.frequency.setTargetAtTime(Math.min(5400, cutoff), now, 0.045);
      this.engineGain.gain.setTargetAtTime(0.28 + speedRatio * 0.22 + (nitroActive ? 0.08 : 0), now, 0.05);

      // Turbo whine
      this.turboOsc.frequency.setTargetAtTime(750 + rpm * 1950 + (nitroActive ? 450 : 0), now, 0.05);
      this.turboGain.gain.setTargetAtTime(rpm > 0.45 ? (rpm - 0.45) * 0.12 : 0, now, 0.05);

      // Gear shift pop + blow-off valve!
      if (gear > this.lastGear && speedRatio > 0.1) {
        this._playShiftPop();
        if (rpm > 0.5 || nitroActive) this._playBlowOff(0.55);
      }
      this.lastGear = gear;

      // Blow-off hiss when releasing Nitro
      if (this.wasNitro && !nitroActive && speedRatio > 0.35) {
        this._playBlowOff(0.9);
      }
      this.wasNitro = nitroActive;

      // Tire screech (suppressed while airborne)
      const screechLevel = airborne ? 0 : Math.min(0.42, driftIntensity * 0.36);
      this.screechGain.gain.setTargetAtTime(screechLevel, now, 0.035);
      this.screechFilter.frequency.setTargetAtTime(1450 + driftIntensity * 850, now, 0.045);

      // Off-road gravel crunch
      const gravelLevel = offRoad && !airborne && speedRatio > 0.08 ? Math.min(0.38, speedRatio * 0.36) : 0;
      this.gravelGain.gain.setTargetAtTime(gravelLevel, now, 0.05);
      this.gravelFilter.frequency.setTargetAtTime(280 + speedRatio * 340, now, 0.06);

      // Wind & Slipstream rush
      const windLevel = Math.max(0, (speedRatio - 0.35) * 0.18) + (slipstream ? 0.16 : 0);
      this.windGain.gain.setTargetAtTime(Math.min(0.36, windLevel), now, 0.06);
      this.windFilter.frequency.setTargetAtTime(520 + speedRatio * 820 + (slipstream ? 420 : 0), now, 0.06);

      // Nitro jet roar
      this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.46 : 0, now, 0.045);
      this.nitroFilter.frequency.setTargetAtTime(nitroActive ? 880 + speedRatio * 740 : 400, now, 0.05);

      // Rain patter ambience
      this.rainGain.gain.setTargetAtTime(Math.min(0.18, (rainIntensity || 0) * 0.12), now, 0.2);

      // Police siren wail
      if (this.sirenGain) {
        this.sirenGain.gain.setTargetAtTime(Math.min(0.18, (sirenLevel || 0) * 0.18), now, 0.08);
      }
    }

    _playShiftPop() {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.12);

      // Tiny exhaust crackle burst
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 950;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      src.connect(f);
      f.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.07);
    }

    _playBlowOff(intensity = 0.7) {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(3400, now);
      f.frequency.exponentialRampToValueAtTime(1400, now + 0.22);
      f.Q.value = 2.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(f);
      f.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.25);
    }

    playBeep(high = false) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const freqs = high ? [880, 1174.66, 1760] : [440, 659.25];
      freqs.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = high ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime((high ? 0.14 : 0.18) / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (high ? 0.5 : 0.26));
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + (high ? 0.52 : 0.28));
      });
    }

    playHorn() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [392, 493.88].forEach(freq => {
        const osc = this.ctx.createOscillator();
        const f = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        f.type = 'lowpass';
        f.frequency.value = 1600;
        g.gain.setValueAtTime(0.16, now);
        g.gain.setValueAtTime(0.16, now + 0.18);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(f);
        f.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.3);
      });
    }

    playCrash(intensity = 0.8) {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(720 + intensity * 850, now);
      filter.frequency.exponentialRampToValueAtTime(85, now + 0.32);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.42 * Math.min(1.2, intensity), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.36);

      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(145, now);
      thud.frequency.exponentialRampToValueAtTime(32, now + 0.22);
      tg.gain.setValueAtTime(0.4 * Math.min(1.15, intensity), now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      thud.connect(tg);
      tg.connect(this.sfxGain);
      thud.start(now);
      thud.stop(now + 0.26);
    }

    playPuddleSplash() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(1800, now);
      f.frequency.exponentialRampToValueAtTime(600, now + 0.22);
      f.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(f);
      f.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.25);
    }

    playJumpLaunch() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.22);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    playLandingThud() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    playDriftTierUp(tier) {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const freqs = [523.25, 659.25, 880, 1174.66];
      const f = freqs[Math.min(3, tier)];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.25, now + 0.1);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playShockwaveReady() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      [659.25, 987.77, 1318.5].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.05);
        g.gain.setValueAtTime(0.16, now + i * 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.2);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.22);
      });
    }

    playCoin() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, now);
      osc.frequency.setValueAtTime(1568, now + 0.055);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    playBoostPad() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(1280, now + 0.28);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.34);
    }

    playBackfire() {
      if (!this.initialized || !this.ctx || !this.noiseBuffer) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340, now);
      filter.Q.value = 1.8;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.15);
    }

    playNearMiss() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.18);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    playShockwave() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.55);
      gain.gain.setValueAtTime(0.36, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.62);
    }

    playThunder() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(65, now + 1.4);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 1.55);
    }

    playWarningTick() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(920, now);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    playUpgrade() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [330, 440, 659.25, 880].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.055);
        g.gain.setValueAtTime(0.18, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.24);
      });
    }

    playAchievement() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.07);
        g.gain.setValueAtTime(0.2, now + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.34);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.36);
      });
    }

    playFanfare(win = true) {
      if (!this.initialized || !this.ctx) return;
      const notes = win ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [392, 349.23, 311.13, 261.63];
      const now = this.ctx.currentTime;
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = win ? 'sawtooth' : 'triangle';
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.value = 2200;
        osc.frequency.setValueAtTime(f, now + i * 0.11);
        gain.gain.setValueAtTime(0.2, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.42);
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.45);
      });
    }

    playLap() {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      [587.33, 880, 1174.66].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.075);
        gain.gain.setValueAtTime(0.22, now + i * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.28);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now + i * 0.075);
        osc.stop(now + i * 0.075 + 0.3);
      });
    }

    playClick() {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(820, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    playTestSound() {
      this.unlock();
      this.playHorn();
      setTimeout(() => this.playBoostPad(), 220);
    }

    // Full Synthwave OutRun Sequencer (Bass + Kick + Snare + Hi-Hat + Lead + Arp)
    startMusic() {
      if (this.musicPlaying) return;
      this.unlock();
      if (!this.ctx) return;
      this.musicPlaying = true;

      const bassSeq = [55, 55, 55, 55, 43.65, 43.65, 49, 49, 65.41, 65.41, 65.41, 65.41, 49, 49, 43.65, 43.65];
      const arpSeq  = [220, 261.63, 329.63, 440, 174.61, 220, 261.63, 349.23, 261.63, 329.63, 392, 523.25, 196, 246.94, 293.66, 392];
      const leadSeq = [440, 0, 523.25, 0, 659.25, 0, 523.25, 493.88, 392, 0, 440, 0, 587.33, 0, 493.88, 392];
      const stepMs = 126; // ~119 BPM energetic arcade tempo

      this.musicTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.musicVol <= 0.01) return;
        const now = this.ctx.currentTime;
        const step = this.musicStep % 16;

        // Driving Synthwave Bassline
        const bOsc = this.ctx.createOscillator();
        const bFilter = this.ctx.createBiquadFilter();
        const bGain = this.ctx.createGain();
        bOsc.type = 'sawtooth';
        bOsc.frequency.setValueAtTime(bassSeq[step], now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(step % 2 === 0 ? 920 : 520, now);
        bGain.gain.setValueAtTime(0.36, now);
        bGain.gain.exponentialRampToValueAtTime(0.01, now + 0.115);
        bOsc.connect(bFilter);
        bFilter.connect(bGain);
        bGain.connect(this.musicGain);
        bOsc.start(now);
        bOsc.stop(now + 0.12);

        // Punchy Kick on 0, 4, 8, 12
        if (step % 4 === 0) {
          const kOsc = this.ctx.createOscillator();
          const kGain = this.ctx.createGain();
          kOsc.type = 'sine';
          kOsc.frequency.setValueAtTime(155, now);
          kOsc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
          kGain.gain.setValueAtTime(0.45, now);
          kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          kOsc.connect(kGain);
          kGain.connect(this.musicGain);
          kOsc.start(now);
          kOsc.stop(now + 0.15);
        }

        // Gated Synthwave Snare on 4, 12
        if (step === 4 || step === 12) {
          const sSrc = this.ctx.createBufferSource();
          sSrc.buffer = this.noiseBuf;
          const sf = this.ctx.createBiquadFilter();
          sf.type = 'bandpass';
          sf.frequency.value = 1850;
          const sg = this.ctx.createGain();
          sg.gain.setValueAtTime(0.22, now);
          sg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          sSrc.connect(sf);
          sf.connect(sg);
          sg.connect(this.musicGain);
          sSrc.start(now);
          sSrc.stop(now + 0.13);
        }

        // Crisp 8th-note Hi-Hat
        if (step % 2 === 1) {
          const hSrc = this.ctx.createBufferSource();
          hSrc.buffer = this.noiseBuf;
          const hf = this.ctx.createBiquadFilter();
          hf.type = 'highpass';
          hf.frequency.value = 6500;
          const hg = this.ctx.createGain();
          hg.gain.setValueAtTime(0.08, now);
          hg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
          hSrc.connect(hf);
          hf.connect(hg);
          hg.connect(this.musicGain);
          hSrc.start(now);
          hSrc.stop(now + 0.05);
        }

        // Sparkling Arpeggio
        const aOsc = this.ctx.createOscillator();
        const aGain = this.ctx.createGain();
        aOsc.type = 'square';
        aOsc.frequency.setValueAtTime(arpSeq[step] * 2, now);
        aGain.gain.setValueAtTime(0.11, now);
        aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        aOsc.connect(aGain);
        aGain.connect(this.musicGain);
        aOsc.start(now);
        aOsc.stop(now + 0.1);

        // Synthwave Melody Lead every 2nd bar
        if (!this.inMenuMusic && Math.floor(this.musicStep / 16) % 2 === 1 && leadSeq[step] > 0) {
          const lOsc = this.ctx.createOscillator();
          const lFilt = this.ctx.createBiquadFilter();
          const lGain = this.ctx.createGain();
          lOsc.type = 'sawtooth';
          lOsc.frequency.setValueAtTime(leadSeq[step], now);
          lFilt.type = 'lowpass';
          lFilt.frequency.value = 3200;
          lGain.gain.setValueAtTime(0.22, now);
          lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          lOsc.connect(lFilt);
          lFilt.connect(lGain);
          lGain.connect(this.musicGain);
          lOsc.start(now);
          lOsc.stop(now + 0.24);
        }

        this.musicStep += 1;
      }, stepMs);
    }

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
      this.musicPlaying = false;
    }
  }

  APEX.Audio = new SoundEngine();
})();
