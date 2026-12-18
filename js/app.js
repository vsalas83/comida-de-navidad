import {
  DEFAULT_CONFIG,
  SCHOOL_PRESETS,
  EMOJI_CHOICES,
  COLOR_CHOICES
} from './defaults.js';
import { StorageClient } from './storage.js';
import {
  ChristmasFilterEngine,
  FACE_FILTERS,
  PHOTO_FRAMES,
  COLOR_MOODS,
  renderMissionPolaroid
} from './filters.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const storage = new StorageClient();
const filterEngine = new ChristmasFilterEngine();

const state = {
  config: structuredClone(DEFAULT_CONFIG),
  photos: [],
  activeView: 'mission',

  // Estado flujo Misión
  selectedCycle: null,
  currentMission: null,
  missionCameraStream: null,
  missionFacingMode: 'environment',
  missionTimerSec: 3,
  missionCapturedDataUrl: null,

  // Estado Fotomatón Selfie
  selfieStream: null,
  selfieFacingMode: 'user',
  selfieTimerSec: 0,
  selfieFaceFilter: 'santa',
  selfieFrame: 'postal',
  selfieSnow: true,
  selfieMood: 'normal',
  selfieManualMode: false,
  selfieManualPos: { x: 0.5, y: 0.48, scale: 1.0 },
  selfieStaticImage: null,
  selfieStaticFaces: [],
  selfieRafId: null,
  selfieLastVideoTime: -1,
  selfieLastFaces: [],
  selfieCapturedDataUrl: null,

  // Estado Muro y Proyector
  wallFilter: 'all',
  lightboxPhoto: null,
  projectorIndex: 0,
  projectorPaused: false,
  projectorTimer: null,

  // Estado Admin
  adminUnlocked: false,
  shareUrl: '',

  // Estado Música
  musicPlaying: false
};

// ==================== UTILIDADES UI ====================

let toastTimer = null;
function showToast(msg, duration = 2600) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTimeAgo(ts) {
  const diff = Math.max(0, Math.floor((Date.now() - (ts || Date.now())) / 1000));
  if (diff < 60) return 'ahora mismo';
  const min = Math.floor(diff / 60);
  if (min < 60) return `hace ${min} min`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  return new Date(ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function downloadDataUrl(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function shareImage(url, title, text) {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const file = new File([blob], 'navidad-colegio.jpg', { type: blob.type || 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title, text, files: [file] });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }
  downloadDataUrl(url, 'navidad-colegio.jpg');
  showToast('📥 Foto descargada (ya puedes compartirla por WhatsApp)');
}

// ==================== CONFETI Y NIEVE AMBIENTAL ====================

function launchConfetti() {
  const canvas = $('#confetti-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ['#E11D48', '#F5C451', '#10B981', '#FFFFFF', '#38BDF8'];
  const pieces = Array.from({ length: 85 }, () => ({
    x: canvas.width * (0.2 + Math.random() * 0.6),
    y: canvas.height * 0.35,
    vx: (Math.random() - 0.5) * 14,
    vy: -6 - Math.random() * 11,
    size: 6 + Math.random() * 7,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.25,
    life: 1
  }));

  function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;
    for (const p of pieces) {
      p.vy += 0.32;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      p.life -= 0.012;
      if (p.life > 0 && p.y < canvas.height + 30) {
        alive++;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        ctx.restore();
      }
    }
    if (alive > 0) requestAnimationFrame(step);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(step);
}

function startAmbientSnow() {
  const canvas = $('#bg-snow');
  const ctx = canvas.getContext('2d');
  let w = (canvas.width = window.innerWidth);
  let h = (canvas.height = window.innerHeight);
  window.addEventListener('resize', () => {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  });

  const flakes = Array.from({ length: 34 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 1.2 + Math.random() * 2.4,
    vy: 0.35 + Math.random() * 0.7,
    vx: (Math.random() - 0.5) * 0.3,
    o: 0.16 + Math.random() * 0.25
  }));

  function tick() {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy;
      f.x += f.vx;
      if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
      if (f.x < -5) f.x = w + 5;
      if (f.x > w + 5) f.x = -5;
      ctx.fillStyle = `rgba(255,255,255,${f.o})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// ==================== NAVEGACIÓN ====================

function switchView(viewName) {
  if (state.activeView === 'selfie' && viewName !== 'selfie') {
    stopSelfieCamera();
  }
  if (state.activeView === 'mission' && viewName !== 'mission') {
    stopMissionCamera();
  }

  state.activeView = viewName;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${viewName}`));
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (viewName === 'selfie') {
    enterSelfieView();
  } else if (viewName === 'wall') {
    refreshPhotos();
  } else if (viewName === 'admin' && state.adminUnlocked) {
    renderAdminPanel();
  }
}

// ==================== SINCRONIZACIÓN CONFIG Y FOTOS ====================

function applyConfigToUI() {
  const c = state.config;
  document.title = `${c.eventTitle} · ${c.schoolName}`;
  $('#header-event-title').textContent = c.eventTitle;
  $('#header-school-name').textContent = c.schoolName;
  $('#welcome-subtitle').textContent = c.welcomeSubtitle;

  renderCycleSelector();
  populateSelfieCycleSelect();
  renderWall();
  if (state.adminUnlocked) {
    renderAdminPanel();
  }
}

async function refreshConfig() {
  state.config = await storage.loadConfig();
  applyConfigToUI();
}

async function refreshPhotos() {
  state.photos = await storage.loadPhotos();
  renderCycleSelector();
  renderWall();
  updateNavBadge();
  if (state.adminUnlocked) {
    renderAdminPhotos();
  }
  if (!$('#projector-overlay').classList.contains('hidden')) {
    renderProjectorSlide();
  }
}

function updateNavBadge() {
  const badge = $('#nav-wall-badge');
  const count = state.photos.length;
  if (count > 0) {
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
}

function updateSyncStatusPill() {
  const pill = $('#sync-status-pill');
  const text = $('#sync-status-text');
  if (storage.mode === 'supabase') {
    pill.classList.add('live');
    text.textContent = 'En directo';
  } else if (storage.mode === 'backend') {
    pill.classList.add('live');
    text.textContent = 'En directo';
  } else {
    pill.classList.remove('live');
    text.textContent = 'Modo local';
  }
}

// ==================== VISTA 1: MISIÓN DE CICLO ====================

function getCompletedCycleIds() {
  const set = new Set();
  for (const p of state.photos) {
    if (p.type === 'mission' && p.cycleId) set.add(p.cycleId);
  }
  return set;
}

function renderCycleSelector() {
  const grid = $('#cycle-selector-grid');
  const doneIds = getCompletedCycleIds();

  grid.innerHTML = state.config.cycles
    .map((cycle) => {
      const isDone = doneIds.has(cycle.id);
      return `
        <button type="button" class="cycle-card" data-cycle-id="${escapeHtml(cycle.id)}" style="border-color:${escapeHtml(cycle.color)}44">
          <div class="cycle-emoji-bubble" style="background:${escapeHtml(cycle.color)}">${escapeHtml(cycle.emoji)}</div>
          <strong>${escapeHtml(cycle.name)}</strong>
          ${isDone ? '<span class="cycle-done-pill">✅ ¡Foto subida!</span>' : ''}
        </button>
      `;
    })
    .join('');

  grid.querySelectorAll('.cycle-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cycle = state.config.cycles.find((c) => c.id === btn.dataset.cycleId);
      if (cycle) selectCycleForMission(cycle);
    });
  });
}

