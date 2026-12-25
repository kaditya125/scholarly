import type * as ThreeNS from 'three';

/**
 * Procedural PBR texture generators & printed die-cut sticker assets.
 * Zero external image dependencies — razor-sharp at any DPR.
 */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface LeatherTextureSet {
  bumpMap: ThreeNS.CanvasTexture;
  roughnessMap: ThreeNS.CanvasTexture;
}

/** Fine two-octave Morocco bookbinding pebbled leather bump + roughness maps. */
export function createPebbledLeatherMaps(THREE: typeof ThreeNS, size = 512): LeatherTextureSet {
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;

  const rand = mulberry32(42026);
  const grid = 60; // tight realistic leather pebbles
  const cell = size / grid;
  const pts: { x: number; y: number; r: number }[] = [];
  for (let gy = 0; gy < grid; gy += 1) {
    for (let gx = 0; gx < grid; gx += 1) {
      pts.push({
        x: (gx + 0.16 + rand() * 0.68) * cell,
        y: (gy + 0.16 + rand() * 0.68) * cell,
        r: 0.8 + rand() * 0.28,
      });
    }
  }

  const bumpData = bctx.createImageData(size, size);
  const roughData = rctx.createImageData(size, size);

  for (let y = 0; y < size; y += 1) {
    const gy = Math.floor(y / cell);
    for (let x = 0; x < size; x += 1) {
      const gx = Math.floor(x / cell);
      let d1 = 1e9;
      let d2 = 1e9;
      for (let oy = -1; oy <= 1; oy += 1) {
        const ny = (gy + oy + grid) % grid;
        for (let ox = -1; ox <= 1; ox += 1) {
          const nx = (gx + ox + grid) % grid;
          const p = pts[ny * grid + nx];
          let dx = x - p.x;
          let dy = y - p.y;
          if (dx > size * 0.5) dx -= size;
          if (dx < -size * 0.5) dx += size;
          if (dy > size * 0.5) dy -= size;
          if (dy < -size * 0.5) dy += size;
          const d = Math.hypot(dx, dy) / (cell * p.r);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
      }
      // Smooth rounded pebble dome with delicate valley crease (never cracked giraffe lines)
      const edge = Math.min(1, (d2 - d1) * 3.6);
      const micro = (rand() - 0.5) * 0.06;
      const height = Math.max(0, Math.min(1, 0.2 + Math.sin(edge * Math.PI * 0.5) * 0.72 + micro));
      const bumpByte = Math.round(height * 255);
      // Crown of pebble catches soft satin sheen; valley stays velvety matte
      const roughVal = Math.max(0.42, Math.min(0.94, 0.88 - height * 0.34));
      const roughByte = Math.round(roughVal * 255);

      const idx = (y * size + x) * 4;
      bumpData.data[idx] = bumpByte;
      bumpData.data[idx + 1] = bumpByte;
      bumpData.data[idx + 2] = bumpByte;
      bumpData.data[idx + 3] = 255;

      roughData.data[idx] = roughByte;
      roughData.data[idx + 1] = roughByte;
      roughData.data[idx + 2] = roughByte;
      roughData.data[idx + 3] = 255;
    }
  }

  bctx.putImageData(bumpData, 0, 0);
  rctx.putImageData(roughData, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.4, 3.1);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.4, 3.1);
  roughnessMap.needsUpdate = true;

  return { bumpMap, roughnessMap };
}

