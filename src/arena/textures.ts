import * as THREE from 'three';

function finalizeColorTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeat = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createMapleCourtTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = W;
  rc.height = H;
  const rx = rc.getContext('2d')!;

  // Base hardwood maple planks (staggered realistic strips)
  x.fillStyle = '#cf9c5b';
  x.fillRect(0, 0, W, H);
  rx.fillStyle = '#383838'; // glossy lacquered court (~0.22 roughness)
  rx.fillRect(0, 0, W, H);

  const plankH = 16;
  const plankW = 140;
  let seed = 42;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let row = 0; row < H / plankH; row++) {
    const y = row * plankH;
    const offset = (row % 3) * 48;
    for (let col = -1; col < W / plankW + 1; col++) {
      const px = col * plankW + offset;
      const tone = rnd();
      const r = Math.round(196 + tone * 26);
      const g = Math.round(145 + tone * 24);
      const b = Math.round(86 + tone * 18);
      x.fillStyle = `rgb(${r},${g},${b})`;
      x.fillRect(px, y, plankW - 1, plankH - 1);

      // Subtle wood grain streaks
      x.fillStyle = `rgba(110, 68, 25, ${0.04 + rnd() * 0.05})`;
      x.fillRect(px + 6, y + 4 + Math.floor(rnd() * 6), plankW * (0.4 + rnd() * 0.45), 2);

      // Roughness plank variation
      const rv = Math.round(42 + rnd() * 24);
      rx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rx.fillRect(px, y, plankW - 1, plankH - 1);
    }
    x.fillStyle = 'rgba(95, 58, 22, 0.16)';
    x.fillRect(0, y + plankH - 1, W, 1);
  }

  // Dark slate/navy outer apron border (authentic BAL / Bee Arena court apron)
  const m = 64;
  x.strokeStyle = '#0e1a2b';
  x.lineWidth = m * 2;
  x.strokeRect(0, 0, W, H);

  // Inner boundary court lines
  x.strokeStyle = '#f8fafc';
  x.lineWidth = 7;
  x.strokeRect(m, m, W - 2 * m, H - 2 * m);

  // Half court line
  x.beginPath();
  x.moveTo(W / 2, m);
  x.lineTo(W / 2, H - m);
  x.stroke();

  // Center circle & Bee Arena court emblem
  x.fillStyle = '#0e1a2b';
  x.beginPath();
  x.arc(W / 2, H / 2, 134, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = '#f5b938';
  x.lineWidth = 8;
  x.stroke();

  // Hexagonal Bee Arena crest at center court
  x.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const hx = W / 2 + Math.cos(a) * 86;
    const hy = H / 2 + Math.sin(a) * 86;
    if (i === 0) x.moveTo(hx, hy);
    else x.lineTo(hx, hy);
  }
  x.closePath();
  x.fillStyle = '#182b47';
  x.fill();
  x.strokeStyle = '#f5b938';
  x.lineWidth = 5;
  x.stroke();

  x.fillStyle = '#f5b938';
  x.font = '700 30px Outfit, system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('INTEBE', W / 2, H / 2 - 14);
  x.fillStyle = '#edf2fb';
  x.font = '600 24px Outfit, system-ui, sans-serif';
  x.fillText('P.O', W / 2, H / 2 + 22);

  // Keys, free throw circles, and 3-point arcs on both ends
  const keyW = 395;
  const keyH = 330;
  [1, -1].forEach((side) => {
    const baseX = side > 0 ? m : W - m;
    const keyX = side > 0 ? baseX : baseX - keyW;
    x.fillStyle = 'rgba(20, 68, 108, 0.88)';
    x.fillRect(keyX, H / 2 - keyH / 2, keyW, keyH);
    x.strokeStyle = '#f8fafc';
    x.lineWidth = 6;
    x.strokeRect(keyX, H / 2 - keyH / 2, keyW, keyH);

    // Free throw circle
    const ftX = baseX + side * keyW;
    x.beginPath();
    x.arc(ftX, H / 2, 122, 0, Math.PI * 2);
    x.stroke();

    // Restricted arc & hoop center
    const hoopX = baseX + side * 108;
    x.beginPath();
    x.arc(hoopX, H / 2, 85, side > 0 ? -Math.PI / 2 : Math.PI / 2, side > 0 ? Math.PI / 2 : (Math.PI * 3) / 2);
    x.stroke();

    // 3-point arc + corner lines
    const cornerY = 428;
    x.beginPath();
    x.arc(
      hoopX,
      H / 2,
      455,
      side > 0 ? -1.16 : Math.PI - 1.16,
      side > 0 ? 1.16 : Math.PI + 1.16,
      false
    );
    x.stroke();
    x.beginPath();
    x.moveTo(baseX, H / 2 - cornerY);
    x.lineTo(baseX + side * 204, H / 2 - cornerY);
    x.moveTo(baseX, H / 2 + cornerY);
    x.lineTo(baseX + side * 204, H / 2 + cornerY);
    x.stroke();
  });

  // Apron branding along sidelines
  x.fillStyle = '#f5b938';
  x.font = '700 28px Outfit, system-ui, sans-serif';
  x.textAlign = 'center';
  x.fillText('INTEBE P.O · KIGALI CHAMPIONSHIP COURT', W / 2, H - 30);
  x.save();
  x.translate(W / 2, 30);
  x.rotate(Math.PI);
  x.fillText('INTEBE P.O · KIGALI CHAMPIONSHIP COURT', 0, 0);
  x.restore();

  const map = finalizeColorTex(c, anisotropy);
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = anisotropy;
  roughnessMap.needsUpdate = true;
  return { map, roughnessMap };
}

