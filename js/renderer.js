/* ============================================================================
   APEX RUSH — Pseudo-3D Projection Renderer & Minimap
   Parallax sky, elevation occlusion, wet road reflections, weather particles,
   headlight cones, speed lines, tire smoke & shockwave rings
   ============================================================================ */

(function () {
  const { SEGMENT_LENGTH, ROAD_WIDTH, LANES } = APEX.CONSTANTS;

  class Renderer {
    constructor(canvas, minimapCanvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.miniCanvas = minimapCanvas;
      this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
      this.width = 1280;
      this.height = 720;
      this.skyOffset = 0;

      // Ambient particles (rain/snow)
      this.weatherDrops = [];
      for (let i = 0; i < 160; i++) {
        this.weatherDrops.push({
          x: Math.random(),
          y: Math.random(),
          len: 0.02 + Math.random() * 0.04,
          speed: 0.6 + Math.random() * 0.9,
          size: 1 + Math.random() * 2.2,
        });
      }

      // Star field for night biomes
      this.stars = [];
      for (let i = 0; i < 90; i++) {
        this.stars.push({
          x: Math.random(),
          y: Math.random() * 0.44,
          r: 0.8 + Math.random() * 1.6,
          a: 0.35 + Math.random() * 0.65,
        });
      }

      // Smoke & shockwave particle pool
      this.smoke = [];
      this.shockRings = [];

      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = Math.max(320, window.innerWidth);
      this.height = Math.max(240, window.innerHeight);
      this.canvas.width = Math.floor(this.width * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    addSmoke(x, y, vx, vy, color, size) {
      if (this.smoke.length > 75) this.smoke.shift();
      this.smoke.push({ x, y, vx, vy, color, size, life: 1 });
    }

    triggerShockwaveRing() {
      this.shockRings.push({ r: 20, alpha: 0.95 });
    }

    project(p, camX, camY, camZ, camDepth, w, h, roadW) {
      p.camera.x = (p.world.x || 0) - camX;
      p.camera.y = (p.world.y || 0) - camY;
      p.camera.z = (p.world.z || 0) - camZ;
      const safeZ = Math.max(1, p.camera.z);
      p.screen.scale = camDepth / safeZ;
      p.screen.x = Math.round(w / 2 + p.screen.scale * p.camera.x * (w / 2));
      p.screen.y = Math.round(h / 2 - p.screen.scale * p.camera.y * (h / 2));
      p.screen.w = Math.round(p.screen.scale * roadW * (w / 2));
    }

    drawQuad(ctx, color, x1, y1, w1, x2, y2, w2) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1 - w1, y1 + 1);
      ctx.lineTo(x2 - w2, y2);
      ctx.lineTo(x2 + w2, y2);
      ctx.lineTo(x1 + w1, y1 + 1);
      ctx.closePath();
      ctx.fill();
    }

    render(state) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const track = state.track;
      const meta = track.meta;
      const pal = meta.palette;
      const weather = state.weather;
      const quality = state.settings.quality || 'high';
      const drawDist = quality === 'low' ? APEX.CONSTANTS.DRAW_DISTANCE_LOW : quality === 'medium' ? APEX.CONSTANTS.DRAW_DISTANCE_MED : APEX.CONSTANTS.DRAW_DISTANCE_HIGH;

      // Dynamic FOV expands on Nitro for explosive adrenaline feel
      const fov = APEX.CONSTANTS.FOV + (state.nitroActive ? 14 : 0) + (state.speedRatio * 6);
      const camDepth = 1 / Math.tan(((fov / 2) * Math.PI) / 180);
      const camMode = state.cameraMode || 0;
      const baseCamH = camMode === 1 ? 1500 : camMode === 2 ? 780 : 1040;
      const baseCamZOffset = camMode === 1 ? 1150 : camMode === 2 ? 120 : 880;
      const playerZ = baseCamZOffset;

      const segments = track.segments;
      const total = track.totalSegments;
      const baseSegIdx = Math.floor(state.position / SEGMENT_LENGTH) % total;
      const baseSeg = segments[(baseSegIdx + total) % total];
      const basePercent = (state.position % SEGMENT_LENGTH) / SEGMENT_LENGTH;

      const playerY = baseSeg.p1.world.y + (baseSeg.p2.world.y - baseSeg.p1.world.y) * basePercent;
      const camY = baseCamH + playerY + state.airY * 140;

      // Accumulate subtle horizon shift
      this.skyOffset = (this.skyOffset + baseSeg.curve * state.speedRatio * 0.0022) % 1;

      // Subtle screen shake + horizon tilt on drift/corner
      const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
      const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 10 : 0;
      const bankAngle = (state.playerDriftAngle * 0.032) + (baseSeg.curve * state.speedRatio * 0.004);

      ctx.save();
      ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
      ctx.rotate(bankAngle);
      ctx.scale(1.06, 1.06); // Hide rotated edges cleanly
      ctx.translate(-w / 2, -h / 2);

      // 1. Parallax Sky & Mountains
      this._drawSky(ctx, w, h, meta, weather, state.time, state.lightningFlash);

      // 2. Project & Draw Road Segments Back-to-Front
      let x = 0;
      let dx = -(baseSeg.curve * basePercent);
      let maxY = h;
      const visibleSegs = [];

      // First pass: project segments front-to-back & compute clipping
      for (let n = 0; n < drawDist; n++) {
        const segIdx = (baseSegIdx + n) % total;
        const seg = segments[segIdx];
        const looped = seg.index < baseSegIdx;
        const camZ = state.position - (looped ? track.trackLength : 0);

        this.project(seg.p1, state.playerX * ROAD_WIDTH - x, camY, camZ, camDepth, w, h, ROAD_WIDTH);
        this.project(seg.p2, state.playerX * ROAD_WIDTH - x - dx, camY, camZ, camDepth, w, h, ROAD_WIDTH);

        x += dx;
        dx += seg.curve;

        seg.clip = maxY;
        if (seg.p1.camera.z <= camDepth || seg.p2.screen.y >= maxY || seg.p2.screen.y >= seg.p1.screen.y) {
          continue;
        }
        visibleSegs.push(seg);
        maxY = seg.p2.screen.y;
      }

      // Draw ground fill below horizon
      ctx.fillStyle = pal.grassDark;
      ctx.fillRect(0, maxY, w, h - maxY);

      // Second pass: render road surfaces far-to-near (painter's algorithm)
      const wetRoad = weather.rain > 0;
      for (let i = visibleSegs.length - 1; i >= 0; i--) {
        const seg = visibleSegs[i];
        const x1 = seg.p1.screen.x, y1 = seg.p1.screen.y, w1 = seg.p1.screen.w;
        const x2 = seg.p2.screen.x, y2 = seg.p2.screen.y, w2 = seg.p2.screen.w;

        // Grass / ground bands (+1px overlap eliminates subpixel gaps)
        ctx.fillStyle = seg.dark ? pal.grassDark : pal.grassLight;
        ctx.fillRect(0, y2, w, Math.max(2, y1 - y2 + 1.5));

        // Coastal ocean glimpse on left side
        if (pal.water) {
          ctx.fillStyle = seg.dark ? '#0f6c91' : '#137aa3';
          ctx.fillRect(0, y2, Math.max(0, x2 - w2 * 1.3), Math.max(2, y1 - y2 + 1.5));
        }

        // Rumble strips
        const r1 = w1 * 0.14;
        const r2 = w2 * 0.14;
        this.drawQuad(ctx, seg.dark ? pal.rumbleDark : pal.rumbleLight, x1, y1, w1 + r1, x2, y2, w2 + r2);

        // Asphalt surface
        let roadColor = seg.dark ? pal.roadDark : pal.roadLight;
        if (seg.isStart) {
          roadColor = '#1c202c';
        }
        this.drawQuad(ctx, roadColor, x1, y1, w1, x2, y2, w2);

        // Wet rain specular reflection sheen
        if (wetRoad && seg.dark) {
          ctx.fillStyle = meta.isNight ? 'rgba(0,229,255,0.065)' : 'rgba(210,235,255,0.08)';
          this.drawQuad(ctx, ctx.fillStyle, x1, y1, w1 * 0.72, x2, y2, w2 * 0.72);
        }

        // Start/Finish checkered line
        if (seg.isStart) {
          const sq = 10;
          for (let c = 0; c < sq; c++) {
            const f1 = -1 + (c / sq) * 2;
            const f2 = -1 + ((c + 1) / sq) * 2;
            ctx.fillStyle = c % 2 === 0 ? '#ffffff' : '#11151f';
            ctx.beginPath();
            ctx.moveTo(x1 + w1 * f1, y1);
            ctx.lineTo(x1 + w1 * f2, y1);
            ctx.lineTo(x2 + w2 * f2, y2);
            ctx.lineTo(x2 + w2 * f1, y2);
            ctx.closePath();
            ctx.fill();
          }
        } else if (seg.isCheckpoint) {
          this.drawQuad(ctx, '#00e5ff', x1, y1, w1, x2, y2, w2);
        }

        // Lane dividers
        if (seg.dark && !seg.isStart) {
          const l1 = w1 * 0.018;
          const l2 = w2 * 0.018;
          const step = 1 / LANES;
          for (let lane = 1; lane < LANES; lane++) {
            const lx = -1 + lane * 2 * step;
            this.drawQuad(ctx, pal.lane, x1 + w1 * lx, y1, l1, x2 + w2 * lx, y2, l2);
          }
        }

        // Boost Pad glowing chevrons
        if (seg.boostPad) {
          const px1 = x1 + w1 * seg.boostPad.laneX;
          const px2 = x2 + w2 * seg.boostPad.laneX;
          const pw1 = w1 * 0.22;
          const pw2 = w2 * 0.22;
          const pulse = (Math.floor(state.time * 12) + seg.index) % 2 === 0;
          this.drawQuad(ctx, pulse ? '#00e5ff' : '#ff3bd4', px1, y1, pw1, px2, y2, pw2);
        }

        // Rain Puddle
        if (seg.puddle) {
          const px1 = x1 + w1 * seg.puddle.laneX;
          const px2 = x2 + w2 * seg.puddle.laneX;
          this.drawQuad(ctx, 'rgba(70,175,245,0.42)', px1, y1, w1 * seg.puddle.width, px2, y2, w2 * seg.puddle.width);
        }

        // Distance Fog blend
        const distIdx = (seg.index - baseSegIdx + total) % total;
        const fogAmt = 1 - Math.exp(-Math.pow(distIdx / drawDist, 2) * weather.fog);
        if (fogAmt > 0.04) {
          ctx.fillStyle = pal.fog;
          ctx.globalAlpha = Math.min(0.86, fogAmt);
          ctx.fillRect(0, y2, w, Math.max(2, y1 - y2 + 1.5));
          ctx.globalAlpha = 1;
        }
      }

      // Third pass: draw sprites, coins, AI cars, traffic & ghost back-to-front
      for (let i = visibleSegs.length - 1; i >= 0; i--) {
        const seg = visibleSegs[i];
        const scale = seg.p1.screen.scale;
        if (scale <= 0) continue;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, seg.clip);
        ctx.clip();

        // Roadside props
        for (let s = 0; s < seg.sprites.length; s++) {
          const sp = seg.sprites[s];
          const sx = seg.p1.screen.x + scale * sp.offset * ROAD_WIDTH * (w / 2);
          const sy = seg.p1.screen.y;
          APEX.Sprites.drawProp(ctx, sp, sx, sy, scale * (w / 2), ROAD_WIDTH, meta.isNight);
        }

        // Collectible Coin
        if (seg.coin && !seg.coin.taken) {
          const cx = seg.p1.screen.x + seg.p1.screen.w * seg.coin.laneX;
          const bob = Math.sin(state.time * 6 + seg.index) * scale * (w / 2) * 90;
          const cy = seg.p1.screen.y - scale * (w / 2) * 260 + bob;
          const cr = Math.min(36, Math.max(2, scale * (w / 2) * 130));
          ctx.fillStyle = '#ffcb47';
          ctx.strokeStyle = '#fff6c2';
          ctx.lineWidth = Math.max(1, cr * 0.18);
          ctx.beginPath();
          ctx.arc(cx, cy, cr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Cars in this segment (rivals, traffic, ghost)
        if (seg.cars.length > 0) {
          for (let c = 0; c < seg.cars.length; c++) {
            const car = seg.cars[c];
            const percent = car.percent || 0;
            const cScale = seg.p1.screen.scale + (seg.p2.screen.scale - seg.p1.screen.scale) * percent;
            const roadX = seg.p1.screen.x + (seg.p2.screen.x - seg.p1.screen.x) * percent;
            const roadY = seg.p1.screen.y + (seg.p2.screen.y - seg.p1.screen.y) * percent;
            const roadW = seg.p1.screen.w + (seg.p2.screen.w - seg.p1.screen.w) * percent;
            const cw = Math.max(6, cScale * ROAD_WIDTH * (w / 2) * (car.trafficType === 'truck' ? 0.42 : 0.34));
            const cx = roadX + roadW * car.offset;

            APEX.Sprites.drawCar(ctx, cx, roadY, cw, {
              style: car.style || 'coupe',
              paint: car.color,
              stripe: car.isGhost ? 'none' : 'center',
              spoiler: car.trafficType ? 'none' : 'gt',
              glow: car.isGhost ? '#00e5ff' : car.trafficType ? 'none' : meta.isNight ? car.color : 'none',
              braking: car.braking,
              nitro: car.nitro,
              isGhost: car.isGhost,
              trafficType: car.trafficType,
              time: state.time,
            });

            // Floating name tag above close AI rivals
            if (!car.trafficType && cw > 26 && cw < 240 && !car.isGhost) {
              ctx.fillStyle = 'rgba(0,0,0,0.6)';
              ctx.fillRect(cx - 26, roadY - cw * 0.78 - 14, 52, 13);
              ctx.fillStyle = car.color || '#fff';
              ctx.font = '800 9px system-ui, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText(car.name, cx, roadY - cw * 0.78 - 4);
            }
          }
        }

        ctx.restore();
      }

      // 3. Headlight road cones during Night / Storm / Fog
      if (meta.isNight || weather.nightShift >= 0.3) {
        const coneGrad = ctx.createRadialGradient(w / 2, h * 0.85, 10, w / 2, h * 0.56, w * 0.42);
        coneGrad.addColorStop(0, 'rgba(255,248,215,0.20)');
        coneGrad.addColorStop(1, 'rgba(255,248,215,0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(w * 0.38, h * 0.9);
        ctx.lineTo(w * 0.14, h * 0.48);
        ctx.lineTo(w * 0.86, h * 0.48);
        ctx.lineTo(w * 0.62, h * 0.9);
        ctx.closePath();
        ctx.fill();
      }

      // 4. Enhanced volumetric tire smoke particles behind player with realistic rotation & spread
      for (let i = this.smoke.length - 1; i >= 0; i--) {
        const p = this.smoke[i];
        p.x += p.vx;
        p.y += p.vy;
        p.size += 0.85;
        p.life -= 0.032;
        if (p.life <= 0) {
          this.smoke.splice(i, 1);
          continue;
        }
        ctx.fillStyle = p.color || 'rgba(240, 245, 255, 0.65)';
        ctx.globalAlpha = p.life * 0.55;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 5. Player Car (hidden/hood-only in camera mode 2)
      const pScreenW = Math.min(265, Math.max(150, w * 0.19));
      const pScreenX = w / 2;
      const bounce = Math.sin(state.time * (8 + state.speedRatio * 24)) * state.speedRatio * (state.offRoad ? 7 : 1.6);
      const pScreenY = h * 0.935 + bounce;

      if (camMode === 2) {
        // Cockpit / Hood view!
        this._drawHoodOverlay(ctx, w, h, state);
      } else {
        APEX.Sprites.drawCar(ctx, pScreenX, pScreenY, camMode === 1 ? pScreenW * 0.84 : pScreenW, {
          style: state.car.style,
          paint: state.style.paint,
          stripe: state.style.stripe,
          spoiler: state.style.spoiler,
          glow: state.style.glow,
          steer: state.playerSteer,
          driftAngle: state.playerDriftAngle,
          braking: state.braking,
          nitro: state.nitroActive,
          shockwave: state.shockwaveTimer > 0,
          airY: state.airY * 42,
          sparkTier: state.driftSparkTier,
          time: state.time,
          damage: state.damage,
        });
      }

      // Shockwave expanding neon ring
      for (let i = this.shockRings.length - 1; i >= 0; i--) {
        const ring = this.shockRings[i];
        ring.r += 32;
        ring.alpha -= 0.04;
        if (ring.alpha <= 0) {
          this.shockRings.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = '#ff5cf4';
        ctx.lineWidth = 6;
        ctx.globalAlpha = ring.alpha;
        ctx.beginPath();
        ctx.arc(pScreenX, pScreenY - 40, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      // 6. Screen-space Speed Lines & Slipstream streaks
      const speedLinesEl = document.getElementById('speedLinesOverlay');
      if (speedLinesEl) {
        speedLinesEl.classList.toggle('active', state.nitroActive || state.speedRatio > 0.85);
      }

      // 6. Screen-space Speed Lines & Slipstream streaks
      if ((state.settings.speedLines && state.speedRatio > 0.72) || state.nitroActive || state.slipstreaming) {
        this._drawSpeedLines(ctx, w, h, state);
      }

      // 7. Rain / Snow weather overlay
      if (weather.rain > 0 || weather.snow > 0) {
        this._drawWeatherParticles(ctx, w, h, weather, state.speedRatio, state.time);
      }

      // 8. Real-time Minimap
      if (this.mctx && state.inRace) {
        this._drawMinimap(state);
      }
    }

    _drawSky(ctx, w, h, meta, weather, time, lightningFlash) {
      const pal = meta.palette;
      const horizonY = h * 0.52;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, pal.skyTop);
      skyGrad.addColorStop(0.58, pal.skyMid);
      skyGrad.addColorStop(1, pal.skyBot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, horizonY + 12);

      // Stars at night
      if (meta.isNight && weather.rain < 0.8) {
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < this.stars.length; i++) {
          const st = this.stars[i];
          ctx.globalAlpha = st.a * (0.7 + Math.sin(time * 2 + i) * 0.3);
          ctx.beginPath();
          ctx.arc(((st.x - this.skyOffset * 0.25 + 1) % 1) * w, st.y * h, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Retro/cinematic Sun or Moon
      const sunX = w * (0.5 - this.skyOffset * 0.35);
      const sunY = horizonY * (meta.biome === 'coastal' ? 0.72 : 0.45);
      const sunR = Math.min(w, h) * 0.088;
      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.5);
      glow.addColorStop(0, pal.sun);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.sun;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Parallax far mountains / city skyline
      this._drawSilhouetteLayer(ctx, w, horizonY, pal.mountainFar, this.skyOffset * 0.6, meta.biome === 'city', 0.14, 1);
      this._drawSilhouetteLayer(ctx, w, horizonY + 8, pal.mountainNear, this.skyOffset * 1.15, meta.biome === 'city', 0.09, 2);

      // Storm cloud tint
      if (weather.rain > 0) {
        ctx.fillStyle = `rgba(12, 20, 38, ${Math.min(0.45, weather.rain * 0.26)})`;
        ctx.fillRect(0, 0, w, horizonY + 12);
      }

      if (lightningFlash > 0) {
        ctx.fillStyle = `rgba(220, 240, 255, ${lightningFlash * 0.6})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    _drawSilhouetteLayer(ctx, w, baseY, color, offset, isCity, heightFrac, seed) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, baseY + 25);
      const steps = isCity ? 34 : 26;
      const hAmp = baseY * heightFrac;
      for (let i = 0; i <= steps; i++) {
        const px = (i / steps) * w;
        const phase = (i / steps + offset) * Math.PI * 2 * (seed === 1 ? 2 : 3);
        let py = baseY;
        if (isCity) {
          const b = Math.abs(Math.sin(phase * 3.1 + seed) * Math.cos(phase * 1.7));
          py = baseY - (b * hAmp * 1.45 + hAmp * 0.25);
          ctx.lineTo(px, py);
          if (i < steps) ctx.lineTo(px + w / steps, py);
        } else {
          py = baseY - Math.abs(Math.sin(phase) * 0.7 + Math.sin(phase * 2.3 + seed) * 0.3) * hAmp;
          ctx.lineTo(px, py);
        }
      }
      ctx.lineTo(w, baseY + 25);
      ctx.closePath();
      ctx.fill();
    }

    _drawHoodOverlay(ctx, w, h, state) {
      ctx.save();
      const grad = ctx.createLinearGradient(0, h * 0.76, 0, h);
      grad.addColorStop(0, state.style.paint);
      grad.addColorStop(1, '#0e1320');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h);
      ctx.lineTo(w * 0.24, h * 0.8);
      ctx.lineTo(w * 0.76, h * 0.8);
      ctx.lineTo(w * 0.92, h);
      ctx.closePath();
      ctx.fill();

      // Hood racing stripe
      if (state.style.stripe === 'center') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(w * 0.45, h);
        ctx.lineTo(w * 0.47, h * 0.8);
        ctx.lineTo(w * 0.495, h * 0.8);
        ctx.lineTo(w * 0.485, h);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(w * 0.515, h);
        ctx.lineTo(w * 0.505, h * 0.8);
        ctx.lineTo(w * 0.53, h * 0.8);
        ctx.lineTo(w * 0.55, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawSpeedLines(ctx, w, h, state) {
      const count = state.nitroActive ? 26 : state.slipstreaming ? 18 : 12;
      ctx.save();
      ctx.strokeStyle = state.shockwaveTimer > 0 ? 'rgba(255,92,244,0.5)' : state.nitroActive ? 'rgba(0,229,255,0.45)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = state.nitroActive ? 2.5 : 1.6;
      const cx = w / 2, cy = h * 0.46;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.sin(state.time * 18 + i) * 0.08;
        const r0 = Math.min(w, h) * (0.28 + ((state.time * 3 + i * 0.17) % 0.18));
        const r1 = r0 + 110 + (state.nitroActive ? 80 : 0);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawWeatherParticles(ctx, w, h, weather, speedRatio, time) {
      ctx.save();
      if (weather.rain > 0) {
        ctx.strokeStyle = 'rgba(195,230,255,0.46)';
        ctx.lineWidth = 1.4;
        const count = Math.min(this.weatherDrops.length, Math.floor(85 * weather.rain));
        for (let i = 0; i < count; i++) {
          const d = this.weatherDrops[i];
          const py = ((d.y + time * d.speed * 1.45) % 1) * h;
          const px = ((d.x + Math.sin(time + i) * 0.03) % 1) * w;
          const slant = (px - w / 2) * 0.08;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + slant, py + d.len * h * (0.9 + speedRatio * 0.8));
          ctx.stroke();
        }
      } else if (weather.snow > 0) {
        ctx.fillStyle = 'rgba(240,248,255,0.82)';
        for (let i = 0; i < 110; i++) {
          const d = this.weatherDrops[i];
          const py = ((d.y + time * d.speed * 0.36) % 1) * h;
          const px = ((d.x + Math.sin(time * 1.5 + i * 0.7) * 0.04 + 1) % 1) * w;
          ctx.beginPath();
          ctx.arc(px, py, d.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _drawMinimap(state) {
      const mctx = this.mctx;
      const mw = this.miniCanvas.width;
      const mh = this.miniCanvas.height;
      mctx.clearRect(0, 0, mw, mh);

      const pts = state.track.minimapPoints;
      if (!pts || pts.length === 0) return;

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = 16;
      const spanX = Math.max(1, maxX - minX);
      const spanY = Math.max(1, maxY - minY);
      const scale = Math.min((mw - pad * 2) / spanX, (mh - pad * 2) / spanY);
      const ox = (mw - spanX * scale) / 2 - minX * scale;
      const oy = (mh - spanY * scale) / 2 - minY * scale;

      const mapPt = idx => {
        const fi = ((idx % state.track.totalSegments) + state.track.totalSegments) % state.track.totalSegments;
        const pIdx = Math.min(pts.length - 1, Math.floor((fi / state.track.totalSegments) * pts.length));
        return { x: pts[pIdx].x * scale + ox, y: pts[pIdx].y * scale + oy };
      };

      // Base track stroke
      mctx.lineWidth = 6;
      mctx.strokeStyle = 'rgba(255,255,255,0.22)';
      mctx.lineJoin = 'round';
      mctx.beginPath();
      pts.forEach((p, i) => {
        const x = p.x * scale + ox;
        const y = p.y * scale + oy;
        if (i === 0) mctx.moveTo(x, y);
        else mctx.lineTo(x, y);
      });
      mctx.closePath();
      mctx.stroke();

      // Highlight sharp turns in amber
      mctx.lineWidth = 3;
      mctx.strokeStyle = '#ffcb47';
      for (let i = 1; i < pts.length; i++) {
        if (pts[i].curve > 3.6) {
          mctx.beginPath();
          mctx.moveTo(pts[i - 1].x * scale + ox, pts[i - 1].y * scale + oy);
          mctx.lineTo(pts[i].x * scale + ox, pts[i].y * scale + oy);
          mctx.stroke();
        }
      }

      // Start marker
      const st = mapPt(2);
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(st.x - 3, st.y - 3, 6, 6);

      // AI rivals
      for (const rival of state.rivals) {
        if (rival.eliminated) continue;
        const mp = mapPt(Math.floor(rival.z / SEGMENT_LENGTH));
        mctx.fillStyle = rival.color;
        mctx.beginPath();
        mctx.arc(mp.x, mp.y, 3.2, 0, Math.PI * 2);
        mctx.fill();
      }

      // Ghost car dot
      if (state.ghostPoint) {
        const gp = mapPt(Math.floor(state.ghostPoint.z / SEGMENT_LENGTH));
        mctx.fillStyle = '#74f0ff';
        mctx.beginPath();
        mctx.arc(gp.x, gp.y, 3.5, 0, Math.PI * 2);
        mctx.fill();
      }

      // Player indicator
      const pp = mapPt(Math.floor(state.position / SEGMENT_LENGTH));
      mctx.fillStyle = '#00e5ff';
      mctx.strokeStyle = '#ffffff';
      mctx.lineWidth = 1.5;
      mctx.beginPath();
      mctx.arc(pp.x, pp.y, 5, 0, Math.PI * 2);
      mctx.fill();
      mctx.stroke();
    }
  }

  APEX.Renderer = Renderer;
})();
