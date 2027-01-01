const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const comboEl = document.getElementById('combo');
const highScoreEl = document.getElementById('highScore');
const songProgressEl = document.getElementById('songProgress');
const menuOverlay = document.getElementById('menuOverlay');
const resultOverlay = document.getElementById('resultOverlay');
const songListEl = document.getElementById('songList');
const backToMenuBtn = document.getElementById('backToMenuBtn');

const LANES = 4;
const LANE_WIDTH = canvas.width / LANES;
const TILE_HEIGHT = 120;
const KEYS = new Array('d', 'f', 'j', 'k');

// Daftar Lagu MP3 & Pengaturan Tempo/Kecepatan
const SONGS = new Array(
  { title: "God's Plan", artist: "Drake", file: "musicdrake-gods-plan.mp3.mp3", bpm: 77, speed: 4.8 },
  { title: "Ivy", artist: "Frank Ocean", file: "musicfrank-ocean-ivy.mp3.mp3", bpm: 116, speed: 5.2 },
  { title: "Wiseman", artist: "Frank Ocean", file: "musicfrank-ocean-wiseman.mp3.mp3", bpm: 84, speed: 4.4 },
  { title: "Pink + White", artist: "Frank Ocean", file: "musicfrank-ocean-pink-+-white.mp3.mp3", bpm: 90, speed: 5.5 },
  { title: "White Ferrari", artist: "Frank Ocean", file: "musicfrank-ocean-white-ferrari.mp3.mp3", bpm: 82, speed: 4.2 }
);

// Perubahan warna balok berdasarkan kenaikan Combo
const COMBO_COLORS = new Array(
  { c1: '#00f2fe', c2: '#4facfe', long1: '#ff007f', long2: '#ff5e62' }, // Combo 0 - 9
  { c1: '#a18cd1', c2: '#fbc2eb', long1: '#ff758c', long2: '#ff7eb3' }, // Combo 10 - 19
  { c1: '#f6d365', c2: '#fda085', long1: '#00f2fe', long2: '#4facfe' }, // Combo 20 - 29
  { c1: '#00f5a0', c2: '#00d9f5', long1: '#f7971e', long2: '#ffd200' }, // Combo 30 - 39
  { c1: '#ff0844', c2: '#ffb199', long1: '#b721ff', long2: '#21d4fd' }  // Combo 40+
);

let tiles = new Array();
let particles = new Array();
let laneFlashes = new Array(4).fill(0);
let missFlashes = new Array(4).fill(0);

let score = 0;
let combo = 0;
let maxCombo = 0;
let totalTilesSpawned = 0;
let totalTilesHit = 0;
let highScore = Number(localStorage.getItem('naufaldz_mp3_highscore')) || 0;

let isPlaying = false;
let currentSong = null;
let audioPlayer = new Audio();
let spawnTimer = 0;
let lastLane = -1;
let activeHoldTile = null;

highScoreEl.textContent = highScore;

// Render tombol daftar lagu di menu utama
function renderSongList() {
  songListEl.innerHTML = '';
  for (let i = 0; i < SONGS.length; i++) {
    const song = SONGS[i];
    const btn = document.createElement('button');
    btn.className = 'song-card';
    btn.innerHTML =
      '<div class="song-info"><b>' + song.title + '</b><span>' + song.artist + '</span></div>' +
      '<div class="play-badge">Mainkan</div>';
    btn.addEventListener('click', () => startGame(song));
    songListEl.appendChild(btn);
  }
}
renderSongList();

function getComboPalette() {
  const tier = Math.min(COMBO_COLORS.length - 1, Math.floor(combo / 10));
  return COMBO_COLORS[tier];
}

