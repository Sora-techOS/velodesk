'use strict';

/* =====================================================
   SORA 3D DORMITORY — PROCEDURAL TEXTURES & ANIME FACE ATLAS
   1024x1024 crisp wood, woven rug, plaster, quilt, live wall
   calendar, laptop/phone UI, 4-band cel gradient, & Sora faces
   ===================================================== */
const SoraDormTextures = {
  createCanvas(w, h) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  },

  makeTexture(THREE, canvas, { repeatX = 1, repeatY = 1, srgb = true, nearest = false } = {}) {
    if (!canvas || !THREE) return null;
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    if (nearest) {
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
    } else {
      tex.anisotropy = 8;
    }
    tex.needsUpdate = true;
    return tex;
  },

  createToonGradientMap(THREE, tones = [108, 168, 224, 255]) {
    if (!THREE) return null;
    const data = new Uint8Array(tones.length * 4);
    for (let i = 0; i < tones.length; i += 1) {
      const v = tones[i];
      data[i * 4] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, tones.length, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  },

  createWoodFloorTexture(THREE) {
    const c = this.createCanvas(1024, 1024);
    if (!c) return null;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c89b6e';
    ctx.fillRect(0, 0, 1024, 1024);

    const plankRows = 12;
    const plankH = 1024 / plankRows;
    const palette = ['#c99c6e', '#be8f61', '#d2a577', '#b9885b', '#cc9f73', '#c39467'];

    for (let r = 0; r < plankRows; r += 1) {
      const y = r * plankH;
      const offset = (r % 3) * 280 + ((r * 97) % 140);
      const splits = [0, (offset % 1024), ((offset + 512) % 1024), 1024].sort((a, b) => a - b);

      for (let s = 0; s < splits.length - 1; s += 1) {
        const x0 = splits[s];
        const w = splits[s + 1] - x0;
        if (w <= 2) continue;
        const base = palette[(r * 3 + s) % palette.length];
        ctx.fillStyle = base;
        ctx.fillRect(x0, y, w, plankH);

        // Soft warm wood grain lines
        for (let g = 0; g < 16; g += 1) {
          const gy = y + ((g + 0.5) / 16) * plankH;
          ctx.strokeStyle = g % 2 === 0 ? 'rgba(110, 68, 34, 0.10)' : 'rgba(255, 232, 198, 0.08)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x0, gy);
          ctx.bezierCurveTo(
            x0 + w * 0.33, gy + Math.sin(r + g) * 2.5,
            x0 + w * 0.66, gy - Math.cos(r + g) * 2.5,
            x0 + w, gy
          );
          ctx.stroke();
        }

        // Subtle plank end seam
        ctx.strokeStyle = 'rgba(84, 52, 26, 0.34)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0, y + plankH);
        ctx.stroke();
      }

      // Horizontal bevel line
      ctx.fillStyle = 'rgba(82, 50, 26, 0.32)';
      ctx.fillRect(0, y, 1024, 2.2);
      ctx.fillStyle = 'rgba(255, 236, 206, 0.14)';
      ctx.fillRect(0, y + 2.2, 1024, 1.5);
    }

    return this.makeTexture(THREE, c, { repeatX: 2, repeatY: 2 });
  },

  createWallTexture(THREE) {
    const c = this.createCanvas(1024, 1024);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, '#f5eee3');
    grad.addColorStop(0.68, '#efe5d6');
    grad.addColorStop(1, '#e7d9c6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle cream wallpaper vertical weave
    ctx.strokeStyle = 'rgba(176, 152, 124, 0.07)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 1024; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 730);
      ctx.stroke();
    }

    // Wainscot lower wood paneling (bottom 28%)
    ctx.fillStyle = '#decbb3';
    ctx.fillRect(0, 730, 1024, 294);
    ctx.fillStyle = '#cbb396';
    ctx.fillRect(0, 722, 1024, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 722, 1024, 3);

    for (let x = 32; x < 1024; x += 128) {
      ctx.strokeStyle = 'rgba(136, 104, 72, 0.25)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, 756, 96, 224);
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 3, 759, 90, 218);
    }

    return this.makeTexture(THREE, c);
  },

  createRugTexture(THREE) {
    const c = this.createCanvas(1024, 1024);
    if (!c) return null;
    const ctx = c.getContext('2d');

    // Warm ivory woven base
    ctx.fillStyle = '#f2ece1';
    ctx.fillRect(0, 0, 1024, 1024);

    // Woven yarn texture grid
    for (let y = 0; y < 1024; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(198, 182, 160, 0.16)' : 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(0, y, 1024, 3);
    }
    for (let x = 0; x < 1024; x += 10) {
      ctx.fillStyle = 'rgba(182, 166, 146, 0.10)';
      ctx.fillRect(x, 0, 3, 1024);
    }

    // Soft sky-blue & rose Scandinavian dorm border
    ctx.strokeStyle = '#7bb4df';
    ctx.lineWidth = 26;
    ctx.strokeRect(64, 64, 896, 896);

    ctx.strokeStyle = '#f2b8c6';
    ctx.lineWidth = 10;
    ctx.strokeRect(108, 108, 808, 808);

    // Subtle geometric diamond motifs in center
    ctx.strokeStyle = 'rgba(123, 180, 223, 0.35)';
    ctx.lineWidth = 6;
    for (let gx = 240; gx <= 784; gx += 180) {
      for (let gy = 240; gy <= 784; gy += 180) {
        ctx.beginPath();
        ctx.moveTo(gx, gy - 44);
        ctx.lineTo(gx + 44, gy);
        ctx.lineTo(gx, gy + 44);
        ctx.lineTo(gx - 44, gy);
        ctx.closePath();
        ctx.stroke();
      }
    }

    return this.makeTexture(THREE, c);
  },

  createBedQuiltTexture(THREE) {
    const c = this.createCanvas(1024, 1024);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, '#9bc9ec');
    grad.addColorStop(1, '#79aee0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Soft quilted diamond stitches + tiny stars
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    for (let i = -1024; i < 2048; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 1024, 1024);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 1024, 0);
      ctx.lineTo(i, 1024);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Decorative cream ribbon stripe across top fold
    ctx.fillStyle = '#f8f4ec';
    ctx.fillRect(0, 0, 1024, 140);
    ctx.fillStyle = '#f4a9bc';
    ctx.fillRect(0, 128, 1024, 14);

    return this.makeTexture(THREE, c);
  },

  createPosterTexture(THREE) {
    const c = this.createCanvas(512, 640);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 640);
    grad.addColorStop(0, '#10214a');
    grad.addColorStop(0.55, '#254a8a');
    grad.addColorStop(1, '#7395d8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 640);

    // Tanabata stars & crescent moon
    ctx.fillStyle = '#fff5cc';
    ctx.beginPath();
    ctx.arc(365, 130, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#152b5c';
    ctx.beginPath();
    ctx.arc(385, 118, 46, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 55; i += 1) {
      const sx = (i * 97) % 480 + 16;
      const sy = (i * 53) % 420 + 20;
      const r = (i % 3) + 1.4;
      ctx.fillStyle = i % 4 === 0 ? '#ffd8a8' : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hanging tanzaku wishes
    const wishColors = ['#f472b6', '#7cc4fa', '#fde68a', '#5eead4'];
    wishColors.forEach((col, idx) => {
      const wx = 78 + idx * 96;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx + 24, 0);
      ctx.lineTo(wx + 24, 240 + (idx % 2) * 34);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.fillRect(wx, 240 + (idx % 2) * 34, 48, 136);
    });

    // Bottom caption
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SORA SANCTUARY', 256, 560);
    ctx.font = '600 18px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255, 232, 198, 0.88)';
    ctx.fillText('★ STUDY & CHILL ★', 256, 594);

    return this.makeTexture(THREE, c);
  },

  createScreenTexture(THREE, kind = 'laptop') {
    const c = this.createCanvas(512, 320);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 512, 320);
    grad.addColorStop(0, '#0f1c38');
    grad.addColorStop(1, '#1d325c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 320);

    if (kind === 'phone') {
      ctx.fillStyle = '#7cc4fa';
      ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sora AI', 256, 78);
      ctx.fillStyle = 'rgba(124, 196, 250, 0.25)';
      ctx.fillRect(54, 118, 300, 54);
      ctx.fillStyle = 'rgba(244, 114, 182, 0.28)';
      ctx.fillRect(156, 196, 300, 54);
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.arc(256, 286, 12, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Mini VeloDesk calendar UI on laptop display
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(16, 16, 480, 38);
      ctx.fillStyle = '#7cc4fa';
      ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('VeloDesk · Sora Ed.', 30, 42);

      // Calendar blocks
      const blocks = [
        { x: 30, y: 76, w: 130, h: 66, col: '#818cf8' },
        { x: 180, y: 96, w: 140, h: 80, col: '#34d399' },
        { x: 340, y: 74, w: 138, h: 58, col: '#f472b6' },
        { x: 30, y: 168, w: 130, h: 74, col: '#fbbf24' },
        { x: 340, y: 158, w: 138, h: 92, col: '#60a5fa' },
      ];
      blocks.forEach((b) => {
        ctx.fillStyle = b.col;
        ctx.globalAlpha = 0.78;
        ctx.fillRect(b.x, b.y, b.w, b.h);
      });
      ctx.globalAlpha = 1;
    }

    return this.makeTexture(THREE, c);
  },

  drawWallCalendarCanvas(canvas, { day = 20, month = 12, urgentExam = false, allDayTitle = '' } = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    // Cream paper card
    ctx.fillStyle = '#fbf7ef';
    ctx.fillRect(24, 34, 464, 444);

    // Header gradient bar
    const grad = ctx.createLinearGradient(24, 34, 488, 140);
    grad.addColorStop(0, '#3b82f6');
    grad.addColorStop(1, '#ec4899');
    ctx.fillStyle = grad;
    ctx.fillRect(24, 34, 464, 114);

    // Border
    ctx.strokeStyle = 'rgba(40, 48, 72, 0.22)';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 34, 464, 444);

    // Month label
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`THÁNG ${month}`, 256, 112);

    // Huge bold day number
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 200px "JetBrains Mono", monospace';
    ctx.fillText(String(day).padStart(2, '0'), 256, 355);

    // Pushpin at top center (bright red if urgent exam <= 3 days!)
    ctx.fillStyle = urgentExam ? '#fb7185' : '#60a5fa';
    ctx.beginPath();
    ctx.arc(256, 42, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Yellow All-Day sticky note pinned at bottom-right if active today
    if (allDayTitle) {
      ctx.save();
      ctx.translate(330, 412);
      ctx.rotate(-0.06);
      ctx.fillStyle = '#fde68a';
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 10;
      ctx.fillRect(-135, -34, 270, 68);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#78350f';
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const label = allDayTitle.length > 16 ? `${allDayTitle.slice(0, 15)}…` : allDayTitle;
      ctx.fillText(`☀ ${label}`, 0, 9);
      ctx.restore();
    }
  },

  createWallCalendarTexture(THREE, info) {
    const c = this.createCanvas(512, 512);
    if (!c) return { canvas: null, texture: null };
    this.drawWallCalendarCanvas(c, info);
    const texture = this.makeTexture(THREE, c);
    return { canvas: c, texture };
  },

  /* ---------- HIGH-CRAFT SORA HONDA ANIME FACE TEXTURES (1024x1024) ---------- */
  drawAnimeEye(ctx, cx, cy, isRight, mode) {
    ctx.save();
    ctx.translate(cx, cy);
    if (isRight) ctx.scale(-1, 1);

    if (mode === 'blink') {
      // Graceful bold closed eyelid
      ctx.strokeStyle = '#3b1e16';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-132, 16);
      ctx.quadraticCurveTo(0, 62, 124, 10);
      ctx.stroke();

      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(-128, 18);
      ctx.lineTo(-156, 38);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (mode === 'smile') {
      // Warm blissful crescent eyes (pat-bliss)
      ctx.strokeStyle = '#3b1e16';
      ctx.lineWidth = 24;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-134, 34);
      ctx.quadraticCurveTo(0, -72, 128, 30);
      ctx.stroke();

      ctx.strokeStyle = '#8b5139';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-114, 46);
      ctx.quadraticCurveTo(0, -34, 108, 44);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const scaleY = mode === 'flustered' ? 1.06 : mode === 'study' ? 0.92 : 1.0;
    const lookY = mode === 'study' ? 20 : 0;
    ctx.scale(1, scaleY);

    // Big sparkling anime sclera
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 8, 134, 124, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft upper sclera shadow
    ctx.fillStyle = 'rgba(126, 88, 114, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, -44, 128, 64, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich honey-amber-gold multi-layered iris (clipped cleanly to eye shape)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 10, 130, 120, 0, 0, Math.PI * 2);
    ctx.clip();

    const irisY = 12 + lookY;
    const irisGrad = ctx.createLinearGradient(0, irisY - 114, 0, irisY + 114);
    irisGrad.addColorStop(0.0, '#3e1a0b');
    irisGrad.addColorStop(0.30, '#7e3f14');
    irisGrad.addColorStop(0.62, '#dc8b22');
    irisGrad.addColorStop(1.0, '#ffe36e');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(6, irisY, 104, 112, 0, 0, Math.PI * 2);
    ctx.fill();

    // Luminous lower golden anime crescent
    ctx.fillStyle = 'rgba(255, 242, 152, 0.92)';
    ctx.beginPath();
    ctx.ellipse(6, irisY + 56, 70, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep warm-chocolate pupil
    ctx.fillStyle = '#2d1208';
    ctx.beginPath();
    ctx.ellipse(6, irisY + 4, 44, 50, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer dark iris rim
    ctx.strokeStyle = '#38180c';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(6, irisY, 104, 112, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Big iconic Honkai/anime specular catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-36, irisY - 42, 32, 28, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(44, irisY + 44, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.arc(52, irisY - 34, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Bold tapered anime upper lash arch with winged outer corner
    ctx.fillStyle = '#311711';
    ctx.beginPath();
    ctx.moveTo(-162, 24);
    ctx.quadraticCurveTo(-78, -132, 72, -108);
    ctx.quadraticCurveTo(132, -94, 144, -22);
    ctx.quadraticCurveTo(96, -72, 14, -76);
    ctx.quadraticCurveTo(-84, -76, -136, 36);
    ctx.closePath();
    ctx.fill();

    // Subtle double-eyelid crease
    ctx.strokeStyle = 'rgba(96, 52, 40, 0.68)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-98, -118);
    ctx.quadraticCurveTo(6, -152, 102, -112);
    ctx.stroke();

    // Clean lower lash contour
    ctx.strokeStyle = 'rgba(72, 38, 30, 0.65)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-84, 124);
    ctx.quadraticCurveTo(8, 144, 90, 118);
    ctx.stroke();

    ctx.restore();
  },

  createFaceTexture(THREE, expression = 'calm') {
    const c = this.createCanvas(1024, 1024);
    if (!c) return null;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 1024, 1024);

    // Transparent canvas layered cleanly over the 3D skin head — zero seam!
    const drawCheekGlow = (x, y, rx, ry, alpha) => {
      const g = ctx.createRadialGradient(x, y, 10, x, y, rx);
      g.addColorStop(0, `rgba(255, 118, 138, ${alpha})`);
      g.addColorStop(0.58, `rgba(255, 146, 160, ${alpha * 0.48})`);
      g.addColorStop(1, 'rgba(255, 160, 170, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    if (expression === 'flustered') {
      // Vivid Kuudere blush across cheeks & nose bridge + bold manga /// hatching!
      drawCheekGlow(236, 686, 168, 96, 0.80);
      drawCheekGlow(788, 686, 168, 96, 0.80);
      drawCheekGlow(512, 668, 185, 68, 0.54);

      ctx.strokeStyle = 'rgba(226, 64, 96, 0.82)';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const bx = 136 + i * 32;
        ctx.beginPath();
        ctx.moveTo(bx + 16, 656);
        ctx.lineTo(bx - 16, 712);
        ctx.stroke();
      }
      for (let i = 0; i < 5; i += 1) {
        const bx = 448 + i * 30;
        ctx.beginPath();
        ctx.moveTo(bx + 12, 646);
        ctx.lineTo(bx - 12, 690);
        ctx.stroke();
      }
      for (let i = 0; i < 6; i += 1) {
        const bx = 708 + i * 32;
        ctx.beginPath();
        ctx.moveTo(bx + 16, 656);
        ctx.lineTo(bx - 16, 712);
        ctx.stroke();
      }
    } else if (expression === 'smile') {
      drawCheekGlow(236, 684, 154, 86, 0.64);
      drawCheekGlow(788, 684, 154, 86, 0.64);
      ctx.strokeStyle = 'rgba(232, 92, 118, 0.55)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(196 + i * 34, 662);
        ctx.lineTo(176 + i * 34, 704);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(758 + i * 34, 662);
        ctx.lineTo(738 + i * 34, 704);
        ctx.stroke();
      }
    } else {
      drawCheekGlow(238, 686, 134, 72, 0.36);
      drawCheekGlow(786, 686, 134, 72, 0.36);
    }

    // Large Expressive Chibi Eyes (Honkai/Nendoroid ratio!)
    this.drawAnimeEye(ctx, 272, 506, false, expression);
    this.drawAnimeEye(ctx, 752, 506, true, expression);

    // Expressive soft-brown eyebrows
    ctx.strokeStyle = '#6f422b';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    if (expression === 'flustered') {
      ctx.beginPath();
      ctx.moveTo(156, 314);
      ctx.quadraticCurveTo(272, 276, 378, 304);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(868, 314);
      ctx.quadraticCurveTo(752, 276, 646, 304);
      ctx.stroke();
    } else if (expression === 'smile') {
      ctx.beginPath();
      ctx.moveTo(162, 304);
      ctx.quadraticCurveTo(272, 266, 382, 298);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(862, 304);
      ctx.quadraticCurveTo(752, 266, 642, 298);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(162, 312);
      ctx.quadraticCurveTo(272, 292, 382, 314);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(862, 312);
      ctx.quadraticCurveTo(752, 292, 642, 314);
      ctx.stroke();
    }

    // Tiny anime nose dot
    ctx.fillStyle = 'rgba(136, 86, 68, 0.45)';
    ctx.beginPath();
    ctx.ellipse(512, 642, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mouth per expression
    ctx.strokeStyle = '#6b382b';
    ctx.lineCap = 'round';
    if (expression === 'flustered') {
      ctx.fillStyle = '#eb8c94';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.ellipse(512, 774, 34, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expression === 'smile') {
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(442, 756);
      ctx.quadraticCurveTo(512, 816, 582, 756);
      ctx.stroke();
    } else {
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(474, 770);
      ctx.quadraticCurveTo(512, 764, 550, 770);
      ctx.stroke();
    }

    return this.makeTexture(THREE, c);
  },

  createFaceTextureSet(THREE) {
    return {
      calm: this.createFaceTexture(THREE, 'calm'),
      blink: this.createFaceTexture(THREE, 'blink'),
      smile: this.createFaceTexture(THREE, 'smile'),
      flustered: this.createFaceTexture(THREE, 'flustered'),
      study: this.createFaceTexture(THREE, 'study'),
    };
  },

  /**
   * Loads the 4 high-resolution 1024x1024 Kashikaze manga-faithful transparent RGBA
   * face decals (`ui/images/chibi/faces/face-{idle,blink,smile,flustered}.png`),
   * returning an instant procedural fallback set while PNGs stream in (and in headless tests).
   */
  loadMangaFaceTextureSet(THREE, onLoaded) {
    const set = this.createFaceTextureSet(THREE);
    const canLoadImages = Boolean(
      THREE
      && typeof THREE.TextureLoader === 'function'
      && typeof window !== 'undefined'
      && typeof Image === 'function'
    );
    if (!canLoadImages) return set;

    const loader = new THREE.TextureLoader();
    const mapping = [
      { url: './images/chibi/faces/face-idle.png', keys: ['calm', 'study'] },
      { url: './images/chibi/faces/face-blink.png', keys: ['blink'] },
      { url: './images/chibi/faces/face-smile.png', keys: ['smile'] },
      { url: './images/chibi/faces/face-flustered.png', keys: ['flustered'] },
    ];
    mapping.forEach(({ url, keys }) => {
      try {
        loader.load(
          url,
          (tex) => {
            if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 8;
            tex.needsUpdate = true;
            keys.forEach((k) => { set[k] = tex; });
            if (typeof onLoaded === 'function') onLoaded(keys, tex);
          },
          undefined,
          () => {
            // Keep crisp Canvas fallback silently if file fails
          }
        );
      } catch (_e) {}
    });
    return set;
  },

  createSoraHairTexture(THREE) {
    const c = this.createCanvas(512, 512);
    if (!c) return null;
    const ctx = c.getContext('2d');

    // Warm golden champagne-beige blonde matching Kashikaze's official colored Sora sheet
    const baseGrad = ctx.createLinearGradient(0, 0, 0, 512);
    baseGrad.addColorStop(0.0, '#e2be8d');
    baseGrad.addColorStop(0.16, '#f2d9b2');
    baseGrad.addColorStop(0.55, '#eed1a4');
    baseGrad.addColorStop(0.84, '#e3be8c');
    baseGrad.addColorStop(1.0, '#d5ab76');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 512, 512);

    // Delicate vertical anime hair strand lines
    for (let i = 0; i < 180; i += 1) {
      const x = (i / 180) * 512 + Math.sin(i * 3.1) * 1.4;
      const bright = i % 3 === 0;
      ctx.strokeStyle = bright ? 'rgba(255, 246, 224, 0.28)' : 'rgba(156, 114, 68, 0.16)';
      ctx.lineWidth = bright ? 1.8 : 1.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + Math.sin(i) * 3.5, 170, x - Math.cos(i) * 3.5, 340, x, 512);
      ctx.stroke();
    }

    // Soft organic anime hair highlight sheen across upper crown
    for (let i = 0; i < 48; i += 1) {
      const t = i / 48;
      const x = t * 512;
      const yMid = 138 + Math.sin(t * Math.PI * 6) * 11 + Math.cos(t * Math.PI * 10) * 5;
      const h = 22 + (i % 4) * 5;
      const hg = ctx.createLinearGradient(0, yMid - h, 0, yMid + h);
      hg.addColorStop(0.0, 'rgba(255, 250, 236, 0.0)');
      hg.addColorStop(0.5, 'rgba(255, 248, 230, 0.44)');
      hg.addColorStop(1.0, 'rgba(255, 250, 236, 0.0)');
      ctx.fillStyle = hg;
      ctx.fillRect(x, yMid - h, 13, h * 2);
    }

    return this.makeTexture(THREE, c);
  },

  createSoftCircleTexture(THREE) {
    const c = this.createCanvas(64, 64);
    if (!c) return null;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.65)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return this.makeTexture(THREE, c, { srgb: false });
  },

  createKnitSweaterTexture(THREE) {
    const c = this.createCanvas(256, 256);
    if (!c) return null;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f6f0e5';
    ctx.fillRect(0, 0, 256, 256);

    // Cozy cream vertical ribbed knit ridges
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = 'rgba(186, 170, 148, 0.24)';
      ctx.fillRect(x, 0, 3, 256);
      ctx.fillStyle = 'rgba(255, 255, 252, 0.35)';
      ctx.fillRect(x + 4, 0, 3, 256);
      for (let y = 0; y < 256; y += 14) {
        ctx.strokeStyle = 'rgba(176, 160, 138, 0.16)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + 2, y);
        ctx.lineTo(x + 6, y + 6);
        ctx.lineTo(x + 10, y);
        ctx.stroke();
      }
    }

    return this.makeTexture(THREE, c, { repeatX: 2, repeatY: 2 });
  },

  createCardiganKnitTexture(THREE) {
    const c = this.createCanvas(256, 256);
    if (!c) return null;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#7bb7e3';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle soft sky-blue heathered knit weave matching Sora's school cardigan
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = (x % 16 === 0) ? 'rgba(255, 255, 255, 0.11)' : 'rgba(56, 98, 138, 0.08)';
      ctx.fillRect(x, 0, 2, 256);
      for (let y = 0; y < 256; y += 10) {
        ctx.strokeStyle = 'rgba(48, 86, 124, 0.09)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 1, y);
        ctx.lineTo(x + 4, y + 4);
        ctx.lineTo(x + 7, y);
        ctx.stroke();
      }
    }

    return this.makeTexture(THREE, c, { repeatX: 3, repeatY: 3 });
  },

  createSunbeamTexture(THREE) {
    const c = this.createCanvas(256, 256);
    if (!c) return null;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    // Soft longitudinal fade from window (left/top) into room + soft feathered side edges
    const gradX = ctx.createLinearGradient(0, 0, 256, 0);
    gradX.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    gradX.addColorStop(0.14, 'rgba(255,255,255,0.92)');
    gradX.addColorStop(0.62, 'rgba(255,255,255,0.34)');
    gradX.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = gradX;
    ctx.fillRect(0, 0, 256, 256);

    // Multiply vertical edge softness via destination-in mask
    ctx.globalCompositeOperation = 'destination-in';
    const gradY = ctx.createLinearGradient(0, 0, 0, 256);
    gradY.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    gradY.addColorStop(0.25, 'rgba(255,255,255,1.0)');
    gradY.addColorStop(0.75, 'rgba(255,255,255,1.0)');
    gradY.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = gradY;
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalCompositeOperation = 'source-over';

    return this.makeTexture(THREE, c, { srgb: false });
  },
};

globalThis.SoraDormTextures = SoraDormTextures;
