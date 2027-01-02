/* ============================================================================
   APEX RUSH — UI Controller
   Menus, Animated Garage Turntable, Upgrades, Style, Setup, Records, Settings,
   Live Racing HUD, Touch Controls, Popups & Post-Race Results
   ============================================================================ */

(function () {
  function fmtTime(sec) {
    if (sec == null || !isFinite(sec)) return '--:--.--';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  }

  function ordinal(n) {
    const s = ['TH', 'ST', 'ND', 'RD'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  class UIController {
    constructor() {
      this.engine = null;
      this.garagePreviewCarId = APEX.Storage.data.selectedCar;
      this.garageAnimId = null;
      this.garageTime = 0;
      this.setupConfig = { ...APEX.Storage.data.lastSetup };

      this._cacheElements();
      this._bindUI();
      this._applyAudioSettings();
      this.refreshHeader();
      this.refreshQuickSummary();
      this.showScreen('menu');
      this._initCloudSession();
    }

    attachEngine(engine) {
      this.engine = engine;
    }

    _cacheElements() {
      this.el = {
        topBar: document.getElementById('menuTopBar'),
        hudLevel: document.getElementById('hudLevel'),
        hudXpFill: document.getElementById('hudXpFill'),
        hudCash: document.getElementById('hudCash'),
        btnAudioQuick: document.getElementById('btnAudioQuick'),
        btnAccount: document.getElementById('btnAccount'),
        screenFx: document.getElementById('screenFx'),
        popupLayer: document.getElementById('popupLayer'),
        raceHud: document.getElementById('raceHud'),
        countdownOverlay: document.getElementById('countdownOverlay'),
        countdownText: document.getElementById('countdownText'),
        touchControls: document.getElementById('touchControls'),

        screens: {
          menu: document.getElementById('screenMenu'),
          levels: document.getElementById('screenLevels'),
          setup: document.getElementById('screenSetup'),
          garage: document.getElementById('screenGarage'),
          records: document.getElementById('screenRecords'),
          online: document.getElementById('screenOnline'),
          settings: document.getElementById('screenSettings'),
          account: document.getElementById('screenAccount'),
          pause: document.getElementById('screenPause'),
          results: document.getElementById('screenResults'),
        },

        // HUD nodes
        hudPos: document.getElementById('hudPos'),
        hudPosTotal: document.getElementById('hudPosTotal'),
        hudLap: document.getElementById('hudLap'),
        hudLapWrap: document.getElementById('hudLapWrap'),
        hudModeLabel: document.getElementById('hudModeLabel'),
        hudModeVal: document.getElementById('hudModeVal'),
        hudDeltaChip: document.getElementById('hudDeltaChip'),
        hudDeltaVal: document.getElementById('hudDeltaVal'),
        hudAlert: document.getElementById('hudAlert'),
        hudScoreBanner: document.getElementById('hudScoreBanner'),
        hudScoreVal: document.getElementById('hudScoreVal'),
        hudComboVal: document.getElementById('hudComboVal'),
        hudStandingStrip: document.getElementById('hudStandingStrip'),
        hudWeatherBadge: document.getElementById('hudWeatherBadge'),
        hudTrackName: document.getElementById('hudTrackName'),
        hudDamageText: document.getElementById('hudDamageText'),
        hudDamageFill: document.getElementById('hudDamageFill'),
        tagSlipstream: document.getElementById('tagSlipstream'),
        tagTouchDrive: document.getElementById('tagTouchDrive'),
        telemetryCard: document.getElementById('telemetryCard'),
        telemTire: document.getElementById('telemTire'),
        telemBoost: document.getElementById('telemBoost'),
        telemG: document.getElementById('telemG'),
        telemAero: document.getElementById('telemAero'),
        tagDrift: document.getElementById('tagDrift'),
        tagAir: document.getElementById('tagAir'),
        tagDrs: document.getElementById('tagDrs'),
        tagShock: document.getElementById('tagShock'),
        shiftLights: Array.from(document.querySelectorAll('#shiftLights span')),
        rpmArc: document.getElementById('rpmArc'),
        hudSpeed: document.getElementById('hudSpeed'),
        hudUnit: document.getElementById('hudUnit'),
        hudGear: document.getElementById('hudGear'),
        hudNitroPct: document.getElementById('hudNitroPct'),
        hudNitroFill: document.getElementById('hudNitroFill'),
      };
    }

    _bindUI() {
      const click = (id, fn) => {
        const node = document.getElementById(id);
        if (node) node.addEventListener('click', () => { APEX.Audio.playClick(); fn(); });
      };

      // Main menu
      click('btnHomeBrand', () => this.returnToMenu());
      click('btnQuickPlay', () => this.engine && this.engine.startRace(this.setupConfig));
      click('btnOpenLevels', () => { this.renderLevels(); this.showScreen('levels'); });
      click('btnSelectMode', () => { this.renderSetup(); this.showScreen('setup'); });
      click('btnOpenGarage', () => { this.garagePreviewCarId = APEX.Storage.data.selectedCar; this.renderGarage(); this.showScreen('garage'); this._startGarageLoop(); });
      click('btnOpenRecords', () => { this.renderRecords(); this.showScreen('records'); });
      click('btnOpenOnline', () => { this.openOnlineScreen(); });
      click('btnOpenSettings', () => { this.loadSettingsForm(); this.showScreen('settings'); });
      click('btnAudioQuick', () => this.toggleMute());

      // Back buttons
      document.querySelectorAll('[data-back="menu"]').forEach(btn => {
        btn.addEventListener('click', () => {
          APEX.Audio.playClick();
          this._stopGarageLoop();
          this._stopOnlinePoll();
          this.refreshQuickSummary();
          this.showScreen('menu');
        });
      });

      // Online Multiplayer & Global Leaderboard
      click('btnRefreshRooms', () => this._loadOnlineBrowser());
      click('btnCreateRoom', () => this._createOnlineRoom());
      click('btnJoinRoomCode', () => {
        const code = (document.getElementById('onlineRoomCodeInput')?.value || '').trim().toUpperCase();
        if (code) this._joinOnlineRoom(code);
      });
      click('btnLeaveRoom', () => this._leaveOnlineRoom());
      click('btnStartOnlineRace', () => this._startOnlineRoom());

      // Setup
      click('btnStartConfiguredRace', () => {
        this.setupConfig.weather = document.getElementById('optWeather').value;
        this.setupConfig.difficulty = document.getElementById('optDifficulty').value;
        this.setupConfig.laps = parseInt(document.getElementById('optLaps').value, 10);
        this.setupConfig.traffic = document.getElementById('optTraffic').value;
        this.engine.startRace(this.setupConfig);
      });

      // Garage tabs (scoped to garage-right so auth tabs stay independent)
      document.querySelectorAll('.garage-right .tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          APEX.Audio.playClick();
          document.querySelectorAll('.garage-right .tab-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          const t = btn.dataset.tab;
          document.getElementById('tabCars').classList.toggle('hidden', t !== 'cars');
          document.getElementById('tabUpgrades').classList.toggle('hidden', t !== 'upgrades');
          document.getElementById('tabStyle').classList.toggle('hidden', t !== 'style');
        });
      });

      // Driver Account & Cloud Save
      click('btnAccount', () => this.openAccountScreen());
      click('btnCloseAccount', () => this.showScreen('menu'));
      click('btnGuestContinue', () => this.showScreen('menu'));
      click('btnProfileDone', () => this.showScreen('menu'));

      document.querySelectorAll('[data-auth-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          APEX.Audio.playClick();
          const mode = btn.dataset.authTab;
          document.querySelectorAll('[data-auth-tab]').forEach(b => b.classList.toggle('active', b === btn));
          document.getElementById('formRegister').classList.toggle('hidden', mode !== 'register');
          document.getElementById('formLogin').classList.toggle('hidden', mode !== 'login');
          this._setAuthBanner('');
        });
      });

      document.getElementById('formRegister')?.addEventListener('submit', async e => {
        e.preventDefault();
        APEX.Audio.playClick();
        const email = document.getElementById('regEmail').value.trim();
        const accountName = document.getElementById('regName').value.trim();
        const age = document.getElementById('regAge').value;
        const password = document.getElementById('regPass').value;
        try {
          this._setAuthBanner('Creating account & syncing cloud save...', '');
          const profile = await APEX.Storage.register({ email, accountName, age, password });
          this._setAuthBanner(`Welcome, ${profile.accountName}! Cloud save active.`, 'ok');
          this._applyAudioSettings();
          this.refreshHeader();
          this.refreshQuickSummary();
          this._renderAccountState();
        } catch (err) {
          this._setAuthBanner(err.message || 'Registration failed.', 'err');
        }
      });

      document.getElementById('formLogin')?.addEventListener('submit', async e => {
        e.preventDefault();
        APEX.Audio.playClick();
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPass').value;
        try {
          this._setAuthBanner('Signing in & restoring cloud save...', '');
          const profile = await APEX.Storage.login({ email, password });
          this._setAuthBanner(`Signed in as ${profile.accountName}. Progress restored!`, 'ok');
          this._applyAudioSettings();
          this.refreshHeader();
          this.refreshQuickSummary();
          this._renderAccountState();
        } catch (err) {
          this._setAuthBanner(err.message || 'Sign in failed.', 'err');
        }
      });

      click('btnSyncNow', async () => {
        const ok = await APEX.Storage.syncToCloud();
        this._setAuthBanner(ok ? 'Cloud save synced successfully.' : 'Cloud sync unavailable.', ok ? 'ok' : 'err');
      });

      click('btnDoLogout', async () => {
        await APEX.Storage.logout();
        this._setAuthBanner('Signed out. Local guest progress remains.', '');
        this.refreshHeader();
        this._renderAccountState();
      });

      // Settings
      click('btnCloseSettings', () => this._closeSettings());
      click('btnTestSound', () => {
        this._applyAudioSettings();
        APEX.Audio.playTestSound();
        this.popup('AUDIO ACTIVE', 'cyan');
      });
      ['setMasterBoost', 'setSfxVol', 'setMusicVol'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', () => {
          APEX.Audio.setSettings({
            masterBoost: parseInt(document.getElementById('setMasterBoost').value, 10) / 100,
            sfxVol: parseInt(document.getElementById('setSfxVol').value, 10) / 100,
            musicVol: parseInt(document.getElementById('setMusicVol').value, 10) / 100,
          });
        });
      });
      click('btnSaveSettings', () => {
        const s = APEX.Storage.data.settings;
        s.units = document.getElementById('setUnits').value;
        s.camera = parseInt(document.getElementById('setCamera').value, 10);
        s.quality = document.getElementById('setQuality').value;
        s.rubberBand = document.getElementById('setRubberBand').checked;
        s.speedLines = document.getElementById('setSpeedLines').checked;
        s.touch = document.getElementById('setTouch').value;
        s.tiltSteer = document.getElementById('setTiltSteer')?.checked !== false;
        s.masterBoost = parseInt(document.getElementById('setMasterBoost').value, 10) / 100;
        s.sfxVol = parseInt(document.getElementById('setSfxVol').value, 10) / 100;
        s.musicVol = parseInt(document.getElementById('setMusicVol').value, 10) / 100;
        s.muted = document.getElementById('setMuted').checked;
        APEX.Storage.save();
        this._applyAudioSettings();
        this._updateTouchVisibility();
        if (this.engine) this.engine.state.settings = s;
        this._closeSettings();
      });
      click('btnResetSave', () => {
        if (confirm('Reset all credits, cars, upgrades, and track records?')) {
          APEX.Storage.reset();
          this.refreshHeader();
          this.refreshQuickSummary();
          this._applyAudioSettings();
          this.popup('SAVE DATA RESET', 'red');
        }
      });

      // HUD buttons
      click('btnHudCam', () => this.engine && this.engine.cycleCamera());
      click('btnHudMute', () => this.toggleMute());
      click('btnHudPause', () => this.engine && this.engine.pause());

      // Pause buttons
      click('btnResume', () => this.engine && this.engine.resume());
      click('btnRestart', () => {
        if (!this.engine) return;
        if (this.engine.activeLevel) this.engine.startLevel(this.engine.activeLevel.id);
        else this.engine.startRace(this.setupConfig);
      });
      click('btnPauseSettings', () => { this._returnToPause = true; this.loadSettingsForm(); this.showScreen('settings'); });
      click('btnQuitToMenu', () => this.returnToMenu());

      // Results buttons
      click('btnResultReplay', () => this.engine && this.engine.startReplay());
      click('btnExitReplay', () => this.engine && this.engine.stopReplay());
      click('btnResultGarage', () => { this.garagePreviewCarId = APEX.Storage.data.selectedCar; this.renderGarage(); this.showScreen('garage'); this._startGarageLoop(); });
      click('btnResultMenu', () => this.returnToMenu());
      click('btnResultRetry', () => {
        if (!this.engine) return;
        if (this.engine.activeLevel) this.engine.startLevel(this.engine.activeLevel.id);
        else this.engine.startRace(this.setupConfig);
      });
      click('btnResultNext', () => {
        const res = this.engine.state.finishResults;
        if (res && res.activeLevel) {
          const nextId = res.activeLevel.id + 1;
          const unlocked = APEX.Storage.data.levelProgress?.unlockedLevel || 1;
          if (nextId <= APEX.LEVELS.length && nextId <= unlocked) {
            this.engine.startLevel(nextId);
          } else {
            this.renderLevels();
            this.showScreen('levels');
          }
        } else if (this.engine.raceMode === 'championship' && !res.champDone) {
          this.engine.nextChampRound();
        } else {
          const idx = APEX.TRACK_CATALOG.findIndex(t => t.id === this.setupConfig.track);
          this.setupConfig.track = APEX.TRACK_CATALOG[(idx + 1) % APEX.TRACK_CATALOG.length].id;
          this.engine.startRace(this.setupConfig);
        }
      });

      click('btnDismissRotate', () => {
        document.getElementById('rotateOverlay')?.classList.add('dismissed');
      });
      // Touch controls
      click('tcSpin', () => this.engine && this.engine.triggerFlatSpin());
      this._bindTouch('tcLeft', 'left');
      this._bindTouch('tcRight', 'right');
      this._bindTouch('tcGas', 'gas');
      this._bindTouch('tcBrake', 'brake');
      this._bindTouch('tcDrift', 'drift');
      this._bindTouch('tcNitro', 'nitro');
    }

    _bindTouch(id, key) {
      const btn = document.getElementById(id);
      if (!btn) return;
      const set = val => e => {
        e.preventDefault();
        if (this.engine) this.engine.touch[key] = val;
        btn.classList.toggle('pressed', val);
      };
      btn.addEventListener('pointerdown', set(true));
      btn.addEventListener('pointerup', set(false));
      btn.addEventListener('pointercancel', set(false));
      btn.addEventListener('pointerleave', set(false));
    }

    _closeSettings() {
      if (this._returnToPause) {
        this._returnToPause = false;
        this.showScreen('pause');
      } else {
        this.showScreen('menu');
      }
    }

    showScreen(name) {
      Object.keys(this.el.screens).forEach(k => {
        this.el.screens[k].classList.toggle('hidden', k !== name);
      });
      const inRace = name === 'hud';
      const inReplay = name === 'replay';
      document.getElementById('replayOverlay')?.classList.toggle('hidden', !inReplay);
      this.el.raceHud.classList.toggle('hidden', !inRace);
      this.el.topBar.classList.toggle('hidden', inRace || inReplay || name === 'pause');
      if (inRace) this._updateTouchVisibility();
    }

    onReplayStart() {
      this.showScreen('replay');
    }

    _updateTouchVisibility() {
      const pref = APEX.Storage.data.settings.touch || 'auto';
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const show = pref === 'on' || (pref === 'auto' && isTouch);
      this.el.touchControls.classList.toggle('hidden', !show);
    }

    returnToMenu() {
      this._stopGarageLoop();
      this.el.screenFx.className = '';
      this.el.countdownOverlay.classList.add('hidden');
      APEX.Audio.setMusicContext(true);
      this.refreshHeader();
      this.refreshQuickSummary();
      this.showScreen('menu');
      if (this.engine) this.engine.startAttractMode();
    }

    toggleMute() {
      const s = APEX.Storage.data.settings;
      s.muted = !s.muted;
      APEX.Storage.save();
      this._applyAudioSettings();
    }

    _applyAudioSettings() {
      const s = APEX.Storage.data.settings;
      APEX.Audio.setSettings({
        muted: s.muted,
        sfxVol: s.sfxVol,
        musicVol: s.musicVol,
        masterBoost: s.masterBoost || 1.4,
      });
      const icon = s.muted ? 'MUTED' : 'AUDIO ON';
      this.el.btnAudioQuick.textContent = icon;
      const hudMute = document.getElementById('btnHudMute');
      if (hudMute) hudMute.textContent = s.muted ? 'MUTE' : 'AUDIO';
    }

    refreshHeader() {
      const d = APEX.Storage.data;
      this.el.hudLevel.textContent = d.level;
      this.el.hudCash.textContent = d.cash.toLocaleString();
      const pct = Math.min(100, Math.round((d.xp / APEX.Storage.xpForNextLevel()) * 100));
      this.el.hudXpFill.style.width = `${pct}%`;
      if (this.el.btnAccount) {
        const prof = APEX.Storage.getProfile();
        if (prof && APEX.Storage.isLoggedIn()) {
          this.el.btnAccount.textContent = `DRIVER: ${prof.accountName.toUpperCase()}`;
          this.el.btnAccount.classList.add('signed-in');
        } else {
          this.el.btnAccount.textContent = 'SIGN IN / REGISTER';
          this.el.btnAccount.classList.remove('signed-in');
        }
      }
    }

    async _initCloudSession() {
      const res = await APEX.Storage.initCloud();
      this._applyAudioSettings();
      this.refreshHeader();
      this.refreshQuickSummary();
      if (!res.loggedIn && !sessionStorage.getItem('apex_prompted_account')) {
        sessionStorage.setItem('apex_prompted_account', '1');
        this.openAccountScreen();
      }
    }

    openAccountScreen() {
      this._setAuthBanner('');
      this._renderAccountState();
      this.showScreen('account');
    }

    _setAuthBanner(msg, kind = '') {
      const b = document.getElementById('authBanner');
      if (!b) return;
      if (!msg) {
        b.className = 'auth-banner hidden';
        b.textContent = '';
      } else {
        b.className = `auth-banner ${kind}`.trim();
        b.textContent = msg;
      }
    }

    _renderAccountState() {
      const loggedIn = APEX.Storage.isLoggedIn();
      const prof = APEX.Storage.getProfile();
      document.getElementById('authFormsView')?.classList.toggle('hidden', loggedIn);
      document.getElementById('authProfileView')?.classList.toggle('hidden', !loggedIn);
      if (loggedIn && prof) {
        document.getElementById('profName').textContent = prof.accountName.toUpperCase();
        document.getElementById('profAge').textContent = prof.age;
        document.getElementById('profEmail').textContent = prof.email;
      }
    }

    openOnlineScreen() {
      this._setOnlineBanner('');
      this._onlineRoom = null;
      this._onlinePlayerId = null;
      document.getElementById('onlineBrowserView')?.classList.remove('hidden');
      document.getElementById('onlineLobbyView')?.classList.add('hidden');
      this.showScreen('online');
      this._loadOnlineBrowser();
    }

    _setOnlineBanner(msg, kind = '') {
      const b = document.getElementById('onlineBanner');
      if (!b) return;
      if (!msg) { b.className = 'auth-banner hidden'; b.textContent = ''; }
      else { b.className = `auth-banner ${kind}`.trim(); b.textContent = msg; }
    }

    async _loadOnlineBrowser() {
      const roomsWrap = document.getElementById('onlineRoomsList');
      const boardWrap = document.getElementById('globalBoardWrap');
      try {
        const [rRes, bRes] = await Promise.all([fetch('/api/rooms'), fetch('/api/leaderboard')]);
        if (!rRes.ok || !bRes.ok) throw new Error('Offline');
        const rJson = await rRes.json();
        const bJson = await bRes.json();
        const rooms = rJson.rooms || [];
        roomsWrap.innerHTML = rooms.length === 0
          ? '<div class="online-room-row"><span style="color:var(--muted)">No active lobbies. Create one to race!</span></div>'
          : rooms.map(r => `
              <div class="online-room-row">
                <div><strong>ROOM ${r.code}</strong> · <span style="color:var(--muted)">${r.trackId.toUpperCase()} · ${r.playerCount}/8</span></div>
                <button class="btn btn-primary" style="padding:4px 10px;font-size:10px" data-join-code="${r.code}">JOIN</button>
              </div>
            `).join('');
        roomsWrap.querySelectorAll('[data-join-code]').forEach(btn => {
          btn.addEventListener('click', () => this._joinOnlineRoom(btn.dataset.joinCode));
        });

        const board = bJson.leaderboard || [];
        boardWrap.innerHTML = `
          <table>
            <thead><tr><th>#</th><th>DRIVER</th><th>LVL</th><th>WINS</th><th>STARS</th></tr></thead>
            <tbody>${board.length ? board.map((d, i) => `
              <tr><td>${i + 1}</td><td>${d.name}</td><td>${d.level}</td><td>${d.wins}</td><td>${d.stars}</td></tr>
            `).join('') : '<tr><td colspan="5" style="color:var(--muted)">No ranked drivers yet.</td></tr>'}</tbody>
          </table>
        `;
      } catch (e) {
        this._setOnlineBanner('Online Multiplayer server is active on localhost:8765 (static CDN shows local mode).', 'err');
        if (roomsWrap) roomsWrap.innerHTML = '<div class="online-room-row"><span style="color:var(--muted)">Connect to game server for live rooms.</span></div>';
        if (boardWrap) boardWrap.innerHTML = '<div style="padding:10px;color:var(--muted);font-size:11px">Global leaderboard requires live server.</div>';
      }
    }

    _onlineDriverInfo() {
      const prof = APEX.Storage.getProfile();
      const carId = APEX.Storage.data.selectedCar;
      return {
        name: prof?.accountName || `DRIVER_${Math.floor(100 + Math.random() * 899)}`,
        carId,
        style: APEX.Storage.getCarStyle(carId),
      };
    }

    async _createOnlineRoom() {
      try {
        const trackId = document.getElementById('onlineTrack')?.value || 'coastal';
        const res = await fetch('/api/rooms/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...this._onlineDriverInfo(), trackId, laps: 2 }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not create room');
        this._enterOnlineLobby(json.room, json.playerId);
      } catch (e) {
        this._setOnlineBanner(e.message || 'Online server unavailable.', 'err');
      }
    }

    async _joinOnlineRoom(code) {
      try {
        const res = await fetch('/api/rooms/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...this._onlineDriverInfo(), code }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not join room');
        this._enterOnlineLobby(json.room, json.playerId);
      } catch (e) {
        this._setOnlineBanner(e.message || 'Could not join room.', 'err');
      }
    }

    _enterOnlineLobby(room, playerId) {
      this._onlineRoom = room;
      this._onlinePlayerId = playerId;
      document.getElementById('onlineBrowserView')?.classList.add('hidden');
      document.getElementById('onlineLobbyView')?.classList.remove('hidden');
      this._renderOnlineLobby(room);
      this._stopOnlinePoll();
      this._onlinePollTimer = setInterval(() => this._pollOnlineLobby(), 750);
    }

    _renderOnlineLobby(room) {
      document.getElementById('lobbyCodeDisplay').textContent = room.code;
      const tr = APEX.TRACK_CATALOG.find(t => t.id === room.trackId);
      document.getElementById('lobbyTrackDisplay').textContent = (tr ? tr.name : room.trackId).toUpperCase();
      const isHost = room.hostId === this._onlinePlayerId;
      document.getElementById('btnStartOnlineRace')?.classList.toggle('hidden', !isHost);
      document.getElementById('lobbyWaitMsg').textContent = isHost
        ? 'You are the host. Start the race anytime or share the Room Code!'
        : 'Waiting for host to start the race...';
      document.getElementById('lobbyPlayersList').innerHTML = (room.players || []).map(p => `
        <div class="online-player-card">
          <strong>${p.name}${p.id === this._onlinePlayerId ? ' (YOU)' : ''}</strong>
          <span>${p.id === room.hostId ? 'HOST · ' : ''}${String(p.carId || 'solaris').toUpperCase()}</span>
        </div>
      `).join('');
    }

    async _pollOnlineLobby() {
      if (!this._onlineRoom || !this._onlinePlayerId) return;
      try {
        const res = await fetch('/api/rooms/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: this._onlineRoom.code, playerId: this._onlinePlayerId }),
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!json.room) return;
        this._onlineRoom = json.room;
        this._renderOnlineLobby(json.room);
        if (json.room.status === 'racing') {
          this._stopOnlinePoll();
          this.engine.startRace({
            mode: 'online',
            track: json.room.trackId,
            weather: 'clear',
            difficulty: 'medium',
            laps: json.room.laps || 2,
            traffic: 'off',
            onlineRoom: json.room,
            onlinePlayerId: this._onlinePlayerId,
          });
        }
      } catch (e) {}
    }

    async _startOnlineRoom() {
      if (!this._onlineRoom || !this._onlinePlayerId) return;
      await fetch('/api/rooms/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: this._onlineRoom.code, playerId: this._onlinePlayerId }),
      });
      this._pollOnlineLobby();
    }

    async _leaveOnlineRoom() {
      this._stopOnlinePoll();
      if (this._onlineRoom && this._onlinePlayerId) {
        await fetch('/api/rooms/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: this._onlineRoom.code, playerId: this._onlinePlayerId }),
        }).catch(() => {});
      }
      this._onlineRoom = null;
      this._onlinePlayerId = null;
      document.getElementById('onlineLobbyView')?.classList.add('hidden');
      document.getElementById('onlineBrowserView')?.classList.remove('hidden');
      this._loadOnlineBrowser();
    }

    _stopOnlinePoll() {
      if (this._onlinePollTimer) {
        clearInterval(this._onlinePollTimer);
        this._onlinePollTimer = null;
      }
    }

    refreshQuickSummary() {
      const car = APEX.CARS.find(c => c.id === APEX.Storage.data.selectedCar) || APEX.CARS[0];
      const mode = APEX.GAME_MODES.find(m => m.id === this.setupConfig.mode) || APEX.GAME_MODES[0];
      const track = APEX.TRACK_CATALOG.find(t => t.id === this.setupConfig.track) || APEX.TRACK_CATALOG[0];
      document.getElementById('summaryCar').textContent = car.name.toUpperCase();
      document.getElementById('summaryMode').textContent = mode.name.toUpperCase();
      document.getElementById('summaryTrack').textContent = track.name.toUpperCase();
      document.getElementById('summaryWeather').textContent = (this.setupConfig.weather || 'dynamic').toUpperCase();
    }

    renderLevels() {
      const container = document.getElementById('levelsContainer');
      const totalEl = document.getElementById('levelsStarTotal');
      if (!container) return;

      const lp = APEX.Storage.data.levelProgress || { unlockedLevel: 1, stars: {} };
      const totalStars = APEX.Storage.getTotalLevelStars();
      if (totalEl) totalEl.textContent = `${totalStars} / ${APEX.LEVELS.length * 3}`;

      // Group levels by League / Tier
      const tiers = [];
      APEX.LEVELS.forEach(lvl => {
        let g = tiers.find(t => t.name === lvl.tier);
        if (!g) { g = { name: lvl.tier, items: [] }; tiers.push(g); }
        g.items.push(lvl);
      });

      container.innerHTML = '';
      tiers.forEach((tier, tIdx) => {
        const block = document.createElement('div');
        block.className = 'league-block';
        const tierStars = tier.items.reduce((sum, l) => sum + (lp.stars[l.id] || 0), 0);
        block.innerHTML = `<h3><span>TIER ${tIdx + 1}: ${tier.name}</span><span style="color:var(--muted);font-size:11px">★ ${tierStars}/${tier.items.length * 3}</span></h3>`;

        const grid = document.createElement('div');
        grid.className = 'levels-grid';

        tier.items.forEach(lvl => {
          const track = APEX.TRACK_CATALOG.find(t => t.id === lvl.track) || APEX.TRACK_CATALOG[0];
          const unlocked = lvl.id <= (lp.unlockedLevel || 1);
          const stars = lp.stars[lvl.id] || 0;
          let starHtml = '';
          for (let s = 1; s <= 3; s++) {
            starHtml += `<span class="${s <= stars ? 'star-on' : 'star-off'}">★</span>`;
          }

          const card = document.createElement('button');
          card.className = `level-card ${unlocked ? '' : 'locked'} ${stars > 0 ? 'completed' : ''}`;
          card.disabled = !unlocked;
          card.innerHTML = `
            <div class="level-banner" style="background:${track.banner}">
              <span class="level-num-pill">${unlocked ? 'LEVEL ' + lvl.id : 'LOCKED · LVL ' + lvl.id}</span>
              <span class="level-stars">${starHtml}</span>
            </div>
            <div class="level-body">
              <div class="level-title">${lvl.name}</div>
              <div class="level-meta">${track.name} • ${lvl.mode.toUpperCase()} • ${lvl.weather.toUpperCase()} • ${lvl.laps}L</div>
              <div class="level-foot">
                <span class="level-goal">${lvl.goalText}</span>
                <span class="level-reward">+${lvl.reward.toLocaleString()} CR</span>
              </div>
            </div>
          `;
          if (unlocked) {
            card.addEventListener('click', () => {
              APEX.Audio.playClick();
              this.engine.startLevel(lvl.id);
            });
          }
          grid.appendChild(card);
        });

        block.appendChild(grid);
        container.appendChild(block);
      });
    }

    renderSetup() {
      const modeGrid = document.getElementById('modeGrid');
      modeGrid.innerHTML = '';
      APEX.GAME_MODES.forEach(m => {
        const card = document.createElement('div');
        card.className = `select-card ${this.setupConfig.mode === m.id ? 'selected' : ''}`;
        card.innerHTML = `
          <div class="card-icon">${m.icon}</div>
          <div class="card-title">${m.name}</div>
          <div class="card-desc">${m.desc}</div>
          <div class="card-meta">${m.meta}</div>
        `;
        card.addEventListener('click', () => {
          APEX.Audio.playClick();
          this.setupConfig.mode = m.id;
          this.renderSetup();
        });
        modeGrid.appendChild(card);
      });

      const trackGrid = document.getElementById('trackGrid');
      trackGrid.innerHTML = '';
      APEX.TRACK_CATALOG.forEach(t => {
        const rec = APEX.Storage.data.records[t.id];
        const card = document.createElement('div');
        card.className = `select-card ${this.setupConfig.track === t.id ? 'selected' : ''}`;
        card.innerHTML = `
          <div class="track-banner" style="background:${t.banner}">
            <span>${t.diff}</span>
          </div>
          <div class="card-title">${t.name}</div>
          <div class="card-desc">${t.desc}</div>
          <div class="card-meta">${rec && rec.bestLap ? 'BEST ' + fmtTime(rec.bestLap) : 'GOLD ' + fmtTime(t.goldLap)} ${rec && rec.medal ? '• ' + rec.medal : ''}</div>
        `;
        card.addEventListener('click', () => {
          APEX.Audio.playClick();
          this.setupConfig.track = t.id;
          this.renderSetup();
        });
        trackGrid.appendChild(card);
      });

      document.getElementById('optWeather').value = this.setupConfig.weather || 'dynamic';
      document.getElementById('optDifficulty').value = this.setupConfig.difficulty || 'medium';
      document.getElementById('optLaps').value = String(this.setupConfig.laps || 3);
      document.getElementById('optTraffic').value = this.setupConfig.traffic || 'light';
    }

    renderGarage() {
      const car = APEX.CARS.find(c => c.id === this.garagePreviewCarId) || APEX.CARS[0];
      const owned = APEX.Storage.data.ownedCars.includes(car.id);
      const selected = APEX.Storage.data.selectedCar === car.id;
      const eff = APEX.Storage.getEffectiveStats(car.id);
      const up = APEX.Storage.getCarUpgrades(car.id);
      const style = APEX.Storage.getCarStyle(car.id);

      document.getElementById('garageCarClass').textContent = car.class;
      document.getElementById('garageCarName').textContent = car.name.toUpperCase();

      const setBar = (id, val) => {
        document.getElementById(id).style.width = `${Math.min(100, (val / 120) * 100)}%`;
        document.getElementById(id + 'Val').textContent = val;
      };
      setBar('statSpeed', eff.speed);
      setBar('statAccel', eff.accel);
      setBar('statHandling', eff.handling);
      setBar('statNitro', eff.nitro);

      // Action row
      const act = document.getElementById('garageCarAction');
      if (selected) {
        act.innerHTML = `<span style="color:var(--lime);font-weight:800;letter-spacing:1px">EQUIPPED</span><button class="btn btn-primary" id="btnGarageRace">RACE NOW</button>`;
        document.getElementById('btnGarageRace').onclick = () => { this._stopGarageLoop(); this.engine.startRace(this.setupConfig); };
      } else if (owned) {
        act.innerHTML = `<span style="color:var(--muted);font-size:13px">${car.desc}</span><button class="btn btn-primary" id="btnEquipCar">SELECT CAR</button>`;
        document.getElementById('btnEquipCar').onclick = () => {
          APEX.Audio.playClick();
          APEX.Storage.data.selectedCar = car.id;
          APEX.Storage.save();
          this.renderGarage();
        };
      } else {
        const canBuy = APEX.Storage.data.cash >= car.price;
        act.innerHTML = `<span style="color:var(--gold);font-weight:900">PRICE: ${car.price.toLocaleString()} CR</span><button class="btn ${canBuy ? 'btn-primary' : 'btn-ghost'}" id="btnBuyCar" ${canBuy ? '' : 'disabled'}>BUY CAR</button>`;
        const buyBtn = document.getElementById('btnBuyCar');
        if (buyBtn && canBuy) {
          buyBtn.onclick = () => {
            APEX.Audio.playUpgrade();
            APEX.Storage.addCash(-car.price);
            APEX.Storage.data.ownedCars.push(car.id);
            APEX.Storage.data.selectedCar = car.id;
            if (APEX.Storage.data.ownedCars.length >= 3) {
              const a = APEX.Storage.unlockAchievement('collector');
              if (a) this.popup(`ACHIEVEMENT: ${a.name}`, 'gold');
            }
            APEX.Storage.save();
            this.refreshHeader();
            this.renderGarage();
          };
        }
      }

      // Cars tab
      const tabCars = document.getElementById('tabCars');
      tabCars.innerHTML = '';
      APEX.CARS.forEach(c => {
        const isOwned = APEX.Storage.data.ownedCars.includes(c.id);
        const card = document.createElement('div');
        card.className = `select-card ${c.id === this.garagePreviewCarId ? 'selected' : ''}`;
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center">
            <div class="card-title">${c.name} <span style="color:var(--accent);font-size:11px">${c.class}</span></div>
            <div class="card-meta" style="margin:0;color:${isOwned ? 'var(--lime)' : 'var(--gold)'}">${isOwned ? (APEX.Storage.data.selectedCar === c.id ? 'EQUIPPED' : 'OWNED') : c.price.toLocaleString() + ' CR'}</div>
          </div>
          <div class="card-desc">${c.desc}</div>
        `;
        card.onclick = () => {
          APEX.Audio.playClick();
          this.garagePreviewCarId = c.id;
          this.renderGarage();
        };
        tabCars.appendChild(card);
      });

      // Upgrades tab
      const tabUp = document.getElementById('tabUpgrades');
      tabUp.innerHTML = '';
      APEX.UPGRADES.forEach(u => {
        const lvl = up[u.id] || 0;
        const cost = Math.round(u.baseCost * Math.pow(1.48, lvl));
        const maxed = lvl >= u.max;
        const canBuy = owned && !maxed && APEX.Storage.data.cash >= cost;
        const row = document.createElement('div');
        row.className = 'upgrade-card';
        let pips = '';
        for (let i = 0; i < u.max; i++) pips += `<span class="${i < lvl ? 'filled' : ''}"></span>`;
        row.innerHTML = `
          <div>
            <div style="font-weight:900;font-size:13px">${u.name}</div>
            <div style="font-size:11px;color:var(--muted)">${u.desc}</div>
            <div class="upgrade-pips">${pips}</div>
          </div>
          <button class="btn ${canBuy ? 'btn-primary' : 'btn-ghost'}" style="padding:8px 14px;font-size:12px" ${canBuy ? '' : 'disabled'}>
            ${!owned ? 'LOCKED' : maxed ? 'MAXED' : `${cost} CR`}
          </button>
        `;
        const b = row.querySelector('button');
        if (canBuy) {
          b.onclick = () => {
            APEX.Audio.playUpgrade();
            APEX.Storage.addCash(-cost);
            up[u.id] = lvl + 1;
            const a = APEX.Storage.unlockAchievement('tuner');
            if (a) this.popup(`ACHIEVEMENT: ${a.name}`, 'gold');
            APEX.Storage.save();
            this.refreshHeader();
            this.renderGarage();
          };
        }
        tabUp.appendChild(row);
      });

      // Style tab
      const paints = document.getElementById('paintSwatches');
      paints.innerHTML = '';
      APEX.PAINTS.forEach(p => {
        const b = document.createElement('button');
        b.className = `swatch-btn ${style.paint === p.hex ? 'active' : ''}`;
        b.style.background = p.hex;
        b.title = p.name;
        b.onclick = () => { APEX.Audio.playClick(); style.paint = p.hex; APEX.Storage.save(); this.renderGarage(); };
        paints.appendChild(b);
      });

      const stripes = document.getElementById('stripeOptions');
      stripes.innerHTML = '';
      APEX.STRIPES.forEach(s => {
        const b = document.createElement('button');
        b.className = `chip-btn ${style.stripe === s.id ? 'active' : ''}`;
        b.textContent = s.name;
        b.onclick = () => { APEX.Audio.playClick(); style.stripe = s.id; APEX.Storage.save(); this.renderGarage(); };
        stripes.appendChild(b);
      });

      const spoilers = document.getElementById('spoilerOptions');
      spoilers.innerHTML = '';
      APEX.SPOILERS.forEach(s => {
        const b = document.createElement('button');
        b.className = `chip-btn ${style.spoiler === s.id ? 'active' : ''}`;
        b.textContent = s.name;
        b.onclick = () => { APEX.Audio.playClick(); style.spoiler = s.id; APEX.Storage.save(); this.renderGarage(); };
        spoilers.appendChild(b);
      });

      const glows = document.getElementById('glowOptions');
      glows.innerHTML = '';
      APEX.GLOWS.forEach(g => {
        const b = document.createElement('button');
        b.className = `swatch-btn ${style.glow === g.hex ? 'active' : ''}`;
        b.style.background = g.hex === 'none' ? '#1c2438' : g.hex;
        b.title = g.name;
        b.textContent = g.hex === 'none' ? '✕' : '';
        b.style.fontSize = '12px';
        b.style.color = '#fff';
        b.onclick = () => { APEX.Audio.playClick(); style.glow = g.hex; APEX.Storage.save(); this.renderGarage(); };
        glows.appendChild(b);
      });
    }

    _startGarageLoop() {
      this._stopGarageLoop();
      const canvas = document.getElementById('garageCanvas');
      if (!canvas) return;
      if (!this.garage3d && window.THREE && APEX.Garage3D) {
        try {
          this.garage3d = new APEX.Garage3D(canvas);
        } catch (e) {
          this.garage3d = null;
        }
      }
      if (this.garage3d) {
        const tick3d = () => {
          const car = APEX.CARS.find(c => c.id === this.garagePreviewCarId) || APEX.CARS[0];
          const style = APEX.Storage.getCarStyle(car.id);
          this.garage3d.renderCar(car, style);
          this.garageAnimId = requestAnimationFrame(tick3d);
        };
        tick3d();
        return;
      }

      const gctx = canvas.getContext('2d');
      const tick = () => {
        this.garageTime += 0.03;
        const w = canvas.width, h = canvas.height;
        gctx.clearRect(0, 0, w, h);

        // Showroom spotlight floor grid
        const bg = gctx.createRadialGradient(w / 2, h * 0.65, 20, w / 2, h * 0.65, w * 0.55);
        bg.addColorStop(0, '#22355f');
        bg.addColorStop(1, '#090e1a');
        gctx.fillStyle = bg;
        gctx.fillRect(0, 0, w, h);

        // Rotating turntable ellipse
        gctx.strokeStyle = 'rgba(0,229,255,0.45)';
        gctx.lineWidth = 3;
        gctx.beginPath();
        gctx.ellipse(w / 2, h * 0.78, 175, 34, 0, 0, Math.PI * 2);
        gctx.stroke();

        const car = APEX.CARS.find(c => c.id === this.garagePreviewCarId) || APEX.CARS[0];
        const style = APEX.Storage.getCarStyle(car.id);
        const sway = Math.sin(this.garageTime * 0.9) * 0.35;

        APEX.Sprites.drawCar(gctx, w / 2, h * 0.77, 250, {
          style: car.style,
          paint: style.paint,
          stripe: style.stripe,
          spoiler: style.spoiler,
          glow: style.glow,
          steer: sway,
          driftAngle: sway * 0.3,
          nitro: true,
          time: this.garageTime,
        });

        this.garageAnimId = requestAnimationFrame(tick);
      };
      tick();
    }

    _stopGarageLoop() {
      if (this.garageAnimId) {
        cancelAnimationFrame(this.garageAnimId);
        this.garageAnimId = null;
      }
    }

    renderRecords() {
      const s = APEX.Storage.data.stats;
      document.getElementById('recordsSummary').innerHTML = `
        <div class="rec-box"><strong>${s.races}</strong><span>RACES</span></div>
        <div class="rec-box"><strong>${s.wins}</strong><span>VICTORIES</span></div>
        <div class="rec-box"><strong>${s.topSpeedKmh}</strong><span>TOP KM/H</span></div>
        <div class="rec-box"><strong>${s.drifts}</strong><span>DRIFTS</span></div>
        <div class="rec-box"><strong>${s.nearMisses}</strong><span>NEAR MISSES</span></div>
      `;

      let rows = APEX.TRACK_CATALOG.map(t => {
        const rec = APEX.Storage.data.records[t.id] || {};
        return `<tr>
          <td><strong>${t.name}</strong></td>
          <td>${fmtTime(rec.bestLap)}</td>
          <td>${fmtTime(rec.bestRace)}</td>
          <td>${rec.bestDrift || 0}</td>
          <td style="color:var(--gold);font-weight:900">${rec.medal || '—'}</td>
          <td>${rec.ghost ? '✓ Saved' : '—'}</td>
        </tr>`;
      }).join('');
      document.getElementById('recordsTableWrap').innerHTML = `
        <table>
          <thead><tr><th>TRACK</th><th>BEST LAP</th><th>BEST RACE</th><th>DRIFT HIGH</th><th>MEDAL</th><th>GHOST</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      `;

      const achGrid = document.getElementById('achievementsGrid');
      achGrid.innerHTML = '';
      APEX.ACHIEVEMENTS.forEach(a => {
        const un = !!APEX.Storage.data.achievements[a.id];
        const d = document.createElement('div');
        d.className = `ach-card ${un ? 'unlocked' : ''}`;
        d.innerHTML = `<div style="font-size:20px">${a.icon}</div><div style="font-weight:900;font-size:13px">${a.name}</div><div style="font-size:11px;color:var(--muted)">${a.desc}</div>`;
        achGrid.appendChild(d);
      });
    }

    loadSettingsForm() {
      const s = APEX.Storage.data.settings;
      document.getElementById('setUnits').value = s.units;
      document.getElementById('setCamera').value = String(s.camera);
      document.getElementById('setQuality').value = s.quality;
      document.getElementById('setRubberBand').checked = s.rubberBand;
      document.getElementById('setSpeedLines').checked = s.speedLines;
      document.getElementById('setTouch').value = s.touch;
      document.getElementById('setMasterBoost').value = Math.round((s.masterBoost || 1.4) * 100);
      document.getElementById('setSfxVol').value = Math.round(s.sfxVol * 100);
      document.getElementById('setMusicVol').value = Math.round(s.musicVol * 100);
      document.getElementById('setMuted').checked = s.muted;
    }

    onRaceStart(engine) {
      this._stopGarageLoop();
      APEX.Audio.setMusicContext(false);
      APEX.Audio.startMusic();
      this.showScreen('hud');
      this.el.hudTrackName.textContent = engine.activeLevel
        ? `LVL ${engine.activeLevel.id}: ${engine.activeLevel.name.toUpperCase()}`
        : engine.track.meta.name.toUpperCase();
      this.el.raceHud.classList.toggle('is-split', engine.raceMode === 'split');
      document.getElementById('splitDivider').classList.toggle('hidden', engine.raceMode !== 'split');
      document.getElementById('hudP2').classList.toggle('hidden', engine.raceMode !== 'split');
      this.el.hudPosTotal.textContent = `/ ${engine.state.rivals.length + (engine.state.isSplit ? 2 : 1)}`;
      this.el.hudScoreBanner.classList.toggle('hidden', engine.raceMode !== 'drift');
      this.el.hudDeltaChip.classList.toggle('hidden', engine.raceMode !== 'timetrial');
      this.el.hudLapWrap.classList.toggle('hidden', engine.raceMode === 'endless');
    }

    onPause(engine) {
      this.el.countdownOverlay.classList.add('hidden');
      const st = engine.state;
      document.getElementById('pauseStats').innerHTML = `
        <span>POS <strong>${ordinal(st.rank)}</strong></span>
        <span>LAP <strong>${st.lap}/${st.totalLaps}</strong></span>
        <span>TIME <strong>${fmtTime(st.raceTime)}</strong></span>
      `;
      this.showScreen('pause');
    }

    onResume() {
      this.showScreen('hud');
    }

    showCountdown(text, isGo) {
      this.el.countdownOverlay.classList.remove('hidden');
      this.el.countdownText.textContent = text;
      this.el.countdownText.className = `countdown-text ${isGo ? 'go' : ''}`;
      void this.el.countdownText.offsetWidth;
      clearTimeout(this._cdTimer);
      this._cdTimer = setTimeout(() => {
        if (isGo) this.el.countdownOverlay.classList.add('hidden');
      }, isGo ? 650 : 900);
    }

    popup(text, color = 'gold') {
      const node = document.createElement('div');
      node.className = `floating-popup ${color}`;
      node.textContent = text;
      this.el.popupLayer.appendChild(node);
      setTimeout(() => node.remove(), 1100);
    }

    hitFlash() {
      this.el.screenFx.classList.add('hit-flash');
      setTimeout(() => this.el.screenFx.classList.remove('hit-flash'), 160);
    }

    updateHud(st, engine) {
      const c = this._hudCache || (this._hudCache = {});
      const isMph = APEX.Storage.data.settings.units === 'mph';
      const speedKmh = st.speedRatio * 290;
      const dispSpeed = Math.round(isMph ? speedKmh * 0.621371 : speedKmh);
      if (c.speed !== dispSpeed) {
        c.speed = dispSpeed;
        this.el.hudSpeed.textContent = dispSpeed;
      }
      const unitStr = isMph ? 'MPH' : 'KM/H';
      if (c.unit !== unitStr) {
        c.unit = unitStr;
        this.el.hudUnit.textContent = unitStr;
      }

      const gear = Math.min(6, Math.max(1, Math.floor(st.speedRatio * 5.6) + 1));
      const rpm = engine.mode === 'countdown' ? (st._cdRpm || 0.14) : Math.min(1, ((st.speedRatio * 5.6) % 1) * 0.78 + st.speedRatio * 0.34);
      if (c.gear !== gear) {
        c.gear = gear;
        this.el.hudGear.textContent = gear;
      }

      // Forza/GT Live Telemetry Overlay (Y)
      if (this.el.telemetryCard) {
        const showT = !!st.showTelemetry;
        if (c.showT !== showT) {
          c.showT = showT;
          this.el.telemetryCard.classList.toggle('hidden', !showT);
        }
        if (showT) {
          const tire = `${Math.round(70 + st.speedRatio * 34 + (st.drifting ? 18 : 0))}°C`;
          const boost = `${Math.round((st.nitroActive ? 26 : 14) * Math.min(1, st.speedRatio + 0.15))} PSI`;
          const latG = `${(Math.abs(st.playerSteer || 0) * st.speedRatio * 1.9).toFixed(1)}G`;
          const aero = `${Math.round(st.speedRatio * st.speedRatio * 240)} KG`;
          if (c.tTire !== tire) { c.tTire = tire; this.el.telemTire.textContent = tire; }
          if (c.tBoost !== boost) { c.tBoost = boost; this.el.telemBoost.textContent = boost; }
          if (c.tG !== latG) { c.tG = latG; this.el.telemG.textContent = latG; }
          if (c.tAero !== aero) { c.tAero = aero; this.el.telemAero.textContent = aero; }
        }
      }

      // RPM SVG arc (diffed)
      const rpmOffset = Math.round(151 * (1 - rpm));
      if (c.rpmOffset !== rpmOffset) {
        c.rpmOffset = rpmOffset;
        this.el.rpmArc.style.strokeDashoffset = String(rpmOffset);
      }
      const rpmColor = rpm > 0.86 ? '#e10600' : rpm > 0.65 ? '#e08b1f' : '#f2f4f7';
      if (c.rpmColor !== rpmColor) {
        c.rpmColor = rpmColor;
        this.el.rpmArc.style.stroke = rpmColor;
      }

      // Shift Lights LEDs (only update when active LED count changes)
      const litCount = Math.max(0, Math.min(8, Math.floor(rpm * 8.5)));
      if (c.litCount !== litCount) {
        c.litCount = litCount;
        this.el.shiftLights.forEach((led, idx) => {
          const nextCls = idx < litCount ? (idx < 4 ? 'on-green' : idx < 6 ? 'on-amber' : 'on-red') : '';
          if (led.className !== nextCls) led.className = nextCls;
        });
      }

      // Nitro bar & FX
      const nPct = Math.round(st.nitro);
      if (c.nPct !== nPct) {
        c.nPct = nPct;
        this.el.hudNitroPct.textContent = `${nPct}%`;
        this.el.hudNitroFill.style.width = `${nPct}%`;
      }
      const isPerf = st.perfectNitroTimer > 0;
      if (c.isPerf !== isPerf) {
        c.isPerf = isPerf;
        this.el.hudNitroFill.classList.toggle('perfect', isPerf);
      }
      if (c.nitroActive !== !!st.nitroActive) {
        c.nitroActive = !!st.nitroActive;
        this.el.screenFx.classList.toggle('nitro-active', c.nitroActive);
      }
      const shockActive = st.shockwaveTimer > 0;
      if (c.shockActive !== shockActive) {
        c.shockActive = shockActive;
        this.el.screenFx.classList.toggle('shock-active', shockActive);
      }
      const flashOn = st.lightningFlash > 0.3;
      if (c.flashOn !== flashOn) {
        c.flashOn = flashOn;
        this.el.screenFx.classList.toggle('lightning-flash', flashOn);
      }

      // Rank / Lap / Mode Clock
      if (c.rank !== st.rank) {
        c.rank = st.rank;
        this.el.hudPos.textContent = st.rank;
      }
      const lapStr = `${Math.min(st.lap, st.totalLaps)} / ${st.totalLaps}`;
      if (c.lapStr !== lapStr) {
        c.lapStr = lapStr;
        this.el.hudLap.textContent = lapStr;
      }
      let modeLbl, modeVal;
      if (engine.raceMode === 'elimination') {
        modeLbl = 'KO IN';
        modeVal = `${Math.max(0, st.elimTimer).toFixed(1)}s`;
      } else if (engine.raceMode === 'endless') {
        modeLbl = 'TIME';
        modeVal = `${Math.max(0, st.endlessTimer).toFixed(1)}s`;
      } else if (engine.raceMode === 'police') {
        modeLbl = `HEAT ★${st.heatLevel || 1}`;
        modeVal = fmtTime(st.raceTime);
      } else {
        modeLbl = engine.raceMode === 'timetrial' ? 'LAP' : 'TIME';
        modeVal = fmtTime(engine.raceMode === 'timetrial' ? st.lapTime : st.raceTime);
      }
      if (c.modeLbl !== modeLbl) { c.modeLbl = modeLbl; this.el.hudModeLabel.textContent = modeLbl; }
      if (c.modeVal !== modeVal) { c.modeVal = modeVal; this.el.hudModeVal.textContent = modeVal; }

      if (engine.raceMode === 'timetrial') {
        const d = st.delta || 0;
        const deltaStr = `${d >= 0 ? '+' : ''}${d.toFixed(2)}s`;
        if (c.deltaStr !== deltaStr) {
          c.deltaStr = deltaStr;
          this.el.hudDeltaVal.textContent = deltaStr;
          this.el.hudDeltaChip.className = `hud-chip delta-chip ${d <= 0 ? 'fast' : 'slow'}`;
        }
      }

      if (engine.raceMode === 'drift') {
        const scStr = Math.round(st.driftScore + st.driftBank).toLocaleString();
        if (c.scStr !== scStr) { c.scStr = scStr; this.el.hudScoreVal.textContent = scStr; }
        const cbStr = `x${st.combo}`;
        if (c.cbStr !== cbStr) { c.cbStr = cbStr; this.el.hudComboVal.textContent = cbStr; }
      }

      // Weather badge & Alerts
      if (c.weather !== st.weather.label) {
        c.weather = st.weather.label;
        this.el.hudWeatherBadge.textContent = st.weather.label;
      }
      const alertVisible = st.alertTimer > 0;
      if (alertVisible) {
        if (c.alertText !== st.alertText || c.alertKind !== st.alertKind || !c.alertVisible) {
          c.alertText = st.alertText;
          c.alertKind = st.alertKind;
          this.el.hudAlert.textContent = st.alertText;
          this.el.hudAlert.className = `hud-alert ${st.alertKind}`;
        }
      } else if (c.alertVisible) {
        this.el.hudAlert.classList.add('hidden');
      }
      c.alertVisible = alertVisible;

      // Chassis Integrity & Status tags
      const integrity = Math.max(0, Math.round(100 - st.damage));
      if (c.integrity !== integrity) {
        c.integrity = integrity;
        this.el.hudDamageText.textContent = `${integrity}%`;
        this.el.hudDamageFill.style.width = `${integrity}%`;
      }
      if (c.slip !== !!st.slipstreaming) { c.slip = !!st.slipstreaming; this.el.tagSlipstream.classList.toggle('hidden', !c.slip); }
      if (this.el.tagTouchDrive && c.td !== !!st.touchDrive) { c.td = !!st.touchDrive; this.el.tagTouchDrive.classList.toggle('hidden', !c.td); }
      if (c.drift !== !!st.drifting) { c.drift = !!st.drifting; this.el.tagDrift.classList.toggle('hidden', !c.drift); }
      const inAir = st.airY >= 0.05;
      if (c.inAir !== inAir) { c.inAir = inAir; this.el.tagAir.classList.toggle('hidden', !inAir); }
      if (this.el.tagDrs) {
        const drsText = st.drsActive ? 'DRS OPEN' : st.drsAvailable ? 'DRS READY [X]' : '';
        if (c.drsText !== drsText) {
          c.drsText = drsText;
          this.el.tagDrs.textContent = drsText || 'DRS';
          this.el.tagDrs.classList.toggle('hidden', !drsText);
        }
      }
      const shockReady = st.nitro >= 98;
      if (c.shockReady !== shockReady) { c.shockReady = shockReady; this.el.tagShock.classList.toggle('hidden', !shockReady); }

      if (st.isSplit && st.p2) {
        const p2Speed = Math.round((isMph ? st.p2.speedRatio * 290 * 0.621371 : st.p2.speedRatio * 290));
        const p2Gear = Math.min(6, Math.max(1, Math.floor(st.p2.speedRatio * 5.6) + 1));
        document.getElementById('p2Pos').textContent = `${st.p2.rank}/${st.rivals.length + 2}`;
        document.getElementById('p2Lap').textContent = `LAP ${Math.min(st.p2.lap, st.totalLaps)}/${st.totalLaps}`;
        document.getElementById('p2Speed').innerHTML = `${p2Speed} <small>${isMph ? 'MPH' : 'KM/H'}</small>`;
        document.getElementById('p2Gear').textContent = p2Gear;
        document.getElementById('p2NitroFill').style.width = `${Math.round(st.p2.nitro)}%`;
      }

      // Compact standings strip (top 4) — only rebuild DOM when order actually changes!
      if (st.rivals.length > 0) {
        const sorted = [
          { name: 'YOU', prog: st.totalProgress, me: true },
          ...st.rivals.filter(r => !r.eliminated).map(r => ({ name: r.name, prog: r.totalProgress, me: false })),
        ].sort((a, b) => b.prog - a.prog).slice(0, 4);
        const key = sorted.map(s => s.name).join('|');
        if (c.standingKey !== key) {
          c.standingKey = key;
          this.el.hudStandingStrip.innerHTML = sorted.map((item, i) =>
            `<span class="standing-pill ${item.me ? 'me' : ''}">${i + 1}. ${item.name}</span>`
          ).join('');
        }
      } else if (c.standingKey !== '') {
        c.standingKey = '';
        this.el.hudStandingStrip.innerHTML = '';
      }
    }

    onRaceFinish(engine) {
      const r = engine.state.finishResults;
      this.el.screenFx.className = '';
      this.refreshHeader();

      document.getElementById('resultsBadge').textContent = ordinal(r.rank);
      document.getElementById('resultsTitle').textContent = r.activeLevel
        ? `LEVEL ${r.activeLevel.id}: ${r.levelResult?.passed ? 'COMPLETE!' : 'TRY AGAIN'}`
        : r.title;

      let subText = `${engine.track.meta.name} • ${engine.raceMode.toUpperCase()}`;
      if (r.activeLevel && r.levelResult) {
        const st = r.levelResult.starsEarned;
        const starsHtml = [1, 2, 3].map(i => `<span class="${i <= st ? 'star-on' : 'star-off'}">★</span>`).join('');
        subText = `${r.activeLevel.name} • ${r.activeLevel.goalText}${r.levelResult.newlyUnlocked ? ` • UNLOCKED LEVEL ${r.levelResult.newlyUnlocked.id}` : ''}`;
        document.getElementById('resultsSubtitle').innerHTML = `${subText}<div class="results-stars-row">${starsHtml}</div>`;
      } else {
        document.getElementById('resultsSubtitle').textContent =
          `${subText}${engine.raceMode === 'championship' ? ` (Round ${r.champRound}/5 • ${r.champPts} PTS)` : ''}`;
      }

      document.getElementById('resultsRewards').innerHTML = `
        <div class="reward-box"><span>CREDITS</span><strong>+${r.reward.toLocaleString()}</strong></div>
        <div class="reward-box"><span>XP EARNED</span><strong style="color:var(--accent)">+${r.xpGain}${r.leveledUp ? ' ▲LVL!' : ''}</strong></div>
        <div class="reward-box"><span>RACE TIME</span><strong style="color:#fff">${fmtTime(r.raceTime)}</strong></div>
        <div class="reward-box"><span>BEST LAP</span><strong style="color:var(--lime)">${fmtTime(r.bestLap)}</strong></div>
        <div class="reward-box"><span>DRIFT SCORE</span><strong style="color:var(--warn)">${Math.round(r.driftScore).toLocaleString()}</strong></div>
        <div class="reward-box"><span>TOP SPEED</span><strong style="color:var(--accent)">${r.topSpeedKmh} KM/H</strong></div>
      `;

      const rows = r.table.map((row, idx) => `
        <tr class="${row.isPlayer ? 'is-player' : ''}">
          <td>${idx + 1}</td>
          <td>${row.name}</td>
          <td>${row.elim ? 'ELIMINATED' : fmtTime(row.time)}</td>
          ${engine.raceMode === 'championship' ? `<td>${engine.champPoints[row.isPlayer ? 'PLAYER' : row.name] || 0} PTS</td>` : ''}
        </tr>
      `).join('');

      document.getElementById('resultsTableWrap').innerHTML = `
        <table>
          <thead><tr><th>#</th><th>DRIVER</th><th>TIME</th>${engine.raceMode === 'championship' ? '<th>CUP PTS</th>' : ''}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      `;

      document.getElementById('btnResultNext').textContent =
        r.activeLevel
          ? (r.levelResult?.passed && r.activeLevel.id < APEX.LEVELS.length ? `NEXT: LEVEL ${r.activeLevel.id + 1}` : 'ALL LEVELS')
          : (engine.raceMode === 'championship' && !r.champDone ? 'NEXT ROUND' : 'NEXT TRACK');

      if (r.unlocked && r.unlocked.length > 0) {
        APEX.Audio.playAchievement();
        r.unlocked.forEach(a => this.popup(`ACHIEVEMENT: ${a.name}`, 'gold'));
      }

      this.showScreen('results');
    }
  }

  APEX.UIController = UIController;
})();