function pickRandomMission(excludeId = null) {
  const list = state.config.missions.length ? state.config.missions : DEFAULT_CONFIG.missions;
  if (list.length === 1) return list[0];
  const pool = list.filter((m) => m.id !== excludeId);
  return pool[Math.floor(Math.random() * pool.length)];
}

function showMissionStep(stepId) {
  ['mission-step-select', 'mission-step-reveal', 'mission-step-camera', 'mission-step-preview'].forEach((id) => {
    $(`#${id}`).classList.toggle('hidden', id !== stepId);
  });
}

function selectCycleForMission(cycle) {
  state.selectedCycle = cycle;
  state.currentMission = pickRandomMission();

  const pillHtml = `${escapeHtml(cycle.emoji)} ${escapeHtml(cycle.name)}`;
  const envPill = $('#envelope-cycle-pill');
  envPill.innerHTML = pillHtml;
  envPill.style.background = cycle.color;

  const ticketBadge = $('#ticket-cycle-badge');
  ticketBadge.innerHTML = pillHtml;
  ticketBadge.style.background = cycle.color;
  $('#ticket-cycle-name').textContent = cycle.name;

  renderCurrentMissionText();

  $('#mission-envelope-card').classList.remove('hidden');
  $('#mission-ticket-card').classList.add('hidden');
  showMissionStep('mission-step-reveal');
}

function renderCurrentMissionText() {
  if (!state.currentMission) return;
  $('#ticket-mission-title').textContent = state.currentMission.title;
  $('#ticket-mission-text').textContent = state.currentMission.text;
}

function openMissionEnvelope() {
  $('#mission-envelope-card').classList.add('hidden');
  $('#mission-ticket-card').classList.remove('hidden');
  launchConfetti();
}

async function startMissionCamera() {
  showMissionStep('mission-step-camera');
  $('#mission-cam-error').classList.add('hidden');
  if (state.selectedCycle) {
    $('#mission-cam-badge').textContent = `${state.selectedCycle.emoji} Misión: ${state.selectedCycle.name}`;
  }
  stopMissionCamera();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: state.missionFacingMode, width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false
    });
    state.missionCameraStream = stream;
    const video = $('#mission-video');
    video.srcObject = stream;
    video.style.transform = state.missionFacingMode === 'user' ? 'scaleX(-1)' : 'none';
    await video.play();
  } catch (err) {
    $('#mission-cam-error').classList.remove('hidden');
  }
}

function stopMissionCamera() {
  if (state.missionCameraStream) {
    state.missionCameraStream.getTracks().forEach((t) => t.stop());
    state.missionCameraStream = null;
  }
}

async function runCountdown(overlayEl, seconds) {
  if (seconds <= 0) return;
  overlayEl.classList.remove('hidden');
  for (let i = seconds; i >= 1; i--) {
    overlayEl.textContent = String(i);
    await new Promise((r) => setTimeout(r, 850));
  }
  overlayEl.classList.add('hidden');
}

function triggerFlash(el) {
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 120);
}

async function snapMissionPhoto() {
  const video = $('#mission-video');
  if (!state.missionCameraStream || video.readyState < 2) {
    showToast('Sube una foto desde la galería si no hay cámara disponible');
    return;
  }
  await runCountdown($('#mission-countdown'), state.missionTimerSec);
  triggerFlash($('#mission-flash'));

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth || 1080;
  canvas.height = video.videoHeight || 1080;
  const ctx = canvas.getContext('2d');
  if (state.missionFacingMode === 'user') {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const rawUrl = canvas.toDataURL('image/jpeg', 0.92);
  stopMissionCamera();
  await buildMissionPreview(rawUrl);
}

function handleMissionFileSelected(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    stopMissionCamera();
    await buildMissionPreview(reader.result);
  };
  reader.readAsDataURL(file);
}

async function buildMissionPreview(rawImageUrl) {
  const cycle = state.selectedCycle || state.config.cycles[0];
  const framedUrl = await renderMissionPolaroid(rawImageUrl, {
    schoolName: state.config.schoolName,
    eventTitle: state.config.eventTitle,
    cycleName: cycle.name,
    cycleEmoji: cycle.emoji,
    cycleColor: cycle.color,
    missionTitle: state.currentMission?.title || ''
  });
  state.missionCapturedDataUrl = framedUrl;
  $('#mission-preview-img').src = framedUrl;
  $('#mission-caption-input').value = '';
  showMissionStep('mission-step-preview');
  launchConfetti();
}

async function publishMissionPhoto() {
  if (!state.missionCapturedDataUrl) return;
  const btn = $('#btn-mission-publish');
  btn.disabled = true;
  btn.textContent = '⏳ Subiendo al Muro...';
  try {
    const cycle = state.selectedCycle || state.config.cycles[0];
    await storage.addPhoto({
      type: 'mission',
      cycleId: cycle.id,
      cycleName: cycle.name,
      cycleEmoji: cycle.emoji,
      cycleColor: cycle.color,
      missionText: state.currentMission ? `${state.currentMission.title}: ${state.currentMission.text}` : '',
      caption: $('#mission-caption-input').value.trim(),
      imageDataUrl: state.missionCapturedDataUrl
    });
    showToast('🎉 ¡Misión cumplida! Foto publicada en el Muro Navideño');
    launchConfetti();
    await refreshPhotos();
    showMissionStep('mission-step-select');
    switchView('wall');
  } catch (err) {
    showToast('❌ No se pudo subir la foto. Inténtalo de nuevo.');
  } finally {
    btn.disabled = false;
    btn.textContent = '🎄 Publicar en el Muro Navideño';
  }
}

// ==================== VISTA 2: FOTOMATÓN SELFIE CON FILTROS ====================

