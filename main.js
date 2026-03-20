// ===== 定数 =====
const TOTAL_THROWS = 8;
const RING_RADIUS = 28;
const RING_THICKNESS = 6;

// 的の種類定義
const TARGET_TYPES = [
  {
    id: 'large',
    label: '大きい的',
    radius: 46,
    points: 1,
    color: '#e63946',
    borderColor: '#8b0000',
    emoji: '🔴',
    speed: 1.2,
  },
  {
    id: 'medium',
    label: '中くらい',
    radius: 32,
    points: 3,
    color: '#ffd166',
    borderColor: '#8b6000',
    emoji: '🟡',
    speed: 1.8,
  },
  {
    id: 'small',
    label: '小さい的',
    radius: 22,
    points: 5,
    color: '#118ab2',
    borderColor: '#0a4a6e',
    emoji: '🔵',
    speed: 2.4,
  },
  {
    id: 'star',
    label: '星の的',
    radius: 18,
    points: 10,
    color: '#ffd700',
    borderColor: '#8b6000',
    emoji: '⭐',
    speed: 3.0,
    isStar: true,
  },
];

// ===== ゲーム状態 =====
let gameState = 'title'; // 'title' | 'playing' | 'result'
let score = 0;
let throwsLeft = TOTAL_THROWS;
let highScore = parseInt(localStorage.getItem('ringTossHighScore') || '0');
let guideShown = false;

// Canvas
let canvas, ctx;
let canvasW, canvasH;

// 的リスト
let targets = [];

// 輪の状態
let ring = null;

// ドラッグ状態
let isDragging = false;
let dragStart = { x: 0, y: 0 };
let dragCurrent = { x: 0, y: 0 };
let ringOrigin = { x: 0, y: 0 };

// アニメーション
let animFrameId = null;
let particles = [];

// ===== ユーティリティ =====
function lerp(a, b, t) { return a + (b - a) * t; }
function dist(x1, y1, x2, y2) { return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2); }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function getEventPos(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  if (e.touches) {
    return {
      x: (e.touches[0].clientX - rect.left) * scaleX,
      y: (e.touches[0].clientY - rect.top) * scaleY,
    };
  }
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY,
  };
}

// ===== 的クラス =====
class Target {
  constructor(type, x, y, moveDir) {
    this.type = type;
    this.x = x;
    this.y = y;
    this.radius = type.radius;
    this.points = type.points;
    this.color = type.color;
    this.borderColor = type.borderColor;
    this.isStar = type.isStar || false;
    this.speed = type.speed;
    this.moveDir = moveDir; // 'h' | 'v'
    this.velX = moveDir === 'h' ? this.speed * (Math.random() > 0.5 ? 1 : -1) : 0;
    this.velY = moveDir === 'v' ? this.speed * (Math.random() > 0.5 ? 1 : -1) : 0;
    this.minX = this.radius + 10;
    this.maxX = canvasW - this.radius - 10;
    this.minY = this.radius + 10;
    this.maxY = canvasH * 0.65 - this.radius;
    this.hit = false;
    this.hitAnim = 0;
    this.angle = 0;
  }

  update(dt) {
    if (this.hit) {
      this.hitAnim += dt * 3;
      return;
    }
    this.x += this.velX;
    this.y += this.velY;
    if (this.x <= this.minX || this.x >= this.maxX) this.velX *= -1;
    if (this.y <= this.minY || this.y >= this.maxY) this.velY *= -1;
    this.x = clamp(this.x, this.minX, this.maxX);
    this.y = clamp(this.y, this.minY, this.maxY);
    this.angle += 0.02;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    if (this.hit) {
      const scale = 1 + Math.sin(this.hitAnim * Math.PI) * 0.3;
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, 1 - this.hitAnim * 0.5);
    }

