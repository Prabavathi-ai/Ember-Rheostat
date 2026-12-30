(() => {
  const LEVELS = [
    { id: 1, name: "I. Kindling", meta: "Calm hearth • 5 max sparks", spawnRate: 1.5, maxSparks: 5, life: 9 },
    { id: 2, name: "II. Bellows", meta: "Steady draft • 6 max sparks", spawnRate: 1.25, maxSparks: 6, life: 7.5 },
    { id: 3, name: "III. Temper", meta: "Hot steel • 7 max sparks", spawnRate: 1.0, maxSparks: 7, life: 6.2 },
    { id: 4, name: "IV. Quench", meta: "Rapid cooling • 8 max sparks", spawnRate: 0.8, maxSparks: 8, life: 5.0 },
    { id: 5, name: "V. Masterwork", meta: "White heat • 9 max sparks", spawnRate: 0.65, maxSparks: 9, life: 4.2 },
  ];

  const DEFAULT_SETTINGS = {
    glow: 1,
    speed: 1,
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
  const sizeReadoutEl = document.getElementById("size-readout");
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
  const setGridInput = document.getElementById("set-grid");
  const setReducedInput = document.getElementById("set-reduced");

  const overlayEl = document.getElementById("overlay");
  const overlayActionBtn = document.getElementById("overlay-action");
  const overlayMenuBtn = document.getElementById("overlay-menu");

  // Responsive canvas dimensions
  let width = 800;
  let height = 600;
  let dpr = 1;

  // App state
  let mode = "menu"; // "menu" | "playing"
  let paused = false;
  let score = 0;
  let selectedLevel = LEVELS[0];
  let settings = loadSettings();
  let lastTime = 0;
  let spawnTimer = 0;
  let glowPhase = 0;

  const keys = new Set();
  const pointer = { active: false, x: 0, y: 0 };

  const player = {
    x: 0,
    y: 0,
    radius: 16,
    baseSpeed: 360,
  };

  let sparks = [];
  let particles = [];
  let ambientEmbers = [];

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
    setGridInput.checked = Boolean(settings.grid);
    setReducedInput.checked = Boolean(settings.reducedMotion);
  }

  function renderLevelCards() {
    levelGrid.innerHTML = "";
    for (const lvl of LEVELS) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "level-card" + (lvl.id === selectedLevel.id ? " selected" : "");
      card.innerHTML = `<span class="lvl-name">${lvl.name}</span><span class="lvl-meta">${lvl.meta}</span>`;
      card.addEventListener("click", () => {
        selectedLevel = lvl;
        selectedLevelLabel.textContent = lvl.name;
        renderLevelCards();
      });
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
    overlayEl.classList.add("hidden");
    menuLayer.classList.remove("hidden");
    showPanel("main");
  }

  function startGame() {
    mode = "playing";
    menuLayer.classList.add("hidden");
    hudEl.classList.remove("hidden");
    levelBadgeEl.textContent = `LVL ${selectedLevel.id}`;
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

  function initAmbientEmbers() {
    ambientEmbers = [];
    const count = settings.reducedMotion ? 22 : 58;
    for (let i = 0; i < count; i++) {
      ambientEmbers.push(createAmbientEmber(true));
    }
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

  function resetGame() {
    score = 0;
    scoreEl.textContent = "SCORE 0";
    sparks = [];
    particles = [];
    spawnTimer = 0.25;
    player.x = width / 2;
    player.y = height / 2;

    for (let i = 0; i < Math.min(4, selectedLevel.maxSparks); i++) {
      spawnSpark();
    }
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
    glowPhase += dt * 1.4 * speedFactor;

    for (let i = 0; i < ambientEmbers.length; i++) {
      const e = ambientEmbers[i];
      e.y -= e.vy * dt * speedFactor;
      e.x += (e.drift + Math.sin(glowPhase + e.swayOffset) * 18) * dt * speedFactor;

      if (e.y < -18 || e.x < -30 || e.x > width + 30) {
        ambientEmbers[i] = createAmbientEmber(false);
      }
    }
  }

  function updateGame(dt) {
    const moveSpeed = player.baseSpeed * settings.speed;
    let ix = 0;
    let iy = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) ix -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) ix += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) iy -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) iy += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      player.x += (ix / len) * moveSpeed * dt;
      player.y += (iy / len) * moveSpeed * dt;
    } else if (pointer.active) {
      const dx = pointer.x - player.x;
      const dy = pointer.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const step = Math.min(dist, moveSpeed * dt);
        player.x += (dx / dist) * step;
        player.y += (dy / dist) * step;
      }
    }

    player.x = clamp(player.x, player.radius, width - player.radius);
    player.y = clamp(player.y, player.radius, height - player.radius);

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
        scoreEl.textContent = `SCORE ${score}`;
        burstParticles(s.x, s.y, "#ffb347", 16);
        sparks.splice(i, 1);
        continue;
      }

      if (s.life <= 0) sparks.splice(i, 1);
    }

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

  function drawHearthGlow() {
    const pulse = 0.88 + Math.sin(glowPhase) * 0.12;
    const radius = Math.max(width, height) * 0.58 * pulse;
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 1.02,
      10,
      width * 0.5,
      height * 1.02,
      radius
    );
    const intensity = clamp(0.28 * settings.glow, 0.08, 0.5);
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

  function render() {
    ctx.fillStyle = "#0b0a0c";
    ctx.fillRect(0, 0, width, height);

    drawGrid();
    drawHearthGlow();
    drawAmbientEmbers();

    if (mode !== "playing") return;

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

    // Player ember orb
    const orbHalo = player.radius * (2.1 + 0.45 * settings.glow);
    const orbGlow = ctx.createRadialGradient(player.x, player.y, 2, player.x, player.y, orbHalo);
    orbGlow.addColorStop(0, "rgba(255, 245, 225, 1)");
    orbGlow.addColorStop(0.4, "rgba(255, 116, 48, 0.85)");
    orbGlow.addColorStop(1, "rgba(255, 106, 43, 0)");

    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(player.x, player.y, orbHalo, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff2e0";
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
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

  menuBtn.addEventListener("click", openMenu);
  pauseBtn.addEventListener("click", () => setPaused(!paused));
  overlayActionBtn.addEventListener("click", () => setPaused(false));
  overlayMenuBtn.addEventListener("click", openMenu);
  restartBtn.addEventListener("click", resetGame);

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