function resetCombo(lane) {
  combo = 0;
  comboEl.textContent = combo;
  if (lane !== undefined && lane >= 0 && lane < LANES) {
    missFlashes[lane] = 1;
  }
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

function spawnTile() {
  let lane = Math.floor(Math.random() * LANES);
  if (lane === lastLane) {
    lane = (lane + 1) % LANES;
  }
  lastLane = lane;

  const isLong = Math.random() < 0.25;
  const height = isLong ? TILE_HEIGHT * 2 : TILE_HEIGHT;

  tiles.push({
    lane: lane,
    y: -height,
    width: LANE_WIDTH - 8,
    height: height,
    isLong: isLong,
    hit: false,
    missed: false,
    holding: false,
    holdProgress: 0
  });
  totalTilesSpawned++;
}

function finishSong() {
  isPlaying = false;
  activeHoldTile = null;
  audioPlayer.pause();

  if (score > highScore) {
    highScore = score;
    localStorage.setItem('naufaldz_mp3_highscore', highScore);
    highScoreEl.textContent = highScore;
  }

  const accuracy = totalTilesSpawned > 0
    ? Math.round((totalTilesHit / totalTilesSpawned) * 100)
    : 100;

  document.getElementById('resultSongTitle').textContent =
    currentSong.artist + ' - ' + currentSong.title;
  document.getElementById('resScore').textContent = score;
  document.getElementById('resMaxCombo').textContent = maxCombo;
  document.getElementById('resAccuracy').textContent = accuracy + '%';

  resultOverlay.classList.remove('hidden');
}

function drawFrame() {
  const palette = getComboPalette();

  // Latar belakang gelap elegan
  const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bgGrad.addColorStop(0, '#14162b');
  bgGrad.addColorStop(1, '#090a14');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Kilatan jalur saat berhasil ditekan & saat gagal
  for (let i = 0; i < LANES; i++) {
    if (laneFlashes[i] > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (laneFlashes[i] * 0.16) + ')';
      ctx.fillRect(i * LANE_WIDTH, 0, LANE_WIDTH, canvas.height);
      laneFlashes[i] -= 0.08;
    }
    if (missFlashes[i] > 0) {
      ctx.fillStyle = 'rgba(255, 45, 85, ' + (missFlashes[i] * 0.28) + ')';
      ctx.fillRect(i * LANE_WIDTH, 0, LANE_WIDTH, canvas.height);
      missFlashes[i] -= 0.06;
    }
  }

  // Garis pemisah 4 jalur
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i < LANES; i++) {
    ctx.beginPath();
    ctx.moveTo(i * LANE_WIDTH, 0);
    ctx.lineTo(i * LANE_WIDTH, canvas.height);
    ctx.stroke();
  }

  // Gambar balok-balok
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    const x = t.lane * LANE_WIDTH + 4;

    if (t.hit && !t.isLong) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(x, t.y, t.width, t.height);
      continue;
    }

    const grad = ctx.createLinearGradient(x, t.y, x, t.y + t.height);
    if (t.missed) {
      grad.addColorStop(0, 'rgba(255, 60, 80, 0.45)');
      grad.addColorStop(1, 'rgba(180, 20, 40, 0.45)');
    } else if (t.isLong) {
      grad.addColorStop(0, palette.long1);
      grad.addColorStop(1, palette.long2);
    } else {
      grad.addColorStop(0, palette.c1);
      grad.addColorStop(1, palette.c2);
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, t.y, t.width, t.height, 10);
    } else {
      ctx.rect(x, t.y, t.width, t.height);
    }
    ctx.fill();

    // Detail visual khusus balok nada panjang
    if (t.isLong) {
      const centerX = x + t.width / 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(centerX, t.y + 20);
      ctx.lineTo(centerX, t.y + t.height - 24);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(centerX, t.y + t.height - 22, 10, 0, Math.PI * 2);
      ctx.fill();

      if (t.holdProgress > 0) {
        const fillH = t.height * Math.min(1, t.holdProgress);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(x, t.y + t.height - fillH, t.width, fillH);
      }
    }
  }

  // Gambar partikel kilauan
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

  // Update progress bar durasi lagu
  if (audioPlayer.duration > 0) {
    const pct = (audioPlayer.currentTime / audioPlayer.duration) * 100;
    songProgressEl.style.width = Math.min(100, pct) + '%';
  }

  // Stop memunculkan balok baru 2.5 detik sebelum lagu habis
  const timeLeft = audioPlayer.duration - audioPlayer.currentTime;
  const canSpawn = isNaN(timeLeft) || timeLeft > 2.5;

  const framesPerBeat = Math.round((60 / currentSong.bpm) * 60);
  spawnTimer++;
  if (canSpawn && spawnTimer >= framesPerBeat) {
    spawnTile();
    spawnTimer = 0;
  }

  const speed = currentSong.speed;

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
        score += 15 + combo;
        scoreEl.textContent = score;
        activeHoldTile = null;
      }
    }

    // Jika terlewat: tidak Game Over, tapi Combo reset ke 0
    if (!t.hit && !t.holding && !t.missed && t.y > canvas.height) {
      t.missed = true;
      resetCombo(t.lane);
    }

    if (t.y > canvas.height + 60) {
      tiles.splice(i, 1);
    }
  }

  drawFrame();

  // Selesaikan ronde saat audio selesai dan semua balok sudah turun
  if (audioPlayer.ended && tiles.length === 0) {
    finishSong();
    return;
  }

  requestAnimationFrame(update);
}