function renderFilterDock() {
  const facePanel = $('#dock-panel-face');
  facePanel.innerHTML = FACE_FILTERS.map(
    (f) => `
      <button type="button" class="filter-chip ${state.selfieFaceFilter === f.id ? 'active' : ''}" data-face-filter="${f.id}">
        <span class="f-emoji">${f.emoji}</span>
        <span>${escapeHtml(f.name)}</span>
      </button>
    `
  ).join('');
  facePanel.querySelectorAll('.filter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selfieFaceFilter = btn.dataset.faceFilter;
      renderFilterDock();
    });
  });

  const framePanel = $('#dock-panel-frame');
  framePanel.innerHTML = PHOTO_FRAMES.map(
    (f) => `
      <button type="button" class="filter-chip ${state.selfieFrame === f.id ? 'active' : ''}" data-frame="${f.id}">
        <span class="f-emoji">${f.emoji}</span>
        <span>${escapeHtml(f.name)}</span>
      </button>
    `
  ).join('');
  framePanel.querySelectorAll('.filter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selfieFrame = btn.dataset.frame;
      renderFilterDock();
    });
  });

  const moodPanel = $('#dock-panel-mood');
  moodPanel.innerHTML = COLOR_MOODS.map(
    (m) => `
      <button type="button" class="filter-chip ${state.selfieMood === m.id ? 'active' : ''}" data-mood="${m.id}">
        <span class="f-emoji">🎨</span>
        <span>${escapeHtml(m.name)}</span>
      </button>
    `
  ).join('');
  moodPanel.querySelectorAll('.filter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selfieMood = btn.dataset.mood;
      renderFilterDock();
    });
  });
}

