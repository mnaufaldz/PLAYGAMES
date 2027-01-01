const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const comboEl = document.getElementById('combo');
const startBtn = document.getElementById('startBtn');
const menuOverlay = document.getElementById('menuOverlay');
const keyBoxes = document.querySelectorAll('.key-box');

const LANES = 4;
const LANE_WIDTH = canvas.width / LANES;
const HIT_ZONE_Y = 500;
const HIT_MARGIN = 50;
const KEYS = ['d', 'f', 'j', 'k'];
const FREQUENCIES = [261.63, 293.66, 329.63, 392.00]; // C, D, E, G

let tiles = [];
let laneFlashes =;
let score = 0;
let combo = 0;
let isPlaying = false;
let speed = 5;
let spawnTimer = 0;
let audioCtx = null;

function playTone(freq) {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.35);
}

function spawnTile() {
  const lane = Math.floor(Math.random() * LANES);
  tiles.push({
    lane: lane,
    y: -85,
    width: LANE_WIDTH - 12,
    height: 75
  });
}

function triggerLaneEffect(laneIndex) {
  laneFlashes[laneIndex] = 1;
  if (keyBoxes[laneIndex]) {
    keyBoxes[laneIndex].classList.add('active');
    setTimeout(() => keyBoxes[laneIndex].classList.remove('active'), 100);
  }
}

function update() {
  if (!isPlaying) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Efek kilatan saat jalur ditekan
  for (let i = 0; i < LANES; i++) {
    if (laneFlashes[i] > 0) {
      ctx.fillStyle = `rgba(0, 210, 255, ${laneFlashes[i] * 0.25})`;
      ctx.fillRect(i * LANE_WIDTH, 0, LANE_WIDTH, canvas.height);
      laneFlashes[i] -= 0.08;
    }
  }

  // Garis pemisah jalur
  ctx.strokeStyle = '#242430';
  ctx.lineWidth = 1;
  for (let i = 1; i < LANES; i++) {
    ctx.beginPath();
    ctx.moveTo(i * LANE_WIDTH, 0);
    ctx.lineTo(i * LANE_WIDTH, canvas.height);
    ctx.stroke();
  }

  // Garis target (Hit Zone)
  ctx.fillStyle = 'rgba(0, 210, 255, 0.15)';
  ctx.fillRect(0, HIT_ZONE_Y - 12, canvas.width, 24);
  ctx.strokeStyle = '#00d2ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, HIT_ZONE_Y);
  ctx.lineTo(canvas.width, HIT_ZONE_Y);
  ctx.stroke();

  // Munculkan tile baru & tingkatkan kecepatan perlahan
  spawnTimer++;
  const spawnInterval = Math.max(20, 38 - Math.floor(score / 150));
  if (spawnTimer > spawnInterval) {
    spawnTile();
    spawnTimer = 0;
  }

  speed = 5 + Math.floor(score / 250) * 0.6;

  // Gambar & gerakkan setiap tile
  for (let i = tiles.length - 1; i >= 0; i--) {
    let t = tiles[i];
    t.y += speed;

    ctx.fillStyle = '#00d2ff';
    ctx.beginPath();
    ctx.roundRect(t.lane * LANE_WIDTH + 6, t.y, t.width, t.height, 8);
    ctx.fill();

    // Jika terlewat
    if (t.y > canvas.height) {
      tiles.splice(i, 1);
      combo = 0;
      comboEl.textContent = combo;
    }
  }

  requestAnimationFrame(update);
}

function handleHit(laneIndex) {
  if (!isPlaying || laneIndex < 0 || laneIndex >= LANES) return;

  triggerLaneEffect(laneIndex);

  for (let i = 0; i < tiles.length; i++) {
    let t = tiles[i];
    if (t.lane === laneIndex) {
      const tileCenter = t.y + t.height / 2;
      if (Math.abs(tileCenter - HIT_ZONE_Y) <= HIT_MARGIN) {
        playTone(FREQUENCIES[laneIndex]);
        score += 10 + combo * 2;
        combo++;
        scoreEl.textContent = score;
        comboEl.textContent = combo;
        tiles.splice(i, 1);
        return;
      }
    }
  }

  combo = 0;
  comboEl.textContent = combo;
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const laneIndex = KEYS.indexOf(e.key.toLowerCase());
  if (laneIndex !== -1) handleHit(laneIndex);
});

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const clickX = (e.clientX - rect.left) * scaleX;
  const laneIndex = Math.floor(clickX / LANE_WIDTH);
  handleHit(laneIndex);
});

startBtn.addEventListener('click', () => {
  tiles = [];
  score = 0;
  combo = 0;
  speed = 5;
  scoreEl.textContent = score;
  comboEl.textContent = combo;
  menuOverlay.classList.add('hidden');
  isPlaying = true;
  update();
});