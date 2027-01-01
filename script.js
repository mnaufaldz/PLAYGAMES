const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const highScoreEl = document.getElementById('highScore');
const startBtn = document.getElementById('startBtn');
const menuOverlay = document.getElementById('menuOverlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayDesc = document.getElementById('overlayDesc');
const finalScoreBox = document.getElementById('finalScoreBox');
const finalScoreEl = document.getElementById('finalScore');
const keyBoxes = document.querySelectorAll('.key-box');

const LANES = 4;
const LANE_WIDTH = canvas.width / LANES;
const TILE_HEIGHT = 125;
const KEYS = ['d', 'f', 'j', 'k'];

const MELODY = [
  261.63, 261.63, 392.00, 392.00, 440.00, 440.00, 392.00,
  349.23, 349.23, 329.63, 329.63, 293.66, 293.66, 261.63,
  392.00, 392.00, 349.23, 349.23, 329.63, 329.63, 293.66
];

const THEMES = [
  { bgTop: '#161b33', bgBot: '#0d0f1c', tile1: '#00f2fe', tile2: '#4facfe', long1: '#ff007f', long2: '#ff5e62' },
  { bgTop: '#241238', bgBot: '#10081a', tile1: '#c471ed', tile2: '#f64f59', long1: '#12c2e9', long2: '#c471ed' },
  { bgTop: '#0f2926', bgBot: '#071412', tile1: '#00f5a0', tile2: '#00d9f5', long1: '#f7971e', long2: '#ffd200' }
];

let tiles = [];
let particles = [];
let laneFlashes = new Array(4).fill(0);
let score = 0;
let highScore = Number(localStorage.getItem('naufaldz_highscore')) || 0;
let noteIndex = 0;
let isPlaying = false;
let speed = 4.5;
let lastLane = -1;
let errorTile = null;

let activeHoldTile = null;
let activeOsc = null;
let activeGain = null;
let audioCtx = null;

highScoreEl.textContent = highScore;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playShortNote(freq) {
  initAudio();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.32, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.4);
}

function startLongNote(freq) {
  stopLongNote();
  initAudio();
  activeOsc = audioCtx.createOscillator();
  activeGain = audioCtx.createGain();
  activeOsc.type = 'sine';
  activeOsc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  activeGain.gain.setValueAtTime(0.28, audioCtx.currentTime);
  activeOsc.connect(activeGain);
  activeGain.connect(audioCtx.destination);
  activeOsc.start();
}

function stopLongNote() {
  if (activeOsc && activeGain && audioCtx) {
    try {
      activeGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.12);
      activeOsc.stop(audioCtx.currentTime + 0.12);
    } catch (e) {}
  }
  activeOsc = null;
  activeGain = null;
  activeHoldTile = null;
}

function spawnParticles(x, y, color) {
  for (let i = 0; i < 12; i++) {
    particles.push({
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 7,
      vy: (Math.random() - 0.5) * 7,
      life: 1,
      color: color
    });
  }
}

function spawnNextTile(startY) {
  let lane = Math.floor(Math.random() * LANES);
  if (lane === lastLane) {
    lane = (lane + 1) % LANES;
  }
  lastLane = lane;

  const isLong = Math.random() < 0.28;
  const height = isLong ? TILE_HEIGHT * 2.1 : TILE_HEIGHT;

  tiles.push({
    lane: lane,
    y: startY - height,
    width: LANE_WIDTH - 6,
    height: height,
    isLong: isLong,
    hit: false,
    holding: false,
    holdProgress: 0
  });
}

function triggerGameOver(reason, wrongLane, wrongY) {
  isPlaying = false;
  stopLongNote();

  if (wrongLane !== undefined) {
    errorTile = { lane: wrongLane, y: wrongY };
    drawFrame();
  }

  if (score > highScore) {
    highScore = score;
    localStorage.setItem('naufaldz_highscore', highScore);
    highScoreEl.textContent = highScore;
  }

  setTimeout(() => {
    overlayTitle.textContent = 'Game Over!';
    overlayDesc.textContent = reason;
    finalScoreEl.textContent = score;
    finalScoreBox.classList.remove('hidden');
    startBtn.textContent = 'Main Lagi';
    menuOverlay.classList.remove('hidden');
  }, 450);
}