function populateSelfieCycleSelect() {
  const sel = $('#selfie-cycle-select');
  sel.innerHTML =
    `<option value="">🎄 Sin especificar</option>` +
    state.config.cycles
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.emoji)} ${escapeHtml(c.name)}</option>`)
      .join('');
}

async function enterSelfieView() {
  renderFilterDock();
  if (!state.selfieStaticImage) {
    await startSelfieCamera();
  } else {
    startSelfieRenderLoop();
  }

  // Inicializar MediaPipe Face Landmarker en segundo plano sin bloquear la cámara
  if (filterEngine.status === 'idle') {
    filterEngine.onStatusChange = (status, msg) => {
      const badge = $('#ai-status-badge');
      badge.textContent = msg;
      badge.classList.toggle('ready', status === 'ready');
      if (status === 'fallback') {
        setSelfieManualMode(true);
      }
    };
    filterEngine.init('VIDEO');
  }
}

async function startSelfieCamera() {
  stopSelfieCamera();
  state.selfieStaticImage = null;
  $('#selfie-static-bar').classList.add('hidden');
  $('#selfie-no-cam').classList.add('hidden');

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $('#selfie-no-cam').classList.remove('hidden');
    $('#selfie-no-cam-msg').textContent =
      'Tu navegador requiere conexión HTTPS para la cámara (o puedes subir cualquier foto de tu galería para ponerle filtros navideños).';
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: state.selfieFacingMode, width: { ideal: 960 }, height: { ideal: 1280 } },
      audio: false
    });
    state.selfieStream = stream;
    const video = $('#selfie-video');
    video.srcObject = stream;
    await video.play();
    startSelfieRenderLoop();
  } catch (err) {
    $('#selfie-no-cam').classList.remove('hidden');
    $('#selfie-no-cam-msg').textContent =
      'No se detectó cámara o se denegó el permiso. Puedes probar los filtros con una foto de tu galería o con el retrato de demostración.';
  }
}

function stopSelfieCamera() {
  if (state.selfieRafId) {
    cancelAnimationFrame(state.selfieRafId);
    state.selfieRafId = null;
  }
  if (state.selfieStream) {
    state.selfieStream.getTracks().forEach((t) => t.stop());
    state.selfieStream = null;
  }
}

function setSelfieManualMode(enabled) {
  state.selfieManualMode = enabled;
  $('#btn-selfie-manual').classList.toggle('active', enabled);
  $('#selfie-manual-panel').classList.toggle('hidden', !enabled);
}

function startSelfieRenderLoop() {
  if (state.selfieRafId) cancelAnimationFrame(state.selfieRafId);
  const canvas = $('#selfie-canvas');
  const ctx = canvas.getContext('2d');
  const video = $('#selfie-video');
  const W = 720;
  const H = 960;
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }

  const loop = (now) => {
    if (state.activeView !== 'selfie') return;

    if (state.selfieStaticImage) {
      filterEngine.renderFrame(ctx, state.selfieStaticImage, {
        width: W,
        height: H,
        mirrored: false,
        faces: state.selfieManualMode ? [] : state.selfieStaticFaces,
        faceFilter: state.selfieFaceFilter,
        frameId: state.selfieFrame,
        snowEnabled: state.selfieSnow,
        colorMood: state.selfieMood,
        schoolName: state.config.schoolName,
        eventTitle: state.config.eventTitle,
        timeMs: now,
        manualMode: state.selfieManualMode || state.selfieStaticFaces.length === 0,
        manualPos: state.selfieManualPos
      });
    } else if (state.selfieStream && video.readyState >= 2) {
      const mirrored = state.selfieFacingMode === 'user';
      if (filterEngine.status === 'ready' && !state.selfieManualMode && video.currentTime !== state.selfieLastVideoTime) {
        state.selfieLastVideoTime = video.currentTime;
        state.selfieLastFaces = filterEngine.detectVideo(video, W, H, mirrored, now);
        const badge = $('#ai-status-badge');
        const n = state.selfieLastFaces.length;
        badge.textContent = n > 0 ? `✨ IA activa · ${n} ${n === 1 ? 'cara' : 'caras'}` : '👀 Buscando cara...';
      }

      filterEngine.renderFrame(ctx, video, {
        width: W,
        height: H,
        mirrored,
        faces: state.selfieManualMode ? [] : state.selfieLastFaces,
        faceFilter: state.selfieFaceFilter,
        frameId: state.selfieFrame,
        snowEnabled: state.selfieSnow,
        colorMood: state.selfieMood,
        schoolName: state.config.schoolName,
        eventTitle: state.config.eventTitle,
        timeMs: now,
        manualMode: state.selfieManualMode,
        manualPos: state.selfieManualPos
      });
    }

    state.selfieRafId = requestAnimationFrame(loop);
  };
  state.selfieRafId = requestAnimationFrame(loop);
}

async function loadStaticImageToSelfie(imgSrc) {
  stopSelfieCamera();
  $('#selfie-no-cam').classList.add('hidden');
  $('#selfie-static-bar').classList.remove('hidden');

  const img = new Image();
  img.onload = async () => {
    state.selfieStaticImage = img;
    state.selfieStaticFaces = [];
    startSelfieRenderLoop();

    // Intentar detección facial también en foto estática
    const faces = await filterEngine.detectStaticImage(img, 720, 960);
    state.selfieStaticFaces = faces;
    if (faces.length > 0) {
      setSelfieManualMode(false);
      $('#ai-status-badge').textContent = `✨ IA detectó ${faces.length} ${faces.length === 1 ? 'cara' : 'caras'}`;
      $('#ai-status-badge').classList.add('ready');
    } else {
      setSelfieManualMode(true);
      showToast('✋ Arrastra el filtro sobre la foto para ajustarlo a tu gusto');
    }
  };
  img.src = imgSrc;
}

function generateDemoPortraitDataUrl() {
  const c = document.createElement('canvas');
  c.width = 720;
  c.height = 960;
  const ctx = c.getContext('2d');

  // Fondo navideño cálido bokeh
  const bg = ctx.createLinearGradient(0, 0, 720, 960);
  bg.addColorStop(0, '#1B4332');
  bg.addColorStop(0.6, '#2D6A4F');
  bg.addColorStop(1, '#112A24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 720, 960);

  // Luces bokeh de fondo
  const bokeh = [
    [110, 140, 52, 'rgba(250,204,21,0.22)'],
    [600, 180, 68, 'rgba(244,63,94,0.2)'],
    [150, 760, 60, 'rgba(56,189,248,0.16)'],
    [610, 690, 56, 'rgba(250,204,21,0.18)']
  ];
  for (const [x, y, r, col] of bokeh) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hombros con jersey navideño
  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  ctx.ellipse(360, 920, 270, 210, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 10;
  ctx.setLineDash([18, 16]);
  ctx.beginPath();
  ctx.moveTo(150, 820);
  ctx.lineTo(570, 820);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cuello y rostro sonriente centrado exactamente en (0.5, 0.48)
  ctx.fillStyle = '#F3C29F';
  ctx.fillRect(315, 620, 90, 110);

  // Cabello detrás
  ctx.fillStyle = '#3B2314';
  ctx.beginPath();
  ctx.ellipse(360, 445, 165, 195, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cara
  ctx.fillStyle = '#F7C9A9';
  ctx.beginPath();
  ctx.ellipse(360, 470, 138, 174, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flequillo
  ctx.fillStyle = '#3B2314';
  ctx.beginPath();
  ctx.ellipse(360, 325, 145, 65, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Ojos
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(305, 445, 12, 0, Math.PI * 2);
  ctx.arc(415, 445, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(301, 441, 4, 0, Math.PI * 2);
  ctx.arc(411, 441, 4, 0, Math.PI * 2);
  ctx.fill();

  // Cejas
  ctx.strokeStyle = '#3B2314';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(278, 415);
  ctx.quadraticCurveTo(305, 405, 332, 416);
  ctx.moveTo(388, 416);
  ctx.quadraticCurveTo(415, 405, 442, 415);
  ctx.stroke();

  // Nariz sutil
  ctx.strokeStyle = '#D99E78';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(360, 460);
  ctx.quadraticCurveTo(372, 495, 355, 504);
  ctx.stroke();

  // Gran sonrisa
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(360, 525, 54, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  return c.toDataURL('image/jpeg', 0.92);
}

async function snapSelfie() {
  if (!state.selfieStream && !state.selfieStaticImage) {
    showToast('Activa la cámara o carga una foto primero 📸');
    return;
  }
  await runCountdown($('#selfie-countdown'), state.selfieTimerSec);
  triggerFlash($('#selfie-flash'));

  const canvas = $('#selfie-canvas');
  state.selfieCapturedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  $('#selfie-result-img').src = state.selfieCapturedDataUrl;
  $('#selfie-caption-input').value = '';
  $('#modal-selfie-preview').classList.remove('hidden');
  launchConfetti();
}

async function publishSelfiePhoto() {
  if (!state.selfieCapturedDataUrl) return;
  const btn = $('#btn-selfie-publish');
  btn.disabled = true;
  btn.textContent = '⏳ Subiendo...';
  try {
    const cycleId = $('#selfie-cycle-select').value;
    const cycle = state.config.cycles.find((c) => c.id === cycleId);
    const filterObj = FACE_FILTERS.find((f) => f.id === state.selfieFaceFilter);
    await storage.addPhoto({
      type: 'selfie',
      cycleId: cycle?.id || '',
      cycleName: cycle?.name || 'Selfie Navideño',
      cycleEmoji: cycle?.emoji || '🤳',
      cycleColor: cycle?.color || '#C81E3B',
      filterName: filterObj ? `${filterObj.emoji} ${filterObj.name}` : '',
      caption: $('#selfie-caption-input').value.trim(),
      imageDataUrl: state.selfieCapturedDataUrl
    });
    $('#modal-selfie-preview').classList.add('hidden');
    showToast('🤳 ¡Selfie publicado en el Muro Navideño!');
    launchConfetti();
    await refreshPhotos();
    switchView('wall');
  } catch {
    showToast('❌ Error al publicar el selfie');
  } finally {
    btn.disabled = false;
    btn.textContent = '🎄 Subir al Muro Navideño';
  }
}

// Arrastrar filtro en modo manual sobre el canvas selfie
function setupManualDragOnSelfie() {
  const canvas = $('#selfie-canvas');
  let dragging = false;

  const updatePos = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(0.92, Math.max(0.08, (clientX - rect.left) / rect.width));
    const y = Math.min(0.88, Math.max(0.15, (clientY - rect.top) / rect.height));
    state.selfieManualPos.x = x;
    state.selfieManualPos.y = y;
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.selfieManualMode && state.selfieStaticFaces.length > 0 && state.selfieStream) return;
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    if (!state.selfieManualMode) setSelfieManualMode(true);
    updatePos(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    updatePos(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointercancel', () => { dragging = false; });
}

// ==================== VISTA 3: MURO NAVIDEÑO + PROYECTOR ====================

function renderWall() {
  // Termómetro de ciclos
  const doneIds = getCompletedCycleIds();
  const totalCycles = state.config.cycles.length || 1;
  const completedCount = state.config.cycles.filter((c) => doneIds.has(c.id)).length;
  $('#thermo-counter').textContent = `${completedCount} / ${totalCycles}`;
  $('#thermo-fill').style.width = `${Math.round((completedCount / totalCycles) * 100)}%`;

  $('#thermo-badges').innerHTML = state.config.cycles
    .map((c) => {
      const done = doneIds.has(c.id);
      return `<span class="thermo-pill ${done ? 'done' : ''}">${done ? '✅' : '⏳'} ${escapeHtml(c.emoji)} ${escapeHtml(c.name)}</span>`;
    })
    .join('');

  // Chips de filtro
  const chips = [
    { id: 'all', label: `✨ Todas (${state.photos.length})` },
    { id: 'mission', label: '🎯 Misiones' },
    { id: 'selfie', label: '🤳 Selfies' },
    ...state.config.cycles.map((c) => ({ id: `cycle:${c.id}`, label: `${c.emoji} ${c.name}` }))
  ];
  const chipRow = $('#wall-filter-chips');
  chipRow.innerHTML = chips
    .map(
      (ch) =>
        `<button type="button" class="filter-pill ${state.wallFilter === ch.id ? 'active' : ''}" data-wf="${escapeHtml(ch.id)}">${escapeHtml(ch.label)}</button>`
    )
    .join('');
  chipRow.querySelectorAll('.filter-pill').forEach((b) => {
    b.addEventListener('click', () => {
      state.wallFilter = b.dataset.wf;
      renderWall();
    });
  });

  // Filtrar fotos
  const filtered = state.photos.filter((p) => {
    if (state.wallFilter === 'all') return true;
    if (state.wallFilter === 'mission') return p.type === 'mission';
    if (state.wallFilter === 'selfie') return p.type === 'selfie';
    if (state.wallFilter.startsWith('cycle:')) {
      return p.cycleId === state.wallFilter.slice(6);
    }
    return true;
  });

  const grid = $('#wall-grid');
  const empty = $('#wall-empty');
  if (filtered.length === 0) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  grid.innerHTML = filtered
    .map((p) => {
      const r = p.reactions || { heart: 0, laugh: 0, cheers: 0, tree: 0 };
      const typeTag = p.type === 'mission' ? '🎯 Misión Cumplida' : `🤳 ${p.filterName || 'Selfie Navideño'}`;
      return `
        <article class="polaroid-card" data-photo-id="${escapeHtml(p.id)}">
          <div class="polaroid-img-wrap" data-open-lightbox="${escapeHtml(p.id)}">
            <img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.cycleName)}" loading="lazy" />
            <span class="polaroid-type-tag">${escapeHtml(typeTag)}</span>
          </div>
          <div class="polaroid-meta">
            <span class="polaroid-cycle-tag" style="background:${escapeHtml(p.cycleColor || '#C81E3B')}">
              ${escapeHtml(p.cycleEmoji || '🎄')} ${escapeHtml(p.cycleName || 'Claustro')}
            </span>
            <span class="polaroid-time">${escapeHtml(formatTimeAgo(p.createdAt))}</span>
          </div>
          ${p.missionText ? `<p class="polaroid-mission-note">🎭 ${escapeHtml(p.missionText.split(':')[0])}</p>` : ''}
          ${p.caption ? `<p class="polaroid-caption">“${escapeHtml(p.caption)}”</p>` : ''}
          <div class="reaction-bar">
            <button type="button" class="react-btn" data-react="heart" data-id="${escapeHtml(p.id)}">❤️ <span>${r.heart || 0}</span></button>
            <button type="button" class="react-btn" data-react="laugh" data-id="${escapeHtml(p.id)}">😂 <span>${r.laugh || 0}</span></button>
            <button type="button" class="react-btn" data-react="cheers" data-id="${escapeHtml(p.id)}">🥂 <span>${r.cheers || 0}</span></button>
            <button type="button" class="react-btn" data-react="tree" data-id="${escapeHtml(p.id)}">🎄 <span>${r.tree || 0}</span></button>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-open-lightbox]').forEach((el) => {
    el.addEventListener('click', () => {
      const photo = state.photos.find((p) => p.id === el.dataset.openLightbox);
      if (photo) openLightbox(photo);
    });
  });

  grid.querySelectorAll('.react-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const emoji = btn.dataset.react;
      const span = btn.querySelector('span');
      span.textContent = String((parseInt(span.textContent, 10) || 0) + 1);
      await storage.reactPhoto(id, emoji);
      const local = state.photos.find((p) => p.id === id);
      if (local) {
        local.reactions = local.reactions || { heart: 0, laugh: 0, cheers: 0, tree: 0 };
        local.reactions[emoji] = (local.reactions[emoji] || 0) + 1;
      }
    });
  });
}