function hitTile(tile, clickX, clickY) {
  const palette = getComboPalette();
  laneFlashes[tile.lane] = 1;

  combo++;
  if (combo > maxCombo) maxCombo = combo;
  totalTilesHit++;

  score += 10 + combo * 2;
  scoreEl.textContent = score;
  comboEl.textContent = combo;

  const px = clickX || (tile.lane * LANE_WIDTH + LANE_WIDTH / 2);
  const py = clickY || (tile.y + tile.height / 2);
  spawnParticles(px, py, palette.c1);

  if (tile.isLong) {
    tile.holding = true;
    tile.hit = true;
    activeHoldTile = tile;
  } else {
    tile.hit = true;
  }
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
    if (!t.hit && !t.missed && t.lane === clickedLane) {
      if (clickY >= t.y - 20 && clickY <= t.y + t.height + 20) {
        hitTile(t, clickX, clickY);
        return;
      }
    }
  }

  // Salah klik jalur kosong: tidak Game Over, hanya reset combo
  resetCombo(clickedLane);
});

window.addEventListener('pointerup', () => {
  if (activeHoldTile) {
    activeHoldTile.holding = false;
    activeHoldTile = null;
  }
});

// Shortcut keyboard opsional (tanpa tampilan huruf di layar)
window.addEventListener('keydown', (e) => {
  if (!isPlaying || e.repeat) return;
  const lane = KEYS.indexOf(e.key.toLowerCase());
  if (lane === -1) return;

  let lowestTile = null;
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (!t.hit && !t.missed && t.y + t.height > 0) {
      if (!lowestTile || t.y > lowestTile.y) {
        lowestTile = t;
      }
    }
  }

  if (lowestTile && lowestTile.lane === lane) {
    hitTile(lowestTile);
  } else {
    resetCombo(lane);
  }
});

window.addEventListener('keyup', (e) => {
  const lane = KEYS.indexOf(e.key.toLowerCase());
  if (lane !== -1 && activeHoldTile && activeHoldTile.lane === lane) {
    activeHoldTile.holding = false;
    activeHoldTile = null;
  }
});

function startGame(song) {
  currentSong = song;
  tiles = new Array();
  particles = new Array();
  laneFlashes = new Array(4).fill(0);
  missFlashes = new Array(4).fill(0);

  score = 0;
  combo = 0;
  maxCombo = 0;
  totalTilesSpawned = 0;
  totalTilesHit = 0;
  spawnTimer = 0;
  lastLane = -1;
  activeHoldTile = null;

  scoreEl.textContent = '0';
  comboEl.textContent = '0';
  songProgressEl.style.width = '0%';

  menuOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');

  audioPlayer.pause();
  audioPlayer = new Audio(song.file);
  audioPlayer.play().catch(() => {
    alert('File audio belum ditemukan: ' + song.file + '. Pastikan file MP3 sudah ada di folder music/');
  });

  isPlaying = true;
  spawnTile();
  update();
}

backToMenuBtn.addEventListener('click', () => {
  audioPlayer.pause();
  isPlaying = false;
  resultOverlay.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
});