    if (this.isStar) {
      ctx.rotate(this.angle);
      this.drawStar(ctx, 0, 0, this.radius, this.radius * 0.45, 5);
    } else {
      // 外枠
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = this.borderColor;
      ctx.fill();

      // 内側
      ctx.beginPath();
      ctx.arc(0, 0, this.radius - 4, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.fill();

      // 同心円模様
      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.55, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, this.radius * 0.25, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fill();
    }

    // 点数テキスト
    ctx.rotate(-this.angle);
    ctx.fillStyle = 'white';
    const fontSize = Math.max(11, this.radius * 0.5);
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 4;
    ctx.fillText(this.points + '点', 0, 0);
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  drawStar(ctx, cx, cy, outerR, innerR, points) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = this.borderColor;
    ctx.fill();

    // 内側（少し小さく）
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR * 0.85 : innerR * 0.85;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = this.color;
    ctx.fill();
  }
}

// ===== 輪クラス =====
class Ring {
  constructor(x, y, vx, vy) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.radius = RING_RADIUS;
    this.thickness = RING_THICKNESS;
    this.active = true;
    this.trail = [];
    this.rotation = 0;
    this.scored = false;
  }

  update(dt) {
    if (!this.active) return;

    // 軌跡
    this.trail.push({ x: this.x, y: this.y, alpha: 1 });
    if (this.trail.length > 12) this.trail.shift();
    this.trail.forEach(t => t.alpha -= 0.08);

    // 重力
    this.vy += 0.18;

    this.x += this.vx;
    this.y += this.vy;
    this.rotation += this.vx * 0.05;

    // 画面外判定
    if (
      this.x < -100 || this.x > canvasW + 100 ||
      this.y > canvasH + 100
    ) {
      this.active = false;
    }
  }

  draw(ctx) {
    if (!this.active) return;

    // 軌跡
    this.trail.forEach((t, i) => {
      const alpha = Math.max(0, t.alpha) * 0.4;
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(t.x, t.y, this.radius * 0.6, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 200, 100, 0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);

    // 輪の影
    ctx.beginPath();
    ctx.arc(3, 3, this.radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = this.thickness + 2;
    ctx.stroke();

    // 輪本体（縄風グラデーション）
    const grad = ctx.createLinearGradient(-this.radius, -this.radius, this.radius, this.radius);
    grad.addColorStop(0, '#d4a843');
    grad.addColorStop(0.3, '#f5c842');
    grad.addColorStop(0.6, '#e8a020');
    grad.addColorStop(1, '#c47a15');

    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = this.thickness;
    ctx.stroke();

    // 縄の模様（斜線）
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const x1 = Math.cos(angle) * (this.radius - this.thickness / 2);
      const y1 = Math.sin(angle) * (this.radius - this.thickness / 2);
      ctx.beginPath();
      ctx.arc(x1, y1, 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(180, 100, 10, 0.6)';
      ctx.fill();
    }

    ctx.restore();
  }
}

// ===== パーティクルクラス =====
class Particle {
  constructor(x, y, color) {
    this.x = x;
    this.y = y;
    this.vx = (Math.random() - 0.5) * 8;
    this.vy = (Math.random() - 0.5) * 8 - 3;
    this.radius = Math.random() * 5 + 2;
    this.color = color;
    this.alpha = 1;
    this.life = 1;
    this.decay = Math.random() * 0.03 + 0.02;
  }

  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.2;
    this.life -= this.decay;
    this.alpha = this.life;
  }

  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.alpha);
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fillStyle = this.color;
    ctx.fill();
    ctx.restore();
  }
}

// ===== 背景描画 =====
function drawBackground() {
  // 夜空グラデーション
  const skyGrad = ctx.createLinearGradient(0, 0, 0, canvasH);
  skyGrad.addColorStop(0, '#0d0620');
  skyGrad.addColorStop(0.5, '#1a0a2e');
  skyGrad.addColorStop(1, '#2d1b4e');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // 星
  drawStars();

  // 地面
  const groundY = canvasH * 0.72;
  const groundGrad = ctx.createLinearGradient(0, groundY, 0, canvasH);
  groundGrad.addColorStop(0, '#3d2a1a');
  groundGrad.addColorStop(1, '#1a0d08');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, groundY, canvasW, canvasH - groundY);

  // 地面のライン
  ctx.strokeStyle = '#5a3d20';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(canvasW, groundY);
  ctx.stroke();

  // 屋台の台
  drawStall(groundY);

  // 提灯の紐
  drawLanternRope();
}

