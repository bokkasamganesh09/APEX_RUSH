/* ============================================================================
   APEX RUSH — Core Simulation & Physics Engine
   6 Game Modes, Drift-to-Boost, Multi-Tier Nitro & Shockwave, Slipstream,
   Airtime Jumps, Dynamic Weather, Smart AI Personas, Ghost Replays & Gamepad
   ============================================================================ */

(function () {
  const { SEGMENT_LENGTH, ROAD_WIDTH, STEP } = APEX.CONSTANTS;

  class GameEngine {
    constructor(renderer, uiCallbacks) {
      this.renderer = renderer;
      this.ui = uiCallbacks;

      this.mode = 'menu'; // 'menu' | 'countdown' | 'racing' | 'paused' | 'finished'
      this.raceMode = 'quick';
      this.trackId = 'coastal';
      this.weatherPref = 'dynamic';
      this.difficultyId = 'medium';
      this.totalLaps = 3;
      this.trafficPref = 'light';

      this.track = APEX.buildTrack('coastal');
      this.weather = APEX.WEATHER_TYPES.sunset;
      this.weatherShiftTimer = 28;
      this.lightningFlash = 0;
      this.lightningCooldown = 6;

      // Championship state
      this.champRound = 0;
      this.champPoints = {};
      this.activeLevel = null;

      // Inputs
      this.keys = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };
      this.keys2 = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };
      this.touch = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };

      // Core dynamic state
      this.state = this._createEmptyState();
      this.rafId = null;
      this.lastTs = 0;
      this.accum = 0;
      this.countdownTimer = 0;
      this.lastCountInt = 4;

      this._bindInputs();
      this.startAttractMode();
      this._loop(performance.now());
    }

    _createEmptyState() {
      const car = APEX.CARS.find(c => c.id === APEX.Storage.data.selectedCar) || APEX.CARS[0];
      const style = APEX.Storage.getCarStyle(car.id);
      return {
        inRace: false,
        track: this.track,
        car,
        style,
        settings: APEX.Storage.data.settings,
        weather: this.weather,
        cameraMode: APEX.Storage.data.settings.camera || 0,
        time: 0,
        raceTime: 0,
        lapTime: 0,
        bestLap: null,
        lap: 1,
        totalLaps: 3,
        position: 0,
        totalProgress: 0,
        playerX: 0,
        playerSteer: 0,
        playerDriftAngle: 0,
        drifting: false,
        driftDir: 0,
        driftDuration: 0,
        driftSparkTier: 0,
        driftBank: 0,
        driftScore: 0,
        combo: 1,
        comboTimer: 0,
        speed: 0,
        maxSpeed: 3960,
        speedRatio: 0,
        braking: false,
        offRoad: false,
        nitro: 35,
        nitroActive: false,
        shockwaveTimer: 0,
        perfectNitroTimer: 0,
        drsAvailable: false,
        drsActive: false,
        drsTimer: 0,
        backfireTimer: 0,
        flatSpinTimer: 0,
        spinAngle: 0,
        touchDrive: false,
        tdLane: 0,
        showTelemetry: false,
        driftZoneAccum: 0,
        inDriftZone: false,
        slipstreaming: false,
        airY: 0,
        airVel: 0,
        airTimeAccum: 0,
        rollAngle: 0,
        rollVel: 0,
        damage: 0,
        nearMissCount: 0,
        obstaclesDestroyed: 0,
        coinsCollected: 0,
        countdownRatio: 0,
        bustedMeter: 0,
        sirenLevel: 0,
        heatLevel: 1,
        slowMoTimer: 0,
        isReplay: false,
        topSpeedKmh: 0,
        elimTimer: 18,
        endlessTimer: 35,
        checkpointCount: 0,
        lastCheckpointIdx: -1,
        shake: 0,
        lightningFlash: 0,
        rivals: [],
        traffic: [],
        currentGhost: [],
        ghostSampleTimer: 0,
        playbackGhost: null,
        ghostPoint: null,
        rank: 1,
        delta: 0,
        alertText: '',
        alertKind: '',
        alertTimer: 0,
        wrongWay: false,
        finishResults: null,
      };
    }

    startAttractMode() {
      this.mode = 'menu';
      const setup = APEX.Storage.data.lastSetup;
      this.track = APEX.buildTrack(setup.track || 'coastal');
      this.weather = APEX.WEATHER_TYPES[this.track.meta.defaultWeather] || APEX.WEATHER_TYPES.sunset;
      this.state = this._createEmptyState();
      this.state.track = this.track;
      this.state.weather = this.weather;
      this.state.inRace = false;
      this.state.speed = 2580;
      this.state.nitro = 80;
      this._spawnRivals(5, 'easy');
      this._spawnTraffic('light');
      APEX.Audio.updateDrive({ active: false });
    }

    startLevel(levelId) {
      const lvl = APEX.LEVELS.find(l => l.id === levelId);
      if (!lvl) return;
      this.activeLevel = lvl;
      this.startRace({
        mode: lvl.mode,
        track: lvl.track,
        weather: lvl.weather,
        difficulty: lvl.difficulty,
        laps: lvl.laps,
        traffic: lvl.traffic,
      }, false, true);
    }

    startRace(config, keepChamp = false, fromLevel = false) {
      if (!fromLevel) this.activeLevel = null;
      this.requestMobileLandscapeAndGyro();
      APEX.Audio.init();
      this.raceMode = config.mode || 'quick';
      this.trackId = config.track || 'coastal';
      this.weatherPref = config.weather || 'dynamic';
      this.difficultyId = config.difficulty || 'medium';
      this.totalLaps = this.raceMode === 'endless' ? 99 : (parseInt(config.laps, 10) || 3);
      this.trafficPref = this.raceMode === 'endless' ? 'heavy' : this.raceMode === 'timetrial' ? 'off' : (config.traffic || 'light');

      // Save setup preference
      APEX.Storage.data.lastSetup = {
        mode: this.raceMode,
        track: this.trackId,
        weather: this.weatherPref,
        difficulty: this.difficultyId,
        laps: parseInt(config.laps, 10) || 3,
        traffic: config.traffic || 'light',
      };
      APEX.Storage.save();

      // Championship setup
      if (this.raceMode === 'championship' && !keepChamp) {
        this.champRound = 0;
        this.champPoints = { PLAYER: 0 };
        APEX.AI_NAMES.forEach(a => (this.champPoints[a.name] = 0));
      }
      if (this.raceMode === 'championship') {
        this.trackId = APEX.TRACK_CATALOG[this.champRound % APEX.TRACK_CATALOG.length].id;
      }

      this.track = APEX.buildTrack(this.trackId);
      const initW = this.weatherPref === 'dynamic' ? this.track.meta.defaultWeather : this.weatherPref;
      this.weather = APEX.WEATHER_TYPES[initW] || APEX.WEATHER_TYPES.clear;
      this.weatherShiftTimer = 24 + Math.random() * 14;

      const car = APEX.CARS.find(c => c.id === APEX.Storage.data.selectedCar) || APEX.CARS[0];
      const eff = APEX.Storage.getEffectiveStats(car.id);
      const style = APEX.Storage.getCarStyle(car.id);

      this.state = this._createEmptyState();
      this.state.track = this.track;
      this.state.car = car;
      this.state.style = style;
      this.state.effStats = eff;
      this.state.weather = this.weather;
      this.state.inRace = true;
      this.state.isSplit = this.raceMode === 'split';
      this.state.totalLaps = this.totalLaps;
      // 50%-reduced realistic speed & smooth progressive launch acceleration
      this.state.maxSpeed = 3120 + eff.speed * 12.5;
      this.state.accelRate = 1400 + eff.accel * 9;
      this.state.handlingStat = 0.8 + eff.handling * 0.0065;
      this.state.nitroPower = 1.18 + eff.nitro * 0.0025;
      this.state.nitroCapMult = 0.85 + eff.nitro * 0.004;
      this.state.nitro = this.raceMode === 'drift' ? 50 : 35;
      this.state.elimTimer = 18;
      this.state.endlessTimer = 36;
      this.state.cameraMode = APEX.Storage.data.settings.camera || 0;

      // Load ghost car for Time Trial
      const rec = APEX.Storage.data.records[this.trackId];
      if (this.raceMode === 'timetrial' && rec && rec.ghost && rec.ghost.length > 5) {
        this.state.playbackGhost = rec.ghost;
      }

      // Spawn Player 2 for 2P Split-Screen
      if (this.state.isSplit) {
        this.state.playerX = -0.35;
        this.state.p2 = {
          car: APEX.CARS[1] || car,
          style: { paint: '#00b8e6', stripe: 'center', spoiler: 'gt', glow: '#00e5ff' },
          position: 0,
          totalProgress: 0,
          playerX: 0.35,
          playerSteer: 0,
          playerDriftAngle: 0,
          drifting: false,
          driftDir: 0,
          speed: 0,
          maxSpeed: this.state.maxSpeed,
          accelRate: this.state.accelRate,
          speedRatio: 0,
          braking: false,
          nitro: 35,
          nitroActive: false,
          airY: 0,
          airVel: 0,
          rollAngle: 0,
          rollVel: 0,
          lap: 1,
          rank: 2,
        };
      }

      // Spawn AI rivals & civilian traffic (or remote online players)
      if (this.raceMode === 'online' && config.onlineRoom) {
        this.state.isOnline = true;
        this.state.onlineRoomCode = config.onlineRoom.code;
        this.state.onlinePlayerId = config.onlinePlayerId;
        this.state.rivals = (config.onlineRoom.players || [])
          .filter(p => p.id !== config.onlinePlayerId)
          .map((p, idx) => ({
            id: p.id,
            name: p.name || `DRIVER ${idx + 1}`,
            carId: p.carId || 'solaris',
            style: p.style || { paint: '#38bdf8', stripe: 'center', spoiler: 'gt', glow: '#38bdf8' },
            color: '#38bdf8',
            isRemote: true,
            z: 200 + idx * 140,
            totalProgress: 200 + idx * 140,
            offset: idx % 2 === 0 ? -0.45 : 0.45,
            speed: 0,
            lap: 1,
            nitro: false,
            braking: false,
            eliminated: false,
            finished: false,
            finishTime: 0,
          }));
      } else {
        const rivalCount = this.raceMode === 'timetrial' ? 0 : this.raceMode === 'endless' ? 3 : this.raceMode === 'split' ? 6 : this.raceMode === 'police' ? 5 : 7;
        this._spawnRivals(rivalCount, this.difficultyId);
      }
      this._spawnTraffic(this.trafficPref);

      // Police Chase Mode: convert first 3 rivals into Police Interceptors + add roadblocks!
      if (this.raceMode === 'police') {
        for (let i = 0; i < Math.min(3, this.state.rivals.length); i++) {
          const r = this.state.rivals[i];
          r.isPolice = true;
          r.name = `UNIT 0${i + 1}`;
          r.color = '#141926';
          r.persona = 'blocker';
          r.baseMaxSpeed = this.state.maxSpeed * 0.98;
          r.z = 900 + i * 700;
          r.totalProgress = r.z;
        }
        // Add police roadblock barriers on straights
        for (let s = 45; s < this.track.totalSegments - 20; s += 110) {
          const seg = this.track.segments[s];
          if (Math.abs(seg.curve) < 1.8 && !seg.ramp) {
            const openLane = [-0.6, 0, 0.6][s % 3];
            [-0.6, 0, 0.6].forEach((lx, idx) => {
              if (lx !== openLane) {
                seg.obstacles.push({ id: `rb_${s}_${idx}`, type: 'barrier', laneX: lx, destroyed: false, isRoadblock: true });
              }
            });
          }
        }
      }

      this.replayFrames = [];
      this._replaySample = 0;
      this._replayIdx = 0;

      // Start countdown
      this.mode = 'countdown';
      this.countdownTimer = 3.2;
      this.lastCountInt = 4;
      this.ui.onRaceStart(this);
      APEX.Audio.startMusic();
    }

    _spawnRivals(count, diffId) {
      const diff = APEX.DIFFICULTY[diffId] || APEX.DIFFICULTY.medium;
      this.state.rivals = [];
      for (let i = 0; i < count; i++) {
        const ai = APEX.AI_NAMES[i % APEX.AI_NAMES.length];
        const styles = ['coupe', 'tuner', 'muscle', 'hyper'];
        const laneOff = (i % 2 === 0 ? -0.36 : 0.36);
        const startZ = (i + 1) * 580 + 420;
        this.state.rivals.push({
          id: i,
          name: ai.name,
          color: ai.color,
          persona: ai.persona,
          style: styles[i % styles.length],
          z: startZ,
          totalProgress: startZ,
          offset: laneOff,
          targetOffset: laneOff,
          speed: 0,
          baseMaxSpeed: (3180 + (count - i) * 78) * diff.aiSpeed,
          braking: false,
          nitro: false,
          laneTimer: 1.5 + Math.random() * 2.5,
          nearMissed: false,
          eliminated: false,
          lap: 1,
          finished: false,
          finishTime: 0,
        });
      }
    }

    _spawnTraffic(pref) {
      this.state.traffic = [];
      if (pref === 'off') return;
      const count = pref === 'heavy' ? 22 : 11;
      const types = ['sedan', 'van', 'truck'];
      const colors = ['#cbd5e1', '#64748b', '#3b82f6', '#ef4444', '#f59e0b', '#10b981'];
      for (let i = 0; i < count; i++) {
        const t = types[i % types.length];
        const lane = [-0.56, 0, 0.56][i % 3];
        const spawnZ = 3400 + (i * (this.track.trackLength - 4200)) / count;
        this.state.traffic.push({
          id: 100 + i,
          trafficType: t,
          color: colors[i % colors.length],
          z: spawnZ % this.track.trackLength,
          offset: lane,
          speed: t === 'truck' ? 1260 : t === 'van' ? 1470 : 1680 + Math.random() * 330,
          braking: false,
          nearMissed: false,
        });
      }
    }

    pause() {
      if (this.mode === 'racing' || this.mode === 'countdown') {
        this._prevMode = this.mode;
        this.mode = 'paused';
        APEX.Audio.updateDrive({ active: false });
        this.ui.onPause(this);
      }
    }

    resume() {
      if (this.mode === 'paused') {
        this.mode = this._prevMode || 'racing';
        this.ui.onResume(this);
      }
    }

    cycleCamera() {
      this.state.cameraMode = (this.state.cameraMode + 1) % 4;
      const labels = ['ASPHALT ACTION', 'HIGH CHASE', 'HOOD / COCKPIT', 'LOW BUMPER'];
      this.showAlert(`CAM: ${labels[this.state.cameraMode]}`, 'info', 1.4);
      APEX.Audio.playClick();
    }

    triggerFlatSpin() {
      const st = this.state;
      if (!st || st.flatSpinTimer > 0 || st.speedRatio < 0.25) return;
      st.flatSpinTimer = 0.55;
      st.spinAngle = 0;
      st.nitro = Math.min(100, st.nitro + 20);
      const pts = 250 * st.combo;
      st.driftScore += pts;
      APEX.Audio.playBoostPad();
      this.ui.popup(`360° FLAT SPIN! +${pts}`, 'gold');
    }

    toggleTouchDrive() {
      const st = this.state;
      if (!st) return;
      st.touchDrive = !st.touchDrive;
      st.tdLane = st.playerX;
      this.showAlert(st.touchDrive ? 'TOUCHDRIVE: ON' : 'TOUCHDRIVE: OFF', 'info', 1.4);
      APEX.Audio.playClick();
    }

    toggleTelemetry() {
      const st = this.state;
      if (!st) return;
      st.showTelemetry = !st.showTelemetry;
      this.showAlert(st.showTelemetry ? 'TELEMETRY: ON' : 'TELEMETRY: OFF', 'info', 1.2);
      APEX.Audio.playClick();
    }

    resetCarOnTrack() {
      if (this.mode !== 'racing') return;
      this.state.playerX = 0;
      this.state.speed *= 0.5;
      this.state.drifting = false;
      this.state.playerDriftAngle = 0;
      this.showAlert('BACK ON TRACK', 'info', 1.2);
    }

    nextChampRound() {
      this.champRound += 1;
      if (this.champRound >= APEX.TRACK_CATALOG.length) {
        this.champRound = 0;
      }
      this.startRace({
        mode: 'championship',
        track: APEX.TRACK_CATALOG[this.champRound].id,
        weather: this.weatherPref,
        difficulty: this.difficultyId,
        laps: this.totalLaps,
        traffic: this.trafficPref,
      }, true);
    }

    showAlert(text, kind = '', duration = 2.0) {
      this.state.alertText = text;
      this.state.alertKind = kind;
      this.state.alertTimer = duration;
    }

    _loop(ts) {
      const dt = Math.min(0.05, (ts - (this.lastTs || ts)) / 1000);
      this.lastTs = ts;
      this.accum += dt;

      while (this.accum >= STEP) {
        this._fixedUpdate(STEP);
        this.accum -= STEP;
      }

      this.renderer.render(this.state);
      if (this.mode === 'racing' || this.mode === 'countdown') {
        this.ui.updateHud(this.state, this);
      }

      this.rafId = requestAnimationFrame(t => this._loop(t));
    }

    _readGamepad(inp) {
      if (!navigator.getGamepads) return inp;
      const gp = navigator.getGamepads()[0];
      if (!gp) return inp;
      const out = { ...inp };
      const axis = gp.axes[0] || 0;
      if (axis < -0.22) out.left = true;
      if (axis > 0.22) out.right = true;
      if (gp.buttons[7]?.pressed || gp.buttons[0]?.pressed) out.gas = true;
      if (gp.buttons[6]?.pressed || gp.buttons[1]?.pressed) out.brake = true;
      if (gp.buttons[4]?.pressed || gp.buttons[2]?.pressed) out.drift = true;
      if (gp.buttons[5]?.pressed || gp.buttons[3]?.pressed) out.nitro = true;
      return out;
    }

    _fixedUpdate(dt) {
      const st = this.state;
      st.time += dt;
      if (st.shake > 0) st.shake = Math.max(0, st.shake - dt * 2.8);
      if (st.lightningFlash > 0) st.lightningFlash = Math.max(0, st.lightningFlash - dt * 3.2);
      if (st.alertTimer > 0) st.alertTimer = Math.max(0, st.alertTimer - dt);
      if (st.shockwaveTimer > 0) st.shockwaveTimer = Math.max(0, st.shockwaveTimer - dt);
      if (st.perfectNitroTimer > 0) st.perfectNitroTimer = Math.max(0, st.perfectNitroTimer - dt);
      if (st.backfireTimer > 0) st.backfireTimer = Math.max(0, st.backfireTimer - dt);
      if (st.flatSpinTimer > 0) {
        st.flatSpinTimer = Math.max(0, st.flatSpinTimer - dt);
        st.spinAngle = (1 - st.flatSpinTimer / 0.55) * Math.PI * 2;
        if (st.flatSpinTimer <= 0) st.spinAngle = 0;
      }

      // Menu Attract Mode auto-drive!
      if (this.mode === 'menu') {
        const seg = this.track.segments[Math.floor(st.position / SEGMENT_LENGTH) % this.track.totalSegments];
        st.position = (st.position + st.speed * dt) % this.track.trackLength;
        st.playerSteer += (seg.curve * 0.14 - st.playerSteer) * 0.08;
        st.playerX = Math.sin(st.time * 0.35) * 0.28;
        st.speedRatio = 0.78;
        this._updateTraffic(dt);
        this._updateRivals(dt, true);
        this._rebuildSegmentCars();
        return;
      }

      if (this.mode === 'paused' || this.mode === 'finished') return;

      // Instant 3D Race Replay Playback Mode
      if (this.mode === 'replay') {
        if (this.replayFrames.length === 0) {
          this.stopReplay();
          return;
        }
        this._replayPlayTimer = (this._replayPlayTimer || 0) + dt;
        if (this._replayPlayTimer >= 0.055) {
          this._replayPlayTimer = 0;
          const fr = this.replayFrames[this._replayIdx % this.replayFrames.length];
          st.position = fr.z;
          st.playerX = fr.x;
          st.playerSteer = fr.steer;
          st.playerDriftAngle = fr.drift;
          st.nitroActive = fr.nitro;
          st.airY = fr.airY;
          st.rollAngle = fr.roll;
          st.speedRatio = fr.sr;
          fr.rivals.forEach((rz, idx) => {
            if (st.rivals[idx]) {
              st.rivals[idx].z = rz.z;
              st.rivals[idx].offset = rz.x;
            }
          });
          this._replayIdx = (this._replayIdx + 1) % this.replayFrames.length;
        }
        this._rebuildSegmentCars();
        return;
      }

      // Countdown phase (with idle/revving engine audio + cinematic pre-race orbit!)
      if (this.mode === 'countdown') {
        this.countdownTimer -= dt;
        st.countdownRatio = Math.max(0, Math.min(1, this.countdownTimer / 3.2));
        const revving = this.keys.gas || this.touch.gas;
        st._cdRpm = (st._cdRpm || 0.14) + (((revving ? 0.88 : 0.16) + Math.sin(st.time * 18) * (revving ? 0.08 : 0.01)) - (st._cdRpm || 0.14)) * 0.18;
        APEX.Audio.updateDrive({
          active: true,
          speedRatio: 0,
          rpm: st._cdRpm,
          gear: 1,
          driftIntensity: 0,
          nitroActive: false,
          rainIntensity: this.weather.rain,
          carStyle: st.car.style,
        });

        const cInt = Math.ceil(this.countdownTimer);
        if (cInt !== this.lastCountInt && cInt >= 0 && cInt <= 3) {
          this.lastCountInt = cInt;
          if (cInt > 0) {
            this.ui.showCountdown(String(cInt), false);
            APEX.Audio.playBeep(false);
          } else {
            this.ui.showCountdown('GO!', true);
            APEX.Audio.playBeep(true);
            st.countdownRatio = 0;
            const cdRpm = st._cdRpm || 0;
            if (cdRpm >= 0.62 && cdRpm <= 0.89) {
              st.speed = 950;
              st.nitro = Math.min(100, st.nitro + 22);
              st.backfireTimer = 0.28;
              st.driftScore += 300;
              APEX.Audio.playBoostPad();
              this.ui.popup('PERFECT LAUNCH! +22% NITRO', 'cyan');
            } else if (cdRpm > 0.89) {
              st.speed = 320;
              st.shake = 0.25;
              this.ui.popup('WHEELSPIN!', 'warn');
            }
            this.mode = 'racing';
          }
        }
        this._rebuildSegmentCars();
        return;
      }

      // Slow-Motion Bullet Time during cinematic Takedowns!
      if (st.slowMoTimer > 0) {
        st.slowMoTimer = Math.max(0, st.slowMoTimer - dt);
        dt = dt * 0.28;
      }

      // Active racing simulation
      let inp = this._readGamepad({
        left: this.keys.left || this.touch.left,
        right: this.keys.right || this.touch.right,
        gas: this.keys.gas || this.touch.gas,
        brake: this.keys.brake || this.touch.brake,
        drift: this.keys.drift || this.touch.drift,
        nitro: this.keys.nitro || this.touch.nitro,
      });

      const segIdx = Math.floor(st.position / SEGMENT_LENGTH) % this.track.totalSegments;
      const seg = this.track.segments[segIdx];
      const nextSeg = this.track.segments[(segIdx + 2) % this.track.totalSegments];

      st.raceTime += dt;
      st.lapTime += dt;

      // Dynamic weather mid-race transitions
      if (this.weatherPref === 'dynamic') {
        this.weatherShiftTimer -= dt;
        if (this.weatherShiftTimer <= 0) {
          const pool = ['clear', 'sunset', 'rain', 'storm', 'fog'];
          if (this.track.meta.biome === 'alpine') pool.push('snow');
          const nextW = pool[Math.floor(Math.random() * pool.length)];
          this.weather = APEX.WEATHER_TYPES[nextW];
          st.weather = this.weather;
          this.weatherShiftTimer = 26 + Math.random() * 14;
          this.showAlert(`WEATHER: ${this.weather.label}`, 'info', 2.4);
        }
      }

      // Lightning flashes in storms
      if (this.weather.lightning) {
        this.lightningCooldown -= dt;
        if (this.lightningCooldown <= 0) {
          st.lightningFlash = 1;
          st.shake = Math.max(st.shake, 0.35);
          this.lightningCooldown = 5 + Math.random() * 7;
          APEX.Audio.playThunder();
        }
      }

      // Handle Drift state + TouchDrive Assist (T) + Mobile 90° Landscape Tilt Steering
      let steerDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (steerDir === 0 && st.settings?.tiltSteer !== false && Math.abs(this.tiltSteerVal || 0) > 0.01) {
        steerDir = this.tiltSteerVal;
      }
      if (st.touchDrive) {
        // TouchDrive: auto-centers along optimal line; A/D shifts target lane
        if (steerDir !== 0) st.tdLane = Math.max(-0.7, Math.min(0.7, st.tdLane + steerDir * dt * 1.4));
        const laneErr = st.tdLane - st.playerX;
        steerDir = Math.max(-1, Math.min(1, laneErr * 3.2));
        inp = { ...inp, gas: true };
      }
      st.playerSteer += (steerDir - st.playerSteer) * 0.18;

      const minDriftSpeed = st.maxSpeed * 0.36;
      if (inp.drift && st.speed > minDriftSpeed && (steerDir !== 0 || st.drifting) && st.airY < 0.05) {
        if (!st.drifting && steerDir !== 0) {
          st.drifting = true;
          st.driftDir = steerDir;
          st.driftDuration = 0;
          st.driftSparkTier = 0;
        }
      } else {
        if (st.drifting) {
          // Release drift -> award mini-turbo & bank drift score!
          if (st.driftSparkTier >= 1) {
            const bonusSpeed = st.driftSparkTier === 3 ? 570 : st.driftSparkTier === 2 ? 360 : 210;
            st.speed = Math.min(st.maxSpeed * 1.28, st.speed + bonusSpeed);
            st.nitro = Math.min(100, st.nitro + st.driftSparkTier * 6);
            this.ui.popup(st.driftSparkTier === 3 ? 'ULTRA DRIFT BOOST!' : st.driftSparkTier === 2 ? 'SUPER MINI-TURBO!' : 'DRIFT BOOST!', st.driftSparkTier === 3 ? 'pink' : 'cyan');
            APEX.Audio.playBoostPad();
          }
          if (st.driftBank >= 60) {
            const pts = Math.round(st.driftBank * st.combo);
            st.driftScore += pts;
            st.combo = Math.min(8, st.combo + 1);
            st.comboTimer = 4.2;
            APEX.Storage.data.stats.drifts += 1;
            this.ui.popup(`DRIFT +${pts} (x${st.combo - 1})`, 'gold');
          }
        }
        st.drifting = false;
        st.driftDuration = 0;
        st.driftSparkTier = 0;
        st.driftBank = 0;
      }

      if (st.comboTimer > 0) {
        st.comboTimer -= dt;
        if (st.comboTimer <= 0) st.combo = 1;
      }

      // Compute drift angle, sparks & smoke
      const targetDriftAngle = st.drifting ? st.driftDir * (0.65 + steerDir * st.driftDir * 0.35) : 0;
      st.playerDriftAngle += (targetDriftAngle - st.playerDriftAngle) * 0.14;

      if (st.drifting) {
        const prevTier = st.driftSparkTier;
        st.driftDuration += dt;
        if (st.driftDuration > 2.3) st.driftSparkTier = 3;
        else if (st.driftDuration > 1.25) st.driftSparkTier = 2;
        else if (st.driftDuration > 0.45) st.driftSparkTier = 1;
        if (st.driftSparkTier > prevTier) {
          APEX.Audio.playDriftTierUp(st.driftSparkTier);
        }

        const wBonus = this.weather.driftBonus || 1.0;
        st.driftBank += dt * 420 * (st.speedRatio + 0.3) * wBonus;
        st.nitro = Math.min(100, st.nitro + dt * 13 * wBonus);

        // Smoke particles
        if (Math.random() < 0.7) {
          const sx = this.renderer.width / 2 - st.driftDir * 55;
          const sy = this.renderer.height * 0.91;
          this.renderer.addSmoke(sx, sy, -st.driftDir * (1.2 + Math.random() * 2), -1.2 - Math.random() * 1.5, this.weather.rain > 0 ? '#a8d8ff' : '#dce6f7', 9 + Math.random() * 8);
        }
      }

      // Nitro, Perfect Nitro (Blue Sweet-Spot 38%-62%) & Shockwave activation!
      const wantNitro = inp.nitro && st.nitro > 1;
      const nitroJustPressed = wantNitro && !this._prevNitroBtn;
      this._prevNitroBtn = wantNitro;
      if (wantNitro) {
        if (!st.nitroActive && st.nitro >= 98) {
          // SHOCKWAVE PULSE! Blasts nearby rivals & traffic away!
          st.shockwaveTimer = 1.4;
          st.shake = 0.8;
          this.renderer.triggerShockwaveRing();
          APEX.Audio.playShockwave();
          this.ui.popup('SHOCKWAVE NITRO!', 'pink');
          this._applyShockwaveBlast();
        } else if (nitroJustPressed && st.nitro >= 38 && st.nitro <= 62 && st.perfectNitroTimer <= 0) {
          st.perfectNitroTimer = 2.6;
          APEX.Audio.playBoostPad();
          this.ui.popup('PERFECT NITRO!', 'cyan');
        }
        st.nitroActive = true;
        const drainMult = st.perfectNitroTimer > 0 ? 0.55 : 1.0;
        const drain = (24 / st.nitroCapMult) * drainMult * dt;
        st.nitro = Math.max(0, st.nitro - drain);
      } else {
        st.nitroActive = false;
      }

      // Active DRS (Drag Reduction System) Straightaway Aero Mode
      st.drsAvailable = !st.offRoad && st.airY < 0.08 && st.speedRatio >= 0.56 && Math.abs(seg.curve) < 0.08 && Math.abs(nextSeg.curve) < 0.08;
      if (st.drsTimer > 0) st.drsTimer = Math.max(0, st.drsTimer - dt);
      if (st.drsActive && (inp.brake || st.offRoad || Math.abs(seg.curve) >= 0.16 || st.drsTimer <= 0)) {
        st.drsActive = false;
        st.drsTimer = 0;
      }

      // Acceleration / Braking / Top Speed + NFS Exhaust Backfire Pops
      st.braking = inp.brake;
      const topSpeed = st.maxSpeed * (st.nitroActive ? st.nitroPower : 1.0) * (st.slipstreaming ? 1.09 : 1.0) * (st.shockwaveTimer > 0 ? 1.12 : 1.0) * (st.perfectNitroTimer > 0 ? 1.08 : 1.0) * (st.drsActive ? 1.11 : 1.0);
      if (inp.gas) {
        const accelMult = (st.nitroActive ? 1.55 : 1.0) * (st.drsActive ? 1.18 : 1.0);
        st.speed += st.accelRate * accelMult * dt;
      } else if (inp.brake) {
        st.speed -= st.accelRate * 1.65 * dt;
      } else {
        st.speed -= st.accelRate * 0.36 * dt;
      }
      const curGear = Math.min(6, Math.max(1, Math.floor((st.speed / st.maxSpeed) * 5.6) + 1));
      if ((curGear > (st._lastGear || 1) && curGear >= 2) || (!inp.gas && st._wasGas && st.speedRatio > 0.62 && st.backfireTimer <= 0)) {
        st.backfireTimer = 0.16;
        APEX.Audio.playBackfire();
      }
      st._lastGear = curGear;
      st._wasGas = !!inp.gas;

      // Off-road drag
      st.offRoad = Math.abs(st.playerX) > 1.04;
      if (st.offRoad && st.airY < 0.05) {
        st.speed -= st.maxSpeed * 0.42 * dt;
        if (st.speed > st.maxSpeed * 0.48) st.speed -= st.maxSpeed * 0.35 * dt;
        st.shake = Math.max(st.shake, 0.14);
      }

      // Shockwave ready chime when Nitro hits full
      if (st.nitro >= 98 && !st._shockReadyPlayed) {
        st._shockReadyPlayed = true;
        APEX.Audio.playShockwaveReady();
      } else if (st.nitro < 90) {
        st._shockReadyPlayed = false;
      }

      // Puddle water splash + tiny drag
      if (seg.puddle && Math.abs(st.playerX - seg.puddle.laneX) < seg.puddle.width && st.airY < 0.05) {
        st.speed *= 0.996;
        if (!st._inPuddle) {
          st._inPuddle = true;
          APEX.Audio.playPuddleSplash();
        }
        if (Math.random() < 0.8) {
          this.renderer.addSmoke(this.renderer.width / 2 + (Math.random() - 0.5) * 90, this.renderer.height * 0.9, (Math.random() - 0.5) * 4, -2.5, '#9be8ff', 10);
        }
      } else {
        st._inPuddle = false;
      }

      // Boost pad!
      if (seg.boostPad && Math.abs(st.playerX - seg.boostPad.laneX) < 0.3 && st.airY < 0.12) {
        st.speed = Math.min(st.maxSpeed * 1.30, st.speed + 1440 * dt + 125);
        st.nitro = Math.min(100, st.nitro + 12 * dt);
        if (!st._onPad) {
          st._onPad = true;
          APEX.Audio.playBoostPad();
          this.ui.popup('BOOST PAD!', 'cyan');
        }
      } else {
        st._onPad = false;
      }

      // Coin pickups
      if (seg.coin && !seg.coin.taken && Math.abs(st.playerX - seg.coin.laneX) < 0.28) {
        seg.coin.taken = true;
        st.coinsCollected += 1;
        APEX.Storage.addCash(35);
        st.nitro = Math.min(100, st.nitro + 5);
        APEX.Audio.playCoin();
      }

      // Glowing Nitro Bottle pickups (+25% blue / +50% purple!)
      if (seg.nitroBottle && !seg.nitroBottle.taken && Math.abs(st.playerX - seg.nitroBottle.laneX) < 0.28 && st.airY < 0.25) {
        seg.nitroBottle.taken = true;
        const gain = seg.nitroBottle.super ? 50 : 25;
        st.nitro = Math.min(100, st.nitro + gain);
        APEX.Audio.playBoostPad();
        this.ui.popup(seg.nitroBottle.super ? 'SHOCKWAVE BOTTLE +50%' : 'NITRO +25%', seg.nitroBottle.super ? 'pink' : 'cyan');
      }

      // Asphalt-style Glowing Jump Ramps & Barrel-Roll Ramps (70%-reduced realistic jump height!)
      if (seg.ramp && st.airY <= 0.05 && Math.abs(st.playerX - seg.ramp.laneX) < 0.34 && st.speedRatio > 0.35) {
        st.airVel = 1.9 + st.speedRatio * 1.1;
        st.airTimeAccum = 0;
        st.nitro = Math.min(100, st.nitro + 12);
        APEX.Audio.playJumpLaunch();
        if (seg.ramp.barrel) {
          st.rollVel = Math.PI * 3.1;
          this.ui.popup('BARREL ROLL!', 'pink');
        } else {
          this.ui.popup('RAMP LAUNCH!', 'lime');
        }
      }

      // Secret Shortcut Gate (apex bypass + turbo skip!)
      if (seg.shortcutGate && !seg.shortcutGate.taken && Math.abs(st.playerX - seg.shortcutGate.laneX) < 0.28 && st.airY < 0.3) {
        seg.shortcutGate.taken = true;
        st.position += SEGMENT_LENGTH * 5;
        st.totalProgress += SEGMENT_LENGTH * 5;
        st.speed = Math.min(st.maxSpeed * 1.30, st.speed + 450);
        st.nitro = Math.min(100, st.nitro + 20);
        st.driftScore += 300 * st.combo;
        APEX.Audio.playBoostPad();
        this.ui.popup('SECRET SHORTCUT! +300', 'lime');
      }

      // Forza/NFS Corner Drift Zone Scoring
      if (seg.driftZone) {
        st.inDriftZone = true;
        if (st.drifting) {
          st.driftZoneAccum += dt * (220 + st.speedRatio * 340);
        }
      } else if (st.inDriftZone) {
        st.inDriftZone = false;
        if (st.driftZoneAccum >= 180) {
          const zPts = Math.round(st.driftZoneAccum);
          const zStars = zPts >= 500 ? '★★★' : zPts >= 320 ? '★★' : '★';
          const cash = zPts >= 500 ? 180 : zPts >= 320 ? 110 : 60;
          st.driftScore += zPts;
          APEX.Storage.addCash(cash);
          st.nitro = Math.min(100, st.nitro + 12);
          this.ui.refreshHeader();
          APEX.Audio.playNearMiss();
          this.ui.popup(`DRIFT ZONE ${zPts} ${zStars} +$${cash}`, 'gold');
        }
        st.driftZoneAccum = 0;
      }

      // Roadside Speed Trap Gates
      if (seg.speedTrap && (!st._lastTrapIdx || st._lastTrapIdx !== seg.index)) {
        st._lastTrapIdx = seg.index;
        const kmh = Math.round(st.speedRatio * 290);
        const tgt = seg.speedTrap.targetKmh || 220;
        const stars = kmh >= tgt ? '★★★' : kmh >= tgt * 0.85 ? '★★' : '★';
        const bonus = kmh >= tgt ? 200 : kmh >= tgt * 0.85 ? 120 : 60;
        APEX.Storage.addCash(bonus);
        st.nitro = Math.min(100, st.nitro + 12);
        this.ui.refreshHeader();
        APEX.Audio.playNearMiss();
        this.ui.popup(`SPEED TRAP ${kmh} KM/H ${stars} +$${bonus}`, 'gold');
      }

      // Destructible 3D Road Obstacles (cones, crates, barrels, barriers!)
      if (seg.obstacles && seg.obstacles.length > 0 && st.airY < 0.25) {
        for (const obs of seg.obstacles) {
          if (!obs.destroyed && Math.abs(st.playerX - obs.laneX) < 0.24) {
            obs.destroyed = true;
            st.obstaclesDestroyed += 1;
            const pts = (obs.isRoadblock ? 400 : 150) * st.combo;
            st.driftScore += pts;
            st.nitro = Math.min(100, st.nitro + 8);
            st.speed *= obs.isRoadblock && !st.nitroActive ? 0.82 : 0.96;
            st.shake = Math.max(st.shake, 0.26);
            APEX.Audio.playCrash(0.45);
            this.ui.popup(obs.isRoadblock ? `ROADBLOCK SMASHED! +${pts}` : `DESTROY OBSTACLES x${st.obstaclesDestroyed} +${pts}`, 'gold');
            if (this.renderer.launchObstacle) this.renderer.launchObstacle(obs.id, st.speedRatio);
          }
        }
      }

      // Speed clamping & smooth cap decay
      if (st.speed > topSpeed) {
        st.speed += (topSpeed - st.speed) * Math.min(1, dt * 4.5);
      }
      st.speed = Math.max(0, st.speed);
      st.speedRatio = Math.min(1.4, st.speed / st.maxSpeed);

      const kmh = Math.round(st.speedRatio * 290);
      if (kmh > st.topSpeedKmh) st.topSpeedKmh = kmh;
      if (kmh >= 320 && st.nitroActive) {
        const ach = APEX.Storage.unlockAchievement('speed_demon');
        if (ach) this.ui.popup(`ACHIEVEMENT: ${ach.name}`, 'gold');
      }

      // Lateral Steering + Centrifugal Curve Push + Weather Grip
      const grip = this.weather.grip || 1.0;
      const steerRate = dt * 2.25 * st.handlingStat * (0.45 + 0.55 * Math.min(1, st.speedRatio)) * (st.drifting ? 1.18 : 1.0);
      if (st.drifting) {
        const combined = st.driftDir * 0.52 + steerDir * 0.72;
        st.playerX += combined * steerRate;
      } else {
        st.playerX += steerDir * steerRate;
      }
      // Centrifugal force pulls outward in curves
      st.playerX -= dt * seg.curve * st.speedRatio * (st.drifting ? 0.56 : 0.44) / grip;
      st.playerX = Math.max(-2.15, Math.min(2.15, st.playerX));

      // Jump / Airtime physics over steep hill crests!
      const slopeNow = seg.p2.world.y - seg.p1.world.y;
      const slopeNext = nextSeg.p2.world.y - nextSeg.p1.world.y;
      if (st.airY <= 0 && slopeNow > 480 && slopeNext < slopeNow - 180 && st.speedRatio > 0.75) {
        st.airVel = (st.speedRatio * 1.55);
        st.airTimeAccum = 0;
        APEX.Audio.playJumpLaunch();
        const ach = APEX.Storage.unlockAchievement('air_ace');
        if (ach) this.ui.popup(`ACHIEVEMENT: ${ach.name}`, 'gold');
      }
      if (st.airY > 0 || st.airVel > 0) {
        st.airY += st.airVel * dt;
        st.airVel -= 7.8 * dt;
        st.airTimeAccum += dt;
        if (st.rollVel !== 0) st.rollAngle += st.rollVel * dt;
        if (st.airY <= 0) {
          st.airY = 0;
          st.airVel = 0;
          const rolled = Math.abs(st.rollAngle) > 2.5;
          st.rollAngle = 0;
          st.rollVel = 0;
          st.shake = Math.max(st.shake, 0.3);
          APEX.Audio.playLandingThud();
          if (rolled) {
            const pts = 500 * st.combo;
            st.driftScore += pts;
            st.nitro = Math.min(100, st.nitro + 20);
            this.ui.popup(`BARREL ROLL LANDED! +${pts}`, 'pink');
          } else if (st.airTimeAccum > 0.35) {
            const pts = Math.round(st.airTimeAccum * 550 * st.combo);
            st.driftScore += pts;
            st.nitro = Math.min(100, st.nitro + 12);
            this.ui.popup(`AIRTIME! +${pts}`, 'lime');
          }
          st.airTimeAccum = 0;
        }
      }

      // Advance position along track & check laps/checkpoints
      const prevPos = st.position;
      st.position += st.speed * dt;
      st.totalProgress += st.speed * dt;

      if (st.position >= this.track.trackLength) {
        st.position -= this.track.trackLength;
        this._onLapComplete();
      } else if (seg.isCheckpoint && segIdx !== st.lastCheckpointIdx && prevPos < st.position) {
        st.lastCheckpointIdx = segIdx;
        if (this.raceMode === 'endless') {
          st.endlessTimer += 14;
          st.checkpointCount += 1;
          APEX.Audio.playLap();
          this.ui.popup('CHECKPOINT! +14s', 'lime');
        }
      }

      // Reset coins, nitro bottles, shortcuts & obstacles each lap
      if (st.position < prevPos) {
        for (const s of this.track.segments) {
          if (s.coin) s.coin.taken = false;
          if (s.nitroBottle) s.nitroBottle.taken = false;
          if (s.shortcutGate) s.shortcutGate.taken = false;
          if (s.obstacles) s.obstacles.forEach(o => (o.destroyed = false));
        }
      }

      // Record Ghost Car samples for Time Trial
      if (this.raceMode === 'timetrial') {
        st.ghostSampleTimer += dt;
        if (st.ghostSampleTimer >= 0.08) {
          st.ghostSampleTimer = 0;
          st.currentGhost.push({ t: Number(st.lapTime.toFixed(2)), z: Math.round(st.position), x: Number(st.playerX.toFixed(2)) });
        }
        if (st.playbackGhost && st.playbackGhost.length > 1) {
          let gp = st.playbackGhost[0];
          for (let i = 0; i < st.playbackGhost.length; i++) {
            if (st.playbackGhost[i].t <= st.lapTime) gp = st.playbackGhost[i];
            else break;
          }
          st.ghostPoint = gp;
          st.delta = st.lapTime - (gp.t || 0);
        }
      }

      // Update AI Rivals, Player 2 (if Split-Screen), Traffic, Slipstream, Collisions & Near-Misses
      if (st.isSplit && st.p2) {
        this._updatePlayer2(dt);
      }
      this._updateRivals(dt, false);
      if (st.isOnline) this._syncOnline(dt);
      this._updateTraffic(dt);
      this._handleInteractions(dt);
      this._rebuildSegmentCars();

      // Mode-specific timers (+ warning ticks in final 5 seconds)
      if (this.raceMode === 'elimination') {
        const prevSec = Math.ceil(st.elimTimer);
        st.elimTimer -= dt;
        const curSec = Math.ceil(st.elimTimer);
        if (curSec !== prevSec && curSec <= 5 && curSec > 0) {
          APEX.Audio.playWarningTick();
        }
        if (st.elimTimer <= 0) {
          this._triggerElimination();
          st.elimTimer = 18;
        }
      } else if (this.raceMode === 'endless') {
        const prevSec = Math.ceil(st.endlessTimer);
        st.endlessTimer -= dt;
        const curSec = Math.ceil(st.endlessTimer);
        if (curSec !== prevSec && curSec <= 5 && curSec > 0) {
          APEX.Audio.playWarningTick();
        }
        if (st.endlessTimer <= 0) {
          this._finishRace('TIME UP!');
        }
      }

      // Record 3D Race Replay telemetry frames
      this._replaySample = (this._replaySample || 0) + dt;
      if (this._replaySample >= 0.06 && this.replayFrames.length < 1200) {
        this._replaySample = 0;
        this.replayFrames.push({
          z: st.position,
          x: st.playerX,
          steer: st.playerSteer,
          drift: st.playerDriftAngle,
          nitro: st.nitroActive,
          airY: st.airY,
          roll: st.rollAngle,
          sr: st.speedRatio,
          rivals: st.rivals.map(r => ({ z: r.z, x: r.offset })),
        });
      }

      // Update Police Pursuit Siren & Busted Meter
      if (this.raceMode === 'police') {
        st.heatLevel = Math.min(3, 1 + Math.floor(st.raceTime / 25));
        let closestDist = 99999;
        for (const r of st.rivals) {
          if (!r.isPolice || r.eliminated) continue;
          const d = Math.abs(this._wrappedDist(st.position, r.z));
          if (d < closestDist) closestDist = d;
        }
        st.sirenLevel = closestDist < 3200 ? Math.max(0.25, 1 - closestDist / 3200) : 0.15;
        if (closestDist < 420 && st.speedRatio < 0.34) {
          st.bustedMeter = Math.min(100, st.bustedMeter + dt * 32);
          this.showAlert(`GETTING BUSTED! ${Math.round(st.bustedMeter)}%`, '', 0.4);
          if (st.bustedMeter >= 100) {
            this._finishRace('BUSTED BY POLICE!');
            return;
          }
        } else {
          st.bustedMeter = Math.max(0, st.bustedMeter - dt * 24);
        }
      } else {
        st.sirenLevel = 0;
      }

      // Calculate live race rank
      this._updateRank();

      // Update continuous engine/screech/gravel/wind/nitro/rain/siren Web Audio
      const gear = Math.min(6, Math.max(1, Math.floor(st.speedRatio * 5.6) + 1));
      const rpm = Math.min(1, ((st.speedRatio * 5.6) % 1) * 0.8 + st.speedRatio * 0.35);
      APEX.Audio.updateDrive({
        active: true,
        speedRatio: st.speedRatio,
        rpm,
        gear,
        driftIntensity: st.drifting ? Math.min(1, st.speedRatio) : 0,
        nitroActive: st.nitroActive,
        rainIntensity: this.weather.rain,
        offRoad: st.offRoad,
        slipstream: st.slipstreaming,
        carStyle: st.car.style,
        airborne: st.airY > 0.05,
        sirenLevel: st.sirenLevel,
      });
    }

    _updatePlayer2(dt) {
      const st = this.state;
      const p2 = st.p2;
      const inp = this.keys2;
      const segIdx = Math.floor(p2.position / SEGMENT_LENGTH) % this.track.totalSegments;
      const seg = this.track.segments[segIdx];
      const steerDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      p2.playerSteer += (steerDir - p2.playerSteer) * 0.18;

      if (inp.drift && p2.speed > p2.maxSpeed * 0.36 && (steerDir !== 0 || p2.drifting) && p2.airY < 0.05) {
        if (!p2.drifting && steerDir !== 0) {
          p2.drifting = true;
          p2.driftDir = steerDir;
        }
      } else {
        p2.drifting = false;
      }
      const targetDrift = p2.drifting ? p2.driftDir * (0.65 + steerDir * p2.driftDir * 0.35) : 0;
      p2.playerDriftAngle += (targetDrift - p2.playerDriftAngle) * 0.14;
      if (p2.drifting) p2.nitro = Math.min(100, p2.nitro + dt * 13);

      p2.nitroActive = inp.nitro && p2.nitro > 1;
      if (p2.nitroActive) p2.nitro = Math.max(0, p2.nitro - dt * 24);

      p2.braking = inp.brake;
      const top = p2.maxSpeed * (p2.nitroActive ? st.nitroPower : 1.0);
      if (inp.gas) p2.speed += p2.accelRate * (p2.nitroActive ? 1.55 : 1.0) * dt;
      else if (inp.brake) p2.speed -= p2.accelRate * 1.65 * dt;
      else p2.speed -= p2.accelRate * 0.36 * dt;

      if (Math.abs(p2.playerX) > 1.04 && p2.airY < 0.05) {
        p2.speed -= p2.maxSpeed * 0.42 * dt;
      }
      if (seg.boostPad && Math.abs(p2.playerX - seg.boostPad.laneX) < 0.3 && p2.airY < 0.12) {
        p2.speed = Math.min(p2.maxSpeed * 1.30, p2.speed + 1440 * dt + 125);
      }
      if (seg.ramp && p2.airY <= 0.05 && Math.abs(p2.playerX - seg.ramp.laneX) < 0.34 && p2.speedRatio > 0.35) {
        p2.airVel = 1.9 + p2.speedRatio * 1.1;
        if (seg.ramp.barrel) p2.rollVel = Math.PI * 3.1;
      }
      if (p2.airY > 0 || p2.airVel > 0) {
        p2.airY += p2.airVel * dt;
        p2.airVel -= 7.8 * dt;
        if (p2.rollVel !== 0) p2.rollAngle += p2.rollVel * dt;
        if (p2.airY <= 0) { p2.airY = 0; p2.airVel = 0; p2.rollAngle = 0; p2.rollVel = 0; }
      }

      if (p2.speed > top) p2.speed += (top - p2.speed) * Math.min(1, dt * 4.5);
      p2.speed = Math.max(0, p2.speed);
      p2.speedRatio = Math.min(1.4, p2.speed / p2.maxSpeed);

      const grip = this.weather.grip || 1.0;
      const steerRate = dt * 2.25 * st.handlingStat * (0.45 + 0.55 * Math.min(1, p2.speedRatio)) * (p2.drifting ? 1.18 : 1.0);
      p2.playerX += (p2.drifting ? p2.driftDir * 0.52 + steerDir * 0.72 : steerDir) * steerRate;
      p2.playerX -= dt * seg.curve * p2.speedRatio * (p2.drifting ? 0.56 : 0.44) / grip;
      p2.playerX = Math.max(-2.15, Math.min(2.15, p2.playerX));

      // P1 vs P2 bumper collision
      const dz12 = Math.abs(this._wrappedDist(st.position, p2.position));
      const dx12 = st.playerX - p2.playerX;
      if (dz12 < 160 && Math.abs(dx12) < 0.30 && Math.abs(st.airY - p2.airY) < 0.25) {
        const push = dx12 >= 0 ? 0.14 : -0.14;
        st.playerX += push;
        p2.playerX -= push;
        st.speed *= 0.85;
        p2.speed *= 0.85;
        APEX.Audio.playCrash(0.5);
      }

      p2.position += p2.speed * dt;
      p2.totalProgress += p2.speed * dt;
      if (p2.position >= this.track.trackLength) {
        p2.position -= this.track.trackLength;
        p2.lap += 1;
        if (p2.lap > st.totalLaps) {
          this._finishRace('PLAYER 2 WINS!');
        } else {
          APEX.Audio.playLap();
        }
      }
    }

    _updateRivals(dt, attract) {
      const st = this.state;
      const diff = APEX.DIFFICULTY[this.difficultyId] || APEX.DIFFICULTY.medium;
      const rubber = st.settings.rubberBand && !attract;

      for (const r of st.rivals) {
        if (r.eliminated) continue;
        if (r.isRemote) {
          r.z = (r.z + (r.speed || 0) * dt) % this.track.trackLength;
          r.totalProgress += (r.speed || 0) * dt;
          continue;
        }
        const segIdx = Math.floor(r.z / SEGMENT_LENGTH) % this.track.totalSegments;
        const seg = this.track.segments[segIdx];
        const curvePenalty = 1 - Math.min(0.24, Math.abs(seg.curve) * 0.032);

        let target = r.baseMaxSpeed * curvePenalty;
        if (r.isPolice && !attract) {
          // Police Interceptors dynamically match pace to pursue and box in the player!
          const gap = st.totalProgress - r.totalProgress;
          target = Math.max(st.maxSpeed * 0.72, st.speed * 1.04) + Math.max(-1200, Math.min(1800, gap * 1.2));
        } else if (rubber) {
          const gap = st.totalProgress - r.totalProgress;
          if (gap > 2600) target *= 1 + diff.rubberStrength;
          else if (gap < -2600) target *= 1 - diff.rubberStrength * 0.7;
        }

        // AI persona lane steering
        r.laneTimer -= dt;
        if (r.laneTimer <= 0) {
          r.laneTimer = 1.6 + Math.random() * 2.4;
          if (r.persona === 'blocker' && Math.abs(st.totalProgress - r.totalProgress) < 1600) {
            r.targetOffset = Math.max(-0.65, Math.min(0.65, st.playerX));
          } else if (r.persona === 'apex') {
            r.targetOffset = seg.curve > 0.5 ? 0.45 : seg.curve < -0.5 ? -0.45 : (Math.random() - 0.5) * 0.9;
          } else {
            r.targetOffset = (Math.random() - 0.5) * 1.25;
          }
        }
        r.offset += (r.targetOffset - r.offset) * dt * 1.8;

        r.braking = Math.abs(seg.curve) > 4.2 && r.speed > target * 0.96;
        r.nitro = Math.random() < 0.002 && r.speed < target * 1.05;
        r.speed += (target * (r.nitro ? 1.12 : 1) - r.speed) * dt * 0.9;

        const dz = r.speed * dt;
        r.z += dz;
        r.totalProgress += dz;
        if (r.z >= this.track.trackLength) {
          r.z -= this.track.trackLength;
          r.lap += 1;
          if (!attract && r.lap > st.totalLaps && !r.finished) {
            r.finished = true;
            r.finishTime = st.raceTime;
          }
        }
      }
    }

    _syncOnline(dt) {
      const st = this.state;
      this._onlineSyncAccum = (this._onlineSyncAccum || 0) + dt;
      if (this._onlineSyncAccum < 0.07 || this._onlineSyncBusy) return;
      this._onlineSyncAccum = 0;
      this._onlineSyncBusy = true;
      fetch('/api/rooms/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: st.onlineRoomCode,
          playerId: st.onlinePlayerId,
          z: st.position,
          offset: st.playerX,
          speed: st.speed,
          lap: st.lap,
          totalProgress: st.totalProgress,
          nitroActive: st.nitroActive,
          braking: st.braking,
          finished: false,
          finishTime: st.raceTime,
        }),
      })
        .then(r => (r.ok ? r.json() : null))
        .then(json => {
          if (!json || !json.room || !this.state.isOnline) return;
          for (const p of json.room.players || []) {
            if (p.id === this.state.onlinePlayerId) continue;
            let r = this.state.rivals.find(x => x.id === p.id);
            if (!r) {
              r = {
                id: p.id,
                name: p.name,
                carId: p.carId || 'solaris',
                style: p.style || { paint: '#38bdf8' },
                color: '#38bdf8',
                isRemote: true,
                z: p.z || 0,
                offset: p.offset || 0,
                speed: p.speed || 0,
                lap: p.lap || 1,
                totalProgress: p.totalProgress || 0,
                eliminated: false,
                finished: false,
                finishTime: 0,
              };
              this.state.rivals.push(r);
            } else {
              r.z = p.z ?? r.z;
              r.offset += ((p.offset ?? r.offset) - r.offset) * 0.55;
              r.speed = p.speed ?? r.speed;
              r.lap = p.lap ?? r.lap;
              r.totalProgress = p.totalProgress ?? r.totalProgress;
              r.nitro = !!p.nitroActive;
              r.braking = !!p.braking;
              r.finished = !!p.finished;
              r.finishTime = p.finishTime || 0;
            }
          }
        })
        .catch(() => {})
        .finally(() => { this._onlineSyncBusy = false; });
    }

    _updateTraffic(dt) {
      for (const t of this.state.traffic) {
        t.z = (t.z + t.speed * dt) % this.track.trackLength;
      }
    }

    _applyShockwaveBlast() {
      const st = this.state;
      const pushList = [...st.rivals, ...st.traffic];
      for (const c of pushList) {
        const dz = this._wrappedDist(st.position, c.z);
        if (dz > -600 && dz < 1800) {
          c.offset += (c.offset >= st.playerX ? 1 : -1) * 0.65;
          c.offset = Math.max(-0.95, Math.min(0.95, c.offset));
          if (c.speed) c.speed *= 0.85;
        }
      }
    }

    _wrappedDist(fromZ, toZ) {
      let d = toZ - fromZ;
      const half = this.track.trackLength / 2;
      if (d > half) d -= this.track.trackLength;
      if (d < -half) d += this.track.trackLength;
      return d;
    }

    _handleInteractions(dt) {
      const st = this.state;
      let drafting = false;
      const all = [...st.rivals.filter(r => !r.eliminated), ...st.traffic];

      for (const c of all) {
        const dz = this._wrappedDist(st.position, c.z);
        const dx = Math.abs(st.playerX - c.offset);

        // Slipstream / Drafting zone directly behind car!
        if (dz > 220 && dz < 1850 && dx < 0.24 && st.speedRatio > 0.55) {
          drafting = true;
          st.nitro = Math.min(100, st.nitro + dt * 9);
        }

        // Collision check (+ Cinematic Slow-Motion Takedowns!)
        const hitW = c.trafficType === 'truck' ? 0.40 : 0.32;
        if (dz > -140 && dz < 190 && dx < hitW && st.airY < 0.25) {
          const isSpinKD = !c.trafficType && st.flatSpinTimer > 0;
          const isTakedown = !c.trafficType && (isSpinKD || st.shockwaveTimer > 0 || (st.nitroActive && st.speedRatio > 0.85));
          if (isTakedown || st.shockwaveTimer > 0) {
            c.offset += (c.offset >= st.playerX ? 1 : -1) * 0.85;
            c.speed = (c.speed || 0) * 0.45;
            const pts = (isSpinKD ? 400 : isTakedown ? 350 : 250) * st.combo;
            st.driftScore += pts;
            st.nitro = Math.min(100, st.nitro + (isSpinKD ? 25 : 15));
            st.shake = 0.65;
            if (isTakedown) {
              st.slowMoTimer = 0.85;
              this.ui.popup(isSpinKD ? `360° KNOCKDOWN! +${pts}` : `SLOW-MO TAKEDOWN! +${pts}`, 'pink');
            } else {
              this.ui.popup(`TAKEDOWN! +${pts}`, 'pink');
            }
            APEX.Audio.playCrash(0.65);
          } else {
            const impact = Math.max(0.35, st.speedRatio);
            st.speed *= c.trafficType ? 0.48 : 0.68;
            st.damage = Math.min(100, st.damage + (c.trafficType ? 9 : 4.5));
            st.playerX += (st.playerX < c.offset ? -0.18 : 0.18);
            st.shake = Math.max(st.shake, 0.72 * impact);
            APEX.Audio.playCrash(impact);
            this.ui.hitFlash();
            if (st.damage >= 100) {
              st.damage = 35;
              st.speed *= 0.55;
              this.showAlert('CHASSIS REPAIRED!', 'info', 1.8);
              APEX.Audio.playUpgrade();
            }
          }
          c.nearMissed = true;
        } else if (dz < -40 && dz > -360 && dx >= hitW && dx < 0.62 && st.speedRatio > 0.62 && !c.nearMissed) {
          // Near Miss bonus!
          c.nearMissed = true;
          st.nearMissCount += 1;
          st.nitro = Math.min(100, st.nitro + 11);
          const pts = 150 * st.combo;
          st.driftScore += pts;
          APEX.Storage.data.stats.nearMisses += 1;
          APEX.Audio.playNearMiss();
          this.ui.popup(`NEAR MISS! +${pts}`, 'cyan');
          if (st.nearMissCount >= 5) {
            const ach = APEX.Storage.unlockAchievement('near_miss');
            if (ach) this.ui.popup(`ACHIEVEMENT: ${ach.name}`, 'gold');
          }
        } else if (dz > 600) {
          c.nearMissed = false;
        }
      }

      st.slipstreaming = drafting;
    }

    _rebuildSegmentCars() {
      const segs = this.track.segments;
      for (let i = 0; i < segs.length; i++) segs[i].cars.length = 0;

      for (const r of this.state.rivals) {
        if (r.eliminated) continue;
        const idx = Math.floor(r.z / SEGMENT_LENGTH) % segs.length;
        segs[idx].cars.push({ ...r, percent: (r.z % SEGMENT_LENGTH) / SEGMENT_LENGTH });
      }
      for (const t of this.state.traffic) {
        const idx = Math.floor(t.z / SEGMENT_LENGTH) % segs.length;
        segs[idx].cars.push({ ...t, percent: (t.z % SEGMENT_LENGTH) / SEGMENT_LENGTH });
      }
      if (this.state.ghostPoint) {
        const g = this.state.ghostPoint;
        const idx = Math.floor(g.z / SEGMENT_LENGTH) % segs.length;
        segs[idx].cars.push({
          isGhost: true,
          color: '#00e5ff',
          offset: g.x,
          percent: (g.z % SEGMENT_LENGTH) / SEGMENT_LENGTH,
          style: this.state.car.style,
        });
      }
    }

    _onLapComplete() {
      const st = this.state;
      const lapT = st.lapTime;
      const newBest = APEX.Storage.updateTrackRecord(this.trackId, {
        lapTime: lapT,
        ghost: st.currentGhost.slice(),
      });
      if (!st.bestLap || lapT < st.bestLap) st.bestLap = lapT;

      if (this.raceMode === 'timetrial') {
        st.playbackGhost = st.currentGhost.slice();
      }
      st.currentGhost = [];
      st.lapTime = 0;
      st.lap += 1;

      if (this.raceMode === 'endless') {
        st.endlessTimer += 20;
        APEX.Audio.playLap();
        this.ui.popup('LAP BONUS! +20s', 'lime');
        return;
      }

      if (st.lap > st.totalLaps) {
        this._finishRace(this.raceMode === 'drift' ? 'DRIFT COMPLETE!' : st.rank === 1 ? 'VICTORY!' : 'RACE COMPLETE!');
      } else {
        APEX.Audio.playLap();
        const tag = st.lap === st.totalLaps ? 'FINAL LAP!' : `LAP ${st.lap} / ${st.totalLaps}`;
        this.showAlert(newBest ? `${tag} • NEW BEST!` : tag, 'info', 2.4);
      }
    }

    _triggerElimination() {
      const alive = this.state.rivals.filter(r => !r.eliminated);
      if (alive.length === 0) {
        this._finishRace('LAST SURVIVOR!');
        return;
      }
      const standings = [
        { isPlayer: true, prog: this.state.totalProgress, name: 'YOU' },
        ...alive.map(r => ({ isPlayer: false, rival: r, prog: r.totalProgress, name: r.name })),
      ].sort((a, b) => a.prog - b.prog);

      const last = standings[0];
      if (last.isPlayer) {
        this._finishRace('ELIMINATED!');
      } else {
        last.rival.eliminated = true;
        this.showAlert(`${last.name} ELIMINATED!`, '', 2.4);
        APEX.Audio.playCrash(0.75);
        if (this.state.rivals.filter(r => !r.eliminated).length === 0) {
          this._finishRace('VICTORY! SURVIVOR!');
        }
      }
    }

    _updateRank() {
      let ahead = 0;
      for (const r of this.state.rivals) {
        if (r.eliminated) continue;
        if (r.totalProgress > this.state.totalProgress) ahead += 1;
      }
      if (this.state.isSplit && this.state.p2 && this.state.p2.totalProgress > this.state.totalProgress) {
        ahead += 1;
      }
      this.state.rank = ahead + 1;

      if (this.state.isSplit && this.state.p2) {
        let p2Ahead = this.state.totalProgress > this.state.p2.totalProgress ? 1 : 0;
        for (const r of this.state.rivals) {
          if (!r.eliminated && r.totalProgress > this.state.p2.totalProgress) p2Ahead += 1;
        }
        this.state.p2.rank = p2Ahead + 1;
      }
    }

    startReplay() {
      if (!this.replayFrames || this.replayFrames.length < 4) return;
      this.mode = 'replay';
      this._replayIdx = 0;
      this.state.isReplay = true;
      this.ui.onReplayStart(this);
    }

    stopReplay() {
      this.state.isReplay = false;
      this.mode = 'finished';
      this.ui.showScreen('results');
    }

    _finishRace(title) {
      const st = this.state;
      // Bank any active drift score when crossing the finish line
      if (st.drifting && st.driftBank >= 20) {
        st.driftScore += Math.round(st.driftBank * st.combo);
        st.driftBank = 0;
        st.drifting = false;
      }
      this.mode = 'finished';
      APEX.Audio.updateDrive({ active: false });
      const won = st.rank === 1;
      APEX.Audio.playFanfare(won);

      const diff = APEX.DIFFICULTY[this.difficultyId] || APEX.DIFFICULTY.medium;
      const baseCash = Math.max(250, (9 - st.rank) * 260);
      const driftCash = Math.round(st.driftScore * 0.25);
      const coinCash = st.coinsCollected * 35;
      const totalReward = Math.round((baseCash + driftCash) * diff.rewardMult);
      const xpGain = Math.round((120 + (9 - st.rank) * 45 + st.driftScore * 0.05) * diff.rewardMult);

      APEX.Storage.addCash(totalReward);
      const leveledUp = APEX.Storage.addXp(xpGain);
      APEX.Storage.data.stats.races += 1;
      if (won) APEX.Storage.data.stats.wins += 1;
      if (st.topSpeedKmh > APEX.Storage.data.stats.topSpeedKmh) {
        APEX.Storage.data.stats.topSpeedKmh = st.topSpeedKmh;
      }
      APEX.Storage.updateTrackRecord(this.trackId, {
        raceTime: st.raceTime,
        driftScore: st.driftScore,
      });

      // Achievements
      const unlocked = [];
      if (won) {
        const a = APEX.Storage.unlockAchievement('first_win');
        if (a) unlocked.push(a);
      }
      if (st.driftScore >= 2500) {
        const a = APEX.Storage.unlockAchievement('drift_king');
        if (a) unlocked.push(a);
      }

      // Build standings table
      const table = [
        { name: 'YOU (' + st.car.name + ')', isPlayer: true, prog: st.totalProgress, time: st.raceTime, elim: title === 'ELIMINATED!' },
        ...st.rivals.map(r => ({ name: r.name, isPlayer: false, prog: r.totalProgress, time: r.finishTime || (st.raceTime + Math.max(0.4, (st.totalProgress - r.totalProgress) / 9000)), elim: r.eliminated })),
      ].sort((a, b) => (a.elim !== b.elim ? (a.elim ? 1 : -1) : b.prog - a.prog));

      // Championship points
      if (this.raceMode === 'championship') {
        const ptsTable = [25, 18, 15, 12, 10, 8, 6, 4];
        table.forEach((row, idx) => {
          const key = row.isPlayer ? 'PLAYER' : row.name;
          this.champPoints[key] = (this.champPoints[key] || 0) + (ptsTable[idx] || 1);
        });
        if (this.champRound >= APEX.TRACK_CATALOG.length - 1) {
          const myPts = this.champPoints.PLAYER || 0;
          const maxPts = Math.max(...Object.values(this.champPoints));
          if (myPts >= maxPts) {
            const a = APEX.Storage.unlockAchievement('champion');
            if (a) unlocked.push(a);
          }
        }
      }

      // Evaluate Racing Level progression & 3-star objective!
      let levelResult = null;
      if (this.activeLevel) {
        levelResult = APEX.Storage.completeLevel(this.activeLevel.id, {
          rank: st.rank,
          time: st.raceTime,
          driftScore: st.driftScore,
          checkpoints: st.checkpointCount,
        });
      }

      APEX.Storage.save();

      st.finishResults = {
        title,
        rank: st.rank,
        raceTime: st.raceTime,
        bestLap: st.bestLap,
        driftScore: st.driftScore,
        nearMisses: st.nearMissCount,
        topSpeedKmh: st.topSpeedKmh,
        reward: totalReward + coinCash + (levelResult ? levelResult.rewardBonus : 0),
        xpGain,
        leveledUp,
        unlocked,
        table,
        activeLevel: this.activeLevel,
        levelResult,
        champDone: this.raceMode === 'championship' && this.champRound >= APEX.TRACK_CATALOG.length - 1,
        champRound: this.champRound + 1,
        champPts: this.champPoints.PLAYER || 0,
      };
      this.ui.onRaceFinish(this);
    }

    _bindInputs() {
      const mapKey = (e, down) => {
        const k = e.key.toLowerCase();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
          e.preventDefault();
        }
        if (this.state && this.state.isSplit) {
          // 2P Split-Screen dedicated controls: P1 = WASD + Space + LShift/E, P2 = Arrows + Enter/Slash + N/RShift
          if (k === 'a') this.keys.left = down;
          else if (k === 'd') this.keys.right = down;
          else if (k === 'w') this.keys.gas = down;
          else if (k === 's') this.keys.brake = down;
          else if (k === ' ') this.keys.drift = down;
          else if (k === 'e' || (e.code === 'ShiftLeft')) this.keys.nitro = down;

          if (k === 'arrowleft') this.keys2.left = down;
          else if (k === 'arrowright') this.keys2.right = down;
          else if (k === 'arrowup') this.keys2.gas = down;
          else if (k === 'arrowdown') this.keys2.brake = down;
          else if (k === 'enter' || k === '/') this.keys2.drift = down;
          else if (k === 'n' || (e.code === 'ShiftRight')) this.keys2.nitro = down;
        } else {
          if (k === 'arrowleft' || k === 'a') this.keys.left = down;
          else if (k === 'arrowright' || k === 'd') this.keys.right = down;
          else if (k === 'arrowup' || k === 'w') this.keys.gas = down;
          else if (k === 'arrowdown' || k === 's') this.keys.brake = down;
          else if (k === ' ') this.keys.drift = down;
          else if (k === 'shift' || k === 'n') this.keys.nitro = down;
        }

        if (down) {
          if (k === 'c' && this.mode === 'racing') this.cycleCamera();
          else if (k === 'f' && this.mode === 'racing') this.triggerFlatSpin();
          else if (k === 't' && this.mode === 'racing') this.toggleTouchDrive();
          else if (k === 'y' && this.mode === 'racing') this.toggleTelemetry();
          else if (k === 'x' && this.mode === 'racing') {
            if (this.state.drsAvailable && !this.state.drsActive) {
              this.state.drsActive = true;
              this.state.drsTimer = 3.4;
              APEX.Audio.playBoostPad();
              this.ui.popup('DRS AERO OPEN!', 'cyan');
            }
          }
          else if (k === 'r' && this.mode === 'racing') this.resetCarOnTrack();
          else if (k === 'h') APEX.Audio.playHorn();
          else if ((k === 'p' || k === 'escape')) {
            if (this.mode === 'racing' || this.mode === 'countdown') this.pause();
            else if (this.mode === 'paused') this.resume();
          } else if (k === 'm') {
            this.ui.toggleMute();
          }
        }
      };

      window.addEventListener('keydown', e => mapKey(e, true));
      window.addEventListener('keyup', e => mapKey(e, false));
      window.addEventListener('blur', () => {
        this.keys = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };
        this.keys2 = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };
        this.tiltSteerVal = 0;
      });

      // Mobile 90-degree Landscape Gyroscope / Tilt Steering
      this.tiltSteerVal = 0;
      window.addEventListener('deviceorientation', e => {
        if (e.beta == null || e.gamma == null) return;
        const angle = (window.screen?.orientation?.angle ?? window.orientation ?? 0);
        let rawTilt = 0;
        if (angle === 90) rawTilt = e.beta;
        else if (angle === -90 || angle === 270) rawTilt = -e.beta;
        else rawTilt = e.gamma;
        const deadzone = 4;
        if (Math.abs(rawTilt) < deadzone) {
          this.tiltSteerVal = 0;
        } else {
          const sign = rawTilt > 0 ? 1 : -1;
          this.tiltSteerVal = sign * Math.min(1, (Math.abs(rawTilt) - deadzone) / 26);
        }
      });
    }

    requestMobileLandscapeAndGyro() {
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      if (!isTouch) return;
      if (window.screen?.orientation?.lock) {
        window.screen.orientation.lock('landscape').catch(() => {});
      }
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().catch(() => {});
      }
    }
  }

  APEX.GameEngine = GameEngine;
})();
