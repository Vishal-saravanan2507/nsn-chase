import { formatT } from './i18n.js';
import { ROADSIDE_CREW } from './speech.js';

const DRAW_DISTANCE = 70;
const PLAYER_Z = 6.4;

const TIER_PALETTES = {
  1: { skyTop: '#95d6ff', skyBot: '#fff6e9', grass: '#8fdca0', road: '#f7dec4', sleeper: '#e7c19e', curb: '#ff9ebb', stars: false },
  2: { skyTop: '#7fd0ff', skyBot: '#ffe6a3', grass: '#92df9f', road: '#f8e6ce', sleeper: '#e6c5a3', curb: '#ff7aa8', stars: false },
  3: { skyTop: '#ff9ebb', skyBot: '#ffe08a', grass: '#7fd197', road: '#f0d2c2', sleeper: '#d8b4a4', curb: '#ff7aa8', stars: false },
  4: { skyTop: '#453e63', skyBot: '#8b73a3', grass: '#67a685', road: '#cdb9ca', sleeper: '#b29db2', curb: '#ffe08a', stars: true },
};

const HOUSE_COLORS = ['#ffb7a1', '#ffe08a', '#b9f0d0', '#a8dcff', '#ff9ebb'];
const SHOP_SIGNS = ['NSN', 'STOP', 'CAFE', 'LAB'];