// 星の描画（事前計算）
let starCache = null;
function initStars() {
  starCache = [];
  for (let i = 0; i < 60; i++) {
    starCache.push({
      x: Math.random() * canvasW,
      y: Math.random() * canvasH * 0.5,
      r: Math.random() * 2 + 0.5,
      alpha: Math.random() * 0.5 + 0.3,
      twinkle: Math.random() * Math.PI * 2,
    });
  }
}

let starTime = 0;
function drawStars() {
  starTime += 0.02;
  if (!starCache) initStars();
  starCache.forEach(s => {
    const alpha = s.alpha + Math.sin(starTime + s.twinkle) * 0.2;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.restore();
  });
}

function drawStall(groundY) {
  // 屋台の台板
  const stallY = groundY - 20;
  const grad = ctx.createLinearGradient(0, stallY, 0, stallY + 20);
  grad.addColorStop(0, '#8b5e3c');
  grad.addColorStop(1, '#5a3a1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, stallY, canvasW, 20);

  // 台の縁取り
  ctx.strokeStyle = '#c4843c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, stallY);
  ctx.lineTo(canvasW, stallY);
  ctx.stroke();

  // 屋台の柱
  const pillarPositions = [canvasW * 0.1, canvasW * 0.5, canvasW * 0.9];
  pillarPositions.forEach(px => {
    const pillarGrad = ctx.createLinearGradient(px - 8, 0, px + 8, 0);
    pillarGrad.addColorStop(0, '#8b5e3c');
    pillarGrad.addColorStop(0.5, '#c4843c');
    pillarGrad.addColorStop(1, '#8b5e3c');
    ctx.fillStyle = pillarGrad;
    ctx.fillRect(px - 8, stallY - canvasH * 0.35, 16, canvasH * 0.35);
  });

  // 屋根（三角形の幕）
  const roofY = stallY - canvasH * 0.35;
  const colors = ['#e63946', '#ffd166', '#06d6a0', '#118ab2', '#e63946', '#ffd166'];
  const segW = canvasW / (colors.length * 2);
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    const x = i * segW * 2;
    ctx.moveTo(x, roofY);
    ctx.lineTo(x + segW, roofY + 30);
    ctx.lineTo(x + segW * 2, roofY);
    ctx.closePath();
    ctx.fill();
  });

  // 幕の縁
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, roofY);
  ctx.lineTo(canvasW, roofY);
  ctx.stroke();
}

function drawLanternRope() {
  const ropeY = canvasH * 0.08;
  // 紐
  ctx.strokeStyle = 'rgba(180, 120, 60, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, ropeY);
  ctx.lineTo(canvasW, ropeY);
  ctx.stroke();

  // 提灯
  const lanternCount = Math.floor(canvasW / 80);
  for (let i = 0; i < lanternCount; i++) {
    const lx = (i + 0.5) * (canvasW / lanternCount);
    const ly = ropeY + 5;
    drawLantern(lx, ly);
  }
}

