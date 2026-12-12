import { AudioEngine } from './audio/audioEngine.js';
import { CyberVisualizer } from './visualizer/cyberVisualizer.js';

/**
 * Formats seconds into M:SS display string.
 * @param {number} seconds
 */
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function initApp() {
  const canvas = document.getElementById('visualizer-canvas');
  const audioEngine = new AudioEngine();
  const visualizer = new CyberVisualizer(canvas);

  // DOM references
  const playBtn = document.getElementById('play-btn');
  const pauseBtn = document.getElementById('pause-btn');
  const nextBtn = document.getElementById('next-btn');
  const uploadInput = document.getElementById('audio-upload');

  const trackNameEl = document.getElementById('track-name');
  const currentTimeEl = document.getElementById('current-time');
  const totalTimeEl = document.getElementById('total-time');
  const progressContainer = document.getElementById('progress-container');
  const progressBar = document.getElementById('progress-bar');

  const fpsValueEl = document.getElementById('fps-value');
  const bassMeter = document.getElementById('bass-meter');
  const midMeter = document.getElementById('mid-meter');
  const trebleMeter = document.getElementById('treble-meter');

  const sensitivitySlider = document.getElementById('sensitivity-slider');
  const sensitivityVal = document.getElementById('sensitivity-val');
  const brightnessSlider = document.getElementById('brightness-slider');
  const brightnessVal = document.getElementById('brightness-val');
  const speedSlider = document.getElementById('speed-slider');
  const speedVal = document.getElementById('speed-val');

  // Player controls
  playBtn.addEventListener('click', () => audioEngine.play());
  pauseBtn.addEventListener('click', () => audioEngine.pause());
  nextBtn.addEventListener('click', () => audioEngine.nextTrack());

  uploadInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) {
      audioEngine.loadUploadedFile(file);
    }
  });

  progressContainer.addEventListener('click', (e) => {
    const rect = progressContainer.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    audioEngine.seek(ratio);
  });

  // Visualizer settings
  sensitivitySlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    sensitivityVal.textContent = `${val.toFixed(1)}x`;
    visualizer.updateSettings({ sensitivity: val });
  });

  brightnessSlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    brightnessVal.textContent = val.toFixed(1);
    visualizer.updateSettings({ brightness: val });
  });

  speedSlider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    speedVal.textContent = `${val.toFixed(1)}x`;
    visualizer.updateSettings({ speed: val });
  });

  window.addEventListener('resize', () => visualizer.handleResize());

  // Main animation + FPS loop
  let lastTime = performance.now();
  let frameCount = 0;
  let fpsTimer = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Update FPS counter every 0.5s
    frameCount++;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      const fps = Math.round(frameCount / fpsTimer);
      fpsValueEl.textContent = fps;
      frameCount = 0;
      fpsTimer = 0;
    }

    // Analyse audio & render 3D scene
    const bands = audioEngine.getFrequencyBands();
    visualizer.render(bands, dt);

    // Update frequency HUD meters
    bassMeter.style.width = `${Math.min(100, bands.bass * 100)}%`;
    midMeter.style.width = `${Math.min(100, bands.mid * 100)}%`;
    trebleMeter.style.width = `${Math.min(100, bands.treble * 100)}%`;

    // Update playback progress & track info
    const state = audioEngine.getPlaybackState();
    trackNameEl.textContent = state.trackName;
    currentTimeEl.textContent = formatTime(state.currentTime);
    totalTimeEl.textContent = formatTime(state.duration);
    const pct = state.duration > 0 ? (state.currentTime / state.duration) * 100 : 0;
    progressBar.style.width = `${Math.min(100, pct)}%`;
  }

  requestAnimationFrame(animate);
}

initApp();
