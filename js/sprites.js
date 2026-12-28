/* ============================================================================
   APEX RUSH — Procedural Vector Sprites (Cars, Traffic, Biome Props)
   Crisp scalable Canvas 2D rendering with zero external image dependencies
   ============================================================================ */

(function () {
  function shadeColor(hex, percent) {
    if (!hex || hex === 'none' || hex[0] !== '#') return hex;
    const num = parseInt(hex.slice(1), 16);
    let r = (num >> 16) & 255;
    let g = (num >> 8) & 255;
    let b = num & 255;
    r = Math.max(0, Math.min(255, Math.round(r + (r * percent) / 100)));
    g = Math.max(0, Math.min(255, Math.round(g + (g * percent) / 100)));
    b = Math.max(0, Math.min(255, Math.round(b + (b * percent) / 100)));
    return `rgb(${r},${g},${b})`;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /**
   * High-craft rear-3/4 vector car renderer used for Player, Garage Turntable,
   * AI Rivals, Ghost Car, and Traffic vehicles.
   */
  function drawCar(ctx, x, y, w, opts = {}) {
    const {
      style = 'coupe',
      paint = '#ff3b6b',
      stripe = 'center',
      spoiler = 'gt',
      glow = 'none',
      steer = 0,          // -1..1
      driftAngle = 0,     // -1..1
      braking = false,
      nitro = false,
      shockwave = false,
      airY = 0,           // lift off ground
      isGhost = false,
      trafficType = null, // 'sedan' | 'van' | 'truck'
      sparkTier = 0,      // 0..3
      time = 0,
      damage = 0,
    } = opts;

    const h = w * (trafficType === 'truck' ? 0.98 : trafficType === 'van' ? 0.8 : style === 'formula' ? 0.44 : 0.56);
    ctx.save();
    ctx.translate(x, y);

    if (isGhost) {
      ctx.globalAlpha = 0.48;
    }

    // Ground shadow
    const shadowScale = Math.max(0.6, 1 - airY * 0.008);
    ctx.fillStyle = isGhost ? 'rgba(0,229,255,0.22)' : 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(0, h * 0.04, w * 0.56 * shadowScale, h * 0.16 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Neon underglow pool
    if (glow && glow !== 'none' && !trafficType) {
      ctx.save();
      ctx.fillStyle = glow;
      ctx.globalAlpha = (isGhost ? 0.2 : 0.34) + (nitro ? 0.2 : 0);
      ctx.beginPath();
      ctx.ellipse(0, -airY + h * 0.02, w * 0.58, h * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Apply suspension lift & drift tilt
    ctx.translate(0, -airY);
    const tilt = steer * 0.075 + driftAngle * 0.14;
    ctx.rotate(tilt);

    // Draw civilian traffic variants
    if (trafficType === 'truck') {
      drawTruck(ctx, w, h, paint, braking);
      ctx.restore();
      return;
    }
    if (trafficType === 'van') {
      drawVan(ctx, w, h, paint, braking);
      ctx.restore();
      return;
    }

    const bodyDark = isGhost ? '#00a8ff' : shadeColor(paint, -28);
    const bodyLight = isGhost ? '#9befff' : shadeColor(paint, 26);
    const bodyMain = isGhost ? '#00e5ff' : paint;

    // Rear Tires (wider for hyper/formula)
    const tireW = w * (style === 'formula' ? 0.23 : 0.18);
    const tireH = h * (style === 'formula' ? 0.46 : 0.38);
    ctx.fillStyle = '#12151e';
    roundRect(ctx, -w * 0.5, -tireH * 0.72, tireW, tireH, w * 0.04);
    ctx.fill();
    roundRect(ctx, w * 0.5 - tireW, -tireH * 0.72, tireW, tireH, w * 0.04);
    ctx.fill();

    // Tire rim highlight
    ctx.fillStyle = '#333b4e';
    ctx.fillRect(-w * 0.47, -tireH * 0.42, tireW * 0.65, tireH * 0.12);
    ctx.fillRect(w * 0.47 - tireW * 0.65, -tireH * 0.42, tireW * 0.65, tireH * 0.12);

    // Main lower chassis
    if (style === 'formula') {
      ctx.fillStyle = bodyDark;
      ctx.beginPath();
      ctx.moveTo(-w * 0.34, -h * 0.14);
      ctx.lineTo(-w * 0.26, -h * 0.68);
      ctx.lineTo(w * 0.26, -h * 0.68);
      ctx.lineTo(w * 0.34, -h * 0.14);
      ctx.closePath();
      ctx.fill();

      // Sidepods & engine cover
      ctx.fillStyle = bodyMain;
      ctx.beginPath();
      ctx.moveTo(-w * 0.26, -h * 0.22);
      ctx.lineTo(-w * 0.12, -h * 0.96);
      ctx.lineTo(w * 0.12, -h * 0.96);
      ctx.lineTo(w * 0.26, -h * 0.22);
      ctx.closePath();
      ctx.fill();

      // Driver helmet
      ctx.fillStyle = '#ffcb47';
      ctx.beginPath();
      ctx.arc(0, -h * 0.98, w * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d1526';
      ctx.fillRect(-w * 0.06, -h * 1.02, w * 0.12, h * 0.09);
    } else {
      // Sculpted lower rear bumper & fenders
      const grad = ctx.createLinearGradient(0, -h * 0.72, 0, -h * 0.08);
      grad.addColorStop(0, bodyLight);
      grad.addColorStop(0.45, bodyMain);
      grad.addColorStop(1, bodyDark);
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(-w * 0.48, -h * 0.14);
      ctx.lineTo(-w * 0.51, -h * 0.44);
      ctx.quadraticCurveTo(-w * 0.47, -h * 0.68, -w * 0.36, -h * 0.72);
      ctx.lineTo(w * 0.36, -h * 0.72);
      ctx.quadraticCurveTo(w * 0.47, -h * 0.68, w * 0.51, -h * 0.44);
      ctx.lineTo(w * 0.48, -h * 0.14);
      ctx.closePath();
      ctx.fill();

      // Cabin greenhouse
      const cabTop = style === 'hyper' ? 0.96 : style === 'muscle' ? 1.02 : 1.0;
      ctx.fillStyle = bodyLight;
      ctx.beginPath();
      ctx.moveTo(-w * 0.35, -h * 0.66);
      ctx.lineTo(-w * 0.25, -h * cabTop);
      ctx.lineTo(w * 0.25, -h * cabTop);
      ctx.lineTo(w * 0.35, -h * 0.66);
      ctx.closePath();
      ctx.fill();

      // Rear windshield glass with reflection slash
      const glassGrad = ctx.createLinearGradient(-w * 0.2, -h * cabTop, w * 0.2, -h * 0.66);
      glassGrad.addColorStop(0, isGhost ? '#74f0ff' : '#1b2b48');
      glassGrad.addColorStop(0.55, isGhost ? '#00b8e6' : '#0f172a');
      glassGrad.addColorStop(1, '#2d4770');
      ctx.fillStyle = glassGrad;
      ctx.beginPath();
      ctx.moveTo(-w * 0.29, -h * 0.68);
      ctx.lineTo(-w * 0.21, -h * (cabTop - 0.06));
      ctx.lineTo(w * 0.21, -h * (cabTop - 0.06));
      ctx.lineTo(w * 0.29, -h * 0.68);
      ctx.closePath();
      ctx.fill();

      // Specular highlight on glass
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(-w * 0.14, -h * (cabTop - 0.06));
      ctx.lineTo(-w * 0.03, -h * (cabTop - 0.06));
      ctx.lineTo(-w * 0.12, -h * 0.68);
      ctx.lineTo(-w * 0.21, -h * 0.68);
      ctx.closePath();
      ctx.fill();

      // Racing Stripes (cleanly framed above rear diffuser/plate)
      if (stripe === 'center' && !isGhost) {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(-w * 0.065, -h * 0.72, w * 0.046, h * 0.34);
        ctx.fillRect(w * 0.019, -h * 0.72, w * 0.046, h * 0.34);
      } else if (stripe === 'side' && !isGhost) {
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(-w * 0.45, -h * 0.56, w * 0.14, h * 0.07);
        ctx.fillRect(w * 0.31, -h * 0.56, w * 0.14, h * 0.07);
      } else if (stripe === 'apex' && !isGhost) {
        ctx.strokeStyle = '#ffcb47';
        ctx.lineWidth = Math.max(1.5, w * 0.035);
        ctx.beginPath();
        ctx.moveTo(-w * 0.22, -h * 0.68);
        ctx.lineTo(0, -h * 0.24);
        ctx.lineTo(w * 0.22, -h * 0.68);
        ctx.stroke();
      }
    }

    // Rear diffuser + dual exhausts
    ctx.fillStyle = '#141926';
    roundRect(ctx, -w * 0.38, -h * 0.25, w * 0.76, h * 0.15, w * 0.03);
    ctx.fill();

    // Exhaust pipes
    ctx.fillStyle = '#8b99b5';
    ctx.beginPath();
    ctx.arc(-w * 0.22, -h * 0.18, w * 0.042, 0, Math.PI * 2);
    ctx.arc(w * 0.22, -h * 0.18, w * 0.042, 0, Math.PI * 2);
    ctx.fill();

    // License plate glow
    if (!isGhost && style !== 'formula') {
      ctx.fillStyle = '#dce6fa';
      roundRect(ctx, -w * 0.09, -h * 0.36, w * 0.18, h * 0.09, w * 0.015);
      ctx.fill();
    }

    // Tail lights / Brake lights
    const tlColor = braking ? '#ff2947' : '#cc1d38';
    ctx.fillStyle = tlColor;
    if (braking && !isGhost) {
      ctx.shadowColor = '#ff2947';
      ctx.shadowBlur = w * 0.18;
    }
    if (style === 'hyper') {
      // Sleek continuous cyber lightbar
      roundRect(ctx, -w * 0.43, -h * 0.48, w * 0.86, h * 0.075, w * 0.02);
      ctx.fill();
    } else if (style === 'tuner') {
      // Classic quad round JDM lamps
      [-0.36, -0.25, 0.25, 0.36].forEach(lx => {
        ctx.beginPath();
        ctx.arc(w * lx, -h * 0.44, w * 0.045, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (style !== 'formula') {
      roundRect(ctx, -w * 0.45, -h * 0.49, w * 0.23, h * 0.1, w * 0.02);
      ctx.fill();
      roundRect(ctx, w * 0.22, -h * 0.49, w * 0.23, h * 0.1, w * 0.02);
      ctx.fill();
    } else {
      // Rain light on F1 rear crash structure
      ctx.fillRect(-w * 0.03, -h * 0.32, w * 0.06, h * 0.14);
    }
    ctx.shadowBlur = 0;

    // Rear Spoiler / Wing
    if (spoiler !== 'none' && style !== 'formula') {
      ctx.fillStyle = isGhost ? '#74f0ff' : '#161b29';
      if (spoiler === 'lip') {
        roundRect(ctx, -w * 0.39, -h * 0.72, w * 0.78, h * 0.06, w * 0.02);
        ctx.fill();
      } else if (spoiler === 'gt') {
        ctx.fillRect(-w * 0.24, -h * 0.84, w * 0.04, h * 0.18);
        ctx.fillRect(w * 0.20, -h * 0.84, w * 0.04, h * 0.18);
        roundRect(ctx, -w * 0.46, -h * 0.90, w * 0.92, h * 0.08, w * 0.02);
        ctx.fill();
        ctx.fillStyle = bodyMain;
        ctx.fillRect(-w * 0.46, -h * 0.93, w * 0.04, h * 0.14);
        ctx.fillRect(w * 0.42, -h * 0.93, w * 0.04, h * 0.14);
      } else if (spoiler === 'mega') {
        ctx.fillRect(-w * 0.26, -h * 0.94, w * 0.045, h * 0.28);
        ctx.fillRect(w * 0.215, -h * 0.94, w * 0.045, h * 0.28);
        roundRect(ctx, -w * 0.54, -h * 1.01, w * 1.08, h * 0.09, w * 0.02);
        ctx.fill();
        ctx.fillStyle = bodyMain;
        ctx.fillRect(-w * 0.54, -h * 1.05, w * 0.045, h * 0.18);
        ctx.fillRect(w * 0.495, -h * 1.05, w * 0.045, h * 0.18);
      }
    } else if (style === 'formula') {
      // Formula massive rear wing
      ctx.fillStyle = '#141926';
      roundRect(ctx, -w * 0.45, -h * 0.98, w * 0.9, h * 0.18, w * 0.02);
      ctx.fill();
      ctx.fillStyle = bodyMain;
      ctx.fillRect(-w * 0.45, -h * 1.02, w * 0.05, h * 0.28);
      ctx.fillRect(w * 0.40, -h * 1.02, w * 0.05, h * 0.28);
    }

    // Nitro exhaust flames
    if (nitro && !isGhost) {
      const flicker = 0.8 + Math.sin(time * 55) * 0.28;
      const flameColor = shockwave ? '#ff5cf4' : '#00e5ff';
      [-0.22, 0.22].forEach(ex => {
        ctx.save();
        ctx.fillStyle = flameColor;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(w * (ex - 0.055), -h * 0.16);
        ctx.lineTo(w * ex, h * (0.28 * flicker));
        ctx.lineTo(w * (ex + 0.055), -h * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(w * (ex - 0.025), -h * 0.16);
        ctx.lineTo(w * ex, h * (0.12 * flicker));
        ctx.lineTo(w * (ex + 0.025), -h * 0.16);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
    }

    // Drift tire sparks (Blue -> Orange -> Magenta tiers!)
    if (sparkTier > 0 && Math.abs(driftAngle) > 0.15) {
      const colors = ['#fff', '#00e5ff', '#ff9d2e', '#ff47ef'];
      const col = colors[Math.min(3, sparkTier)];
      ctx.fillStyle = col;
      const side = driftAngle > 0 ? -1 : 1;
      for (let i = 0; i < 4 + sparkTier * 2; i++) {
        const sx = side * w * (0.36 + Math.random() * 0.22);
        const sy = -h * 0.05 + Math.random() * h * 0.22;
        const r = Math.max(1.5, w * 0.028 * Math.random());
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Light damage smoke puff
    if (damage > 50 && Math.random() < 0.25 && !isGhost) {
      ctx.fillStyle = 'rgba(180,190,210,0.45)';
      ctx.beginPath();
      ctx.arc((Math.random() - 0.5) * w * 0.3, -h * 0.85, w * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawVan(ctx, w, h, paint, braking) {
    ctx.fillStyle = '#12151e';
    ctx.fillRect(-w * 0.48, -h * 0.25, w * 0.16, h * 0.26);
    ctx.fillRect(w * 0.32, -h * 0.25, w * 0.16, h * 0.26);
    ctx.fillStyle = paint;
    roundRect(ctx, -w * 0.48, -h * 0.96, w * 0.96, h * 0.82, w * 0.08);
    ctx.fill();
    ctx.fillStyle = shadeColor(paint, -20);
    ctx.fillRect(-w * 0.48, -h * 0.36, w * 0.96, h * 0.22);
    ctx.fillStyle = '#1a2740';
    roundRect(ctx, -w * 0.38, -h * 0.86, w * 0.76, h * 0.32, w * 0.04);
    ctx.fill();
    ctx.fillStyle = braking ? '#ff2947' : '#a81e30';
    ctx.fillRect(-w * 0.44, -h * 0.46, w * 0.14, h * 0.18);
    ctx.fillRect(w * 0.30, -h * 0.46, w * 0.14, h * 0.18);
  }

  function drawTruck(ctx, w, h, paint, braking) {
    ctx.fillStyle = '#11141c';
    ctx.fillRect(-w * 0.48, -h * 0.22, w * 0.18, h * 0.24);
    ctx.fillRect(w * 0.30, -h * 0.22, w * 0.18, h * 0.24);
    ctx.fillStyle = '#e5ebf5';
    roundRect(ctx, -w * 0.46, -h * 1.0, w * 0.92, h * 0.82, w * 0.04);
    ctx.fill();
    ctx.fillStyle = paint;
    ctx.fillRect(-w * 0.46, -h * 0.65, w * 0.92, h * 0.12);
    ctx.fillStyle = '#252c3b';
    ctx.fillRect(-w * 0.44, -h * 0.28, w * 0.88, h * 0.14);
    ctx.fillStyle = braking ? '#ff2947' : '#c11d32';
    ctx.fillRect(-w * 0.42, -h * 0.24, w * 0.18, h * 0.07);
    ctx.fillRect(w * 0.24, -h * 0.24, w * 0.18, h * 0.07);
  }

  /**
   * Roadside biome props & track gantries
   */
  function drawProp(ctx, sprite, x, y, scale, trackWidth, isNight) {
    const s = scale * trackWidth * 0.42;
    if (s < 3 || s > 900) return;

    ctx.save();
    ctx.translate(x, y);

    switch (sprite.type) {
      case 'palm': {
        // Curved trunk
        ctx.strokeStyle = '#6f4e37';
        ctx.lineWidth = Math.max(1.5, s * 0.09);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(s * 0.14, -s * 0.75, s * 0.05, -s * 1.45);
        ctx.stroke();
        // Palm fronds
        ctx.fillStyle = isNight ? '#0e5246' : '#1fa368';
        for (let a = -2.2; a <= 2.2; a += 0.85) {
          ctx.beginPath();
          ctx.moveTo(s * 0.05, -s * 1.45);
          ctx.quadraticCurveTo(s * 0.05 + Math.sin(a) * s * 0.55, -s * 1.72, s * 0.05 + Math.sin(a) * s * 0.78, -s * (1.28 + Math.cos(a) * 0.12));
          ctx.quadraticCurveTo(s * 0.05 + Math.sin(a) * s * 0.35, -s * 1.5, s * 0.05, -s * 1.45);
          ctx.fill();
        }
        break;
      }
      case 'pine': {
        ctx.fillStyle = '#4e3524';
        ctx.fillRect(-s * 0.07, -s * 0.35, s * 0.14, s * 0.35);
        ctx.fillStyle = isNight ? '#103b2c' : '#1b6b4c';
        for (let tier = 0; tier < 3; tier++) {
          const ty = -s * (0.3 + tier * 0.35);
          const tw = s * (0.48 - tier * 0.11);
          ctx.beginPath();
          ctx.moveTo(0, ty - s * 0.58);
          ctx.lineTo(-tw, ty);
          ctx.lineTo(tw, ty);
          ctx.closePath();
          ctx.fill();
        }
        // Snow cap
        if (!isNight) {
          ctx.fillStyle = 'rgba(235,245,255,0.85)';
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.58);
          ctx.lineTo(-s * 0.13, -s * 1.32);
          ctx.lineTo(s * 0.13, -s * 1.32);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case 'cactus': {
        ctx.fillStyle = '#2d8247';
        roundRect(ctx, -s * 0.09, -s * 1.05, s * 0.18, s * 1.05, s * 0.09);
        ctx.fill();
        roundRect(ctx, -s * 0.32, -s * 0.72, s * 0.25, s * 0.12, s * 0.06);
        ctx.fill();
        roundRect(ctx, -s * 0.32, -s * 0.92, s * 0.12, s * 0.3, s * 0.06);
        ctx.fill();
        roundRect(ctx, s * 0.08, -s * 0.62, s * 0.24, s * 0.12, s * 0.06);
        ctx.fill();
        roundRect(ctx, s * 0.20, -s * 0.85, s * 0.12, s * 0.34, s * 0.06);
        ctx.fill();
        break;
      }
      case 'mesa':
      case 'rock':
      case 'snowrock': {
        ctx.fillStyle = sprite.type === 'mesa' ? '#9e3e26' : sprite.type === 'snowrock' ? '#7b94ad' : '#6e7688';
        ctx.beginPath();
        ctx.moveTo(-s * 0.55, 0);
        ctx.lineTo(-s * 0.35, -s * 0.72);
        ctx.lineTo(s * 0.28, -s * 0.78);
        ctx.lineTo(s * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.moveTo(-s * 0.35, -s * 0.72);
        ctx.lineTo(s * 0.28, -s * 0.78);
        ctx.lineTo(s * 0.12, -s * 0.45);
        ctx.lineTo(-s * 0.22, -s * 0.42);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'umbrella': {
        ctx.fillStyle = '#dce6fa';
        ctx.fillRect(-s * 0.03, -s * 0.7, s * 0.06, s * 0.7);
        ctx.fillStyle = '#ff3b6b';
        ctx.beginPath();
        ctx.arc(0, -s * 0.62, s * 0.42, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'building': {
        const bh = s * (1.8 + (sprite.h || 1) * 1.1);
        const bw = s * 0.95;
        ctx.fillStyle = '#12182b';
        ctx.fillRect(-bw / 2, -bh, bw, bh);
        ctx.strokeStyle = sprite.hue || '#00e5ff';
        ctx.lineWidth = Math.max(1, s * 0.04);
        ctx.strokeRect(-bw / 2, -bh, bw, bh);
        // Lit windows
        ctx.fillStyle = sprite.hue || '#00e5ff';
        const rows = Math.min(8, Math.max(3, Math.floor(bh / (s * 0.26))));
        for (let r = 0; r < rows; r++) {
          for (let c = -1; c <= 1; c++) {
            if (((r + c) & 1) === 0) {
              ctx.globalAlpha = 0.45;
              ctx.fillRect(c * s * 0.22 - s * 0.06, -bh + s * 0.22 + r * s * 0.28, s * 0.12, s * 0.12);
            }
          }
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'lamp': {
        const side = sprite.offset < 0 ? 1 : -1;
        ctx.strokeStyle = '#6c7a99';
        ctx.lineWidth = Math.max(1.5, s * 0.06);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -s * 1.65);
        ctx.lineTo(side * s * 0.45, -s * 1.65);
        ctx.stroke();
        ctx.fillStyle = '#ffe99e';
        ctx.beginPath();
        ctx.arc(side * s * 0.45, -s * 1.62, s * 0.1, 0, Math.PI * 2);
        ctx.fill();
        if (isNight && s > 6) {
          ctx.fillStyle = 'rgba(255,233,158,0.16)';
          ctx.beginPath();
          ctx.arc(side * s * 0.45, -s * 1.62, s * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'chevron': {
        ctx.fillStyle = '#202636';
        ctx.fillRect(-s * 0.04, -s * 0.65, s * 0.08, s * 0.65);
        ctx.fillStyle = '#ffcb47';
        roundRect(ctx, -s * 0.26, -s * 0.85, s * 0.52, s * 0.42, s * 0.04);
        ctx.fill();
        ctx.strokeStyle = '#111';
        ctx.lineWidth = Math.max(1.5, s * 0.08);
        const dir = sprite.flip ? -1 : 1;
        ctx.beginPath();
        ctx.moveTo(-dir * s * 0.08, -s * 0.78);
        ctx.lineTo(dir * s * 0.11, -s * 0.64);
        ctx.lineTo(-dir * s * 0.08, -s * 0.50);
        ctx.stroke();
        break;
      }
      case 'billboard': {
        ctx.fillStyle = '#333b50';
        ctx.fillRect(-s * 0.48, -s * 0.9, s * 0.08, s * 0.9);
        ctx.fillRect(s * 0.4, -s * 0.9, s * 0.08, s * 0.9);
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = Math.max(1, s * 0.04);
        ctx.fillRect(-s * 0.72, -s * 1.38, s * 1.44, s * 0.62);
        ctx.strokeRect(-s * 0.72, -s * 1.38, s * 1.44, s * 0.62);
        if (s > 14) {
          ctx.fillStyle = '#ffcb47';
          ctx.font = `900 ${Math.max(8, Math.round(s * 0.26))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('APEX RUSH', 0, -s * 0.99);
        }
        break;
      }
      case 'grandstand': {
        ctx.fillStyle = '#1f2940';
        ctx.fillRect(-s * 1.1, -s * 1.0, s * 2.2, s * 1.0);
        ctx.fillStyle = '#e2ebf8';
        ctx.fillRect(-s * 1.15, -s * 1.12, s * 2.3, s * 0.16);
        for (let r = 0; r < 4; r++) {
          ctx.fillStyle = r % 2 === 0 ? '#ff3b6b' : '#00e5ff';
          ctx.fillRect(-s * 1.0, -s * (0.25 + r * 0.19), s * 2.0, s * 0.09);
        }
        break;
      }
      case 'banner': {
        ctx.fillStyle = '#ff3b6b';
        ctx.fillRect(-s * 0.08, -s * 1.15, s * 0.16, s * 1.15);
        ctx.fillStyle = '#39ff88';
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.12);
        ctx.lineTo(s * 0.4, -s * 0.95);
        ctx.lineTo(0, -s * 0.78);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'neonarch': {
        const aw = scale * trackWidth * 1.2;
        const ah = s * 1.85;
        ctx.strokeStyle = '#ff3bd4';
        ctx.lineWidth = Math.max(2, s * 0.12);
        ctx.beginPath();
        ctx.moveTo(-aw, 0);
        ctx.lineTo(-aw, -ah);
        ctx.lineTo(aw, -ah);
        ctx.lineTo(aw, 0);
        ctx.stroke();
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = Math.max(1, s * 0.05);
        ctx.beginPath();
        ctx.moveTo(-aw * 0.92, -ah * 0.88);
        ctx.lineTo(aw * 0.92, -ah * 0.88);
        ctx.stroke();
        break;
      }
      case 'gantry': {
        const gw = scale * trackWidth * 1.08;
        const gh = s * 1.75;
        ctx.fillStyle = '#1b2438';
        ctx.fillRect(-gw, -gh, Math.max(3, s * 0.18), gh);
        ctx.fillRect(gw - Math.max(3, s * 0.18), -gh, Math.max(3, s * 0.18), gh);
        ctx.fillStyle = '#0e1424';
        ctx.strokeStyle = sprite.label === 'START' ? '#ffcb47' : '#00e5ff';
        ctx.lineWidth = Math.max(1.5, s * 0.05);
        ctx.fillRect(-gw, -gh, gw * 2, s * 0.48);
        ctx.strokeRect(-gw, -gh, gw * 2, s * 0.48);
        if (s > 10) {
          ctx.fillStyle = sprite.label === 'START' ? '#ffcb47' : '#00e5ff';
          ctx.font = `italic 900 ${Math.max(8, Math.round(s * 0.28))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(sprite.label === 'START' ? 'APEX START / FINISH' : 'CHECKPOINT', 0, -gh + s * 0.34);
        }
        break;
      }
    }

    ctx.restore();
  }

  APEX.Sprites = { drawCar, drawProp, shadeColor };
})();