function drawLantern(x, y) {
  const w = 18, h = 28;
  const colors = ['#e63946', '#ffd166', '#ff6b35'];
  const color = colors[Math.floor(x) % colors.length];

  ctx.save();
  ctx.translate(x, y);

  // 提灯本体
  ctx.beginPath();
  ctx.ellipse(0, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();

  // 提灯の輝き
  ctx.beginPath();
  ctx.ellipse(-3, h * 0.3, w * 0.2, h * 0.25, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fill();

  // 提灯の線
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 0.8;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(0, h * (i / 4), w / 2, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 上下の棒
  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(-w / 4, 0, w / 2, 4);
  ctx.fillRect(-w / 4, h, w / 2, 4);

  ctx.restore();
}

// ===== 投げ台（輪の置き場）描画 =====
function drawThrowingArea() {
  const baseX = canvasW * 0.15;
  const baseY = canvasH * 0.82;

  // 台
  ctx.fillStyle = '#8b5e3c';
  ctx.beginPath();
  ctx.roundRect(baseX - 40, baseY - 10, 80, 20, 8);
  ctx.fill();

  ctx.strokeStyle = '#c4843c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(baseX - 40, baseY - 10, 80, 20, 8);
  ctx.stroke();

  // ラベル
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `bold ${Math.max(10, canvasW * 0.025)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ここから投げる', baseX, baseY + 22);
}

// ===== ドラッグ矢印描画 =====
function drawDragArrow() {
  if (!isDragging) return;

  const dx = dragStart.x - dragCurrent.x;
  const dy = dragStart.y - dragCurrent.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 5) return;

  const maxDrag = 150;
  const power = Math.min(d, maxDrag) / maxDrag;

  // 投げる方向の予測線
  const vx = (dx / d) * power * 18;
  const vy = (dy / d) * power * 18;

  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = `rgba(255, 220, 100, ${0.4 + power * 0.4})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ringOrigin.x, ringOrigin.y);

  // 放物線プレビュー
  let px = ringOrigin.x, py = ringOrigin.y;
  let pvx = vx, pvy = vy;
  for (let i = 0; i < 20; i++) {
    pvy += 0.18;
    px += pvx;
    py += pvy;
    ctx.lineTo(px, py);
    if (py > canvasH) break;
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // パワーインジケーター
  const barW = 80;
  const barH = 12;
  const barX = ringOrigin.x - barW / 2;
  const barY = ringOrigin.y + 50;

  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.roundRect(barX - 2, barY - 2, barW + 4, barH + 4, 4);
  ctx.fill();

  const powerColor = power < 0.4 ? '#06d6a0' : power < 0.7 ? '#ffd166' : '#e63946';
  ctx.fillStyle = powerColor;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW * power, barH, 3);
  ctx.fill();

  ctx.fillStyle = 'white';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('パワー', barX + barW / 2, barY + barH / 2);

  ctx.restore();
}

// ===== 的の初期配置 =====
function createTargets() {
  targets = [];
  const margin = 60;
  const areaW = canvasW - margin * 2;
  const areaH = canvasH * 0.55;
  const areaTop = canvasH * 0.08;

  // 配置パターン
  const placements = [
    // 大きい的 × 2（左右、横移動）
    { type: TARGET_TYPES[0], x: canvasW * 0.2, y: areaTop + areaH * 0.3, dir: 'h' },
    { type: TARGET_TYPES[0], x: canvasW * 0.75, y: areaTop + areaH * 0.5, dir: 'h' },
    // 中くらい × 2（上下移動）
    { type: TARGET_TYPES[1], x: canvasW * 0.45, y: areaTop + areaH * 0.2, dir: 'v' },
    { type: TARGET_TYPES[1], x: canvasW * 0.65, y: areaTop + areaH * 0.55, dir: 'h' },
    // 小さい的 × 2（横移動・速め）
    { type: TARGET_TYPES[2], x: canvasW * 0.3, y: areaTop + areaH * 0.6, dir: 'h' },
    { type: TARGET_TYPES[2], x: canvasW * 0.8, y: areaTop + areaH * 0.2, dir: 'v' },
    // 星の的 × 1（上下移動・最速）
    { type: TARGET_TYPES[3], x: canvasW * 0.5, y: areaTop + areaH * 0.4, dir: 'v' },
  ];

  placements.forEach(p => {
    targets.push(new Target(p.type, p.x, p.y, p.dir));
  });
}

// ===== 輪の初期位置 =====
function getRingOrigin() {
  return {
    x: canvasW * 0.15,
    y: canvasH * 0.78,
  };
}

// ===== 当たり判定 =====
function checkCollision(ring, target) {
  if (target.hit) return false;
  const d = dist(ring.x, ring.y, target.x, target.y);
  // 輪の中心が的の中心に近く、かつ輪の半径と的の半径が合っていること
  const ringInner = ring.radius - ring.thickness / 2;
  const ringOuter = ring.radius + ring.thickness / 2;

  // 的が輪の内側に収まるか、輪が的の上に乗るか
  // MVPとして：輪の中心と的の中心の距離が「的の半径 + 輪の半径 * 0.7」以内
  const hitRange = target.radius * 0.85 + ring.radius * 0.5;
  return d < hitRange;
}

// ===== スコアポップアップ =====
function showScorePopup(x, y, points) {
  const popup = document.getElementById('score-popup');
  popup.textContent = `+${points}点！`;
  popup.style.left = `${x}px`;
  popup.style.top = `${y}px`;
  popup.style.transform = 'translate(-50%, -50%)';
  popup.className = 'score-popup';
  // リフロー強制
  void popup.offsetWidth;
  popup.className = 'score-popup animate';

  // 特別演出（10点）
  if (points >= 10) {
    popup.textContent = `🌟 +${points}点！ 🌟`;
    popup.style.fontSize = '42px';
  } else {
    popup.style.fontSize = '';
  }
}

// ===== 紙吹雪 =====
function launchConfetti(count = 40) {
  const container = document.getElementById('confetti-container');
  container.innerHTML = '';
  const colors = ['#e63946', '#ffd166', '#06d6a0', '#118ab2', '#ff6b35', '#7b2d8b', '#ffd700'];

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.top = `-20px`;
    piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    piece.style.width = `${Math.random() * 10 + 5}px`;
    piece.style.height = `${Math.random() * 10 + 5}px`;
    piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    piece.style.animationDuration = `${Math.random() * 2 + 1.5}s`;
    piece.style.animationDelay = `${Math.random() * 0.5}s`;
    container.appendChild(piece);
  }

  setTimeout(() => { container.innerHTML = ''; }, 3500);
}

// ===== キャンバスパーティクル =====
function spawnParticles(x, y, color, count = 15) {
  for (let i = 0; i < count; i++) {
    particles.push(new Particle(x, y, color));
  }
}

// ===== ゲームループ =====
let lastTime = 0;
function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 16.67, 3);
  lastTime = timestamp;

  ctx.clearRect(0, 0, canvasW, canvasH);
  drawBackground();
  drawThrowingArea();

  // 的の更新・描画
  targets.forEach(t => {
    t.update(dt);
    t.draw(ctx);
  });

  // パーティクル更新・描画
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.update();
    p.draw(ctx);
  });

  // 輪の更新・描画
  if (ring) {
    ring.update(dt);
    ring.draw(ctx);

    // 当たり判定
    if (ring.active && !ring.scored) {
      targets.forEach(target => {
        if (checkCollision(ring, target)) {
          ring.scored = true;
          target.hit = true;
          score += target.points;
          updateHUD();

          // 演出
          const canvasRect = canvas.getBoundingClientRect();
          const scaleX = canvasRect.width / canvasW;
          const scaleY = canvasRect.height / canvasH;
          const popupX = canvasRect.left + target.x * scaleX;
          const popupY = canvasRect.top + target.y * scaleY;
          showScorePopup(popupX, popupY, target.points);
          spawnParticles(target.x, target.y, target.color, 20);

          if (target.points >= 5) {
            launchConfetti(target.points >= 10 ? 80 : 40);
          }

          // 音（Web Audio API）
          playSound(target.points >= 10 ? 'fanfare' : target.points >= 5 ? 'success' : 'hit');
        }
      });
    }

    // 輪が画面外に出たら次の投げへ
    if (!ring.active) {
      ring = null;
      // 全ての的がhitされたらリセット
      if (targets.every(t => t.hit)) {
        setTimeout(() => {
          targets.forEach(t => { t.hit = false; t.hitAnim = 0; });
        }, 600);
      }
      if (throwsLeft <= 0) {
        setTimeout(showResult, 1000);
      }
    }
  }

  // ドラッグ中の輪プレビュー
  if (isDragging) {
    drawDragArrow();
    // 輪のプレビュー（引っ張られた位置）
    const previewRing = new Ring(ringOrigin.x, ringOrigin.y, 0, 0);
    // 引っ張り効果：ドラッグ方向に少し引っ張られる
    const pullX = (dragCurrent.x - dragStart.x) * 0.3;
    const pullY = (dragCurrent.y - dragStart.y) * 0.3;
    previewRing.x = ringOrigin.x + pullX;
    previewRing.y = ringOrigin.y + pullY;
    previewRing.draw(ctx);
  } else if (!ring && throwsLeft > 0) {
    // 待機中の輪（バウンスアニメーション）
    const origin = getRingOrigin();
    const bounce = Math.sin(Date.now() * 0.003) * 5;
    const idleRing = new Ring(origin.x, origin.y + bounce, 0, 0);
    idleRing.rotation = Math.sin(Date.now() * 0.002) * 0.3;
    idleRing.draw(ctx);

    // クリックエリアのハイライト
    ctx.save();
    ctx.globalAlpha = 0.3 + Math.sin(Date.now() * 0.004) * 0.2;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y + bounce, RING_RADIUS * 4.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  animFrameId = requestAnimationFrame(gameLoop);
}

