(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const livesElement = document.getElementById("lives");
  const roundElement = document.getElementById("round");
  const towerChargeElement = document.getElementById("towerCharge");
  const towerButton = document.getElementById("towerButton");
  const messageElement = document.getElementById("message");
  const startOverlay = document.getElementById("startOverlay");
  const endOverlay = document.getElementById("endOverlay");
  const endKicker = document.getElementById("endKicker");
  const endTitle = document.getElementById("endTitle");
  const endMessage = document.getElementById("endMessage");
  const endButton = document.getElementById("endButton");
  const soundButton = document.getElementById("soundButton");

  const COLS = 15;
  const ROWS = 11;
  const TILE = 48;
  let round = 1;
  let lives = 5;
  let running = false;
  let won = false;
  let soundEnabled = true;
  let maze = [];
  let player = { x: 1, y: 1 };
  let star = { x: 13, y: 9 };
  let tower = { x: 7, y: 5 };
  let caves = [];
  let monsters = [];
  let towerReadyAt = 0;
  let invulnerableUntil = 0;
  let lastMonsterMove = 0;
  let lastTowerShot = 0;
  let lastTime = 0;
  let lastFrame = 0;
  let lastPlayerStep = 0;
  let monstersFrozenUntil = 0;
  const heldDirections = [];
  const PLAYER_STEP_MS = 110;

  const keyDirections = {
    ArrowUp: { x: 0, y: -1 }, w: { x: 0, y: -1 }, W: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 }, s: { x: 0, y: 1 }, S: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 }, a: { x: -1, y: 0 }, A: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 }, d: { x: 1, y: 0 }, D: { x: 1, y: 0 }
  };

  function randomChoice(items) {
    return items[Math.floor(Math.random() * items.length)];
  }

  function generateMaze() {
    maze = Array.from({ length: ROWS }, () => Array(COLS).fill(1));
    const stack = [{ x: 1, y: 1 }];
    maze[1][1] = 0;

    while (stack.length) {
      const current = stack[stack.length - 1];
      const options = [
        { x: current.x + 2, y: current.y },
        { x: current.x - 2, y: current.y },
        { x: current.x, y: current.y + 2 },
        { x: current.x, y: current.y - 2 }
      ].filter((next) => next.x > 0 && next.x < COLS - 1 && next.y > 0 && next.y < ROWS - 1 && maze[next.y][next.x] === 1);

      if (!options.length) {
        stack.pop();
        continue;
      }

      const next = randomChoice(options);
      maze[(current.y + next.y) / 2][(current.x + next.x) / 2] = 0;
      maze[next.y][next.x] = 0;
      stack.push(next);
    }

    const openCells = [];
    for (let y = 1; y < ROWS - 1; y += 1) {
      for (let x = 1; x < COLS - 1; x += 1) {
        if (maze[y][x] === 0 && !(x === 1 && y === 1)) openCells.push({ x, y });
      }
    }

    star = farthestOpenCell(openCells, { x: 1, y: 1 });
    tower = farthestOpenCell(openCells.filter((cell) => distance(cell, star) > 4), { x: 1, y: 1 });

    caves = [];
    player = { x: 1, y: 1, rx: 1, ry: 1 };
    const caveOptions = openCells.filter((cell) =>
      distance(cell, player) > 8 &&
      distance(cell, star) > 3 &&
      distance(cell, tower) > 3
    );
    const caveCount = Math.min(2 + Math.ceil(round / 2), 6, caveOptions.length);
    while (caves.length < caveCount) {
      const candidate = randomChoice(caveOptions);
      if (!caves.some((cave) => cave.x === candidate.x && cave.y === candidate.y)) {
        caves.push(candidate);
      }
    }

    monsters = caves.map((cave, index) => ({ x: cave.x, y: cave.y, rx: cave.x, ry: cave.y, id: index }));
  }

  function distance(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  function farthestOpenCell(openCells, from) {
    const reachable = new Map([[`${from.x},${from.y}`, 0]]);
    const queue = [from];
    let farthest = from;
    let farthestDistance = 0;

    while (queue.length) {
      const current = queue.shift();
      const currentDistance = reachable.get(`${current.x},${current.y}`);
      if (currentDistance > farthestDistance) {
        farthestDistance = currentDistance;
        farthest = current;
      }
      for (const direction of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
        const next = { x: current.x + direction.x, y: current.y + direction.y };
        const key = `${next.x},${next.y}`;
        if (maze[next.y]?.[next.x] === 0 && !reachable.has(key)) {
          reachable.set(key, currentDistance + 1);
          queue.push(next);
        }
      }
    }
    return farthest;
  }

  function isOpen(x, y) {
    return x >= 0 && x < COLS && y >= 0 && y < ROWS && maze[y][x] === 0;
  }

  function movePlayer(direction, now = performance.now()) {
    if (!running) return false;
    const next = { x: player.x + direction.x, y: player.y + direction.y };
    if (!isOpen(next.x, next.y)) return false;
    lastPlayerStep = now;
    player.x = next.x;
    player.y = next.y;
    checkCollisions();
    if (running && distance(player, star) === 0) winRound();
    return true;
  }

  function checkCollisions() {
    for (let i = monsters.length - 1; i >= 0; i -= 1) {
      if (monsters[i].x === player.x && monsters[i].y === player.y) {
        loseLife();
        break;
      }
    }
  }

  function loseLife() {
    const now = performance.now();
    if (now < invulnerableUntil) return;
    lives -= 1;
    invulnerableUntil = now + 2500;
    updateHud();
    playTone(150, 0.18);
    if (lives <= 0) {
      endGame();
      return;
    }
    setMessage("Du blev ramt! Pas på monsteret.");
  }

  function endGame() {
    running = false;
    endKicker.textContent = "Forsøg igen!";
    endTitle.textContent = "Monstrene vandt denne gang";
    endMessage.textContent = "Du har stadig meget mod. Prøv labyrinten igen.";
    endButton.textContent = "Spil runden igen";
    endOverlay.classList.remove("hidden");
  }

  function winRound() {
    running = false;
    won = true;
    endKicker.textContent = `Runde ${round} er vundet!`;
    endTitle.textContent = "Du fandt stjernen!";
    endMessage.textContent = `Flot kæmpet! Tårnet fandt ${monsters.length} monstre tilbage i labyrinten.`;
    endButton.textContent = "Spil næste runde";
    endOverlay.classList.remove("hidden");
    playTone(523, 0.12);
    setTimeout(() => playTone(659, 0.12), 130);
    setTimeout(() => playTone(784, 0.2), 260);
  }

  function setMessage(text) {
    messageElement.textContent = text;
  }

  function updateHud() {
    livesElement.textContent = lives > 0 ? "♥ ".repeat(lives).trim() : "Ingen liv";
    livesElement.setAttribute("aria-label", `${lives} liv`);
    roundElement.textContent = String(round);
  }

  function activateTower() {
    if (!running) return;
    const now = performance.now();
    if (now < towerReadyAt) return;

    towerReadyAt = now + 6000;
    let destroyed = 0;
    monsters = monsters.filter((monster) => {
      if (distance(monster, tower) <= 7) {
        destroyed += 1;
        return false;
      }
      return true;
    });
    setMessage(destroyed ? `Krafttårnet ødelagde ${destroyed} monster${destroyed === 1 ? "" : "r"}!` : "Tårnet ramte ingen monstre denne gang.");
    playTone(392, 0.16);
  }

  function pathDistancesFrom(origin) {
    const distances = new Map([[`${origin.x},${origin.y}`, 0]]);
    const queue = [origin];
    for (let i = 0; i < queue.length; i += 1) {
      const current = queue[i];
      const d = distances.get(`${current.x},${current.y}`);
      for (const direction of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
        const next = { x: current.x + direction.x, y: current.y + direction.y };
        const key = `${next.x},${next.y}`;
        if (isOpen(next.x, next.y) && !distances.has(key)) {
          distances.set(key, d + 1);
          queue.push(next);
        }
      }
    }
    return distances;
  }

  function moveMonsters(now) {
    if (now < monstersFrozenUntil) return;
    if (now - lastMonsterMove < Math.max(550, 1100 - round * 40)) return;
    lastMonsterMove = now;
    const fromPlayer = pathDistancesFrom(player);

    for (const monster of monsters) {
      const reachable = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
        .filter((direction) => isOpen(monster.x + direction.x, monster.y + direction.y));
      if (!reachable.length) continue;
      const here = fromPlayer.get(`${monster.x},${monster.y}`) ?? Infinity;
      let step = randomChoice(reachable);
      if (here <= 7 && Math.random() < 0.6) {
        const closer = reachable.filter((direction) =>
          (fromPlayer.get(`${monster.x + direction.x},${monster.y + direction.y}`) ?? Infinity) < here);
        if (closer.length) step = closer[0];
      }
      monster.x += step.x;
      monster.y += step.y;
    }
    checkCollisions();
  }

  function glide(entity, dt) {
    const k = 1 - Math.exp(-dt / 45);
    entity.rx += (entity.x - entity.rx) * k;
    entity.ry += (entity.y - entity.ry) * k;
    if (Math.abs(entity.x - entity.rx) < 0.002) entity.rx = entity.x;
    if (Math.abs(entity.y - entity.ry) < 0.002) entity.ry = entity.y;
  }

  function handleHeldKeys(now) {
    if (!running || !heldDirections.length || now - lastPlayerStep < PLAYER_STEP_MS) return;
    for (let i = heldDirections.length - 1; i >= 0; i -= 1) {
      if (movePlayer(heldDirections[i], now)) return;
    }
  }

  function autoTowerShot(now) {
    if (now - lastTowerShot < Math.max(1500, 2200 - round * 100)) return;
    lastTowerShot = now;
    let closest = null;
    let closestDistance = Infinity;
    for (const monster of monsters) {
      const d = distance(monster, tower);
      if (d <= 6 && d < closestDistance) {
        closest = monster;
        closestDistance = d;
      }
    }
    if (!closest) return;
    monsters = monsters.filter((monster) => monster !== closest);
    setMessage("Krafttårnet ramte et monster!");
    playTone(260, 0.08);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (maze[y][x] === 1) drawWall(x, y);
        else {
          ctx.fillStyle = (x + y) % 2 ? "#f3e0bd" : "#f7e9cc";
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
      }
    }

    for (const cave of caves) drawCave(cave.x, cave.y);
    drawTower(tower.x, tower.y);
    drawStar(star.x, star.y);

    for (const monster of monsters) drawMonster(monster.rx, monster.ry);

    if (performance.now() >= invulnerableUntil || Math.floor(performance.now() / 120) % 2 === 0) {
      drawPlayer(player.rx, player.ry);
    }
  }

  function drawWall(x, y) {
    const px = x * TILE;
    const py = y * TILE;
    ctx.fillStyle = "#7d6b59";
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = "#59483a";
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = "#a58e74";
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 23);
    ctx.lineTo(px + 44, py + 23);
    ctx.moveTo(px + 24, py + 4);
    ctx.lineTo(px + 24, py + 23);
    ctx.moveTo(px + 12, py + 23);
    ctx.lineTo(px + 12, py + 44);
    ctx.stroke();
  }

  function drawCave(x, y) {
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    ctx.fillStyle = "#3f4a52";
    ctx.beginPath();
    ctx.arc(cx, cy + 7, 18, Math.PI, 0);
    ctx.lineTo(cx + 18, cy + 17);
    ctx.lineTo(cx - 18, cy + 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#182029";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 10, 11, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTower(x, y) {
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    ctx.fillStyle = "#4a8fcb";
    ctx.fillRect(cx - 15, cy - 16, 30, 32);
    ctx.fillStyle = "#315f8d";
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 16);
    ctx.lineTo(cx, cy - 31);
    ctx.lineTo(cx + 20, cy - 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(cx, cy - 2, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStar(x, y) {
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(performance.now() / 1200);
    ctx.fillStyle = "#ffd166";
    ctx.strokeStyle = "#9d7415";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 ? 10 : 21;
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawMonster(x, y) {
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    ctx.fillStyle = "#9b59b6";
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 5, 4, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy - 5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#18304b";
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 5, 2, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy - 5, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(x, y) {
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    ctx.fillStyle = "#43aa8b";
    ctx.beginPath();
    ctx.arc(cx, cy - 3, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#18304b";
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 7, 2, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy - 7, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#18304b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy - 1, 7, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  function playTone(frequency, duration) {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const audio = playTone.context || (playTone.context = new AudioContext());
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value = frequency;
      oscillator.type = "sine";
      gain.gain.setValueAtTime(0.08, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + duration);
    } catch (_) {
      soundEnabled = false;
    }
  }

  function gameLoop(now) {
    const dt = Math.min(now - (lastFrame || now), 50);
    lastFrame = now;
    glide(player, dt);
    for (const monster of monsters) glide(monster, dt);
    if (running) {
      handleHeldKeys(now);
      moveMonsters(now);
      autoTowerShot(now);
    }
    draw();
    if (now - lastTime > 100) {
      const remaining = Math.max(0, towerReadyAt - now);
      towerChargeElement.textContent = remaining ? `${Math.ceil(remaining / 1000)} sek` : "Klar!";
      towerButton.disabled = remaining > 0 || !running;
      lastTime = now;
    }
    requestAnimationFrame(gameLoop);
  }

  function startRound() {
    generateMaze();
    lives = 5;
    running = true;
    heldDirections.length = 0;
    won = false;
    towerReadyAt = 0;
    invulnerableUntil = 0;
    lastMonsterMove = performance.now();
    monstersFrozenUntil = performance.now() + 3000;
    lastTowerShot = performance.now();
    startOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");
    updateHud();
    setMessage("Find stjernen. Kæmpe murene kan ikke passeres!");
  }

  document.getElementById("startButton").addEventListener("click", startRound);
  endButton.addEventListener("click", () => {
    if (won) {
      round += 1;
    } else {
      round = 1;
    }
    startRound();
  });
  towerButton.addEventListener("click", activateTower);
  soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundButton.textContent = soundEnabled ? "🔊" : "🔇";
    soundButton.setAttribute("aria-label", soundEnabled ? "Slå lyd fra" : "Slå lyd til");
  });

  function holdDirection(direction) {
    const index = heldDirections.indexOf(direction);
    if (index !== -1) heldDirections.splice(index, 1);
    heldDirections.push(direction);
  }

  function releaseDirection(direction) {
    const index = heldDirections.indexOf(direction);
    if (index !== -1) heldDirections.splice(index, 1);
  }

  window.addEventListener("keydown", (event) => {
    const direction = keyDirections[event.key];
    if (direction) {
      event.preventDefault();
      if (!event.repeat) {
        holdDirection(direction);
        if (performance.now() - lastPlayerStep >= PLAYER_STEP_MS) movePlayer(direction);
      }
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      activateTower();
    }
  });

  window.addEventListener("keyup", (event) => {
    if (keyDirections[event.key]) releaseDirection(keyDirections[event.key]);
  });
  window.addEventListener("blur", () => { heldDirections.length = 0; });

  const buttonDirections = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  for (const button of document.querySelectorAll("[data-direction]")) {
    const direction = buttonDirections[button.dataset.direction];
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      holdDirection(direction);
      movePlayer(direction);
    });
    for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
      button.addEventListener(type, () => releaseDirection(direction));
    }
  }

  generateMaze();
  updateHud();
  requestAnimationFrame(gameLoop);
})();