function openLightbox(photo) {
  state.lightboxPhoto = photo;
  $('#lightbox-meta-title').innerHTML = `<span class="polaroid-cycle-tag" style="background:${escapeHtml(photo.cycleColor || '#C81E3B')}">${escapeHtml(photo.cycleEmoji || '🎄')} ${escapeHtml(photo.cycleName)}</span>`;
  $('#lightbox-img').src = photo.imageUrl;
  $('#lightbox-caption').textContent = photo.caption || photo.missionText || '';
  $('#modal-lightbox').classList.remove('hidden');
}

// Modo Proyector
function openProjector() {
  if (state.photos.length === 0) {
    showToast('Sube al menos una foto al muro para abrir el modo Proyector 📺');
    return;
  }
  state.projectorIndex = 0;
  state.projectorPaused = false;
  $('#btn-proj-pause').textContent = '⏸ Pausar';
  $('#proj-event-title').textContent = state.config.eventTitle;
  $('#proj-school-name').textContent = `${state.config.schoolName} · Muro en Directo`;
  $('#projector-overlay').classList.remove('hidden');
  renderProjectorSlide();
  startProjectorTimer();
}

function closeProjector() {
  clearInterval(state.projectorTimer);
  $('#projector-overlay').classList.add('hidden');
}

function startProjectorTimer() {
  clearInterval(state.projectorTimer);
  state.projectorTimer = setInterval(() => {
    if (!state.projectorPaused && state.photos.length > 1) {
      state.projectorIndex = (state.projectorIndex + 1) % state.photos.length;
      renderProjectorSlide();
    }
  }, 5500);
}

function renderProjectorSlide() {
  if (state.photos.length === 0) {
    closeProjector();
    return;
  }
  if (state.projectorIndex >= state.photos.length) state.projectorIndex = 0;
  const photo = state.photos[state.projectorIndex];
  $('#proj-counter').textContent = `${state.projectorIndex + 1} / ${state.photos.length}`;
  $('#proj-img').src = photo.imageUrl;
  const badge = $('#proj-cycle-badge');
  badge.textContent = `${photo.cycleEmoji || '🎄'} ${photo.cycleName || 'Claustro'}`;
  badge.style.background = photo.cycleColor || '#C81E3B';
  $('#proj-caption-text').textContent = photo.caption || (photo.missionText ? `🎯 ${photo.missionText.split(':')[0]}` : '¡Feliz Navidad! 🎄');
}

