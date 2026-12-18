/**
 * Motor de filtros navideños en tiempo real con detección facial (MediaPipe Face Landmarker)
 * + marcos festivos, nieve animada, filtros de color y modo manual de respaldo.
 */

export const FACE_FILTERS = [
  { id: 'santa', name: 'Papá Noel', emoji: '🎅', desc: 'Gorro, barba y mejillas' },
  { id: 'reindeer', name: 'Reno Rodolfo', emoji: '🦌', desc: 'Cuernos, orejas y nariz roja' },
  { id: 'elf', name: 'Elfo Travieso', emoji: '🧝', desc: 'Gorro cascabel y orejas elfo' },
  { id: 'glasses', name: 'Gafas VIP', emoji: '🕶️', desc: 'Gafas navideñas y acebo' },
  { id: 'snowman', name: 'Muñeco Nieve', emoji: '⛄', desc: 'Chistera y nariz zanahoria' },
  { id: 'star', name: 'Estrella Cole', emoji: '👑', desc: 'Corona dorada con destellos' },
  { id: 'none', name: 'Sin filtro', emoji: '✨', desc: 'Solo cámara y marco' }
];

export const PHOTO_FRAMES = [
  { id: 'postal', name: 'Postal Roja', emoji: '🎄' },
  { id: 'luces', name: 'Guirnalda', emoji: '💡' },
  { id: 'polaroid', name: 'Polaroid', emoji: '📸' },
  { id: 'dorado', name: 'Gala Oro', emoji: '⭐' },
  { id: 'none', name: 'Sin marco', emoji: '⬜' }
];

export const COLOR_MOODS = [
  { id: 'normal', name: 'Normal', css: 'none' },
  { id: 'warm', name: 'Chimenea', css: 'contrast(1.06) saturate(1.18) sepia(0.14)' },
  { id: 'frost', name: 'Polar', css: 'contrast(1.08) saturate(0.95) hue-rotate(-8deg) brightness(1.04)' },
  { id: 'vintage', name: 'Vintage', css: 'contrast(1.1) sepia(0.28) saturate(0.9)' }
];

