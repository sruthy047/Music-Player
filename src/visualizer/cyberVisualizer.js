import * as THREE from 'three';

/**
 * Three.js 3D Cyberpunk Audio Visualizer
 * Reacts in real time to bass, mid, treble, and full FFT spectrum data.
 */
export class CyberVisualizer {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = {
      sensitivity: 1.2,
      brightness: 1.0,
      speed: 1.0,
    };

    this.time = 0;
    this.initScene();
    this.createCore();
    this.createRings();
    this.createSpectrumBars();
    this.createGridAndParticles();
    this.handleResize();
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x060714, 0.032);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    this.camera.position.set(0, 3.5, 13);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // Neon cyberpunk lighting
    this.ambientLight = new THREE.AmbientLight(0x2a1b4e, 1.2);
    this.scene.add(this.ambientLight);

    this.cyanLight = new THREE.PointLight(0x00f5ff, 3.0, 40);
    this.cyanLight.position.set(-6, 5, 6);
    this.scene.add(this.cyanLight);

    this.magentaLight = new THREE.PointLight(0xff00c8, 3.0, 40);
    this.magentaLight.position.set(6, -3, 6);
    this.scene.add(this.magentaLight);
  }

  createCore() {
    // Inner glowing icosahedron
    const coreGeo = new THREE.IcosahedronGeometry(1.8, 2);
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0x0a0f2c,
      emissive: 0x00f5ff,
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.8,
      flatShading: true,
    });
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.scene.add(this.coreMesh);

    // Outer dithered wireframe shell
    const wireGeo = new THREE.IcosahedronGeometry(2.15, 1);
    this.wireMat = new THREE.MeshBasicMaterial({
      color: 0xff00c8,
      wireframe: true,
      transparent: true,
      opacity: 0.75,
    });
    this.wireMesh = new THREE.Mesh(wireGeo, this.wireMat);
    this.scene.add(this.wireMesh);
  }

  createRings() {
    const ringGeo1 = new THREE.TorusGeometry(3.5, 0.045, 16, 100);
    this.ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0.85,
    });
    this.ring1 = new THREE.Mesh(ringGeo1, this.ringMat1);
    this.ring1.rotation.x = Math.PI / 3;
    this.scene.add(this.ring1);

    const ringGeo2 = new THREE.TorusGeometry(4.3, 0.035, 16, 100);
    this.ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x9d4edd,
      transparent: true,
      opacity: 0.75,
    });
    this.ring2 = new THREE.Mesh(ringGeo2, this.ringMat2);
    this.ring2.rotation.y = Math.PI / 4;
    this.scene.add(this.ring2);
  }

  createSpectrumBars() {
    this.barCount = 64;
    this.bars = [];
    this.barGroup = new THREE.Group();

    const barGeo = new THREE.BoxGeometry(0.14, 1, 0.14);
    const radius = 5.4;

    for (let i = 0; i < this.barCount; i++) {
      const t = i / this.barCount;
      const color = new THREE.Color().setHSL(0.5 + t * 0.35, 1.0, 0.55);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
      });

      const bar = new THREE.Mesh(barGeo, mat);
      const angle = t * Math.PI * 2;
      bar.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      bar.lookAt(0, 0, 0);
      this.barGroup.add(bar);
      this.bars.push(bar);
    }

    this.scene.add(this.barGroup);
  }

  createGridAndParticles() {
    // Cyberpunk horizon grid
    const grid = new THREE.GridHelper(60, 40, 0xff00c8, 0x24134d);
    grid.position.y = -4.5;
    this.scene.add(grid);

    // Floating dither particles
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 40;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 40;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.particleMat = new THREE.PointsMaterial({
      color: 0x00f5ff,
      size: 0.12,
      transparent: true,
      opacity: 0.75,
    });

    this.particles = new THREE.Points(particleGeo, this.particleMat);
    this.scene.add(this.particles);
  }

  updateSettings(partial) {
    Object.assign(this.settings, partial);
  }

  handleResize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    if (width === 0 || height === 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  /**
   * Advances the 3D scene by one frame using current audio frequency bands.
   * @param {{ bass: number, mid: number, treble: number, overall: number, spectrum: Uint8Array|null }} bands
   * @param {number} dt Delta time in seconds
   */
  render(bands, dt) {
    const { sensitivity, brightness, speed } = this.settings;
    this.time += dt * speed;

    const bass = Math.min(1.8, bands.bass * sensitivity);
    const mid = Math.min(1.8, bands.mid * sensitivity);
    const treble = Math.min(1.8, bands.treble * sensitivity);

    // Core reacts strongly to bass
    const coreScale = 1 + bass * 0.65;
    this.coreMesh.scale.setScalar(coreScale);
    this.coreMesh.rotation.y += dt * (0.4 + bass * 1.2) * speed;
    this.coreMesh.rotation.x += dt * 0.25 * speed;
    this.coreMat.emissiveIntensity = (0.45 + bass * 1.4) * brightness;

    this.wireMesh.scale.setScalar(1 + bass * 0.85);
    this.wireMesh.rotation.y -= dt * (0.5 + mid * 1.1) * speed;
    this.wireMesh.rotation.z += dt * 0.3 * speed;
    this.wireMat.opacity = Math.min(1, (0.45 + treble * 0.7) * brightness);

    // Rings react to mid-range frequencies
    this.ring1.rotation.z += dt * (0.6 + mid * 1.8) * speed;
    this.ring1.scale.setScalar(1 + mid * 0.35);
    this.ring2.rotation.x -= dt * (0.5 + mid * 1.5) * speed;
    this.ring2.scale.setScalar(1 + treble * 0.3);

    // Radial spectrum bars
    this.barGroup.rotation.y += dt * 0.25 * speed;
    const spectrum = bands.spectrum;
    for (let i = 0; i < this.barCount; i++) {
      const bar = this.bars[i];
      let energy = 0.08;
      if (spectrum) {
        const binIndex = Math.floor((i / this.barCount) * (spectrum.length * 0.7));
        energy = (spectrum[binIndex] / 255) * sensitivity;
      }
      const targetHeight = Math.max(0.2, 0.25 + energy * 4.2);
      bar.scale.y += (targetHeight - bar.scale.y) * 0.28;
      bar.material.opacity = Math.min(1, (0.5 + energy * 0.6) * brightness);
    }

    // Particles & lights react to treble and brightness
    this.particles.rotation.y += dt * (0.08 + treble * 0.4) * speed;
    this.particleMat.opacity = Math.min(1, (0.4 + treble * 0.6) * brightness);
    this.cyanLight.intensity = (2.0 + bass * 4.0) * brightness;
    this.magentaLight.intensity = (2.0 + treble * 4.0) * brightness;

    // Subtle camera drift
    this.camera.position.x = Math.sin(this.time * 0.35) * 1.4;
    this.camera.position.y = 3.2 + Math.cos(this.time * 0.25) * 0.6;
    this.camera.lookAt(0, 0, 0);

    this.renderer.render(this.scene, this.camera);
  }
}