/** Soft Gaussian rounded contact shadow texture for 1-panel closed, 2-panel open, or 3-panel gatefold. */
export function createSoftShadowTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  ctx.save();
  ctx.filter = 'blur(30px)';
  ctx.fillStyle = 'rgba(4, 16, 10, 0.78)';
  ctx.beginPath();
  ctx.roundRect(74, 70, 364, 372, 34);
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Physical printed coastal lighthouse postcard tab peeking from top of passport (rounded alpha die-cut). */
export function createPostcardTabTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 176;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 360, 176);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(8, 8, 344, 160, 16);
  ctx.clip();

  // Soft sky gradient
  const sky = ctx.createLinearGradient(0, 8, 0, 140);
  sky.addColorStop(0, '#9fc7e8');
  sky.addColorStop(0.65, '#d6e9f6');
  sky.addColorStop(1, '#f4efe2');
  ctx.fillStyle = sky;
  ctx.fillRect(8, 8, 344, 160);

  // Soft painted clouds
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.beginPath();
  ctx.ellipse(275, 58, 52, 20, 0, 0, Math.PI * 2);
  ctx.ellipse(312, 72, 36, 18, 0, 0, Math.PI * 2);
  ctx.ellipse(225, 84, 32, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm sun circle
  ctx.fillStyle = '#f5d278';
  ctx.beginPath();
  ctx.arc(308, 42, 16, 0, Math.PI * 2);
  ctx.fill();

  // Distant coastal headland & miniature lighthouse silhouette
  ctx.fillStyle = '#537b8e';
  ctx.beginPath();
  ctx.moveTo(8, 168);
  ctx.quadraticCurveTo(160, 118, 352, 152);
  ctx.lineTo(352, 168);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff9f0';
  ctx.fillRect(284, 102, 12, 36);
  ctx.fillStyle = '#cf4d54';
  ctx.fillRect(284, 102, 12, 8);
  ctx.fillRect(282, 96, 16, 6);

  // Crisp inner white printed postcard border
  ctx.strokeStyle = 'rgba(255, 252, 245, 0.94)';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 336, 152);

  // Editorial serif "Greetings from"
  ctx.fillStyle = '#182b52';
  ctx.font = 'italic 400 38px "Instrument Serif", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('Greetings from', 28, 28);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Printed die-cut Sadhya scholar badge sticker peeking from right edge of the cover
 * (white die-cut border, coral + mustard + cobalt layered artwork — transparent exterior).
 */
export function createDieCutStickerTabTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 360;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 240, 360);

  // Thick scalloped white die-cut vinyl silhouette
  ctx.save();
  ctx.shadowColor = 'rgba(5, 16, 12, 0.25)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#fcfaf4';
  ctx.beginPath();
  ctx.roundRect(12, 28, 212, 304, 34);
  ctx.fill();
  ctx.restore();

  // Outer colorful printed sticker emblem (cropped cleanly behind book cover on left)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(24, 40, 188, 280, 24);
  ctx.clip();

  // Mustard & deep-teal botanical poster badge
  ctx.fillStyle = '#ebcb62';
  ctx.fillRect(24, 40, 188, 280);

  // Decorative diagonal waves
  ctx.fillStyle = '#1e356e';
  ctx.beginPath();
  ctx.moveTo(24, 150);
  ctx.quadraticCurveTo(118, 92, 212, 164);
  ctx.lineTo(212, 320);
  ctx.lineTo(24, 320);
  ctx.closePath();
  ctx.fill();

  // Coral sunburst rays on right edge (visible peeking out!)
  ctx.fillStyle = '#ed6b76';
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.arc(150, 96 + i * 28, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Printed cream open book & tiny star detail
  ctx.fillStyle = '#fcfaf4';
  ctx.beginPath();
  ctx.roundRect(110, 188, 82, 58, 8);
  ctx.fill();
  ctx.fillStyle = '#4f9977';
  ctx.beginPath();
  ctx.roundRect(118, 198, 66, 8, 3);
  ctx.roundRect(118, 214, 52, 8, 3);
  ctx.roundRect(118, 230, 60, 6, 3);
  ctx.fill();

  // Printed rim caption on right side
  ctx.save();
  ctx.translate(194, 180);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#181a20';
  ctx.font = '700 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('2026 EDITION · SADHYA', 0, 0);
  ctx.restore();
  ctx.restore();

  // Outer fine crisp sticker cut border
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(14, 30, 208, 300, 32);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Peeking corner of the iconic red "HELLO my name is" badge sticker. */
export function createRedBadgeTabTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 200;
  c.height = 240;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 200, 240);

  // White die-cut backing
  ctx.fillStyle = '#fcfaf4';
  ctx.beginPath();
  ctx.roundRect(8, 12, 182, 216, 22);
  ctx.fill();

  // Coral-red glossy name badge
  ctx.fillStyle = '#df4856';
  ctx.beginPath();
  ctx.roundRect(18, 22, 162, 196, 16);
  ctx.fill();

  // Cream write-in field
  ctx.fillStyle = '#fcfaf4';
  ctx.fillRect(26, 78, 146, 98);

  ctx.fillStyle = '#fcfaf4';
  ctx.font = '400 32px "Anton", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HELLO', 99, 60);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Layered ivory paper-edge striations for realistic book stack thickness. */
