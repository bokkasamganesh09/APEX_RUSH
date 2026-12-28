/* ============================================================================
   APEX RUSH 3D — Showroom-Grade Sculpted Luxury Supercars & Biome Props
   ExtrudeGeometry aerodynamic silhouettes, MeshPhysicalMaterial clearcoat,
   procedural studio PMREM reflections, glass engine bay V8/V12/W16, forged
   multi-spoke wheels with painted brake calipers, LED signature lights
   ============================================================================ */

(function () {
  const M = {};

  // ---------- Procedural Studio Reflection Environment Map ----------
  // Makes metallic clearcoat paint genuinely reflect bright studio/sky bands!
  function createStudioEnvMap(renderer) {
    if (!renderer || !THREE.PMREMGenerator) return null;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x162036);

    // Bright overhead softbox light strips (create luxury car paint sheen!)
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const warmMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });
    const coolMat = new THREE.MeshBasicMaterial({ color: 0x7be8ff });
    const pinkMat = new THREE.MeshBasicMaterial({ color: 0xff6da3 });

    const top1 = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 5), stripMat);
    top1.position.set(0, 12, -3);
    envScene.add(top1);

    const top2 = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 3), warmMat);
    top2.position.set(0, 11, 7);
    envScene.add(top2);

    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 22), coolMat);
    sideL.position.set(-14, 4, 0);
    envScene.add(sideL);

    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6, 22), pinkMat);
    sideR.position.set(14, 4, 0);
    envScene.add(sideR);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: 0x202a42 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3;
    envScene.add(floor);

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  }

  // ---------- Procedural Canvas Textures ----------
  function makeAsphaltTexture(meta) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 1024;
    const ctx = c.getContext('2d');
    const isNight = meta.isNight;

    // Deep realistic weathered charcoal tarmac
    ctx.fillStyle = isNight ? '#151821' : '#242933';
    ctx.fillRect(0, 0, 1024, 1024);

    // Rich aggregate stone speckle grain
    for (let i = 0; i < 24000; i++) {
      const shade = Math.random();
      ctx.fillStyle = shade < 0.45 ? 'rgba(255,255,255,0.055)' : shade < 0.85 ? 'rgba(0,0,0,0.14)' : 'rgba(130,145,170,0.05)';
      ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + (Math.random() > 0.7 ? 1 : 0), 2);
    }

    // Subtle longitudinal tar seams & worn dark tire-track grooves in all 3 lanes
    ctx.fillStyle = 'rgba(8,10,14,0.28)';
    [165, 255, 455, 565, 765, 855].forEach(lx => ctx.fillRect(lx, 0, 34, 1024));
    ctx.fillStyle = 'rgba(5,7,10,0.35)';
    ctx.fillRect(509, 0, 6, 1024); // center paving seam

    // Subtle hairline surface cracks
    ctx.strokeStyle = 'rgba(8,10,14,0.35)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 10; k++) {
      let cx = Math.random() * 1024;
      let cy = Math.random() * 1024;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (Math.random() - 0.5) * 45;
        cy += 18 + Math.random() * 35;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Crisp weathered white shoulder edge lines
    ctx.fillStyle = isNight ? 'rgba(225,240,255,0.85)' : 'rgba(242,245,250,0.88)';
    ctx.fillRect(28, 0, 14, 1024);
    ctx.fillRect(982, 0, 14, 1024);

    // Realistic dashed lane markings + reflective road studs
    for (let y = 0; y < 1024; y += 256) {
      ctx.fillStyle = isNight ? meta.palette.lane : 'rgba(245,245,245,0.86)';
      ctx.fillRect(344, y + 32, 16, 132);
      ctx.fillRect(664, y + 32, 16, 132);
      // Reflective cat's-eye road studs
      ctx.fillStyle = '#ffcb47';
      ctx.fillRect(347, y + 205, 10, 12);
      ctx.fillRect(667, y + 205, 10, 12);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  function makeAsphaltBumpMap() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 14000; i++) {
      const v = Math.random() < 0.5 ? '#a8a8a8' : '#585858';
      ctx.fillStyle = v;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeCurbTexture(meta) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    // Realistic weathered concrete + racing red/white FIA-style rumble curb
    ctx.fillStyle = meta.isNight ? meta.palette.rumbleDark : '#c63232';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = meta.isNight ? meta.palette.rumbleLight : '#d8dde6';
    ctx.fillRect(0, 128, 128, 128);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(Math.random() * 128, Math.random() * 256, 3, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  function makeGroundTexture(meta) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    const isNight = meta.isNight;
    const biome = meta.biome;

    if (biome === 'city') {
      ctx.fillStyle = '#101524';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(0,229,255,0.12)'; ctx.lineWidth = 2;
      for (let i = 0; i <= 512; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
      }
    } else {
      // Natural organic terrain (no artificial stripes!)
      const base = biome === 'desert' ? '#9e5c38' : isNight ? '#15241c' : '#2f5c39';
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 6500; i++) {
        const px = Math.random() * 512;
        const py = Math.random() * 512;
        const r = 3 + Math.random() * 14;
        ctx.fillStyle = Math.random() < 0.5
          ? (biome === 'desert' ? 'rgba(195,125,75,0.12)' : biome === 'alpine' ? 'rgba(240,248,255,0.15)' : 'rgba(65,115,62,0.14)')
          : 'rgba(15,25,18,0.11)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(38, 38);
    return tex;
  }

  // Procedural Realistic Cloud & Sky Texture
  function makeRealisticSkyTexture(meta) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    const ctx = c.getContext('2d');
    const isNight = meta.isNight;
    const biome = meta.biome;

    // Realistic atmospheric sky gradient mapped to the equirectangular upper-horizon band (y=0..280)
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    if (isNight) {
      g.addColorStop(0.0, '#040814');
      g.addColorStop(0.35, '#0a1633');
      g.addColorStop(0.54, '#1b3161');
      g.addColorStop(1.0, '#223661');
    } else if (biome === 'desert') {
      g.addColorStop(0.0, '#3e3369');
      g.addColorStop(0.30, '#bf5a3e');
      g.addColorStop(0.52, '#f2a66d');
      g.addColorStop(1.0, '#f7c78e');
    } else {
      // Crisp, vivid daytime blue sky right in the camera's visible band (y=120..265)!
      g.addColorStop(0.0, '#0e4594');
      g.addColorStop(0.30, '#1e6ec7');
      g.addColorStop(0.47, '#58a6e8');
      g.addColorStop(0.55, '#cfe4f5');
      g.addColorStop(1.0, '#cfe4f5');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);

    // Layered soft volumetric white clouds placed right in the visible horizon-to-mid sky band (y=145..255)
    const cloudCount = isNight ? 24 : 52;
    for (let i = 0; i < cloudCount; i++) {
      const cx = Math.random() * 1024;
      const cy = 148 + Math.random() * 102;
      const puffs = 5 + Math.floor(Math.random() * 7);
      for (let p = 0; p < puffs; p++) {
        const px = (cx + (p - puffs / 2) * (18 + Math.random() * 14) + 1024) % 1024;
        const py = cy + (Math.random() - 0.5) * 14;
        const rad = 18 + Math.random() * 34;
        const cg = ctx.createRadialGradient(px, py - rad * 0.15, rad * 0.1, px, py, rad);
        if (isNight) {
          cg.addColorStop(0, 'rgba(65, 85, 130, 0.30)');
          cg.addColorStop(1, 'rgba(20, 30, 55, 0)');
        } else if (biome === 'desert') {
          cg.addColorStop(0, 'rgba(255, 224, 192, 0.48)');
          cg.addColorStop(1, 'rgba(255, 190, 150, 0)');
        } else {
          cg.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
          cg.addColorStop(0.55, 'rgba(242, 249, 255, 0.32)');
          cg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        }
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(px, py, rad * 1.55, rad * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  function makeCarbonTexture() {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#151922'; ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#252c3b';
    ctx.fillRect(0, 0, 16, 16); ctx.fillRect(16, 16, 16, 16);
    ctx.fillStyle = '#1b202b';
    ctx.fillRect(8, 0, 8, 16); ctx.fillRect(0, 16, 8, 16);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
  }

  let sharedCarbonTex = null;
  function getCarbonMat() {
    if (!sharedCarbonTex) sharedCarbonTex = makeCarbonTexture();
    return new THREE.MeshStandardMaterial({ map: sharedCarbonTex, metalness: 0.45, roughness: 0.35 });
  }

  // Photorealistic Palm Frond Alpha-Tested Texture (individual feathered leaflets!)
  function makePalmFrondTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 512);

    // Central stem rib
    ctx.strokeStyle = '#5a7a2c';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(128, 505);
    ctx.quadraticCurveTo(128, 250, 128, 12);
    ctx.stroke();

    // 32 pairs of tapered feathery leaflets with natural color variation
    for (let i = 0; i < 32; i++) {
      const t = i / 31;
      const y = 490 - t * 465;
      const len = Math.sin(Math.pow(t, 0.7) * Math.PI) * 115 + 14;
      [-1, 1].forEach(side => {
        ctx.fillStyle = i % 3 === 0 ? '#2b6e28' : i % 2 === 0 ? '#3a8431' : '#1f5420';
        ctx.beginPath();
        ctx.moveTo(128, y);
        ctx.quadraticCurveTo(128 + side * len * 0.55, y - 16, 128 + side * len, y - 34);
        ctx.quadraticCurveTo(128 + side * len * 0.5, y - 4, 128, y + 7);
        ctx.closePath();
        ctx.fill();
      });
    }
    return new THREE.CanvasTexture(c);
  }

  // Photorealistic Leaf Cluster Alpha-Tested Texture for Forest/Oak/Pine Trees
  function makeLeafClusterTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    const greens = ['#1f4f24', '#2c6b2d', '#3a7d34', '#183d1c', '#4a8f3d'];
    for (let i = 0; i < 160; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.pow(Math.random(), 0.55) * 102;
      const lx = 128 + Math.cos(ang) * dist;
      const ly = 128 + Math.sin(ang) * dist;
      const r = 8 + Math.random() * 14;
      ctx.fillStyle = greens[i % greens.length];
      ctx.beginPath();
      ctx.ellipse(lx, ly, r, r * 0.65, ang, 0, Math.PI * 2);
      ctx.fill();
    }
    return new THREE.CanvasTexture(c);
  }

  // Furrowed Tree Bark Texture
  function makeBarkTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#5c422c';
    ctx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? '#3d2a1a' : '#73563c';
      ctx.fillRect(Math.random() * 124, Math.random() * 256, 3 + Math.random() * 4, 14 + Math.random() * 26);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // Craggy Mountain Rock Strata & Detail Texture
  function makeMountainRockTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c8ccd4';
    ctx.fillRect(0, 0, 512, 512);
    // Horizontal rock strata + diagonal crevices
    for (let y = 0; y < 512; y += 6) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, y, 512, 3 + Math.random() * 4);
    }
    for (let i = 0; i < 6500; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.10)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 4);
    return tex;
  }

  function makeBuildingTexture(accentHex) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0d1224'; ctx.fillRect(0, 0, 128, 256);
    for (let y = 12; y < 248; y += 18) {
      for (let x = 10; x < 118; x += 20) {
        if (Math.random() < 0.62) {
          ctx.fillStyle = Math.random() < 0.25 ? '#ffe7a0' : accentHex;
          ctx.globalAlpha = 0.55 + Math.random() * 0.45;
          ctx.fillRect(x, y, 12, 9);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 3, 256); ctx.fillRect(125, 0, 3, 256);
    return new THREE.CanvasTexture(c);
  }

  function makeBannerTexture(text, bg, fg, accent) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accent; ctx.lineWidth = 10; ctx.strokeRect(5, 5, 502, 118);
    if (text === 'START') {
      for (let x = 0; x < 512; x += 16) {
        ctx.fillStyle = (x / 16) % 2 === 0 ? '#fff' : '#111';
        ctx.fillRect(x, 12, 16, 14); ctx.fillRect(x, 102, 16, 14);
      }
    }
    ctx.fillStyle = fg;
    ctx.font = text === 'START' ? 'italic 900 46px system-ui, sans-serif' : 'italic 900 54px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text === 'START' ? 'APEX START / FINISH' : text, 256, 65);
    return new THREE.CanvasTexture(c);
  }

  function makeChevronTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffcb47'; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#11151f'; ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(42, 18); ctx.lineTo(94, 64); ctx.lineTo(42, 110); ctx.stroke();
    return new THREE.CanvasTexture(c);
  }

  function makeBoostPadTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(0,229,255,0.22)'; ctx.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 64) {
      ctx.strokeStyle = y % 128 === 0 ? '#00f5ff' : '#ff3bd4';
      ctx.lineWidth = 14;
      ctx.beginPath(); ctx.moveTo(16, y + 48); ctx.lineTo(64, y + 14); ctx.lineTo(112, y + 48); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function makeSoftGlowTexture(hex = '#ffffff') {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, hex); g.addColorStop(0.35, hex); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  // ---------- Sculpted Side-Profile Builder (ExtrudeGeometry!) ----------
  function makeExtrudedSideBody(points, width, bevel, mat) {
    const shape = new THREE.Shape();
    points.forEach(([z, y], idx) => {
      if (idx === 0) shape.moveTo(z, y);
      else shape.lineTo(z, y);
    });
    shape.closePath();

    const depth = width - bevel * 2;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel * 0.65,
      bevelSegments: 4,
      curveSegments: 12,
    });
    // Center extrusion along Z, then rotate +90deg Y so shape X maps to car Z (front = -Z, rear = +Z)!
    geo.translate(0, 0, -depth / 2);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Detailed multi-spoke forged alloy wheel with painted brake caliper!
  function buildForgedWheel(radius, width, caliperColor, isGhost) {
    const pivot = new THREE.Group();
    const spinGroup = new THREE.Group();

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x14171f, roughness: 0.85, metalness: 0.08, transparent: isGhost, opacity: isGhost ? 0.35 : 1 });
    const alloyMat = new THREE.MeshStandardMaterial({ color: isGhost ? 0x00e5ff : 0xdde6f5, metalness: 0.94, roughness: 0.14, transparent: isGhost, opacity: isGhost ? 0.45 : 1 });
    const darkBarrelMat = new THREE.MeshStandardMaterial({ color: 0x1d2332, metalness: 0.7, roughness: 0.35 });

    // Tire tread cylinder
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = !isGhost;
    spinGroup.add(tire);

    // Sidewall rounded rim lip ring
    const lipGeo = new THREE.TorusGeometry(radius * 0.70, radius * 0.06, 8, 22);
    [-width * 0.48, width * 0.48].forEach(lx => {
      const lip = new THREE.Mesh(lipGeo, alloyMat);
      lip.rotation.y = Math.PI / 2;
      lip.position.x = lx;
      spinGroup.add(lip);
    });

    // Recessed inner barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, width * 0.92, 18), darkBarrelMat);
    barrel.rotation.z = Math.PI / 2;
    spinGroup.add(barrel);

    // 7 Forged Alloy Y-Spokes
    const spokeGeo = new THREE.BoxGeometry(width + 0.03, radius * 1.24, radius * 0.085);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.rotation.x = (s / 5) * Math.PI;
      spinGroup.add(spoke);
    }

    // Center-lock anodized racing hub nut
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width + 0.07, 12),
      new THREE.MeshStandardMaterial({ color: isGhost ? 0x00e5ff : caliperColor, metalness: 0.85, roughness: 0.2 })
    );
    hub.rotation.z = Math.PI / 2;
    spinGroup.add(hub);

    // Stationary Brembo-style brake caliper inside wheel!
    if (!isGhost) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, 0.06, 18),
        new THREE.MeshStandardMaterial({ color: 0x7a8599, metalness: 0.85, roughness: 0.3 })
      );
      disc.rotation.z = Math.PI / 2;
      pivot.add(disc);
      const caliper = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, radius * 0.34, radius * 0.24),
        new THREE.MeshStandardMaterial({ color: caliperColor, metalness: 0.5, roughness: 0.25 })
      );
      caliper.position.set(0, radius * 0.22, -radius * 0.30);
      pivot.add(caliper);
    }

    pivot.add(spinGroup);
    return { pivot, spinGroup };
  }

  // ---------- 3D Sculpted Luxury Supercar Builder ----------
  function buildCar3D(opts = {}) {
    const {
      style = 'coupe',       // 'coupe'=Ferrari, 'tuner'=Porsche, 'muscle'=Lambo, 'hyper'=Bugatti, 'formula'=McLaren
      paint = '#e01122',
      stripe = 'center',
      spoiler = 'gt',
      glow = 'none',
      isGhost = false,
      trafficType = null,
      withHeadlightCones = false,
    } = opts;

    // Use real photorealistic 3D Ferrari 458 Italia GLB model for supercars once loaded!
    if (!trafficType && realCarTemplate) {
      const realClone = buildRealCarClone(opts);
      if (realClone) return realClone;
    }

    const group = new THREE.Group();
    const wheels = [];
    const frontWheelPivots = [];
    const brakeMats = [];
    const flameMeshes = [];

    // Civilian Traffic Vehicles
    if (trafficType === 'truck' || trafficType === 'van') {
      const bodyMat = new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.35, roughness: 0.32, clearcoat: 0.6 });
      const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x101d32, metalness: 0.9, roughness: 0.08, clearcoat: 1.0 });
      const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2947 });
      brakeMats.push(tailMat);

      if (trafficType === 'truck') {
        const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.75, 7.2), new THREE.MeshStandardMaterial({ color: 0xe6edf8, roughness: 0.45 }));
        cargo.position.set(0, 2.05, 0.7); cargo.castShadow = true; group.add(cargo);
        const band = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.42, 7.22), bodyMat);
        band.position.set(0, 1.8, 0.7); group.add(band);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.15, 2.2), bodyMat);
        cab.position.set(0, 1.65, -3.7); cab.castShadow = true; group.add(cab);
        const wind = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 0.1), glassMat);
        wind.position.set(0, 2.15, -4.82); group.add(wind);
        [-0.95, 0.95].forEach(tx => {
          const tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.08), tailMat);
          tl.position.set(tx, 0.9, 4.32); group.add(tl);
        });
        [[-1.25, -3.4], [1.25, -3.4], [-1.25, 0.6], [1.25, 0.6], [-1.25, 2.8], [1.25, 2.8]].forEach(([wx, wz]) => {
          const w = buildForgedWheel(0.55, 0.36, '#ff2947', false);
          w.pivot.position.set(wx, 0.55, wz); group.add(w.pivot); wheels.push(w.spinGroup);
        });
      } else {
        const van = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.65, 4.8), bodyMat);
        van.position.set(0, 1.25, 0); van.castShadow = true; group.add(van);
        const gr = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.58, 0.08), glassMat);
        gr.position.set(0, 1.58, 2.41); group.add(gr);
        const gf = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.68, 0.08), glassMat);
        gf.position.set(0, 1.55, -2.41); group.add(gf);
        [-0.85, 0.85].forEach(tx => {
          const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.08), tailMat);
          tl.position.set(tx, 1.0, 2.42); group.add(tl);
        });
        [[-1.08, -1.5], [1.08, -1.5], [-1.08, 1.5], [1.08, 1.5]].forEach(([wx, wz]) => {
          const w = buildForgedWheel(0.42, 0.3, '#ffcb47', false);
          w.pivot.position.set(wx, 0.42, wz); group.add(w.pivot); wheels.push(w.spinGroup);
        });
      }
      group.userData = { wheels, frontWheelPivots, brakeMats, flameMeshes };
      return group;
    }

    // ---------- Luxury Supercar Materials (Clearcoat Glossy Paint!) ----------
    const paintColor = isGhost ? 0x00e5ff : paint;
    const bodyMat = isGhost
      ? new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.40 })
      : new THREE.MeshPhysicalMaterial({
          color: paintColor,
          metalness: 0.72,
          roughness: 0.16,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          envMapIntensity: 1.35,
        });

    const carbonMat = isGhost
      ? new THREE.MeshBasicMaterial({ color: 0x9befff, transparent: true, opacity: 0.3 })
      : getCarbonMat();

    const glassMat = isGhost
      ? new THREE.MeshBasicMaterial({ color: 0xc2f8ff, transparent: true, opacity: 0.3 })
      : new THREE.MeshPhysicalMaterial({
          color: 0x091324,
          metalness: 0.9,
          roughness: 0.06,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.88,
          envMapIntensity: 1.6,
        });

    const tailMat = new THREE.MeshBasicMaterial({ color: isGhost ? 0x00f5ff : 0xff1e38 });
    brakeMats.push(tailMat);

    // Signature Exotic Side Profiles (in car local [z, y] where +z = front nose, -z = rear tail before rotateY)
    // Wait: after rotateY(-Math.PI / 2): shape X (+x) maps to +Z (REAR) and -x maps to -Z (FRONT)!
    // Let's write every profile cleanly as [-front → +rear]!
    let lowerProfile, canopyProfile, bodyW = 2.08, bodyL = 4.65, wheelR = 0.40, wheelZ = 1.44;
    let caliperHex = '#ffcb47';
    let exhaustLayout = 'dual'; // 'dual' | 'quad' | 'center'

    if (style === 'coupe') {
      // FERRARI 488 / F8 TRIBUTO: low Italian wedge, sweeping nose, sloping rear deck
      bodyW = 2.12; bodyL = 4.68; caliperHex = '#ffcb47'; exhaustLayout = 'dual';
      lowerProfile = [
        [-2.34, 0.24], [-2.22, 0.56], [-1.52, 0.82], [-0.55, 0.92],
        [0.85, 0.96], [2.05, 0.94], [2.32, 0.82], [2.34, 0.34], [1.9, 0.24], [-1.9, 0.24],
      ];
      canopyProfile = [
        [-1.08, 0.86], [-0.42, 1.28], [0.42, 1.30], [1.18, 0.96],
      ];
    } else if (style === 'tuner') {
      // PORSCHE 911 GT3-RS: iconic curved fastback roofline & muscular hips
      bodyW = 2.08; bodyL = 4.58; caliperHex = '#ff2947'; exhaustLayout = 'dual';
      lowerProfile = [
        [-2.28, 0.24], [-2.12, 0.68], [-1.45, 0.86], [-0.5, 0.92],
        [1.1, 0.96], [2.16, 0.86], [2.28, 0.72], [2.26, 0.30], [1.85, 0.24], [-1.85, 0.24],
      ];
      canopyProfile = [
        [-1.05, 0.86], [-0.36, 1.38], [0.58, 1.34], [1.62, 0.92],
      ];
    } else if (style === 'muscle') {
      // LAMBORGHINI AVENTADOR SVJ: razor-sharp stealth hexagon wedge!
      bodyW = 2.24; bodyL = 4.82; caliperHex = '#ff5e14'; exhaustLayout = 'center';
      lowerProfile = [
        [-2.42, 0.20], [-2.26, 0.48], [-1.25, 0.80], [-0.35, 0.92],
        [1.35, 0.96], [2.38, 0.90], [2.42, 0.34], [1.95, 0.20], [-1.95, 0.20],
      ];
      canopyProfile = [
        [-1.18, 0.82], [-0.38, 1.22], [0.65, 1.20], [1.55, 0.92],
      ];
    } else if (style === 'hyper') {
      // BUGATTI CHIRON W16: sweeping curved grand-tourer hypercar!
      bodyW = 2.22; bodyL = 4.76; caliperHex = '#00e5ff'; exhaustLayout = 'quad';
      lowerProfile = [
        [-2.38, 0.24], [-2.24, 0.60], [-1.52, 0.86], [-0.4, 0.96],
        [1.05, 0.98], [2.26, 0.92], [2.38, 0.76], [2.36, 0.32], [1.92, 0.24], [-1.92, 0.24],
      ];
      canopyProfile = [
        [-0.98, 0.90], [-0.28, 1.32], [0.62, 1.30], [1.42, 0.96],
      ];
    } else {
      // MCLAREN P1-R EVO: ultra-low teardrop active-aero hypercar
      bodyW = 2.18; bodyL = 4.80; caliperHex = '#39ff88'; exhaustLayout = 'center';
      lowerProfile = [
        [-2.42, 0.20], [-2.28, 0.52], [-1.42, 0.78], [-0.3, 0.88],
        [1.2, 0.92], [2.34, 0.82], [2.42, 0.30], [1.92, 0.20], [-1.92, 0.20],
      ];
      canopyProfile = [
        [-1.08, 0.80], [-0.32, 1.26], [0.55, 1.22], [1.38, 0.90],
      ];
    }

    // 1. Extruded Sculpted Main Body
    const mainBody = makeExtrudedSideBody(lowerProfile, bodyW, 0.16, bodyMat);
    group.add(mainBody);

    // 2. Sculpted Glass Canopy Cockpit (with sleek painted roof cap)
    const canopy = makeExtrudedSideBody(canopyProfile, bodyW * 0.72, 0.12, glassMat);
    group.add(canopy);

    // Painted roof strip for hypercar realism
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.56, 0.06, 1.05), bodyMat);
    roof.position.set(0, style === 'tuner' ? 1.39 : style === 'hyper' ? 1.33 : style === 'muscle' ? 1.24 : 1.30, 0.08);
    group.add(roof);

    // 3. Sculpted Widebody Rear Haunches, Flush Side Air Intakes & Aero Mirrors
    [-1, 1].forEach(side => {
      const haunch = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.30, 16), bodyMat);
      haunch.rotation.z = Math.PI / 2;
      haunch.scale.set(1, 0.62, 1.55);
      haunch.position.set(side * (bodyW * 0.43), 0.56, 1.24);
      group.add(haunch);

      const frontArch = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.24, 16), bodyMat);
      frontArch.rotation.z = Math.PI / 2;
      frontArch.scale.set(1, 0.58, 1.38);
      frontArch.position.set(side * (bodyW * 0.43), 0.52, -1.38);
      group.add(frontArch);

      // Dramatic dark carbon side intake scoop
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 0.82), carbonMat);
      scoop.position.set(side * (bodyW * 0.50), 0.64, 0.46);
      group.add(scoop);

      // Bugatti C-Curve Signature Chrome Blade
      if (style === 'hyper' && !isGhost) {
        const blade = new THREE.Mesh(
          new THREE.TorusGeometry(0.46, 0.045, 8, 18, Math.PI * 1.15),
          new THREE.MeshStandardMaterial({ color: 0xe6edf8, metalness: 0.96, roughness: 0.1 })
        );
        blade.rotation.y = Math.PI / 2;
        blade.rotation.z = side > 0 ? Math.PI * 0.45 : Math.PI * 0.45;
        blade.position.set(side * (bodyW * 0.52), 0.72, 0.25);
        group.add(blade);
      }

      // Sculpted Aero Side Mirrors
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), carbonMat);
      stalk.position.set(side * (bodyW * 0.46), 0.98, -0.68);
      group.add(stalk);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.18), bodyMat);
      mirror.position.set(side * (bodyW * 0.57), 1.02, -0.68);
      group.add(mirror);
    });

    // 4. Sleek Carbon Front Splitter, Side Skirts & Venturi Rear Diffuser w/ Fins!
    const splitterMat = isGhost ? carbonMat : new THREE.MeshStandardMaterial({ color: 0x0f131b, metalness: 0.55, roughness: 0.38 });
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 1.02, 0.045, 0.42), splitterMat);
    splitter.position.set(0, 0.19, -bodyL * 0.48);
    group.add(splitter);

    [-1, 1].forEach(side => {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 2.35), splitterMat);
      skirt.position.set(side * (bodyW * 0.49), 0.20, 0);
      group.add(skirt);
    });

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.94, 0.28, 0.36), carbonMat);
    diffuser.position.set(0, 0.32, bodyL * 0.48);
    group.add(diffuser);
    for (let f = -3; f <= 3; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.42), carbonMat);
      fin.position.set(f * 0.24, 0.30, bodyL * 0.49);
      group.add(fin);
    }

    // 5. Visible Glowing V8/V12 Engine Bay under Glass Rear Deck!
    if (!isGhost) {
      const engineGlass = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.46, 0.05, 1.05), glassMat);
      engineGlass.position.set(0, 1.02, 1.25);
      engineGlass.rotation.x = 0.08;
      group.add(engineGlass);
      const engineBlock = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW * 0.38, 0.14, 0.85),
        new THREE.MeshStandardMaterial({ color: 0x303645, metalness: 0.85, roughness: 0.25 })
      );
      engineBlock.position.set(0, 0.93, 1.25);
      group.add(engineBlock);
      // Iconic Ferrari red / Lambo gold valve covers!
      const vcColor = style === 'coupe' ? 0xd91424 : style === 'muscle' ? 0xffae00 : 0x00e5ff;
      [-0.24, 0.24].forEach(vx => {
        const vc = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.72), new THREE.MeshStandardMaterial({ color: vcColor, metalness: 0.65, roughness: 0.22 }));
        vc.position.set(vx, 0.94, 1.25);
        group.add(vc);
      });
    }

    // 6. Signature LED Headlights & Taillights
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff8e2 });
    if (style === 'coupe') {
      // Ferrari iconic twin round LED taillights + sleek blade headlights
      [-0.78, -0.50, 0.50, 0.78].forEach(tx => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.032, 8, 18), tailMat);
        ring.position.set(tx, 0.74, bodyL * 0.505);
        group.add(ring);
      });
      [-0.76, 0.76].forEach(hx => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.12), hlMat);
        hl.position.set(hx, 0.60, -bodyL * 0.485);
        hl.rotation.y = hx < 0 ? -0.25 : 0.25;
        group.add(hl);
      });
    } else if (style === 'muscle') {
      // Lamborghini Y-shaped LED taillights!
      [-0.74, 0.74].forEach(tx => {
        const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.055, 0.08), tailMat);
        hBar.position.set(tx, 0.74, bodyL * 0.505);
        group.add(hBar);
        const yUp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.08), tailMat);
        yUp.position.set(tx + (tx < 0 ? 0.18 : -0.18), 0.79, bodyL * 0.505);
        yUp.rotation.z = tx < 0 ? 0.45 : -0.45;
        group.add(yUp);
      });
      [-0.78, 0.78].forEach(hx => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.075, 0.1), hlMat);
        hl.position.set(hx, 0.52, -bodyL * 0.49);
        group.add(hl);
      });
    } else {
      // Bugatti / Porsche / McLaren continuous ultra-thin glowing LED lightbar!
      const rearBar = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.88, 0.075, 0.08), tailMat);
      rearBar.position.set(0, 0.74, bodyL * 0.505);
      group.add(rearBar);
      [-0.74, 0.74].forEach(hx => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.10, 0.1), hlMat);
        hl.position.set(hx, 0.58, -bodyL * 0.485);
        group.add(hl);
      });
    }

    // 7. Titanium Exhaust Pipes (Dual / Quad / Center exotic layout!)
    const exMat = new THREE.MeshStandardMaterial({ color: 0xc2cde0, metalness: 0.96, roughness: 0.15 });
    const exPositions = exhaustLayout === 'center'
      ? [-0.14, 0.14]
      : exhaustLayout === 'quad'
        ? [-0.66, -0.48, 0.48, 0.66]
        : [-0.46, 0.46];
    exPositions.forEach(ex => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.30, 14), exMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.38, bodyL * 0.505);
      group.add(pipe);
    });

    // 8. Racing Stripes
    if (!isGhost && stripe && stripe !== 'none') {
      const sMat = new THREE.MeshBasicMaterial({ color: stripe === 'apex' ? 0xffcb47 : stripe === 'side' ? 0x00e5ff : 0xffffff });
      if (stripe === 'center') {
        [-0.16, 0.16].forEach(sx => {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 1.55), sMat);
          st.position.set(sx, 0.80, -1.55);
          st.rotation.x = -0.18;
          group.add(st);
          const stRoof = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 1.06), sMat);
          stRoof.position.set(sx, (style === 'tuner' ? 1.43 : style === 'hyper' ? 1.37 : style === 'muscle' ? 1.28 : 1.34), 0.08);
          group.add(stRoof);
        });
      } else if (stripe === 'side') {
        [-bodyW * 0.515, bodyW * 0.515].forEach(sx => {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 2.85), sMat);
          st.position.set(sx, 0.50, -0.05);
          group.add(st);
        });
      } else if (stripe === 'apex') {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 1.35), sMat);
        st.position.set(0, 0.80, -1.52);
        st.rotation.x = -0.18;
        group.add(st);
      }
    }

    // 9. Carbon Swan-Neck Active Rear Wing / Spoiler
    if (spoiler && spoiler !== 'none') {
      if (spoiler === 'lip') {
        const lip = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.82, 0.08, 0.24), carbonMat);
        lip.position.set(0, 0.96, bodyL * 0.45);
        group.add(lip);
      } else {
        const wingW = spoiler === 'mega' ? bodyW * 1.16 : bodyW * 0.98;
        const wingH = spoiler === 'mega' ? 1.44 : 1.24;
        [-0.48, 0.48].forEach(px => {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, wingH - 0.86, 0.26), carbonMat);
          pylon.position.set(px, 0.86 + (wingH - 0.86) / 2, bodyL * 0.43);
          pylon.rotation.x = 0.22;
          group.add(pylon);
        });
        const blade = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.07, 0.44), carbonMat);
        blade.position.set(0, wingH, bodyL * 0.47);
        blade.rotation.x = 0.14;
        group.add(blade);
        [-wingW / 2, wingW / 2].forEach(ex => {
          const ep = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.50), bodyMat);
          ep.position.set(ex, wingH - 0.02, bodyL * 0.47);
          group.add(ep);
        });
      }
    }

    // 10. 4 Real Forged Multi-Spoke Wheels with Brembo Brake Calipers!
    const wheelLayout = [
      { x: -(bodyW * 0.50), z: -wheelZ, front: true, w: 0.30 },
      { x:  (bodyW * 0.50), z: -wheelZ, front: true, w: 0.30 },
      { x: -(bodyW * 0.53), z:  wheelZ, front: false, w: 0.36 },
      { x:  (bodyW * 0.53), z:  wheelZ, front: false, w: 0.36 },
    ];
    wheelLayout.forEach(wl => {
      const built = buildForgedWheel(wl.front ? wheelR : wheelR * 1.04, wl.w, caliperHex, isGhost);
      built.pivot.position.set(wl.x, wl.front ? wheelR : wheelR * 1.04, wl.z);
      group.add(built.pivot);
      wheels.push(built.spinGroup);
      if (wl.front) frontWheelPivots.push(built.pivot);
    });

    // 11. Horizontal Twin Plasma Nitro Flame Cones
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    const flameXs = exhaustLayout === 'center' ? [-0.14, 0.14] : [-0.46, 0.46];
    flameXs.forEach(ex => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 2.35, 12), flameMat);
      cone.rotation.set(Math.PI / 2, 0, 0);
      cone.position.set(ex, 0.38, bodyL * 0.505 + 1.2);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.07, 1.15, 8), coreMat);
      core.position.set(0, -0.45, 0);
      cone.add(core);
      cone.visible = false;
      group.add(cone);
      flameMeshes.push(cone);
    });

    // 12. Neon Underglow Plane
    let underglowMesh = null;
    if (glow && glow !== 'none' && !isGhost) {
      const gTex = makeSoftGlowTexture(glow);
      underglowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(bodyW * 1.9, bodyL * 1.48),
        new THREE.MeshBasicMaterial({ map: gTex, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      underglowMesh.rotation.x = -Math.PI / 2;
      underglowMesh.position.y = 0.05;
      group.add(underglowMesh);
    }

    // 13. Headlight Volumetric Cones for player car
    let headlightGroup = null;
    if (withHeadlightCones) {
      headlightGroup = new THREE.Group();
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      [-0.68, 0.68].forEach(hx => {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(3.2, 24, 12, 1, true), beamMat);
        beam.rotation.x = -Math.PI / 2 + 0.08;
        beam.position.set(hx, 0.9, -bodyL * 0.5 - 12);
        headlightGroup.add(beam);
      });
      group.add(headlightGroup);
    }

    group.userData = { wheels, frontWheelPivots, brakeMats, flameMeshes, flameMat, underglowMesh, headlightGroup };
    return group;
  }

  // ---------- 3D Biome Roadside Props ----------
  function buildProp3D(sprite, meta, cache) {
    const g = new THREE.Group();
    const isNight = meta.isNight;
    switch (sprite.type) {
      case 'palm': {
        // Real Coconut Palm: tapered ringed bark trunk + coconuts + detailed feathered alpha-tested fronds!
        const lean = sprite.offset < 0 ? -1 : 1;
        let curX = 0, curY = 0;
        for (let seg = 0; seg < 6; seg++) {
          const hSeg = 1.35;
          const rBot = 0.35 - seg * 0.036;
          const rTop = 0.31 - seg * 0.036;
          const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, hSeg + 0.06, 10), cache.matBark);
          curX += lean * seg * 0.08;
          curY += hSeg * 0.5;
          segMesh.position.set(curX, curY, 0);
          segMesh.rotation.z = -lean * seg * 0.045;
          segMesh.castShadow = true;
          g.add(segMesh);
          curY += hSeg * 0.45;
        }
        // Coconuts cluster under crown
        for (let c = 0; c < 3; c++) {
          const ca = (c / 3) * Math.PI * 2;
          const nut = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), cache.matCoconut);
          nut.position.set(curX + Math.cos(ca) * 0.28, curY - 0.15, Math.sin(ca) * 0.28);
          g.add(nut);
        }
        // 11 Arched Feathered Palm Fronds (real leaf-blade textures!)
        for (let i = 0; i < 11; i++) {
          const ang = (i / 11) * Math.PI * 2 + (i % 2) * 0.15;
          const droop = i % 2 === 0 ? 0.45 : 0.72;
          const frond = new THREE.Mesh(cache.palmFrondGeo, cache.matPalmFrond);
          frond.position.set(curX, curY + 0.1, 0);
          frond.rotation.order = 'YXZ';
          frond.rotation.y = ang;
          frond.rotation.x = Math.PI * 0.5 - droop * 0.38;
          g.add(frond);
        }
        break;
      }
      case 'pine': {
        // Real Forest Tree: branching furrowed bark trunk + multi-angled alpha-tested leaf-cluster cards!
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.48, 3.8, 9), cache.matBark);
        trunk.position.y = 1.9;
        trunk.castShadow = true;
        g.add(trunk);
        // Main boughs
        [-0.5, 0.55].forEach((bx, idx) => {
          const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, 2.0, 6), cache.matBark);
          branch.position.set(bx, 3.3 + idx * 0.3, idx === 0 ? 0.3 : -0.3);
          branch.rotation.z = -bx * 0.75;
          g.add(branch);
        });
        // Rich layered 3D crossed foliage cards (mix of pine greens & golden autumn foliage like reference photos!)
        const cardPositions = [
          [0, 5.1, 0, 4.6], [-1.1, 4.3, 0.6, 3.6], [1.1, 4.4, -0.5, 3.5],
          [0.3, 5.9, 0.4, 3.4], [-0.4, 4.8, -0.9, 3.2],
        ];
        const useAutumn = !isNight && Math.abs(Math.sin(sprite.offset * 17)) > 0.65;
        const leafMat = useAutumn ? cache.matAutumnLeaf : cache.matLeafCluster;
        cardPositions.forEach(([cx, cy, cz, sc], idx) => {
          for (let a = 0; a < 2; a++) {
            const card = new THREE.Mesh(cache.leafCardGeo, leafMat);
            card.position.set(cx, cy, cz);
            card.scale.setScalar(sc);
            card.rotation.y = (idx * 0.8) + a * (Math.PI / 2);
            card.rotation.x = (a === 0 ? 0.12 : -0.12);
            g.add(card);
          }
        });
        break;
      }
      case 'cactus': {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 4.8, 8), cache.matCactus);
        stem.position.y = 2.4; g.add(stem);
        const a1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.0, 6), cache.matCactus);
        a1.position.set(0.9, 3.0, 0); g.add(a1);
        const a2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.8, 6), cache.matCactus);
        a2.position.set(-0.85, 2.5, 0); g.add(a2);
        break;
      }
      case 'mesa':
      case 'rock':
      case 'snowrock': {
        const mat = sprite.type === 'mesa' ? cache.matMesa : sprite.type === 'snowrock' ? cache.matSnowRock : cache.matRock;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(sprite.type === 'mesa' ? 4.4 : 2.2, 0), mat);
        rock.scale.set(1.2, sprite.type === 'mesa' ? 1.5 : 0.9, 1.0);
        rock.position.y = sprite.type === 'mesa' ? 4.2 : 1.4; g.add(rock);
        break;
      }
      case 'umbrella': {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), cache.matWhite);
        pole.position.y = 1.6; g.add(pole);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.0, 8), cache.matRed);
        cap.position.y = 3.2; g.add(cap);
        break;
      }
      case 'building': {
        const bh = 18 + (sprite.h || 1) * 18;
        const hue = sprite.hue || '#00e5ff';
        const bMat = cache.buildingMats[hue] || (cache.buildingMats[hue] = new THREE.MeshStandardMaterial({
          map: makeBuildingTexture(hue), emissiveMap: makeBuildingTexture(hue),
          emissive: new THREE.Color(hue), emissiveIntensity: 0.72, roughness: 0.35, metalness: 0.4,
        }));
        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(9.5, bh, 9.5), bMat);
        bMesh.position.y = bh / 2; g.add(bMesh);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(9.85, 0.45, 9.85), new THREE.MeshBasicMaterial({ color: hue }));
        cap.position.y = bh + 0.2; g.add(cap);
        break;
      }
      case 'lamp': {
        const side = sprite.offset < 0 ? 1 : -1;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8.2, 6), cache.matMetal);
        pole.position.y = 4.1; g.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.14), cache.matMetal);
        arm.position.set(side * 1.35, 8.15, 0); g.add(arm);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), cache.matLampBulb);
        bulb.position.set(side * 2.6, 8.0, 0); g.add(bulb);
        break;
      }
      case 'chevron': {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 6), cache.matMetal);
        post.position.y = 1.1; g.add(post);
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 0.12), cache.matChevron);
        board.position.y = 2.4; if (sprite.flip) board.rotation.y = Math.PI; g.add(board);
        break;
      }
      case 'billboard': {
        const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 5.2, 6), cache.matMetal);
        p1.position.set(-2.4, 2.6, 0); const p2 = p1.clone(); p2.position.x = 2.4; g.add(p1, p2);
        const board = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.4, 0.28), cache.matBillboard);
        board.position.y = 5.4; g.add(board);
        break;
      }
      case 'grandstand': {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(12, 6.2, 14), cache.matStand);
        stand.position.y = 3.1; g.add(stand);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.6, 15), cache.matWhite);
        roof.position.y = 6.5; g.add(roof);
        break;
      }
      case 'banner': {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6.2, 6), cache.matMetal);
        p.position.y = 3.1; g.add(p);
        const flag = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 0.1), cache.matLime);
        flag.position.set(1.1, 5.2, 0); g.add(flag);
        break;
      }
      case 'neonarch': {
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11.5, 0.65), cache.matNeonPink);
        pL.position.set(-12, 5.75, 0); const pR = pL.clone(); pR.position.x = 12;
        const top = new THREE.Mesh(new THREE.BoxGeometry(24.65, 0.65, 0.65), cache.matNeonCyan);
        top.position.set(0, 11.5, 0); g.add(pL, pR, top);
        break;
      }
      case 'gantry': {
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9.5, 0.9), cache.matMetal);
        pL.position.set(-11.75, 4.75, 0); const pR = pL.clone(); pR.position.x = 11.75;
        const sign = new THREE.Mesh(new THREE.BoxGeometry(24.7, 2.8, 0.85), sprite.label === 'START' ? cache.matStartSign : cache.matCheckSign);
        sign.position.set(0, 8.9, 0); g.add(pL, pR, sign);
        break;
      }
    }
    return g;
  }

  function createMaterialCache(meta) {
    const frondGeo = new THREE.PlaneGeometry(2.3, 4.4, 1, 4);
    // Curve the palm frond downward naturally along its length!
    const pos = frondGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) + 2.2; // 0 at base -> 4.4 at tip
      pos.setY(i, y);
      pos.setZ(i, -Math.pow(y / 4.4, 2) * 1.45);
    }
    frondGeo.computeVertexNormals();

    return {
      matBrown: new THREE.MeshStandardMaterial({ color: '#6b472d', roughness: 0.9 }),
      matBark: new THREE.MeshStandardMaterial({ map: makeBarkTexture(), roughness: 0.95 }),
      matCoconut: new THREE.MeshStandardMaterial({ color: '#4d3118', roughness: 0.85 }),
      palmFrondGeo: frondGeo,
      leafCardGeo: new THREE.PlaneGeometry(1, 1),
      matPalmFrond: new THREE.MeshStandardMaterial({
        map: makePalmFrondTexture(),
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.72,
        color: meta.isNight ? '#4f7a58' : '#ffffff',
      }),
      matLeafCluster: new THREE.MeshStandardMaterial({
        map: makeLeafClusterTexture(),
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.78,
        color: meta.isNight ? '#496e52' : '#ffffff',
      }),
      matAutumnLeaf: new THREE.MeshStandardMaterial({
        map: makeLeafClusterTexture(),
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.78,
        color: '#e8b03c',
      }),
      matPalm: new THREE.MeshStandardMaterial({ color: meta.isNight ? '#0e4f42' : '#1fa368', roughness: 0.7 }),
      matPine: new THREE.MeshStandardMaterial({ color: '#1b6447', roughness: 0.8 }),
      matSnow: new THREE.MeshStandardMaterial({ color: '#e6f2ff', roughness: 0.6 }),
      matCactus: new THREE.MeshStandardMaterial({ color: '#2d8247', roughness: 0.8 }),
      matMesa: new THREE.MeshStandardMaterial({ color: '#9e3e26', roughness: 0.9 }),
      matRock: new THREE.MeshStandardMaterial({ color: '#6d778a', roughness: 0.9 }),
      matSnowRock: new THREE.MeshStandardMaterial({ color: '#8ba4bc', roughness: 0.8 }),
      matWhite: new THREE.MeshStandardMaterial({ color: '#eef4ff', roughness: 0.4 }),
      matRed: new THREE.MeshStandardMaterial({ color: '#ff3b6b', roughness: 0.45 }),
      matLime: new THREE.MeshBasicMaterial({ color: '#39ff88' }),
      matMetal: new THREE.MeshStandardMaterial({ color: '#45516b', metalness: 0.7, roughness: 0.35 }),
      matStand: new THREE.MeshStandardMaterial({ color: '#24304d', roughness: 0.6 }),
      matLampBulb: new THREE.MeshBasicMaterial({ color: '#ffea9f' }),
      matNeonPink: new THREE.MeshBasicMaterial({ color: '#ff3bd4' }),
      matNeonCyan: new THREE.MeshBasicMaterial({ color: '#00e5ff' }),
      matChevron: new THREE.MeshBasicMaterial({ map: makeChevronTexture() }),
      matBillboard: new THREE.MeshBasicMaterial({ map: makeBannerTexture('APEX RUSH', '#0d1428', '#ffcb47', '#00e5ff') }),
      matStartSign: new THREE.MeshBasicMaterial({ map: makeBannerTexture('START', '#0e1424', '#ffcb47', '#ffcb47') }),
      matCheckSign: new THREE.MeshBasicMaterial({ map: makeBannerTexture('CHECKPOINT', '#0e1424', '#00e5ff', '#00e5ff') }),
      buildingMats: {},
    };
  }

  // ---------- Destructible Obstacles, Ramps, Nitro Bottles, Balloons & Tunnels ----------
  function buildObstacle3D(type) {
    const g = new THREE.Group();
    if (type === 'cone') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.68), new THREE.MeshStandardMaterial({ color: 0x1a1e29 }));
      base.position.y = 0.04;
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.85, 10), new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.45 }));
      body.position.y = 0.46;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.22, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      ring.position.y = 0.48;
      g.add(base, body, ring);
    } else if (type === 'crate') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 1.15), new THREE.MeshStandardMaterial({ color: 0xb57c3c, roughness: 0.82 }));
      box.position.y = 0.525; box.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 1.2), new THREE.MeshStandardMaterial({ color: 0x5c3a18 }));
      trim.position.y = 0.525;
      g.add(box, trim);
    } else if (type === 'barrel') {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.15, 14), new THREE.MeshStandardMaterial({ color: 0xe62e3d, metalness: 0.45, roughness: 0.4 }));
      drum.position.y = 0.575; drum.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.475, 0.475, 0.24, 14), new THREE.MeshBasicMaterial({ color: 0xffcb47 }));
      band.position.y = 0.575;
      g.add(drum, band);
    } else {
      // Striped Construction Barrier
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, 0.24), new THREE.MeshStandardMaterial({ color: 0xff6b24, roughness: 0.5 }));
      board.position.y = 0.82; board.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.28, 0.26), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      stripe.position.y = 0.82;
      [-0.85, 0.85].forEach(lx => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.55), new THREE.MeshStandardMaterial({ color: 0x2a3245 }));
        leg.position.set(lx, 0.425, 0);
        g.add(leg);
      });
      g.add(board, stripe);
    }
    return g;
  }

  function buildRamp3D(isBarrel) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: isBarrel ? 0x16d68a : 0xff3bd4,
      emissive: new THREE.Color(isBarrel ? 0x00ff99 : 0xff3bd4),
      emissiveIntensity: 0.65,
      metalness: 0.55,
      roughness: 0.25,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a2236, metalness: 0.7, roughness: 0.35 });
    const shape = new THREE.Shape();
    shape.moveTo(-4.5, 0);
    shape.lineTo(4.5, 0);
    shape.lineTo(4.5, isBarrel ? 2.6 : 1.9);
    shape.closePath();

    const width = isBarrel ? 4.2 : 6.4;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.translate(0, 0, -width / 2);
    geo.rotateY(Math.PI / 2); // Low edge at +Z (approach), high launch lip at -Z (forward)!
    const mesh = new THREE.Mesh(geo, mat);
    if (isBarrel) mesh.rotation.z = 0.16;
    mesh.castShadow = true;
    g.add(mesh);

    const lip = new THREE.Mesh(new THREE.BoxGeometry(width + 0.2, 0.24, 0.32), frameMat);
    lip.position.set(0, isBarrel ? 2.6 : 1.9, -4.5);
    g.add(lip);
    return g;
  }

  function buildNitroBottle3D(isSuper) {
    const g = new THREE.Group();
    const col = isSuper ? 0xff42f5 : 0x00e5ff;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.45, 14),
      new THREE.MeshStandardMaterial({ color: col, emissive: new THREE.Color(col), emissiveIntensity: 0.85, metalness: 0.6, roughness: 0.2 })
    );
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, 0.35, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.15 }));
    cap.position.y = 0.85;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 22), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75 }));
    ring.rotation.x = Math.PI / 2;
    g.add(body, cap, ring);
    return g;
  }

  function buildBalloon3D(hue) {
    const g = new THREE.Group();
    const env = new THREE.Mesh(
      new THREE.SphereGeometry(7.5, 16, 14),
      new THREE.MeshStandardMaterial({ color: hue || '#ff3b6b', roughness: 0.55 })
    );
    env.scale.set(1, 1.25, 1);
    env.position.y = 38;
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(7.45, 0.65, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    stripe.rotation.x = Math.PI / 2;
    stripe.position.y = 38;
    const basket = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 2.4), new THREE.MeshStandardMaterial({ color: 0x7a4f2b, roughness: 0.9 }));
    basket.position.y = 26;
    g.add(env, stripe, basket);
    return g;
  }

  function buildTunnelArch3D(meta) {
    const g = new THREE.Group();
    const isIce = meta.biome === 'alpine';
    const isCity = meta.biome === 'city';
    const wallMat = new THREE.MeshStandardMaterial({
      color: isIce ? 0x8bbde0 : isCity ? 0x161d33 : 0x3b3532,
      roughness: isIce ? 0.35 : 0.85,
      metalness: isCity ? 0.5 : 0.1,
      side: THREE.DoubleSide,
    });
    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(13.8, 14.5, 7.6, 14, 1, true, 0, Math.PI),
      wallMat
    );
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.y = 0.5;
    g.add(arch);

    // Overhead glowing tunnel strip light
    const lightMat = new THREE.MeshBasicMaterial({ color: isIce ? 0x9be8ff : isCity ? 0x00e5ff : 0xffae42 });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 4.2), lightMat);
    strip.position.y = 13.6;
    g.add(strip);
    return g;
  }

  function buildPoliceCar3D() {
    const car = buildCar3D({
      style: 'muscle',
      paint: '#141926',
      stripe: 'none',
      spoiler: 'lip',
      glow: 'none',
    });
    // White police doors & roof
    const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f7ff, metalness: 0.3, roughness: 0.2, clearcoat: 0.9 });
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.15), whiteMat);
    roofCap.position.set(0, 1.24, 0.08);
    car.add(roofCap);
    [-1.12, 1.12].forEach(sx => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 1.45), whiteMat);
      door.position.set(sx, 0.58, -0.05);
      car.add(door);
    });
    // Flashing Red & Blue Roof Lightbar!
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });
    const blueMat = new THREE.MeshBasicMaterial({ color: 0x00a8ff });
    const barRed = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.28), redMat);
    barRed.position.set(-0.34, 1.35, 0.1);
    const barBlue = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.28), blueMat);
    barBlue.position.set(0.34, 1.35, 0.1);
    car.add(barRed, barBlue);
    car.userData.sirenRed = redMat;
    car.userData.sirenBlue = blueMat;
    return car;
  }

  function buildShortcutGate3D() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x39ff88, transparent: true, opacity: 0.88 });
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.6, 0.24), mat);
    pL.position.set(-1.8, 1.8, 0);
    const pR = pL.clone(); pR.position.x = 1.8;
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.35, 0.28), new THREE.MeshBasicMaterial({ color: 0xffcb47 }));
    top.position.set(0, 3.6, 0);
    const field = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ color: 0x39ff88, transparent: true, opacity: 0.22, side: THREE.DoubleSide }));
    field.position.set(0, 1.75, 0);
    g.add(pL, pR, top, field);
    return g;
  }

  // ---------- Real Photorealistic 3D Ferrari GLB Loader & Cloner ----------
  let realCarTemplate = null;
  let realCarLoading = false;
  const realCarCallbacks = [];

  function preloadRealCar(onReady) {
    if (realCarTemplate) {
      if (onReady) onReady(realCarTemplate);
      return;
    }
    if (onReady) realCarCallbacks.push(onReady);
    if (realCarLoading || !THREE.GLTFLoader || !THREE.DRACOLoader) return;
    realCarLoading = true;

    const draco = new THREE.DRACOLoader();
    draco.setDecoderPath('vendor/draco/');
    const loader = new THREE.GLTFLoader();
    loader.setDRACOLoader(draco);

    loader.load(
      'vendor/ferrari.glb',
      gltf => {
        const root = gltf.scene;
        // Auto-normalize size to ~4.7m length, grounded at y=0, facing -Z
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.z);
        const scale = 4.75 / Math.max(0.1, maxDim);
        root.scale.setScalar(scale);
        root.updateMatrixWorld(true);

        const box2 = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        box2.getCenter(center);
        root.position.set(-center.x, -box2.min.y, -center.z);

        // Check front wheel Z to guarantee nose faces -Z forward
        const fl = root.getObjectByName('wheel_fl');
        const wrapper = new THREE.Group();
        wrapper.add(root);
        if (fl) {
          const wp = new THREE.Vector3();
          fl.getWorldPosition(wp);
          if (wp.z > 0) wrapper.rotation.y = Math.PI;
        }
        realCarTemplate = wrapper;
        realCarCallbacks.forEach(cb => cb(realCarTemplate));
        realCarCallbacks.length = 0;
      },
      undefined,
      err => {
        console.warn('Could not load ferrari.glb, using procedural supercars:', err);
        realCarLoading = false;
      }
    );
  }

  function buildRealCarClone(opts = {}) {
    if (!realCarTemplate) return null;
    const {
      paint = '#e01122',
      spoiler = 'gt',
      glow = 'none',
      isGhost = false,
      withHeadlightCones = false,
    } = opts;

    const group = new THREE.Group();
    const model = realCarTemplate.clone(true);

    const bodyMat = isGhost
      ? new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.42 })
      : new THREE.MeshPhysicalMaterial({
          color: paint,
          metalness: 0.85,
          roughness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          envMapIntensity: 1.55,
        });

    const glassMat = isGhost
      ? new THREE.MeshBasicMaterial({ color: 0xc2f8ff, transparent: true, opacity: 0.3 })
      : new THREE.MeshPhysicalMaterial({
          color: 0x0b1626,
          metalness: 0.9,
          roughness: 0.05,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.82,
          envMapIntensity: 1.7,
        });

    const tailMat = new THREE.MeshBasicMaterial({ color: isGhost ? 0x00f5ff : 0xff1e38 });
    const brakeMats = [tailMat];
    const wheels = [];
    const frontWheelPivots = [];
    const flameMeshes = [];

    model.traverse(obj => {
      if (!obj.isMesh) return;
      obj.castShadow = !isGhost;
      obj.receiveShadow = !isGhost;
      const mName = (obj.material?.name || '').toLowerCase();
      const oName = (obj.name || '').toLowerCase();
      if (isGhost) {
        obj.material = bodyMat;
      } else if (mName.includes('body') || oName.includes('body')) {
        obj.material = bodyMat;
      } else if (mName.includes('glass') || oName.includes('glass')) {
        obj.material = glassMat;
      } else if (mName.includes('brakelights') || mName.includes('tail') || oName.includes('brake')) {
        obj.material = tailMat;
      }
    });

    ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].forEach(wn => {
      const wObj = model.getObjectByName(wn);
      if (wObj) wheels.push(wObj);
    });

    group.add(model);

    // Optional Carbon GT / Time-Attack Spoiler
    if (!isGhost && spoiler && spoiler !== 'none' && spoiler !== 'lip') {
      const carbonMat = getCarbonMat();
      const wingW = spoiler === 'mega' ? 2.15 : 1.88;
      const wingH = spoiler === 'mega' ? 1.24 : 1.08;
      [-0.44, 0.44].forEach(px => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.05, wingH - 0.78, 0.22), carbonMat);
        pylon.position.set(px, 0.78 + (wingH - 0.78) / 2, 1.82);
        pylon.rotation.x = 0.2;
        group.add(pylon);
      });
      const blade = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.06, 0.36), carbonMat);
      blade.position.set(0, wingH, 1.86);
      blade.rotation.x = 0.14;
      group.add(blade);
    }

    // Twin Horizontal Plasma Nitro Flame Cones
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending });
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
    [-0.55, 0.55].forEach(ex => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 2.2, 12), flameMat);
      cone.rotation.set(Math.PI / 2, 0, 0);
      cone.position.set(ex, 0.32, 2.38 + 1.0);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.065, 1.05, 8), coreMat);
      core.position.set(0, -0.45, 0);
      cone.add(core);
      cone.visible = false;
      group.add(cone);
      flameMeshes.push(cone);
    });

    // Neon Underglow Plane
    let underglowMesh = null;
    if (glow && glow !== 'none' && !isGhost) {
      const gTex = makeSoftGlowTexture(glow);
      underglowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.5, 6.2),
        new THREE.MeshBasicMaterial({ map: gTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      underglowMesh.rotation.x = -Math.PI / 2;
      underglowMesh.position.y = 0.04;
      group.add(underglowMesh);
    }

    // Headlight Volumetric Cones
    let headlightGroup = null;
    if (withHeadlightCones) {
      headlightGroup = new THREE.Group();
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff3c8, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      [-0.68, 0.68].forEach(hx => {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(3.2, 24, 12, 1, true), beamMat);
        beam.rotation.x = -Math.PI / 2 + 0.08;
        beam.position.set(hx, 0.9, -2.4 - 12);
        headlightGroup.add(beam);
      });
      group.add(headlightGroup);
    }

    group.userData = { wheels, frontWheelPivots, brakeMats, flameMeshes, flameMat, underglowMesh, headlightGroup, isRealGLB: true };
    return group;
  }

  M.createStudioEnvMap = createStudioEnvMap;
  M.preloadRealCar = preloadRealCar;
  M.buildRealCarClone = buildRealCarClone;
  M.makeAsphaltTexture = makeAsphaltTexture;
  M.makeAsphaltBumpMap = makeAsphaltBumpMap;
  M.makeCurbTexture = makeCurbTexture;
  M.makeGroundTexture = makeGroundTexture;
  M.makeRealisticSkyTexture = makeRealisticSkyTexture;
  M.makeMountainRockTexture = makeMountainRockTexture;
  M.makeBoostPadTexture = makeBoostPadTexture;
  M.makeSoftGlowTexture = makeSoftGlowTexture;
  M.buildCar3D = buildCar3D;
  M.buildPoliceCar3D = buildPoliceCar3D;
  M.buildProp3D = buildProp3D;
  M.buildObstacle3D = buildObstacle3D;
  M.buildRamp3D = buildRamp3D;
  M.buildNitroBottle3D = buildNitroBottle3D;
  M.buildBalloon3D = buildBalloon3D;
  M.buildTunnelArch3D = buildTunnelArch3D;
  M.buildShortcutGate3D = buildShortcutGate3D;
  M.createMaterialCache = createMaterialCache;

  APEX.Models3D = M;
})();
