const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const startScreen = document.getElementById("startScreen");
const finishScreen = document.getElementById("finishScreen");
const startButton = document.getElementById("startButton");
const restartButton = document.getElementById("restartButton");
const soundButton = document.getElementById("soundButton");
const finishBadge = document.getElementById("finishBadge");
const finishTitle = document.getElementById("finishTitle");
const finishText = document.getElementById("finishText");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const WORLD_WIDTH = 4200;
const GRAVITY = 0.72;

let gameState = "menu";
let cameraX = 0;
let soundEnabled = true;
let audioContext = null;
let musicTimer = null;
let lastTime = 0;

const keys = new Set();

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function roundedRect(x, y, w, h, radius, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ensureAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
}

function tone(frequency, duration, type = "square", volume = 0.05, delay = 0) {
  if (!soundEnabled) return;
  ensureAudio();

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime + delay;

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.03);
}

function playJump() {
  tone(420, 0.08, "square", 0.045);
  tone(620, 0.10, "square", 0.035, 0.05);
}

function playCoin() {
  tone(900, 0.07, "sine", 0.06);
  tone(1250, 0.10, "sine", 0.045, 0.05);
}

function playHit() {
  tone(190, 0.12, "sawtooth", 0.055);
  tone(110, 0.18, "sawtooth", 0.04, 0.05);
}

function playWin() {
  [523, 659, 784, 1047].forEach((frequency, index) => {
    tone(frequency, index === 3 ? 0.35 : 0.16, "triangle", 0.06, index * 0.13);
  });
}

function startMusic() {
  stopMusic();
  if (!soundEnabled) return;

  const melody = [
    523, 659, 784, 659,
    587, 698, 880, 698,
    659, 784, 988, 784,
    392, 494, 587, 494
  ];
  let index = 0;

  musicTimer = setInterval(() => {
    if (gameState !== "playing" || !soundEnabled) return;
    tone(melody[index % melody.length], 0.11, "triangle", 0.018);
    index += 1;
  }, 135);
}

function stopMusic() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

class Platform {
  constructor(x, y, w, h = 42) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
  }

  draw() {
    const x = this.x - cameraX;

    ctx.fillStyle = "#9d5a35";
    ctx.fillRect(x, this.y, this.w, this.h);

    ctx.fillStyle = "#4cc96d";
    ctx.fillRect(x, this.y, this.w, 13);

    ctx.fillStyle = "#208a45";
    ctx.fillRect(x, this.y + 10, this.w, 5);

    ctx.strokeStyle = "rgba(78, 41, 27, 0.42)";
    ctx.lineWidth = 2;

    for (let offset = 16; offset < this.w; offset += 42) {
      ctx.beginPath();
      ctx.moveTo(x + offset, this.y + 24);
      ctx.lineTo(x + offset + 18, this.y + 24);
      ctx.stroke();
    }
  }
}

