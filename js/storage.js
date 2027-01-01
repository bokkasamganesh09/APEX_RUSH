/* ============================================================================
   APEX RUSH — Persistent Storage & Progression Manager
   ============================================================================ */

(function () {
  const SAVE_KEY = 'apex_rush_save_v1';
  const SAVE_BACKUP_KEY = 'apex_rush_save_backup_v1';
  const TOKEN_KEY = 'apex_rush_token_v1';
  const PROFILE_KEY = 'apex_rush_profile_v1';

  const DEFAULT_SAVE = {
    cash: 2500,
    xp: 0,
    level: 1,
    selectedCar: 'solaris',
    ownedCars: ['solaris'],
    upgrades: {
      solaris: { engine: 0, gearbox: 0, tires: 0, nitro: 0 },
    },
    styles: {
      solaris: { paint: '#e01122', stripe: 'center', spoiler: 'gt', glow: '#ff2b3d' },
    },
    records: {},      // trackId -> { bestLap, bestRace, bestDrift, medal, ghost: [...] }
    levelProgress: {
      unlockedLevel: 1,
      stars: {},      // levelId -> 1..3
      bestTimes: {},  // levelId -> seconds
    },
    achievements: {}, // achId -> true
    stats: {
      races: 0,
      wins: 0,
      drifts: 0,
      nearMisses: 0,
      topSpeedKmh: 0,
      totalCashEarned: 0,
    },
    settings: {
      units: 'kmh',
      camera: 0,
      quality: 'high',
      rubberBand: true,
      speedLines: true,
      touch: 'auto',
      tiltSteer: true,
      sfxVol: 1.0,
      musicVol: 0.85,
      masterBoost: 1.4,
      audioV2: true,
      muted: false,
    },
    lastSetup: {
      mode: 'quick',
      track: 'coastal',
      weather: 'dynamic',
      difficulty: 'medium',
      laps: 3,
      traffic: 'light',
    },
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mergeDefaults(target, defaults) {
    const out = deepClone(defaults);
    if (!target || typeof target !== 'object') return out;
    for (const k of Object.keys(target)) {
      if (target[k] && typeof target[k] === 'object' && !Array.isArray(target[k]) && defaults[k]) {
        out[k] = mergeDefaults(target[k], defaults[k]);
      } else {
        out[k] = target[k];
      }
    }
    return out;
  }

  const Storage = {
    data: deepClone(DEFAULT_SAVE),

    load() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (raw) {
          localStorage.setItem(SAVE_BACKUP_KEY, raw);
          this.data = mergeDefaults(JSON.parse(raw), DEFAULT_SAVE);
          // One-time migration to louder high-headroom audio defaults
          if (!this.data.settings.audioV2) {
            this.data.settings.sfxVol = 1.0;
            this.data.settings.musicVol = 0.85;
            this.data.settings.masterBoost = 1.4;
            this.data.settings.audioV2 = true;
            this.save();
          }
        }
      } catch (e) {
        this.data = deepClone(DEFAULT_SAVE);
      }
      return this.data;
    },

    save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
      } catch (e) {
        // Ignore quota or storage restriction errors
      }
      this._scheduleCloudSync();
    },

    getToken() {
      try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
    },

    getProfile() {
      try {
        const raw = localStorage.getItem(PROFILE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },

    isLoggedIn() {
      return !!(this.getToken() && this.getProfile());
    },

    _setSession(token, profile, saveData) {
      try {
        if (token) localStorage.setItem(TOKEN_KEY, token);
        if (profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
      } catch (e) {}
      if (saveData && typeof saveData === 'object' && Object.keys(saveData).length > 0) {
        this.data = mergeDefaults(saveData, DEFAULT_SAVE);
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) {}
      }
    },

    _clearSession() {
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(PROFILE_KEY);
      } catch (e) {}
    },

    _scheduleCloudSync() {
      if (!this.getToken()) return;
      clearTimeout(this._syncTimer);
      this._syncTimer = setTimeout(() => { this.syncToCloud(); }, 250);
    },

    async syncToCloud() {
      const token = this.getToken();
      if (!token) return false;
      if (token.startsWith('local:')) {
        const email = token.slice(6);
        const vault = this._localVault();
        if (vault[email]) {
          vault[email].save = deepClone(this.data);
          this._saveLocalVault(vault);
        }
        return true;
      }
      try {
        const res = await fetch('/api/save', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({ save: this.data }),
        });
        return res.ok;
      } catch (e) {
        return false;
      }
    },

    _localVault() {
      try {
        return JSON.parse(localStorage.getItem('apex_rush_local_accounts_v1') || '{}');
      } catch (e) {
        return {};
      }
    },

    _saveLocalVault(vault) {
      try { localStorage.setItem('apex_rush_local_accounts_v1', JSON.stringify(vault)); } catch (e) {}
    },

    async initCloud() {
      const token = this.getToken();
      if (!token) return { loggedIn: false };
      if (token.startsWith('local:')) {
        return { loggedIn: this.isLoggedIn(), profile: this.getProfile(), offline: true };
      }
      try {
        const res = await fetch('/api/me', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (res.status === 404 || res.status === 405) {
          return { loggedIn: this.isLoggedIn(), profile: this.getProfile(), offline: true };
        }
        if (!res.ok) {
          if (res.status === 401) this._clearSession();
          return { loggedIn: false };
        }
        const json = await res.json();
        this._setSession(token, json.profile, json.save);
        return { loggedIn: true, profile: json.profile };
      } catch (e) {
        return { loggedIn: this.isLoggedIn(), profile: this.getProfile(), offline: true };
      }
    },

    _normalizeId(rawId) {
      const s = String(rawId || '').trim();
      return s.includes('@') ? s.toLowerCase() : s.replace(/[\s\-()]+/g, '');
    },

    async register({ email, accountName, age, password }) {
      const cleanEmail = this._normalizeId(email);
      try {
        const res = await fetch('/api/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            accountName,
            age: Number(age),
            password,
            save: this.data,
          }),
        });
        const ct = res.headers.get('content-type') || '';
        if (res.status !== 404 && res.status !== 405 && ct.includes('application/json')) {
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json.error || 'Registration failed');
          this._setSession(json.token, json.profile, json.save);
          return json.profile;
        }
      } catch (e) {
        if (e && e.message && !e.message.includes('Failed to fetch')) throw e;
      }
      // Static domain fallback (e.g., Netlify CDN)
      const vault = this._localVault();
      if (vault[cleanEmail]) throw new Error('An account with this Email ID already exists. Please sign in.');
      const profile = { email: cleanEmail, accountName: String(accountName).trim(), age: Number(age) };
      vault[cleanEmail] = { profile, password: String(password), save: deepClone(this.data) };
      this._saveLocalVault(vault);
      this._setSession(`local:${cleanEmail}`, profile, this.data);
      return profile;
    },

    async login({ email, password }) {
      const cleanEmail = this._normalizeId(email);
      try {
        const res = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password }),
        });
        const ct = res.headers.get('content-type') || '';
        if (res.status !== 404 && res.status !== 405 && ct.includes('application/json')) {
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json.error || 'Sign in failed');
          this._setSession(json.token, json.profile, json.save);
          return json.profile;
        }
      } catch (e) {
        if (e && e.message && !e.message.includes('Failed to fetch')) throw e;
      }
      const vault = this._localVault();
      const rec = vault[cleanEmail];
      if (!rec || rec.password !== String(password)) throw new Error('Invalid Email ID or Password.');
      this._setSession(`local:${cleanEmail}`, rec.profile, rec.save);
      return rec.profile;
    },

    async logout() {
      const token = this.getToken();
      this._clearSession();
      if (token) {
        try {
          await fetch('/api/logout', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
          });
        } catch (e) {}
      }
    },

    reset() {
      this.data = deepClone(DEFAULT_SAVE);
      this.save();
    },

    getCarUpgrades(carId) {
      if (!this.data.upgrades[carId]) {
        this.data.upgrades[carId] = { engine: 0, gearbox: 0, tires: 0, nitro: 0 };
      }
      return this.data.upgrades[carId];
    },

    getCarStyle(carId) {
      if (!this.data.styles[carId]) {
        const car = APEX.CARS.find(c => c.id === carId) || APEX.CARS[0];
        this.data.styles[carId] = {
          paint: car.defaultPaint,
          stripe: 'center',
          spoiler: 'gt',
          glow: car.defaultGlow || 'none',
        };
      }
      return this.data.styles[carId];
    },

    getEffectiveStats(carId) {
      const car = APEX.CARS.find(c => c.id === carId) || APEX.CARS[0];
      const up = this.getCarUpgrades(car.id);
      return {
        speed: Math.min(125, Math.round(car.stats.speed + up.engine * 4.5)),
        accel: Math.min(125, Math.round(car.stats.accel + up.gearbox * 4.5)),
        handling: Math.min(125, Math.round(car.stats.handling + up.tires * 4.5)),
        nitro: Math.min(125, Math.round(car.stats.nitro + up.nitro * 5.0)),
      };
    },

    addCash(amount) {
      this.data.cash = Math.max(0, Math.round(this.data.cash + amount));
      if (amount > 0) this.data.stats.totalCashEarned += Math.round(amount);
      this.save();
    },

    addXp(amount) {
      this.data.xp += Math.round(amount);
      let leveled = false;
      while (this.data.xp >= this.xpForNextLevel()) {
        this.data.xp -= this.xpForNextLevel();
        this.data.level += 1;
        leveled = true;
      }
      this.save();
      return leveled;
    },

    xpForNextLevel() {
      return 300 + (this.data.level - 1) * 180;
    },

    unlockAchievement(id) {
      if (!this.data.achievements[id]) {
        this.data.achievements[id] = true;
        this.save();
        return APEX.ACHIEVEMENTS.find(a => a.id === id) || null;
      }
      return null;
    },

    getTotalLevelStars() {
      const stars = this.data.levelProgress?.stars || {};
      return Object.values(stars).reduce((a, b) => a + b, 0);
    },

    completeLevel(levelId, { rank, time, driftScore, checkpoints }) {
      const lvl = APEX.LEVELS.find(l => l.id === levelId);
      if (!lvl) return null;
      if (!this.data.levelProgress) {
        this.data.levelProgress = { unlockedLevel: 1, stars: {}, bestTimes: {} };
      }
      const lp = this.data.levelProgress;

      // Evaluate 1..3 star rating based on level objective
      let starsEarned = 0;
      if (lvl.mode === 'drift') {
        const tgt = lvl.targetDrift || 1500;
        if (driftScore >= tgt) starsEarned = 3;
        else if (driftScore >= tgt * 0.65) starsEarned = 2;
        else if (driftScore >= tgt * 0.35) starsEarned = 1;
      } else if (lvl.mode === 'timetrial') {
        const tgt = lvl.targetTime || 60;
        if (time <= tgt) starsEarned = 3;
        else if (time <= tgt * 1.15) starsEarned = 2;
        else starsEarned = 1;
      } else if (lvl.mode === 'endless') {
        const tgt = lvl.targetCp || 3;
        if (checkpoints >= tgt) starsEarned = 3;
        else if (checkpoints >= Math.max(1, tgt - 1)) starsEarned = 2;
        else starsEarned = 1;
      } else {
        // Quick Race / Elimination
        if (rank === 1) starsEarned = 3;
        else if (rank <= 3) starsEarned = 2;
        else if (rank <= 5) starsEarned = 1;
      }

      const prevStars = lp.stars[levelId] || 0;
      const isNewStarBest = starsEarned > prevStars;
      if (isNewStarBest) lp.stars[levelId] = starsEarned;

      if (time && (!lp.bestTimes[levelId] || time < lp.bestTimes[levelId])) {
        lp.bestTimes[levelId] = time;
      }

      let newlyUnlocked = null;
      if (starsEarned >= 1 && levelId >= lp.unlockedLevel && levelId < APEX.LEVELS.length) {
        lp.unlockedLevel = levelId + 1;
        newlyUnlocked = APEX.LEVELS.find(l => l.id === levelId + 1) || null;
      }

      const rewardBonus = starsEarned >= 1 ? Math.round(lvl.reward * (starsEarned === 3 ? 1.0 : starsEarned === 2 ? 0.65 : 0.4)) : 0;
      if (rewardBonus > 0) this.addCash(rewardBonus);
      this.save();
      return { levelId, starsEarned, prevStars, isNewStarBest, newlyUnlocked, rewardBonus, passed: starsEarned >= 1 };
    },

    updateTrackRecord(trackId, { lapTime, raceTime, driftScore, ghost }) {
      if (!this.data.records[trackId]) {
        this.data.records[trackId] = { bestLap: null, bestRace: null, bestDrift: 0, medal: null, ghost: null };
      }
      const rec = this.data.records[trackId];
      let newBestLap = false;
      if (lapTime && (!rec.bestLap || lapTime < rec.bestLap)) {
        rec.bestLap = lapTime;
        newBestLap = true;
        if (ghost && ghost.length > 5) {
          rec.ghost = ghost;
        }
      }
      if (raceTime && (!rec.bestRace || raceTime < rec.bestRace)) {
        rec.bestRace = raceTime;
      }
      if (driftScore && driftScore > (rec.bestDrift || 0)) {
        rec.bestDrift = Math.round(driftScore);
      }
      const trackInfo = APEX.TRACK_CATALOG.find(t => t.id === trackId);
      if (trackInfo && rec.bestLap) {
        if (rec.bestLap <= trackInfo.goldLap) rec.medal = 'GOLD';
        else if (rec.bestLap <= trackInfo.goldLap * 1.12) rec.medal = 'SILVER';
        else if (rec.bestLap <= trackInfo.goldLap * 1.28) rec.medal = 'BRONZE';
      }
      this.save();
      return newBestLap;
    },
  };

  Storage.load();
  APEX.Storage = Storage;
})();