// ===== HUD更新 =====
function updateHUD() {
  document.getElementById('score-display').textContent = score;
  document.getElementById('throws-display').textContent = throwsLeft;
  document.getElementById('high-score-display').textContent = Math.max(score, highScore);
}

// ===== 結果表示 =====
function showResult() {
  if (animFrameId) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }

  // ハイスコア更新
  let isNewHighScore = false;
  if (score > highScore) {
    highScore = score;
    localStorage.setItem('ringTossHighScore', highScore);
    isNewHighScore = true;
  }

  // 結果コメント
  let comment, title;
  if (score >= 50) {
    title = '🏆 かんぺき！';
    comment = '最高だ！天才的な腕前！';
  } else if (score >= 35) {
    title = '🎉 すごい！';
    comment = 'とても上手！また挑戦しよう！';
  } else if (score >= 20) {
    title = '😊 なかなか！';
    comment = 'まずまずの成績！もっとできるはず！';
  } else if (score >= 10) {
    title = '😅 もう少し！';
    comment = 'もう一回チャレンジ！';
  } else {
    title = '🎪 ゲームおわり！';
    comment = 'つぎはもっとうまくいくよ！';
  }

  document.getElementById('result-title').textContent = title;
  document.getElementById('final-score').textContent = score;
  document.getElementById('result-comment').textContent = comment;

  const highScoreEl = document.getElementById('result-high-score');
  if (isNewHighScore) {
    highScoreEl.textContent = '🌟 新記録！ハイスコア更新！';
    highScoreEl.style.color = '#ffd700';
  } else {
    highScoreEl.textContent = `ハイスコア：${highScore}点`;
    highScoreEl.style.color = '';
  }

  showScreen('result');
  launchConfetti(score >= 20 ? 80 : 30);
}

