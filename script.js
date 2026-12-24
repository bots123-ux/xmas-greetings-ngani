(() => {
  'use strict';

  /* =====================================================================
     1. DOM References & Greeting Personalization (with URL hash support)
  ===================================================================== */
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d', { alpha: false });

  const greetingEl = document.getElementById('greeting');
  const displayTitle = document.getElementById('displayTitle');
  const displaySubtitle = document.getElementById('displaySubtitle');
  const displaySignature = document.getElementById('displaySignature');
  const phaseHint = document.getElementById('phaseHint');

  const replayBtn = document.getElementById('replayBtn');
  const wishBtn = document.getElementById('wishBtn');
  const personalizeBtn = document.getElementById('personalizeBtn');
  const audioBtn = document.getElementById('audioBtn');
  const audioLabel = document.getElementById('audioLabel');
  const audioIconOff = document.getElementById('audioIconOff');
  const audioIconOn = document.getElementById('audioIconOn');
  const nextSongBtn = document.getElementById('nextSongBtn');
  const modalBackdrop = document.getElementById('modalBackdrop');
  const inputTitle = document.getElementById('inputTitle');
  const inputSubtitle = document.getElementById('inputSubtitle');
  const inputSignature = document.getElementById('inputSignature');
  const cancelModalBtn = document.getElementById('cancelModalBtn');
  const saveModalBtn = document.getElementById('saveModalBtn');
  const toastEl = document.getElementById('toast');

  const DEFAULT_GREETING = {
    title: 'Merry Christmas',
    subtitle:
      'From ash and starlight, may your winter bloom with warmth, wonder, and magic.',
    signature: 'With warmth — Your Name',
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function applyGreeting(data) {
    displayTitle.textContent = data.title || DEFAULT_GREETING.title;
    displaySubtitle.textContent = data.subtitle || DEFAULT_GREETING.subtitle;
    displaySignature.textContent = data.signature || DEFAULT_GREETING.signature;
  }

  function loadGreetingFromHash() {
    try {
      if (location.hash && location.hash.length > 1) {
        const params = new URLSearchParams(location.hash.slice(1));
        const title = params.get('t');
        const subtitle = params.get('m');
        const signature = params.get('s');
        if (title || subtitle || signature) {
          const data = {
            title: title || DEFAULT_GREETING.title,
            subtitle: subtitle || DEFAULT_GREETING.subtitle,
            signature: signature || DEFAULT_GREETING.signature,
          };
          applyGreeting(data);
          return data;
        }
      }
    } catch (_) {
      // Ignore malformed hash
    }
    applyGreeting(DEFAULT_GREETING);
    return { ...DEFAULT_GREETING };
  }


  /* =====================================================================
     2. Canvas Sizing & Scene Layout
  ===================================================================== */
  let width = 0;
  let height = 0;
  let dpr = 1;
  let treeCenterX = 0;
  let treeBaseY = 0;
  let treeHeight = 0;
  let treeMaxRadius = 0;

  function computeLayout() {
    const isDesktop = width >= 960;
    // Shift tree slightly left on desktop so the greeting message balances on the right
    treeCenterX = isDesktop ? width * 0.34 : width * 0.5;
    treeBaseY = isDesktop ? height * 0.81 : height * 0.66;
    treeHeight = isDesktop
      ? Math.min(height * 0.64, 560)
      : Math.min(height * 0.48, 390);
    treeMaxRadius = treeHeight * 0.44;
  }

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeLayout();
    initStars();
    buildTreeTargets();
  }

  /* =====================================================================
     4. Utility Helpers
  ===================================================================== */
  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOutCubic = (t) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  function lerpColor(c1, c2, t) {
    const r = Math.round(lerp(c1[0], c2[0], t));
    const g = Math.round(lerp(c1[1], c2[1], t));
    const b = Math.round(lerp(c1[2], c2[2], t));
    return `rgb(${r},${g},${b})`;
  }

  /* =====================================================================
     5. Background Stars & Falling Snow
  ===================================================================== */
  let stars = [];
  let snowflakes = [];

  function initStars() {
    const count = Math.floor((width * height) / 9500);
    stars = Array.from({ length: clamp(count, 75, 220) }, () => ({
      x: Math.random() * width,
      y: Math.random() * (height * 0.78),
      r: rand(0.5, 1.8),
      alpha: rand(0.25, 0.9),
      speed: rand(0.5, 2.1),
      phase: Math.random() * Math.PI * 2,
      tint: Math.random() < 0.28 ? '#f5d08a' : '#eaf2ff',
    }));
  }

  function initSnow() {
    const count = width < 768 ? 65 : 115;
    snowflakes = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: rand(0.7, 2.4),
      vx: rand(-0.22, 0.22),
      vy: rand(0.28, 0.95),
      alpha: rand(0.18, 0.62),
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: rand(0.008, 0.024),
    }));
  }

  /* =====================================================================
     2. Christmas Music Box / Celesta Synthesizer (Web Audio API)
  ===================================================================== */
  class ChristmasMusicBox {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this.masterGain = null;
      this.delayNode = null;
      this.stepTimer = null;
      this.currentSongIndex = 0;
      this.currentStep = 0;
      this.onTrackChange = null;

      // Note frequency lookup (Hz)
      this.NOTE = {
        C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
        C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, A4: 440.00, Bb4: 466.16, B4: 493.88,
        C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.00, B5: 987.77,
        C6: 1046.50,
      };

      // Public-domain Christmas carol arrangements: [melodyNote, beats, bassNote]
      this.playlist = [
        {
          title: 'Silent Night',
          tempo: 118, // BPM
          notes: [
            ['G4', 1.5, 'C3'], ['A4', 0.5, null], ['G4', 1, 'G3'], ['E4', 3, 'C3'],
            ['G4', 1.5, 'C3'], ['A4', 0.5, null], ['G4', 1, 'G3'], ['E4', 3, 'C3'],
            ['D5', 2, 'G3'], ['D5', 1, 'B3'], ['B4', 3, 'G3'],
            ['C5', 2, 'C3'], ['C5', 1, 'G3'], ['G4', 3, 'C3'],
            ['A4', 2, 'F3'], ['A4', 1, 'A3'], ['C5', 1.5, 'F3'], ['B4', 0.5, null], ['A4', 1, 'C4'],
            ['G4', 1.5, 'C3'], ['A4', 0.5, null], ['G4', 1, 'G3'], ['E4', 3, 'C3'],
            ['A4', 2, 'F3'], ['A4', 1, 'A3'], ['C5', 1.5, 'F3'], ['B4', 0.5, null], ['A4', 1, 'C4'],
            ['G4', 1.5, 'C3'], ['A4', 0.5, null], ['G4', 1, 'G3'], ['E4', 3, 'C3'],
            ['D5', 2, 'G3'], ['D5', 1, 'B3'], ['F5', 1.5, 'G3'], ['D5', 0.5, null], ['B4', 1, 'D4'],
            ['C5', 3, 'C3'], ['E5', 3, 'G3'],
            ['C5', 1.5, 'C3'], ['G4', 0.5, null], ['E4', 1, 'G3'], ['G4', 1.5, 'G3'], ['F4', 0.5, null], ['D4', 1, 'B3'],
            ['C4', 4.5, 'C3'],
          ],
        },
        {
          title: 'We Wish You a Merry Christmas',
          tempo: 138,
          notes: [
            ['D4', 1, null],
            ['G4', 1, 'G3'], ['G4', 0.5, null], ['A4', 0.5, null], ['G4', 0.5, null], ['Fs4', 0.5, null],
            ['E4', 1, 'C3'], ['E4', 1, null], ['E4', 1, 'C4'],
            ['A4', 1, 'A3'], ['A4', 0.5, null], ['B4', 0.5, null], ['A4', 0.5, null], ['G4', 0.5, null],
            ['Fs4', 1, 'D3'], ['D4', 1, null], ['D4', 1, 'A3'],
            ['B4', 1, 'G3'], ['B4', 0.5, null], ['C5', 0.5, null], ['B4', 0.5, null], ['A4', 0.5, null],
            ['G4', 1, 'E3'], ['E4', 1, null], ['D4', 0.5, null], ['D4', 0.5, null],
            ['E4', 1, 'C3'], ['A4', 1, 'D3'], ['Fs4', 1, null],
            ['G4', 2.5, 'G3'],
            // Refrain
            ['D4', 1, null],
            ['G4', 1, 'G3'], ['G4', 1, null], ['G4', 1, 'B3'],
            ['Fs4', 2, 'D3'], ['Fs4', 1, null],
            ['G4', 1, 'E3'], ['Fs4', 1, null], ['E4', 1, 'C3'],
            ['D4', 2, 'D3'], ['A4', 1, null],
            ['B4', 1, 'G3'], ['A4', 1, null], ['G4', 1, 'C4'],
            ['D5', 1, 'D3'], ['D4', 1, null], ['D4', 0.5, null], ['D4', 0.5, null],
            ['E4', 1, 'C3'], ['A4', 1, 'D3'], ['Fs4', 1, null],
            ['G4', 3.5, 'G3'],
          ],
        },
        {
          title: 'Jingle Bells',
          tempo: 132,
          notes: [
            ['E4', 1, 'C3'], ['E4', 1, 'G3'], ['E4', 2, 'C3'],
            ['E4', 1, 'C3'], ['E4', 1, 'G3'], ['E4', 2, 'C3'],
            ['E4', 1, 'C3'], ['G4', 1, 'G3'], ['C4', 1.5, 'C3'], ['D4', 0.5, null], ['E4', 4, 'C3'],
            ['F4', 1, 'F3'], ['F4', 1, 'A3'], ['F4', 1.5, 'F3'], ['F4', 0.5, null],
            ['F4', 1, 'C3'], ['E4', 1, 'G3'], ['E4', 1, 'C3'], ['E4', 0.5, null], ['E4', 0.5, null],
            ['E4', 1, 'D3'], ['D4', 1, 'A3'], ['D4', 1, 'G3'], ['E4', 1, null], ['D4', 2, 'G3'], ['G4', 2, 'B3'],
            ['E4', 1, 'C3'], ['E4', 1, 'G3'], ['E4', 2, 'C3'],
            ['E4', 1, 'C3'], ['E4', 1, 'G3'], ['E4', 2, 'C3'],
            ['E4', 1, 'C3'], ['G4', 1, 'G3'], ['C4', 1.5, 'C3'], ['D4', 0.5, null], ['E4', 4, 'C3'],
            ['F4', 1, 'F3'], ['F4', 1, 'A3'], ['F4', 1.5, 'F3'], ['F4', 0.5, null],
            ['F4', 1, 'C3'], ['E4', 1, 'G3'], ['E4', 1, 'C3'], ['E4', 0.5, null], ['E4', 0.5, null],
            ['G4', 1, 'G3'], ['G4', 1, 'B3'], ['F4', 1, 'D3'], ['D4', 1, 'G3'], ['C4', 4, 'C3'],
          ],
        },
      ];
    }

    init() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      // Warm low-pass filter so the music box never sounds harsh
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 3400;

      // Subtle algorithmic echo/reverb using feedback delay
      this.delayNode = this.ctx.createDelay();
      this.delayNode.delayTime.value = 0.28;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.28;
      const delayWet = this.ctx.createGain();
      delayWet.gain.value = 0.22;

      this.filter.connect(this.masterGain);
      this.filter.connect(this.delayNode);
      this.delayNode.connect(delayFeedback);
      delayFeedback.connect(this.delayNode);
      this.delayNode.connect(delayWet);
      delayWet.connect(this.masterGain);

      this.masterGain.connect(this.ctx.destination);
    }

    getCurrentTitle() {
      return this.playlist[this.currentSongIndex].title;
    }

    // Gentle celesta / music-box tone: sine fundamental + soft harmonic overtone
    playChime(freq, duration = 2.2, volume = 0.08) {
      if (!this.enabled || !this.ctx || !freq) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const noteGain = this.ctx.createGain();
      const overtoneGain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, now);
      overtoneGain.gain.value = 0.16;

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(volume, now + 0.018);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(noteGain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(noteGain);
      noteGain.connect(this.filter);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + duration + 0.05);
      overtone.stop(now + duration + 0.05);
    }

    // Soft warm bass accompaniment note
    playBass(freq, duration = 2.6, volume = 0.042) {
      if (!this.enabled || !this.ctx || !freq) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.filter);

      osc.start(now);
      osc.stop(now + duration + 0.05);
    }

    playWishArpeggio() {
      if (!this.enabled || !this.ctx) return;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
      notes.forEach((n, i) => {
        setTimeout(() => this.playChime(n, 2.6, 0.055), i * 100);
      });
    }

    scheduleNextStep() {
      clearTimeout(this.stepTimer);
      if (!this.enabled) return;

      const song = this.playlist[this.currentSongIndex];
      const [melodyKey, beats, bassKey] = song.notes[this.currentStep];
      const beatMs = (60 / song.tempo) * 1000;
      const stepMs = beats * beatMs;

      if (melodyKey && this.NOTE[melodyKey]) {
        this.playChime(this.NOTE[melodyKey], Math.max(1.4, (stepMs / 1000) * 1.9), 0.085);
      }
      if (bassKey && this.NOTE[bassKey]) {
        this.playBass(this.NOTE[bassKey], Math.max(1.8, (stepMs / 1000) * 2.4), 0.045);
      }

      this.currentStep++;
      if (this.currentStep >= song.notes.length) {
        this.currentStep = 0;
        this.currentSongIndex = (this.currentSongIndex + 1) % this.playlist.length;
        if (typeof this.onTrackChange === 'function') {
          this.onTrackChange(this.getCurrentTitle());
        }
        // Brief magical pause between carols
        this.stepTimer = setTimeout(() => this.scheduleNextStep(), stepMs + 1400);
      } else {
        this.stepTimer = setTimeout(() => this.scheduleNextStep(), stepMs);
      }
    }

    nextSong() {
      if (!this.enabled) return;
      clearTimeout(this.stepTimer);
      this.currentStep = 0;
      this.currentSongIndex = (this.currentSongIndex + 1) % this.playlist.length;
      if (typeof this.onTrackChange === 'function') {
        this.onTrackChange(this.getCurrentTitle());
      }
      this.scheduleNextStep();
    }

    toggle() {
      this.init();
      if (!this.ctx) {
        showToast('Audio is not supported in this browser.');
        return false;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      this.enabled = !this.enabled;
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(
        this.enabled ? 0.72 : 0,
        now + 0.35
      );
      if (this.enabled) {
        this.scheduleNextStep();
      } else {
        clearTimeout(this.stepTimer);
      }
      return this.enabled;
    }
  }

  const audio = new ChristmasMusicBox();
  audio.onTrackChange = (title) => {
    if (audio.enabled) {
      audioLabel.textContent = title;
    }
  };

  /* =====================================================================
     6. Tree Particle System (Ash -> Evergreen -> Gold Starlight)
  ===================================================================== */
  let treeParticles = [];
  let burstParticles = [];
  let wishRibbons = [];
  let elapsed = 0;
  let starBloom = 0;
  let dissolving = false;
  let dissolveProgress = 0;
  let greetingShown = false;
  const pointer = { x: 0, y: 0, active: false };

  function buildTreeTargets() {
    const particles = [];
    const isMobile = width < 768;
    const bodyCount = isMobile ? 420 : 680;
    const garlandCount = isMobile ? 120 : 200;
    const ornamentCount = isMobile ? 36 : 64;

    const makeParticle = (type, hNorm, theta, rNorm) => {
      const isGold = type === 'garland' || (type === 'ornament' && Math.random() < 0.65);
      const isRose = type === 'ornament' && !isGold && Math.random() < 0.5;
      const startColor = [
        Math.round(rand(155, 195)),
        Math.round(rand(165, 205)),
        Math.round(rand(185, 220)),
      ];
      const endColor =
        type === 'pine'
          ? [Math.round(rand(22, 68)), Math.round(rand(105, 168)), Math.round(rand(76, 128))]
          : isGold
          ? [245, 208, 138]
          : isRose
          ? [232, 180, 166]
          : [255, 245, 220];

      return {
        type,
        hNorm,
        theta,
        rNorm,
        ox: treeCenterX + rand(-treeMaxRadius * 1.15, treeMaxRadius * 1.15),
        oy: treeBaseY + rand(-18, 22),
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        delay: hNorm * 3.8 + rand(0.1, 1.8),
        duration: rand(2.4, 4.2),
        swirlTurns: rand(1.4, 3.2) * (Math.random() < 0.5 ? 1 : -1),
        driftPhase: rand(0, Math.PI * 2),
        driftAmp: rand(12, 34),
        twinklePhase: rand(0, Math.PI * 2),
        twinkleSpeed: rand(1.2, 3.8),
        baseSize:
          type === 'ornament'
            ? rand(2.0, 3.6)
            : type === 'garland'
            ? rand(1.3, 2.3)
            : rand(1.0, 2.1),
        startColor,
        endColor,
        ignite: 0,
      };
    };

    // 1. Evergreen pine dust body
    for (let i = 0; i < bodyCount; i++) {
      // Slight bias toward lower fuller half of the tree
      const hNorm = Math.pow(Math.random(), 0.78) * 0.96;
      const theta = Math.random() * Math.PI * 2;
      const rNorm = Math.sqrt(Math.random()) * 0.98 + 0.04;
      particles.push(makeParticle('pine', hNorm, theta, rNorm));
    }

    // 2. Delicate spiraling garland ribbons
    const ribbons = 3;
    for (let i = 0; i < garlandCount; i++) {
      const ribbonIdx = i % ribbons;
      const t = i / garlandCount;
      const hNorm = t * 0.92 + 0.02;
      const theta =
        t * Math.PI * 9.5 + (ribbonIdx * (Math.PI * 2)) / ribbons;
      particles.push(makeParticle('garland', hNorm, theta, 1.02));
    }

    // 3. Glowing fairy lights & warm ornaments
    for (let i = 0; i < ornamentCount; i++) {
      const hNorm = 0.06 + (i / ornamentCount) * 0.84;
      const theta = i * 2.39996 + rand(-0.2, 0.2); // golden angle spread
      particles.push(makeParticle('ornament', hNorm, theta, 1.01));
    }

    treeParticles = particles;
  }

  /* =====================================================================
     7. Interactive Bursts & "Make a Wish" Golden Ribbon
  ===================================================================== */
  function spawnEmberBurst(x, y, count = 28) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = rand(0.6, 3.8);
      const isGold = Math.random() < 0.72;
      burstParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - rand(0.4, 1.6),
        life: 1,
        decay: rand(0.008, 0.019),
        size: rand(1.1, 3.2),
        color: isGold ? '#f5d08a' : '#c8d2e2',
      });
    }
  }

  function launchWishRibbon() {
    const starY = treeBaseY - treeHeight - 16;
    const startX = treeCenterX + rand(-treeMaxRadius * 0.6, treeMaxRadius * 0.6);
    wishRibbons.push({
      progress: 0,
      speed: 0.34,
      startX,
      startY: treeBaseY + 20,
      targetX: treeCenterX,
      targetY: starY,
      trail: [],
      burstDone: false,
    });
    audio.playWishArpeggio();
  }

  function replayTransformation() {
    dissolving = true;
    dissolveProgress = 0;
    greetingShown = false;
    greetingEl.classList.remove('visible');
    phaseHint.classList.remove('show');
    showToast('Replaying the transformation...');
  }

  /* =====================================================================
     8. Drawing Layers (Sky, Aurora, Snow, Tree, Star)
  ===================================================================== */
  function drawBackground(time) {
    // Deep velvet midnight winter sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#03060f');
    sky.addColorStop(0.5, '#070f21');
    sky.addColorStop(0.84, '#0f1c33');
    sky.addColorStop(1, '#142236');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Soft warm moonlight / aurora glow near the horizon behind the tree
    const aurora = ctx.createRadialGradient(
      treeCenterX,
      treeBaseY - treeHeight * 0.12,
      treeMaxRadius * 0.1,
      treeCenterX,
      treeBaseY - treeHeight * 0.1,
      treeHeight * 1.15
    );
    const pulse = 0.08 + Math.sin(time * 0.5) * 0.02;
    aurora.addColorStop(0, `rgba(245, 208, 138, ${pulse + 0.06})`);
    aurora.addColorStop(0.35, `rgba(42, 108, 102, ${pulse * 0.85})`);
    aurora.addColorStop(0.7, 'rgba(18, 36, 62, 0.12)');
    aurora.addColorStop(1, 'rgba(4, 7, 17, 0)');
    ctx.fillStyle = aurora;
    ctx.fillRect(0, 0, width, height);

    // Subtle twinkling stars
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const twinkle =
        0.55 + 0.45 * Math.sin(time * s.speed + s.phase);
      ctx.globalAlpha = s.alpha * twinkle;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Soft dark snowy ground silhouette
    const ground = ctx.createLinearGradient(0, treeBaseY - 12, 0, height);
    ground.addColorStop(0, 'rgba(14, 22, 36, 0.0)');
    ground.addColorStop(0.28, 'rgba(16, 26, 44, 0.55)');
    ground.addColorStop(1, 'rgba(8, 13, 24, 0.92)');
    ctx.fillStyle = ground;
    ctx.beginPath();
    ctx.moveTo(0, treeBaseY + 26);
    ctx.quadraticCurveTo(
      treeCenterX,
      treeBaseY - 14,
      width,
      treeBaseY + 28
    );
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Subtle ember hearth glow on the snow beneath the tree
    const baseGlow = ctx.createRadialGradient(
      treeCenterX,
      treeBaseY + 6,
      6,
      treeCenterX,
      treeBaseY + 6,
      treeMaxRadius * 1.4
    );
    baseGlow.addColorStop(0, 'rgba(245, 208, 138, 0.14)');
    baseGlow.addColorStop(0.5, 'rgba(230, 168, 85, 0.04)');
    baseGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = baseGlow;
    ctx.beginPath();
    ctx.ellipse(
      treeCenterX,
      treeBaseY + 8,
      treeMaxRadius * 1.45,
      28,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  function drawSnow() {
    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];
      f.wobble += f.wobbleSpeed;
      f.x += f.vx + Math.sin(f.wobble) * 0.25;
      f.y += f.vy;

      // Gentle breeze repulsion near pointer
      if (pointer.active) {
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < 11000 && distSq > 1) {
          const force = (1 - distSq / 11000) * 1.4;
          const inv = 1 / Math.sqrt(distSq);
          f.x += dx * inv * force;
          f.y += dy * inv * force * 0.5;
        }
      }

      if (f.y > height + 6) {
        f.y = -6;
        f.x = Math.random() * width;
      }
      if (f.x < -10) f.x = width + 10;
      if (f.x > width + 10) f.x = -10;

      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = '#edf3fc';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* =====================================================================
     8b. Santa & Dancing Reindeer Silhouette in the Midnight Sky
  ===================================================================== */
  const santaState = {
    x: -360,
    y: 0,
    speed: 44, // gentle glide speed in px/s
    trail: [],
  };

  function drawReindeer(rx, ry, phase, isRudolph) {
    // Joyful dancing bounce & gentle tilt
    const bounceY = Math.sin(phase * 2.2) * 5.5;
    const tilt = Math.sin(phase * 2.2 + 0.6) * 0.14;
    const legSwing = Math.sin(phase * 2.2) * 7;

    ctx.save();
    ctx.translate(rx, ry + bounceY);
    ctx.rotate(tilt);

    // Soft golden rim glow silhouette
    ctx.fillStyle = 'rgba(18, 28, 48, 0.88)';
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.42)';
    ctx.lineWidth = 1.2;

    // Body
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 7.5, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tail
    ctx.beginPath();
    ctx.arc(-14, -2, 3, 0, Math.PI * 2);
    ctx.fill();

    // Neck & Head
    ctx.beginPath();
    ctx.moveTo(9, -3);
    ctx.quadraticCurveTo(15, -13, 19, -18);
    ctx.lineTo(24, -15);
    ctx.quadraticCurveTo(19, -6, 13, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head ellipse
    ctx.beginPath();
    ctx.ellipse(21, -18, 6.5, 4, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Dancing legs (4)
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(18, 28, 48, 0.92)';
    const drawLeg = (lx, ly, dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + dx, ly + dy);
      ctx.stroke();
    };
    drawLeg(-9, 5, -6 - legSwing * 0.7, 13);
    drawLeg(-5, 6, -2 + legSwing * 0.6, 13);
    drawLeg(7, 5, 5 + legSwing * 0.7, 13);
    drawLeg(10, 4, 9 - legSwing * 0.6, 12);

    // Antlers
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(19, -21);
    ctx.lineTo(15, -31);
    ctx.moveTo(16.5, -26);
    ctx.lineTo(12, -28);
    ctx.moveTo(16, -28);
    ctx.lineTo(19, -32);
    ctx.moveTo(21, -21);
    ctx.lineTo(22, -30);
    ctx.stroke();

    // Rudolph's glowing red nose
    if (isRudolph) {
      ctx.save();
      const noseGlow = ctx.createRadialGradient(27.5, -17, 0.5, 27.5, -17, 9);
      noseGlow.addColorStop(0, 'rgba(255, 95, 95, 1)');
      noseGlow.addColorStop(0.35, 'rgba(255, 60, 60, 0.55)');
      noseGlow.addColorStop(1, 'rgba(255, 60, 60, 0)');
      ctx.fillStyle = noseGlow;
      ctx.beginPath();
      ctx.arc(27.5, -17, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath();
      ctx.arc(27.5, -17, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    return { x: rx, y: ry + bounceY };
  }

  function drawSantaAndReindeer(dt, time) {
    santaState.x += santaState.speed * dt;
    const baseY = height * (width < 768 ? 0.16 : 0.21);
    const waveY = baseY + Math.sin(time * 0.9) * 14;

    // Loop smoothly across the sky
    if (santaState.x > width + 320) {
      santaState.x = -340;
      santaState.trail.length = 0;
    }

    // Leave a subtle golden stardust trail behind the sleigh
    if (Math.random() < 0.65) {
      santaState.trail.push({
        x: santaState.x - 18,
        y: waveY + 6 + rand(-6, 6),
        life: 1,
        size: rand(1.0, 2.4),
      });
    }

    // Draw stardust trail
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = santaState.trail.length - 1; i >= 0; i--) {
      const t = santaState.trail[i];
      t.life -= dt * 0.65;
      if (t.life <= 0) {
        santaState.trail.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = t.life * 0.55;
      ctx.fillStyle = '#f5d08a';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.size * t.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Scale down nicely on mobile screens
    const scale = width < 768 ? 0.72 : 0.95;
    ctx.save();
    ctx.translate(santaState.x, waveY);
    ctx.scale(scale, scale);

    // Sleigh bounce
    const sleighY = Math.sin(time * 2.2) * 3.5;

    // 4 Dancing Reindeer leading the sleigh
    const r1 = drawReindeer(72, -2, time * 2.6, false);
    const r2 = drawReindeer(126, -6, time * 2.6 + 0.9, false);
    const r3 = drawReindeer(180, -2, time * 2.6 + 1.8, false);
    const r4 = drawReindeer(234, -8, time * 2.6 + 2.7, true);

    // Glowing golden reins connecting sleigh to each dancing reindeer
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.36)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(22, sleighY - 6);
    ctx.quadraticCurveTo(46, sleighY + 6, r1.x - 8, r1.y - 2);
    ctx.lineTo(r2.x - 8, r2.y - 2);
    ctx.lineTo(r3.x - 8, r3.y - 2);
    ctx.lineTo(r4.x - 8, r4.y - 2);
    ctx.stroke();
    ctx.restore();

    // Santa's Sleigh silhouette
    ctx.save();
    ctx.translate(0, sleighY);

    // Runners
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-28, 15);
    ctx.lineTo(18, 15);
    ctx.quadraticCurveTo(28, 15, 30, 5);
    ctx.stroke();

    // Sleigh body
    ctx.fillStyle = 'rgba(24, 34, 56, 0.94)';
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-24, -4);
    ctx.lineTo(-18, 11);
    ctx.lineTo(16, 11);
    ctx.quadraticCurveTo(24, 2, 22, -7);
    ctx.quadraticCurveTo(10, -1, 0, -2);
    ctx.quadraticCurveTo(-14, -4, -24, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gift sack behind Santa
    ctx.fillStyle = 'rgba(30, 22, 28, 0.95)';
    ctx.beginPath();
    ctx.arc(-13, -10, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 208, 138, 0.35)';
    ctx.stroke();

    // Santa figure (joyfully bobbing & waving!)
    const waveArm = Math.sin(time * 6.5) * 0.45;
    // Coat torso
    ctx.fillStyle = 'rgba(130, 28, 36, 0.9)';
    ctx.beginPath();
    ctx.ellipse(2, -11, 8, 9, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Santa head
    ctx.fillStyle = 'rgba(245, 220, 198, 0.95)';
    ctx.beginPath();
    ctx.arc(4, -22, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy beard
    ctx.fillStyle = 'rgba(245, 248, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(5.5, -19.5, 3.8, 0, Math.PI);
    ctx.fill();

    // Santa hat
    ctx.fillStyle = 'rgba(165, 32, 42, 0.95)';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(8, -24);
    ctx.lineTo(-2, -32);
    ctx.closePath();
    ctx.fill();
    // Hat pom-pom
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-2.5, -32, 2, 0, Math.PI * 2);
    ctx.fill();

    // Waving arm
    ctx.save();
    ctx.translate(6, -15);
    ctx.rotate(-0.8 + waveArm);
    ctx.strokeStyle = 'rgba(155, 32, 42, 0.95)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10, -4);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  function drawBethlehemStar(time) {
    if (starBloom <= 0.005) return;
    const sx = treeCenterX;
    const sy = treeBaseY - treeHeight - 16;
    const pulse = 1 + Math.sin(time * 2.2) * 0.08;
    const s = easeInOutCubic(clamp(starBloom, 0, 1)) * pulse;

    ctx.save();
    ctx.translate(sx, sy);

    // Radiant halo
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 74 * s);
    halo.addColorStop(0, 'rgba(255, 248, 224, 0.92)');
    halo.addColorStop(0.2, 'rgba(245, 208, 138, 0.52)');
    halo.addColorStop(0.55, 'rgba(232, 170, 88, 0.14)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 74 * s, 0, Math.PI * 2);
    ctx.fill();

    // 4-point crisp elongated star rays
    ctx.fillStyle = '#fff9e6';
    ctx.shadowColor = 'rgba(245, 208, 138, 0.9)';
    ctx.shadowBlur = 18;

    const drawRay = (len, thick) => {
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.quadraticCurveTo(thick, -thick, len, 0);
      ctx.quadraticCurveTo(thick, thick, 0, len);
      ctx.quadraticCurveTo(-thick, thick, -len, 0);
      ctx.quadraticCurveTo(-thick, -thick, 0, -len);
      ctx.closePath();
      ctx.fill();
    };

    drawRay(26 * s, 3.6 * s);
    ctx.save();
    ctx.rotate(Math.PI / 4);
    ctx.globalAlpha = 0.72;
    drawRay(13 * s, 2.2 * s);
    ctx.restore();

    // Bright core
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function updateAndDrawTree(dt, time) {
    const len = treeParticles.length;

    // Subtle living shimmer rotation speed after tree forms
    const slowSway = time * 0.14;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < len; i++) {
      const p = treeParticles[i];

      // Compute formation progress [0..1]
      let t;
      if (dissolving) {
        t = clamp(1 - dissolveProgress * 1.15 - p.hNorm * 0.18, 0, 1);
      } else {
        t = clamp((elapsed - p.delay) / p.duration, 0, 1);
      }

      const eased = easeInOutCubic(t);
      p.ignite = eased;

      // Target position with very gentle living breath sway
      const boughWave = Math.sin(p.hNorm * Math.PI * 10) * 0.08 * (1 - p.hNorm);
      const coneRadius =
        Math.pow(1 - p.hNorm, 0.92) * treeMaxRadius * (1 + boughWave);
      const angle = p.theta + slowSway * 0.12;
      const r = coneRadius * p.rNorm;
      const finalX = treeCenterX + Math.cos(angle) * r;
      const finalY = treeBaseY - p.hNorm * treeHeight;

      // During Phase 1 (before formation), drift softly upward like ash
      const ashRise = clamp(elapsed * 0.5, 0, 1);
      const ashX =
        p.ox + Math.sin(time * 0.9 + p.driftPhase) * p.driftAmp * ashRise;
      const ashY =
        p.oy - ashRise * rand(0.01, 0.02) - (p.hNorm * 130 + 25) * ashRise;

      // Spiral inward while transitioning from ash to tree position
      const swirlRadius = (1 - eased) * (42 + p.hNorm * 35);
      const swirlAngle = (1 - eased) * p.swirlTurns * Math.PI;

      let targetX = lerp(ashX, finalX, eased) + Math.cos(swirlAngle) * swirlRadius;
      let targetY = lerp(ashY, finalY, eased) + Math.sin(swirlAngle) * swirlRadius * 0.32;

      // Dissolve drifts outward and upward like dying embers
      if (dissolving) {
        targetX += Math.sin(p.driftPhase + dissolveProgress * 4) * dissolveProgress * 120;
        targetY -= dissolveProgress * (80 + p.hNorm * 120);
      }

      // Smooth breeze interaction with mouse/touch
      if (pointer.active) {
        const dx = targetX + p.vx - pointer.x;
        const dy = targetY + p.vy - pointer.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < 12000 && dSq > 1) {
          const push = (1 - dSq / 12000) * 1.9;
          const inv = 1 / Math.sqrt(dSq);
          p.vx += dx * inv * push;
          p.vy += dy * inv * push;
        }
      }

      // Spring damping back to target position
      p.vx *= 0.88;
      p.vy *= 0.88;
      p.x = targetX + p.vx;
      p.y = targetY + p.vy;

      // Twinkle & alpha
      const twinkle =
        0.65 + 0.35 * Math.sin(time * p.twinkleSpeed + p.twinklePhase);
      const depthAlpha = 0.72 + (Math.sin(angle) + 1) * 0.14;
      const fadeIn = clamp(elapsed / 1.4, 0, 1);
      const alpha =
        (p.type === 'ornament' ? 0.92 : p.type === 'garland' ? 0.82 : 0.68) *
        twinkle *
        depthAlpha *
        fadeIn *
        (dissolving ? clamp(1 - dissolveProgress, 0, 1) : 1);

      if (alpha <= 0.02) continue;

      // Color ignites from muted ash silver to emerald/gold magic
      ctx.fillStyle = lerpColor(p.startColor, p.endColor, eased);
      ctx.globalAlpha = alpha;

      const size = p.baseSize * (0.75 + eased * 0.35);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();

      // Soft bloom halo on ornaments and bright garland beads
      if (p.type === 'ornament' && eased > 0.65) {
        ctx.globalAlpha = alpha * 0.24 * eased;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function updateAndDrawBursts() {
    if (!burstParticles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const b = burstParticles[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vx *= 0.97;
      b.vy *= 0.97;
      b.vy -= 0.015; // warm ember buoyancy
      b.life -= b.decay;

      if (b.life <= 0) {
        burstParticles.splice(i, 1);
        continue;
      }

      ctx.globalAlpha = b.life * 0.9;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size * b.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function updateAndDrawWishes(dt) {
    if (!wishRibbons.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = wishRibbons.length - 1; i >= 0; i--) {
      const w = wishRibbons[i];
      w.progress += w.speed * dt;
      const t = clamp(w.progress, 0, 1);
      const eased = easeInOutCubic(t);

      const spiralR = (1 - eased) * treeMaxRadius * 0.9;
      const angle = eased * Math.PI * 5.2;
      const x =
        lerp(w.startX, w.targetX, eased) + Math.cos(angle) * spiralR;
      const y = lerp(w.startY, w.targetY, eased);

      if (t < 1) {
        w.trail.push({ x, y, life: 1 });
        if (Math.random() < 0.7) {
          burstParticles.push({
            x: x + rand(-4, 4),
            y: y + rand(-4, 4),
            vx: rand(-0.4, 0.4),
            vy: rand(-0.7, 0.2),
            life: 0.9,
            decay: rand(0.018, 0.032),
            size: rand(1.2, 2.4),
            color: '#f5d08a',
          });
        }
      } else if (!w.burstDone) {
        w.burstDone = true;
        spawnEmberBurst(w.targetX, w.targetY, 44);
      }

      for (let j = w.trail.length - 1; j >= 0; j--) {
        const pt = w.trail[j];
        pt.life -= dt * 1.1;
        if (pt.life <= 0) {
          w.trail.splice(j, 1);
          continue;
        }
        ctx.globalAlpha = pt.life * 0.75;
        ctx.fillStyle = '#ffe5a8';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.6 * pt.life, 0, Math.PI * 2);
        ctx.fill();
      }

      if (w.burstDone && w.trail.length === 0) {
        wishRibbons.splice(i, 1);
      }
    }
    ctx.restore();
  }

  /* =====================================================================
     9. Main Animation Loop
  ===================================================================== */
  let lastTime = performance.now();

  function animate(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const time = now * 0.001;

    if (dissolving) {
      dissolveProgress += dt * 0.68;
      starBloom = clamp(starBloom - dt * 1.1, 0, 1);
      if (dissolveProgress >= 1.15) {
        dissolving = false;
        dissolveProgress = 0;
        elapsed = 0;
        buildTreeTargets();
      }
    } else {
      elapsed += dt;
      // Phase 3: Star blooms gently once the tree body has mostly formed
      if (elapsed > 8.4) {
        starBloom = clamp((elapsed - 8.4) / 2.2, 0, 1);
      }
      // Reveal the greeting message gracefully
      if (elapsed > 9.4 && !greetingShown) {
        greetingShown = true;
        greetingEl.classList.add('visible');
        phaseHint.classList.add('show');
      }
    }

    drawBackground(time);
    drawSantaAndReindeer(dt, time);
    drawSnow();
    updateAndDrawTree(dt, time);
    drawBethlehemStar(time);
    updateAndDrawWishes(dt);
    updateAndDrawBursts();

    requestAnimationFrame(animate);
  }

  /* =====================================================================
     10. Event Listeners & Interactions
  ===================================================================== */
  window.addEventListener('resize', resizeCanvas);

  const updatePointer = (x, y) => {
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
  };

  canvas.addEventListener('pointermove', (e) => {
    updatePointer(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointerleave', () => {
    pointer.active = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    updatePointer(e.clientX, e.clientY);
    spawnEmberBurst(e.clientX, e.clientY, 32);
  });

  replayBtn.addEventListener('click', replayTransformation);

  wishBtn.addEventListener('click', () => {
    launchWishRibbon();
    showToast('Your wish rises to the star...');
  });

  audioBtn.addEventListener('click', () => {
    const isOn = audio.toggle();
    audioBtn.setAttribute('aria-pressed', String(isOn));
    audioBtn.classList.toggle('active', isOn);
    audioBtn.classList.toggle('playing', isOn);
    audioLabel.textContent = isOn ? audio.getCurrentTitle() : 'Play Music';
    audioIconOn.style.display = isOn ? 'block' : 'none';
    audioIconOff.style.display = isOn ? 'none' : 'block';
    nextSongBtn.style.display = isOn ? 'inline-flex' : 'none';
  });

  nextSongBtn.addEventListener('click', () => {
    audio.nextSong();
    showToast(`Now playing: ${audio.getCurrentTitle()}`);
  });

  // Personalize Modal

  // Boot scene
  resizeCanvas();
  initSnow();
  requestAnimationFrame(animate);
})();