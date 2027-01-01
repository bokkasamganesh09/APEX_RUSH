/* ============================================================================
   APEX RUSH — Track Builder & Minimap Geometry
   5 handcrafted pseudo-3D circuits with curves, hills, jumps, boost pads,
   puddles, coins, checkpoints & biome scenery
   ============================================================================ */

(function () {
  const { SEGMENT_LENGTH, RUMBLE_LENGTH } = APEX.CONSTANTS;

  function easeIn(a, b, p) {
    return a + (b - a) * Math.pow(p, 2);
  }
  function easeInOut(a, b, p) {
    return a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5);
  }

  function buildTrack(trackId) {
    const meta = APEX.TRACK_CATALOG.find(t => t.id === trackId) || APEX.TRACK_CATALOG[0];
    const segments = [];

    const lastY = () => (segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y);

    function addSegment(curve, y) {
      const n = segments.length;
      const p1y = lastY();
      const dark = Math.floor(n / RUMBLE_LENGTH) % 2 === 0;
      segments.push({
        index: n,
        p1: { world: { x: 0, y: p1y, z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
        p2: { world: { x: 0, y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
        curve,
        dark,
        sprites: [],
        cars: [],
        boostPad: null,   // { laneX: -0.5..0.5 }
        ramp: null,       // { laneX: -0.5..0.5, barrel: boolean }
        shortcutGate: null,// { laneX: -0.8..0.8, taken: false }
        speedTrap: null,  // { targetKmh, passed: false }
        driftZone: false, // Forza/NFS corner drift zone
        nitroBottle: null,// { laneX: -0.5..0.5, super: boolean, taken: false }
        obstacles: [],    // [{ id, type, laneX, destroyed: false }]
        puddle: null,     // { laneX: -0.6..0.6, width: 0.45 }
        coin: null,       // { laneX: -0.6..0.6, taken: false }
        isStart: false,
        isCheckpoint: false,
        isTunnel: false,
      });
    }

    function addRoad(enter, hold, leave, curve = 0, y = 0) {
      const startY = lastY();
      const endY = startY + y * SEGMENT_LENGTH;
      const total = enter + hold + leave;
      for (let i = 0; i < enter; i++) addSegment(easeIn(0, curve, i / enter), easeInOut(startY, endY, i / total));
      for (let i = 0; i < hold; i++) addSegment(curve, easeInOut(startY, endY, (enter + i) / total));
      for (let i = 0; i < leave; i++) addSegment(easeInOut(curve, 0, i / leave), easeInOut(startY, endY, (enter + hold + i) / total));
    }

    function addStraight(len = 40, hill = 0) {
      addRoad(len, len, len, 0, hill);
    }

    function addCurve(len = 40, curve = 3, hill = 0) {
      addRoad(Math.floor(len * 0.4), len, Math.floor(len * 0.4), curve, hill);
    }

    function addSCurve(len = 36, intensity = 3.2, hill = 0) {
      addRoad(18, len, 18, -intensity, hill * 0.5);
      addRoad(18, len, 18, intensity, -hill * 0.5);
    }

    function addJump(len = 26, height = 38) {
      addRoad(12, len, 12, 0, height);
      addRoad(10, Math.floor(len * 0.7), 12, 0, -height);
    }

    // Track layouts tailored to each biome personality
    if (trackId === 'coastal') {
      addStraight(28, 0);
      addCurve(42, 2.6, 18);
      addJump(24, 34);
      addSCurve(34, 3.4, 24);
      addCurve(52, -3.2, -16);
      addStraight(30, 12);
      addCurve(46, 4.0, 26);
      addJump(22, 40);
      addCurve(38, -2.8, -28);
      addSCurve(30, 2.8, 12);
      addCurve(44, 3.6, -24);
      addStraight(28, -lastY() / SEGMENT_LENGTH);
    } else if (trackId === 'neotokyo') {
      addStraight(26, 0);
      addCurve(38, 4.4, 10);
      addCurve(30, -4.6, -8);
      addSCurve(32, 4.2, 18);
      addStraight(34, 26);
      addCurve(48, 5.1, -18);
      addJump(20, 32);
      addCurve(44, -4.9, 14);
      addSCurve(28, 4.8, -12);
      addCurve(40, 3.8, 20);
      addStraight(28, -lastY() / SEGMENT_LENGTH);
    } else if (trackId === 'alpine') {
      addStraight(24, 16);
      addCurve(40, -3.8, 36);
      addJump(24, 48);
      addCurve(48, 5.0, -30);
      addSCurve(34, 4.5, 28);
      addJump(22, 52);
      addCurve(52, -5.2, -38);
      addCurve(36, 4.2, 32);
      addSCurve(32, 4.0, -18);
      addCurve(42, -3.4, 22);
      addStraight(26, -lastY() / SEGMENT_LENGTH);
    } else if (trackId === 'canyon') {
      addStraight(34, 10);
      addJump(26, 48);
      addCurve(46, 3.5, -20);
      addStraight(32, 18);
      addJump(24, 54);
      addCurve(50, -4.4, 24);
      addSCurve(34, 3.8, -14);
      addStraight(28, 12);
      addJump(22, 44);
      addCurve(44, 4.6, -26);
      addCurve(36, -3.2, 14);
      addStraight(26, -lastY() / SEGMENT_LENGTH);
    } else {
      // Thunder Circuit GP
      addStraight(28, 0);
      addCurve(42, 4.8, 14);
      addSCurve(30, 5.2, -10);
      addCurve(46, -4.5, 24);
      addJump(20, 36);
      addCurve(38, 5.4, -22);
      addStraight(32, 16);
      addSCurve(34, 5.0, 20);
      addCurve(48, -5.1, -24);
      addCurve(40, 4.4, 14);
      addSCurve(26, 4.2, -10);
      addStraight(28, -lastY() / SEGMENT_LENGTH);
    }

    // Ensure seamless elevation closure back to y=0
    const total = segments.length;
    const endErr = segments[total - 1].p2.world.y;
    for (let i = 0; i < total; i++) {
      const f = i / total;
      segments[i].p1.world.y -= endErr * f;
      segments[i].p2.world.y -= endErr * ((i + 1) / total);
    }

    // Mark start & checkpoints
    segments[2].isStart = true;
    const cpCount = 4;
    for (let c = 1; c < cpCount; c++) {
      const idx = Math.floor((total * c) / cpCount);
      segments[idx].isCheckpoint = true;
    }

    // Deterministic seeded PRNG per track for clean props/hazards
    let seed = trackId.split('').reduce((a, ch) => a + ch.charCodeAt(0) * 31, 1337);
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Place roadside scenery, arches, warning chevrons, boost pads, puddles & coins
    const biome = meta.biome;
    for (let i = 0; i < total; i++) {
      const seg = segments[i];
      const absC = Math.abs(seg.curve);

      // Corner chevron warning boards on sharp turns
      if (absC >= 3.2 && i % 6 === 0) {
        const side = seg.curve > 0 ? -1 : 1;
        seg.sprites.push({ type: 'chevron', offset: side * 1.32, flip: seg.curve < 0 });
      }

      // Start & Checkpoint gantries
      if (seg.isStart) {
        seg.sprites.push({ type: 'gantry', offset: 0, label: 'START' });
      } else if (seg.isCheckpoint) {
        seg.sprites.push({ type: 'gantry', offset: 0, label: 'CHECK' });
      }

      // Streetlights / neon arches for night/GP biomes
      if ((biome === 'city' || biome === 'gp') && i % 16 === 0) {
        seg.sprites.push({ type: 'lamp', offset: -1.4 });
        seg.sprites.push({ type: 'lamp', offset: 1.4 });
      }

      if (biome === 'city' && i % 75 === 20) {
        seg.sprites.push({ type: 'neonarch', offset: 0 });
      }

      // Biome props along shoulders (dense, richly framed horizon)
      if (i % 3 === 0 && !seg.isStart && !seg.isCheckpoint) {
        const r = rand();
        const sideL = -(1.55 + r * 1.8);
        const sideR = 1.55 + rand() * 1.8;

        if (biome === 'coastal') {
          seg.sprites.push({ type: rand() < 0.72 ? 'palm' : 'umbrella', offset: sideL });
          seg.sprites.push({ type: rand() < 0.65 ? 'palm' : 'rock', offset: sideR });
        } else if (biome === 'city') {
          seg.sprites.push({ type: rand() < 0.8 ? 'building' : 'billboard', offset: sideL * 1.15, h: 0.9 + rand() * 1.1, hue: rand() < 0.5 ? '#00e5ff' : '#ff3bd4' });
          seg.sprites.push({ type: rand() < 0.8 ? 'building' : 'billboard', offset: sideR * 1.15, h: 0.9 + rand() * 1.1, hue: rand() < 0.5 ? '#ffcb47' : '#9b5cff' });
        } else if (biome === 'alpine') {
          seg.sprites.push({ type: rand() < 0.8 ? 'pine' : 'rock', offset: sideL });
          seg.sprites.push({ type: rand() < 0.8 ? 'pine' : 'snowrock', offset: sideR });
        } else if (biome === 'desert') {
          seg.sprites.push({ type: rand() < 0.55 ? 'cactus' : 'mesa', offset: sideL });
          seg.sprites.push({ type: rand() < 0.55 ? 'cactus' : 'mesa', offset: sideR });
        } else {
          seg.sprites.push({ type: rand() < 0.55 ? 'grandstand' : 'billboard', offset: sideL * 1.15 });
          seg.sprites.push({ type: rand() < 0.55 ? 'banner' : 'pine', offset: sideR });
        }
      }

      // Billboards on straights
      if (i > 12 && i % 95 === 0 && absC < 1.2) {
        seg.sprites.push({ type: 'billboard', offset: (rand() < 0.5 ? -1 : 1) * 1.65 });
      }

      // Boost pads (rewarding racing lines)
      if (i > 25 && i % 105 === 30) {
        const laneX = [-0.48, 0, 0.48][Math.floor(rand() * 3)];
        for (let b = 0; b < 3 && i + b < total; b++) {
          segments[i + b].boostPad = { laneX };
        }
      }

      // Secret Track Shortcut Gates on sharp corners!
      if (i > 35 && absC >= 3.2 && i % 44 === 0 && !seg.ramp) {
        const apexSide = seg.curve > 0 ? 0.78 : -0.78;
        seg.shortcutGate = { laneX: apexSide, taken: false };
      }

      // Forza/NFS Corner Drift Zones on high-angle curves
      if (i > 30 && absC >= 2.8 && (i % 90) < 16) {
        seg.driftZone = true;
      }

      // Asphalt-style Glowing Launch Ramps & Barrel-Roll Ramps
      if (i > 36 && i % 118 === 45 && absC < 2.2) {
        const isBarrel = (Math.floor(i / 118) % 2 === 1);
        const laneX = isBarrel ? (rand() < 0.5 ? -0.45 : 0.45) : 0;
        seg.ramp = { laneX, barrel: isBarrel };
      }

      // Glowing Blue & Purple Nitro Bottles
      if (i > 22 && i % 72 === 18) {
        const laneX = [-0.52, 0, 0.52][Math.floor(rand() * 3)];
        seg.nitroBottle = { laneX, super: rand() < 0.35, taken: false };
      }

      // Destructible Road Obstacles (cones, crates, barrels, barriers)
      if (i > 28 && i % 52 === 14 && !seg.isStart && !seg.isCheckpoint && !seg.ramp) {
        const obsTypes = ['cone', 'crate', 'barrel', 'barrier'];
        const t = obsTypes[Math.floor(rand() * obsTypes.length)];
        const baseLane = [-0.72, -0.35, 0.35, 0.72][Math.floor(rand() * 4)];
        const cluster = t === 'cone' ? 3 : t === 'crate' ? 2 : 1;
        for (let k = 0; k < cluster; k++) {
          seg.obstacles.push({
            id: `${i}_${k}`,
            type: t,
            laneX: Math.max(-0.88, Math.min(0.88, baseLane + (k - 0.5) * 0.16)),
            destroyed: false,
          });
        }
      }

      // Ice / Rock / Neon Tunnels (Asphalt cave & underpass sections)
      const tunnelStart = Math.floor(total * 0.58);
      if (i >= tunnelStart && i < tunnelStart + 26) {
        seg.isTunnel = true;
      }

      // Forza-style Speed Trap Camera Gates on fast straightaways!
      if (i > 45 && i % 165 === 20 && Math.abs(seg.curve) < 0.7 && !seg.ramp && !seg.isStart && !seg.isCheckpoint) {
        seg.speedTrap = { targetKmh: 215 + Math.floor(i / 165) * 20, passed: false };
      }

      // Floating Hot Air Balloons & Race Flags
      if (i % 85 === 15) {
        seg.sprites.push({ type: 'balloon', offset: (rand() < 0.5 ? -1 : 1) * (2.6 + rand() * 1.4), hue: rand() < 0.5 ? '#ff3b6b' : '#ffcb47' });
      }
      if (i % 18 === 4 && !seg.isTunnel) {
        seg.sprites.push({ type: 'banner', offset: -1.35 });
        seg.sprites.push({ type: 'banner', offset: 1.35 });
      }

      // Rain puddles on wet tracks
      if (i > 40 && i % 88 === 50 && (biome === 'city' || biome === 'gp' || biome === 'coastal')) {
        seg.puddle = { laneX: (rand() * 1.2 - 0.6), width: 0.42 };
      }

      // Collectible credit coins in arcs
      if (i > 20 && i % 64 === 12) {
        const laneX = [-0.52, 0, 0.52][Math.floor(rand() * 3)];
        for (let k = 0; k < 5 && i + k * 2 < total; k++) {
          segments[i + k * 2].coin = { laneX, taken: false };
        }
      }
    }

    // Build accurate 2D overhead minimap polyline from curvature
    const minimapPoints = [];
    let mx = 0, my = 0, heading = 0;
    const step = 4;
    for (let i = 0; i < total; i += step) {
      let cSum = 0;
      for (let j = 0; j < step && i + j < total; j++) cSum += segments[i + j].curve;
      heading += cSum * 0.0042;
      mx += Math.cos(heading) * 4.5;
      my += Math.sin(heading) * 4.5;
      minimapPoints.push({ x: mx, y: my, seg: i, curve: Math.abs(cSum / step) });
    }
    // Close loop softly so minimap always forms a tidy circuit
    const endDx = minimapPoints[0].x - mx;
    const endDy = minimapPoints[0].y - my;
    const len = minimapPoints.length;
    for (let i = 0; i < len; i++) {
      const f = i / Math.max(1, len - 1);
      minimapPoints[i].x += endDx * f;
      minimapPoints[i].y += endDy * f;
    }

    return {
      id: meta.id,
      meta,
      segments,
      totalSegments: total,
      trackLength: total * SEGMENT_LENGTH,
      minimapPoints,
    };
  }

  APEX.buildTrack = buildTrack;
})();