// ===== 画面切り替え =====
function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(`${name}-screen`).classList.add('active');
  gameState = name;
}

// ===== ゲーム開始 =====
function startGame() {
  score = 0;
  throwsLeft = TOTAL_THROWS;
  ring = null;
  particles = [];
  isDragging = false;
  guideShown = false;
  starCache = null;

  resizeCanvas();
  createTargets();
  updateHUD();

  const guideHint = document.getElementById('guide-hint');
  guideHint.classList.remove('hidden');
  setTimeout(() => {
    guideHint.classList.add('hidden');
  }, 4000);

  showScreen('game');

  if (animFrameId) cancelAnimationFrame(animFrameId);
  lastTime = performance.now();
  animFrameId = requestAnimationFrame(gameLoop);
}

// ===== Canvas リサイズ =====
function resizeCanvas() {
  const hud = document.querySelector('.game-hud');
  const hudH = hud ? hud.offsetHeight : 60;

  canvasW = window.innerWidth;
  canvasH = window.innerHeight - hudH;
  canvas.width = canvasW;
  canvas.height = canvasH;
  canvas.style.width = canvasW + 'px';
  canvas.style.height = canvasH + 'px';

  ringOrigin = getRingOrigin();
  starCache = null;
}

// ===== 音声（Web Audio API） =====
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