function drawFrame() {
  const themeIndex = Math.floor(score / 15) % THEMES.length;
  const theme = THEMES[themeIndex];

  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, theme.bgTop);
  bgGrad.addColorStop(1, theme.bgBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < LANES; i++) {
    if (laneFlashes[i] > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (laneFlashes[i] * 0.18) + ')';
      ctx.fillRect(i * LANE_WIDTH, 0, LANE_WIDTH, canvas.height);
      laneFlashes[i] -= 0.08;
    }
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  for (let i = 1; i < LANES; i++) {
    ctx.beginPath();
    ctx.moveTo(i * LANE_WIDTH, 0);
    ctx.lineTo(i * LANE_WIDTH, canvas.height);
    ctx.stroke();
  }

  if (errorTile) {
    ctx.fillStyle = 'rgba(255, 50, 80, 0.75)';
    ctx.fillRect(errorTile.lane * LANE_WIDTH + 3, errorTile.y, LANE_WIDTH - 6, TILE_HEIGHT);
  }

  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    const x = t.lane * LANE_WIDTH + 3;

    if (t.hit && !t.isLong) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x, t.y, t.width, t.height);
      continue;
    }

    const grad = ctx.createLinearGradient(x, t.y, x, t.y + t.height);
    if (t.isLong) {
      grad.addColorStop(0, theme.long1);
      grad.addColorStop(1, theme.long2);
    } else {
      grad.addColorStop(0, theme.tile1);
      grad.addColorStop(1, theme.tile2);
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, t.y, t.width, t.height, 10);
    } else {
      ctx.rect(x, t.y, t.width, t.height);
    }
    ctx.fill();

    if (t.isLong) {
      const centerX = x + t.width / 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(centerX, t.y + 22);
      ctx.lineTo(centerX, t.y + t.height - 25);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(centerX, t.y + t.height - 22, 11, 0, Math.PI * 2);
      ctx.fill();

      if (t.holdProgress > 0) {
        const fillH = t.height * Math.min(1, t.holdProgress);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(x, t.y + t.height - fillH, t.width, fillH);
      }
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 0.04;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.life;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function update() {
  if (!isPlaying) return;

  let highestY = canvas.height;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i].y < highestY) highestY = tiles[i].y;
  }
  while (highestY > -TILE_HEIGHT) {
    spawnNextTile(highestY);
    highestY = tiles[tiles.length - 1].y;
  }

  speed = 4.5 + Math.floor(score / 10) * 0.35;

  for (let i = tiles.length - 1; i >= 0; i--) {
    const t = tiles[i];
    t.y += speed;

    if (t.holding) {
      t.holdProgress += speed / t.height;
      if (Math.random() < 0.35) {
        spawnParticles(t.lane * LANE_WIDTH + LANE_WIDTH / 2, t.y + t.height - 20, '#ffffff');
      }
      if (t.holdProgress >= 1) {
        t.holding = false;
        t.hit = true;
        score += 2;
        scoreEl.textContent = score;
        stopLongNote();
      }
    }

    if (!t.hit && !t.holding && t.y > canvas.height) {
      triggerGameOver('Ada balok nada yang terlewat!');
      return;
    }

    if (t.y > canvas.height + 60) {
      tiles.splice(i, 1);
    }
  }

  drawFrame();
  requestAnimationFrame(update);
}

function pressTile(tile, clickX, clickY) {
  const freq = MELODY[noteIndex % MELODY.length];
  noteIndex++;

  laneFlashes[tile.lane] = 1;
  if (keyBoxes[tile.lane]) {
    keyBoxes[tile.lane].classList.add('active');
    setTimeout(() => keyBoxes[tile.lane].classList.remove('active'), 110);
  }

  const px = clickX || (tile.lane * LANE_WIDTH + LANE_WIDTH / 2);
  const py = clickY || (tile.y + tile.height / 2);
  spawnParticles(px, py, '#00f2fe');

  if (tile.isLong) {
    tile.holding = true;
    tile.hit = true;
    activeHoldTile = tile;
    startLongNote(freq);
    score += 1;
  } else {
    tile.hit = true;
    playShortNote(freq);
    score += 1;
  }
  scoreEl.textContent = score;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!isPlaying) return;

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const clickX = (e.clientX - rect.left) * scaleX;
  const clickY = (e.clientY - rect.top) * scaleY;
  const clickedLane = Math.floor(clickX / LANE_WIDTH);

  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (!t.hit && t.lane === clickedLane) {
      if (clickY >= t.y - 18 && clickY <= t.y + t.height + 18) {
        pressTile(t, clickX, clickY);
        return;
      }
    }
  }

  triggerGameOver('Kamu mengetuk jalur yang kosong!', clickedLane, clickY - TILE_HEIGHT / 2);
});

window.addEventListener('pointerup', () => {
  if (activeHoldTile) {
    activeHoldTile.holding = false;
    stopLongNote();
  }
});

window.addEventListener('keydown', (e) => {
  if (!isPlaying || e.repeat) return;
  const lane = KEYS.indexOf(e.key.toLowerCase());
  if (lane === -1) return;

  let lowestTile = null;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (!t.hit && t.y + t.height > 0) {
      if (!lowestTile || t.y > lowestTile.y) {
        lowestTile = t;
      }
    }
  }

  if (lowestTile && lowestTile.lane === lane) {
    pressTile(lowestTile);
  } else {
    triggerGameOver('Salah menekan tombol jalur!', lane, canvas.height - TILE_HEIGHT);
  }
});

window.addEventListener('keyup', (e) => {
  const lane = KEYS.indexOf(e.key.toLowerCase());
  if (lane !== -1 && activeHoldTile && activeHoldTile.lane === lane) {
    activeHoldTile.holding = false;
    stopLongNote();
  }
});

startBtn.addEventListener('click', () => {
  initAudio();
  tiles = [];
  particles = [];
  laneFlashes = new Array(4).fill(0);
  score = 0;
  noteIndex = 0;
  speed = 4.5;
  lastLane = -1;
  errorTile = null;
  activeHoldTile = null;

  scoreEl.textContent = score;
  finalScoreBox.classList.add('hidden');
  menuOverlay.classList.add('hidden');

  let startY = 80;
  for (let i = 0; i < 6; i++) {
    spawnNextTile(startY);
    startY = tiles[tiles.length - 1].y;
  }

  isPlaying = true;
  update();
});
