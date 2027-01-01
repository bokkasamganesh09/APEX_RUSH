/* ============================================================================
   APEX RUSH 3D — True Real-Time Three.js WebGL Racing Renderer
   Closed-loop 3D spline road, banked curbs & guardrails, PBR metallic cars,
   dynamic sun/moon lighting & shadows, sky dome shader, mountain/city horizon,
   3D particles (rain/snow/smoke/sparks/shockwave), spring 3D camera & minimap
   ============================================================================ */

(function () {
  const { SEGMENT_LENGTH } = APEX.CONSTANTS;
  const HALF_W = 10.2;   // 20.4m wide 3-lane arcade highway
  const CURB_W = 1.65;
  const RAIL_X = HALF_W + CURB_W + 0.55;
  const SEG_LEN = 6.8;   // 3D world length per segment

  class Renderer3D {
    constructor(canvas, minimapCanvas) {
      this.canvas = canvas;
      this.miniCanvas = minimapCanvas;
      this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
      this.width = window.innerWidth;
      this.height = window.innerHeight;

      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      this.renderer.setSize(this.width, this.height, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.15;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x0b1120);
      if (APEX.Models3D.createStudioEnvMap) {
        const envTex = APEX.Models3D.createStudioEnvMap(this.renderer);
        if (envTex) this.scene.environment = envTex;
      }
      this.camera = new THREE.PerspectiveCamera(62, this.width / this.height, 0.5, 3200);
      this.camera2 = new THREE.PerspectiveCamera(62, (this.width * 0.5) / this.height, 0.5, 3200);

      // Lights
      this.hemi = new THREE.HemisphereLight(0xdceeff, 0x2a364d, 0.85);
      this.scene.add(this.hemi);

      this.sunLight = new THREE.DirectionalLight(0xffffff, 1.35);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      this.sunLight.shadow.camera.near = 1;
      this.sunLight.shadow.camera.far = 260;
      const d = 65;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      this.carLight = new THREE.PointLight(0x00e5ff, 0, 26);
      this.scene.add(this.carLight);

      this.worldGroup = new THREE.Group();
      this.scene.add(this.worldGroup);

      // Dynamic Entity Pools
      this.playerMesh = null;
      this.playerKey = '';
      this.p2Mesh = null;
      this.rivalMeshes = new Map();
      this.trafficMeshes = new Map();
      this.ghostMesh = null;
      this.coinMeshes = [];
      this.bottleMeshes = [];
      this.obstacleMeshes = new Map();
      this.flyingObstacles = [];
      this.balloonMeshes = [];
      this.boostTex = null;
      this.currentTrackRef = null;
      this.frames = [];
      this.trackWorldLen = 1;

      // Sky dome, stars, sun
      this.skyMesh = null;
      this.photoBackdrop = null;
      this.sunSprite = null;
      this.starPoints = null;

      // Camera spring smoothing
      this.camPos = new THREE.Vector3(0, 6, 15);
      this.camLook = new THREE.Vector3(0, 1, 0);
      this.wheelSpin = 0;

      // 3D Particle Pools
      this.smoke = [];
      this.sparks = [];
      this.shockRings = [];
      this.smokeGeo = new THREE.SphereGeometry(0.45, 7, 6);
      this.sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.42);
      this._initWeatherParticles();
      if (APEX.Models3D.preloadRealCar) {
        APEX.Models3D.preloadRealCar(() => {
          // Upgrade player & non-police rival cars seamlessly once real Ferrari GLB finishes loading
          this.playerKey = '';
          this.rivalMeshes.forEach((m, id) => {
            this.scene.remove(m);
            this.rivalMeshes.delete(id);
          });
          if (this.p2Mesh) { this.scene.remove(this.p2Mesh); this.p2Mesh = null; }
        });
      }

      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      this.width = Math.max(320, window.innerWidth);
      this.height = Math.max(240, window.innerHeight);
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.width, this.height, false);
      this.scene.background = new THREE.Color(0x0b1120);
    }

    // Compatible API stubs called by engine.js
    addSmoke(_x, _y, _vx, _vy, color, size) {
      if (!this.playerMesh || this.smoke.length > 36) return;
      if (!this._smokeMat) {
        this._smokeMat = new THREE.MeshBasicMaterial({ color: 0xdce6f7, transparent: true, opacity: 0.42, depthWrite: false });
      }
      const m = new THREE.Mesh(this.smokeGeo, this._smokeMat);
      const back = new THREE.Vector3(0, 0.35, 2.35).applyQuaternion(this.playerMesh.quaternion);
      const side = (Math.random() < 0.5 ? -0.75 : 0.75);
      const sideV = new THREE.Vector3(side, 0, 0).applyQuaternion(this.playerMesh.quaternion);
      m.position.copy(this.playerMesh.position).add(back).add(sideV);
      m.scale.setScalar((size || 10) * 0.085);
      this.scene.add(m);
      this.smoke.push({ mesh: m, life: 1.0, vy: 1.8 + Math.random() * 1.4 });
    }

    _spawnSpark(tier) {
      if (!this.playerMesh || this.sparks.length > 32) return;
      if (!this._sparkMats) {
        this._sparkMats = [0xffffff, 0xf2f4f7, 0xff9d2e, 0xe10600].map(c => new THREE.MeshBasicMaterial({ color: c }));
      }
      const m = new THREE.Mesh(this.sparkGeo, this._sparkMats[Math.min(3, tier)]);
      const offset = new THREE.Vector3((Math.random() < 0.5 ? -0.9 : 0.9), 0.16, 1.9).applyQuaternion(this.playerMesh.quaternion);
      m.position.copy(this.playerMesh.position).add(offset);
      m.quaternion.copy(this.playerMesh.quaternion);
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        life: 1.0,
        vx: (Math.random() - 0.5) * 9,
        vy: 2.5 + Math.random() * 4.5,
        vz: (Math.random() - 0.5) * 9,
      });
    }

    triggerShockwaveRing() {
      if (!this.playerMesh) return;
      if (!this._shockGeo) this._shockGeo = new THREE.TorusGeometry(2.2, 0.25, 10, 32);
      const mat = new THREE.MeshBasicMaterial({ color: 0xe10600, transparent: true, opacity: 0.95 });
      const ring = new THREE.Mesh(this._shockGeo, mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(this.playerMesh.position).add(new THREE.Vector3(0, 0.8, 0));
      this.scene.add(ring);
      this.shockRings.push({ mesh: ring, life: 1.0 });
    }

    _initWeatherParticles() {
      const count = 420;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 90;
        pos[i * 3 + 1] = Math.random() * 42;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.rainPoints = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xbde4ff, size: 0.45, transparent: true, opacity: 0.72 }));
      this.rainPoints.visible = false;
      this.scene.add(this.rainPoints);

      this.snowPoints = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xf0f8ff, size: 0.72, transparent: true, opacity: 0.85 }));
      this.snowPoints.visible = false;
      this.scene.add(this.snowPoints);
    }

    _clearGroup(g) {
      while (g.children.length > 0) {
        const c = g.children[0];
        g.remove(c);
        c.traverse(obj => {
          if (obj.geometry && obj.geometry !== this.smokeGeo && obj.geometry !== this.sparkGeo) {
            obj.geometry.dispose();
          }
        });
      }
    }

    _buildTrackWorld(track) {
      this._clearGroup(this.worldGroup);
      this.coinMeshes = [];
      this.bottleMeshes = [];
      this.obstacleMeshes.clear();
      this.flyingObstacles = [];
      this.balloonMeshes = [];
      this.rivalMeshes.forEach(m => this.scene.remove(m));
      this.rivalMeshes.clear();
      this.trafficMeshes.forEach(m => this.scene.remove(m));
      this.trafficMeshes.clear();
      if (this.ghostMesh) { this.scene.remove(this.ghostMesh); this.ghostMesh = null; }
      this.smoke.forEach(p => this.scene.remove(p.mesh));
      this.smoke = [];
      this.sparks.forEach(s => this.scene.remove(s.mesh));
      this.sparks = [];
      this.shockRings.forEach(r => { this.scene.remove(r.mesh); r.mesh.material.dispose(); });
      this.shockRings = [];

      const meta = track.meta;
      const pal = meta.palette;
      const segs = track.segments;
      const N = segs.length;

      // 1. Build closed, sweeping 3D Grand Prix loop from segment curvature & elevation
      const rawPts = [];
      let rawTurnSum = 0;
      for (let i = 0; i < N; i++) rawTurnSum += segs[i].curve * 0.0048;
      // Gently bias turning so every circuit forms a clean, expansive closed loop
      const targetTurn = rawTurnSum >= 0 ? Math.PI * 2 : -Math.PI * 2;
      const turnBias = (targetTurn - rawTurnSum) / N;

      let x = 0, z = 0, heading = 0;
      for (let i = 0; i < N; i++) {
        // Keep ALL road segments strictly above terrain/water (y >= 0.25) so road is NEVER submerged!
        const y = Math.max(0.25, Math.min(7.5, segs[i].p1.world.y * 0.0018 + 0.35));
        rawPts.push(new THREE.Vector3(x, y, z));
        heading += segs[i].curve * 0.0048 + turnBias;
        x += Math.sin(heading) * SEG_LEN;
        z -= Math.cos(heading) * SEG_LEN;
      }
      // Close loop smoothly back to (0,0,0)
      const endErr = rawPts[N - 1].clone().add(new THREE.Vector3(Math.sin(heading) * SEG_LEN, 0, -Math.cos(heading) * SEG_LEN));
      this.frames = [];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      const pts = [];
      for (let i = 0; i < N; i++) {
        const f = i / N;
        const p = rawPts[i].clone().sub(new THREE.Vector3(endErr.x * f, 0, endErr.z * f));
        pts.push(p);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
      this.worldCenter = new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
      this.worldRadius = Math.max(maxX - minX, maxZ - minZ) * 0.5 + 120;

      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < N; i++) {
        const p = pts[i];
        const next = pts[(i + 1) % N];
        const fwd = next.clone().sub(p).normalize();
        const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
        this.frames.push({ pos: p, forward: fwd, right, up });
      }
      this.trackWorldLen = N * SEG_LEN;

      // 2. Clean Cohesive Atmospheric Sky Dome (inspired by user's reference photos — NO pasted 2D photo!)
      this.photoBackdrop = null;
      const horizonColor = meta.isNight ? '#223661' : meta.biome === 'desert' ? '#f7c78e' : '#cfe4f5';
      this.scene.background = new THREE.Color(horizonColor);
      this.scene.fog = new THREE.FogExp2(horizonColor, meta.isNight ? 0.0011 : 0.00075);

      const skyTex = APEX.Models3D.makeRealisticSkyTexture(meta);
      const skyGeo = new THREE.SphereGeometry(1800, 36, 24);
      const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false });
      this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
      this.skyMesh.position.copy(this.worldCenter);
      this.worldGroup.add(this.skyMesh);

      // Glowing Sun / Moon Sprite
      const sunTex = APEX.Models3D.makeSoftGlowTexture(pal.sun);
      this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: pal.sun, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.sunSprite.scale.set(220, 220, 1);
      this.sunSprite.position.set(this.worldCenter.x - 240, 190, this.worldCenter.z - 620);
      this.worldGroup.add(this.sunSprite);

      // Star field for night biomes
      if (meta.isNight) {
        const sPos = new Float32Array(360 * 3);
        for (let i = 0; i < 360; i++) {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.random() * Math.PI * 0.42;
          const r = 900;
          sPos[i * 3] = this.worldCenter.x + r * Math.sin(phi) * Math.cos(theta);
          sPos[i * 3 + 1] = r * Math.cos(phi) + 30;
          sPos[i * 3 + 2] = this.worldCenter.z + r * Math.sin(phi) * Math.sin(theta);
        }
        const sGeo = new THREE.BufferGeometry();
        sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
        this.starPoints = new THREE.Points(sGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.8, transparent: true, opacity: 0.85 }));
        this.worldGroup.add(this.starPoints);
      }

      // Lighting tuning per biome
      this.hemi.color.set(meta.isNight ? 0x5c72b5 : 0xdceeff);
      this.hemi.groundColor.set(pal.grassDark);
      this.hemi.intensity = meta.isNight ? 0.65 : 0.92;
      this.sunLight.color.set(meta.isNight ? 0x8dbdff : pal.sun);
      this.sunLight.intensity = meta.isNight ? 0.95 : 1.45;

      // 3. Ground Plane & Coastal Ocean (placed well BELOW road & outside loop so road NEVER clips into river!)
      const groundTex = APEX.Models3D.makeGroundTexture(meta);
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(3600, 3600),
        new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.92, metalness: meta.biome === 'city' ? 0.25 : 0.0 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(this.worldCenter.x, -1.9, this.worldCenter.z);
      ground.receiveShadow = true;
      this.worldGroup.add(ground);

      // Coastal Ocean shimmering plane (positioned outside the track loop on the left horizon)
      if (pal.water) {
        const sea = new THREE.Mesh(
          new THREE.PlaneGeometry(1600, 3600),
          new THREE.MeshStandardMaterial({ color: pal.water, metalness: 0.65, roughness: 0.22 })
        );
        sea.rotation.x = -Math.PI / 2;
        sea.position.set(this.worldCenter.x - this.worldRadius - 740, -1.35, this.worldCenter.z);
        this.worldGroup.add(sea);
      }

      // 2-Tiered Cohesive 3D Horizon: City Skyline (Neo Tokyo) OR Majestic Snow-Capped 3D Mountain Range + Forested Foothills!
      if (meta.biome === 'city') {
        const ringCount = 44;
        for (let i = 0; i < ringCount; i++) {
          const ang = (i / ringCount) * Math.PI * 2;
          const r = this.worldRadius + 180 + (i % 3) * 55;
          const mh = 80 + (i % 5) * 34;
          const m = new THREE.Mesh(
            new THREE.BoxGeometry(52, mh, 52),
            new THREE.MeshStandardMaterial({ color: '#141b30', emissive: '#0c1428', emissiveIntensity: 0.4, roughness: 0.7 })
          );
          m.position.set(this.worldCenter.x + Math.cos(ang) * r, mh * 0.45 - 2, this.worldCenter.z + Math.sin(ang) * r);
          this.worldGroup.add(m);
        }
      } else {
        const segA = 240;
        const segR = 18;
        const rIn = this.worldRadius + 95;
        const rOut = this.worldRadius + 820;
        const positions = [];
        const uvs = [];
        const colors = [];
        const indices = [];

        const cFoot = new THREE.Color(meta.biome === 'desert' ? '#7a4224' : '#264d2b');
        const cRock = new THREE.Color(meta.biome === 'desert' ? '#a65735' : '#4a5a6e');
        const cPeak = new THREE.Color(meta.biome === 'desert' ? '#d9a473' : '#f2f7fc'); // Crisp alpine snow peaks!

        for (let ir = 0; ir <= segR; ir++) {
          const rt = ir / segR;
          const rad = rIn + rt * (rOut - rIn);
          const ridgeEnv = Math.pow(Math.sin(rt * Math.PI), 0.7);
          for (let ia = 0; ia <= segA; ia++) {
            const ang = (ia / segA) * Math.PI * 2;
            const r1 = 1.0 - Math.abs(Math.sin(ang * 5.0 + 0.6));
            const r2 = 1.0 - Math.abs(Math.sin(ang * 13.0 + rt * 5.4));
            const r3 = 1.0 - Math.abs(Math.cos(ang * 29.0 - rt * 9.5));
            const r4 = Math.sin(ang * 53.0 + rt * 17.0) * 0.5 + 0.5;
            const hNorm = ridgeEnv * (r1 * 0.50 + r2 * 0.27 + r3 * 0.15 + r4 * 0.08);
            const y = -2.2 + Math.pow(hNorm, 1.15) * (meta.biome === 'desert' ? 145 : 225);
            positions.push(this.worldCenter.x + Math.cos(ang) * rad, y, this.worldCenter.z + Math.sin(ang) * rad);
            uvs.push(ia / 16, rt * 3.0);

            const vc = new THREE.Color();
            if (hNorm < 0.28) vc.lerpColors(cFoot, cRock, hNorm / 0.28);
            else if (hNorm < 0.54) vc.lerpColors(cRock, cPeak, (hNorm - 0.28) / 0.55);
            else vc.copy(cPeak);
            colors.push(vc.r, vc.g, vc.b);

            if (ir < segR && ia < segA) {
              const a = ir * (segA + 1) + ia;
              const b = a + 1;
              const c = a + (segA + 1);
              const d = c + 1;
              indices.push(a, c, b, b, c, d);
            }
          }
        }
        const mGeo = new THREE.BufferGeometry();
        mGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        mGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        mGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        mGeo.setIndex(indices);
        mGeo.computeVertexNormals();
        const rockTex = APEX.Models3D.makeMountainRockTexture();
        const mMat = new THREE.MeshStandardMaterial({
          map: rockTex,
          bumpMap: rockTex,
          bumpScale: 1.5,
          vertexColors: true,
          roughness: 0.9,
          metalness: 0.04,
        });
        this.worldGroup.add(new THREE.Mesh(mGeo, mMat));
      }

      // 4. Build Smooth Closed 3D Road Ribbon with Realistic Asphalt Bump Map, Curbs & Steel Guardrails
      const roadTex = APEX.Models3D.makeAsphaltTexture(meta);
      const roadBump = APEX.Models3D.makeAsphaltBumpMap();
      const curbTex = APEX.Models3D.makeCurbTexture(meta);
      const roadMat = new THREE.MeshStandardMaterial({
        map: roadTex,
        bumpMap: roadBump,
        bumpScale: 0.08,
        roughness: meta.isNight || meta.biome === 'gp' ? 0.28 : 0.52,
        metalness: meta.isNight ? 0.40 : 0.18,
      });
      const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.72 });
      const railMat = new THREE.MeshStandardMaterial({
        color: meta.isNight ? pal.rumbleDark : 0x9aa6b8,
        emissive: meta.isNight ? new THREE.Color(pal.rumbleDark) : new THREE.Color(0x000000),
        emissiveIntensity: meta.isNight ? 0.45 : 0,
        metalness: 0.82,
        roughness: 0.28,
      });

      this.worldGroup.add(this._buildRibbon(this.frames, -HALF_W, HALF_W, 0.0, roadMat, 0.14));
      this.worldGroup.add(this._buildRibbon(this.frames, -HALF_W - CURB_W, -HALF_W, 0.06, curbMat, 0.25));
      this.worldGroup.add(this._buildRibbon(this.frames, HALF_W, HALF_W + CURB_W, 0.06, curbMat, 0.25));
      this.worldGroup.add(this._buildWallRibbon(this.frames, -RAIL_X, 0.9, railMat));
      this.worldGroup.add(this._buildWallRibbon(this.frames, RAIL_X, 0.9, railMat));

      // Solid 3D Shoulder Embankments on BOTH sides (natural organic soil/grass match!)
      const shoulderMat = new THREE.MeshStandardMaterial({ color: meta.biome === 'desert' ? '#9e5c38' : meta.isNight ? '#15241c' : '#2f5c39', roughness: 0.92 });
      this.worldGroup.add(this._buildEmbankment(this.frames, -HALF_W - CURB_W, -HALF_W - 26, -0.02, -3.5, shoulderMat));
      this.worldGroup.add(this._buildEmbankment(this.frames, HALF_W + CURB_W, HALF_W + 26, -0.02, -3.5, shoulderMat));

      // Start/Finish Checkered Line Strip
      const startF = this.frames[2];
      const startMat = new THREE.MeshBasicMaterial({ map: this._makeCheckeredStrip(), polygonOffset: true, polygonOffsetFactor: -2 });
      const startStrip = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, 3.2), startMat);
      startStrip.position.copy(startF.pos).add(new THREE.Vector3(0, 0.08, 0));
      startStrip.rotation.x = -Math.PI / 2;
      startStrip.rotation.z = Math.atan2(-startF.forward.x, -startF.forward.z);
      this.worldGroup.add(startStrip);

      // 5. Place 3D Boost Pads, Puddles, Coins & Roadside Scenery Props
      this.boostTex = APEX.Models3D.makeBoostPadTexture();
      const boostMat = new THREE.MeshBasicMaterial({ map: this.boostTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -3 });
      const puddleMat = new THREE.MeshStandardMaterial({ color: 0x5cc5ff, transparent: true, opacity: 0.55, metalness: 0.9, roughness: 0.08, polygonOffset: true, polygonOffsetFactor: -2 });
      const coinGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.22, 16);
      const coinMat = new THREE.MeshStandardMaterial({ color: 0xffcb47, emissive: 0xff9d00, emissiveIntensity: 0.55, metalness: 0.85, roughness: 0.2 });

      const matCache = APEX.Models3D.createMaterialCache(meta);

      for (let i = 0; i < N; i++) {
        const seg = segs[i];
        const f = this.frames[i];
        const yaw = Math.atan2(-f.forward.x, -f.forward.z);

        // Boost Pad
        if (seg.boostPad && i % 3 === 0) {
          const pad = new THREE.Mesh(new THREE.PlaneGeometry(4.4, SEG_LEN * 2.7), boostMat);
          pad.position.copy(f.pos).addScaledVector(f.right, seg.boostPad.laneX * HALF_W).add(new THREE.Vector3(0, 0.09, 0));
          pad.rotation.order = 'YXZ';
          pad.rotation.y = yaw;
          pad.rotation.x = -Math.PI / 2;
          this.worldGroup.add(pad);
        }

        // Rain Puddle
        if (seg.puddle) {
          const pud = new THREE.Mesh(new THREE.CircleGeometry(seg.puddle.width * HALF_W * 0.85, 16), puddleMat);
          pud.position.copy(f.pos).addScaledVector(f.right, seg.puddle.laneX * HALF_W).add(new THREE.Vector3(0, 0.07, 0));
          pud.rotation.x = -Math.PI / 2;
          this.worldGroup.add(pud);
        }

        // Floating 3D Credit Coin
        if (seg.coin) {
          const coin = new THREE.Mesh(coinGeo, coinMat);
          coin.rotation.z = Math.PI / 2;
          coin.position.copy(f.pos).addScaledVector(f.right, seg.coin.laneX * HALF_W).add(new THREE.Vector3(0, 1.35, 0));
          coin.userData = { seg, baseY: coin.position.y };
          this.worldGroup.add(coin);
          this.coinMeshes.push(coin);
        }

        // Glowing Blue & Purple Nitro Bottles
        if (seg.nitroBottle) {
          const bMesh = APEX.Models3D.buildNitroBottle3D(seg.nitroBottle.super);
          bMesh.position.copy(f.pos).addScaledVector(f.right, seg.nitroBottle.laneX * HALF_W).add(new THREE.Vector3(0, 1.45, 0));
          bMesh.userData = { seg, baseY: bMesh.position.y };
          this.worldGroup.add(bMesh);
          this.bottleMeshes.push(bMesh);
        }

        // Asphalt-style Glowing Launch & Barrel-Roll Ramps
        if (seg.ramp) {
          const rMesh = APEX.Models3D.buildRamp3D(seg.ramp.barrel);
          rMesh.position.copy(f.pos).addScaledVector(f.right, seg.ramp.laneX * HALF_W).add(new THREE.Vector3(0, 0.04, 0));
          rMesh.rotation.y = yaw;
          this.worldGroup.add(rMesh);
        }

        // Destructible 3D Obstacles (cones, crates, barrels, barriers)
        if (seg.obstacles && seg.obstacles.length > 0) {
          for (const obs of seg.obstacles) {
            const oMesh = APEX.Models3D.buildObstacle3D(obs.type);
            const homePos = f.pos.clone().addScaledVector(f.right, obs.laneX * HALF_W);
            oMesh.position.copy(homePos);
            oMesh.rotation.y = yaw;
            oMesh.userData = { obs, homePos, homeYaw: yaw };
            this.worldGroup.add(oMesh);
            this.obstacleMeshes.set(obs.id, oMesh);
          }
        }

        // Secret Shortcut Gates
        if (seg.shortcutGate) {
          const gMesh = APEX.Models3D.buildShortcutGate3D();
          gMesh.position.copy(f.pos).addScaledVector(f.right, seg.shortcutGate.laneX * HALF_W);
          gMesh.rotation.y = yaw;
          this.worldGroup.add(gMesh);
        }

        // Forza-style Speed Trap Laser Pylons
        if (seg.speedTrap) {
          const trapGrp = new THREE.Group();
          const postGeo = new THREE.BoxGeometry(0.45, 5.2, 0.45);
          const postMat = new THREE.MeshStandardMaterial({ color: 0x1a1e28, metalness: 0.7, roughness: 0.3 });
          const camMat = new THREE.MeshBasicMaterial({ color: 0xd4af37 });
          const beamMat = new THREE.MeshBasicMaterial({ color: 0xe10600, transparent: true, opacity: 0.75 });
          [-HALF_W - 0.6, HALF_W + 0.6].forEach(px => {
            const post = new THREE.Mesh(postGeo, postMat);
            post.position.set(px, 2.6, 0);
            const cam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), camMat);
            cam.position.set(px, 5.2, 0);
            trapGrp.add(post, cam);
          });
          const beam = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 1.2, 0.18, 0.18), beamMat);
          beam.position.set(0, 5.2, 0);
          trapGrp.add(beam);
          trapGrp.position.copy(f.pos);
          trapGrp.rotation.y = yaw;
          this.worldGroup.add(trapGrp);
        }

        // Ice / Rock / Neon Tunnels
        if (seg.isTunnel) {
          const tMesh = APEX.Models3D.buildTunnelArch3D(meta);
          tMesh.position.copy(f.pos);
          tMesh.rotation.y = yaw;
          this.worldGroup.add(tMesh);
        }

        // Roadside Biome Props, Balloons & Gantries (seated firmly on shoulder embankment!)
        for (const sp of seg.sprites) {
          if (sp.type === 'balloon') {
            const bMesh = APEX.Models3D.buildBalloon3D(sp.hue);
            bMesh.position.copy(f.pos).addScaledVector(f.right, sp.offset * HALF_W);
            bMesh.userData = { baseY: bMesh.position.y };
            this.worldGroup.add(bMesh);
            this.balloonMeshes.push(bMesh);
            continue;
          }
          if (sp.type !== 'gantry' && sp.type !== 'neonarch' && sp.type !== 'chevron' && i % 2 === 1) continue;
          const mesh = APEX.Models3D.buildProp3D(sp, meta, matCache);
          const isArch = sp.type === 'gantry' || sp.type === 'neonarch';
          const lat = isArch ? 0 : Math.sign(sp.offset) * Math.min(HALF_W + 17, Math.max(HALF_W + 3.2, Math.abs(sp.offset) * (HALF_W + 2.4)));
          // Match shoulder slope cleanly so nothing ever floats
          const slopeT = isArch ? 0 : Math.max(0, (Math.abs(lat) - (HALF_W + CURB_W)) / 24);
          const groundDrop = isArch ? 0 : -(slopeT * 3.1 + 0.12);
          mesh.position.copy(f.pos).addScaledVector(f.right, lat).add(new THREE.Vector3(0, groundDrop, 0));
          mesh.rotation.y = yaw;
          this.worldGroup.add(mesh);
        }
      }
    }

    launchObstacle(id, speedRatio) {
      const m = this.obstacleMeshes.get(id);
      if (!m) return;
      this.flyingObstacles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 14,
        vy: 8 + speedRatio * 12,
        vz: (Math.random() - 0.5) * 14,
        rx: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life: 1.0,
      });
    }

    _makeCheckeredStrip() {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 64;
      const ctx = c.getContext('2d');
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 16; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#11151f';
          ctx.fillRect(x * 32, y * 32, 32, 32);
        }
      }
      return new THREE.CanvasTexture(c);
    }

    _buildRibbon(frames, xL, xR, yOff, mat, vScale) {
      const N = frames.length;
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let i = 0; i <= N; i++) {
        const f = frames[i % N];
        const pL = f.pos.clone().addScaledVector(f.right, xL);
        const pR = f.pos.clone().addScaledVector(f.right, xR);
        positions.push(pL.x, pL.y + yOff, pL.z, pR.x, pR.y + yOff, pR.z);
        uvs.push(0, i * vScale, 1, i * vScale);
        if (i < N) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          indices.push(a, b, c, b, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      return mesh;
    }

    _buildWallRibbon(frames, xOff, height, mat) {
      const N = frames.length;
      const positions = [];
      const indices = [];
      for (let i = 0; i <= N; i++) {
        const f = frames[i % N];
        const base = f.pos.clone().addScaledVector(f.right, xOff);
        positions.push(base.x, base.y + 0.05, base.z, base.x, base.y + height, base.z);
        if (i < N) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          indices.push(a, c, b, b, c, d, a, b, c, b, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return new THREE.Mesh(geo, mat);
    }

    _buildEmbankment(frames, innerX, outerX, innerYOff, outerYOff, mat) {
      const N = frames.length;
      const positions = [];
      const indices = [];
      for (let i = 0; i <= N; i++) {
        const f = frames[i % N];
        const pIn = f.pos.clone().addScaledVector(f.right, innerX);
        const pOut = f.pos.clone().addScaledVector(f.right, outerX);
        const outY = Math.min(-1.85, f.pos.y + outerYOff);
        positions.push(pIn.x, pIn.y + innerYOff, pIn.z, pOut.x, outY, pOut.z);
        if (i < N) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          indices.push(a, b, c, b, d, c, a, c, b, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      return mesh;
    }

    _sampleFrame(trackZ) {
      const N = this.frames.length;
      const raw = ((trackZ / SEGMENT_LENGTH) % N + N) % N;
      const i0 = Math.floor(raw) % N;
      const i1 = (i0 + 1) % N;
      const t = raw - Math.floor(raw);
      const f0 = this.frames[i0];
      const f1 = this.frames[i1];
      return {
        pos: f0.pos.clone().lerp(f1.pos, t),
        forward: f0.forward.clone().lerp(f1.forward, t).normalize(),
        right: f0.right.clone().lerp(f1.right, t).normalize(),
      };
    }

    _ensurePlayerMesh(state) {
      const key = `${state.car.id}|${state.style.paint}|${state.style.stripe}|${state.style.spoiler}|${state.style.glow}`;
      if (this.playerMesh && this.playerKey === key) return;
      if (this.playerMesh) this.scene.remove(this.playerMesh);
      this.playerKey = key;
      this.playerMesh = APEX.Models3D.buildCar3D({
        style: state.car.style,
        paint: state.style.paint,
        stripe: state.style.stripe,
        spoiler: state.style.spoiler,
        glow: state.style.glow,
        withHeadlightCones: true,
      });
      this.scene.add(this.playerMesh);
    }

    render(state) {
      if (this.currentTrackRef !== state.track) {
        this.currentTrackRef = state.track;
        this._buildTrackWorld(state.track);
      }
      this._ensurePlayerMesh(state);

      const meta = state.track.meta;
      const weather = state.weather;
      const t = state.time;

      // Animate scrolling boost pad chevrons
      if (this.boostTex) {
        this.boostTex.offset.y = -t * 2.2;
      }

      // Dynamic Fog / Storm Lightning
      if (this.scene.fog) {
        this.scene.fog.density = 0.00062 + (weather.fog || 4.5) * 0.00014;
      }
      if (state.lightningFlash > 0.15) {
        this.hemi.intensity = 2.8;
        this.renderer.toneMappingExposure = 1.65;
      } else {
        this.hemi.intensity = meta.isNight ? 0.65 : 0.92;
        this.renderer.toneMappingExposure = 1.15;
      }

      // Update Player 3D Car Transform (low realistic 70%-reduced jump height!)
      const pf = this._sampleFrame(state.position);
      const pYaw = Math.atan2(-pf.forward.x, -pf.forward.z);
      const pWorld = pf.pos.clone()
        .addScaledVector(pf.right, state.playerX * HALF_W)
        .add(new THREE.Vector3(0, state.airY * 1.65, 0));

      this.playerMesh.position.copy(pWorld);
      this.playerMesh.rotation.order = 'YXZ';
      this.playerMesh.rotation.y = pYaw - state.playerDriftAngle * 0.42 - state.playerSteer * 0.08 + (state.spinAngle || 0);
      this.playerMesh.rotation.z = -state.playerSteer * 0.06 - state.playerDriftAngle * 0.07 + (state.rollAngle || 0);
      this.playerMesh.rotation.x = state.airY > 0.05 ? 0.12 : state.nitroActive ? 0.035 : 0;

      // Spin 4 wheels & turn front wheels
      this.wheelSpin -= state.speedRatio * 0.55;
      const pUD = this.playerMesh.userData;
      pUD.wheels.forEach(w => (w.rotation.x = this.wheelSpin));
      pUD.frontWheelPivots.forEach(pv => (pv.rotation.y = -state.playerSteer * 0.42));

      // Brake lights, Nitro flame cones & Headlight cones
      pUD.brakeMats.forEach(m => m.color.setHex(state.braking ? 0xff4058 : 0xb3142c));
      if (pUD.headlightGroup) {
        pUD.headlightGroup.visible = meta.isNight || weather.nightShift >= 0.25;
      }
      pUD.flameMeshes.forEach(fm => {
        const showFlame = state.nitroActive || state.backfireTimer > 0;
        fm.visible = showFlame;
        if (showFlame) {
          const flick = 0.85 + Math.sin(t * 55) * 0.3;
          if (state.nitroActive) {
            fm.scale.set(1, flick * (state.shockwaveTimer > 0 ? 1.55 : 1), 1);
            pUD.flameMat.color.setHex(state.shockwaveTimer > 0 ? 0xff5cf4 : state.perfectNitroTimer > 0 ? 0x38bdf8 : 0x00e5ff);
          } else {
            fm.scale.set(0.75, flick * 0.65, 0.75);
            pUD.flameMat.color.setHex(0xff6a00);
          }
        }
      });

      // Dynamic car light glow
      this.carLight.position.copy(pWorld).add(new THREE.Vector3(0, 2.2, 0));
      if (state.nitroActive) {
        this.carLight.color.setHex(state.shockwaveTimer > 0 ? 0xff5cf4 : 0x00e5ff);
        this.carLight.intensity = 2.6;
      } else if (state.style.glow && state.style.glow !== 'none') {
        this.carLight.color.set(state.style.glow);
        this.carLight.intensity = meta.isNight ? 1.8 : 0.7;
      } else {
        this.carLight.intensity = 0;
      }

      // Shadow camera follows player car for crisp real-time shadows
      this.sunLight.position.copy(pWorld).add(new THREE.Vector3(-42, 68, 34));
      this.sunLight.target.position.copy(pWorld);

      // Drift sparks in real 3D space
      if (state.driftSparkTier > 0 && Math.random() < 0.75) {
        this._spawnSpark(state.driftSparkTier);
      }

      // Update AI Rivals
      const activeRivalIds = new Set();
      for (const r of state.rivals) {
        if (r.eliminated) continue;
        activeRivalIds.add(r.id);
        let mesh = this.rivalMeshes.get(r.id);
        if (!mesh) {
          mesh = r.isPolice
            ? APEX.Models3D.buildPoliceCar3D()
            : APEX.Models3D.buildCar3D({
                style: r.style || 'coupe',
                paint: r.color,
                stripe: 'center',
                spoiler: 'gt',
                glow: meta.isNight ? r.color : 'none',
              });
          this.scene.add(mesh);
          this.rivalMeshes.set(r.id, mesh);
        }
        if (r.isPolice && mesh.userData.sirenRed && mesh.userData.sirenBlue) {
          const flash = Math.floor(t * 10) % 2 === 0;
          mesh.userData.sirenRed.color.setHex(flash ? 0xff1e38 : 0x33050a);
          mesh.userData.sirenBlue.color.setHex(flash ? 0x051833 : 0x00b8ff);
        }
        const rf = this._sampleFrame(r.z);
        mesh.position.copy(rf.pos).addScaledVector(rf.right, r.offset * HALF_W);
        mesh.rotation.y = Math.atan2(-rf.forward.x, -rf.forward.z);
        mesh.userData.wheels.forEach(w => (w.rotation.x = this.wheelSpin * 0.95));
        mesh.userData.brakeMats.forEach(m => m.color.setHex(r.braking ? 0xff4058 : 0xb3142c));
        mesh.userData.flameMeshes.forEach(fm => (fm.visible = !!r.nitro));
      }
      this.rivalMeshes.forEach((mesh, id) => {
        if (!activeRivalIds.has(id)) { this.scene.remove(mesh); this.rivalMeshes.delete(id); }
      });

      // Update Traffic Vehicles
      const activeTrafficIds = new Set();
      for (const tr of state.traffic) {
        activeTrafficIds.add(tr.id);
        let mesh = this.trafficMeshes.get(tr.id);
        if (!mesh) {
          mesh = APEX.Models3D.buildCar3D({
            trafficType: tr.trafficType,
            paint: tr.color,
          });
          this.scene.add(mesh);
          this.trafficMeshes.set(tr.id, mesh);
        }
        const tf = this._sampleFrame(tr.z);
        mesh.position.copy(tf.pos).addScaledVector(tf.right, tr.offset * HALF_W);
        mesh.rotation.y = Math.atan2(-tf.forward.x, -tf.forward.z);
        mesh.userData.wheels.forEach(w => (w.rotation.x = this.wheelSpin * 0.45));
      }
      this.trafficMeshes.forEach((mesh, id) => {
        if (!activeTrafficIds.has(id)) { this.scene.remove(mesh); this.trafficMeshes.delete(id); }
      });

      // Update Translucent 3D Ghost Car
      if (state.ghostPoint) {
        if (!this.ghostMesh) {
          this.ghostMesh = APEX.Models3D.buildCar3D({ style: state.car.style, isGhost: true });
          this.scene.add(this.ghostMesh);
        }
        this.ghostMesh.visible = true;
        const gf = this._sampleFrame(state.ghostPoint.z);
        this.ghostMesh.position.copy(gf.pos).addScaledVector(gf.right, state.ghostPoint.x * HALF_W);
        this.ghostMesh.rotation.y = Math.atan2(-gf.forward.x, -gf.forward.z);
      } else if (this.ghostMesh) {
        this.ghostMesh.visible = false;
      }

      // Spin 3D Credit Coins & Nitro Bottles
      for (const coin of this.coinMeshes) {
        coin.visible = !coin.userData.seg.coin.taken;
        if (coin.visible) {
          coin.rotation.y = t * 3.5;
          coin.position.y = coin.userData.baseY + Math.sin(t * 4.5 + coin.position.x) * 0.35;
        }
      }
      for (const bot of this.bottleMeshes) {
        bot.visible = !bot.userData.seg.nitroBottle.taken;
        if (bot.visible) {
          bot.rotation.y = t * 2.8;
          bot.position.y = bot.userData.baseY + Math.sin(t * 4.0 + bot.position.z) * 0.25;
        }
      }
      for (const bal of this.balloonMeshes) {
        bal.position.y = bal.userData.baseY + Math.sin(t * 0.6 + bal.position.x) * 3.2;
      }

      // Update Smashed Flying Obstacles & Reset on New Lap
      this.obstacleMeshes.forEach(m => {
        if (!m.userData.obs.destroyed && !m.visible) {
          m.visible = true;
          m.position.copy(m.userData.homePos);
          m.rotation.set(0, m.userData.homeYaw, 0);
        }
      });
      for (let i = this.flyingObstacles.length - 1; i >= 0; i--) {
        const fo = this.flyingObstacles[i];
        fo.life -= 0.03;
        fo.mesh.position.x += fo.vx * 0.04;
        fo.mesh.position.y += fo.vy * 0.04;
        fo.mesh.position.z += fo.vz * 0.04;
        fo.vy -= 0.55;
        fo.mesh.rotation.x += fo.rx * 0.05;
        fo.mesh.rotation.z += fo.rz * 0.05;
        if (fo.life <= 0) {
          fo.mesh.visible = false;
          this.flyingObstacles.splice(i, 1);
        }
      }

      // Update 3D Smoke, Sparks & Shockwave Rings (shared materials/geometries stay pooled)
      for (let i = this.smoke.length - 1; i >= 0; i--) {
        const p = this.smoke[i];
        p.life -= 0.04;
        p.mesh.position.y += p.vy * 0.025;
        if (p.life > 0.35) p.mesh.scale.addScalar(0.055);
        else p.mesh.scale.multiplyScalar(0.86);
        if (p.life <= 0) {
          this.scene.remove(p.mesh);
          this.smoke.splice(i, 1);
        }
      }
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.life -= 0.07;
        s.mesh.position.x += s.vx * 0.02;
        s.mesh.position.y += s.vy * 0.02;
        s.mesh.position.z += s.vz * 0.02;
        s.vy -= 0.35;
        if (s.life <= 0) {
          this.scene.remove(s.mesh);
          this.sparks.splice(i, 1);
        }
      }
      for (let i = this.shockRings.length - 1; i >= 0; i--) {
        const r = this.shockRings[i];
        r.life -= 0.032;
        r.mesh.scale.addScalar(0.85);
        r.mesh.material.opacity = Math.max(0, r.life);
        if (r.life <= 0) {
          this.scene.remove(r.mesh);
          r.mesh.material.dispose();
          this.shockRings.splice(i, 1);
        }
      }

      // Update 3D Rain / Snow Particles centered around camera
      const showRain = weather.rain > 0;
      const showSnow = !showRain && weather.snow > 0;
      this.rainPoints.visible = showRain;
      this.snowPoints.visible = showSnow;
      if (showRain || showSnow) {
        const pts = showRain ? this.rainPoints : this.snowPoints;
        pts.position.set(pWorld.x, pWorld.y - 4, pWorld.z);
        const attr = pts.geometry.attributes.position;
        const speedY = showRain ? 1.8 : 0.22;
        for (let i = 0; i < attr.count; i++) {
          let py = attr.getY(i) - speedY;
          if (py < 0) py = 38;
          attr.setY(i, py);
        }
        attr.needsUpdate = true;
      }

      // Keep Sky Dome & 360° Photo Mountain Backdrop centered around camera so there is never a black edge/seam!
      if (this.skyMesh) {
        this.skyMesh.position.set(pWorld.x, 0, pWorld.z);
      }
      if (this.photoBackdrop) {
        this.photoBackdrop.position.set(pWorld.x, 310, pWorld.z);
      }

      // Update Player 2 3D Car in Split-Screen
      if (state.isSplit && state.p2) {
        if (!this.p2Mesh) {
          this.p2Mesh = APEX.Models3D.buildCar3D({
            style: state.p2.car.style,
            paint: state.p2.style.paint,
            stripe: state.p2.style.stripe,
            spoiler: state.p2.style.spoiler,
            glow: state.p2.style.glow,
          });
          this.scene.add(this.p2Mesh);
        }
        this.p2Mesh.visible = true;
        const p2f = this._sampleFrame(state.p2.position);
        const p2World = p2f.pos.clone()
          .addScaledVector(p2f.right, state.p2.playerX * HALF_W)
          .add(new THREE.Vector3(0, state.p2.airY * 1.65, 0));
        this.p2Mesh.position.copy(p2World);
        this.p2Mesh.rotation.order = 'YXZ';
        this.p2Mesh.rotation.y = Math.atan2(-p2f.forward.x, -p2f.forward.z) - state.p2.playerDriftAngle * 0.42 - state.p2.playerSteer * 0.08;
        this.p2Mesh.rotation.z = -state.p2.playerSteer * 0.06 - state.p2.playerDriftAngle * 0.07 + (state.p2.rollAngle || 0);
        this.p2Mesh.userData.wheels.forEach(w => (w.rotation.x -= state.p2.speedRatio * 0.55));
        this.p2Mesh.userData.flameMeshes.forEach(fm => (fm.visible = state.p2.nitroActive));
        this._p2Frame = { p2f, p2World };
      } else if (this.p2Mesh) {
        this.p2Mesh.visible = false;
      }

      // Dynamic 3D Camera: Pre-Race Countdown Orbit + 4 Asphalt Angles!
      const camMode = state.cameraMode || 0;
      const shakeVec = state.shake > 0 ? new THREE.Vector3((Math.random() - 0.5) * state.shake * 0.8, (Math.random() - 0.5) * state.shake * 0.6, 0) : new THREE.Vector3();

      // Expand FOV smoothly on Nitro for realistic speed sensation
      const targetFov = (camMode === 2 ? 70 : camMode === 3 ? 68 : 58) + (state.nitroActive ? 10 : 0) + state.speedRatio * 6;
      this.camera.fov += (targetFov - this.camera.fov) * 0.14;
      this.camera.updateProjectionMatrix();

      if (state.isReplay) {
        // Cinematic TV-Broadcast / Trackside Orbit Replay Camera!
        this.playerMesh.visible = true;
        const rAng = t * 0.65;
        const desiredPos = pWorld.clone()
          .addScaledVector(pf.forward, Math.cos(rAng) * 9.5)
          .addScaledVector(pf.right, Math.sin(rAng) * 7.5)
          .add(new THREE.Vector3(0, 3.2 + Math.sin(t * 0.9) * 1.1, 0));
        this.camera.position.copy(desiredPos);
        this.camera.lookAt(pWorld.clone().add(new THREE.Vector3(0, 0.9, 0)));
      } else if (state.slowMoTimer > 0) {
        // Dramatic Slow-Motion Takedown Dutch-angle close-up!
        this.playerMesh.visible = true;
        const sPos = pWorld.clone()
          .addScaledVector(pf.forward, -6.2)
          .addScaledVector(pf.right, 3.2)
          .add(new THREE.Vector3(0, 2.2, 0));
        this.camera.position.copy(sPos);
        this.camera.lookAt(pWorld.clone().addScaledVector(pf.forward, 4));
        this.camera.rotation.z += 0.14;
      } else if (state.inRace && state.countdownRatio > 0.01) {
        // Asphalt-style Pre-Race Sweeping Hero Orbit Camera during 3-2-1 countdown!
        this.playerMesh.visible = true;
        const ang = state.countdownRatio * Math.PI * 0.85;
        const orbitDist = 6.2 + (1 - state.countdownRatio) * 1.6;
        const desiredPos = pWorld.clone()
          .addScaledVector(pf.forward, Math.sin(ang) * orbitDist - (1 - state.countdownRatio) * 4.0)
          .addScaledVector(pf.right, Math.cos(ang) * orbitDist)
          .add(new THREE.Vector3(0, 2.0 + (1 - state.countdownRatio) * 1.2, 0));
        this.camera.position.copy(desiredPos);
        this.camera.lookAt(pWorld.clone().add(new THREE.Vector3(0, 0.9, 0)));
      } else if (camMode === 2) {
        // Hood / Cockpit view inside 3D world!
        this.playerMesh.visible = true;
        const hoodPos = pWorld.clone()
          .addScaledVector(pf.forward, 0.35)
          .add(new THREE.Vector3(0, 1.55, 0))
          .add(shakeVec);
        const lookAt = pWorld.clone().addScaledVector(pf.forward, 42).add(new THREE.Vector3(0, 1.2, 0));
        this.camera.position.copy(hoodPos);
        this.camera.lookAt(lookAt);
      } else if (camMode === 3) {
        // Low Road-Hugging Bumper Cam
        this.playerMesh.visible = false;
        const bPos = pWorld.clone()
          .addScaledVector(pf.forward, 2.2)
          .add(new THREE.Vector3(0, 1.05, 0))
          .add(shakeVec);
        const lookAt = pWorld.clone().addScaledVector(pf.forward, 48).add(new THREE.Vector3(0, 1.0, 0));
        this.camera.position.copy(bPos);
        this.camera.lookAt(lookAt);
      } else {
        // Asphalt Action Camera (swings smoothly to show side profile on drifts!) / High Chase
        this.playerMesh.visible = true;
        const dist = camMode === 1 ? 11.2 : (7.6 + (state.nitroActive ? 1.1 : 0));
        const height = camMode === 1 ? 6.0 : 3.05;
        const targetLat = camMode === 0 ? -state.playerDriftAngle * 2.35 : -state.playerDriftAngle * 1.2;
        this._camLat = (this._camLat || 0) + ((targetLat - (this._camLat || 0)) * 0.22);
        const desiredPos = pWorld.clone()
          .addScaledVector(pf.forward, -dist)
          .addScaledVector(pf.right, this._camLat)
          .add(new THREE.Vector3(0, height, 0))
          .add(shakeVec);
        const desiredLook = pWorld.clone()
          .addScaledVector(pf.forward, 16)
          .add(new THREE.Vector3(0, 1.30, 0));

        this.camera.position.copy(desiredPos);
        this.camera.lookAt(desiredLook);
        this.camera.rotation.z += state.playerDriftAngle * 0.04;
      }

      if (state.isSplit && state.p2 && this._p2Frame) {
        const halfW = Math.floor(this.width / 2);
        this.camera.aspect = halfW / this.height;
        this.camera.updateProjectionMatrix();
        this.camera2.aspect = (this.width - halfW) / this.height;
        this.camera2.fov = 58 + (state.p2.nitroActive ? 10 : 0) + state.p2.speedRatio * 6;
        this.camera2.updateProjectionMatrix();

        const { p2f, p2World } = this._p2Frame;
        const p2CamPos = p2World.clone()
          .addScaledVector(p2f.forward, -(7.6 + (state.p2.nitroActive ? 1.1 : 0)))
          .addScaledVector(p2f.right, -state.p2.playerDriftAngle * 1.8)
          .add(new THREE.Vector3(0, 3.05, 0));
        this.camera2.position.copy(p2CamPos);
        this.camera2.lookAt(p2World.clone().addScaledVector(p2f.forward, 16).add(new THREE.Vector3(0, 1.3, 0)));

        this.renderer.setScissorTest(true);
        // Left Viewport: P1
        this.renderer.setViewport(0, 0, halfW, this.height);
        this.renderer.setScissor(0, 0, halfW, this.height);
        this.renderer.render(this.scene, this.camera);
        // Right Viewport: P2
        this.renderer.setViewport(halfW, 0, this.width - halfW, this.height);
        this.renderer.setScissor(halfW, 0, this.width - halfW, this.height);
        this.renderer.render(this.scene, this.camera2);
        this.renderer.setScissorTest(false);
      } else {
        if (Math.abs(this.camera.aspect - this.width / this.height) > 0.01) {
          this.camera.aspect = this.width / this.height;
          this.camera.updateProjectionMatrix();
        }
        this.renderer.setScissorTest(false);
        this.renderer.setViewport(0, 0, this.width, this.height);
        this.renderer.render(this.scene, this.camera);
      }

      // Keep crisp 2D Overhead Minimap updated
      if (this.mctx && state.inRace) {
        this._drawMinimap(state);
      }
    }

    _drawMinimap(state) {
      const mctx = this.mctx;
      const mw = this.miniCanvas.width;
      const mh = this.miniCanvas.height;
      if (this.frames.length === 0) return;

      // Pre-render static track outline once per track instead of scanning & stroking every frame
      if (!this._miniCache || this._miniCache.framesRef !== this.frames || this._miniCache.w !== mw || this._miniCache.h !== mh) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const f of this.frames) {
          if (f.pos.x < minX) minX = f.pos.x;
          if (f.pos.x > maxX) maxX = f.pos.x;
          if (f.pos.z < minZ) minZ = f.pos.z;
          if (f.pos.z > maxZ) maxZ = f.pos.z;
        }
        const pad = 16;
        const spanX = Math.max(1, maxX - minX);
        const spanZ = Math.max(1, maxZ - minZ);
        const scale = Math.min((mw - pad * 2) / spanX, (mh - pad * 2) / spanZ);
        const ox = (mw - spanX * scale) / 2 - minX * scale;
        const oy = (mh - spanZ * scale) / 2 - minZ * scale;

        const bg = document.createElement('canvas');
        bg.width = mw;
        bg.height = mh;
        const bctx = bg.getContext('2d');
        bctx.lineWidth = 6;
        bctx.strokeStyle = 'rgba(255,255,255,0.24)';
        bctx.lineJoin = 'round';
        bctx.beginPath();
        for (let i = 0; i < this.frames.length; i += 3) {
          const p = this.frames[i].pos;
          const x = p.x * scale + ox;
          const y = p.z * scale + oy;
          if (i === 0) bctx.moveTo(x, y);
          else bctx.lineTo(x, y);
        }
        bctx.closePath();
        bctx.stroke();

        const stIdx = ((2 % this.frames.length) + this.frames.length) % this.frames.length;
        const stP = this.frames[stIdx].pos;
        bctx.fillStyle = '#fff';
        bctx.fillRect(stP.x * scale + ox - 3, stP.z * scale + oy - 3, 6, 6);

        this._miniCache = { framesRef: this.frames, w: mw, h: mh, scale, ox, oy, bg };
      }

      const { scale, ox, oy, bg } = this._miniCache;
      mctx.clearRect(0, 0, mw, mh);
      mctx.drawImage(bg, 0, 0);

      const mapZ = trackZ => {
        const idx = ((Math.floor(trackZ / SEGMENT_LENGTH) % this.frames.length) + this.frames.length) % this.frames.length;
        const p = this.frames[idx].pos;
        return { x: p.x * scale + ox, y: p.z * scale + oy };
      };

      // AI Rivals
      for (const r of state.rivals) {
        if (r.eliminated) continue;
        const rp = mapZ(r.z);
        mctx.fillStyle = r.color;
        mctx.beginPath();
        mctx.arc(rp.x, rp.y, 3.3, 0, Math.PI * 2);
        mctx.fill();
      }

      // Ghost dot
      if (state.ghostPoint) {
        const gp = mapZ(state.ghostPoint.z);
        mctx.fillStyle = '#74f0ff';
        mctx.beginPath();
        mctx.arc(gp.x, gp.y, 3.6, 0, Math.PI * 2);
        mctx.fill();
      }

      // Player dot
      const pp = mapZ(state.position);
      mctx.fillStyle = '#e10600';
      mctx.strokeStyle = '#ffffff';
      mctx.lineWidth = 1.6;
      mctx.beginPath();
      mctx.arc(pp.x, pp.y, 5, 0, Math.PI * 2);
      mctx.fill();
      mctx.stroke();
    }
  }

  APEX.Renderer3D = Renderer3D;
})();