const MP_VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const MP_WASM_DIR = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MP_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export class ChristmasFilterEngine {
  constructor() {
    this.videoLandmarker = null;
    this.imageLandmarker = null;
    this.status = 'idle'; // idle | loading | ready | fallback
    this.statusMessage = 'Preparando detector facial...';
    this.onStatusChange = null;

    this.smoothedFaces = [];
    this.snowflakes = Array.from({ length: 46 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 2 + Math.random() * 4.5,
      vy: 0.0012 + Math.random() * 0.0024,
      vx: (Math.random() - 0.5) * 0.0008,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.45 + Math.random() * 0.5
    }));
  }

  setStatus(status, message) {
    this.status = status;
    this.statusMessage = message;
    if (this.onStatusChange) this.onStatusChange(status, message);
  }

  async init(runningMode = 'VIDEO') {
    if (runningMode === 'VIDEO' && this.videoLandmarker) {
      this.setStatus('ready', 'IA facial activa ✨');
      return true;
    }
    if (runningMode === 'IMAGE' && this.imageLandmarker) {
      return true;
    }

    this.setStatus('loading', 'Cargando detección facial...');
    try {
      const visionMod = await import(/* @vite-ignore */ MP_VISION_URL);
      const { FilesetResolver, FaceLandmarker } = visionMod;
      const fileset = await FilesetResolver.forVisionTasks(MP_WASM_DIR);

      const createLandmarker = async (delegate) =>
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MP_MODEL_URL,
            delegate
          },
          runningMode,
          numFaces: 4,
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45
        });

      let instance;
      try {
        instance = await createLandmarker('GPU');
      } catch {
        instance = await createLandmarker('CPU');
      }

      if (runningMode === 'VIDEO') {
        this.videoLandmarker = instance;
      } else {
        this.imageLandmarker = instance;
      }

      this.setStatus('ready', 'IA facial activa ✨');
      return true;
    } catch (err) {
      console.warn('MediaPipe no disponible, usando modo manual:', err);
      this.setStatus('fallback', 'Modo manual (sin IA facial)');
      return false;
    }
  }

  /**
   * Extrae geometría de caras desde landmarks normalizados [0..1]
   */
  extractFacesFromLandmarks(faceLandmarksList, width, height, mirrored) {
    const mapPt = (pt) => ({
      x: (mirrored ? 1 - pt.x : pt.x) * width,
      y: pt.y * height
    });

    const rawFaces = (faceLandmarksList || []).map((lm) => {
      // Si está espejado, el ojo izquierdo en pantalla es el #263 y el derecho el #33
      const pLeftEye = mapPt(mirrored ? lm[263] : lm[33]);
      const pRightEye = mapPt(mirrored ? lm[33] : lm[263]);
      const pLeftEyeIn = mapPt(mirrored ? lm[362] : lm[133]);
      const pRightEyeIn = mapPt(mirrored ? lm[133] : lm[362]);
      const pForehead = mapPt(lm[10]);
      const pChin = mapPt(lm[152]);
      const pNose = mapPt(lm[1]);
      const pLeftCheek = mapPt(mirrored ? lm[454] : lm[234]);
      const pRightCheek = mapPt(mirrored ? lm[234] : lm[454]);
      const pMouth = mapPt(lm[13]);

      const eyeMid = {
        x: (pLeftEye.x + pRightEye.x) / 2,
        y: (pLeftEye.y + pRightEye.y) / 2
      };
      const iod = Math.hypot(pRightEye.x - pLeftEye.x, pRightEye.y - pLeftEye.y);
      const faceHeight = Math.hypot(pChin.x - pForehead.x, pChin.y - pForehead.y);
      const angle = Math.atan2(pRightEye.y - pLeftEye.y, pRightEye.x - pLeftEye.x);

      return {
        eyeMid,
        leftEye: pLeftEye,
        rightEye: pRightEye,
        leftEyeIn: pLeftEyeIn,
        rightEyeIn: pRightEyeIn,
        forehead: pForehead,
        chin: pChin,
        nose: pNose,
        leftCheek: pLeftCheek,
        rightCheek: pRightCheek,
        mouth: pMouth,
        iod: Math.max(iod, 24),
        faceHeight: Math.max(faceHeight, 40),
        angle
      };
    });

    // Suavizado exponencial simple cuando el número de caras coincide
    if (rawFaces.length === this.smoothedFaces.length && rawFaces.length > 0) {
      const a = 0.55;
      const lerp = (p1, p2) => ({ x: p1.x + (p2.x - p1.x) * a, y: p1.y + (p2.y - p1.y) * a });
      this.smoothedFaces = rawFaces.map((f, i) => {
        const prev = this.smoothedFaces[i];
        return {
          eyeMid: lerp(prev.eyeMid, f.eyeMid),
          leftEye: lerp(prev.leftEye, f.leftEye),
          rightEye: lerp(prev.rightEye, f.rightEye),
          leftEyeIn: lerp(prev.leftEyeIn, f.leftEyeIn),
          rightEyeIn: lerp(prev.rightEyeIn, f.rightEyeIn),
          forehead: lerp(prev.forehead, f.forehead),
          chin: lerp(prev.chin, f.chin),
          nose: lerp(prev.nose, f.nose),
          leftCheek: lerp(prev.leftCheek, f.leftCheek),
          rightCheek: lerp(prev.rightCheek, f.rightCheek),
          mouth: lerp(prev.mouth, f.mouth),
          iod: prev.iod + (f.iod - prev.iod) * a,
          faceHeight: prev.faceHeight + (f.faceHeight - prev.faceHeight) * a,
          angle: prev.angle + (f.angle - prev.angle) * a
        };
      });
    } else {
      this.smoothedFaces = rawFaces;
    }

    return this.smoothedFaces;
  }

  detectVideo(video, width, height, mirrored, timestampMs) {
    if (!this.videoLandmarker || video.readyState < 2) return [];
    try {
      const result = this.videoLandmarker.detectForVideo(video, timestampMs);
      return this.extractFacesFromLandmarks(result.faceLandmarks, width, height, mirrored);
    } catch {
      return [];
    }
  }

  async detectStaticImage(img, width, height) {
    const ok = await this.init('IMAGE');
    if (!ok || !this.imageLandmarker) return [];
    try {
      this.smoothedFaces = [];
      const result = this.imageLandmarker.detect(img);
      return this.extractFacesFromLandmarks(result.faceLandmarks, width, height, false);
    } catch {
      return [];
    }
  }

  /**
   * Crea una "cara virtual" para modo manual (arrastrable) cuando no hay IA o no se detecta cara.
   */
  makeManualFace(width, height, manual = { x: 0.5, y: 0.48, scale: 1.0 }) {
    const cx = width * manual.x;
    const cy = height * manual.y;
    const iod = Math.min(width, height) * 0.24 * manual.scale;
    const fh = iod * 2.05;
    return {
      eyeMid: { x: cx, y: cy - fh * 0.08 },
      leftEye: { x: cx - iod * 0.5, y: cy - fh * 0.08 },
      rightEye: { x: cx + iod * 0.5, y: cy - fh * 0.08 },
      leftEyeIn: { x: cx - iod * 0.18, y: cy - fh * 0.08 },
      rightEyeIn: { x: cx + iod * 0.18, y: cy - fh * 0.08 },
      forehead: { x: cx, y: cy - fh * 0.48 },
      chin: { x: cx, y: cy + fh * 0.52 },
      nose: { x: cx, y: cy + fh * 0.1 },
      leftCheek: { x: cx - iod * 0.88, y: cy + fh * 0.05 },
      rightCheek: { x: cx + iod * 0.88, y: cy + fh * 0.05 },
      mouth: { x: cx, y: cy + fh * 0.28 },
      iod,
      faceHeight: fh,
      angle: 0
    };
  }

  /**
   * Renderiza un frame completo (vídeo o imagen + filtro de color + filtros faciales + nieve + marco)
   */
  renderFrame(ctx, source, opts) {
    const {
      width,
      height,
      mirrored = true,
      faces = [],
      faceFilter = 'santa',
      frameId = 'postal',
      snowEnabled = true,
      colorMood = 'normal',
      schoolName = 'CEIP La Paz',
      eventTitle = 'Comida de Navidad',
      timeMs = performance.now(),
      manualMode = false,
      manualPos = { x: 0.5, y: 0.48, scale: 1.0 }
    } = opts;

    ctx.save();
    // 1. Dibujar fuente (vídeo o imagen) centrada en modo cover con filtro de color
    const moodObj = COLOR_MOODS.find((m) => m.id === colorMood) || COLOR_MOODS[0];
    ctx.filter = moodObj.css;

    const srcW = source.videoWidth || source.naturalWidth || source.width || width;
    const srcH = source.videoHeight || source.naturalHeight || source.height || height;
    const srcRatio = srcW / srcH;
    const dstRatio = width / height;
    let sx = 0, sy = 0, sw = srcW, sh = srcH;
    if (srcRatio > dstRatio) {
      sw = srcH * dstRatio;
      sx = (srcW - sw) / 2;
    } else {
      sh = srcW / dstRatio;
      sy = (srcH - sh) / 2;
    }

    if (mirrored) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, width, height);
    ctx.restore();

    // Nota: ajustamos coordenadas de landmarks si hubo recorte cover
    let drawFaces = faces;
    if (faces.length > 0 && Math.abs(srcRatio - dstRatio) > 0.01) {
      drawFaces = faces.map((f) => this.remapFaceForCover(f, width, height, srcW, srcH, sx, sy, sw, sh, mirrored));
    }

    if (drawFaces.length === 0 && manualMode && faceFilter !== 'none') {
      drawFaces = [this.makeManualFace(width, height, manualPos)];
    }

    // 2. Filtros faciales AR para cada cara detectada
    if (faceFilter !== 'none') {
      for (const face of drawFaces) {
        this.drawFaceFilter(ctx, face, faceFilter, timeMs);
      }
    }

    // 3. Nieve cayendo
    if (snowEnabled) {
      this.drawSnow(ctx, width, height, timeMs);
    }

    // 4. Marco navideño
    if (frameId !== 'none') {
      this.drawFrame(ctx, width, height, frameId, schoolName, eventTitle, timeMs);
    }
  }

  remapFaceForCover(face, cw, ch, srcW, srcH, sx, sy, sw, sh, mirrored) {
    const remapPt = (pt) => {
      // Deshacer mapeo directo [0..cw] -> [0..srcW] y proyectar al rectángulo recortado
      const normX = mirrored ? 1 - pt.x / cw : pt.x / cw;
      const normY = pt.y / ch;
      const px = normX * srcW;
      const py = normY * srcH;
      const outNormX = (px - sx) / sw;
      const outNormY = (py - sy) / sh;
      return {
        x: (mirrored ? 1 - outNormX : outNormX) * cw,
        y: outNormY * ch
      };
    };

    const leftEye = remapPt(face.leftEye);
    const rightEye = remapPt(face.rightEye);
    const forehead = remapPt(face.forehead);
    const chin = remapPt(face.chin);
    return {
      eyeMid: remapPt(face.eyeMid),
      leftEye,
      rightEye,
      leftEyeIn: remapPt(face.leftEyeIn),
      rightEyeIn: remapPt(face.rightEyeIn),
      forehead,
      chin,
      nose: remapPt(face.nose),
      leftCheek: remapPt(face.leftCheek),
      rightCheek: remapPt(face.rightCheek),
      mouth: remapPt(face.mouth),
      iod: Math.max(24, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y)),
      faceHeight: Math.max(40, Math.hypot(chin.x - forehead.x, chin.y - forehead.y)),
      angle: Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x)
    };
  }

  drawFaceFilter(ctx, face, filterId, timeMs) {
    const s = face.iod; // Unidad de escala proporcional a la distancia entre ojos
    const sway = Math.sin(timeMs * 0.004) * 0.08;

    switch (filterId) {
      case 'santa':
        this.drawRosyCheeks(ctx, face, s, 'rgba(239, 68, 68, 0.28)');
        this.drawSantaBeard(ctx, face, s);
        this.drawSantaHat(ctx, face, s, sway);
        break;
      case 'reindeer':
        this.drawReindeerAntlers(ctx, face, s, timeMs);
        this.drawRudolphNose(ctx, face, s, timeMs);
        break;
      case 'elf':
        this.drawElfEars(ctx, face, s);
        this.drawRosyCheeks(ctx, face, s, 'rgba(244, 114, 182, 0.28)');
        this.drawElfHat(ctx, face, s, sway);
        break;
      case 'glasses':
        this.drawHolidayGlasses(ctx, face, s, timeMs);
        this.drawHollyCrown(ctx, face, s);
        break;
      case 'snowman':
        this.drawRosyCheeks(ctx, face, s, 'rgba(251, 113, 133, 0.30)');
        this.drawSnowmanHat(ctx, face, s);
        this.drawCarrotNose(ctx, face, s);
        break;
      case 'star':
        this.drawGoldenCrown(ctx, face, s, timeMs);
        this.drawSparkleCheeks(ctx, face, s, timeMs);
        break;
    }
  }

  drawRosyCheeks(ctx, face, s, color) {
    ctx.save();
    const r = s * 0.28;
    const lx = (face.leftEye.x + face.leftCheek.x + face.nose.x) / 3;
    const ly = face.nose.y + s * 0.04;
    const rx = (face.rightEye.x + face.rightCheek.x + face.nose.x) / 3;
    const ry = face.nose.y + s * 0.04;

    for (const [cx, cy] of [[lx, ly], [rx, ry]]) {
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawSantaHat(ctx, face, s, sway) {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y);
    ctx.rotate(face.angle);

    const w = s * 2.25;
    const h = s * 1.9;

    // Gorro rojo con degradado de terciopelo
    const grad = ctx.createLinearGradient(-w * 0.4, -h, w * 0.5, 0);
    grad.addColorStop(0, '#E11D48');
    grad.addColorStop(0.55, '#BE123C');
    grad.addColorStop(1, '#881337');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-w * 0.52, s * 0.1);
    ctx.bezierCurveTo(-w * 0.35, -h * 0.95, w * 0.28, -h * 1.05, w * 0.62 + sway * s, -h * 0.32);
    ctx.quadraticCurveTo(w * 0.52, -h * 0.15, w * 0.45, -h * 0.28);
    ctx.quadraticCurveTo(w * 0.36, -h * 0.55, w * 0.52, s * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(136,19,55,0.4)';
    ctx.lineWidth = Math.max(2, s * 0.03);
    ctx.stroke();

    // Ribete blanco mullido (nubes superpuestas)
    ctx.fillStyle = '#FFFDF9';
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = s * 0.12;
    const puffs = 7;
    for (let i = 0; i < puffs; i++) {
      const t = i / (puffs - 1);
      const px = -w * 0.52 + t * w * 1.04;
      const py = s * 0.08 + Math.sin(t * Math.PI) * (-s * 0.12);
      const pr = s * (0.24 + (i % 2) * 0.04);
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pompón en la punta
    const pomX = w * 0.65 + sway * s;
    const pomY = -h * 0.26;
    ctx.beginPath();
    ctx.arc(pomX, pomY, s * 0.26, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();
  }

  drawSantaBeard(ctx, face, s) {
    ctx.save();
    ctx.translate(face.mouth.x, face.mouth.y);
    ctx.rotate(face.angle);

    ctx.fillStyle = 'rgba(255, 253, 249, 0.94)';
    ctx.shadowColor = 'rgba(0,0,0,0.16)';
    ctx.shadowBlur = s * 0.12;

    // Barba esponjosa debajo de la boca
    const blobs = [
      [-0.68, 0.08, 0.32],
      [-0.48, 0.38, 0.36],
      [-0.18, 0.58, 0.38],
      [0.18, 0.58, 0.38],
      [0.48, 0.38, 0.36],
      [0.68, 0.08, 0.32],
      [0, 0.72, 0.38]
    ];
    for (const [bx, by, br] of blobs) {
      ctx.beginPath();
      ctx.arc(bx * s, by * s, br * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bigote rizado sobre el labio superior
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.12);
    ctx.bezierCurveTo(-s * 0.25, -s * 0.34, -s * 0.72, -s * 0.18, -s * 0.82, -s * 0.02);
    ctx.bezierCurveTo(-s * 0.6, s * 0.14, -s * 0.22, s * 0.06, 0, -s * 0.02);
    ctx.bezierCurveTo(s * 0.22, s * 0.06, s * 0.6, s * 0.14, s * 0.82, -s * 0.02);
    ctx.bezierCurveTo(s * 0.72, -s * 0.18, s * 0.25, -s * 0.34, 0, -s * 0.12);
    ctx.fill();
    ctx.restore();
  }

  drawReindeerAntlers(ctx, face, s, timeMs) {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y);
    ctx.rotate(face.angle);

    // Orejas de reno
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * s * 0.95, s * 0.18);
      ctx.rotate(dir * 0.45);
      ctx.fillStyle = '#854D27';
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.36, s * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F5CBA7';
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.22, s * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Cuernos ramificados
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const drawSide = (dir) => {
      ctx.strokeStyle = '#6B3A1E';
      ctx.lineWidth = s * 0.16;
      ctx.beginPath();
      ctx.moveTo(dir * s * 0.45, -s * 0.05);
      ctx.quadraticCurveTo(dir * s * 0.85, -s * 0.65, dir * s * 1.15, -s * 1.35);
      ctx.stroke();

      // Ramas
      ctx.lineWidth = s * 0.12;
      ctx.beginPath();
      ctx.moveTo(dir * s * 0.76, -s * 0.55);
      ctx.lineTo(dir * s * 0.45, -s * 1.02);
      ctx.moveTo(dir * s * 0.92, -s * 0.88);
      ctx.lineTo(dir * s * 1.38, -s * 1.05);
      ctx.moveTo(dir * s * 1.04, -s * 1.12);
      ctx.lineTo(dir * s * 0.78, -s * 1.48);
      ctx.stroke();

      // Lucecitas de colores en las puntas
      const blink = Math.sin(timeMs * 0.006 + dir) > 0;
      const bulbs = [
        [dir * s * 0.45, -s * 1.04, blink ? '#FACC15' : '#EF4444'],
        [dir * s * 1.38, -s * 1.06, blink ? '#22C55E' : '#38BDF8'],
        [dir * s * 1.15, -s * 1.38, blink ? '#EF4444' : '#FACC15']
      ];
      for (const [bx, by, col] of bulbs) {
        ctx.save();
        ctx.shadowColor = col;
        ctx.shadowBlur = s * 0.25;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(bx, by, s * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };
    drawSide(-1);
    drawSide(1);
    ctx.restore();
  }

  drawRudolphNose(ctx, face, s, timeMs) {
    ctx.save();
    const pulse = 1 + Math.sin(timeMs * 0.008) * 0.08;
    const r = s * 0.23 * pulse;
    const { x, y } = face.nose;

    // Halo rojo brillante
    const halo = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.1);
    halo.addColorStop(0, 'rgba(239, 68, 68, 0.75)');
    halo.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Nariz brillante
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, '#FCA5A5');
    g.addColorStop(0.35, '#EF4444');
    g.addColorStop(1, '#991B1B');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Brillo blanco especular
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.3, r * 0.26, r * 0.15, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawElfEars(ctx, face, s) {
    ctx.save();
    for (const [pt, dir] of [[face.leftCheek, -1], [face.rightCheek, 1]]) {
      ctx.save();
      ctx.translate(pt.x, pt.y - s * 0.15);
      ctx.rotate(face.angle + dir * -0.2);
      ctx.fillStyle = '#F5CBA7';
      ctx.strokeStyle = '#D49A74';
      ctx.lineWidth = Math.max(1.5, s * 0.025);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.18);
      ctx.quadraticCurveTo(dir * s * 0.55, -s * 0.45, dir * s * 0.65, -s * 0.35);
      ctx.quadraticCurveTo(dir * s * 0.42, s * 0.18, 0, s * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  drawElfHat(ctx, face, s, sway) {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y);
    ctx.rotate(face.angle);

    const w = s * 2.15;
    const h = s * 1.85;

    // Gorro verde puntiagudo
    const grad = ctx.createLinearGradient(0, -h, 0, 0);
    grad.addColorStop(0, '#10B981');
    grad.addColorStop(1, '#047857');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, s * 0.12);
    ctx.quadraticCurveTo(-w * 0.2, -h * 0.9, w * 0.35 + sway * s, -h * 0.95);
    ctx.quadraticCurveTo(w * 0.18, -h * 0.35, w * 0.5, s * 0.12);
    ctx.closePath();
    ctx.fill();

    // Ribete rojo en zigzag
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.moveTo(-w * 0.54, s * 0.12);
    const teeth = 6;
    for (let i = 0; i <= teeth; i++) {
      const tx = -w * 0.54 + (i / teeth) * w * 1.08;
      const ty = i % 2 === 0 ? s * 0.22 : -s * 0.15;
      ctx.lineTo(tx, ty);
    }
    ctx.lineTo(w * 0.54, -s * 0.22);
    ctx.lineTo(-w * 0.54, -s * 0.22);
    ctx.closePath();
    ctx.fill();

    // Cascabel dorado en la punta
    const bx = w * 0.36 + sway * s;
    const by = -h * 0.95;
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = Math.max(2, s * 0.03);
    ctx.beginPath();
    ctx.arc(bx, by, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.arc(bx, by + s * 0.05, s * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawHolidayGlasses(ctx, face, s, timeMs) {
    ctx.save();
    ctx.translate(face.eyeMid.x, face.eyeMid.y);
    ctx.rotate(face.angle);

    const lensW = s * 0.68;
    const lensH = s * 0.44;
    const gap = s * 0.14;

    // Montura dorada + roja festiva
    ctx.lineWidth = s * 0.09;
    ctx.strokeStyle = '#E11D48';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';

    const drawLens = (cx) => {
      ctx.beginPath();
      ctx.roundRect(cx - lensW / 2, -lensH / 2, lensW, lensH, lensH * 0.38);
      ctx.fill();
      ctx.stroke();

      // Reflejo diagonal brillante
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      const shift = Math.sin(timeMs * 0.003) * s * 0.08;
      ctx.beginPath();
      ctx.moveTo(cx - lensW * 0.35 + shift, -lensH);
      ctx.lineTo(cx - lensW * 0.05 + shift, -lensH);
      ctx.lineTo(cx - lensW * 0.35 + shift, lensH);
      ctx.lineTo(cx - lensW * 0.65 + shift, lensH);
      ctx.closePath();
      ctx.fill();

      // Estrellita dorada dentro de cada cristal
      ctx.fillStyle = '#FDE047';
      ctx.font = `${Math.round(s * 0.2)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('❄️', cx + lensW * 0.2, 0);
      ctx.restore();
    };

    drawLens(-gap - lensW / 2);
    drawLens(gap + lensW / 2);

    // Puente dorado
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.moveTo(-gap, -s * 0.02);
    ctx.quadraticCurveTo(0, -s * 0.14, gap, -s * 0.02);
    ctx.stroke();
    ctx.restore();
  }

  drawHollyCrown(ctx, face, s) {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y - s * 0.12);
    ctx.rotate(face.angle);

    // Hojas de acebo verdes
    const drawLeaf = (angle, len) => {
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = '#15803D';
      ctx.strokeStyle = '#052E16';
      ctx.lineWidth = Math.max(1.5, s * 0.02);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.45, -len * 0.38, len, 0);
      ctx.quadraticCurveTo(len * 0.45, len * 0.38, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawLeaf(-2.6, s * 0.72);
    drawLeaf(-2.1, s * 0.56);
    drawLeaf(-0.5, s * 0.72);
    drawLeaf(-1.0, s * 0.56);

    // Bayas rojas
    for (const [bx, by] of [[0, -s * 0.06], [-s * 0.13, s * 0.05], [s * 0.13, s * 0.05]]) {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(bx, by, s * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(bx - s * 0.03, by - s * 0.03, s * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawSnowmanHat(ctx, face, s) {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y);
    ctx.rotate(face.angle);

    // Ala del sombrero
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 1.18, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Copa del sombrero
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(-s * 0.72, -s * 1.28, s * 1.44, s * 1.28, s * 0.1);
    ctx.fill();

    // Cinta roja navideña
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(-s * 0.72, -s * 0.34, s * 1.44, s * 0.24);

    // Hebilla dorada
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = s * 0.06;
    ctx.strokeRect(-s * 0.16, -s * 0.34, s * 0.32, s * 0.24);
    ctx.restore();
  }

  drawCarrotNose(ctx, face, s) {
    ctx.save();
    ctx.translate(face.nose.x, face.nose.y);
    ctx.rotate(face.angle + 0.12);

    const grad = ctx.createLinearGradient(0, -s * 0.15, s * 0.85, s * 0.1);
    grad.addColorStop(0, '#FB923C');
    grad.addColorStop(1, '#C2410C');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.08, -s * 0.16);
    ctx.quadraticCurveTo(s * 0.45, -s * 0.1, s * 0.85, s * 0.02);
    ctx.quadraticCurveTo(s * 0.45, s * 0.14, -s * 0.08, s * 0.16);
    ctx.arc(-s * 0.08, 0, s * 0.16, Math.PI / 2, -Math.PI / 2);
    ctx.closePath();
    ctx.fill();

    // Rayitas de zanahoria
    ctx.strokeStyle = 'rgba(124, 45, 18, 0.45)';
    ctx.lineWidth = Math.max(1.5, s * 0.025);
    for (const xPos of [0.16, 0.36, 0.56]) {
      ctx.beginPath();
      ctx.moveTo(s * xPos, -s * 0.08);
      ctx.lineTo(s * xPos, s * 0.06);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawGoldenCrown(ctx, face, s, timeMs) {
    ctx.save();
    ctx.translate(face.forehead.x, face.forehead.y - s * 0.08);
    ctx.rotate(face.angle);

    const grad = ctx.createLinearGradient(-s, -s, s, 0);
    grad.addColorStop(0, '#FDE047');
    grad.addColorStop(0.5, '#F59E0B');
    grad.addColorStop(1, '#FDE047');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = Math.max(2, s * 0.04);

    ctx.beginPath();
    ctx.moveTo(-s * 0.88, 0);
    ctx.lineTo(-s * 0.98, -s * 0.72);
    ctx.lineTo(-s * 0.45, -s * 0.36);
    ctx.lineTo(0, -s * 0.96);
    ctx.lineTo(s * 0.45, -s * 0.36);
    ctx.lineTo(s * 0.98, -s * 0.72);
    ctx.lineTo(s * 0.88, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Joyas
    const jewels = [
      [-s * 0.52, -s * 0.16, '#E11D48'],
      [0, -s * 0.22, '#10B981'],
      [s * 0.52, -s * 0.16, '#E11D48']
    ];
    for (const [jx, jy, col] of jewels) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(jx, jy, s * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }

    // Estrella brillante en la punta central
    const glow = 0.85 + Math.sin(timeMs * 0.008) * 0.2;
    ctx.save();
    ctx.translate(0, -s * 1.04);
    ctx.scale(glow, glow);
    ctx.fillStyle = '#FEF08A';
    ctx.shadowColor = '#FACC15';
    ctx.shadowBlur = s * 0.35;
    this.drawStarShape(ctx, 0, 0, 5, s * 0.28, s * 0.12);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  drawSparkleCheeks(ctx, face, s, timeMs) {
    ctx.save();
    const pts = [
      [face.leftCheek.x + s * 0.15, face.leftCheek.y - s * 0.05, 0],
      [face.rightCheek.x - s * 0.15, face.rightCheek.y - s * 0.05, 1.5],
      [face.forehead.x - s * 0.75, face.forehead.y - s * 0.65, 3],
      [face.forehead.x + s * 0.75, face.forehead.y - s * 0.65, 4.5]
    ];
    for (const [x, y, ph] of pts) {
      const alpha = 0.45 + 0.55 * Math.abs(Math.sin(timeMs * 0.005 + ph));
      ctx.fillStyle = `rgba(254, 240, 138, ${alpha})`;
      this.drawStarShape(ctx, x, y, 4, s * 0.14, s * 0.045);
      ctx.fill();
    }
    ctx.restore();
  }

  drawStarShape(ctx, cx, cy, spikes, outerR, innerR) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  drawSnow(ctx, width, height, timeMs) {
    ctx.save();
    for (const f of this.snowflakes) {
      f.y += f.vy;
      f.x += f.vx + Math.sin(timeMs * 0.001 + f.phase) * 0.0005;
      if (f.y > 1.05) {
        f.y = -0.05;
        f.x = Math.random();
      }
      if (f.x < -0.05) f.x = 1.05;
      if (f.x > 1.05) f.x = -0.05;

      ctx.fillStyle = `rgba(255, 255, 255, ${f.opacity})`;
      ctx.beginPath();
      ctx.arc(f.x * width, f.y * height, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawFrame(ctx, width, height, frameId, schoolName, eventTitle, timeMs) {
    ctx.save();
    const minSide = Math.min(width, height);

    if (frameId === 'postal') {
      const b = Math.round(minSide * 0.045);
      ctx.strokeStyle = '#C81E3B';
      ctx.lineWidth = b * 2;
      ctx.strokeRect(0, 0, width, height);

      ctx.strokeStyle = '#F5C451';
      ctx.lineWidth = Math.max(3, minSide * 0.007);
      ctx.strokeRect(b * 1.05, b * 1.05, width - b * 2.1, height - b * 2.1);

      // Banner inferior navideño
      const bannerH = Math.round(minSide * 0.13);
      const grad = ctx.createLinearGradient(0, height - bannerH, 0, height);
      grad.addColorStop(0, 'rgba(11, 43, 38, 0.85)');
      grad.addColorStop(1, 'rgba(11, 43, 38, 0.96)');
      ctx.fillStyle = grad;
      ctx.fillRect(b, height - bannerH - b * 0.3, width - b * 2, bannerH);

      ctx.fillStyle = '#FFFDF7';
      ctx.font = `700 ${Math.round(minSide * 0.042)}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🎄 ${eventTitle} · ${schoolName} 🎄`, width / 2, height - bannerH * 0.5 - b * 0.3);
    } else if (frameId === 'luces') {
      // Cable de guirnalda arriba y abajo
      const colors = ['#EF4444', '#FACC15', '#22C55E', '#38BDF8', '#F472B6'];
      const drawString = (yBase, amp) => {
        ctx.strokeStyle = '#0B2B26';
        ctx.lineWidth = Math.max(3, minSide * 0.006);
        ctx.beginPath();
        for (let x = 0; x <= width; x += 12) {
          const y = yBase + Math.sin((x / width) * Math.PI * 4) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        const count = 11;
        for (let i = 0; i < count; i++) {
          const x = ((i + 0.5) / count) * width;
          const y = yBase + Math.sin((x / width) * Math.PI * 4) * amp + minSide * 0.018;
          const col = colors[i % colors.length];
          const glow = 0.7 + 0.3 * Math.sin(timeMs * 0.005 + i);
          ctx.save();
          ctx.globalAlpha = glow;
          ctx.shadowColor = col;
          ctx.shadowBlur = minSide * 0.035;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(x, y, minSide * 0.016, minSide * 0.024, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      };
      drawString(minSide * 0.04, minSide * 0.018);

      // Etiqueta inferior sutil
      ctx.fillStyle = 'rgba(11, 43, 38, 0.72)';
      const pillW = Math.min(width * 0.84, minSide * 0.85);
      const pillH = minSide * 0.085;
      ctx.beginPath();
      ctx.roundRect((width - pillW) / 2, height - pillH - minSide * 0.035, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.font = `700 ${Math.round(minSide * 0.036)}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`✨ ${schoolName} · ${eventTitle} ✨`, width / 2, height - pillH / 2 - minSide * 0.035);
    } else if (frameId === 'polaroid') {
      const side = Math.round(minSide * 0.055);
      const bottom = Math.round(minSide * 0.19);
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(0, 0, width, side);
      ctx.fillRect(0, 0, side, height);
      ctx.fillRect(width - side, 0, side, height);
      ctx.fillRect(0, height - bottom, width, bottom);

      ctx.fillStyle = '#0B2B26';
      ctx.font = `700 ${Math.round(minSide * 0.048)}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${eventTitle}`, width / 2, height - bottom * 0.62);
      ctx.fillStyle = '#C81E3B';
      ctx.font = `600 ${Math.round(minSide * 0.033)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(`🎅 ${schoolName} 🎄`, width / 2, height - bottom * 0.28);
    } else if (frameId === 'dorado') {
      const pad = Math.round(minSide * 0.035);
      ctx.strokeStyle = '#F5C451';
      ctx.lineWidth = Math.max(4, minSide * 0.01);
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
      ctx.lineWidth = Math.max(1.5, minSide * 0.004);
      ctx.strokeRect(pad * 1.45, pad * 1.45, width - pad * 2.9, height - pad * 2.9);

      ctx.font = `${Math.round(minSide * 0.055)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⭐', pad * 1.4, pad * 1.4);
      ctx.fillText('⭐', width - pad * 1.4, pad * 1.4);
      ctx.fillText('🎄', pad * 1.4, height - pad * 1.4);
      ctx.fillText('🎄', width - pad * 1.4, height - pad * 1.4);

      ctx.fillStyle = 'rgba(11, 43, 38, 0.8)';
      ctx.beginPath();
      ctx.roundRect(width * 0.14, height - pad * 3.1, width * 0.72, pad * 1.8, pad);
      ctx.fill();
      ctx.fillStyle = '#FDE68A';
      ctx.font = `700 ${Math.round(minSide * 0.035)}px "Fredoka", sans-serif`;
      ctx.fillText(`${schoolName} · Feliz Navidad`, width / 2, height - pad * 2.2);
    }

    ctx.restore();
  }
}

/**
 * Envuelve una foto de misión en un marco Polaroid navideño listo para descargar/compartir/subir.
 */
export function renderMissionPolaroid(sourceImg, { schoolName, eventTitle, cycleName, cycleEmoji, cycleColor, missionTitle }) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const targetW = 1080;
      const ratio = img.naturalHeight / img.naturalWidth;
      const photoW = targetW - 96;
      const photoH = Math.min(Math.round(photoW * ratio), 1080);
      const headerH = 84;
      const footerH = 196;
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = headerH + photoH + footerH;
      const ctx = canvas.getContext('2d');

      // Fondo crema Polaroid
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Borde festivo fino
      ctx.strokeStyle = '#E5DEC9';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

      // Cabecera con nombre del colegio
      ctx.fillStyle = '#0B2B26';
      ctx.font = '700 32px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🎄 ${eventTitle} · ${schoolName}`, canvas.width / 2, headerH / 2 + 4);

      // Foto recortada con esquinas redondeadas
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(48, headerH, photoW, photoH, 22);
      ctx.clip();
      const srcRatio = img.naturalWidth / img.naturalHeight;
      const dstRatio = photoW / photoH;
      let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
      if (srcRatio > dstRatio) {
        sw = img.naturalHeight * dstRatio;
        sx = (img.naturalWidth - sw) / 2;
      } else {
        sh = img.naturalWidth / dstRatio;
        sy = (img.naturalHeight - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, 48, headerH, photoW, photoH);
      ctx.restore();

      // Sello "MISIÓN CUMPLIDA" inclinado en la esquina superior derecha de la foto
      ctx.save();
      ctx.translate(48 + photoW - 145, headerH + 88);
      ctx.rotate(0.18);
      ctx.fillStyle = 'rgba(200, 30, 59, 0.92)';
      ctx.strokeStyle = '#FFFDF7';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-125, -42, 250, 84, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFDF7';
      ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('¡MISIÓN CUMPLIDA!', 0, -9);
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FDE68A';
      ctx.fillText('★ CLAUSTRO VIP ★', 0, 18);
      ctx.restore();

      // Pie Polaroid: insignia del ciclo + título de la misión
      const pillY = headerH + photoH + 54;
      ctx.fillStyle = cycleColor || '#C81E3B';
      ctx.font = '700 32px "Fredoka", sans-serif';
      const label = `${cycleEmoji}  ${cycleName}`;
      const labelW = Math.min(photoW, ctx.measureText(label).width + 68);
      ctx.beginPath();
      ctx.roundRect((canvas.width - labelW) / 2, pillY - 30, labelW, 60, 30);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, canvas.width / 2, pillY + 1);

      if (missionTitle) {
        ctx.fillStyle = '#334155';
        ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`🎯 Reto: ${missionTitle}`, canvas.width / 2, pillY + 68);
      }

      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.src = sourceImg;
  });
}