class Coin {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.w = 25;
    this.h = 32;
    this.collected = false;
    this.phase = Math.random() * Math.PI * 2;
  }

  update() {
    this.phase += 0.1;
  }

  draw() {
    if (this.collected) return;

    const centerX = this.x - cameraX + this.w / 2;
    const centerY = this.y + this.h / 2 + Math.sin(this.phase) * 5;
    const width = Math.max(6, 19 * Math.abs(Math.cos(this.phase)));

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(width / 20, 1);
    ctx.fillStyle = "#ffd83d";
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff3a6";
    ctx.beginPath();
    ctx.ellipse(-2, -1, 3, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class Enemy {
  constructor(x, y, left, right, color = "#8c4c33") {
    this.x = x;
    this.y = y;
    this.w = 46;
    this.h = 42;
    this.left = left;
    this.right = right;
    this.vx = 2;
    this.alive = true;
    this.color = color;
  }

  update() {
    if (!this.alive) return;

    this.x += this.vx;

    if (this.x <= this.left || this.x + this.w >= this.right) {
      this.vx *= -1;
    }
  }

  draw() {
    if (!this.alive) return;

    const x = this.x - cameraX;

    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.ellipse(x + 23, this.y + 22, 23, 21, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(x + 15, this.y + 15, 6, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 31, this.y + 15, 6, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#171725";
    ctx.beginPath();
    ctx.arc(x + 17, this.y + 17, 2.5, 0, Math.PI * 2);
    ctx.arc(x + 29, this.y + 17, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#171725";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 9, this.y + 7);
    ctx.lineTo(x + 19, this.y + 11);
    ctx.moveTo(x + 37, this.y + 7);
    ctx.lineTo(x + 27, this.y + 11);
    ctx.stroke();
  }
}

class Player {
  constructor() {
    this.startX = 95;
    this.startY = 480;
    this.x = this.startX;
    this.y = this.startY;
    this.w = 44;
    this.h = 60;
    this.vx = 0;
    this.vy = 0;
    this.speed = 5.8;
    this.jumpPower = -14.4;
    this.onGround = false;
    this.facing = 1;
    this.coins = 0;
    this.lives = 3;
    this.invincible = 0;
  }

  resetPosition() {
    this.x = this.startX;
    this.y = this.startY;
    this.vx = 0;
    this.vy = 0;
  }

  jump() {
    if (!this.onGround || gameState !== "playing") return;
    this.vy = this.jumpPower;
    this.onGround = false;
    playJump();
  }

  hurt() {
    if (this.invincible > 0) return false;

    this.lives -= 1;
    this.invincible = 110;
    playHit();
    this.resetPosition();

    return this.lives <= 0;
  }

  update() {
    this.vx = 0;

    if (keys.has("ArrowLeft") || keys.has("KeyA")) {
      this.vx = -this.speed;
      this.facing = -1;
    }

    if (keys.has("ArrowRight") || keys.has("KeyD")) {
      this.vx = this.speed;
      this.facing = 1;
    }

    this.x += this.vx;

    for (const platform of platforms) {
      if (rectsOverlap(this, platform)) {
        if (this.vx > 0) this.x = platform.x - this.w;
        if (this.vx < 0) this.x = platform.x + platform.w;
      }
    }

    this.vy += GRAVITY;
    this.vy = Math.min(this.vy, 18);
    this.y += this.vy;
    this.onGround = false;

    for (const platform of platforms) {
      if (!rectsOverlap(this, platform)) continue;

      if (this.vy > 0) {
        this.y = platform.y - this.h;
        this.vy = 0;
        this.onGround = true;
      } else if (this.vy < 0) {
        this.y = platform.y + platform.h;
        this.vy = 0;
      }
    }

    this.x = Math.max(0, this.x);

    if (this.invincible > 0) this.invincible -= 1;
  }

  draw() {
    if (this.invincible > 0 && Math.floor(this.invincible / 6) % 2 === 0) return;

    const x = this.x - cameraX;
    const y = this.y;

    ctx.fillStyle = "#5b3428";
    roundedRect(x + 3, y + 47, 16, 13, 5, "#5b3428");
    roundedRect(x + 25, y + 47, 16, 13, 5, "#5b3428");

    roundedRect(x + 7, y + 25, 30, 27, 8, "#275fe8");
    roundedRect(x + 2, y + 30, 11, 18, 5, "#275fe8");
    roundedRect(x + 31, y + 30, 11, 18, 5, "#275fe8");

    ctx.fillStyle = "#ffc69a";
    ctx.beginPath();
    ctx.arc(x + 22, y + 18, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#743d27";
    ctx.beginPath();
    ctx.arc(x + 22, y + 15, 16, Math.PI, Math.PI * 2);
    ctx.strokeStyle = "#743d27";
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.fillStyle = "#ff405f";
    ctx.beginPath();
    ctx.ellipse(x + 22, y + 5, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.facing > 0) {
      roundedRect(x + 22, y + 8, 20, 5, 3, "#ff405f");
      ctx.fillStyle = "#171725";
      ctx.beginPath();
      ctx.arc(x + 30, y + 18, 3, 0, Math.PI * 2);
      ctx.fill();
      roundedRect(x + 31, y + 24, 10, 4, 2, "#743d27");
    } else {
      roundedRect(x + 2, y + 8, 20, 5, 3, "#ff405f");
      ctx.fillStyle = "#171725";
      ctx.beginPath();
      ctx.arc(x + 14, y + 18, 3, 0, Math.PI * 2);
      ctx.fill();
      roundedRect(x + 3, y + 24, 10, 4, 2, "#743d27");
    }

    ctx.fillStyle = "#ffd83d";
    ctx.beginPath();
    ctx.arc(x + 15, y + 34, 3, 0, Math.PI * 2);
    ctx.arc(x + 29, y + 34, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

let player;
let platforms;
let coins;
let enemies;
let flag;

function buildLevel() {
  player = new Player();

  platforms = [
    new Platform(0, 585, 700),
    new Platform(790, 585, 440),
    new Platform(1320, 585, 610),
    new Platform(2020, 585, 560),
    new Platform(2690, 585, 570),
    new Platform(3350, 585, 850),

    new Platform(250, 475, 170, 30),
    new Platform(520, 410, 150, 30),
    new Platform(840, 480, 170, 30),
    new Platform(1080, 395, 160, 30),
    new Platform(1380, 455, 180, 30),
    new Platform(1650, 380, 160, 30),
    new Platform(2100, 470, 170, 30),
    new Platform(2350, 390, 170, 30),
    new Platform(2790, 455, 190, 30),
    new Platform(3100, 375, 170, 30),
    new Platform(3460, 460, 200, 30)
  ];

  coins = [
    new Coin(300, 420), new Coin(360, 420),
    new Coin(560, 355), new Coin(620, 355),
    new Coin(885, 425), new Coin(950, 425),
    new Coin(1125, 340), new Coin(1180, 340),
    new Coin(1425, 400), new Coin(1490, 400),
    new Coin(1695, 325), new Coin(1755, 325),
    new Coin(2145, 415), new Coin(2210, 415),
    new Coin(2395, 335), new Coin(2460, 335),
    new Coin(2840, 400), new Coin(2910, 400),
    new Coin(3145, 320), new Coin(3210, 320),
    new Coin(3505, 405), new Coin(3580, 405),
    new Coin(3770, 525), new Coin(3860, 525)
  ];

  enemies = [
    new Enemy(490, 543, 430, 660),
    new Enemy(900, 543, 810, 1190, "#7d4932"),
    new Enemy(1450, 543, 1340, 1880, "#9e423a"),
    new Enemy(2160, 543, 2040, 2550, "#6b4c9a"),
    new Enemy(2830, 543, 2710, 3220, "#9b6331"),
    new Enemy(3560, 543, 3370, 4100, "#754d34")
  ];

  flag = {
    x: 4020,
    y: 385,
    w: 65,
    h: 200
  };

  cameraX = 0;
}

function startGame() {
  ensureAudio();
  buildLevel();
  gameState = "playing";
  startScreen.classList.remove("visible");
  finishScreen.classList.remove("visible");
  startMusic();
}

function finishGame(win) {
  gameState = win ? "win" : "gameover";
  stopMusic();

  finishBadge.textContent = win ? "ПОБЕДА" : "ИГРА ОКОНЧЕНА";
  finishTitle.textContent = win ? "Уровень пройден!" : "Попробуем ещё раз";
  finishText.textContent = win
    ? `Ты собрала ${player.coins} монет из ${coins.length} и дошла до финиша.`
    : `Собрано монет: ${player.coins}. Нажми кнопку и попробуй снова.`;

  finishScreen.classList.add("visible");

  if (win) playWin();
}

function update() {
  if (gameState !== "playing") return;

  player.update();

  for (const coin of coins) {
    coin.update();

    if (!coin.collected && rectsOverlap(player, coin)) {
      coin.collected = true;
      player.coins += 1;
      playCoin();
    }
  }

  for (const enemy of enemies) {
    enemy.update();

    if (!enemy.alive || !rectsOverlap(player, enemy)) continue;

    const landedOnEnemy =
      player.vy > 0 &&
      player.y + player.h - enemy.y < 25 &&
      player.y + player.h / 2 < enemy.y + enemy.h / 2;

    if (landedOnEnemy) {
      enemy.alive = false;
      player.vy = -10;
      playCoin();
    } else if (player.hurt()) {
      finishGame(false);
      return;
    }
  }

  if (player.y > HEIGHT + 120 && player.hurt()) {
    finishGame(false);
    return;
  }

  if (rectsOverlap(player, flag)) {
    finishGame(true);
    return;
  }

  const target = player.x + player.w / 2 - WIDTH / 2;
  const clamped = Math.max(0, Math.min(target, WORLD_WIDTH - WIDTH));
  cameraX += (clamped - cameraX) * 0.11;
}

function drawCloud(x, y, scale = 1) {
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.arc(x, y, 28 * scale, 0, Math.PI * 2);
  ctx.arc(x + 34 * scale, y - 13 * scale, 35 * scale, 0, Math.PI * 2);
  ctx.arc(x + 70 * scale, y, 28 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x, y, 70 * scale, 28 * scale);
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  gradient.addColorStop(0, "#68caff");
  gradient.addColorStop(0.68, "#b9ebff");
  gradient.addColorStop(1, "#eefaff");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "#ffe881";
  ctx.beginPath();
  ctx.arc(920, 105, 54, 0, Math.PI * 2);
  ctx.fill();

  const cloudPositions = [
    [110, 115, 1.05],
    [500, 160, 0.8],
    [900, 100, 0.9],
    [1380, 135, 1.2],
    [1900, 95, 1.05],
    [2450, 145, 0.9],
    [3100, 100, 1.2]
  ];

  for (const [x, y, scale] of cloudPositions) {
    drawCloud(x - cameraX * 0.08, y, scale);
  }

  const hills = [
    [80, 560, 210], [430, 565, 260], [860, 560, 200],
    [1330, 570, 280], [1870, 560, 220], [2420, 568, 260],
    [3050, 562, 220], [3700, 565, 300]
  ];

  for (const [x, y, radius] of hills) {
    const drawX = x - cameraX * 0.18;
    ctx.fillStyle = "#74cf88";
    ctx.beginPath();
    ctx.arc(drawX, y, radius, Math.PI, 0);
    ctx.fill();

    ctx.fillStyle = "rgba(190, 244, 183, 0.6)";
    ctx.beginPath();
    ctx.arc(drawX - 40, y - 35, radius * 0.48, Math.PI, 0);
    ctx.fill();
  }
}

function drawFlag() {
  const x = flag.x - cameraX;

  ctx.fillStyle = "#f2f2f5";
  ctx.fillRect(x + 34, flag.y, 7, flag.h);

  ctx.fillStyle = "#ffd83d";
  ctx.beginPath();
  ctx.arc(x + 37.5, flag.y, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ff405f";
  ctx.beginPath();
  ctx.moveTo(x + 34, flag.y + 18);
  ctx.lineTo(x - 30, flag.y + 44);
  ctx.lineTo(x + 34, flag.y + 70);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#80563b";
  ctx.fillRect(x + 10, flag.y + flag.h - 10, 58, 10);
}

function drawHud() {
  roundedRect(18, 16, WIDTH - 36, 55, 18, "rgba(9, 14, 38, 0.88)");

  ctx.fillStyle = "#ffd83d";
  ctx.font = "900 21px system-ui";
  ctx.fillText(`МОНЕТЫ ${player.coins}/${coins.length}`, 42, 51);

  ctx.fillStyle = "#ffffff";
  ctx.fillText(`ЖИЗНИ ${player.lives}`, 290, 51);

  ctx.textAlign = "center";
  ctx.fillText("SUPER YULIA ADVENTURE", WIDTH / 2, 51);

  ctx.textAlign = "right";
  ctx.fillStyle = "#cdd8f3";
  ctx.font = "800 17px system-ui";
  ctx.fillText("R — начать заново", WIDTH - 42, 51);
  ctx.textAlign = "left";
}

function draw() {
  drawBackground();

  if (!platforms) return;

  for (const platform of platforms) platform.draw();
  for (const coin of coins) coin.draw();
  for (const enemy of enemies) enemy.draw();

  drawFlag();
  player.draw();
  drawHud();
}

function gameLoop(time) {
  const delta = Math.min(2, (time - lastTime) / 16.67 || 1);
  lastTime = time;

  for (let i = 0; i < Math.ceil(delta); i += 1) {
    update();
  }

  draw();
  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(event.code)) {
    event.preventDefault();
  }

  keys.add(event.code);

  if (["Space", "ArrowUp", "KeyW"].includes(event.code)) {
    player?.jump();
  }

  if (event.code === "KeyR" && gameState !== "menu") {
    startGame();
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", startGame);

soundButton.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundButton.textContent = soundEnabled ? "🔊 Звук включён" : "🔇 Звук выключен";

  if (soundEnabled && gameState === "playing") {
    ensureAudio();
    startMusic();
  } else {
    stopMusic();
  }
});

buildLevel();
requestAnimationFrame(gameLoop);