// ==================== VISTA 4: PANEL DE ORGANIZADOR ====================

function getShareableAppUrl() {
  if (state.shareUrl && state.shareUrl.trim()) return state.shareUrl.trim();
  const base = `${location.origin}${location.pathname}`;
  return base.startsWith('http') ? base : 'https://tu-colegio-navidad.vercel.app';
}

function renderAdminPanel() {
  const c = state.config;
  $('#cfg-school-name').value = c.schoolName;
  $('#cfg-event-title').value = c.eventTitle;
  $('#cfg-welcome-subtitle').value = c.welcomeSubtitle;
  $('#cfg-admin-pin').value = c.adminPin || '2026';

  if (!state.shareUrl) {
    state.shareUrl = getShareableAppUrl();
  }
  $('#admin-share-url').value = state.shareUrl;

  // Selectores para añadir ciclo
  const emojiSel = $('#new-cycle-emoji');
  if (!emojiSel.options.length) {
    emojiSel.innerHTML = EMOJI_CHOICES.map((e) => `<option value="${e}">${e}</option>`).join('');
  }
  const colorSel = $('#new-cycle-color');
  if (!colorSel.options.length) {
    const names = ['Rojo', 'Ámbar', 'Esmeralda', 'Azul', 'Morado', 'Turquesa', 'Dorado', 'Rosa'];
    colorSel.innerHTML = COLOR_CHOICES.map((col, i) => `<option value="${col}">${names[i] || col}</option>`).join('');
  }

  // Lista de ciclos
  const cyclesList = $('#admin-cycles-list');
  cyclesList.innerHTML = c.cycles
    .map(
      (cy) => `
      <div class="editable-row">
        <div class="editable-row-main">
          <div class="cycle-dot-badge" style="background:${escapeHtml(cy.color)}">${escapeHtml(cy.emoji)}</div>
          <div class="editable-row-text">
            <strong>${escapeHtml(cy.name)}</strong>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-outline btn-sm" data-rename-cycle="${escapeHtml(cy.id)}">✏️</button>
          <button type="button" class="btn btn-danger-outline btn-sm" data-del-cycle="${escapeHtml(cy.id)}">🗑️</button>
        </div>
      </div>
    `
    )
    .join('');

  cyclesList.querySelectorAll('[data-rename-cycle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = state.config.cycles.find((x) => x.id === btn.dataset.renameCycle);
      if (!target) return;
      const nextName = prompt('Nuevo nombre para este ciclo o grupo:', target.name);
      if (nextName && nextName.trim()) {
        target.name = nextName.trim().slice(0, 45);
        await persistConfig('✏️ Nombre actualizado');
      }
    });
  });

  cyclesList.querySelectorAll('[data-del-cycle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (state.config.cycles.length <= 1) {
        showToast('Debe haber al menos un ciclo o grupo');
        return;
      }
      state.config.cycles = state.config.cycles.filter((x) => x.id !== btn.dataset.delCycle);
      await persistConfig('🗑️ Grupo eliminado');
    });
  });

  // Lista de misiones
  const mList = $('#admin-missions-list');
  mList.innerHTML = c.missions
    .map(
      (m) => `
      <div class="editable-row">
        <div class="editable-row-main">
          <div class="editable-row-text">
            <strong>🎭 ${escapeHtml(m.title)}</strong>
            <span>${escapeHtml(m.text)}</span>
          </div>
        </div>
        <button type="button" class="btn btn-danger-outline btn-sm" data-del-mission="${escapeHtml(m.id)}">🗑️</button>
      </div>
    `
    )
    .join('');

  mList.querySelectorAll('[data-del-mission]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (state.config.missions.length <= 1) {
        showToast('Debe quedar al menos una misión');
        return;
      }
      state.config.missions = state.config.missions.filter((m) => m.id !== btn.dataset.delMission);
      await persistConfig('🗑️ Misión eliminada');
    });
  });

  // Storage / Supabase
  $('#admin-storage-mode').textContent = storage.getModeLabel();
  const creds = storage.getCloudCreds();
  $('#cfg-sb-url').value = creds.supabaseUrl || '';
  $('#cfg-sb-key').value = creds.supabaseKey || '';

  renderAdminPhotos();
}

function renderAdminPhotos() {
  $('#admin-photo-count').textContent = String(state.photos.length);
  const strip = $('#admin-photos-list');
  if (state.photos.length === 0) {
    strip.innerHTML = '<p class="card-desc">Todavía no hay fotos en el muro.</p>';
    return;
  }
  strip.innerHTML = state.photos
    .map(
      (p) => `
      <div class="admin-photo-thumb">
        <img src="${escapeHtml(p.imageUrl)}" alt="Foto" />
        <button type="button" class="admin-photo-del" data-admin-del-photo="${escapeHtml(p.id)}" title="Borrar foto">✕</button>
      </div>
    `
    )
    .join('');

  strip.querySelectorAll('[data-admin-del-photo]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await storage.deletePhoto(btn.dataset.adminDelPhoto);
      await refreshPhotos();
      showToast('🗑️ Foto eliminada del muro');
    });
  });
}

async function persistConfig(successToast) {
  state.config = await storage.saveConfig(state.config);
  applyConfigToUI();
  if (successToast) showToast(successToast);
}

const SUPABASE_SQL_SNIPPET = `-- Ejecuta este SQL en Supabase (SQL Editor) para activar el Muro en Directo
create table if not exists public.navidad_config (
  id text primary key,
  data jsonb not null
);

create table if not exists public.navidad_photos (
  id text primary key,
  type text not null default 'mission',
  cycle_id text default '',
  cycle_name text default '',
  cycle_emoji text default '🎄',
  cycle_color text default '#C81E3B',
  mission_text text default '',
  filter_name text default '',
  caption text default '',
  author text default '',
  image_data text not null,
  created_at bigint not null,
  reactions jsonb not null default '{"heart":0,"laugh":0,"cheers":0,"tree":0}'::jsonb
);

alter table public.navidad_config enable row level security;
alter table public.navidad_photos enable row level security;

create policy "public_read_write_config" on public.navidad_config for all using (true) with check (true);
create policy "public_read_write_photos" on public.navidad_photos for all using (true) with check (true);

grant select, insert, update, delete on public.navidad_config to anon, authenticated;
grant select, insert, update, delete on public.navidad_photos to anon, authenticated;`;

// ==================== EVENT LISTENERS ====================