function removeEdgeBackground(img, crop, bgThreshold = 200) {
  const cw = crop ? crop.w : img.naturalWidth;
  const ch = crop ? crop.h : img.naturalHeight;
  const sx = crop ? crop.x : 0;
  const sy = crop ? crop.y : 0;

  const off = document.createElement('canvas');
  off.width = cw;
  off.height = ch;
  const octx = off.getContext('2d');
  if (!octx) return off;

  octx.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);
  const imgData = octx.getImageData(0, 0, cw, ch);
  const data = imgData.data;

  const visited = new Uint8Array(cw * ch);
  const queue = new Int32Array(cw * ch);
  let head = 0;
  let tail = 0;

  const isBg = (idx) => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const a = data[p + 3];
    if (a < 20) return true;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return min >= bgThreshold && max - min <= 36;
  };

  const pushIfBg = (x, y) => {
    if (x < 0 || x >= cw || y < 0 || y >= ch) return;
    const idx = y * cw + x;
    if (visited[idx]) return;
    if (isBg(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < cw; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, ch - 1);
  }
  for (let y = 0; y < ch; y++) {
    pushIfBg(0, y);
    pushIfBg(cw - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    data[idx * 4 + 3] = 0;
    const x = idx % cw;
    const y = (idx - x) / cw;
    pushIfBg(x + 1, y);
    pushIfBg(x - 1, y);
    pushIfBg(x, y + 1);
    pushIfBg(x, y - 1);
  }

  octx.putImageData(imgData, 0, 0);
  return off;
}

export class RunnerRenderer {
  constructor(canvas, onAssetLoad) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 640;
    this.height = 400;
    this.dpr = 1;
    this.onAssetLoad = onAssetLoad || (() => {});

    this.sprites = {
      barrier: null,
      girlHead: null,
    };

    this.loadAssets();
    this.resize();
  }

  loadAssets() {
    const loadImage = (src, onReady) => {
      const img = new Image();
      img.onload = () => {
        try {
          onReady(img);
          this.onAssetLoad();
        } catch {
          // Keep procedural fallback if canvas readback fails
        }
      };
      img.src = src;
    };

    loadImage('/public/assets/aistudio/image_16e5f56b.png', (img) => {
      this.sprites.barrier = removeEdgeBackground(img, null, 195);
    });
    loadImage('/public/assets/aistudio/girl_head.png', (img) => {
      this.sprites.girlHead = img;
    });
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
  }

  project(laneFloat, worldZ, cameraZ) {
    const relZ = worldZ - cameraZ;
    if (relZ <= 0.35) return null;
    const horizonY = this.height * 0.31;
    const groundBotY = this.height * 0.96;
    const k = 12.2;
    const t = k / (relZ + k);
    const y = horizonY + (groundBotY - horizonY) * t;
    const roadHalfW = this.width * (0.1 + 0.41 * t);
    const laneOffset = (laneFloat - 1) * (roadHalfW * 0.64);
    const x = this.width * 0.5 + laneOffset;
    const scale = t;
    return { x, y, scale, relZ, roadHalfW };
  }

  drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  render(game) {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    const pal = TIER_PALETTES[Math.min(4, game.tier)] || TIER_PALETTES[1];

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (!game.reducedMotion && game.shakeTimer > 0) {
      const mag = game.shakeTimer * 24;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    const horizonY = h * 0.31;

    // 1. Sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(1, pal.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY + 4);

    if (pal.stars) {
      ctx.fillStyle = '#fff6e9';
      for (let s = 0; s < 16; s++) {
        const sx = ((s * 97 + 41) % 100) * 0.01 * w;
        const sy = ((s * 53 + 17) % 100) * 0.0024 * h + 14;
        ctx.beginPath();
        ctx.arc(sx, sy, (s % 2) + 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath();
      ctx.arc(w * 0.82, horizonY * 0.38, 18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffe08a';
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(w * 0.82, horizonY * 0.38, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fffdf8';
      const cloudOffset = game.reducedMotion ? 0 : Math.sin((game.worldZ + game.idleTime * 2) * 0.04) * 14;
      this.drawCloud(ctx, w * 0.18 + cloudOffset, horizonY * 0.38, 0.9);
      this.drawCloud(ctx, w * 0.54 - cloudOffset * 0.6, horizonY * 0.25, 0.72);
    }

    // 2. Grass & Subway-Surfers-style 3-track lane road
    ctx.fillStyle = pal.grass;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    const topHalf = w * 0.1;
    const botHalf = w * 0.51;
    ctx.fillStyle = pal.road;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - topHalf, horizonY);
    ctx.lineTo(w * 0.5 + topHalf, horizonY);
    ctx.lineTo(w * 0.5 + botHalf, h);
    ctx.lineTo(w * 0.5 - botHalf, h);
    ctx.closePath();
    ctx.fill();

    // Raised track sleepers
    const tieStep = 3.2;
    const zStart = Math.floor(game.worldZ / tieStep) * tieStep;
    ctx.strokeStyle = pal.sleeper;
    for (let z = zStart + tieStep; z < game.worldZ + DRAW_DISTANCE; z += tieStep) {
      const p = this.project(1, z, game.worldZ);
      if (!p) continue;
      ctx.lineWidth = Math.max(1, 3.6 * p.scale);
      ctx.beginPath();
      ctx.moveTo(w * 0.5 - p.roadHalfW * 0.94, p.y);
      ctx.lineTo(w * 0.5 + p.roadHalfW * 0.94, p.y);
      ctx.stroke();
    }

    // Track rails inside each of the 3 lanes
    for (const laneCenter of [-0.64, 0, 0.64]) {
      for (const railOff of [-0.17, 0.17]) {
        const edge = laneCenter + railOff;
        ctx.strokeStyle = 'rgba(59, 42, 58, 0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + topHalf * edge, horizonY);
        ctx.lineTo(w * 0.5 + botHalf * edge, h);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.5;
    for (const edge of [-0.32, 0.32]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + topHalf * edge, horizonY);
      ctx.lineTo(w * 0.5 + botHalf * edge, h);
      ctx.stroke();
    }

    ctx.strokeStyle = pal.curb;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - topHalf, horizonY);
    ctx.lineTo(w * 0.5 - botHalf, h);
    ctx.moveTo(w * 0.5 + topHalf, horizonY);
    ctx.lineTo(w * 0.5 + botHalf, h);
    ctx.stroke();

    // 3. Houses & trees along the lane
    this.drawSideScenery(ctx, game);

    // Special Journey Intro scene
    if (game.state === 'INTRO') {
      this.renderIntroScene(ctx, game);
      ctx.restore();
      return;
    }

    // 4. Far-to-near obstacles, coins, powerups & NSN College Bus target ahead
    const camZ = game.worldZ;
    let busRelZ = 24;
    if (game.state === 'IDLE') {
      busRelZ = 23;
    } else if (game.state === 'BONK_ANIM' || game.state === 'ENDED') {
      busRelZ = 48 + (1 - Math.max(0, game.bonkTimer)) * 18;
    } else if (!game.chillMode && game.hitsTaken >= 1) {
      busRelZ = 41 + (0.24 - Math.min(0.24, game.gap)) * 28;
    } else {
      busRelZ = 22 + (1 - Math.max(0.56, game.gap)) * 20;
    }
    const busBucket = Math.min(Math.floor(DRAW_DISTANCE), Math.max(8, Math.floor(busRelZ)));
    let busDrawn = false;

    for (let zBucket = Math.floor(DRAW_DISTANCE); zBucket >= -4; zBucket--) {
      const zMin = camZ + zBucket;
      const zMax = zMin + 1;

      if (!busDrawn && zBucket === busBucket) {
        this.drawNSNCollegeBus(ctx, game, busRelZ);
        busDrawn = true;
      }

      for (let i = 0; i < game.obstacles.length; i++) {
        const obs = game.obstacles[i];
        if (!obs.active || obs.z < zMin || obs.z >= zMax) continue;
        this.drawObstacle(ctx, obs, camZ, game);
      }

      for (let i = 0; i < game.coins.length; i++) {
        const c = game.coins[i];
        if (!c.active || c.z < zMin || c.z >= zMax) continue;
        const proj = this.project(c.laneX, c.z, camZ);
        if (proj) this.drawCoin(ctx, c, proj, game);
      }

      for (let i = 0; i < game.powerups.length; i++) {
        const pu = game.powerups[i];
        if (!pu.active || pu.z < zMin || pu.z >= zMax) continue;
        const proj = this.project(pu.lane, pu.z, camZ);
        if (proj) this.drawPowerup(ctx, pu, proj, game);
      }
    }
    if (!busDrawn) {
      this.drawNSNCollegeBus(ctx, game, busRelZ);
    }

    // 5. Father Arumugam & Abi riding together on the scooter!
    const playerProj = this.project(game.laneX, camZ + PLAYER_Z, camZ);
    if (playerProj) {
      this.drawScooterDuo(ctx, playerProj, game);
    }

    // 6. Particles & popups
    this.drawParticles(ctx, game, playerProj);

    if (game.mooBubble.timer > 0) {
      const mProj = this.project(game.mooBubble.lane, game.mooBubble.z, camZ);
      if (mProj) {
        this.drawMiniBubble(ctx, mProj.x, mProj.y - 72 * mProj.scale, game.mooBubble.text, '#fffdf8');
      }
    }
    if (game.comboBubble.timer > 0 && playerProj) {
      this.drawMiniBubble(
        ctx,
        playerProj.x,
        playerProj.y - 115 - game.playerY * 44,
        game.comboBubble.text,
        '#ffe08a'
      );
    }
    if (game.impactPopup.timer > 0 && playerProj) {
      this.drawImpactBadge(
        ctx,
        playerProj.x,
        playerProj.y - 132 - game.playerY * 44,
        game.impactPopup.text,
        game.impactPopup.color
      );
    }

    if (game.hitFlashTimer > 0) {
      const alpha = Math.min(0.38, game.hitFlashTimer * 1.3);
      ctx.strokeStyle = `rgba(255, 122, 168, ${alpha})`;
      ctx.lineWidth = 20;
      ctx.strokeRect(0, 0, w, h);
    }

    if (game.state !== 'IDLE') {
      this.drawHUD(ctx, game);
    }

    if (game.levelBanner.timer > 0) {
      this.drawMiniBubble(ctx, w * 0.5, h * 0.25, game.levelBanner.text, '#b9f0d0');
    }
    if (game.speechBubble.timer > 0 && game.state !== 'IDLE') {
      this.drawSpeechBubble(ctx, game.speechBubble.text);
    }

    ctx.restore();
  }

  renderIntroScene(ctx, game) {
    const w = this.width;
    const h = this.height;
    const p = Math.max(0, Math.min(1, 1 - game.introTimer / game.introDuration));

    // Draw the Oops Lane "404 BUS STOP" shelter on the left
    const stopX = w * 0.11;
    const stopY = h * 0.43;
    ctx.save();
    // Bus stop bench + shelter posts
    ctx.fillStyle = '#3b2a3a';
    ctx.fillRect(stopX + 12, stopY + 12, 6, 74);
    ctx.fillRect(stopX + 86, stopY + 12, 6, 74);

    // Pastel shelter roof + 404 STOP board
    ctx.fillStyle = '#ffb7a1';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 3;
    this.drawRoundRect(ctx, stopX, stopY, 106, 20, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fffdf8';
    this.drawRoundRect(ctx, stopX + 18, stopY + 20, 70, 56, 8);
    ctx.fill();
    ctx.stroke();

    // Waiting bench
    ctx.fillStyle = '#ffe08a';
    this.drawRoundRect(ctx, stopX + 24, stopY + 60, 58, 12, 4);
    ctx.fill();
    ctx.stroke();

    // Bus Stop Post with "404" sign
    ctx.fillStyle = '#3b2a3a';
    ctx.fillRect(stopX + 106, stopY + 18, 5, 68);
    ctx.fillStyle = '#2552b8';
    this.drawRoundRect(ctx, stopX + 94, stopY + 4, 34, 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe08a';
    ctx.font = '800 11px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('404', stopX + 111, stopY + 15);
    ctx.restore();

    // Beat 1: Yellow & royal-blue NSN college bus pulls away down the center lane!
    const busStartX = w * 0.46;
    const busStartY = h * 0.68;
    const busEndX = w * 0.5;
    const busEndY = h * 0.41;
    const busX = busStartX + p * (busEndX - busStartX);
    const busY = busStartY + p * (busEndY - busStartY);
    const busScale = 0.85 - p * 0.42;
    this.drawNSNBusAt(ctx, busX, busY, busScale, game);

    // Beat 2: Arumugam & Abi zoom out from Stop 404 on the scooter chasing NSN!
    if (p > 0.22) {
      const rProg = Math.min(1, (p - 0.22) / 0.78);
      const duoX = stopX + 56 + rProg * (w * 0.5 - (stopX + 56));
      const duoY = stopY + 88 + rProg * (h * 0.82 - (stopY + 88));
      this.drawScooterDuoAt(ctx, duoX, duoY, 0.88 + rProg * 0.14, game);
    } else {
      this.drawScooterDuoAt(ctx, stopX + 56, stopY + 88, 0.84, game);
    }

    const caption =
      p < 0.45
        ? formatT(game.lang, 'introStep1', game.characters)
        : formatT(game.lang, 'introStep2', game.characters);
    this.drawSpeechBubble(ctx, caption);

    // Skip hint at bottom center
    this.drawMiniBubble(ctx, w * 0.5, h - 14, formatT(game.lang, 'skipIntro'), '#ffe08a');
  }

  drawCloud(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.arc(16, -4, 16, 0, Math.PI * 2);
    ctx.arc(32, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawSideScenery(ctx, game) {
    const baseStep = 14;
    const zStart = Math.floor(game.worldZ / baseStep) * baseStep;
    for (let step = 4; step >= 0; step--) {
      const worldZ = game.reducedMotion ? 10 + step * 14 : zStart + step * baseStep + 4;
      const idxSeed = Math.abs(Math.floor(worldZ / baseStep));

      for (const side of [-1, 1]) {
        const lanePos = side < 0 ? -1.08 : 3.08;
        const proj = this.project(lanePos, worldZ, game.worldZ);
        if (!proj) continue;
        const size = Math.max(18, 92 * proj.scale);
        const hx = proj.x - size * 0.5;
        const hy = proj.y - size * 1.1;
        const colIdx = (idxSeed + (side > 0 ? 2 : 0)) % HOUSE_COLORS.length;
        const signText = SHOP_SIGNS[(idxSeed + (side > 0 ? 1 : 0)) % SHOP_SIGNS.length];

        ctx.save();
        ctx.fillStyle = '#f3e4d0';
        ctx.strokeStyle = '#3b2a3a';
        ctx.lineWidth = Math.max(1.2, 2.2 * proj.scale);
        const sideShift = side < 0 ? size * 0.25 : -size * 0.25;
        ctx.beginPath();
        ctx.moveTo(side < 0 ? hx + size : hx, hy);
        ctx.lineTo((side < 0 ? hx + size : hx) + sideShift, hy + size * 0.14);
        ctx.lineTo((side < 0 ? hx + size : hx) + sideShift, hy + size * 1.1);
        ctx.lineTo(side < 0 ? hx + size : hx, hy + size * 1.05);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fff6e9';
        this.drawRoundRect(ctx, hx, hy, size, size * 1.05, 6 * proj.scale);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = HOUSE_COLORS[colIdx];
        ctx.beginPath();
        ctx.moveTo(hx - size * 0.08, hy + size * 0.04);
        ctx.lineTo(hx + size * 0.5, hy - size * 0.34);
        ctx.lineTo(hx + size * 1.08, hy + size * 0.04);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#a8dcff';
        ctx.fillRect(hx + size * 0.16, hy + size * 0.2, size * 0.28, size * 0.22);
        ctx.fillRect(hx + size * 0.56, hy + size * 0.2, size * 0.28, size * 0.22);

        ctx.fillStyle = '#ffb7a1';
        this.drawRoundRect(ctx, hx + size * 0.12, hy + size * 0.52, size * 0.76, size * 0.18, 4 * proj.scale);
        ctx.fill();
        ctx.stroke();

        if (size > 46) {
          ctx.fillStyle = '#3b2a3a';
          ctx.font = `800 ${Math.round(size * 0.13)}px ui-rounded, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(signText, hx + size * 0.5, hy + size * 0.61);
        }

        const showPerson = idxSeed % 2 === (side > 0 ? 1 : 0);
        if (!showPerson) {
          const tx = proj.x + (side < 0 ? size * 0.68 : -size * 0.68);
          const ty = proj.y;
          ctx.fillStyle = '#9e6b4b';
          ctx.fillRect(tx - size * 0.05, ty - size * 0.4, size * 0.1, size * 0.4);
          ctx.fillStyle = '#7cd192';
          ctx.beginPath();
          ctx.arc(tx, ty - size * 0.52, size * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();

        // Add ONE clean character on alternating sidewalks in front of houses (never crowded)
        if (showPerson) {
          const charProj = this.project(side < 0 ? -0.78 : 2.78, worldZ - 1.2, game.worldZ);
          if (charProj && charProj.relZ > 6) {
            const crewIdx = Math.floor(idxSeed / 2 + (side > 0 ? 1 : 0)) % ROADSIDE_CREW.length;
            this.drawRoadsidePerson(ctx, charProj, ROADSIDE_CREW[crewIdx], side, idxSeed, game);
          }
        }
      }
    }
  }

  drawRoadsidePerson(ctx, proj, person, side, idxSeed, game) {
    const ps = Math.max(0.26, proj.scale * 1.0);
    const wave = game.reducedMotion
      ? 0.08
      : Math.sin(game.idleTime * 4.8 + game.worldZ * 0.4 + idxSeed + side) * 0.18;
    const hop = game.reducedMotion || person.prop === 'clipboard'
      ? 0
      : Math.abs(Math.sin(game.idleTime * 4.2 + idxSeed)) * 2.8;
    const dir = side < 0 ? 1 : -1;

    ctx.save();
    ctx.fillStyle = 'rgba(59, 42, 58, 0.22)';
    ctx.beginPath();
    ctx.ellipse(proj.x, proj.y + 3 * ps, 18 * ps, 5.5 * ps, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(proj.x, proj.y - hop * ps);
    ctx.scale(ps, ps);
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.5;

    // Legs & shoes
    ctx.fillStyle = person.bottomColor;
    this.drawRoundRect(ctx, -10, -25, 8.5, 23, 4);
    ctx.fill();
    ctx.stroke();
    this.drawRoundRect(ctx, 1.5, -25, 8.5, 23, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3b2a3a';
    ctx.beginPath();
    ctx.ellipse(-6, -1, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(6, -1, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner arm (Karthiga scolds/points toward road; Abinesh/Fenci/Lithi cheer & wave!)
    ctx.save();
    ctx.translate(dir * 11, -46);
    ctx.rotate(person.prop === 'clipboard' ? dir * (-0.35 + wave * 0.35) : dir * (-0.75 + wave));
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dir * 13, -15);
    ctx.stroke();
    ctx.strokeStyle = person.skinColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dir * 13, -15);
    ctx.stroke();
    ctx.restore();

    // Outer arm (Karthiga holds attendance register/clipboard; friends cheer with both hands)
    ctx.save();
    ctx.translate(-dir * 11, -46);
    if (person.prop === 'clipboard') {
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dir * 8, 8);
      ctx.stroke();
      ctx.strokeStyle = person.skinColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dir * 8, 8);
      ctx.stroke();

      // Attendance register clipboard
      ctx.fillStyle = '#f2aa63';
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 2;
      this.drawRoundRect(ctx, -dir * 14 - 7, -1, 14, 18, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffdf8';
      ctx.fillRect(-dir * 14 - 4.5, 2, 9, 12);
    } else {
      ctx.rotate(-dir * (0.45 - wave));
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dir * 10, -16);
      ctx.stroke();
      ctx.strokeStyle = person.skinColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dir * 10, -16);
      ctx.stroke();
    }
    ctx.restore();

    // Torso outfit
    ctx.fillStyle = person.topColor;
    this.drawRoundRect(ctx, -12, -52, 24, 28, 8);
    ctx.fill();
    ctx.stroke();

    // Neck & hair back
    ctx.fillStyle = person.skinColor;
    ctx.fillRect(-3.5, -58, 7, 7);

    ctx.fillStyle = person.hairColor;
    if (person.hairStyle === 'ponytail') {
      ctx.beginPath();
      ctx.ellipse(-dir * 12, -66, 5.5, 11, dir * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (person.hairStyle === 'braids') {
      ctx.beginPath();
      ctx.ellipse(-12, -61, 4, 10, 0.2, 0, Math.PI * 2);
      ctx.ellipse(12, -61, 4, 10, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (person.hairStyle === 'bun') {
      ctx.beginPath();
      ctx.arc(0, -83, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Face
    ctx.fillStyle = person.skinColor;
    ctx.beginPath();
    ctx.arc(0, -69, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair bangs / spiky top
    ctx.fillStyle = person.hairColor;
    ctx.beginPath();
    if (person.hairStyle === 'spiky') {
      ctx.moveTo(-13, -71);
      ctx.lineTo(-8, -84);
      ctx.lineTo(-2, -80);
      ctx.lineTo(4, -85);
      ctx.lineTo(9, -80);
      ctx.lineTo(13, -71);
      ctx.quadraticCurveTo(0, -76, -13, -71);
    } else {
      ctx.arc(0, -72, 13.2, Math.PI * 0.95, Math.PI * 2.05);
      ctx.quadraticCurveTo(6, -77, 0, -74);
      ctx.quadraticCurveTo(-6, -77, -13.2, -72);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Eyes, glasses (Karthiga advisor), and expression
    ctx.fillStyle = '#251e28';
    ctx.beginPath();
    ctx.arc(-4.2, -69, 1.8, 0, Math.PI * 2);
    ctx.arc(4.2, -69, 1.8, 0, Math.PI * 2);
    ctx.fill();

    if (person.glasses) {
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-8.5, -72.5, 7, 5.5);
      ctx.strokeRect(1.5, -72.5, 7, 5.5);
      ctx.beginPath();
      ctx.moveTo(-1.5, -70);
      ctx.lineTo(1.5, -70);
      // Stern eyebrows for scolding advisor
      ctx.moveTo(-8, -75);
      ctx.lineTo(-2, -73);
      ctx.moveTo(8, -75);
      ctx.lineTo(2, -73);
      ctx.stroke();
      // Scolding mouth ("O" / stern line)
      ctx.beginPath();
      ctx.arc(0, -63, 2.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -64, 4, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }

    ctx.restore();

    // Minimal compact nameplate right at the character's feet when close enough
    if (proj.scale >= 0.36) {
      ctx.save();
      const fontSize = Math.max(9.5, Math.min(11.5, Math.round(11 * ps)));
      ctx.font = `800 ${fontSize}px ui-rounded, system-ui, sans-serif`;
      const tw = ctx.measureText(person.name).width;
      const bw = tw + 12;
      const bh = fontSize + 7;
      const bx = Math.max(4, Math.min(this.width - bw - 4, proj.x - bw * 0.5));
      const by = Math.min(this.height - bh - 4, proj.y + 5 * ps);

      ctx.fillStyle = person.accentColor;
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 1.8;
      this.drawRoundRect(ctx, bx, by, bw, bh, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3b2a3a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(person.name, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
  }

  drawObstacle(ctx, obs, camZ, game) {
    const front = this.project(obs.lane, obs.z, camZ);
    if (!front) return;
    const back = obs.length > 1.8 ? this.project(obs.lane, obs.z + obs.length, camZ) : null;

    const { x, y, scale, relZ } = front;
    const s = Math.max(0.26, scale * 1.16);

    ctx.save();
    if (relZ > 45) {
      ctx.globalAlpha = Math.max(0.35, 1 - (relZ - 45) / 28);
    }

    // High-contrast ground shadow / pad so every obstacle is unmistakable!
    ctx.fillStyle = 'rgba(59, 42, 58, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y + 3 * s, 38 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    if (back && (obs.id === 'bus' || obs.id === 'icecreamvan')) {
      this.draw3DBusOrVan(ctx, obs, front, back);
      ctx.restore();
      return;
    }

    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 3.4;

    switch (obs.id) {
      case 'barrier': {
        if (this.sprites.barrier) {
          ctx.drawImage(this.sprites.barrier, -46, -74, 92, 82);
        } else {
          // 3D Wooden Striped Barricade matching reference attachment!
          ctx.fillStyle = '#2d7694';
          ctx.beginPath();
          ctx.moveTo(-42, 0);
          ctx.lineTo(42, 0);
          ctx.lineTo(34, -14);
          ctx.lineTo(-34, -14);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#f2aa63';
          ctx.fillRect(-28, -56, 10, 50);
          ctx.strokeRect(-28, -56, 10, 50);
          ctx.fillRect(18, -56, 10, 50);
          ctx.strokeRect(18, -56, 10, 50);

          ctx.fillStyle = '#fff1d6';
          this.drawRoundRect(ctx, -38, -50, 76, 20, 4);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#d93636';
          for (let rx = -30; rx <= 20; rx += 18) {
            ctx.fillRect(rx, -48, 9, 16);
          }

          ctx.fillStyle = '#347491';
          ctx.beginPath();
          ctx.arc(-20, -40, 8, 0, Math.PI * 2);
          ctx.arc(22, -40, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Bright JUMP chevron badge above
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath();
        ctx.moveTo(0, -82);
        ctx.lineTo(-10, -70);
        ctx.lineTo(10, -70);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'puddle': {
        ctx.fillStyle = '#2d7694';
        ctx.beginPath();
        ctx.ellipse(0, -1, 42, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7ec8ff';
        ctx.beginPath();
        ctx.ellipse(0, -4, 36, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath();
        ctx.ellipse(-2, -11, 13, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(7, -22, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff7aa8';
        ctx.beginPath();
        ctx.moveTo(14, -23);
        ctx.lineTo(23, -21);
        ctx.lineTo(14, -19);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'banana': {
        ctx.fillStyle = '#2d7694';
        ctx.beginPath();
        ctx.ellipse(0, -1, 34, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath();
        ctx.moveTo(-26, -2);
        ctx.quadraticCurveTo(0, -28, 26, -2);
        ctx.quadraticCurveTo(0, -9, -26, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'cat': {
        ctx.fillStyle = '#b9f0d0';
        ctx.beginPath();
        ctx.ellipse(0, -5, 34, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffb7a1';
        ctx.beginPath();
        ctx.ellipse(0, -15, 22, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-14, -22, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-20, -29);
        ctx.lineTo(-17, -37);
        ctx.lineTo(-12, -30);
        ctx.moveTo(-10, -30);
        ctx.lineTo(-6, -37);
        ctx.lineTo(-4, -28);
        ctx.stroke();
        break;
      }
      case 'coconut': {
        const roll = game.reducedMotion ? 0 : game.worldZ * 0.48;
        ctx.rotate(roll);
        ctx.fillStyle = '#8b5a3c';
        ctx.beginPath();
        ctx.arc(0, -18, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#3b2a3a';
        ctx.beginPath();
        ctx.arc(-5, -21, 2.5, 0, Math.PI * 2);
        ctx.arc(5, -21, 2.5, 0, Math.PI * 2);
        ctx.arc(0, -14, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'washingline':
      case 'toran':
      case 'awning': {
        // Blue anchor bases on both poles for instant readability
        ctx.fillStyle = '#2d7694';
        ctx.fillRect(-45, -10, 14, 10);
        ctx.strokeRect(-45, -10, 14, 10);
        ctx.fillRect(31, -10, 14, 10);
        ctx.strokeRect(31, -10, 14, 10);

        ctx.fillStyle = '#f2aa63';
        ctx.fillRect(-41, -98, 7, 88);
        ctx.strokeRect(-41, -98, 7, 88);
        ctx.fillRect(34, -98, 7, 88);
        ctx.strokeRect(34, -98, 7, 88);

        if (obs.id === 'washingline') {
          ctx.beginPath();
          ctx.moveTo(-40, -90);
          ctx.quadraticCurveTo(0, -80, 40, -90);
          ctx.stroke();
          ctx.fillStyle = '#ff7aa8';
          this.drawRoundRect(ctx, -28, -84, 24, 34, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffe08a';
          this.drawRoundRect(ctx, 4, -84, 24, 32, 4);
          ctx.fill();
          ctx.stroke();
        } else if (obs.id === 'toran') {
          ctx.fillStyle = '#8fdca0';
          this.drawRoundRect(ctx, -43, -98, 86, 36, 12);
          ctx.fill();
          ctx.stroke();
          for (let k = -24; k <= 24; k += 16) {
            ctx.fillStyle = k % 32 === 0 ? '#ffe08a' : '#ff7aa8';
            ctx.beginPath();
            ctx.arc(k, -66, 7.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = '#ffb7a1';
          this.drawRoundRect(ctx, -42, -94, 84, 34, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff6e9';
          ctx.fillRect(-24, -92, 16, 30);
          ctx.fillRect(8, -92, 16, 30);
        }

        // Bold downward SLIDE cue
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath();
        ctx.moveTo(-13, -28);
        ctx.lineTo(13, -28);
        ctx.lineTo(0, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'rickshaw': {
        ctx.fillStyle = '#3b2a3a';
        ctx.beginPath();
        ctx.arc(-23, -9, 10, 0, Math.PI * 2);
        ctx.arc(23, -9, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8fdca0';
        this.drawRoundRect(ctx, -34, -64, 68, 54, 14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe08a';
        this.drawRoundRect(ctx, -29, -74, 58, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#a8dcff';
        this.drawRoundRect(ctx, -21, -58, 42, 20, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fffdf8';
        ctx.beginPath();
        ctx.arc(0, -25, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'cow': {
        ctx.fillStyle = '#fffdf8';
        this.drawRoundRect(ctx, -34, -54, 68, 48, 16);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffb7a1';
        ctx.beginPath();
        ctx.arc(16, -34, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffdf8';
        ctx.beginPath();
        ctx.arc(-16, -48, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath();
        ctx.arc(-27, -60, 4.5, 0, Math.PI * 2);
        ctx.arc(-5, -60, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#3b2a3a';
        ctx.beginPath();
        ctx.arc(-21, -49, 2.5, 0, Math.PI * 2);
        ctx.arc(-11, -49, 2.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'flowercart': {
        ctx.fillStyle = '#3b2a3a';
        ctx.beginPath();
        ctx.arc(-23, -9, 9.5, 0, Math.PI * 2);
        ctx.arc(23, -9, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2aa63';
        this.drawRoundRect(ctx, -34, -40, 68, 28, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath();
        ctx.arc(-16, -46, 13, 0, Math.PI * 2);
        ctx.arc(16, -46, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff7aa8';
        ctx.beginPath();
        ctx.arc(0, -52, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      default:
        break;
    }

    ctx.restore();
  }

  draw3DBusOrVan(ctx, obs, front, back) {
    const fw = 38 * front.scale;
    const fh = 82 * front.scale;
    const bw = 38 * back.scale;
    const bh = 82 * back.scale;

    const isIceCream = obs.id === 'icecreamvan';
    const bodyCol = isIceCream ? '#b9f0d0' : '#ffb7a1';
    const roofCol = isIceCream ? '#ff7aa8' : '#a8dcff';

    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = Math.max(1.8, 3.2 * front.scale);

    ctx.fillStyle = roofCol;
    ctx.beginPath();
    ctx.moveTo(front.x - fw, front.y - fh);
    ctx.lineTo(back.x - bw, back.y - bh);
    ctx.lineTo(back.x - bw, back.y);
    ctx.lineTo(front.x - fw, front.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(front.x + fw, front.y - fh);
    ctx.lineTo(back.x + bw, back.y - bh);
    ctx.lineTo(back.x + bw, back.y);
    ctx.lineTo(front.x + fw, front.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff6e9';
    ctx.beginPath();
    ctx.moveTo(front.x - fw, front.y - fh);
    ctx.lineTo(back.x - bw, back.y - bh);
    ctx.lineTo(back.x + bw, back.y - bh);
    ctx.lineTo(front.x + fw, front.y - fh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bodyCol;
    this.drawRoundRect(ctx, front.x - fw, front.y - fh, fw * 2, fh, 10 * front.scale);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a8dcff';
    this.drawRoundRect(
      ctx,
      front.x - fw * 0.78,
      front.y - fh * 0.84,
      fw * 1.56,
      fh * 0.36,
      5 * front.scale
    );
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.arc(front.x - fw * 0.56, front.y - fh * 0.24, 6 * front.scale, 0, Math.PI * 2);
    ctx.arc(front.x + fw * 0.56, front.y - fh * 0.24, 6 * front.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (fw > 16) {
      ctx.fillStyle = '#3b2a3a';
      ctx.font = `800 ${Math.max(8, Math.round(12 * front.scale))}px ui-rounded, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isIceCream ? 'ICE' : '404', front.x, front.y - fh * 0.92);
    }

    if (obs.hasRamp) {
      const rampStart = this.project(obs.lane, obs.z - 2.2, obs.z - front.relZ);
      if (rampStart) {
        const rw = 32 * rampStart.scale;
        ctx.fillStyle = '#ff7aa8';
        ctx.beginPath();
        ctx.moveTo(rampStart.x - rw, rampStart.y);
        ctx.lineTo(front.x - fw * 0.88, front.y - fh);
        ctx.lineTo(front.x + fw * 0.88, front.y - fh);
        ctx.lineTo(rampStart.x + rw, rampStart.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffe08a';
        const midX = (rampStart.x + front.x) * 0.5;
        const midY = (rampStart.y + front.y - fh) * 0.5;
        ctx.beginPath();
        ctx.arc(midX, midY, 5.5 * front.scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawCoin(ctx, coin, proj, game) {
    const t = game.worldZ * 0.45 + game.idleTime * 3.5;
    const bob = game.reducedMotion ? 0 : Math.sin(t + coin.z) * 4;
    const spin = game.reducedMotion ? 1 : 0.45 + 0.55 * Math.abs(Math.cos(t * 0.8 + coin.z));
    const lift = coin.y * 42 * proj.scale;
    const r = Math.max(5.5, 14 * proj.scale);

    ctx.save();
    ctx.translate(proj.x, proj.y - lift + bob);
    ctx.scale(spin, 1);
    ctx.fillStyle = '#ffe08a';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = Math.max(1.5, 2.6 * proj.scale);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.arc(-r * 0.25, -r * 0.25, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPowerup(ctx, pu, proj, game) {
    const bob = game.reducedMotion ? 0 : Math.sin((game.worldZ + game.idleTime * 3) * 0.4) * 5;
    const r = Math.max(11, 22 * proj.scale);

    ctx.save();
    ctx.translate(proj.x, proj.y - 28 * proj.scale + bob);
    ctx.fillStyle =
      pu.id === 'shield'
        ? '#fffdf8'
        : pu.id === 'magnet'
          ? '#ff7aa8'
          : pu.id === 'boots'
            ? '#a8dcff'
            : '#ffb7a1';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = Math.max(1.8, 3 * proj.scale);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3b2a3a';
    ctx.font = `800 ${Math.round(r * 0.9)}px ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyph = pu.id === 'shield' ? '◉' : pu.id === 'magnet' ? 'U' : pu.id === 'boots' ? '⚡' : '☕';
    ctx.fillText(glyph, 0, 1);
    ctx.restore();
  }

  drawNSNCollegeBus(ctx, game, relZ) {
    const sway = game.reducedMotion ? 1 : 1 + Math.sin(game.worldZ * 0.08 + game.idleTime * 1.4) * 0.32;
    const proj = this.project(sway, game.worldZ + relZ, game.worldZ);
    if (!proj) return;
    const busScale = Math.max(0.28, proj.scale * 1.65);
    this.drawNSNBusAt(ctx, proj.x, proj.y, busScale, game);
  }

  drawNSNBusAt(ctx, x, y, scale, game) {
    const bounce = game.reducedMotion ? 0 : Math.abs(Math.sin(game.runCycle * 0.65)) * 2.5;

    ctx.save();
    // Ground shadow under bus
    ctx.fillStyle = 'rgba(59, 42, 58, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4 * scale, 52 * scale, 13 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(x, y - bounce);
    ctx.scale(scale, scale);

    // Animated cartoon exhaust puffs on left tailpipe
    if (!game.reducedMotion) {
      const puffT = (game.worldZ * 0.25 + game.idleTime * 2.5) % 1;
      ctx.fillStyle = `rgba(255, 253, 248, ${0.7 - puffT * 0.5})`;
      ctx.beginPath();
      ctx.arc(-44 - puffT * 18, -10 - puffT * 10, 7 + puffT * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 3.2;

    // Rear rubber tires
    ctx.fillStyle = '#3b2a3a';
    this.drawRoundRect(ctx, -46, -18, 16, 20, 5);
    ctx.fill();
    this.drawRoundRect(ctx, 30, -18, 16, 20, 5);
    ctx.fill();

    // Main bright golden-yellow college bus body
    ctx.fillStyle = '#ffd644';
    this.drawRoundRect(ctx, -50, -96, 100, 82, 14);
    ctx.fill();
    ctx.stroke();

    // Cream rounded bus roof + luggage rack
    ctx.fillStyle = '#fffdf8';
    this.drawRoundRect(ctx, -44, -104, 88, 14, 7);
    ctx.fill();
    ctx.stroke();

    // Royal-blue college stripe across the middle
    ctx.fillStyle = '#2552b8';
    ctx.fillRect(-48, -50, 96, 24);
    ctx.strokeRect(-48, -50, 96, 24);

    // Bold "NSN" text right on the bus rear board
    ctx.fillStyle = '#ffe08a';
    ctx.font = '900 19px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NSN', 0, -38);

    // Rear window with little waving classmates
    ctx.fillStyle = '#a8dcff';
    this.drawRoundRect(ctx, -38, -88, 76, 32, 8);
    ctx.fill();
    ctx.stroke();

    // Silhouette heads waving goodbye from back window
    ctx.fillStyle = '#3b2a3a';
    ctx.beginPath();
    ctx.arc(-16, -66, 6.5, 0, Math.PI * 2);
    ctx.arc(14, -67, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Tail lights & chrome bumper
    ctx.fillStyle = '#ff5a79';
    ctx.beginPath();
    ctx.arc(-36, -22, 6, 0, Math.PI * 2);
    ctx.arc(36, -22, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff6e9';
    this.drawRoundRect(ctx, -22, -25, 44, 11, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3b2a3a';
    ctx.font = '800 8.5px ui-monospace, monospace';
    ctx.fillText('COLLEGE', 0, -19);

    // High-contrast floating "NSN BUS" badge above the roof so it's readable at any distance
    ctx.fillStyle = '#2552b8';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.6;
    this.drawRoundRect(ctx, -40, -134, 80, 24, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe08a';
    ctx.font = '900 13px ui-rounded, system-ui, sans-serif';
    ctx.fillText('NSN BUS', 0, -122);

    ctx.restore();
  }

  drawScooterDuo(ctx, proj, game) {
    const jumpOffset = game.playerY * 46;
    const charScale = Math.max(0.94, proj.scale * 1.34);
    this.drawScooterDuoAt(ctx, proj.x, proj.y - jumpOffset, charScale, game, proj.y - game.groundY * 46);
  }

  drawScooterDuoAt(ctx, x, y, scale, game, shadowY = y) {
    const isStopped = game.state === 'BONK_ANIM' || game.state === 'ENDED';
    const isSliding = !isStopped && game.slideTimer > 0;
    const isJumping = !isStopped && game.playerY > 0.25;
    const engineHum = game.reducedMotion || isStopped ? 0 : Math.sin(game.runCycle * 1.9) * 1.6;
    const steerLean = game.reducedMotion ? 0 : Math.max(-0.24, Math.min(0.24, (game.targetLane - game.laneX) * 0.24));
    const wobble = game.wobbleTimer > 0 ? Math.sin(game.wobbleTimer * 32) * 0.14 : 0;
    const jumpTilt = isJumping ? -0.1 : 0;
    const hasBoots = game.activePowerup && game.activePowerup.id === 'boots';
    const isTurbo = game.activePowerup && game.activePowerup.id === 'chai';

    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(59, 42, 58, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x, shadowY + 4, 38 * scale, 10.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(x, y - Math.abs(engineHum));
    ctx.rotate(steerLean + wobble + jumpTilt);
    ctx.scale(scale, scale * (isSliding ? 0.62 : 1));

    if (game.activePowerup && game.activePowerup.id === 'shield') {
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -60, 68, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (game.invulnTimer > 0 && Math.floor(game.invulnTimer * 12) % 2 === 0 && !game.reducedMotion) {
      ctx.globalAlpha = 0.68;
    }

    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.6;

    // Cute exhaust puffs behind the scooter
    if (!game.reducedMotion && !isStopped) {
      const puffT = (game.worldZ * 0.4 + game.idleTime * 3) % 1;
      ctx.fillStyle = isTurbo
        ? `rgba(255, 224, 138, ${0.85 - puffT * 0.55})`
        : `rgba(255, 253, 248, ${0.72 - puffT * 0.55})`;
      ctx.beginPath();
      ctx.arc(-34 - puffT * 14, -10 - puffT * 8, 5 + puffT * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // --- 1. SCOOTER REAR WHEEL & LONG FAMILY SEAT BASE (under both riders) ---
    ctx.fillStyle = '#3b2a3a';
    this.drawRoundRect(ctx, 14, -14, 15, 16, 6);
    ctx.fill();

    ctx.fillStyle = '#7fe3c4';
    this.drawRoundRect(ctx, -28, -28, 62, 18, 9);
    ctx.fill();
    ctx.stroke();

    // --- 2. ARUMUGAM (Father driving in front-left, clear of Abi!) ---
    ctx.save();
    ctx.translate(-22, -26);

    // Dark trousers behind scooter shield
    ctx.fillStyle = '#39465c';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.5;
    this.drawRoundRect(ctx, -13, -10, 26, 20, 6);
    ctx.fill();
    ctx.stroke();

    // Crisp cream button-down shirt
    ctx.fillStyle = '#fffdf8';
    this.drawRoundRect(ctx, -15, -36, 30, 27, 9);
    ctx.fill();
    ctx.stroke();

    // Shirt collar & pocket
    ctx.strokeStyle = '#a8dcff';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-6, -36);
    ctx.lineTo(0, -29);
    ctx.lineTo(6, -36);
    ctx.stroke();
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(4, -27, 6.5, 6.5);

    // Arumugam's arms reaching forward to scooter handlebars
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 6.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 14, -30);
      ctx.lineTo(side * 16, -18);
      ctx.lineTo(side * 11, -11);
      ctx.stroke();
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.moveTo(side * 14, -30);
      ctx.lineTo(side * 15.5, -21);
      ctx.stroke();
      ctx.strokeStyle = '#cf9370';
      ctx.beginPath();
      ctx.moveTo(side * 15.5, -21);
      ctx.lineTo(side * 11, -11);
      ctx.stroke();
    }

    // Neck & friendly father head
    ctx.fillStyle = '#c88964';
    ctx.fillRect(-4.5, -43, 9, 8);

    ctx.fillStyle = '#fff6e9';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, -61, 18.5, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#c88964';
    ctx.beginPath();
    ctx.ellipse(0, -60, 15.5, 17.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hair with silver temple highlights
    ctx.fillStyle = '#25212b';
    ctx.beginPath();
    ctx.arc(0, -66, 15.8, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(7, -73, 0, -70);
    ctx.quadraticCurveTo(-7, -73, -15.8, -66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#d8dee9';
    ctx.fillRect(-14.5, -65, 3, 6);
    ctx.fillRect(11.5, -65, 3, 6);

    // Eyes & eyebrows
    ctx.fillStyle = '#25212b';
    ctx.beginPath();
    ctx.arc(-5.5, -61, 2, 0, Math.PI * 2);
    ctx.arc(5.5, -61, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#25212b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-9, -66);
    ctx.lineTo(-2.5, -67);
    ctx.moveTo(2.5, -67);
    ctx.lineTo(9, -66);
    ctx.stroke();

    // Nose & classic handlebar mustache
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -60);
    ctx.lineTo(-1.3, -55);
    ctx.lineTo(1.3, -55);
    ctx.stroke();

    ctx.fillStyle = '#25212b';
    ctx.beginPath();
    ctx.moveTo(0, -53);
    ctx.quadraticCurveTo(-5.5, -55, -9, -50.5);
    ctx.quadraticCurveTo(-4.5, -50.5, 0, -52);
    ctx.quadraticCurveTo(4.5, -50.5, 9, -50.5);
    ctx.quadraticCurveTo(5.5, -55, 0, -53);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#fffdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -49.5, 4, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.restore();

    // --- 3. ABI (Pillion passenger on right, drawn unobstructed with face crystal clear & aligned!) ---
    ctx.save();
    ctx.translate(22, -35);

    // Long flowing dark hair gently framing Abi's shoulders below her chin
    ctx.fillStyle = '#1f1c24';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16, -54);
    ctx.quadraticCurveTo(-20, -34, -17, -14);
    ctx.lineTo(17, -14);
    ctx.quadraticCurveTo(20, -34, 16, -54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Royal-blue silk saree skirt draping over rear seat
    ctx.fillStyle = '#3428e8';
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(14, -14);
    ctx.lineTo(17, 11);
    ctx.lineTo(-16, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-14, 6);
    ctx.lineTo(15, 6);
    ctx.stroke();

    // Magenta pink silk blouse
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#ff2288';
    this.drawRoundRect(ctx, -13, -36, 26, 23, 8);
    ctx.fill();
    ctx.stroke();

    // Diagonal royal-blue pallu sash + gold border
    ctx.fillStyle = '#4736f0';
    ctx.beginPath();
    ctx.moveTo(-13, -35);
    ctx.lineTo(-2, -35);
    ctx.lineTo(13, -14);
    ctx.lineTo(2, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4, -34);
    ctx.lineTo(11, -14);
    ctx.stroke();

    // Abi's left arm holding Arumugam's shoulder
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, -29);
    ctx.lineTo(-24, -20);
    ctx.stroke();
    ctx.strokeStyle = '#cf9370';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-12, -29);
    ctx.lineTo(-24, -20);
    ctx.stroke();

    // Abi's right arm waving toward NSN bus
    ctx.save();
    ctx.translate(12, -30);
    ctx.rotate(isStopped ? -0.55 : -0.18 + Math.sin(game.runCycle * 0.8) * 0.16);
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10, -16);
    ctx.stroke();
    ctx.strokeStyle = '#cf9370';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10, -16);
    ctx.stroke();
    ctx.fillStyle = '#3428e8';
    ctx.beginPath();
    ctx.arc(8, -13, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Neck & gold necklace centered cleanly beneath chin
    ctx.fillStyle = '#cf9370';
    ctx.fillRect(-4.5, -45, 9, 10);
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -35, 6.5, 0.2, Math.PI - 0.2);
    ctx.stroke();

    // High-clarity cream sticker halo + Abi's aligned front-facing portrait sprite
    ctx.fillStyle = '#fff6e9';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -64, 24.5, 29.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (this.sprites.girlHead) {
      ctx.drawImage(this.sprites.girlHead, -24, -93, 48, 58);
    } else {
      ctx.fillStyle = '#cf9370';
      ctx.beginPath();
      ctx.arc(0, -64, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // --- 4. SCOOTER FRONT WHEEL, LEG SHIELD, HANDLEBARS & HEADLIGHT (in front of Arumugam's knees) ---
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.8;

    // Front wheel + spinning tire highlight centered under Arumugam (x = -20)
    ctx.fillStyle = hasBoots ? '#ffe08a' : '#3b2a3a';
    this.drawRoundRect(ctx, -27, -15, 15, 17, 6);
    ctx.fill();
    ctx.stroke();
    if (!game.reducedMotion && !isStopped) {
      const treadOffset = ((game.worldZ * 3.5) % 8) - 4;
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-23, -7 + treadOffset * 0.5);
      ctx.lineTo(-16, -7 + treadOffset * 0.5);
      ctx.stroke();
    }

    // Mint front leg-shield apron centered at x = -20 (stays completely clear of Abi!)
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.8;
    ctx.fillStyle = '#8cead0';
    this.drawRoundRect(ctx, -35, -36, 30, 25, 10);
    ctx.fill();
    ctx.stroke();

    // Cream plate "404"
    ctx.fillStyle = '#fffdf8';
    this.drawRoundRect(ctx, -27, -22, 14, 8, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3b2a3a';
    ctx.font = '800 6.5px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('404', -20, -18);

    // Handlebars & mirrors
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-34, -40);
    ctx.lineTo(-5, -40);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-32, -40);
    ctx.lineTo(-35, -47);
    ctx.moveTo(-7, -40);
    ctx.lineTo(-4, -47);
    ctx.stroke();
    ctx.fillStyle = '#a8dcff';
    ctx.beginPath();
    ctx.ellipse(-35, -49, 4.2, 2.8, -0.2, 0, Math.PI * 2);
    ctx.ellipse(-4, -49, 4.2, 2.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Golden round scooter headlight
    ctx.fillStyle = '#ffe08a';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(-20, -39, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.arc(-22, -41, 2.2, 0, Math.PI * 2);
    ctx.fill();

    if (game.dizzyTimer > 0) {
      for (let d = 0; d < 3; d++) {
        const ang = game.dizzyTimer * 8 + (d * Math.PI * 2) / 3;
        const sx = Math.cos(ang) * 32;
        const sy = -132 + Math.sin(ang) * 6;
        ctx.fillStyle = '#ffe08a';
        ctx.beginPath();
        ctx.arc(sx, sy, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    if (isStopped) {
      ctx.fillStyle = '#ffe08a';
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 2;
      ctx.font = '900 18px ui-rounded, system-ui, sans-serif';
      ctx.fillText('!', -40, -112);
      ctx.fillText('!', 44, -130);
    }

    ctx.restore();
  }

  drawParticles(ctx, game, playerProj) {
    if (!playerProj) return;
    const baseX = playerProj.x;
    const baseY = playerProj.y - 45 - game.playerY * 42;
    for (let i = 0; i < game.particles.length; i++) {
      const p = game.particles[i];
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#3b2a3a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(baseX + p.x, baseY + p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      if (p.star) ctx.stroke();
      ctx.restore();
    }
  }

  drawHUD(ctx, game) {
    const w = this.width;
    const pad = 10;

    ctx.save();

    // TOP-LEFT: Hearts + Meena Chase Bar + Active Powerup Bar
    const hearts = game.getHearts();
    ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.5;
    this.drawRoundRect(ctx, pad, pad, 70, 30, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hearts <= 1 ? '#ff7aa8' : '#3b2a3a';
    ctx.font = '800 15px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`♥ ${hearts}`, pad + 35, pad + 16);

    const barW = Math.min(110, w * 0.28);
    const barX = pad;
    const barY = pad + 36;
    ctx.fillStyle = 'rgba(255, 253, 248, 0.9)';
    this.drawRoundRect(ctx, barX, barY, barW, 10, 5);
    ctx.fill();
    ctx.stroke();

    const fillW = Math.max(4, (barW - 4) * Math.max(0, Math.min(1, game.gap)));
    ctx.fillStyle = game.gap < 0.3 ? '#ff7aa8' : '#8fdca0';
    this.drawRoundRect(ctx, barX + 2, barY + 2, fillW, 6, 3);
    ctx.fill();

    const busDotX = barX + (barW - 8) * Math.max(0.08, Math.min(1, game.gap));
    ctx.fillStyle = '#ffd644';
    ctx.fillRect(busDotX - 6, barY, 12, 10);
    ctx.strokeRect(busDotX - 6, barY, 12, 10);

    if (game.activePowerup) {
      const frac = Math.max(0, game.activePowerup.remaining / game.activePowerup.duration);
      const puY = barY + 16;
      ctx.fillStyle = '#ffe08a';
      this.drawRoundRect(ctx, pad, puY, barW * frac, 10, 5);
      ctx.fill();
      ctx.stroke();
    }

    // TOP-CENTER: Distance + Fitted Chasing Crew Names Strip
    ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
    this.drawRoundRect(ctx, w * 0.5 - 38, pad, 76, 28, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3b2a3a';
    ctx.font = '800 14px ui-rounded, system-ui, sans-serif';
    ctx.fillText(`${Math.floor(game.distance)}m`, w * 0.5, pad + 15);

    // TOP-RIGHT: Multiplier + Score + Coin Pill
    const scoreStr = String(game.getScore()).padStart(5, '0');
    const scoreBoxW = Math.min(132, w * 0.33);
    const sx = w - pad - scoreBoxW;
    ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
    this.drawRoundRect(ctx, sx, pad, scoreBoxW, 30, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe08a';
    this.drawRoundRect(ctx, sx + 3, pad + 3, 34, 24, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3b2a3a';
    ctx.font = '800 13px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`x${game.combo}`, sx + 20, pad + 16);

    ctx.textAlign = 'right';
    ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(scoreStr, w - pad - 10, pad + 16);

    const coinBoxW = 76;
    const cx = w - pad - coinBoxW;
    const cy = pad + 36;
    ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
    this.drawRoundRect(ctx, cx, cy, coinBoxW, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(cx + 14, cy + 12, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3b2a3a';
    ctx.font = '800 13px ui-rounded, system-ui, sans-serif';
    ctx.fillText(`${game.coinsCount}`, w - pad - 10, cy + 13);

    ctx.restore();
  }

  drawMiniBubble(ctx, x, y, text, bg) {
    ctx.save();
    ctx.font = '800 13px ui-rounded, system-ui, sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 22;
    const bh = 28;
    const bx = Math.max(8, Math.min(this.width - bw - 8, x - bw * 0.5));
    const by = Math.max(66, y - bh);

    ctx.fillStyle = bg;
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.2;
    this.drawRoundRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3b2a3a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw * 0.5, by + bh * 0.5 + 1);
    ctx.restore();
  }

  drawImpactBadge(ctx, x, y, text, bg) {
    ctx.save();
    ctx.font = '800 15px ui-rounded, system-ui, sans-serif';
    const tw = ctx.measureText(text).width;
    const bw = tw + 26;
    const bh = 32;
    const bx = Math.max(8, Math.min(this.width - bw - 8, x - bw * 0.5));
    const by = Math.max(66, y - bh);

    ctx.fillStyle = bg;
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.8;
    this.drawRoundRect(ctx, bx, by, bw, bh, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3b2a3a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw * 0.5, by + bh * 0.5 + 1);
    ctx.restore();
  }

  drawSpeechBubble(ctx, text, speaker) {
    let spk = speaker || '';
    let body = text || '';
    if (!spk && body.includes(':')) {
      const idx = body.indexOf(':');
      spk = body.slice(0, idx).trim();
      body = body.slice(idx + 1).trim();
    }

    ctx.save();
    const maxW = Math.min(this.width - 20, 390);
    ctx.font = '800 12px ui-rounded, system-ui, sans-serif';
    const badgeW = spk ? ctx.measureText(spk).width + 14 : 0;
    ctx.font = '700 12.5px ui-rounded, system-ui, sans-serif';
    const padX = 12;
    const gap = spk ? 8 : 0;
    const bodyMaxW = Math.max(60, maxW - padX * 2 - badgeW - gap);
    const bodyW = Math.min(bodyMaxW, ctx.measureText(body).width);
    const bw = padX * 2 + badgeW + gap + bodyW;
    const bx = this.width * 0.5 - bw * 0.5;
    const by = 68;
    const bh = 28;

    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#3b2a3a';
    ctx.lineWidth = 2.2;
    this.drawRoundRect(ctx, bx, by, bw, bh, 13);
    ctx.fill();
    ctx.stroke();

    if (spk) {
      const spkLower = spk.toLowerCase();
      const badgeColor = spkLower.includes('karthiga')
        ? '#ffb7a1'
        : spkLower.includes('abinesh')
          ? '#a8dcff'
          : spkLower.includes('fenci')
            ? '#ff9ebb'
            : spkLower.includes('lithi')
              ? '#b9f0d0'
              : '#ffe08a';
      ctx.fillStyle = badgeColor;
      this.drawRoundRect(ctx, bx + 4, by + 4, badgeW, bh - 8, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3b2a3a';
      ctx.font = '800 11.5px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spk, bx + 4 + badgeW * 0.5, by + bh * 0.5 + 0.5);
    }

    ctx.fillStyle = '#3b2a3a';
    ctx.font = '700 12.5px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(body, bx + padX + badgeW + gap, by + bh * 0.5 + 0.5, bodyMaxW);
    ctx.restore();
  }
}