function playSound(type) {
  try {
    const ac = getAudioCtx();
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain);
    gain.connect(ac.destination);

    if (type === 'fanfare') {
      // ファンファーレ風
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.connect(g);
        g.connect(ac.destination);
        o.frequency.value = freq;
        o.type = 'sine';
        g.gain.setValueAtTime(0.15, ac.currentTime + i * 0.1);
        g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + i * 0.1 + 0.3);
        o.start(ac.currentTime + i * 0.1);
        o.stop(ac.currentTime + i * 0.1 + 0.3);
      });
      return;
    } else if (type === 'success') {
      osc.frequency.value = 660;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.2, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.4);
      osc.start(ac.currentTime);
      osc.stop(ac.currentTime + 0.4);
      // ハーモニー
      const osc2 = ac.createOscillator();
      const gain2 = ac.createGain();
      osc2.connect(gain2);
      gain2.connect(ac.destination);
      osc2.frequency.value = 880;
      osc2.type = 'sine';
      gain2.gain.setValueAtTime(0.15, ac.currentTime + 0.1);
      gain2.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5);
      osc2.start(ac.currentTime + 0.1);
      osc2.stop(ac.currentTime + 0.5);
    } else if (type === 'hit') {
      osc.frequency.value = 440;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.15, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.25);
      osc.start(ac.currentTime);
      osc.stop(ac.currentTime + 0.25);
    } else if (type === 'throw') {
      osc.frequency.value = 220;
      osc.type = 'sawtooth';
      gain.gain.setValueAtTime(0.08, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.15);
      osc.start(ac.currentTime);
      osc.stop(ac.currentTime + 0.15);
    }
  } catch (e) {
    // 音声エラーは無視
  }
}

// ===== ドラッグ操作 =====
function onPointerDown(e) {
  if (gameState !== 'game') return;
  if (ring || throwsLeft <= 0) return;
  e.preventDefault();

  const pos = getEventPos(e);
  const origin = getRingOrigin();

  // 輪の近くをクリックしたか（少し広めに判定）
  const d = dist(pos.x, pos.y, origin.x, origin.y);
  if (d > RING_RADIUS * 5) return;

  isDragging = true;
  dragStart = { ...pos };
  dragCurrent = { ...pos };
  ringOrigin = { ...origin };
}

function onPointerMove(e) {
  if (!isDragging) return;
  e.preventDefault();
  dragCurrent = getEventPos(e);
}

function onPointerUp(e) {
  if (!isDragging) return;
  e.preventDefault();
  isDragging = false;

  if (throwsLeft <= 0 || ring) return;

  const dx = dragStart.x - dragCurrent.x;
  const dy = dragStart.y - dragCurrent.y;
  const d = Math.sqrt(dx * dx + dy * dy);

  if (d < 10) return; // 最小ドラッグ距離

  const maxDrag = 150;
  const power = Math.min(d, maxDrag) / maxDrag;
  const speed = power * 18;

  const vx = (dx / d) * speed;
  const vy = (dy / d) * speed;

  ring = new Ring(ringOrigin.x, ringOrigin.y, vx, vy);
  throwsLeft--;
  updateHUD();

  playSound('throw');

  if (!guideShown) {
    guideShown = true;
    document.getElementById('guide-hint').classList.add('hidden');
  }
}

// ===== イベント登録 =====
function setupEvents() {
  // ポインターイベント（PC・スマホ共通）
  canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
  canvas.addEventListener('pointermove', onPointerMove, { passive: false });
  canvas.addEventListener('pointerup', onPointerUp, { passive: false });
  canvas.addEventListener('pointercancel', onPointerUp, { passive: false });

  // タッチイベント（iOS Safari対応）
  canvas.addEventListener('touchstart', onPointerDown, { passive: false });
  canvas.addEventListener('touchmove', onPointerMove, { passive: false });
  canvas.addEventListener('touchend', onPointerUp, { passive: false });

  // ボタン
  document.getElementById('start-btn').addEventListener('click', startGame);
  document.getElementById('retry-btn').addEventListener('click', startGame);
  document.getElementById('title-btn').addEventListener('click', () => {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    updateTitleHighScore();
    showScreen('title');
  });

  // リサイズ
  window.addEventListener('resize', () => {
    if (gameState === 'game') {
      resizeCanvas();
      createTargets();
    }
  });
}

function updateTitleHighScore() {
  const el = document.getElementById('title-high-score');
  if (highScore > 0) {
    el.textContent = `🏆 ハイスコア：${highScore}点`;
  }
}

// ===== 初期化 =====
function init() {
  canvas = document.getElementById('game-canvas');
  ctx = canvas.getContext('2d');

  setupEvents();
  updateTitleHighScore();
  showScreen('title');
}

// DOM読み込み後に初期化
document.addEventListener('DOMContentLoaded', init);