export function createImigongoTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d')!;

  // Transparent background for double-skin outer aluminum cutouts
  x.clearRect(0, 0, 256, 256);

  // Outer warm bronze/gold aluminum structural frame & zigzags
  x.strokeStyle = '#d4a853';
  x.lineWidth = 14;
  x.beginPath();
  x.moveTo(0, 128);
  x.lineTo(64, 64);
  x.lineTo(128, 128);
  x.lineTo(192, 64);
  x.lineTo(256, 128);
  x.moveTo(0, 256);
  x.lineTo(64, 192);
  x.lineTo(128, 256);
  x.lineTo(192, 192);
  x.lineTo(256, 256);
  x.moveTo(0, 0);
  x.lineTo(64, 64);
  x.lineTo(128, 0);
  x.lineTo(192, 64);
  x.lineTo(256, 0);
  x.stroke();

  // Cream / anodized aluminum inner chevrons
  x.strokeStyle = '#e7dcc5';
  x.lineWidth = 7;
  for (let o = -128; o <= 256; o += 128) {
    x.beginPath();
    x.moveTo(0, o + 64);
    x.lineTo(64, o);
    x.lineTo(128, o + 64);
    x.lineTo(192, o);
    x.lineTo(256, o + 64);
    x.stroke();
  }

  // Solid horizontal structural spandrel bands
  x.fillStyle = '#1b2336';
  x.fillRect(0, 0, 256, 14);
  x.fillRect(0, 120, 256, 16);

  const tex = finalizeColorTex(c, anisotropy, true);
  tex.repeat.set(1, 4.5);
  return tex;
}

export function createConcourseGlassTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d')!;

  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#131d33');
  g.addColorStop(0.32, '#d98a2b');
  g.addColorStop(0.58, '#f5b938');
  g.addColorStop(0.85, '#b86c1c');
  g.addColorStop(1, '#18243d');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);

  // Mullion grid lines for interior glazed curtain wall
  x.strokeStyle = 'rgba(11, 18, 34, 0.72)';
  x.lineWidth = 4;
  for (let i = 0; i < 256; i += 64) {
    x.beginPath();
    x.moveTo(i, 0);
    x.lineTo(i, 256);
    x.stroke();
  }
  for (let j = 0; j < 256; j += 64) {
    x.beginPath();
    x.moveTo(0, j);
    x.lineTo(256, j);
    x.stroke();
  }

  const tex = finalizeColorTex(c, anisotropy, true);
  tex.repeat.set(1, 2);
  return tex;
}

export function createRibbonTexture(anisotropy: number, eventTitle: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const x = c.getContext('2d')!;

  const gr = x.createLinearGradient(0, 0, 2048, 0);
  gr.addColorStop(0, '#0a1222');
  gr.addColorStop(0.25, '#132444');
  gr.addColorStop(0.5, '#0a1222');
  gr.addColorStop(0.75, '#18294d');
  gr.addColorStop(1, '#0a1222');
  x.fillStyle = gr;
  x.fillRect(0, 0, 2048, 128);

  // Subtle gold LED accent bars top & bottom
  x.fillStyle = '#f5b938';
  x.fillRect(0, 8, 2048, 4);
  x.fillRect(0, 116, 2048, 4);

  x.font = '700 48px Outfit, system-ui, sans-serif';
  x.textBaseline = 'middle';
  const items = [
    'INTEBE P.O',
    eventTitle.toUpperCase(),
    'KIGALI',
    'LIVE 3D SEAT VIEW',
  ];
  for (let i = 0; i < 4; i++) {
    const px = 60 + i * 510;
    x.fillStyle = i % 2 === 0 ? '#f5b938' : '#edf2fb';
    x.fillText(items[i], px, 64);
  }

  const tex = finalizeColorTex(c, anisotropy, true);
  tex.repeat.set(4, 1);
  return tex;
}

