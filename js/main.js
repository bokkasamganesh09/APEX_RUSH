/* ============================================================================
   APEX RUSH — Application Bootstrap
   ============================================================================ */

window.addEventListener('DOMContentLoaded', () => {
  const gameCanvas = document.getElementById('gameCanvas');
  const minimapCanvas = document.getElementById('minimapCanvas');

  const ui = new APEX.UIController();
  let renderer;
  try {
    if (window.THREE && APEX.Renderer3D) {
      renderer = new APEX.Renderer3D(gameCanvas, minimapCanvas);
    } else {
      renderer = new APEX.Renderer(gameCanvas, minimapCanvas);
    }
  } catch (e) {
    console.warn('WebGL 3D unavailable, falling back to 2.5D canvas renderer:', e);
    renderer = new APEX.Renderer(gameCanvas, minimapCanvas);
  }
  const engine = new APEX.GameEngine(renderer, ui);

  ui.attachEngine(engine);

  // Unlock Web Audio & start ambient menu synthwave on first user interaction
  const unlockAudio = () => {
    APEX.Audio.unlock();
    APEX.Audio.setMusicContext(engine.mode !== 'racing' && engine.mode !== 'countdown');
    APEX.Audio.startMusic();
    window.removeEventListener('pointerdown', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
  };
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);

  // Daily 7:00 AM IST Update Window (06:55:00 - 06:59:59 IST locks play until 7:00 AM rollout)
  let wasInMaint = false;
  const checkMaintenanceWindow = () => {
    const ov = document.getElementById('maintenanceOverlay');
    const cd = document.getElementById('maintCountdown');
    if (!ov) return;
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).formatToParts(new Date());
      const h = Number(parts.find(p => p.type === 'hour')?.value || 0);
      const m = Number(parts.find(p => p.type === 'minute')?.value || 0);
      const s = Number(parts.find(p => p.type === 'second')?.value || 0);
      const inWindow = h === 6 && m >= 55;
      if (inWindow) {
        wasInMaint = true;
        ov.classList.remove('hidden');
        ov.style.display = 'flex';
        const rem = (60 - m - 1) * 60 + (60 - s);
        const mm = String(Math.floor(rem / 60)).padStart(2, '0');
        const ss = String(rem % 60).padStart(2, '0');
        if (cd) cd.textContent = `${mm}:${ss}`;
        if (engine.mode === 'racing') engine.pause();
      } else {
        ov.classList.add('hidden');
        ov.style.display = 'none';
        if (wasInMaint && h === 7 && m === 0) {
          window.location.reload();
        }
      }
    } catch (e) {}
  };
  checkMaintenanceWindow();
  setInterval(checkMaintenanceWindow, 1000);
});