export function createPageEdgeTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const rand = mulberry32(9911);
  ctx.fillStyle = '#efe8d8';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < c.width; i += 2) {
    const shade = 208 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 22})`;
    ctx.fillRect(i, 0, 1, c.height);
    if (rand() > 0.68) {
      ctx.fillStyle = 'rgba(116, 102, 82, 0.25)';
      ctx.fillRect(i + 1, 0, 1, c.height);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Full architectural self-healing sage/forest-green cutting mat texture. */
export function createCuttingMatTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
  const W = 2400;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 120, W * 0.5, H * 0.5, W * 0.68);
  bg.addColorStop(0, '#548b6c');
  bg.addColorStop(0.55, '#44775a');
  bg.addColorStop(1, '#2d5740');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const rand = mulberry32(202607);
  ctx.fillStyle = 'rgba(255,255,255,0.018)';
  for (let i = 0; i < 6500; i += 1) {
    ctx.fillRect(rand() * W, rand() * H, 2, 2);
  }
  ctx.fillStyle = 'rgba(10,30,18,0.025)';
  for (let i = 0; i < 4500; i += 1) {
    ctx.fillRect(rand() * W, rand() * H, 2, 2);
  }

  const cols = 22;
  const rows = 11;
  const padX = 116;
  const padY = 104;
  const gw = W - padX * 2;
  const gh = H - padY * 2;
  const stepX = gw / cols;
  const stepY = gh / rows;

  // 45° dashed drafting guidelines
  ctx.save();
  ctx.beginPath();
  ctx.rect(padX, padY, gw, gh);
  ctx.clip();
  ctx.strokeStyle = 'rgba(232, 246, 236, 0.14)';
  ctx.lineWidth = 1.25;
  ctx.setLineDash([7, 9]);
  const span = Math.max(gw, gh);
  ctx.beginPath();
  ctx.moveTo(padX, padY + gh);
  ctx.lineTo(padX + span, padY + gh - span);
  ctx.moveTo(padX + gw, padY + gh);
  ctx.lineTo(padX + gw - span, padY + gh - span);
  ctx.stroke();
  ctx.restore();

  // Half-unit lines
  ctx.strokeStyle = 'rgba(232, 246, 236, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= cols * 2; x += 1) {
    const px = padX + (x * stepX) / 2;
    ctx.moveTo(px, padY);
    ctx.lineTo(px, padY + gh);
  }
  for (let y = 0; y <= rows * 2; y += 1) {
    const py = padY + (y * stepY) / 2;
    ctx.moveTo(padX, py);
    ctx.lineTo(padX + gw, py);
  }
  ctx.stroke();

  // Major lines
  ctx.strokeStyle = 'rgba(236, 248, 240, 0.30)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 0; x <= cols; x += 1) {
    const px = padX + x * stepX;
    ctx.moveTo(px, padY);
    ctx.lineTo(px, padY + gh);
  }
  for (let y = 0; y <= rows; y += 1) {
    const py = padY + y * stepY;
    ctx.moveTo(padX, py);
    ctx.lineTo(padX + gw, py);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(242, 250, 244, 0.56)';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, padY, gw, gh);

  // Center-dot crosshairs
  ctx.fillStyle = 'rgba(240, 250, 242, 0.36)';
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const cx = padX + (x + 0.5) * stepX;
      const cy = padY + (y + 0.5) * stepY;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Millimeter sub-ticks
  ctx.strokeStyle = 'rgba(242, 250, 244, 0.58)';
  for (let x = 0; x < cols * 10; x += 1) {
    const px = padX + (x * stepX) / 10;
    const isMajor = x % 10 === 0;
    const isMid = x % 5 === 0;
    const len = isMajor ? 14 : isMid ? 9 : 5;
    ctx.lineWidth = isMajor ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(px, padY);
    ctx.lineTo(px, padY - len);
    ctx.moveTo(px, padY + gh);
    ctx.lineTo(px, padY + gh + len);
    ctx.stroke();
  }
  for (let y = 0; y < rows * 10; y += 1) {
    const py = padY + (y * stepY) / 10;
    const isMajor = y % 10 === 0;
    const isMid = y % 5 === 0;
    const len = isMajor ? 14 : isMid ? 9 : 5;
    ctx.lineWidth = isMajor ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(padX, py);
    ctx.lineTo(padX - len, py);
    ctx.moveTo(padX + gw, py);
    ctx.lineTo(padX + gw + len, py);
    ctx.stroke();
  }

  // Perimeter ruler numbers
  ctx.fillStyle = 'rgba(242, 250, 244, 0.8)';
  ctx.font = '600 18px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (let x = 1; x <= cols; x += 1) {
    ctx.fillText(String(x), padX + (x - 0.5) * stepX, padY - 19);
  }
  ctx.textBaseline = 'top';
  for (let x = 1; x <= cols; x += 1) {
    ctx.fillText(String(x), padX + (x - 0.5) * stepX, padY + gh + 20);
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  for (let y = 1; y <= rows; y += 1) {
    ctx.fillText(String(y), padX - 22, padY + (y - 0.5) * stepY);
  }
  ctx.textAlign = 'left';
  for (let y = 1; y <= rows; y += 1) {
    ctx.fillText(String(y), padX + gw + 22, padY + (y - 0.5) * stepY);
  }

  // Quiet bottom-left imprint (shifted slightly inward clear of mobile/desktop badge)
  ctx.fillStyle = 'rgba(232, 246, 236, 0.48)';
  ctx.font = '600 15px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SADHYA.APP · 2026 EDITION', padX + 4, padY + gh + 54);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Organic dappled foliage shadow gobo hovering smoothly above BOTH mat and book. */
export function createFoliageShadowTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
  const W = 1280;
  const H = 768;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  ctx.filter = 'blur(20px)';
  ctx.fillStyle = 'rgba(6, 20, 14, 0.44)';

  const drawLeafCluster = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rotDeg: number,
    count: number,
    spread: number,
  ) => {
    for (let i = 0; i < count; i += 1) {
      const ang = (rotDeg + (i - count / 2) * 28) * (Math.PI / 180);
      const lx = cx + Math.cos(ang) * spread * ((i % 2) + 0.5);
      const ly = cy + Math.sin(ang) * spread * 0.65;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * (0.78 + (i % 3) * 0.16), ry * (0.72 + (i % 2) * 0.2), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  drawLeafCluster(82, 92, 96, 42, 32, 5, 62);
  drawLeafCluster(192, 292, 88, 40, -18, 4, 58);
  drawLeafCluster(112, 560, 118, 48, 24, 5, 70);
  drawLeafCluster(310, 680, 86, 36, -30, 3, 55);

  drawLeafCluster(555, 160, 74, 30, 42, 4, 52);
  drawLeafCluster(692, 232, 58, 24, 26, 3, 44);
  drawLeafCluster(495, 535, 68, 28, -24, 3, 46);

  drawLeafCluster(980, 108, 108, 46, -28, 5, 72);
  drawLeafCluster(1165, 250, 96, 42, 18, 5, 66);
  drawLeafCluster(1080, 480, 104, 44, -14, 5, 68);
  drawLeafCluster(1210, 650, 120, 52, 22, 4, 74);

  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