function updateMusicButtons() {
  const headerBtn = $('#btn-music-toggle');
  const label = $('#music-btn-label');
  const projBtn = $('#btn-proj-music');
  headerBtn.classList.toggle('playing', state.musicPlaying);
  headerBtn.setAttribute('aria-pressed', String(state.musicPlaying));
  label.textContent = state.musicPlaying ? 'Sonando' : '🎵 Villancico';
  if (projBtn) {
    projBtn.textContent = state.musicPlaying ? '⏸ Pausar música' : '🎵 Villancico';
  }
}

async function toggleSchoolCarol() {
  const audio = $('#school-carol-audio');
  if (!audio) return;
  if (state.musicPlaying) {
    audio.pause();
    state.musicPlaying = false;
    updateMusicButtons();
    showToast('🔇 Villancico en pausa');
    return;
  }
  try {
    audio.volume = 0.7;
    await audio.play();
    state.musicPlaying = true;
    updateMusicButtons();
    showToast(`🎶 Sonando el villancico de ${state.config.schoolName}`);
  } catch {
    showToast('Toca de nuevo para activar el sonido 🎵');
  }
}

function bindEvents() {
  // Música (Villancico del colegio)
  $('#btn-music-toggle').addEventListener('click', toggleSchoolCarol);
  $('#btn-proj-music').addEventListener('click', toggleSchoolCarol);
  const carolAudio = $('#school-carol-audio');
  if (carolAudio) {
    carolAudio.addEventListener('pause', () => {
      state.musicPlaying = false;
      updateMusicButtons();
    });
    carolAudio.addEventListener('play', () => {
      state.musicPlaying = true;
      updateMusicButtons();
    });
  }

  // Navegación inferior y botones data-goto
  $$('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  $$('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.goto));
  });

  // Cerrar modales
  $$('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', () => {
      $(`#${el.dataset.closeModal}`).classList.add('hidden');
    });
  });

  // Misión
  $('#btn-back-to-cycles').addEventListener('click', () => showMissionStep('mission-step-select'));
  $('#btn-open-envelope').addEventListener('click', openMissionEnvelope);
  $('#btn-open-envelope').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') openMissionEnvelope();
  });
  $('#btn-reroll-mission').addEventListener('click', () => {
    state.currentMission = pickRandomMission(state.currentMission?.id);
    renderCurrentMissionText();
    showToast('🎲 ¡Nuevo reto gracioso asignado!');
  });
  $('#btn-mission-open-cam').addEventListener('click', startMissionCamera);
  $('#btn-mission-cam-back').addEventListener('click', () => {
    stopMissionCamera();
    showMissionStep('mission-step-reveal');
  });
  $('#btn-mission-flip').addEventListener('click', () => {
    state.missionFacingMode = state.missionFacingMode === 'environment' ? 'user' : 'environment';
    startMissionCamera();
  });
  $('#btn-mission-timer').addEventListener('click', () => {
    const opts = [0, 3, 5];
    state.missionTimerSec = opts[(opts.indexOf(state.missionTimerSec) + 1) % opts.length];
    $('#mission-timer-label').textContent = `${state.missionTimerSec}s`;
  });
  $('#btn-mission-snap').addEventListener('click', snapMissionPhoto);
  $('#mission-file-input').addEventListener('change', (e) => handleMissionFileSelected(e.target.files[0]));
  $('#mission-file-fallback').addEventListener('change', (e) => handleMissionFileSelected(e.target.files[0]));
  $('#btn-mission-publish').addEventListener('click', publishMissionPhoto);
  $('#btn-mission-download').addEventListener('click', () => {
    if (state.missionCapturedDataUrl) {
      downloadDataUrl(state.missionCapturedDataUrl, `mision-${state.selectedCycle?.id || 'cole'}.jpg`);
      showToast('📥 Foto de misión descargada');
    }
  });
  $('#btn-mission-share').addEventListener('click', () => {
    if (state.missionCapturedDataUrl) {
      shareImage(
        state.missionCapturedDataUrl,
        state.config.eventTitle,
        `¡Misión cumplida por ${state.selectedCycle?.name || 'nuestro ciclo'}! 🎄`
      );
    }
  });
  $('#btn-mission-retake').addEventListener('click', () => showMissionStep('mission-step-reveal'));

  // Selfie
  $$('.dock-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.dock;
      $$('.dock-tab').forEach((t) => t.classList.toggle('active', t === tab));
      ['face', 'frame', 'mood'].forEach((k) => {
        $(`#dock-panel-${k}`).classList.toggle('hidden', k !== target);
      });
    });
  });

  $('#btn-selfie-flip').addEventListener('click', () => {
    state.selfieFacingMode = state.selfieFacingMode === 'user' ? 'environment' : 'user';
    startSelfieCamera();
  });
  $('#btn-selfie-timer').addEventListener('click', () => {
    const opts = [0, 3, 5];
    state.selfieTimerSec = opts[(opts.indexOf(state.selfieTimerSec) + 1) % opts.length];
    $('#selfie-timer-label').textContent = `${state.selfieTimerSec}s`;
  });
  $('#btn-selfie-snow').addEventListener('click', () => {
    state.selfieSnow = !state.selfieSnow;
    $('#btn-selfie-snow').classList.toggle('active', state.selfieSnow);
  });
  $('#btn-selfie-manual').addEventListener('click', () => {
    setSelfieManualMode(!state.selfieManualMode);
  });
  $('#selfie-manual-scale').addEventListener('input', (e) => {
    state.selfieManualPos.scale = parseFloat(e.target.value) || 1;
  });
  const onSelfieUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => loadStaticImageToSelfie(reader.result);
    reader.readAsDataURL(file);
    e.target.value = '';
  };
  $('#selfie-upload-input').addEventListener('change', onSelfieUpload);
  $('#selfie-upload-fallback').addEventListener('change', onSelfieUpload);
  $('#btn-selfie-retry-cam').addEventListener('click', startSelfieCamera);
  $('#btn-selfie-back-live').addEventListener('click', startSelfieCamera);
  $('#btn-selfie-demo').addEventListener('click', () => {
    loadStaticImageToSelfie(generateDemoPortraitDataUrl());
  });
  $('#btn-selfie-snap').addEventListener('click', snapSelfie);
  $('#btn-selfie-publish').addEventListener('click', publishSelfiePhoto);
  $('#btn-selfie-download').addEventListener('click', () => {
    if (state.selfieCapturedDataUrl) {
      downloadDataUrl(state.selfieCapturedDataUrl, 'selfie-navidad-cole.jpg');
      showToast('📥 Selfie descargado');
    }
  });
  $('#btn-selfie-share').addEventListener('click', () => {
    if (state.selfieCapturedDataUrl) {
      shareImage(state.selfieCapturedDataUrl, state.config.eventTitle, '¡Mi selfie navideño del cole! 🎅🎄');
    }
  });
  setupManualDragOnSelfie();

  // Muro & Lightbox & Proyector
  $('#btn-wall-refresh').addEventListener('click', async () => {
    await refreshPhotos();
    showToast('🔄 Muro actualizado');
  });
  $('#btn-lightbox-download').addEventListener('click', () => {
    if (state.lightboxPhoto) {
      downloadDataUrl(state.lightboxPhoto.imageUrl, `${state.lightboxPhoto.id}.jpg`);
    }
  });
  $('#btn-lightbox-share').addEventListener('click', () => {
    if (state.lightboxPhoto) {
      shareImage(state.lightboxPhoto.imageUrl, state.config.eventTitle, state.lightboxPhoto.caption || '¡Feliz Navidad! 🎄');
    }
  });
  $('#btn-open-projector').addEventListener('click', openProjector);
  $('#btn-proj-close').addEventListener('click', closeProjector);
  $('#btn-proj-prev').addEventListener('click', () => {
    state.projectorIndex = (state.projectorIndex - 1 + state.photos.length) % state.photos.length;
    renderProjectorSlide();
  });
  $('#btn-proj-next').addEventListener('click', () => {
    state.projectorIndex = (state.projectorIndex + 1) % state.photos.length;
    renderProjectorSlide();
  });
  $('#btn-proj-pause').addEventListener('click', () => {
    state.projectorPaused = !state.projectorPaused;
    $('#btn-proj-pause').textContent = state.projectorPaused ? '▶ Reanudar' : '⏸ Pausar';
  });

  // Panel de Organizador
  $('#admin-pin-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const entered = $('#admin-pin-input').value.trim();
    const expected = String(state.config.adminPin || '2026').trim();
    if (entered === expected) {
      state.adminUnlocked = true;
      $('#admin-pin-error').classList.add('hidden');
      $('#admin-pin-input').value = '';
      $('#admin-lock-screen').classList.add('hidden');
      $('#admin-panel-content').classList.remove('hidden');
      renderAdminPanel();
    } else {
      $('#admin-pin-error').classList.remove('hidden');
    }
  });

  $('#btn-admin-lock').addEventListener('click', () => {
    state.adminUnlocked = false;
    $('#admin-panel-content').classList.add('hidden');
    $('#admin-lock-screen').classList.remove('hidden');
  });

  $('#admin-share-url').addEventListener('input', (e) => {
    state.shareUrl = e.target.value;
  });
  $('#btn-share-whatsapp').addEventListener('click', () => {
    const url = getShareableAppUrl();
    const msg = `🎄 ¡Ho, ho, ho! Tenéis una misión secreta para la ${state.config.eventTitle} de ${state.config.schoolName}. Entrad aquí, elegid vuestro ciclo y probad los filtros de selfie navideños 🎅📸:\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });
  $('#btn-copy-url').addEventListener('click', async () => {
    const url = getShareableAppUrl();
    try {
      await navigator.clipboard.writeText(url);
      showToast('📋 Enlace copiado al portapapeles');
    } catch {
      showToast(url);
    }
  });

  $('#btn-save-general').addEventListener('click', async () => {
    state.config.schoolName = $('#cfg-school-name').value.trim() || 'CEIP La Paz';
    state.config.eventTitle = $('#cfg-event-title').value.trim() || 'Comida de Navidad';
    state.config.welcomeSubtitle = $('#cfg-welcome-subtitle').value.trim() || DEFAULT_CONFIG.welcomeSubtitle;
    state.config.adminPin = $('#cfg-admin-pin').value.trim() || '2026';
    await persistConfig('💾 Datos del colegio guardados');
  });

  $$('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const preset = SCHOOL_PRESETS[btn.dataset.preset];
      if (!preset) return;
      state.config.cycles = structuredClone(preset.cycles);
      await persistConfig(`✨ Plantilla "${preset.label}" cargada`);
    });
  });

  $('#form-add-cycle').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#new-cycle-name').value.trim();
    if (!name) return;
    state.config.cycles.push({
      id: `c_${Date.now().toString(36)}`,
      name,
      emoji: $('#new-cycle-emoji').value || '🎄',
      color: $('#new-cycle-color').value || '#C81E3B'
    });
    $('#new-cycle-name').value = '';
    await persistConfig(`➕ Grupo "${name}" añadido`);
  });

  $('#form-add-mission').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = $('#new-mission-title').value.trim();
    const text = $('#new-mission-text').value.trim();
    if (!title || !text) return;
    state.config.missions.unshift({
      id: `m_${Date.now().toString(36)}`,
      title,
      text
    });
    $('#new-mission-title').value = '';
    $('#new-mission-text').value = '';
    await persistConfig('🎭 Nueva misión añadida');
  });

  $('#btn-save-supabase').addEventListener('click', async () => {
    const url = $('#cfg-sb-url').value.trim();
    const key = $('#cfg-sb-key').value.trim();
    storage.saveCloudCreds(url, key);
    await storage.init();
    updateSyncStatusPill();
    $('#admin-storage-mode').textContent = storage.getModeLabel();
    if (storage.mode === 'supabase') {
      await storage.saveConfig(state.config);
      await refreshPhotos();
      showToast('☁️ ¡Conectado a Supabase en directo!');
    } else if (!url && !key) {
      showToast('🔌 Credenciales borradas');
    } else {
      showToast('⚠️ No se pudo conectar. Revisa URL, clave y el SQL de tablas.');
    }
  });

  $('#btn-copy-sql').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SQL_SNIPPET);
      showToast('📋 SQL de tablas copiado al portapapeles');
    } catch {
      alert(SUPABASE_SQL_SNIPPET);
    }
  });

  $('#btn-clear-all-photos').addEventListener('click', async () => {
    if (!confirm('¿Seguro que quieres borrar TODAS las fotos del Muro Navideño?')) return;
    await storage.clearAllPhotos();
    await refreshPhotos();
    showToast('🧹 Muro vaciado por completo');
  });
}

// ==================== ARRANQUE ====================

async function init() {
  startAmbientSnow();
  bindEvents();

  await storage.init();
  updateSyncStatusPill();

  storage.on((eventType) => {
    if (eventType === 'refresh_photos' || eventType === 'poll_tick') {
      refreshPhotos();
    } else if (eventType === 'refresh_config') {
      refreshConfig();
    }
  });

  await refreshConfig();
  await refreshPhotos();
  renderFilterDock();
}

init();
