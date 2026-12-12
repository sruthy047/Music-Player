/**
 * Web Audio API Engine for CYBER DITHER
 * Handles both uploaded audio files and built-in procedural synthwave tracks,
 * routing audio through an AnalyserNode for real-time frequency analysis.
 */

const BUILTIN_TRACKS = [
  { name: 'NEON HORIZON // SYNTH-01', bpm: 118, rootHz: 55, mode: 'minor' },
  { name: 'CYBERNETIC PULSE // SYNTH-02', bpm: 128, rootHz: 65.41, mode: 'phrygian' },
  { name: 'DITHERED DREAMS // SYNTH-03', bpm: 105, rootHz: 49, mode: 'dorian' },
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.masterGain = null;
    this.frequencyData = null;

    // HTMLAudioElement for uploaded files
    this.audioEl = new Audio();
    this.audioEl.crossOrigin = 'anonymous';
    this.mediaSource = null;
    this.uploadedObjectUrl = null;

    // Playlist & playback state
    this.mode = 'synth'; // 'synth' | 'file'
    this.builtinIndex = 0;
    this.uploadedName = '';
    this.isPlaying = false;

    // Procedural synth state
    this.synthTimer = null;
    this.synthStep = 0;
    this.synthStartTime = 0;
    this.synthElapsed = 0;
    this.synthDuration = 120; // 2-minute loopable synth track
  }

  /**
   * Lazily initializes AudioContext and AnalyserNode on first user interaction.
   */
  initContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.8;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.7;

    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);

    // Connect HTMLAudioElement once
    this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
    this.mediaSource.connect(this.masterGain);

    this.audioEl.addEventListener('ended', () => {
      this.nextTrack();
    });
  }

  /**
   * Loads a user-uploaded audio file and starts playback.
   * @param {File} file
   */
  loadUploadedFile(file) {
    this.initContext();
    this.stopSynth();

    if (this.uploadedObjectUrl) {
      URL.revokeObjectURL(this.uploadedObjectUrl);
    }

    this.uploadedObjectUrl = URL.createObjectURL(file);
    this.audioEl.src = this.uploadedObjectUrl;
    this.uploadedName = file.name.replace(/\.[^/.]+$/, '').toUpperCase();
    this.mode = 'file';
    this.play();
  }

  play() {
    this.initContext();
    if (this.mode === 'file' && this.audioEl.src) {
      this.audioEl.play();
      this.isPlaying = true;
    } else {
      this.mode = 'synth';
      this.startSynth();
      this.isPlaying = true;
    }
  }

  pause() {
    if (this.mode === 'file') {
      this.audioEl.pause();
    } else {
      this.stopSynth();
    }
    this.isPlaying = false;
  }

  nextTrack() {
    this.initContext();
    this.stopSynth();

    if (this.mode === 'file') {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.mode = 'synth';
    } else {
      this.builtinIndex = (this.builtinIndex + 1) % BUILTIN_TRACKS.length;
    }

    this.synthElapsed = 0;
    this.synthStep = 0;
    this.play();
  }

  /**
   * Seeks playback to a normalized ratio (0..1).
   * @param {number} ratio
   */
  seek(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    if (this.mode === 'file' && this.audioEl.duration) {
      this.audioEl.currentTime = clamped * this.audioEl.duration;
    } else {
      this.synthElapsed = clamped * this.synthDuration;
      this.synthStartTime = performance.now() - this.synthElapsed * 1000;
    }
  }

  /**
   * Starts the procedural cyberpunk synth sequencer.
   */
  startSynth() {
    if (this.synthTimer) return;
    const track = BUILTIN_TRACKS[this.builtinIndex];
    const stepMs = (60 / track.bpm / 4) * 1000; // 16th-note steps
    this.synthStartTime = performance.now() - this.synthElapsed * 1000;

    const triggerStep = () => {
      if (!this.ctx || !this.isPlaying) return;
      const now = this.ctx.currentTime;
      const step = this.synthStep % 16;

      // Kick on beats 0, 4, 8, 12
      if (step % 4 === 0) {
        this.triggerKick(now);
      }

      // Snare/clap on beats 4, 12
      if (step === 4 || step === 12) {
        this.triggerSnare(now);
      }

      // Hi-hat on offbeats
      if (step % 2 === 1) {
        this.triggerHiHat(now);
      }

      // Driving synth bassline
      const bassPattern = [0, 0, 12, 0, 3, 0, 7, 5, 0, 0, 12, 0, 7, 5, 3, 2];
      const semitone = bassPattern[step];
      const freq = track.rootHz * Math.pow(2, semitone / 12);
      this.triggerBass(now, freq, stepMs / 1000);

      // Arpeggio lead every 2 steps
      if (step % 2 === 0) {
        const arpOffsets = [12, 15, 19, 24, 19, 15, 17, 22];
        const arpNote = arpOffsets[(this.synthStep / 2) % arpOffsets.length];
        this.triggerLead(now, track.rootHz * Math.pow(2, arpNote / 12), 0.18);
      }

      this.synthStep++;
    };

    triggerStep();
    this.synthTimer = setInterval(triggerStep, stepMs);
  }

  stopSynth() {
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
      this.synthElapsed = ((performance.now() - this.synthStartTime) / 1000) % this.synthDuration;
    }
  }

  triggerKick(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);
    gain.gain.setValueAtTime(0.8, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.19);
  }

  triggerSnare(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.exponentialRampToValueAtTime(90, time + 0.1);
    gain.gain.setValueAtTime(0.35, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.13);
  }

  triggerHiHat(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(6200, time);
    gain.gain.setValueAtTime(0.06, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  triggerBass(time, freq, duration) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + duration);

    gain.gain.setValueAtTime(0.28, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration * 0.95);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + duration);
  }

  triggerLead(time, freq, duration) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.11, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + duration + 0.01);
  }

  /**
   * Computes normalized bass, mid, and treble energy (0..1) from the AnalyserNode.
   */
  getFrequencyBands() {
    if (!this.analyser || !this.frequencyData) {
      return { bass: 0, mid: 0, treble: 0, overall: 0, spectrum: null };
    }

    this.analyser.getByteFrequencyData(this.frequencyData);
    const len = this.frequencyData.length;

    const avgRange = (start, end) => {
      let sum = 0;
      const count = Math.max(1, end - start);
      for (let i = start; i < end; i++) {
        sum += this.frequencyData[i];
      }
      return sum / (count * 255);
    };

    // Split 256 bins into bass, mid, and treble ranges
    const bass = avgRange(0, Math.floor(len * 0.12));
    const mid = avgRange(Math.floor(len * 0.12), Math.floor(len * 0.45));
    const treble = avgRange(Math.floor(len * 0.45), len);
    const overall = (bass * 0.45 + mid * 0.35 + treble * 0.2);

    return { bass, mid, treble, overall, spectrum: this.frequencyData };
  }

  /**
   * Returns current track name, elapsed time, total duration, and playing status.
   */
  getPlaybackState() {
    if (this.mode === 'file') {
      return {
        trackName: this.uploadedName || 'UPLOADED TRACK',
        currentTime: this.audioEl.currentTime || 0,
        duration: Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 0,
        isPlaying: this.isPlaying,
      };
    }

    const track = BUILTIN_TRACKS[this.builtinIndex];
    const current = this.isPlaying
      ? ((performance.now() - this.synthStartTime) / 1000) % this.synthDuration
      : this.synthElapsed;

    return {
      trackName: track.name,
      currentTime: current,
      duration: this.synthDuration,
      isPlaying: this.isPlaying,
    };
  }
}