export function createConcertStageTextures(anisotropy: number): {
  floorMap: THREE.CanvasTexture;
  ledBackdrop: THREE.CanvasTexture;
  imagMap: THREE.CanvasTexture;
} {
  // Floor
  const fc = document.createElement('canvas');
  fc.width = 1024;
  fc.height = 512;
  const fx = fc.getContext('2d')!;
  const fg = fx.createRadialGradient(220, 256, 20, 512, 256, 620);
  fg.addColorStop(0, '#222b4d');
  fg.addColorStop(0.55, '#12182b');
  fg.addColorStop(1, '#080c16');
  fx.fillStyle = fg;
  fx.fillRect(0, 0, 1024, 512);
  fx.strokeStyle = 'rgba(255,255,255,0.06)';
  fx.lineWidth = 2;
  for (let i = 0; i < 1024; i += 32) {
    fx.beginPath();
    fx.moveTo(i, 0);
    fx.lineTo(i, 512);
    fx.stroke();
  }
  for (let j = 0; j < 512; j += 32) {
    fx.beginPath();
    fx.moveTo(0, j);
    fx.lineTo(1024, j);
    fx.stroke();
  }

  // Main LED Wall
  const lc = document.createElement('canvas');
  lc.width = 1024;
  lc.height = 512;
  const lx = lc.getContext('2d')!;
  const lg = lx.createLinearGradient(0, 0, 1024, 512);
  lg.addColorStop(0, '#130b2e');
  lg.addColorStop(0.45, '#5928b5');
  lg.addColorStop(0.75, '#e85d4a');
  lg.addColorStop(1, '#f5b938');
  lx.fillStyle = lg;
  lx.fillRect(0, 0, 1024, 512);

  // Geometric light bars
  lx.strokeStyle = 'rgba(255,255,255,0.22)';
  lx.lineWidth = 3;
  for (let k = 0; k < 12; k++) {
    lx.beginPath();
    lx.arc(512, 256, 60 + k * 42, 0, Math.PI * 2);
    lx.stroke();
  }

  lx.fillStyle = '#ffffff';
  lx.font = '700 100px Outfit, system-ui, sans-serif';
  lx.textAlign = 'center';
  lx.textBaseline = 'middle';
  lx.fillText('INTEBE P.O LIVE', 512, 238);
  lx.fillStyle = '#fde68a';
  lx.font = '600 34px Outfit, system-ui, sans-serif';
  lx.fillText('KIGALI WORLD TOUR · 2027', 512, 330);

  // Side IMAG screens
  const ic = document.createElement('canvas');
  ic.width = 512;
  ic.height = 512;
  const ix = ic.getContext('2d')!;
  const ig = ix.createLinearGradient(0, 0, 512, 512);
  ig.addColorStop(0, '#0f172a');
  ig.addColorStop(1, '#3b1d72');
  ix.fillStyle = ig;
  ix.fillRect(0, 0, 512, 512);
  ix.fillStyle = 'rgba(245, 185, 56, 0.25)';
  ix.beginPath();
  ix.arc(256, 210, 95, 0, Math.PI * 2);
  ix.fill();
  ix.fillStyle = '#f8fafc';
  ix.font = '700 42px Outfit, system-ui, sans-serif';
  ix.textAlign = 'center';
  ix.fillText('LIVE CAM', 256, 420);

  return {
    floorMap: finalizeColorTex(fc, anisotropy),
    ledBackdrop: finalizeColorTex(lc, anisotropy),
    imagMap: finalizeColorTex(ic, anisotropy),
  };
}

export function createSpriteLabel(
  text: string,
  opts: {
    bg?: string;
    border?: string;
    color?: string;
    size?: number;
    w?: number;
    wide?: boolean;
  } = {}
): THREE.Sprite {
  const W = opts.wide ? 640 : 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;

  if (opts.bg) {
    x.fillStyle = opts.bg;
    const r = 22;
    x.beginPath();
    x.moveTo(r, 8);
    x.arcTo(W - 8, 8, W - 8, H - 8, r);
    x.arcTo(W - 8, H - 8, 8, H - 8, r);
    x.arcTo(8, H - 8, 8, 8, r);
    x.arcTo(8, 8, W - 8, 8, r);
    x.closePath();
    x.fill();
    if (opts.border) {
      x.strokeStyle = opts.border;
      x.lineWidth = 4;
      x.stroke();
    }
  }

  x.fillStyle = opts.color ?? '#ffffff';
  x.font = `700 ${opts.size ?? 58}px Outfit, system-ui, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, W / 2, H / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
    })
  );
  const w = opts.w ?? 6;
  sprite.scale.set(w, (w * H) / W, 1);
  return sprite;
}
