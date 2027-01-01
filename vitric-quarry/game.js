(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const startBtn = document.getElementById("startBtn");
  const resetBtn = document.getElementById("resetBtn");
  const levelLabel = document.getElementById("levelLabel");
  const gustLabel = document.getElementById("gustLabel");

  const W = canvas.width;
  const H = canvas.height;
  const SUPPLY_VOLTS = 12.0;

  // --- Level Definitions ---
  const LEVELS = [
    {
      name: "Calm Quarry",
      hint: "Hint: Slide the wiper near center (~6.0V / 6.0V) to align the twin-motor lift.",
      isStarter: true,
      pot: { x: 140, y: 480, w: 680, t: 0.15 },
      tokenStart: { x: 120, y: 260 },
      goal: { x: 820, y: 260, r: 22 },
      gustInterval: 999,
      gustDuration: 0,
      gustForce: 0,
      ledges: [
        { x: 70, y: 290, w: 280, h: 18, type: "solid" },
        { x: 640, y: 290, w: 250, h: 18, type: "solid" }
      ],
      baffle: { x: 330, baseY: 290, maxH: 90, minVolts: 5.0 },
      bridge: { x: 360, yBase: 375, yTarget: 290, w: 270, h: 16, minVolts: 5.5 }
    },
    {
      name: "Basalt Shelf",
      hint: "",
      isStarter: false,
      pot: { x: 140, y: 480, w: 680, t: 0.25 },
      tokenStart: { x: 120, y: 260 },
      goal: { x: 820, y: 260, r: 22 },
      gustInterval: 4.5,
      gustDuration: 1.5,
      gustForce: 260,
      ledges: [
        { x: 70, y: 290, w: 220, h: 18, type: "solid" },
        { x: 340, y: 290, w: 180, h: 16, type: "cleavage", integrity: 1.0 },
        { x: 690, y: 290, w: 200, h: 18, type: "solid" }
      ],
      // Motor A drives wind-shield baffle; Motor B drives quarry lift bridge
      baffle: { x: 315, baseY: 290, maxH: 110, minVolts: 6.0 },
      bridge: { x: 525, yBase: 360, yTarget: 290, w: 160, h: 16, minVolts: 4.5 }
    },
    {
      name: "Vitric Gorge",
      hint: "Precise division! Motor A needs >= 7.2V to block strong gusts; Motor B needs >= 4.2V to hold the span.",
      pot: { x: 140, y: 480, w: 680, t: 0.5 },
      tokenStart: { x: 110, y: 220 },
      goal: { x: 830, y: 220, r: 22 },
      gustInterval: 3.8,
      gustDuration: 1.6,
      gustForce: 320,
      ledges: [
        { x: 60, y: 250, w: 190, h: 18, type: "solid" },
        { x: 260, y: 250, w: 150, h: 16, type: "cleavage", integrity: 1.0 },
        { x: 590, y: 250, w: 130, h: 16, type: "cleavage", integrity: 1.0 },
        { x: 730, y: 250, w: 170, h: 18, type: "solid" }
      ],
      baffle: { x: 245, baseY: 250, maxH: 120, minVolts: 7.2 },
      bridge: { x: 415, yBase: 380, yTarget: 250, w: 170, h: 16, minVolts: 4.2 }
    },
    {
      name: "Obsidian Spire",
      hint: "Final calibration: keep Motor A >= 6.8V and Motor B >= 4.8V. Cleavage planes crack if the token lingers!",
      pot: { x: 140, y: 480, w: 680, t: 0.15 },
      tokenStart: { x: 110, y: 200 },
      goal: { x: 840, y: 200, r: 22 },
      gustInterval: 3.2,
      gustDuration: 1.6,
      gustForce: 360,
      ledges: [
        { x: 60, y: 230, w: 160, h: 18, type: "solid" },
        { x: 230, y: 230, w: 140, h: 16, type: "cleavage", integrity: 1.0 },
        { x: 380, y: 230, w: 140, h: 16, type: "cleavage", integrity: 1.0 },
        { x: 710, y: 230, w: 190, h: 18, type: "solid" }
      ],
      baffle: { x: 215, baseY: 230, maxH: 125, minVolts: 6.8 },
      bridge: { x: 525, yBase: 390, yTarget: 230, w: 180, h: 16, minVolts: 4.8 }
    }
  ];

  // --- Game State ---
  let state = "menu"; // "menu" | "playing" | "won" | "lost"
  let levelIndex = 0;
  let pot = { x: 140, y: 480, w: 680, t: 0.5 };
  let draggingWiper = false;

  let token = { x: 120, y: 260, vx: 0, vy: 0, r: 13, onGround: false };
  let ledges = [];
  let baffle = null;
  let bridge = null;
  let goal = null;

  let gustTimer = 0;
  let gustActive = false;
  let particles = [];
  let shards = [];
  let lastTime = 0;
  let starterCleared = false;

  function loadLevel(idx) {
    levelIndex = idx;
    const lvl = LEVELS[levelIndex];
    pot = {
      ...lvl.pot,
      shape: "rect",
      state: "idle",
      resetValue: lvl.pot.t
    };
    token = {
      x: lvl.tokenStart.x,
      y: lvl.tokenStart.y,
      vx: 58,
      vy: 0,
      r: 13,
      shape: "circle",
      state: "idle",
      resetValue: { ...lvl.tokenStart },
      onGround: false
    };
    ledges = lvl.ledges.map((l) => ({
      ...l,
      shape: "rect",
      state: "idle",
      resetValue: l.integrity ?? 1.0,
      shattered: false
    }));
    baffle = {
      ...lvl.baffle,
      shape: "rect",
      state: "idle",
      resetValue: 0,
      currentH: 0
    };
    bridge = {
      ...lvl.bridge,
      shape: "rect",
      state: "idle",
      resetValue: lvl.bridge.yBase,
      currentY: lvl.bridge.yBase
    };
    goal = {
      ...lvl.goal,
      shape: "circle",
      state: "idle",
      resetValue: { ...lvl.goal }
    };
    gustTimer = 0;
    gustActive = false;
    particles = [];
    shards = [];
    levelLabel.textContent = `LEVEL ${levelIndex + 1} / ${LEVELS.length}`;
    gustLabel.textContent = "WIND: CALM";
  }

  function showOverlay(title, desc, btnText) {
    overlayTitle.textContent = title;
    overlayDesc.innerHTML = desc;
    startBtn.textContent = btnText;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  startBtn.addEventListener("click", () => {
    if (state === "menu" || state === "lost") {
      loadLevel(levelIndex);
      state = "playing";
      hideOverlay();
    } else if (state === "won") {
      if (levelIndex + 1 < LEVELS.length) {
        loadLevel(levelIndex + 1);
      } else {
        loadLevel(0);
      }
      state = "playing";
      hideOverlay();
    }
  });

  resetBtn.addEventListener("click", () => {
    loadLevel(levelIndex);
    state = "playing";
    hideOverlay();
  });

  // --- Pointer Input for Wiper Contact ---
  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (state !== "playing") return;
    const pos = getCanvasPos(e);
    const wiperX = pot.x + pot.t * pot.w;
    if (Math.abs(pos.x - wiperX) < 34 && Math.abs(pos.y - pot.y) < 34) {
      draggingWiper = true;
      canvas.setPointerCapture(e.pointerId);
    } else if (
      pos.x >= pot.x - 10 &&
      pos.x <= pot.x + pot.w + 10 &&
      Math.abs(pos.y - pot.y) < 28
    ) {
      pot.t = Math.max(0, Math.min(1, (pos.x - pot.x) / pot.w));
      draggingWiper = true;
      canvas.setPointerCapture(e.pointerId);
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!draggingWiper || state !== "playing") return;
    const pos = getCanvasPos(e);
    pot.t = Math.max(0, Math.min(1, (pos.x - pot.x) / pot.w));
  });

  canvas.addEventListener("pointerup", () => {
    draggingWiper = false;
  });

  function spawnShards(x, y, w) {
    for (let i = 0; i < 18; i++) {
      shards.push({
        x: x + Math.random() * w,
        y,
        vx: (Math.random() - 0.5) * 180,
        vy: -Math.random() * 120 - 20,
        size: 4 + Math.random() * 6,
        life: 1.0
      });
    }
  }

  // --- Update Simulation ---
  function update(dt) {
    if (state !== "playing") return;

    const lvl = LEVELS[levelIndex];
    const voltsA = SUPPLY_VOLTS * (1 - pot.t);
    const voltsB = SUPPLY_VOLTS * pot.t;

    // Twin Motor responses & interactive states (idle | selected | completed)
    pot.state = draggingWiper ? "selected" : state === "won" ? "completed" : "idle";

    const targetBaffleH =
      voltsA >= baffle.minVolts
        ? baffle.maxH
        : (voltsA / baffle.minVolts) * baffle.maxH * 0.45;
    baffle.currentH += (targetBaffleH - baffle.currentH) * Math.min(1, dt * 6);
    baffle.state =
      voltsA >= baffle.minVolts
        ? "completed"
        : draggingWiper
          ? "selected"
          : "idle";

    const bridgeRatio = Math.min(1, voltsB / bridge.minVolts);
    const targetBridgeY =
      bridge.yBase + (bridge.yTarget - bridge.yBase) * bridgeRatio;
    bridge.currentY += (targetBridgeY - bridge.currentY) * Math.min(1, dt * 6);
    bridge.state =
      voltsB >= bridge.minVolts
        ? "completed"
        : draggingWiper
          ? "selected"
          : "idle";

    // Wind Gust Cycle (inactive on calm starter stage)
    if (lvl.gustForce > 0) {
      gustTimer += dt;
      const cycle = lvl.gustInterval + lvl.gustDuration;
      const phase = gustTimer % cycle;
      gustActive = phase >= lvl.gustInterval;

      if (gustActive) {
        gustLabel.textContent = "WIND: GUSTING!";
        if (Math.random() < 0.65) {
          particles.push({
            x: W + 10,
            y: 90 + Math.random() * 260,
            vx: -480 - Math.random() * 220,
            len: 24 + Math.random() * 34,
            life: 1.0
          });
        }
      } else if (lvl.gustInterval - phase < 1.2) {
        gustLabel.textContent = "WIND: WARNING";
      } else {
        gustLabel.textContent = "WIND: CALM";
      }
    } else {
      gustActive = false;
      gustLabel.textContent = "WIND: CALM";
    }

    // Update wind particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.life -= dt * 0.7;
      if (p.x < -60 || p.life <= 0) particles.splice(i, 1);
    }

    // Update glass shards
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 420 * dt;
      s.life -= dt * 0.9;
      if (s.life <= 0) shards.splice(i, 1);
    }

    // Token Physics
    const shielded =
      baffle.currentH >= baffle.maxH * 0.85 && token.x > baffle.x - 10;
    if (gustActive && !shielded) {
      token.vx -= lvl.gustForce * dt;
    } else {
      // Gentle forward drive toward goal
      token.vx += (62 - token.vx) * Math.min(1, dt * 2.5);
    }

    token.vy += 520 * dt; // gravity
    token.x += token.vx * dt;
    token.y += token.vy * dt;
    token.onGround = false;

    // Collide with ledges
    for (const l of ledges) {
      if (l.shattered) continue;
      if (
        token.x + token.r * 0.6 > l.x &&
        token.x - token.r * 0.6 < l.x + l.w &&
        token.y + token.r >= l.y &&
        token.y + token.r <= l.y + l.h + 14 &&
        token.vy >= 0
      ) {
        token.y = l.y - token.r;
        token.vy = 0;
        token.onGround = true;

        if (l.type === "cleavage") {
          l.integrity -= dt * 0.42;
          if (l.integrity <= 0) {
            l.shattered = true;
            spawnShards(l.x, l.y, l.w);
          }
        }
      }
    }

    // Collide with Motor B bridge
    if (
      token.x + token.r * 0.6 > bridge.x &&
      token.x - token.r * 0.6 < bridge.x + bridge.w &&
      token.y + token.r >= bridge.currentY &&
      token.y + token.r <= bridge.currentY + bridge.h + 14 &&
      token.vy >= 0
    ) {
      token.y = bridge.currentY - token.r;
      token.vy = 0;
      token.onGround = true;
    }

    // Check Goal
    const dx = token.x - goal.x;
    const dy = token.y - goal.y;
    if (Math.hypot(dx, dy) < goal.r + token.r) {
      state = "won";
      goal.state = "completed";
      pot.state = "completed";
      if (lvl.isStarter) starterCleared = true;
      const isFinal = levelIndex + 1 >= LEVELS.length;
      showOverlay(
        isFinal ? "QUARRY MASTERED" : "LEVEL COMPLETE",
        isFinal
          ? "All vitric-edge potentiometers calibrated! The lightweight token cleared every cleavage plane."
          : `<strong>${lvl.name}</strong> cleared! Ready for the next volcanic shelf.`,
        isFinal ? "Play Again" : "Next Level"
      );
      return;
    }

    // Check Fall / Out of Bounds
    if (token.y > 425 || token.x < 10 || token.x > W - 10) {
      state = "lost";
      showOverlay(
        "TOKEN SHATTERED",
        "The lightweight token was pushed off an unguarded ledge or fell through a cleavage plane.",
        "Retry Level"
      );
    }
  }

  // --- Render ---
  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Background quarry silhouettes
    ctx.fillStyle = "#110d18";
    ctx.beginPath();
    ctx.moveTo(0, 440);
    ctx.lineTo(180, 320);
    ctx.lineTo(390, 410);
    ctx.lineTo(620, 280);
    ctx.lineTo(840, 370);
    ctx.lineTo(W, 310);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    const lvl = LEVELS[levelIndex];
    const voltsA = SUPPLY_VOLTS * (1 - pot.t);
    const voltsB = SUPPLY_VOLTS * pot.t;

    // Short hint on starter stage only, removed after success
    if (lvl.hint && !starterCleared) {
      ctx.fillStyle = "#5eead4";
      ctx.font = "600 13px Segoe UI, sans-serif";
      ctx.fillText(lvl.hint, 28, 30);
    }

    // Wind particles
    ctx.strokeStyle = "rgba(94, 234, 212, 0.55)";
    ctx.lineWidth = 2;
    for (const p of particles) {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.len, p.y);
      ctx.stroke();
    }

    // Ledges
    for (const l of ledges) {
      if (l.shattered) continue;
      if (l.type === "solid") {
        ctx.fillStyle = "#2b223b";
        ctx.fillRect(l.x, l.y, l.w, l.h);
        ctx.fillStyle = "#483a61";
        ctx.fillRect(l.x, l.y, l.w, 4);
      } else {
        // Cleavage plane (vitric glass)
        ctx.fillStyle = `rgba(94, 234, 212, ${0.25 + l.integrity * 0.45})`;
        ctx.fillRect(l.x, l.y, l.w, l.h);
        ctx.strokeStyle = "#5eead4";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(l.x, l.y, l.w, l.h);
      }
    }

    // Motor A Wind-Guard Baffle (idle | selected | completed)
    ctx.fillStyle =
      baffle.state === "completed"
        ? "#5eead4"
        : baffle.state === "selected"
          ? "#ffd6ba"
          : "#ff7b3b";
    ctx.fillRect(
      baffle.x,
      baffle.baseY - baffle.currentH,
      12,
      baffle.currentH
    );

    // Motor B Quarry Lift Bridge (idle | selected | completed)
    ctx.fillStyle =
      bridge.state === "completed"
        ? "#5eead4"
        : bridge.state === "selected"
          ? "#ffd6ba"
          : "#c084fc";
    ctx.fillRect(bridge.x, bridge.currentY, bridge.w, bridge.h);

    // Goal Socket (idle | completed)
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, goal.r, 0, Math.PI * 2);
    ctx.strokeStyle = goal.state === "completed" ? "#ffffff" : "#5eead4";
    ctx.lineWidth = goal.state === "completed" ? 4 : 3;
    ctx.stroke();
    ctx.fillStyle =
      goal.state === "completed"
        ? "rgba(94, 234, 212, 0.55)"
        : "rgba(94, 234, 212, 0.16)";
    ctx.fill();

    // Lightweight Token
    ctx.beginPath();
    ctx.arc(token.x, token.y, token.r, 0, Math.PI * 2);
    ctx.fillStyle = "#ff7b3b";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#ffd6ba";
    ctx.stroke();

    // Glass Shards
    ctx.fillStyle = "#5eead4";
    for (const s of shards) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillRect(s.x, s.y, s.size, s.size * 0.6);
    }
    ctx.globalAlpha = 1;

    // --- Vitric-Edge Potentiometer Assembly ---
    ctx.fillStyle = "#181322";
    ctx.fillRect(30, 425, W - 60, 95);
    ctx.strokeStyle = "#2c243b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(30, 425, W - 60, 95);

    // Track
    ctx.fillStyle = "#2c243b";
    ctx.fillRect(pot.x, pot.y - 5, pot.w, 10);
    ctx.fillStyle = "#5eead4";
    ctx.fillRect(pot.x, pot.y - 2, pot.t * pot.w, 4);

    // Wiper Contact (idle | selected | completed)
    const wiperX = pot.x + pot.t * pot.w;
    if (pot.state === "selected") {
      ctx.beginPath();
      ctx.arc(wiperX, pot.y, 21, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(wiperX, pot.y, 15, 0, Math.PI * 2);
    ctx.fillStyle =
      pot.state === "completed"
        ? "#5eead4"
        : pot.state === "selected"
          ? "#ffd6ba"
          : "#ff7b3b";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = pot.state === "completed" ? "#ffffff" : "#5eead4";
    ctx.stroke();

    // Twin Motor Voltage Readouts
    ctx.fillStyle = "#ece7f5";
    ctx.font = "bold 14px Segoe UI, sans-serif";
    ctx.fillText(`MOTOR A (Baffle): ${voltsA.toFixed(1)}V`, pot.x, 452);
    ctx.fillText(
      `MOTOR B (Lift): ${voltsB.toFixed(1)}V`,
      pot.x + pot.w - 175,
      452
    );
  }

  // --- Single requestAnimationFrame Loop ---
  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  loadLevel(0);
  requestAnimationFrame(loop);
})();
