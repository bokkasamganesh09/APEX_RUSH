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
});
