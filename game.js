(() => {
  const canvasWrap = document.getElementById("canvas-wrap");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("score");
  const sizeReadoutEl = document.getElementById("size-readout");
  const pauseBtn = document.getElementById("toggle-pause");
  const restartBtn = document.getElementById("btn-restart");
  const overlayEl = document.getElementById("overlay");
  const overlayTitleEl = document.getElementById("overlay-title");
  const overlaySubtitleEl = document.getElementById("overlay-subtitle");
  const overlayActionBtn = document.getElementById("overlay-action");

  // Logical CSS-pixel dimensions of the canvas
  let width = 800;
  let height = 600;
  let dpr = 1;

  // Game state
  let paused = false;
  let score = 0;
  let lastTime = 0;
  let spawnTimer = 0;
  let rafId = 0;

  const keys = new Set();
  const pointer = { active: false, x: 0, y: 0 };

  const player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 16,
    speed: 360,
  };

  let sparks = [];
  let particles = [];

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

    // Keep player proportionally positioned on resize
    if (prevWidth > 0 && prevHeight > 0) {
      player.x = clamp((player.x / prevWidth) * width, player.radius, width - player.radius);
      player.y = clamp((player.y / prevHeight) * height, player.radius, height - player.radius);
    } else {
      player.x = width / 2;
      player.y = height / 2;
    }

    sizeReadoutEl.textContent = `${width}×${height} @${dpr.toFixed(dpr % 1 === 0 ? 0 : 1)}x`;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function spawnSpark() {
    const margin = 28;
    sparks.push({
      x: margin + Math.random() * Math.max(1, width - margin * 2),
      y: margin + Math.random() * Math.max(1, height - margin * 2),
      radius: 7 + Math.random() * 5,
      pulse: Math.random() * Math.PI * 2,
      life: 6 + Math.random() * 4,
    });
  }

  function burstParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 70 + Math.random() * 140;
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
    spawnTimer = 0.2;
    player.x = width / 2;
    player.y = height / 2;
    player.vx = 0;
    player.vy = 0;

    for (let i = 0; i < 4; i++) spawnSpark();
    setPaused(false);
  }

  function setPaused(nextPaused) {
    paused = nextPaused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";

    if (paused) {
      overlayTitleEl.textContent = "Paused";
      overlaySubtitleEl.textContent = "Move with WASD / Arrow keys or drag on the canvas.";
      overlayActionBtn.textContent = "Resume";
      overlayEl.classList.remove("hidden");
    } else {
      overlayEl.classList.add("hidden");
      lastTime = performance.now();
    }
  }

  function update(dt) {
    // Keyboard movement
    let ix = 0;
    let iy = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) ix -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) ix += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) iy -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) iy += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      player.vx = (ix / len) * player.speed;
      player.vy = (iy / len) * player.speed;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
    } else if (pointer.active) {
      const dx = pointer.x - player.x;
      const dy = pointer.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 4) {
        const step = Math.min(dist, player.speed * dt);
        player.x += (dx / dist) * step;
        player.y += (dy / dist) * step;
      }
    }

    player.x = clamp(player.x, player.radius, width - player.radius);
    player.y = clamp(player.y, player.radius, height - player.radius);

    // Spawn sparks periodically
    spawnTimer -= dt;
    if (spawnTimer <= 0 && sparks.length < 8) {
      spawnSpark();
      spawnTimer = 1.4;
    }

    // Update sparks & check collection
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.pulse += dt * 4.5;
      s.life -= dt;

      const dist = Math.hypot(player.x - s.x, player.y - s.y);
      if (dist < player.radius + s.radius) {
        score += 10;
        scoreEl.textContent = `SCORE ${score}`;
        burstParticles(s.x, s.y, "#ffb347", 16);
        sparks.splice(i, 1);
        continue;
      }

      if (s.life <= 0) {
        sparks.splice(i, 1);
      }
    }

    // Update particles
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
    const step = 48;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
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

  function render() {
    ctx.fillStyle = "#0d0f14";
    ctx.fillRect(0, 0, width, height);

    drawGrid();

    // Sparks
    for (const s of sparks) {
      const r = s.radius + Math.sin(s.pulse) * 2;
      const glow = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, r * 2.4);
      glow.addColorStop(0, "rgba(255, 210, 110, 0.95)");
      glow.addColorStop(0.45, "rgba(255, 122, 61, 0.45)");
      glow.addColorStop(1, "rgba(255, 122, 61, 0)");

      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffe29a";
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(2, r * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Player ember orb
    const orbGlow = ctx.createRadialGradient(
      player.x,
      player.y,
      2,
      player.x,
      player.y,
      player.radius * 2.2
    );
    orbGlow.addColorStop(0, "rgba(255, 240, 220, 1)");
    orbGlow.addColorStop(0.4, "rgba(255, 122, 61, 0.85)");
    orbGlow.addColorStop(1, "rgba(255, 122, 61, 0)");

    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius * 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff1e0";
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(now) {
    rafId = requestAnimationFrame(loop);
    if (paused) return;

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    update(dt);
    render();
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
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
    pointer.active = true;
    updatePointer(e);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointer.active) return;
    updatePointer(e);
  });

  window.addEventListener("pointerup", () => {
    pointer.active = false;
  });

  pauseBtn.addEventListener("click", () => setPaused(!paused));
  overlayActionBtn.addEventListener("click", () => setPaused(false));
  restartBtn.addEventListener("click", resetGame);

  // Responsive resizing
  const resizeObserver = new ResizeObserver(resizeCanvas);
  resizeObserver.observe(canvasWrap);
  window.addEventListener("resize", resizeCanvas);

  // Boot
  resizeCanvas();
  resetGame();
  lastTime = performance.now();
  rafId = requestAnimationFrame(loop);
})();
