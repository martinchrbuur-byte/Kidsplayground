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
  const pauseButton = document.getElementById("pauseButton");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const resumeButton = document.getElementById("resumeButton");
  const pauseRestartButton = document.getElementById("pauseRestartButton");
  const difficultySelect = document.getElementById("difficultySelect");
  const difficultyLabel = document.getElementById("difficultyLabel");
  const levelSelect = document.getElementById("levelSelect");
  const worldLabel = document.getElementById("worldLabel");
  const shardProgress = document.getElementById("shardProgress");
  const powerupStatus = document.getElementById("powerupStatus");
  const towerMeter = document.getElementById("towerMeter");
  const goalHint = document.getElementById("goalHint");
  const startKicker = document.getElementById("startKicker");
  const unlockMessage = document.getElementById("unlockMessage");
  const endBonus = document.getElementById("endBonus");
  const menuButton = document.getElementById("menuButton");
  const tutorialBanner = document.getElementById("tutorialBanner");
  const tutorialText = document.getElementById("tutorialText");
  const tutorialSkip = document.getElementById("tutorialSkip");

  const COLS = 15;
  const ROWS = 11;
  const TILE = 48;
  const DIFFICULTIES = {
    easy: { label: "Let", lives: 7, monsterBonus: -1, monsterInterval: 1250, towerCooldown: 4500, towerRadius: 8, autoShotInterval: 1700, freezeMs: 4000, powerupCount: 5 },
    normal: { label: "Normal", lives: 5, monsterBonus: 0, monsterInterval: 1050, towerCooldown: 6000, towerRadius: 7, autoShotInterval: 2200, freezeMs: 3000, powerupCount: 4 },
    hard: { label: "Svær", lives: 3, monsterBonus: 2, monsterInterval: 800, towerCooldown: 8000, towerRadius: 6, autoShotInterval: 2800, freezeMs: 2000, powerupCount: 3 }
  };
  const WORLDS = [
    { name: "Stjerneskoven", floor: ["#f7e9cc", "#f3e0bd"], wall: "#7d6b59", wallDark: "#59483a", wallLight: "#a58e74", style: "classic" },
    { name: "Hulernes dal", floor: ["#e5f0d0", "#d8e8bd"], wall: "#66805b", wallDark: "#40583b", wallLight: "#91aa7b", style: "loops" },
    { name: "Tårnenes passage", floor: ["#e0e8f5", "#d2def0"], wall: "#647ba2", wallDark: "#405575", wallLight: "#91a7c9", style: "rooms" },
    { name: "Månebjergene", floor: ["#eee1f4", "#e3d0ed"], wall: "#80658e", wallDark: "#594365", wallLight: "#ad91b8", style: "open" }
  ];
  const POWERUPS = {
    shield: { label: "Skjold", icon: "S", color: "#43aa8b", duration: 10000 },
    freeze: { label: "Frost", icon: "F", color: "#65b9e8", duration: 5000 },
    speed: { label: "Hastighed", icon: "H", color: "#f29e4c", duration: 8000 },
    heart: { label: "Ekstra liv", icon: "+", color: "#dc4c62", duration: 0 }
  };
  const storedDifficulty = readStorage("difficulty", "normal");
  let difficulty = DIFFICULTIES[storedDifficulty] ? storedDifficulty : "normal";
  let unlockedRound = Math.max(1, Number(readStorage("unlockedRound", "1")) || 1);
  let round = 1;
  let lives = 5;
  let running = false;
  let paused = false;
  let won = false;
  let soundEnabled = true;
  let maze = [];
  let world = WORLDS[0];
  let player = { x: 1, y: 1, rx: 1, ry: 1 };
  let star = { x: 13, y: 9 };
  let tower = { x: 7, y: 5 };
  let caves = [];
  let monsters = [];
  let powerups = [];
  let shards = [];
  let shardsCollected = 0;
  let shardGoal = 1;
  let goalDistances = new Map();
  let towerReadyAt = 0;
  let invulnerableUntil = 0;
  let shieldUntil = 0;
  let speedUntil = 0;
  let flashUntil = 0;
  let shakeUntil = 0;
  let towerPulseUntil = 0;
  let towerEffects = [];
  let lastMonsterMove = 0;
  let lastTowerShot = 0;
  let lastTime = 0;
  let lastFrame = 0;
  let lastPlayerStep = 0;
  let monstersFrozenUntil = 0;
  let tutorialActive = false;
  let tutorialStep = 0;
  let swipeStart = null;
  const heldDirections = [];
  const PLAYER_STEP_MS = 110;
  const reducedMotion = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function readStorage(key, fallback) {
    try { return window.localStorage.getItem(key) || fallback; } catch (_) { return fallback; }
  }

  function writeStorage(key, value) {
    try { window.localStorage.setItem(key, value); } catch (_) { /* Storage is optional. */ }
  }

  function settings() { return DIFFICULTIES[difficulty]; }
  function cellKey(cell) { return `${cell.x},${cell.y}`; }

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
    world = WORLDS[(round - 1) % WORLDS.length];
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

    if (world.style === "loops" || world.style === "open") addMazeLoops(world.style === "open" ? 0.24 : 0.12);
    if (world.style === "rooms" || world.style === "open") addMazeRooms(world.style === "open" ? 3 : 2);

    const openCells = [];
    for (let y = 1; y < ROWS - 1; y += 1) {
      for (let x = 1; x < COLS - 1; x += 1) {
        if (maze[y][x] === 0 && !(x === 1 && y === 1)) openCells.push({ x, y });
      }
    }

    player = { x: 1, y: 1, rx: 1, ry: 1 };
    star = farthestOpenCell(openCells, player);
    const towerOptions = openCells.filter((cell) => distance(cell, star) > 4);
    tower = farthestOpenCell(towerOptions.length ? towerOptions : openCells, player);
    goalDistances = pathDistancesFrom(star);

    caves = [];
    let caveOptions = openCells.filter((cell) =>
      distance(cell, player) > 8 && distance(cell, star) > 3 && distance(cell, tower) > 3
    );
    if (caveOptions.length < 3) {
      caveOptions = openCells.filter((cell) => distance(cell, player) > 4 && distance(cell, star) > 2);
    }
    const caveCount = Math.min(Math.max(1, 2 + Math.ceil(round / 2) + settings().monsterBonus), 7, caveOptions.length);
    while (caves.length < caveCount && caveOptions.length) {
      const index = Math.floor(Math.random() * caveOptions.length);
      caves.push(caveOptions.splice(index, 1)[0]);
    }

    const kinds = round >= 3 ? ["normal", "swift", "tank"] : round >= 2 ? ["normal", "swift"] : ["normal"];
    monsters = caves.map((cave, index) => {
      const kind = kinds[index % kinds.length];
      return { x: cave.x, y: cave.y, rx: cave.x, ry: cave.y, id: index, kind, hp: kind === "tank" ? 2 : 1, nextMoveAt: 0, chasing: false, alertUntil: 0, hitUntil: 0 };
    });
    spawnCollectibles(openCells);
  }

  function addMazeLoops(chance) {
    for (let y = 1; y < ROWS - 1; y += 1) {
      for (let x = 1; x < COLS - 1; x += 1) {
        if (maze[y][x] !== 1 || Math.random() > chance) continue;
        const horizontal = isOpen(x - 1, y) && isOpen(x + 1, y);
        const vertical = isOpen(x, y - 1) && isOpen(x, y + 1);
        if (horizontal || vertical) maze[y][x] = 0;
      }
    }
  }

  function addMazeRooms(count) {
    for (let i = 0; i < count; i += 1) {
      const cx = 2 + Math.floor(Math.random() * (COLS - 4));
      const cy = 2 + Math.floor(Math.random() * (ROWS - 4));
      for (let y = cy - 1; y <= cy + 1; y += 1) {
        for (let x = cx - 1; x <= cx + 1; x += 1) {
          if (x > 0 && x < COLS - 1 && y > 0 && y < ROWS - 1) maze[y][x] = 0;
        }
      }
    }
  }

  function spawnCollectibles(openCells) {
    const occupied = new Set([cellKey(player), cellKey(star), cellKey(tower), ...caves.map(cellKey)]);
    const available = openCells.filter((cell) => !occupied.has(cellKey(cell)) && distance(cell, player) > 2);
    const takeCell = () => {
      if (!available.length) return null;
      const index = Math.floor(Math.random() * available.length);
      return available.splice(index, 1)[0];
    };

    shards = [];
    shardsCollected = 0;
    shardGoal = Math.min(3, 1 + Math.floor((round - 1) / 2));
    for (let i = 0; i < shardGoal; i += 1) {
      const cell = takeCell();
      if (cell) shards.push({ ...cell, id: i });
    }

    powerups = [];
    const types = ["shield", "heart"];
    if (round >= 2) types.push("freeze");
    if (round >= 3) types.push("speed");
    const shieldCell = available.findIndex((cell) => distance(cell, player) <= 6);
    if (shieldCell !== -1) powerups.push({ ...available.splice(shieldCell, 1)[0], type: "shield" });
    while (powerups.length < settings().powerupCount) {
      const cell = takeCell();
      if (!cell) break;
      powerups.push({ ...cell, type: randomChoice(types) });
    }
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
    if (!running || paused) return false;
    const next = { x: player.x + direction.x, y: player.y + direction.y };
    if (!isOpen(next.x, next.y)) return false;
    lastPlayerStep = now;
    player.x = next.x;
    player.y = next.y;
    tutorialEvent("move");
    collectItems(now);
    checkCollisions();
    if (running && distance(player, star) === 0) winRound();
    return true;
  }

  function collectItems(now) {
    for (let i = powerups.length - 1; i >= 0; i -= 1) {
      if (powerups[i].x !== player.x || powerups[i].y !== player.y) continue;
      const item = powerups.splice(i, 1)[0];
      const definition = POWERUPS[item.type];
      if (item.type === "shield") shieldUntil = now + definition.duration;
      if (item.type === "freeze") monstersFrozenUntil = Math.max(monstersFrozenUntil, now + definition.duration);
      if (item.type === "speed") speedUntil = now + definition.duration;
      if (item.type === "heart") lives = Math.min(settings().lives + 2, lives + 1);
      setMessage(`${definition.label} fundet! ${item.type === "heart" ? "Du fik et ekstra liv." : "Det er aktiveret nu."}`);
      playTone(660, 0.1);
      tutorialEvent("powerup");
    }
    for (let i = shards.length - 1; i >= 0; i -= 1) {
      if (shards[i].x !== player.x || shards[i].y !== player.y) continue;
      shards.splice(i, 1);
      shardsCollected += 1;
      if (shardsCollected === shardGoal) {
        lives = Math.min(settings().lives + 2, lives + 1);
        towerReadyAt = 0;
        setMessage("Bonus gennemført! Stjernestøvet gav et liv og opladte tårnet.");
        playTone(784, 0.16);
      } else {
        setMessage(`Stjernestøv fundet: ${shardsCollected}/${shardGoal}.`);
        playTone(580, 0.08);
      }
    }
    updateHud();
  }

  function checkCollisions() {
    const now = performance.now();
    for (let i = monsters.length - 1; i >= 0; i -= 1) {
      if (monsters[i].x !== player.x || monsters[i].y !== player.y) continue;
      if (shieldUntil > now) {
        shieldUntil = 0;
        invulnerableUntil = now + 1200;
        const monster = monsters.splice(i, 1)[0];
        towerEffects.push({ x: monster.rx, y: monster.ry, until: now + 300, color: "#43aa8b" });
        setMessage("Skjoldet reddede dig og fjernede monsteret!");
        playTone(440, 0.14);
      } else {
        loseLife();
      }
      break;
    }
  }

  function loseLife() {
    const now = performance.now();
    if (now < invulnerableUntil) return;
    lives -= 1;
    invulnerableUntil = now + 2500;
    flashUntil = now + 400;
    shakeUntil = now + 300;
    updateHud();
    playTone(150, 0.18);
    if (lives <= 0) {
      endGame();
      return;
    }
    player.x = 1;
    player.y = 1;
    player.rx = 1;
    player.ry = 1;
    monstersFrozenUntil = Math.max(monstersFrozenUntil, now + 1000);
    setMessage("Du blev ramt! Du er tilbage ved start og usårlig et øjeblik.");
  }

  function endGame() {
    running = false;
    paused = false;
    won = false;
    pauseOverlay.classList.add("hidden");
    pauseButton.disabled = true;
    endKicker.textContent = "Forsøg igen!";
    endTitle.textContent = "Monstrene vandt denne gang";
    endMessage.textContent = `Du nåede runde ${round} i ${world.name}. Prøv igen – du har stadig meget mod.`;
    endBonus.textContent = `Bonus: ${shardsCollected}/${shardGoal} stjernestøv fundet.`;
    endButton.textContent = "Prøv runden igen";
    endOverlay.classList.remove("hidden");
    updateHud();
  }

  function winRound() {
    running = false;
    paused = false;
    won = true;
    unlockedRound = Math.max(unlockedRound, round + 1);
    writeStorage("unlockedRound", String(unlockedRound));
    writeStorage("tutorialComplete", "1");
    tutorialActive = false;
    tutorialBanner.classList.add("hidden");
    pauseButton.disabled = true;
    populateLevelSelect();
    endKicker.textContent = `Runde ${round} er vundet!`;
    endTitle.textContent = "Du fandt stjernen!";
    endMessage.textContent = `Flot kæmpet i ${world.name}! ${monsters.length} monstre er tilbage i labyrinten.`;
    endBonus.textContent = shardsCollected === shardGoal
      ? "Bonus gennemført! Du fandt alt stjernestøvet."
      : `Bonus: ${shardsCollected}/${shardGoal} stjernestøv. Næste bane: ${WORLDS[round % WORLDS.length].name}.`;
    endButton.textContent = "Spil næste runde";
    endOverlay.classList.remove("hidden");
    playTone(523, 0.12);
    setTimeout(() => playTone(659, 0.12), 130);
    setTimeout(() => playTone(784, 0.2), 260);
    updateHud();
  }

  function setMessage(text) {
    messageElement.textContent = text;
  }

  function updateHud() {
    const now = performance.now();
    livesElement.textContent = lives > 0 ? "♥ ".repeat(lives).trim() : "Ingen liv";
    livesElement.setAttribute("aria-label", `${lives} liv`);
    roundElement.textContent = String(round);
    difficultyLabel.textContent = settings().label;
    worldLabel.textContent = world.name;
    shardProgress.textContent = `${shardsCollected}/${shardGoal}`;
    const active = [];
    if (shieldUntil > now) active.push(`Skjold ${Math.ceil((shieldUntil - now) / 1000)}s`);
    if (speedUntil > now) active.push(`Hastighed ${Math.ceil((speedUntil - now) / 1000)}s`);
    if (monstersFrozenUntil > now) active.push(`Frost ${Math.ceil((monstersFrozenUntil - now) / 1000)}s`);
    powerupStatus.textContent = active.join(" · ") || "Ingen";
    const direction = getGoalDirection();
    goalHint.textContent = direction ? `Stjernen: ${direction.label}` : "Du er ved stjernen!";
  }

  function hitMonster(monster, now) {
    monster.hp -= 1;
    monster.hitUntil = now + 300;
    towerEffects.push({ x: monster.rx, y: monster.ry, until: now + 350, color: "#ffd166" });
    if (monster.hp > 0) return false;
    monsters = monsters.filter((candidate) => candidate !== monster);
    return true;
  }

  function activateTower() {
    if (!running || paused) return;
    const now = performance.now();
    if (now < towerReadyAt) return;

    towerReadyAt = now + settings().towerCooldown;
    towerPulseUntil = now + 500;
    let destroyed = 0;
    let damaged = 0;
    for (const monster of [...monsters]) {
      if (distance(monster, tower) > settings().towerRadius) continue;
      if (hitMonster(monster, now)) destroyed += 1;
      else damaged += 1;
    }
    tutorialEvent("tower");
    setMessage(destroyed || damaged
      ? `Krafttårnet ramte ${destroyed + damaged} monster${destroyed + damaged === 1 ? "" : "r"}!${damaged ? " Et tankmonster mistede et skjold." : ""}`
      : "Tårnet ramte ingen monstre denne gang.");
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
    const baseDelay = Math.max(500, settings().monsterInterval - round * 35);
    const hasDueMonster = monsters.some((monster) => now >= monster.nextMoveAt);
    if (!hasDueMonster) return;
    lastMonsterMove = now;
    const fromPlayer = pathDistancesFrom(player);

    for (const monster of monsters) {
      if (now < monster.nextMoveAt) continue;
      const kindDelay = monster.kind === "swift" ? 0.65 : monster.kind === "tank" ? 1.4 : 1;
      monster.nextMoveAt = now + baseDelay * kindDelay;
      const reachable = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
        .filter((direction) => isOpen(monster.x + direction.x, monster.y + direction.y));
      if (!reachable.length) continue;
      const here = fromPlayer.get(cellKey(monster)) ?? Infinity;
      const chaseRange = monster.kind === "swift" ? 9 : 7;
      monster.chasing = here <= chaseRange;
      if (monster.chasing) monster.alertUntil = now + baseDelay;
      let step = randomChoice(reachable);
      const chaseChance = monster.kind === "swift" ? 0.8 : monster.kind === "tank" ? 0.45 : 0.6;
      if (monster.chasing && Math.random() < chaseChance) {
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
    if (!running || paused || !heldDirections.length) return;
    const stepMs = speedUntil > now ? 70 : PLAYER_STEP_MS;
    if (now - lastPlayerStep < stepMs) return;
    for (let i = heldDirections.length - 1; i >= 0; i -= 1) {
      if (movePlayer(heldDirections[i], now)) return;
    }
  }

  function autoTowerShot(now) {
    if (now - lastTowerShot < Math.max(1200, settings().autoShotInterval - round * 70)) return;
    lastTowerShot = now;
    let closest = null;
    let closestDistance = Infinity;
    for (const monster of monsters) {
      const d = distance(monster, tower);
      if (d <= settings().towerRadius - 1 && d < closestDistance) {
        closest = monster;
        closestDistance = d;
      }
    }
    if (!closest) return;
    const destroyed = hitMonster(closest, now);
    setMessage(destroyed ? "Krafttårnet ramte et monster!" : "Tårnet beskadigede et tankmonster!");
    playTone(260, 0.08);
  }

  function getGoalDirection() {
    if (!goalDistances.size || (player.x === star.x && player.y === star.y)) return null;
    const current = goalDistances.get(cellKey(player));
    if (current === undefined) return null;
    const directions = [
      { x: 0, y: -1, label: "op", angle: 0 },
      { x: 1, y: 0, label: "højre", angle: Math.PI / 2 },
      { x: 0, y: 1, label: "ned", angle: Math.PI },
      { x: -1, y: 0, label: "venstre", angle: -Math.PI / 2 }
    ];
    let best = null;
    let bestDistance = current;
    for (const direction of directions) {
      const nextDistance = goalDistances.get(`${player.x + direction.x},${player.y + direction.y}`);
      if (nextDistance !== undefined && nextDistance < bestDistance) {
        best = direction;
        bestDistance = nextDistance;
      }
    }
    return best;
  }

  function draw() {
    const now = performance.now();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    if (!reducedMotion && shakeUntil > now) ctx.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (maze[y][x] === 1) drawWall(x, y);
        else {
          ctx.fillStyle = world.floor[(x + y) % 2];
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        }
      }
    }

    drawTowerRange(now);
    for (const cave of caves) drawCave(cave.x, cave.y);
    for (const shard of shards) drawShard(shard.x, shard.y, now);
    for (const powerup of powerups) drawPowerup(powerup, now);
    drawTower(tower.x, tower.y);
    drawStar(star.x, star.y);
    drawTowerEffects(now);

    for (const monster of monsters) drawMonster(monster, now);
    if (now >= invulnerableUntil || Math.floor(now / 120) % 2 === 0) drawPlayer(player.rx, player.ry, now);
    drawGoalArrow();
    drawTutorialHighlight(now);
    ctx.restore();

    if (flashUntil > now) {
      ctx.fillStyle = `rgba(220, 76, 98, ${Math.min(0.35, (flashUntil - now) / 900)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  function drawTowerRange(now) {
    const ready = now >= towerReadyAt;
    const radius = settings().towerRadius * TILE;
    const cx = tower.x * TILE + TILE / 2;
    const cy = tower.y * TILE + TILE / 2;
    ctx.save();
    ctx.fillStyle = ready ? "rgba(74, 143, 203, 0.07)" : "rgba(74, 143, 203, 0.025)";
    ctx.strokeStyle = ready ? "rgba(49, 95, 141, 0.55)" : "rgba(49, 95, 141, 0.2)";
    ctx.lineWidth = ready ? 3 : 1;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawTowerEffects(now) {
    towerEffects = towerEffects.filter((effect) => effect.until > now);
    const cx = tower.x * TILE + TILE / 2;
    const cy = tower.y * TILE + TILE / 2;
    for (const effect of towerEffects) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (effect.until - now) / 180);
      ctx.strokeStyle = effect.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(effect.x * TILE + TILE / 2, effect.y * TILE + TILE / 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawGoalArrow() {
    const direction = getGoalDirection();
    if (!direction) return;
    const cx = player.rx * TILE + TILE / 2;
    const cy = player.ry * TILE + 5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(direction.angle);
    ctx.fillStyle = "#dc4c62";
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(8, 2);
    ctx.lineTo(0, -2);
    ctx.lineTo(-8, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawTutorialHighlight(now) {
    if (!tutorialActive) return;
    let target = player;
    if (tutorialStep === 1 && powerups.length) target = powerups[0];
    if (tutorialStep === 2) target = tower;
    if (tutorialStep === 3) target = star;
    const radius = 25 + Math.sin(now / 180) * 4;
    ctx.save();
    ctx.strokeStyle = "#dc4c62";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(target.x * TILE + TILE / 2, target.y * TILE + TILE / 2, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawShard(x, y, now) {
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2 + Math.sin(now / 300 + x) * 3;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#f7c948";
    ctx.strokeStyle = "#9d7415";
    ctx.lineWidth = 2;
    ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
  }

  function drawPowerup(powerup, now) {
    const definition = POWERUPS[powerup.type];
    const cx = powerup.x * TILE + TILE / 2;
    const cy = powerup.y * TILE + TILE / 2;
    const pulse = 1 + Math.sin(now / 220 + powerup.x) * 0.08;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = definition.color;
    ctx.strokeStyle = "white";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "white";
    ctx.font = "bold 18px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(definition.icon, 0, 1);
    ctx.restore();
  }

  function drawWall(x, y) {
    const px = x * TILE;
    const py = y * TILE;
    ctx.fillStyle = world.wall;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = world.wallDark;
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = world.wallLight;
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
    if (towerPulseUntil > performance.now()) {
      ctx.save();
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 28 + (towerPulseUntil - performance.now()) / 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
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

  function drawMonster(monster, now) {
    const cx = monster.rx * TILE + TILE / 2;
    const cy = monster.ry * TILE + TILE / 2;
    const color = monster.kind === "swift" ? "#e76f51" : monster.kind === "tank" ? "#536d9e" : "#9b59b6";
    const radius = monster.kind === "tank" ? 21 : 18;
    if (monster.chasing || monster.alertUntil > now) {
      ctx.save();
      ctx.strokeStyle = "#dc4c62";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 6 + Math.sin(now / 120) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#dc4c62";
      ctx.font = "bold 22px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("!", cx, cy - radius - 10);
      ctx.restore();
    }
    ctx.fillStyle = monster.hitUntil > now ? "white" : color;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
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
    if (monster.kind === "tank") {
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(cx - 10, cy + 12, 8 * monster.hp, 3);
    }
  }

  function drawPlayer(x, y, now) {
    const cx = x * TILE + TILE / 2;
    const cy = y * TILE + TILE / 2;
    if (shieldUntil > now) {
      ctx.save();
      ctx.strokeStyle = "#43aa8b";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy - 3, 24 + Math.sin(now / 150) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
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
    if (reducedMotion) {
      player.rx = player.x;
      player.ry = player.y;
      for (const monster of monsters) { monster.rx = monster.x; monster.ry = monster.y; }
    } else {
      glide(player, dt);
      for (const monster of monsters) glide(monster, dt);
    }
    if (running && !paused) {
      handleHeldKeys(now);
      moveMonsters(now);
      autoTowerShot(now);
    }
    draw();
    if (now - lastTime > 100) {
      const remaining = Math.max(0, towerReadyAt - now);
      const charge = remaining ? 100 - (remaining / settings().towerCooldown) * 100 : 100;
      towerChargeElement.textContent = remaining ? `${Math.ceil(remaining / 1000)} sek` : "Klar!";
      towerMeter.style.width = `${Math.max(0, Math.min(100, charge))}%`;
      towerMeter.style.background = remaining ? "#f29e4c" : "#43aa8b";
      towerButton.disabled = remaining > 0 || !running || paused;
      updateHud();
      lastTime = now;
    }
    requestAnimationFrame(gameLoop);
  }

  function populateLevelSelect() {
    levelSelect.replaceChildren();
    for (let level = 1; level <= unlockedRound; level += 1) {
      const option = document.createElement("option");
      option.value = String(level);
      option.textContent = `Runde ${level} · ${WORLDS[(level - 1) % WORLDS.length].name}`;
      levelSelect.appendChild(option);
    }
    levelSelect.value = String(Math.min(round, unlockedRound));
    startKicker.textContent = `Runde ${levelSelect.value} · ${WORLDS[(Number(levelSelect.value) - 1) % WORLDS.length].name}`;
    unlockMessage.textContent = unlockedRound > 1 ? `${unlockedRound} baner låst op. Nye baner har nye farver, labyrintformer og monstre.` : "Vind en runde for at låse op for den næste bane.";
  }

  function updateTutorial() {
    tutorialBanner.classList.toggle("hidden", !tutorialActive);
    if (!tutorialActive) return;
    const steps = [
      "1/4: Flyt eventyreren med pile, WASD, swipe eller knapperne.",
      "2/4: Saml en farvet power-up. Skjoldet beskytter dig mod et monster.",
      "3/4: Aktivér krafttårnet med knappen eller mellemrumstasten.",
      "4/4: Find den gyldne stjerne. Den røde pil viser vej!"
    ];
    tutorialText.textContent = steps[tutorialStep];
  }

  function tutorialEvent(event) {
    if (!tutorialActive) return;
    if ((tutorialStep === 0 && event === "move") ||
        (tutorialStep === 1 && event === "powerup") ||
        (tutorialStep === 2 && event === "tower")) {
      tutorialStep += 1;
      updateTutorial();
    }
  }

  function togglePause(force) {
    if (!running) return;
    paused = typeof force === "boolean" ? force : !paused;
    heldDirections.length = 0;
    pauseOverlay.classList.toggle("hidden", !paused);
    pauseButton.textContent = paused ? "▶" : "⏸";
    pauseButton.setAttribute("aria-label", paused ? "Fortsæt spillet" : "Sæt spillet på pause");
    if (paused) setMessage("Spillet er på pause.");
    else setMessage("Fortsæt eventyret – find stjernen!");
  }

  function startRound(selectedRound = round) {
    round = Math.max(1, Math.min(Number(selectedRound) || 1, unlockedRound));
    generateMaze();
    lives = settings().lives;
    running = true;
    paused = false;
    heldDirections.length = 0;
    won = false;
    towerReadyAt = 0;
    invulnerableUntil = 0;
    shieldUntil = 0;
    speedUntil = 0;
    flashUntil = 0;
    shakeUntil = 0;
    towerPulseUntil = 0;
    towerEffects = [];
    lastPlayerStep = 0;
    lastMonsterMove = performance.now();
    monstersFrozenUntil = performance.now() + settings().freezeMs;
    lastTowerShot = performance.now();
    tutorialActive = round === 1 && readStorage("tutorialComplete", "0") !== "1";
    tutorialStep = 0;
    updateTutorial();
    startOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    pauseButton.disabled = false;
    pauseButton.textContent = "⏸";
    pauseButton.setAttribute("aria-label", "Sæt spillet på pause");
    updateHud();
    setMessage(`Find stjernen i ${world.name}. Saml stjernestøv for bonus: ${shardGoal} stk.`);
  }

  document.getElementById("startButton").addEventListener("click", () => startRound(Number(levelSelect.value) || 1));
  endButton.addEventListener("click", () => startRound(won ? round + 1 : round));
  menuButton.addEventListener("click", () => {
    running = false;
    paused = false;
    pauseOverlay.classList.add("hidden");
    endOverlay.classList.add("hidden");
    startOverlay.classList.remove("hidden");
    pauseButton.disabled = true;
    populateLevelSelect();
  });
  towerButton.addEventListener("click", activateTower);
  pauseButton.addEventListener("click", () => togglePause());
  resumeButton.addEventListener("click", () => togglePause(false));
  pauseRestartButton.addEventListener("click", () => startRound(round));
  difficultySelect.value = difficulty;
  difficultySelect.addEventListener("change", () => {
    difficulty = DIFFICULTIES[difficultySelect.value] ? difficultySelect.value : "normal";
    writeStorage("difficulty", difficulty);
    updateHud();
    if (running) setMessage(`Sværheden ${settings().label} gælder fra næste bane.`);
  });
  levelSelect.addEventListener("change", () => {
    round = Number(levelSelect.value) || 1;
    startKicker.textContent = `Runde ${round} · ${WORLDS[(round - 1) % WORLDS.length].name}`;
  });
  tutorialSkip.addEventListener("click", () => {
    tutorialActive = false;
    writeStorage("tutorialComplete", "1");
    updateTutorial();
    setMessage("Tutorial sprunget over. Find stjernen, når du er klar!");
  });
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
    if (event.key === "p" || event.key === "P" || event.key === "Escape") {
      event.preventDefault();
      togglePause();
      return;
    }
    const direction = keyDirections[event.key];
    if (direction) {
      if (event.target && event.target.tagName === "SELECT") return;
      event.preventDefault();
      if (!event.repeat) {
        holdDirection(direction);
        const stepMs = speedUntil > performance.now() ? 70 : PLAYER_STEP_MS;
        if (performance.now() - lastPlayerStep >= stepMs) movePlayer(direction);
      }
    } else if (event.key === " " || event.key === "Enter") {
      if (event.target && ["BUTTON", "SELECT"].includes(event.target.tagName)) return;
      event.preventDefault();
      activateTower();
    }
  });

  window.addEventListener("keyup", (event) => {
    if (keyDirections[event.key]) releaseDirection(keyDirections[event.key]);
  });
  window.addEventListener("blur", () => {
    heldDirections.length = 0;
    if (running && !paused) togglePause(true);
  });

  const buttonDirections = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  for (const button of document.querySelectorAll("[data-direction]")) {
    const direction = buttonDirections[button.dataset.direction];
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (button.setPointerCapture) button.setPointerCapture(event.pointerId);
      holdDirection(direction);
      movePlayer(direction);
    });
    for (const type of ["pointerup", "pointerleave", "pointercancel"]) {
      button.addEventListener(type, () => releaseDirection(direction));
    }
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (!running || paused) return;
    event.preventDefault();
    swipeStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!swipeStart || swipeStart.pointerId !== event.pointerId) return;
    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    const direction = Math.abs(dx) > Math.abs(dy)
      ? { x: Math.sign(dx), y: 0 }
      : { x: 0, y: Math.sign(dy) };
    movePlayer(direction);
  });
  canvas.addEventListener("pointercancel", () => { swipeStart = null; });

  difficultySelect.value = difficulty;
  populateLevelSelect();
  generateMaze();
  updateHud();
  requestAnimationFrame(gameLoop);
})();
