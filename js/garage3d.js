/* ============================================================================
   APEX RUSH 3D — Interactive 3D Garage Showroom Turntable
   Real-time Three.js metallic lighting, rotating neon platform & live car swap
   ============================================================================ */

(function () {
  class Garage3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(canvas.width, canvas.height, false);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.25;

      this.scene = new THREE.Scene();
      if (APEX.Models3D.createStudioEnvMap) {
        const envTex = APEX.Models3D.createStudioEnvMap(this.renderer);
        if (envTex) this.scene.environment = envTex;
      }
      this.camera = new THREE.PerspectiveCamera(40, canvas.width / canvas.height, 0.1, 100);
      this.camera.position.set(4.15, 1.82, 4.95);
      this.camera.lookAt(0, 0.62, 0);

      // Studio lighting rig
      this.scene.add(new THREE.HemisphereLight(0xdceeff, 0x16213e, 1.0));
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(6, 9, 6);
      this.scene.add(key);

      const rimCyan = new THREE.PointLight(0x00e5ff, 2.2, 20);
      rimCyan.position.set(-5, 3.2, -3);
      this.scene.add(rimCyan);

      const rimPink = new THREE.PointLight(0xff3b6b, 1.8, 20);
      rimPink.position.set(5, 2.2, -4);
      this.scene.add(rimPink);

      // Glowing Showroom Turntable
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 3.65, 0.24, 48),
        new THREE.MeshStandardMaterial({ color: 0x162038, metalness: 0.72, roughness: 0.22 })
      );
      disc.position.y = -0.12;
      this.scene.add(disc);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(3.42, 0.06, 12, 64),
        new THREE.MeshBasicMaterial({ color: 0x00e5ff })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      this.scene.add(ring);

      this.carPivot = new THREE.Group();
      this.scene.add(this.carPivot);
      this.carKey = '';
      this.carMesh = null;
      this.time = 0;

      if (APEX.Models3D.preloadRealCar) {
        APEX.Models3D.preloadRealCar(() => {
          this.carKey = ''; // Force immediate upgrade to real 3D Ferrari model
        });
      }
    }

    renderCar(car, style) {
      const key = `${car.id}|${style.paint}|${style.stripe}|${style.spoiler}|${style.glow}`;
      if (this.carKey !== key) {
        this.carKey = key;
        if (this.carMesh) this.carPivot.remove(this.carMesh);
        this.carMesh = APEX.Models3D.buildCar3D({
          style: car.style,
          paint: style.paint,
          stripe: style.stripe,
          spoiler: style.spoiler,
          glow: style.glow,
        });
        this.carPivot.add(this.carMesh);
      }

      this.time += 0.016;
      this.carPivot.rotation.y = this.time * 0.52;
      if (this.carMesh && this.carMesh.userData.wheels) {
        this.carMesh.userData.wheels.forEach(w => (w.rotation.x -= 0.025));
      }
      this.renderer.render(this.scene, this.camera);
    }
  }

  APEX.Garage3D = Garage3D;
})();
