(() => {
  const LEVELS = [
    { id: 1, name: "I. Kindling", meta: "Beginner • 2 rheostat nodes • 2 belts • No hazards", spawnRate: 1.5, maxSparks: 5, life: 9, hazards: false, nodeCount: 2, beltCount: 2, beltMult: 1.0 },
    { id: 2, name: "II. Bellows", meta: "3 belts • Faster materials • Collision challenges", spawnRate: 1.25, maxSparks: 6, life: 7.5, hazards: true, nodeCount: 0, beltCount: 3, beltMult: 1.25 },
    { id: 3, name: "III. Temper", meta: "3 belts • Hot steel • Faster hazards", spawnRate: 1.0, maxSparks: 7, life: 6.2, hazards: true, nodeCount: 0, beltCount: 3, beltMult: 1.45 },
    { id: 4, name: "IV. Quench", meta: "3 belts • Rapid flow • Heavy traffic", spawnRate: 0.8, maxSparks: 8, life: 5.0, hazards: true, nodeCount: 0, beltCount: 3, beltMult: 1.7 },
    { id: 5, name: "V. Masterwork", meta: "Ultimate • 4 rheostats • Fast belts • Auto-mirrors • All hazards", spawnRate: 0.65, maxSparks: 9, life: 4.2, hazards: true, nodeCount: 4, beltCount: 3, beltMult: 2.1, autoMirrors: true },
  ];

  const DEFAULT_SETTINGS = {
    glow: 1,
    speed: 1,
    beltSpeed: 1,
    grid: true,
    reducedMotion: false,
  };

  // DOM references
  const hudEl = document.getElementById("hud");
  const canvasWrap = document.getElementById("canvas-wrap");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const levelBadgeEl = document.getElementById("level-badge");
  const scoreEl = document.getElementById("score");
  const livesEl = document.getElementById("lives");
  const timerEl = document.getElementById("timer");
  const resistanceValueEl = document.getElementById("resistance-value");
  const resistanceSliderEl = document.getElementById("resistance-slider");
  const resDecBtn = document.getElementById("res-dec");
  const resIncBtn = document.getElementById("res-inc");
  const resistanceFillEl = document.getElementById("resistance-fill");
  const resistanceBarWrapEl = document.getElementById("resistance-bar-wrap");
  const sizeReadoutEl = document.getElementById("size-readout");
  const audioBtn = document.getElementById("btn-audio");
  const menuBtn = document.getElementById("btn-menu");
  const pauseBtn = document.getElementById("toggle-pause");
  const restartBtn = document.getElementById("btn-restart");

  const menuLayer = document.getElementById("menu-layer");
  const panels = {
    main: document.getElementById("panel-main"),
    levels: document.getElementById("panel-levels"),
    settings: document.getElementById("panel-settings"),
    instructions: document.getElementById("panel-instructions"),
  };
  const selectedLevelLabel = document.getElementById("selected-level-label");
  const levelGrid = document.getElementById("level-grid");

  const setGlowInput = document.getElementById("set-glow");
  const setSpeedInput = document.getElementById("set-speed");
  const setBeltSpeedInput = document.getElementById("set-belt-speed");
  const setGridInput = document.getElementById("set-grid");
  const setReducedInput = document.getElementById("set-reduced");

  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlaySubtitleEl = document.getElementById("overlay-subtitle");
  const overlayActionBtn = document.getElementById("overlay-action");
  const overlayMenuBtn = document.getElementById("overlay-menu");
  const switchConsoleEl = document.getElementById("switch-console");
  const switchButtons = document.querySelectorAll(".mech-switch");

  // Responsive canvas dimensions
  let width = 800;
  let height = 600;
  let dpr = 1;

  // App state
  let mode = "menu"; // "menu" | "playing"
  let paused = false;
  let score = 0;
  let lives = 3;
  const maxLives = 3;
  let elapsedTime = 0;
  let resistance = 50;
  let selectedLevel = LEVELS[0];
  let unlockedLevel = loadUnlockedLevel();
  let progress = loadProgress();
  let settings = loadSettings();
  let lastTime = 0;
  let spawnTimer = 0;
  let glowPhase = 0;

  const keys = new Set();
  const pointer = { active: false, x: 0, y: 0 };

  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 22,
    baseSpeed: 340,
    accel: 1850,
    friction: 11,
    facing: 1,
    animTime: 0,
    speedRatio: 0,
    dashCooldown: 0,
    dashTimer: 0,
    hammerStrike: 0,
  };

  let sparks = [];
  let powerUps = [];
  let hazards = [];
  let smokeClouds = [];
  let fireZones = [];
  let pistons = [];
  let boss = null;
  let bossOrbs = [];
  let shockwaves = [];
  let rheostatNodes = [];
  let particles = [];
  let ambientEmbers = [];
  let steamPuffs = [];
  let conveyorOffset = 0;
  let upperConveyorOffset = 0;
  let midConveyorOffset = 0;
  let powerUpTimer = 8.0;
  let shieldTimer = 0;
  let slowTimer = 0;
  let hazardTimer = 2.0;
  let draftTimer = 5.5;
  let activeDraft = null; // { dir: 1|-1, warn: number, life: number, y: number, bandH: number }
  let smokeTimer = 4.0;
  let autoMirrorTimer = 4.5;
  let shakeTime = 0;
  let shakeIntensity = 0;
  let invulnTimer = 0;
  let gameOver = false;

  const switches = {
    bellows: true,
    belts: true,
    vent: false,
  };

  // Three forged mirror panels paired with the mechanical switches (rotate +45 deg per toggle)
  const mirrors = [
    { key: "bellows", rx: 0.16, ry: 0.44, angle: 0, targetAngle: 0 },
    { key: "belts", rx: 0.5, ry: 0.34, angle: 0, targetAngle: 0 },
    { key: "vent", rx: 0.84, ry: 0.44, angle: 0, targetAngle: 0 },
  ];

  let audioCtx = null;
  let audioMuted = false;
  let ambientNodes = null;
  let victory = false;

  function ensureAudio() {
    if (audioMuted) return null;
    try {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return null;
      if (!audioCtx) audioCtx = new AudioContextCtor();
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    } catch {
      return null;
    }
  }

  function startAmbientAudio() {
    const ac = ensureAudio();
    if (!ac || ambientNodes) return;
    try {
      // Soft furnace noise bed
      const bufSize = ac.sampleRate * 2;
      const buf = ac.createBuffer(1, bufSize, ac.sampleRate);
      const data = buf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
        data[i] *= 2.4;
      }
      const noise = ac.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 260;

      const noiseGain = ac.createGain();
      noiseGain.gain.value = 0.07;

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ac.destination);
      noise.start();

      // Subtle warm forge drone chord (D2 + A2 harmonic pad)
      const drone = ac.createOscillator();
      drone.type = "triangle";
      drone.frequency.value = 73.42; // D2
      const droneGain = ac.createGain();
      droneGain.gain.value = 0.025;
      drone.connect(droneGain);
      droneGain.connect(ac.destination);
      drone.start();

      const fifth = ac.createOscillator();
      fifth.type = "sine";
      fifth.frequency.value = 110.0; // A2
      const fifthGain = ac.createGain();
      fifthGain.gain.value = 0.015;
      fifth.connect(fifthGain);
      fifthGain.connect(ac.destination);
      fifth.start();

      // Gentle breathing LFO on the furnace lowpass filter
      const lfo = ac.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.22;
      const lfoGain = ac.createGain();
      lfoGain.gain.value = 75;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();

      ambientNodes = { noise, noiseGain, drone, droneGain, fifth, fifthGain, lfo };
    } catch {
      // ignore audio init errors
    }
  }

  function setAudioMuted(nextMuted) {
    audioMuted = nextMuted;
    audioBtn.textContent = audioMuted ? "Sound: Off" : "Sound: On";
    if (ambientNodes && audioCtx) {
      ambientNodes.noiseGain.gain.setTargetAtTime(audioMuted ? 0 : 0.07, audioCtx.currentTime, 0.15);
      ambientNodes.droneGain.gain.setTargetAtTime(audioMuted ? 0 : 0.025, audioCtx.currentTime, 0.15);
      ambientNodes.fifthGain.gain.setTargetAtTime(audioMuted ? 0 : 0.015, audioCtx.currentTime, 0.15);
    }
  }

  function playSparkSound() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33 + selectedLevel.id * 45, now);
      osc.frequency.exponentialRampToValueAtTime(880 + selectedLevel.id * 60, now + 0.09);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } catch {
      // ignore
    }
  }

  function playPowerUpSound() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const start = ac.currentTime + i * 0.055;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.09, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(start);
        osc.stop(start + 0.17);
      });
    } catch {
      // ignore
    }
  }

  function playDashSound() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(90, now + 0.12);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } catch {
      // ignore
    }
  }

  function playGameOverSound() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      [261.63, 220, 174.61].forEach((freq, i) => {
        const start = ac.currentTime + i * 0.14;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.08, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
    } catch {
      // ignore
    }
  }

  function playLevelStartSound() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const base = 220 + selectedLevel.id * 28;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.5, now + 0.18);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {
      // ignore
    }
  }

  function playSwitchSound(isOn) {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = isOn ? "triangle" : "square";
      osc.frequency.setValueAtTime(isOn ? 520 : 280, now);
      osc.frequency.exponentialRampToValueAtTime(isOn ? 180 : 95, now + 0.065);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {
      // Audio unavailable or blocked
    }
  }

  function playCollisionSound() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } catch {
      // ignore
    }
  }

  function playVictorySound() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const notes = [293.66, 369.99, 440, 587.33]; // D4 F#4 A4 D5
      notes.forEach((freq, idx) => {
        const start = ac.currentTime + idx * 0.1;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.12, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(start);
        osc.stop(start + 0.38);
      });
    } catch {
      // ignore
    }
  }

  function loadProgress() {
    try {
      const raw = JSON.parse(localStorage.getItem("ember-rheostat-progress") || "{}");
      return {
        highScores: raw.highScores || {},
        completed: raw.completed || {},
      };
    } catch {
      return { highScores: {}, completed: {} };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem("ember-rheostat-progress", JSON.stringify(progress));
    } catch {
      // ignore
    }
  }

  function loadUnlockedLevel() {
    try {
      const val = parseInt(localStorage.getItem("ember-rheostat-unlocked") || "1", 10);
      return Number.isFinite(val) ? Math.max(1, Math.min(LEVELS.length, val)) : 1;
    } catch {
      return 1;
    }
  }

  function saveUnlockedLevel() {
    try {
      localStorage.setItem("ember-rheostat-unlocked", String(unlockedLevel));
    } catch {
      // ignore storage errors
    }
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem("ember-rheostat-settings") || "{}");
      return { ...DEFAULT_SETTINGS, ...saved };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem("ember-rheostat-settings", JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }

  function syncSettingsUI() {
    setGlowInput.value = String(settings.glow);
    setSpeedInput.value = String(settings.speed);
    setBeltSpeedInput.value = String(settings.beltSpeed);
    setGridInput.checked = Boolean(settings.grid);
    setReducedInput.checked = Boolean(settings.reducedMotion);
  }

  function renderLevelCards() {
    levelGrid.innerHTML = "";
    for (const lvl of LEVELS) {
      const locked = lvl.id > unlockedLevel;
      const card = document.createElement("button");
      card.type = "button";
      card.disabled = locked;
      card.className =
        "level-card" +
        (lvl.id === selectedLevel.id ? " selected" : "") +
        (locked ? " locked" : "");
      const best = progress.highScores[lvl.id] || 0;
      const done = Boolean(progress.completed[lvl.id]);
      const badge = done ? "★ " : "";
      const bestText = best > 0 ? ` • Best: ${best}` : "";
      const metaText = locked ? "Locked • Complete previous trial" : lvl.meta + bestText;
      card.innerHTML = `<span class="lvl-name">${locked ? "🔒 " : badge}${lvl.name}</span><span class="lvl-meta">${metaText}</span>`;
      if (!locked) {
        card.addEventListener("click", () => {
          selectedLevel = lvl;
          selectedLevelLabel.textContent = lvl.name;
          renderLevelCards();
        });
      }
      levelGrid.appendChild(card);
    }
    selectedLevelLabel.textContent = selectedLevel.name;
  }

  function showPanel(name) {
    Object.values(panels).forEach((p) => p.classList.remove("active"));
    panels[name]?.classList.add("active");
  }

  function openMenu() {
    mode = "menu";
    paused = false;
    keys.clear();
    pointer.active = false;
    hudEl.classList.add("hidden");
    switchConsoleEl.classList.add("hidden");
    overlayEl.classList.add("hidden");
    menuLayer.classList.remove("hidden");
    showPanel("main");
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getResistanceBeltMultiplier() {
    // Higher resistance slows the conveyor belts (0 Ω -> 1.8x, 50 Ω -> 0.98x, 100 Ω -> 0.15x)
    return 1.8 - (clamp(resistance, 0, 100) / 100) * 1.65;
  }

  function updateHUD() {
    levelBadgeEl.textContent = `${selectedLevel.id}`;
    scoreEl.textContent = `${score}`;
    timerEl.textContent = formatTime(elapsedTime);

    const roundedRes = Math.round(clamp(resistance, 0, 100));
    const resMult = getResistanceBeltMultiplier();
    resistanceValueEl.textContent = `${roundedRes} Ω · ${resMult.toFixed(1)}x`;
    resistanceSliderEl.value = String(roundedRes);
    resistanceFillEl.style.width = `${roundedRes}%`;
    resistanceBarWrapEl.setAttribute("aria-valuenow", String(roundedRes));

    const pips = livesEl.querySelectorAll(".pip");
    pips.forEach((pip, idx) => {
      pip.classList.toggle("lost", idx >= lives);
    });
    livesEl.setAttribute("aria-label", `${lives} lives remaining`);
  }

  function startGame() {
    mode = "playing";
    menuLayer.classList.add("hidden");
    hudEl.classList.remove("hidden");
    switchConsoleEl.classList.remove("hidden");
    startAmbientAudio();
    playLevelStartSound();
    resetGame();
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function createAmbientEmber(randomY = false) {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + 12 + Math.random() * 40,
      vy: 28 + Math.random() * 68,
      drift: (Math.random() - 0.5) * 32,
      swayOffset: Math.random() * Math.PI * 2,
      size: 1.2 + Math.random() * 2.8,
      alpha: 0.35 + Math.random() * 0.65,
      hue: 18 + Math.random() * 30,
    };
  }

  function createSteamPuff(x, y) {
    return {
      x: x + (Math.random() - 0.5) * 8,
      y,
      vx: (Math.random() - 0.5) * 18,
      vy: -(24 + Math.random() * 28),
      radius: 6 + Math.random() * 8,
      life: 0,
      maxLife: 1.8 + Math.random() * 1.4,
    };
  }

  function initAmbientEmbers() {
    ambientEmbers = [];
    const count = settings.reducedMotion ? 22 : 64;
    for (let i = 0; i < count; i++) {
      ambientEmbers.push(createAmbientEmber(true));
    }
    steamPuffs = [];
  }

  function resizeCanvas() {
    const rect = canvasWrap.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.floor(rect.width));
    const nextHeight = Math.max(1, Math.floor(rect.height));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

    const prevWidth = width;
    const prevHeight = height;

    width = nextWidth;
    height = nextHeight;
    dpr = nextDpr;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (prevWidth > 0 && prevHeight > 0) {
      player.x = clamp((player.x / prevWidth) * width, player.radius, width - player.radius);
      player.y = clamp((player.y / prevHeight) * height, player.radius, height - player.radius);
    } else {
      player.x = width / 2;
      player.y = height / 2;
    }

    sizeReadoutEl.textContent = `${width}×${height} @${dpr.toFixed(dpr % 1 === 0 ? 0 : 1)}x`;
  }

  function spawnSpark() {
    const margin = 32;
    sparks.push({
      x: margin + Math.random() * Math.max(1, width - margin * 2),
      y: margin + Math.random() * Math.max(1, height - margin * 2),
      radius: 7 + Math.random() * 5,
      pulse: Math.random() * Math.PI * 2,
      life: selectedLevel.life + Math.random() * 2,
    });
  }

  function burstParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 70 + Math.random() * 145;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        size: 2 + Math.random() * 2.5,
        color,
      });
    }
  }

  function spawnHazard() {
    const margin = 44;
    const x = margin + Math.random() * Math.max(1, width - margin * 2);
    const targetY = clamp(height * 0.28 + Math.random() * height * 0.56, 80, height - 48);
    hazards.push({
      x,
      targetY,
      y: -24,
      radius: 14,
      warnTime: Math.max(0.75, 1.35 - selectedLevel.id * 0.1),
      warnElapsed: 0,
      falling: false,
      vy: 0,
      impacted: false,
    });
  }

  function triggerHitFlash() {
    canvasWrap.classList.remove("hit-flash");
    void canvasWrap.offsetWidth;
    canvasWrap.classList.add("hit-flash");
  }

  function applyDamage(sourceX, sourceY) {
    if (invulnTimer > 0 || shieldTimer > 0 || gameOver || victory) return;
    lives = Math.max(0, lives - 1);
    invulnTimer = 1.25;
    shakeTime = 0.28;
    shakeIntensity = 9;
    triggerHitFlash();
    playCollisionSound();

    // Knockback away from impact point
    const dx = player.x - sourceX;
    const dy = player.y - sourceY;
    const dist = Math.max(1, Math.hypot(dx, dy));
    player.vx += (dx / dist) * 320;
    player.vy += (dy / dist) * 260;

    shockwaves.push({ x: sourceX, y: sourceY, r: 8, maxR: 68, life: 0.35, maxLife: 0.35, color: "#ff5a26" });
    burstParticles(player.x, player.y, "#ff4a1f", 22);
    updateHUD();

    if (lives <= 0) {
      gameOver = true;
      paused = true;
      playGameOverSound();
      overlayTitleEl.textContent = "Forge Extinguished";
      overlaySubtitleEl.textContent = `Final Score: ${score} · Level ${selectedLevel.id} (${formatTime(elapsedTime)})`;
      overlayActionBtn.textContent = "Retry";
      overlayEl.classList.remove("hidden");
    }
  }

  function triggerVictory() {
    victory = true;
    paused = true;
    let bonusNote = "";
    if (lives === maxLives) {
      score += 50;
      bonusNote = " · +50 Flawless Bonus!";
    }
    progress.completed[selectedLevel.id] = true;
    const prevBest = progress.highScores[selectedLevel.id] || 0;
    if (score > prevBest) {
      progress.highScores[selectedLevel.id] = score;
    }
    saveProgress();
    if (selectedLevel.id >= unlockedLevel && unlockedLevel < LEVELS.length) {
      unlockedLevel = selectedLevel.id + 1;
      saveUnlockedLevel();
    }
    renderLevelCards();
    playVictorySound();
    burstParticles(player.x, player.y, "#ffe59a", 30);
    shockwaves.push({ x: player.x, y: player.y, r: 10, maxR: 120, life: 0.6, maxLife: 0.6, color: "#ffd369" });
    const achievement = selectedLevel.id === 5 ? " 🏆 Forge Master" : lives === maxLives ? " 🏅 Flawless Forging" : " ✦ Trial Cleared";
    overlayTitleEl.textContent = "Forge Mastered!";
    const hasNext = selectedLevel.id < LEVELS.length;
    overlaySubtitleEl.textContent = `Level ${selectedLevel.id} cleared in ${formatTime(elapsedTime)} · Score: ${score}${bonusNote}${achievement}`;
    overlayActionBtn.textContent = hasNext ? "Next Level" : "Play Again";
    overlayEl.classList.remove("hidden");
  }

  function resetGame() {
    score = 0;
    lives = maxLives;
    elapsedTime = 0;
    resistance = 50;
    gameOver = false;
    victory = false;
    invulnTimer = 0;
    shakeTime = 0;
    shakeIntensity = 0;
    sparks = [];
    powerUps = [];
    hazards = [];
    smokeClouds = [];
    fireZones = [];
    pistons = [];
    boss = null;
    bossOrbs = [];
    shockwaves = [];
    if (selectedLevel.id === 5) {
      boss = {
        x: width * 0.5,
        y: height * 0.24,
        dir: 1,
        hp: 100,
        maxHp: 100,
        fireTimer: 2.2,
        hitFlash: 0,
      };
    }
    if (selectedLevel.hazards) {
      fireZones = [
        { rx: 0.28, ry: 0.52, r: 34, phase: 0 },
        { rx: 0.72, ry: 0.52, r: 34, phase: Math.PI },
      ];
      pistons = [
        { rx: 0.5, baseY: 0.48, amp: 0.14, speed: 1.5 + selectedLevel.id * 0.22, phase: 0, w: 46, h: 22 },
      ];
    }
    particles = [];
    shieldTimer = 0;
    slowTimer = 0;
    powerUpTimer = 7.5;
    activeDraft = null;
    draftTimer = Math.max(4.0, 6.5 - selectedLevel.id * 0.4);
    smokeTimer = Math.max(3.0, 5.2 - selectedLevel.id * 0.35);
    autoMirrorTimer = 4.2;
    rheostatNodes = [];
    if (selectedLevel.nodeCount === 2) {
      rheostatNodes = [
        { rx: 0.3, ry: 0.56, delta: -15, label: "−15 Ω", cooldown: 0, pulse: 0 },
        { rx: 0.7, ry: 0.56, delta: +15, label: "+15 Ω", cooldown: 0, pulse: Math.PI },
      ];
    } else if (selectedLevel.nodeCount >= 4) {
      rheostatNodes = [
        { rx: 0.2, ry: 0.42, delta: -20, label: "−20 Ω", cooldown: 0, pulse: 0 },
        { rx: 0.8, ry: 0.42, delta: +20, label: "+20 Ω", cooldown: 0, pulse: Math.PI * 0.5 },
        { rx: 0.32, ry: 0.68, delta: -15, label: "−15 Ω", cooldown: 0, pulse: Math.PI },
        { rx: 0.68, ry: 0.68, delta: +15, label: "+15 Ω", cooldown: 0, pulse: Math.PI * 1.5 },
      ];
    }
    spawnTimer = 0.25;
    hazardTimer = Math.max(1.2, 2.4 - selectedLevel.id * 0.2);
    player.x = width / 2;
    player.y = height / 2;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.speedRatio = 0;

    overlayTitleEl.textContent = "Paused";
    overlaySubtitleEl.textContent = "Move with WASD / Arrow keys or drag on the canvas.";
    overlayActionBtn.textContent = "Resume";

    for (let i = 0; i < Math.min(4, selectedLevel.maxSparks); i++) {
      spawnSpark();
    }
    updateHUD();
    setPaused(false);
  }

  function setPaused(nextPaused) {
    paused = nextPaused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";

    if (paused && mode === "playing") {
      overlayEl.classList.remove("hidden");
    } else {
      overlayEl.classList.add("hidden");
      lastTime = performance.now();
    }
  }

  function updateAmbient(dt) {
    const speedFactor = settings.reducedMotion ? 0.35 : 1;
    glowPhase += dt * (switches.bellows ? 1.85 : 1.1) * speedFactor;
    const levelBeltMult = mode === "playing" ? selectedLevel.beltMult : 1;
    const slowMult = slowTimer > 0 ? 0.55 : 1;
    const beltDelta = switches.belts
      ? 72 * dt * speedFactor * settings.beltSpeed * getResistanceBeltMultiplier() * levelBeltMult * slowMult
      : 0;
    conveyorOffset = (conveyorOffset + beltDelta) % 40;
    upperConveyorOffset = (upperConveyorOffset - beltDelta * 0.72 + 4000) % 40;
    midConveyorOffset = (midConveyorOffset + beltDelta * 1.18) % 40;

    for (let i = 0; i < ambientEmbers.length; i++) {
      const e = ambientEmbers[i];
      e.y -= e.vy * dt * speedFactor;
      e.x += (e.drift + Math.sin(glowPhase + e.swayOffset) * 18) * dt * speedFactor;

      if (e.y < -18 || e.x < -30 || e.x > width + 30) {
        ambientEmbers[i] = createAmbientEmber(false);
      }
    }

    // Smoothly rotate mirror panels toward their 45° target angles
    const lerp = Math.min(1, dt * 10);
    for (const m of mirrors) {
      m.angle += (m.targetAngle - m.angle) * lerp;
    }

    // Spawn occasional steam puffs from overhead pipe valves
    const steamRate = (switches.vent ? 9.5 : 3.2) * (settings.reducedMotion ? 0.4 : 1);
    if (Math.random() < dt * steamRate) {
      const valveX = Math.random() < 0.5 ? width * 0.24 : width * 0.76;
      steamPuffs.push(createSteamPuff(valveX, height * 0.2));
    }
    for (let i = steamPuffs.length - 1; i >= 0; i--) {
      const s = steamPuffs[i];
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.radius += dt * 10;
      if (s.life >= s.maxLife) steamPuffs.splice(i, 1);
    }
  }

  function updateGame(dt) {
    elapsedTime += dt;
    if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
    if (shieldTimer > 0) shieldTimer = Math.max(0, shieldTimer - dt);
    if (slowTimer > 0) slowTimer = Math.max(0, slowTimer - dt);
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    // Gentle resistance drift toward baseline based on level heat
    const baselineRes = 35 + selectedLevel.id * 10;
    resistance += (baselineRes - resistance) * Math.min(1, dt * 0.25);

    const maxSpeed = player.baseSpeed * settings.speed;
    let ix = 0;
    let iy = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) ix -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) ix += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) iy -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) iy += 1;

    if (ix === 0 && iy === 0 && pointer.active) {
      const dx = pointer.x - player.x;
      const dy = pointer.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        ix = dx / dist;
        iy = dy / dist;
      }
    }

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      player.vx += ix * player.accel * dt;
      player.vy += iy * player.accel * dt;

      if (Math.abs(ix) > 0.08) {
        player.facing = ix > 0 ? 1 : -1;
      }
    } else {
      const damp = Math.exp(-player.friction * dt);
      player.vx *= damp;
      player.vy *= damp;
      if (Math.hypot(player.vx, player.vy) < 4) {
        player.vx = 0;
        player.vy = 0;
      }
    }

    // Clamp to max speed
    const curSpeed = Math.hypot(player.vx, player.vy);
    if (curSpeed > maxSpeed) {
      const scale = maxSpeed / curSpeed;
      player.vx *= scale;
      player.vy *= scale;
    }

    player.x = clamp(player.x + player.vx * dt, player.radius, width - player.radius);
    player.y = clamp(player.y + player.vy * dt, player.radius + 14, height - player.radius);

    player.speedRatio = clamp(Math.hypot(player.vx, player.vy) / Math.max(1, maxSpeed), 0, 1);
    player.animTime += dt * (2.6 + player.speedRatio * 9.5);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.dashTimer > 0) player.dashTimer = Math.max(0, player.dashTimer - dt);
    if (player.hammerStrike > 0) player.hammerStrike = Math.max(0, player.hammerStrike - dt * 5.2);

    // Subtle ember dust puff behind boots while running
    if (player.speedRatio > 0.55 && Math.random() < dt * 14) {
      particles.push({
        x: player.x - player.facing * 6 + (Math.random() - 0.5) * 8,
        y: player.y + 18,
        vx: -player.vx * 0.1 + (Math.random() - 0.5) * 20,
        vy: -12 - Math.random() * 18,
        life: 0.28 + Math.random() * 0.16,
        maxLife: 0.44,
        size: 1.8 + Math.random() * 1.8,
        color: "rgba(255, 168, 82, 0.9)",
      });
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0 && sparks.length < selectedLevel.maxSparks) {
      spawnSpark();
      spawnTimer = selectedLevel.spawnRate;
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.pulse += dt * 4.5;
      s.life -= dt;

      if (Math.hypot(player.x - s.x, player.y - s.y) < player.radius + s.radius) {
        score += 10;
        resistance = clamp(resistance + 6, 0, 100);
        player.hammerStrike = 1;
        playSparkSound();
        burstParticles(s.x, s.y, "#ffb347", 16);
        sparks.splice(i, 1);
        if (boss) {
          boss.hp = Math.max(0, boss.hp - 15);
          boss.hitFlash = 0.2;
          burstParticles(boss.x, boss.y, "#ffe59a", 18);
          shockwaves.push({ x: boss.x, y: boss.y, r: 10, maxR: 72, life: 0.35, maxLife: 0.35, color: "#ffd369" });
          if (boss.hp <= 0 && !victory) {
            boss = null;
            bossOrbs = [];
            triggerVictory();
          }
        } else if (!victory && score >= selectedLevel.id * 100) {
          triggerVictory();
        }
        continue;
      }

      if (s.life <= 0) sparks.splice(i, 1);
    }

    // Interactive rheostat nodes (beginner level)
    for (const node of rheostatNodes) {
      node.pulse += dt * 3.5;
      if (node.cooldown > 0) node.cooldown = Math.max(0, node.cooldown - dt);

      const nx = width * node.rx;
      const ny = height * node.ry;
      if (node.cooldown <= 0 && Math.hypot(player.x - nx, player.y - ny) < player.radius + 26) {
        resistance = clamp(resistance + node.delta, 0, 100);
        node.cooldown = 0.85;
        shockwaves.push({
          x: nx,
          y: ny,
          r: 8,
          maxR: 48,
          life: 0.35,
          maxLife: 0.35,
          color: node.delta < 0 ? "#4f9cff" : "#ff9d42",
        });
        burstParticles(nx, ny, node.delta < 0 ? "#6bb3ff" : "#ffb347", 12);
        playSwitchSound(node.delta < 0);
      }
    }

    // Falling molten slag hazards with warning telegraphs (disabled on beginner level)
    if (selectedLevel.hazards) {
      hazardTimer -= dt;
      if (hazardTimer <= 0 && hazards.length < 2 + Math.floor(selectedLevel.id / 2)) {
        spawnHazard();
        hazardTimer = Math.max(0.95, 2.5 - selectedLevel.id * 0.28) * (0.85 + Math.random() * 0.35);
      }

      // Charcoal draft gusts sweeping across a horizontal band
      if (!activeDraft) {
        draftTimer -= dt;
        if (draftTimer <= 0) {
          const dir = Math.random() < 0.5 ? 1 : -1;
          activeDraft = {
            dir,
            warn: 1.15,
            life: 2.6 + selectedLevel.id * 0.25,
            y: clamp(height * 0.34 + Math.random() * height * 0.32, 90, height - 110),
            bandH: 92,
          };
        }
      } else if (activeDraft.warn > 0) {
        activeDraft.warn -= dt;
      } else {
        activeDraft.life -= dt;
        const pushForce = (switches.vent ? 120 : 230) * activeDraft.dir;
        if (Math.abs(player.y - activeDraft.y) < activeDraft.bandH * 0.5 + player.radius * 0.5) {
          player.vx += pushForce * dt;
        }
        // Dark ash & charcoal streaks
        if (Math.random() < dt * 28) {
          particles.push({
            x: activeDraft.dir === 1 ? -10 : width + 10,
            y: activeDraft.y + (Math.random() - 0.5) * activeDraft.bandH,
            vx: activeDraft.dir * (360 + Math.random() * 180),
            vy: (Math.random() - 0.5) * 35,
            life: 0.9,
            maxLife: 0.9,
            size: 2.5 + Math.random() * 2.5,
            color: Math.random() < 0.35 ? "#ff7a33" : "#40373a",
          });
        }
        if (activeDraft.life <= 0) {
          activeDraft = null;
          draftTimer = Math.max(4.5, 8.0 - selectedLevel.id * 0.65);
        }
      }

      // Drifting dense smoke hazards (VENT switch disperses them faster!)
      smokeTimer -= dt;
      if (smokeTimer <= 0 && smokeClouds.length < 2 + Math.floor(selectedLevel.id / 2)) {
        smokeClouds.push({
          x: Math.random() < 0.5 ? -30 : width + 30,
          y: clamp(height * 0.28 + Math.random() * height * 0.45, 70, height - 70),
          vx: (Math.random() < 0.5 ? 1 : -1) * (48 + selectedLevel.id * 12),
          radius: 34 + Math.random() * 14,
          life: 7.5,
          maxLife: 7.5,
        });
        smokeTimer = Math.max(3.2, 6.2 - selectedLevel.id * 0.5);
      }

      for (let i = smokeClouds.length - 1; i >= 0; i--) {
        const s = smokeClouds[i];
        s.x += s.vx * dt;
        s.life -= dt * (switches.vent ? 2.4 : 1);
        if (s.x < -80 || s.x > width + 80) s.vx *= -1;

        if (Math.hypot(player.x - s.x, player.y - s.y) < player.radius + s.radius * 0.72) {
          player.vx *= 0.92;
          player.vy *= 0.92;
          applyDamage(s.x, s.y);
        }

        if (s.life <= 0) smokeClouds.splice(i, 1);
      }
      // Fire zones: periodically flare up and damage player while active
      for (const fz of fireZones) {
        fz.phase += dt * 1.4;
        const active = Math.sin(fz.phase) > 0.25;
        if (active) {
          const fx = width * fz.rx;
          const fy = height * fz.ry;
          if (Math.hypot(player.x - fx, player.y - fy) < player.radius + fz.r * 0.78) {
            applyDamage(fx, fy);
          }
        }
      }

      // Moving mechanical piston obstacle
      for (const p of pistons) {
        p.phase += dt * p.speed;
        const px = width * p.rx;
        const py = height * (p.baseY + Math.sin(p.phase) * p.amp);
        if (
          Math.abs(player.x - px) < player.radius + p.w * 0.5 &&
          Math.abs(player.y - py) < player.radius + p.h * 0.5
        ) {
          applyDamage(px, py);
        }
      }
    }

    // Ultimate level: mirrors automatically click by 45° periodically
    if (selectedLevel.autoMirrors) {
      autoMirrorTimer -= dt;
      if (autoMirrorTimer <= 0) {
        const m = mirrors[Math.floor(Math.random() * mirrors.length)];
        m.targetAngle += Math.PI / 4;
        autoMirrorTimer = 3.2;
      }
    }

    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      if (!h.falling) {
        h.warnElapsed += dt;
        if (h.warnElapsed >= h.warnTime) {
          h.falling = true;
          h.vy = 260;
        }
        continue;
      }

      h.vy += 920 * dt;
      h.y += h.vy * dt;

      // Trailing ember particle while falling
      if (Math.random() < 0.65) {
        particles.push({
          x: h.x + (Math.random() - 0.5) * 8,
          y: h.y - 6,
          vx: (Math.random() - 0.5) * 35,
          vy: -40 - Math.random() * 50,
          life: 0.25,
          maxLife: 0.25,
          size: 2.2,
          color: "#ff8c2e",
        });
      }

      // Check direct player collision mid-fall
      if (Math.hypot(player.x - h.x, player.y - h.y) < player.radius + h.radius - 2) {
        applyDamage(h.x, h.y);
        hazards.splice(i, 1);
        continue;
      }

      // Check floor impact
      if (h.y >= h.targetY) {
        h.y = h.targetY;
        shockwaves.push({
          x: h.x,
          y: h.targetY,
          r: 6,
          maxR: 46,
          life: 0.32,
          maxLife: 0.32,
          color: "#ff9436",
        });
        burstParticles(h.x, h.targetY, "#ff7b29", 18);

        // Splash damage if player is inside blast radius
        if (Math.hypot(player.x - h.x, player.y - h.targetY) < player.radius + 30) {
          applyDamage(h.x, h.targetY);
        } else {
          shakeTime = Math.max(shakeTime, 0.12);
          shakeIntensity = Math.max(shakeIntensity, 3.5);
        }

        hazards.splice(i, 1);
      }
    }

    // Basic collision challenge: fast moving materials on foreground belt nudge/damage on Levels 2+
    if (selectedLevel.hazards && switches.belts) {
      const beltConfigs = [
        { y: height * 0.85, offset: conveyorOffset },
        { y: height * 0.61, offset: midConveyorOffset },
      ];
      const spacing = 175;
      for (const belt of beltConfigs) {
        if (Math.abs(player.y + 10 - belt.y) > 26) continue;
        const shift = ((belt.offset * 1.45) % spacing + spacing) % spacing;
        for (let x = -spacing + shift; x < width + spacing; x += spacing) {
          if (Math.abs(player.x - x) < player.radius + 16) {
            applyDamage(x, belt.y - 6);
            break;
          }
        }
      }
    }

    // Collectible power-ups: speed control, extra life, collision shield
    powerUpTimer -= dt;
    if (powerUpTimer <= 0 && powerUps.length < 2) {
      const types = ["speed", "life", "shield"];
      const type = types[Math.floor(Math.random() * types.length)];
      const margin = 44;
      powerUps.push({
        type,
        x: margin + Math.random() * Math.max(1, width - margin * 2),
        y: clamp(height * 0.3 + Math.random() * height * 0.48, 80, height - 60),
        radius: 15,
        life: 10,
        pulse: 0,
      });
      powerUpTimer = 9 + Math.random() * 5;
    }

    for (let i = powerUps.length - 1; i >= 0; i--) {
      const pu = powerUps[i];
      pu.pulse += dt * 4.5;
      pu.life -= dt;
      if (Math.hypot(player.x - pu.x, player.y - pu.y) < player.radius + pu.radius) {
        if (pu.type === "speed") {
          slowTimer = 6.0;
          burstParticles(pu.x, pu.y, "#4fd1ff", 18);
        } else if (pu.type === "life") {
          lives = Math.min(maxLives, lives + 1);
          burstParticles(pu.x, pu.y, "#ff5c7a", 18);
        } else {
          shieldTimer = 6.0;
          burstParticles(pu.x, pu.y, "#7ce8ff", 18);
        }
        shockwaves.push({
          x: pu.x,
          y: pu.y,
          r: 8,
          maxR: 54,
          life: 0.38,
          maxLife: 0.38,
          color: pu.type === "life" ? "#ff5c7a" : "#4fd1ff",
        });
        playPowerUpSound();
        powerUps.splice(i, 1);
        continue;
      }
      if (pu.life <= 0) powerUps.splice(i, 1);
    }

    // Final-level Mechanical Furnace Guardian
    if (boss) {
      if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
      boss.x += boss.dir * 135 * dt;
      boss.y = height * 0.24 + Math.sin(glowPhase * 1.6) * 10;
      if (boss.x < 110) boss.dir = 1;
      if (boss.x > width - 110) boss.dir = -1;

      boss.fireTimer -= dt;
      if (boss.fireTimer <= 0) {
        const dx = player.x - boss.x;
        const dy = player.y - boss.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        bossOrbs.push({
          x: boss.x,
          y: boss.y + 22,
          vx: (dx / dist) * 260,
          vy: (dy / dist) * 260,
          r: 10,
          life: 4.5,
        });
        boss.fireTimer = Math.max(1.1, 2.2 - (1 - boss.hp / boss.maxHp) * 0.85);
      }

      if (Math.hypot(player.x - boss.x, player.y - boss.y) < player.radius + 36) {
        applyDamage(boss.x, boss.y);
      }
    }

    for (let i = bossOrbs.length - 1; i >= 0; i--) {
      const o = bossOrbs[i];
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.life -= dt;
      if (Math.hypot(player.x - o.x, player.y - o.y) < player.radius + o.r) {
        applyDamage(o.x, o.y);
        bossOrbs.splice(i, 1);
        continue;
      }
      if (o.life <= 0 || o.x < -30 || o.x > width + 30 || o.y > height + 30) {
        bossOrbs.splice(i, 1);
      }
    }

    // Update shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.r = sw.maxR * t;
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }

    updateHUD();

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawGrid() {
    if (!settings.grid) return;
    const step = 48;
    ctx.strokeStyle = "rgba(255, 196, 130, 0.04)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  }

  function drawFactoryHall() {
    const floorY = height * 0.72;

    // Back wall gradient
    const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    wallGrad.addColorStop(0, "#120f12");
    wallGrad.addColorStop(0.55, "#191316");
    wallGrad.addColorStop(1, "#221614");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, floorY);

    // Subtle arched steel bays along the back wall
    const archCount = Math.max(2, Math.round(width / 280));
    const bayW = width / archCount;
    ctx.strokeStyle = "rgba(255, 200, 140, 0.05)";
    ctx.lineWidth = 2;
    for (let i = 0; i < archCount; i++) {
      const cx = i * bayW + bayW * 0.5;
      ctx.beginPath();
      ctx.moveTo(i * bayW + 16, floorY);
      ctx.lineTo(i * bayW + 16, height * 0.24);
      ctx.arc(cx, height * 0.24, Math.max(10, bayW * 0.5 - 16), Math.PI, 0, false);
      ctx.lineTo((i + 1) * bayW - 16, floorY);
      ctx.stroke();
    }

    // Iron floor
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
    floorGrad.addColorStop(0, "#1d1514");
    floorGrad.addColorStop(0.35, "#130f11");
    floorGrad.addColorStop(1, "#09080a");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, width, height - floorY);

    // Floor horizon trim
    ctx.fillStyle = "#2f2422";
    ctx.fillRect(0, floorY - 2, width, 4);
  }

  function drawPipes() {
    const topY = height * 0.14;
    const midY = height * 0.22;

    // Horizontal overhead main pipes
    const drawPipeH = (y, h, base, highlight) => {
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, "#1a1514");
      g.addColorStop(0.35, highlight);
      g.addColorStop(0.65, base);
      g.addColorStop(1, "#120e0e");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, width, h);

      // Flanges & rivets
      for (let x = 80; x < width; x += 160) {
        ctx.fillStyle = "#3c2e28";
        ctx.fillRect(x - 4, y - 3, 8, h + 6);
        ctx.fillStyle = "#c9974c";
        ctx.fillRect(x - 2, y + 2, 4, 2);
        ctx.fillRect(x - 2, y + h - 4, 4, 2);
      }
    };

    drawPipeH(topY, 16, "#5a3928", "#9c623d");
    drawPipeH(midY, 10, "#3b3538", "#6d6166");

    // Vertical drop pipes on left and right
    const drops = [width * 0.24, width * 0.76];
    for (const dx of drops) {
      const g = ctx.createLinearGradient(dx - 8, 0, dx + 8, 0);
      g.addColorStop(0, "#181312");
      g.addColorStop(0.4, "#8a5638");
      g.addColorStop(1, "#1a1312");
      ctx.fillStyle = g;
      ctx.fillRect(dx - 7, 0, 14, height * 0.72);

      // Brass valve wheel
      ctx.strokeStyle = "#c9974c";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(dx, height * 0.2, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dx - 11, height * 0.2);
      ctx.lineTo(dx + 11, height * 0.2);
      ctx.moveTo(dx, height * 0.2 - 11);
      ctx.lineTo(dx, height * 0.2 + 11);
      ctx.stroke();
    }
  }

  function drawFurnace(cx, floorY, scale = 1, phaseOffset = 0) {
    const fw = 128 * scale;
    const fh = 152 * scale;
    const left = cx - fw / 2;
    const top = floorY - fh;
    const flicker = 0.9 + Math.sin(glowPhase * 3.1 + phaseOffset) * 0.1;

    // Chimney flue
    ctx.fillStyle = "#1f191a";
    ctx.fillRect(cx - 24 * scale, 0, 48 * scale, top + 8);
    ctx.fillStyle = "#332624";
    ctx.fillRect(cx - 28 * scale, top - 10 * scale, 56 * scale, 10 * scale);

    // Outer cast-iron furnace body
    const bodyGrad = ctx.createLinearGradient(left, top, left + fw, top);
    bodyGrad.addColorStop(0, "#1b1414");
    bodyGrad.addColorStop(0.5, "#312422");
    bodyGrad.addColorStop(1, "#181213");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(left, floorY);
    ctx.lineTo(left, top + 34 * scale);
    ctx.quadraticCurveTo(cx, top - 12 * scale, left + fw, top + 34 * scale);
    ctx.lineTo(left + fw, floorY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#4d3830";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Riveted band
    ctx.fillStyle = "#3e2c26";
    ctx.fillRect(left - 3, top + 46 * scale, fw + 6, 8 * scale);

    // Arched glowing furnace mouth
    const mouthW = fw * 0.56;
    const mouthH = fh * 0.5;
    const mouthX = cx - mouthW / 2;
    const mouthY = floorY - mouthH;

    // Ambient radial glow onto wall & floor
    const glowR = fw * 1.45 * flicker;
    const glowAlpha = clamp(0.32 * settings.glow * flicker, 0.1, 0.55);
    const halo = ctx.createRadialGradient(cx, floorY - mouthH * 0.35, 6, cx, floorY - mouthH * 0.2, glowR);
    halo.addColorStop(0, `rgba(255, 165, 60, ${glowAlpha})`);
    halo.addColorStop(0.45, `rgba(255, 84, 24, ${glowAlpha * 0.5})`);
    halo.addColorStop(1, "rgba(255, 60, 10, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, floorY - mouthH * 0.2, glowR, 0, Math.PI * 2);
    ctx.fill();

    // Dark recessed mouth
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(mouthX, floorY);
    ctx.lineTo(mouthX, mouthY + mouthW * 0.5);
    ctx.arc(cx, mouthY + mouthW * 0.5, mouthW * 0.5, Math.PI, 0, false);
    ctx.lineTo(mouthX + mouthW, floorY);
    ctx.closePath();
    ctx.clip();

    const fireBg = ctx.createLinearGradient(0, mouthY, 0, floorY);
    fireBg.addColorStop(0, "#4a1209");
    fireBg.addColorStop(0.55, "#d64514");
    fireBg.addColorStop(1, "#ffca62");
    ctx.fillStyle = fireBg;
    ctx.fillRect(mouthX, mouthY, mouthW, mouthH);

    // Animated flame tongues
    const t = glowPhase * 4.2 + phaseOffset;
    const drawFlame = (dx, hScale, color) => {
      const fx = cx + dx * mouthW * 0.36;
      const sway = Math.sin(t + dx * 2.3) * 6 * scale;
      const fh2 = mouthH * hScale * (0.85 + Math.sin(t * 1.4 + dx) * 0.12);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(fx - 18 * scale, floorY + 2);
      ctx.quadraticCurveTo(fx - 10 * scale + sway * 0.4, floorY - fh2 * 0.6, fx + sway, floorY - fh2);
      ctx.quadraticCurveTo(fx + 10 * scale + sway * 0.4, floorY - fh2 * 0.6, fx + 18 * scale, floorY + 2);
      ctx.closePath();
      ctx.fill();
    };

    drawFlame(-0.7, 0.72, "rgba(255, 92, 24, 0.85)");
    drawFlame(0.65, 0.68, "rgba(255, 98, 28, 0.85)");
    drawFlame(-0.2, 0.9, "rgba(255, 168, 52, 0.9)");
    drawFlame(0.22, 0.82, "rgba(255, 182, 68, 0.88)");
    drawFlame(0, 0.62, "rgba(255, 240, 178, 0.92)");

    ctx.restore();

    // Mouth iron rim
    ctx.strokeStyle = "#5c4338";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mouthX, floorY);
    ctx.lineTo(mouthX, mouthY + mouthW * 0.5);
    ctx.arc(cx, mouthY + mouthW * 0.5, mouthW * 0.5, Math.PI, 0, false);
    ctx.lineTo(mouthX + mouthW, floorY);
    ctx.stroke();
  }

  function drawMaterial(kind, x, y, widthRatio) {
    if (kind === "ore") {
      // Raw iron ore chunk
      ctx.fillStyle = "#4b464a";
      ctx.beginPath();
      ctx.moveTo(x - 13, y);
      ctx.lineTo(x - 9, y - 11);
      ctx.lineTo(x + 2, y - 14);
      ctx.lineTo(x + 12, y - 8);
      ctx.lineTo(x + 14, y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#7a7076";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Subtle iron vein glint
      ctx.fillStyle = "#c9974c";
      ctx.fillRect(x - 3, y - 8, 5, 2.5);
      return;
    }

    if (kind === "coil") {
      // Copper coil spool
      ctx.fillStyle = "#9c5933";
      ctx.beginPath();
      ctx.roundRect(x - 12, y - 12, 24, 12, 4);
      ctx.fill();
      ctx.strokeStyle = "#d99259";
      ctx.lineWidth = 1.5;
      for (let i = -8; i <= 8; i += 4) {
        ctx.beginPath();
        ctx.moveTo(x + i, y - 11);
        ctx.lineTo(x + i, y - 1);
        ctx.stroke();
      }
      return;
    }

    if (kind === "plate") {
      // Forged steel plate with warm rivets
      ctx.fillStyle = "#5c626e";
      ctx.beginPath();
      ctx.roundRect(x - 17, y - 8, 34, 8, 2);
      ctx.fill();
      ctx.fillStyle = "#8a92a1";
      ctx.fillRect(x - 15, y - 7, 30, 2);
      ctx.fillStyle = "#ffb347";
      ctx.fillRect(x - 12, y - 5, 2.5, 2.5);
      ctx.fillRect(x + 10, y - 5, 2.5, 2.5);
      return;
    }

    // Default: glowing hot iron ingot cooling along the belt
    const heat = 1 - widthRatio * 0.45;
    const iw = 38;
    const ih = 12;
    const iy = y - ih + 1;

    const glow = ctx.createRadialGradient(x, iy + ih * 0.5, 2, x, iy + ih * 0.5, 34);
    glow.addColorStop(0, `rgba(255, 140, 42, ${0.42 * heat * settings.glow})`);
    glow.addColorStop(1, "rgba(255, 80, 16, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, iy + ih * 0.5, 34, 0, Math.PI * 2);
    ctx.fill();

    const ig = ctx.createLinearGradient(x - iw / 2, iy, x - iw / 2, iy + ih);
    ig.addColorStop(0, heat > 0.72 ? "#ffe59a" : "#ff9d42");
    ig.addColorStop(0.55, "#ff5b1f");
    ig.addColorStop(1, "#6d1f12");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(x - iw * 0.42, iy);
    ctx.lineTo(x + iw * 0.42, iy);
    ctx.lineTo(x + iw * 0.5, iy + ih);
    ctx.lineTo(x - iw * 0.5, iy + ih);
    ctx.closePath();
    ctx.fill();
  }

  function drawConveyor(y, beltH = 22, offset = conveyorOffset, direction = 1, materials = ["ingot", "plate"]) {
    // Support legs
    ctx.fillStyle = "#181314";
    for (let x = 90; x < width; x += 220) {
      ctx.fillRect(x - 6, y + beltH, 12, height - (y + beltH));
    }

    // Steel belt frame
    ctx.fillStyle = "#2b2324";
    ctx.fillRect(0, y, width, beltH);
    ctx.fillStyle = "#483a39";
    ctx.fillRect(0, y, width, 3);
    ctx.fillStyle = "#120e0f";
    ctx.fillRect(0, y + beltH - 3, width, 3);

    // Moving belt treads
    ctx.fillStyle = "#171213";
    for (let x = -40 + offset; x < width + 40; x += 40) {
      ctx.fillRect(x, y + 4, 16, beltH - 8);
    }

    // Rotating rollers inside conveyor
    const angle = offset * 0.16 * direction;
    for (let x = 50; x < width; x += 110) {
      const cy = y + beltH / 2;
      const r = beltH * 0.36;
      ctx.fillStyle = "#3f3332";
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8a6d56";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(angle) * r, cy - Math.sin(angle) * r);
      ctx.lineTo(x + Math.cos(angle) * r, cy + Math.sin(angle) * r);
      ctx.stroke();
    }

    // Moving materials spaced evenly across the belt
    const spacing = 175;
    const shift = ((offset * 1.45) % spacing + spacing) % spacing;
    let idx = 0;
    for (let x = -spacing + shift; x < width + spacing; x += spacing) {
      const kind = materials[idx % materials.length];
      drawMaterial(kind, x, y, clamp(x / Math.max(1, width), 0, 1));
      idx++;
    }
  }

  function drawMirrorPanels() {
    const scale = clamp(width / 1100, 0.72, 1.15);
    const panelLen = 58 * scale;

    for (const m of mirrors) {
      const mx = width * m.rx;
      const my = height * m.ry;
      const active = switches[m.key];

      ctx.save();
      ctx.translate(mx, my);

      // Subtle brass wall mount ring
      ctx.strokeStyle = active ? "rgba(255, 179, 71, 0.55)" : "rgba(201, 151, 76, 0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, panelLen * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating mirror assembly
      ctx.rotate(m.angle);

      // Soft reflected light cone
      const beamAlpha = (active ? 0.2 : 0.08) * settings.glow;
      const beam = ctx.createLinearGradient(0, 0, 0, -panelLen * 1.45);
      beam.addColorStop(0, `rgba(255, 214, 140, ${beamAlpha})`);
      beam.addColorStop(1, "rgba(255, 150, 60, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-panelLen * 0.42, -5);
      ctx.lineTo(panelLen * 0.42, -5);
      ctx.lineTo(panelLen * 0.68, -panelLen * 1.45);
      ctx.lineTo(-panelLen * 0.68, -panelLen * 1.45);
      ctx.closePath();
      ctx.fill();

      // Brass mirror backing frame
      ctx.fillStyle = "#3a2d28";
      ctx.beginPath();
      ctx.roundRect(-panelLen * 0.5, -5, panelLen, 11, 4);
      ctx.fill();
      ctx.strokeStyle = "#c9974c";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Reflective glass strip
      const glassGrad = ctx.createLinearGradient(-panelLen * 0.45, 0, panelLen * 0.45, 0);
      glassGrad.addColorStop(0, "#4f6278");
      glassGrad.addColorStop(0.45, active ? "#fff0c4" : "#b8cce0");
      glassGrad.addColorStop(1, "#3b4c5e");
      ctx.fillStyle = glassGrad;
      ctx.fillRect(-panelLen * 0.44, -4, panelLen * 0.88, 4.5);

      // Center pivot bolt
      ctx.fillStyle = "#e0b366";
      ctx.beginPath();
      ctx.arc(0, 0.5, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#4d351d";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawSteam() {
    for (const s of steamPuffs) {
      const t = s.life / s.maxLife;
      const alpha = (1 - t) * 0.16;
      ctx.fillStyle = `rgba(235, 215, 200, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHearthGlow() {
    const pulse = 0.88 + Math.sin(glowPhase) * 0.12;
    const radius = Math.max(width, height) * 0.56 * pulse;
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 1.02,
      10,
      width * 0.5,
      height * 1.02,
      radius
    );
    const intensity = clamp(0.24 * settings.glow, 0.08, 0.45);
    grad.addColorStop(0, `rgba(255, 132, 48, ${intensity})`);
    grad.addColorStop(0.45, `rgba(180, 58, 18, ${intensity * 0.45})`);
    grad.addColorStop(1, "rgba(11, 10, 12, 0)");

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  function drawAmbientEmbers() {
    for (const e of ambientEmbers) {
      const fade = clamp(e.y / (height * 0.4), 0, 1);
      const alpha = e.alpha * fade * clamp(settings.glow, 0.3, 1.3);
      ctx.fillStyle = `hsla(${e.hue}, 100%, 66%, ${alpha})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRheostatNodes() {
    for (const node of rheostatNodes) {
      const nx = width * node.rx;
      const ny = height * node.ry;
      const isCool = node.delta < 0;
      const baseColor = isCool ? "#4f9cff" : "#ff8c33";
      const glow = 0.65 + Math.sin(node.pulse) * 0.25;
      const ready = node.cooldown <= 0;

      ctx.save();
      ctx.translate(nx, ny);

      // Soft radial aura
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 38);
      halo.addColorStop(0, isCool ? `rgba(79, 156, 255, ${0.32 * glow})` : `rgba(255, 140, 51, ${0.32 * glow})`);
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.fill();

      // Brass node housing
      ctx.fillStyle = ready ? "#241d1e" : "#161213";
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ready ? baseColor : "#4a3d38";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Label
      ctx.fillStyle = ready ? "#ffe9c6" : "#8a7b72";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.label, 0, 1);

      ctx.restore();
    }
  }

  function drawCharcoalDraft() {
    if (!activeDraft) return;
    const { dir, warn, y, bandH } = activeDraft;
    ctx.save();
    if (warn > 0) {
      const pulse = 0.5 + Math.sin(glowPhase * 12) * 0.4;
      ctx.fillStyle = `rgba(60, 42, 38, ${0.18 + pulse * 0.14})`;
      ctx.fillRect(0, y - bandH * 0.5, width, bandH);
      ctx.strokeStyle = `rgba(255, 130, 50, ${0.35 + pulse * 0.45})`;
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, y - bandH * 0.5, width, bandH);
      ctx.setLineDash([]);

      ctx.fillStyle = `rgba(255, 200, 120, ${0.65 + pulse * 0.35})`;
      ctx.font = "bold 16px system-ui, sans-serif";
      ctx.textAlign = dir === 1 ? "left" : "right";
      ctx.fillText(dir === 1 ? ">>> DRAFT >>>" : "<<< DRAFT <<<", dir === 1 ? 18 : width - 18, y + 6);
    } else {
      const g = ctx.createLinearGradient(0, y - bandH * 0.5, 0, y + bandH * 0.5);
      g.addColorStop(0, "rgba(32, 24, 26, 0)");
      g.addColorStop(0.5, "rgba(32, 24, 26, 0.42)");
      g.addColorStop(1, "rgba(32, 24, 26, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, y - bandH * 0.5, width, bandH);
    }
    ctx.restore();
  }

  function drawSmokeHazards() {
    for (const s of smokeClouds) {
      const alpha = clamp(s.life / s.maxLife, 0, 1) * (switches.vent ? 0.45 : 0.78);
      const grad = ctx.createRadialGradient(s.x, s.y, 6, s.x, s.y, s.radius);
      grad.addColorStop(0, `rgba(24, 20, 22, ${alpha})`);
      grad.addColorStop(0.55, `rgba(52, 42, 44, ${alpha * 0.72})`);
      grad.addColorStop(1, "rgba(32, 24, 26, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 110, 48, ${alpha * 0.25})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawGear(cx, cy, outerR, teeth, angle, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    const innerR = outerR - 8;
    for (let i = 0; i < teeth; i++) {
      const a1 = (i / teeth) * Math.PI * 2;
      const a2 = ((i + 0.35) / teeth) * Math.PI * 2;
      const a3 = ((i + 0.5) / teeth) * Math.PI * 2;
      const a4 = ((i + 0.85) / teeth) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
      else ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
      ctx.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#181314";
    ctx.beginPath();
    ctx.arc(0, 0, innerR * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFireZonesAndPistons() {
    for (const fz of fireZones) {
      const fx = width * fz.rx;
      const fy = height * fz.ry;
      const active = Math.sin(fz.phase) > 0.25;
      ctx.save();
      ctx.translate(fx, fy);

      ctx.fillStyle = "#1d1514";
      ctx.beginPath();
      ctx.ellipse(0, 0, fz.r, fz.r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = active ? "#ff6a2b" : "#4d3830";
      ctx.lineWidth = 2;
      ctx.stroke();

      if (active) {
        const g = ctx.createRadialGradient(0, -6, 2, 0, -6, fz.r);
        g.addColorStop(0, "rgba(255, 224, 128, 0.92)");
        g.addColorStop(0.55, "rgba(255, 92, 24, 0.65)");
        g.addColorStop(1, "rgba(255, 50, 10, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -6, fz.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const p of pistons) {
      const px = width * p.rx;
      const py = height * (p.baseY + Math.sin(p.phase) * p.amp);
      // Track rail
      ctx.fillStyle = "#2b2324";
      ctx.fillRect(px - 4, height * (p.baseY - p.amp), 8, height * p.amp * 2);
      // Moving piston head
      ctx.fillStyle = "#5c4a46";
      ctx.beginPath();
      ctx.roundRect(px - p.w * 0.5, py - p.h * 0.5, p.w, p.h, 5);
      ctx.fill();
      ctx.strokeStyle = "#ff9d42";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawBoss() {
    if (boss) {
      ctx.save();
      ctx.translate(boss.x, boss.y);

      // Guardian aura
      const aura = ctx.createRadialGradient(0, 0, 10, 0, 0, 74);
      aura.addColorStop(0, "rgba(255, 110, 38, 0.42)");
      aura.addColorStop(1, "rgba(255, 60, 10, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();

      // Side spinning gears
      drawGear(-44, 0, 18, 8, glowPhase * 2.2, "#8c694a");
      drawGear(44, 0, 18, 8, -glowPhase * 2.2, "#8c694a");

      // Armored cast-iron chassis
      ctx.fillStyle = boss.hitFlash > 0 ? "#ffe5a3" : "#2c2224";
      ctx.beginPath();
      ctx.roundRect(-38, -28, 76, 56, 12);
      ctx.fill();
      ctx.strokeStyle = "#c9974c";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Glowing furnace core chest
      const core = ctx.createRadialGradient(0, 4, 2, 0, 4, 18);
      core.addColorStop(0, "#fff2c2");
      core.addColorStop(0.55, "#ff7a2b");
      core.addColorStop(1, "#701808");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 4, 17, 0, Math.PI * 2);
      ctx.fill();

      // Sweeping cyclops sensor eye
      ctx.fillStyle = "#161113";
      ctx.fillRect(-20, -18, 40, 10);
      const eyeX = Math.sin(glowPhase * 3.5) * 12;
      ctx.fillStyle = "#ff4a1f";
      ctx.beginPath();
      ctx.arc(eyeX, -13, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Floating HP bar
      const barW = 78;
      ctx.fillStyle = "#140f11";
      ctx.fillRect(-barW / 2, -44, barW, 8);
      ctx.fillStyle = "#ff5b26";
      ctx.fillRect(-barW / 2 + 1, -43, (barW - 2) * (boss.hp / boss.maxHp), 6);
      ctx.strokeStyle = "#c9974c";
      ctx.lineWidth = 1;
      ctx.strokeRect(-barW / 2, -44, barW, 8);

      ctx.restore();
    }

    for (const o of bossOrbs) {
      const g = ctx.createRadialGradient(o.x, o.y, 1, o.x, o.y, o.r * 2);
      g.addColorStop(0, "#fff0bd");
      g.addColorStop(0.5, "#ff6824");
      g.addColorStop(1, "rgba(255, 40, 10, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPowerUps() {
    for (const pu of powerUps) {
      const color = pu.type === "life" ? "#ff5c7a" : pu.type === "shield" ? "#7ce8ff" : "#4fd1ff";
      const glyph = pu.type === "life" ? "♥" : pu.type === "shield" ? "🛡" : "⚡";
      const bob = Math.sin(pu.pulse) * 3.5;

      ctx.save();
      ctx.translate(pu.x, pu.y + bob);

      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      glow.addColorStop(0, color + "88");
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#181418";
      ctx.beginPath();
      ctx.arc(0, 0, pu.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.font = "14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff";
      ctx.fillText(glyph, 0, 1);

      ctx.restore();
    }
  }

  function drawHazards() {
    for (const h of hazards) {
      const progress = clamp(h.warnElapsed / h.warnTime, 0, 1);

      // Pulsing ground warning telegraph
      ctx.save();
      ctx.translate(h.x, h.targetY);
      const pulse = 0.7 + Math.sin(glowPhase * 9) * 0.3;
      const ringR = 26;

      ctx.fillStyle = `rgba(255, 65, 25, ${0.14 + progress * 0.22})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, ringR, ringR * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 110, 48, ${0.45 + pulse * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, ringR * (1 - progress * 0.38), ringR * 0.48 * (1 - progress * 0.38), 0, 0, Math.PI * 2);
      ctx.stroke();

      if (!h.falling) {
        ctx.fillStyle = `rgba(255, 232, 175, ${0.65 + pulse * 0.35})`;
        ctx.font = "bold 14px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("!", 0, -10);
      }
      ctx.restore();

      // Falling molten slag drop
      if (h.falling) {
        const g = ctx.createRadialGradient(h.x, h.y, 2, h.x, h.y, h.radius * 2.2);
        g.addColorStop(0, "rgba(255, 240, 180, 1)");
        g.addColorStop(0.45, "rgba(255, 92, 24, 0.85)");
        g.addColorStop(1, "rgba(255, 50, 10, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffe8a3";
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawShockwaves() {
    for (const sw of shockwaves) {
      const alpha = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = 3 * alpha + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function render() {
    const floorY = height * 0.72;
    const scale = clamp(width / 1100, 0.65, 1.15);

    ctx.save();
    if (shakeTime > 0) {
      const mag = shakeIntensity * (shakeTime / 0.28);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    ctx.fillStyle = "#0b0a0c";
    ctx.fillRect(0, 0, width, height);

    drawFactoryHall();
    drawGrid();
    drawPipes();
    drawGear(width * 0.12, height * 0.34, 42, 10, glowPhase * 0.65, "rgba(92, 70, 56, 0.65)");
    drawGear(width * 0.88, height * 0.34, 48, 12, -glowPhase * 0.55, "rgba(92, 70, 56, 0.65)");
    drawFurnace(width * 0.22, floorY, scale, 0.0);
    drawFurnace(width * 0.5, floorY, scale * 1.15, 2.1);
    drawFurnace(width * 0.78, floorY, scale, 4.2);
    drawMirrorPanels();
    drawSteam();
    if (mode === "playing" && selectedLevel.beltCount >= 3) {
      drawConveyor(height * 0.61, 18, midConveyorOffset, 1, ["ingot", "ore", "plate"]);
    }
    drawConveyor(height * 0.73, 18, upperConveyorOffset, -1, ["ore", "coil"]);
    drawConveyor(height * 0.85, 22, conveyorOffset, 1, ["ingot", "plate"]);
    drawHearthGlow();
    drawAmbientEmbers();

    if (mode !== "playing") {
      ctx.restore();
      return;
    }

    drawRheostatNodes();
    drawFireZonesAndPistons();
    drawPowerUps();
    drawCharcoalDraft();
    drawSmokeHazards();
    drawHazards();
    drawBoss();
    drawShockwaves();

    // Sparks
    for (const s of sparks) {
      const r = s.radius + Math.sin(s.pulse) * 2;
      const haloR = r * (2.2 + 0.45 * settings.glow);
      const glow = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, haloR);
      glow.addColorStop(0, "rgba(255, 224, 140, 0.95)");
      glow.addColorStop(0.45, "rgba(255, 112, 43, 0.45)");
      glow.addColorStop(1, "rgba(255, 106, 43, 0)");

      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(s.x, s.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffe6a6";
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(2, r * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }

    // Burst particles
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (invulnTimer <= 0 || Math.floor(invulnTimer * 14) % 2 === 0) {
      drawPlayer();
    }
    if (shieldTimer > 0) {
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.strokeStyle = `rgba(124, 232, 255, ${0.55 + Math.sin(glowPhase * 6) * 0.25})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, player.radius + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPlayer() {
    const moving = player.speedRatio;
    const stride = Math.sin(player.animTime) * 7.5 * moving;
    const bob = Math.abs(Math.cos(player.animTime)) * -3.5 * moving + Math.sin(player.animTime) * 1.1 * (1 - moving);
    const armSwing = Math.sin(player.animTime) * 0.35 * moving;
    const tilt = clamp(player.vx / 340, -1, 1) * 0.08;

    ctx.save();
    ctx.translate(player.x, player.y);

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
    ctx.beginPath();
    ctx.ellipse(0, 22, 16 - moving * 1.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft forge rim glow around character
    const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 38);
    aura.addColorStop(0, `rgba(255, 132, 48, ${0.18 * settings.glow})`);
    aura.addColorStop(1, "rgba(255, 100, 30, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();

    // Flip horizontally based on facing direction + subtle lean
    ctx.scale(player.facing, 1);
    ctx.rotate(tilt * player.facing);
    ctx.translate(0, bob);

    // Back leg
    ctx.fillStyle = "#261f22";
    ctx.beginPath();
    ctx.roundRect(-8 - stride * 0.5, 7, 7, 13, 2);
    ctx.fill();
    ctx.fillStyle = "#161113";
    ctx.fillRect(-9 - stride * 0.5, 17, 9, 4);

    // Front leg
    ctx.fillStyle = "#342a2e";
    ctx.beginPath();
    ctx.roundRect(1 + stride * 0.5, 7, 7, 13, 2);
    ctx.fill();
    ctx.fillStyle = "#1a1416";
    ctx.fillRect(1 + stride * 0.5, 17, 9, 4);

    // Torso / dark forge tunic
    ctx.fillStyle = "#3e2b27";
    ctx.beginPath();
    ctx.roundRect(-11, -10, 22, 20, 5);
    ctx.fill();

    // Heavy leather blacksmith apron
    ctx.fillStyle = "#7a4424";
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(8, -8);
    ctx.lineTo(10, 12);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#4d2a16";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Brass belt buckle
    ctx.fillStyle = "#2d1a10";
    ctx.fillRect(-11, 2, 22, 4);
    ctx.fillStyle = "#d9a752";
    ctx.fillRect(-2, 1.5, 5, 5);

    // Head
    ctx.fillStyle = "#d9a47c";
    ctx.beginPath();
    ctx.arc(0, -17, 9, 0, Math.PI * 2);
    ctx.fill();

    // Beard
    ctx.fillStyle = "#3a2318";
    ctx.beginPath();
    ctx.arc(1, -14, 7.5, 0.15, Math.PI - 0.15);
    ctx.fill();

    // Forged bandana / brow band & goggles
    ctx.fillStyle = "#5c2b1e";
    ctx.fillRect(-9, -24, 18, 5);
    ctx.fillStyle = "#c9974c";
    ctx.beginPath();
    ctx.arc(-2, -21, 3.2, 0, Math.PI * 2);
    ctx.arc(5, -21, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffb84d";
    ctx.beginPath();
    ctx.arc(-2, -21, 1.6, 0, Math.PI * 2);
    ctx.arc(5, -21, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Front arm & forging hammer (swings smoothly + strikes on spark pickup)
    ctx.save();
    ctx.translate(6, -5);
    ctx.rotate(armSwing - 0.2 + Math.sin(player.hammerStrike * Math.PI) * 1.15);

    // Forearm
    ctx.fillStyle = "#c9926b";
    ctx.beginPath();
    ctx.roundRect(-2, 0, 6, 13, 2);
    ctx.fill();

    // Hammer handle
    ctx.strokeStyle = "#8a5632";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(2, 11);
    ctx.lineTo(14, -4);
    ctx.stroke();

    // Iron hammer head
    ctx.save();
    ctx.translate(15, -5);
    ctx.rotate(-0.85);
    ctx.fillStyle = "#6e737d";
    ctx.fillRect(-5, -4, 10, 8);
    ctx.fillStyle = "#9da3ae";
    ctx.fillRect(-5, -4, 10, 2);
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    updateAmbient(dt);
    if (mode === "playing" && !paused) {
      updateGame(dt);
    }
    render();
  }

  // Menu Navigation
  document.getElementById("nav-play").addEventListener("click", startGame);
  document.getElementById("nav-levels").addEventListener("click", () => showPanel("levels"));
  document.getElementById("nav-settings").addEventListener("click", () => showPanel("settings"));
  document.getElementById("nav-instructions").addEventListener("click", () => showPanel("instructions"));
  document.getElementById("levels-start").addEventListener("click", startGame);

  document.querySelectorAll("[data-back]").forEach((btn) => {
    btn.addEventListener("click", () => showPanel("main"));
  });

  // Settings listeners
  setGlowInput.addEventListener("input", () => {
    settings.glow = parseFloat(setGlowInput.value);
    saveSettings();
  });
  setSpeedInput.addEventListener("input", () => {
    settings.speed = parseFloat(setSpeedInput.value);
    saveSettings();
  });
  setBeltSpeedInput.addEventListener("input", () => {
    settings.beltSpeed = parseFloat(setBeltSpeedInput.value);
    saveSettings();
  });
  setGridInput.addEventListener("change", () => {
    settings.grid = setGridInput.checked;
    saveSettings();
  });
  setReducedInput.addEventListener("change", () => {
    settings.reducedMotion = setReducedInput.checked;
    initAmbientEmbers();
    saveSettings();
  });
  document.getElementById("settings-reset").addEventListener("click", () => {
    settings = { ...DEFAULT_SETTINGS };
    syncSettingsUI();
    initAmbientEmbers();
    saveSettings();
  });

  // Gameplay controls
  window.addEventListener("keydown", (e) => {
    if (mode !== "playing") return;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "KeyP" || e.code === "Space") {
      setPaused(!paused);
      return;
    }
    if (e.code === "KeyR") {
      resetGame();
      return;
    }
    if ((e.code === "ShiftLeft" || e.code === "ShiftRight") && player.dashCooldown <= 0 && !paused) {
      const len = Math.hypot(player.vx, player.vy);
      const dx = len > 10 ? player.vx / len : player.facing;
      const dy = len > 10 ? player.vy / len : 0;
      player.vx = dx * player.baseSpeed * 2.15;
      player.vy = dy * player.baseSpeed * 2.15;
      player.dashCooldown = 1.1;
      player.dashTimer = 0.2;
      burstParticles(player.x, player.y + 8, "#ff9d42", 12);
      playDashSound();
      return;
    }
    if (e.code === "KeyQ" || e.code === "BracketLeft") {
      resistance = clamp(resistance - 5, 0, 100);
      updateHUD();
      return;
    }
    if (e.code === "KeyE" || e.code === "BracketRight") {
      resistance = clamp(resistance + 5, 0, 100);
      updateHUD();
      return;
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (mode !== "playing") return;
    pointer.active = true;
    updatePointer(e);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointer.active || mode !== "playing") return;
    updatePointer(e);
  });

  window.addEventListener("pointerup", () => {
    pointer.active = false;
  });

  audioBtn.addEventListener("click", () => {
    setAudioMuted(!audioMuted);
    if (!audioMuted) startAmbientAudio();
  });
  menuBtn.addEventListener("click", openMenu);
  pauseBtn.addEventListener("click", () => setPaused(!paused));
  overlayActionBtn.addEventListener("click", () => {
    if (victory) {
      if (selectedLevel.id < LEVELS.length) {
        selectedLevel = LEVELS[selectedLevel.id];
        renderLevelCards();
      }
      resetGame();
    } else if (gameOver) {
      resetGame();
    } else {
      setPaused(false);
    }
  });
  overlayMenuBtn.addEventListener("click", openMenu);
  restartBtn.addEventListener("click", resetGame);

  // Interactive rheostat resistance controls
  resistanceSliderEl.addEventListener("input", () => {
    resistance = clamp(parseFloat(resistanceSliderEl.value), 0, 100);
    updateHUD();
  });
  resDecBtn.addEventListener("click", () => {
    resistance = clamp(resistance - 5, 0, 100);
    updateHUD();
  });
  resIncBtn.addEventListener("click", () => {
    resistance = clamp(resistance + 5, 0, 100);
    updateHUD();
  });

  // Mechanical switch toggles with sound effects
  switchButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.switch;
      if (!key || !(key in switches)) return;
      switches[key] = !switches[key];
      btn.classList.toggle("active", switches[key]);
      btn.setAttribute("aria-pressed", String(switches[key]));
      const mirror = mirrors.find((m) => m.key === key);
      if (mirror) mirror.targetAngle += Math.PI / 4; // exact 45 degrees
      playSwitchSound(switches[key]);
    });
  });

  // Responsive resizing
  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(canvasWrap);
  window.addEventListener("resize", resizeCanvas);

  // Boot
  syncSettingsUI();
  renderLevelCards();
  resizeCanvas();
  initAmbientEmbers();
  lastTime = performance.now();
  requestAnimationFrame(loop);
})();
