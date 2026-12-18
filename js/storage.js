/**
 * Capa de almacenamiento inteligente con 3 modos automáticos:
 * 1) Supabase REST (si se configura URL + Anon Key -> ideal para web estática pública con muro en directo)
 * 2) Servidor Backend propio (/api/...) (Node.js server.js o PowerShell iniciar-servidor.ps1)
 * 3) Modo Local Navegador (IndexedDB + localStorage + BroadcastChannel -> funciona 100% offline/demo)
 */

import { DEFAULT_CONFIG } from './defaults.js';

const LOCAL_CONFIG_KEY = 'navidad_cole_config_v1';
const LOCAL_CLOUD_KEY = 'navidad_cole_cloud_v1';
const IDB_NAME = 'NavidadColeDB';
const IDB_STORE = 'photos';

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAllPhotos() {
  try {
    const db = await openIDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function idbPutPhoto(photo) {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(photo);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDeletePhoto(id) {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbClearPhotos() {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Comprime un dataURL de imagen para que las subidas desde móviles sean rápidas y ligeras.
 */
export function compressDataUrl(dataUrl, maxSide = 1280, quality = 0.84) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxSide || height > maxSide) {
        const ratio = Math.min(maxSide / width, maxSide / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export class StorageClient {
  constructor() {
    this.mode = 'local'; // 'backend' | 'supabase' | 'local'
    this.serverType = null;
    this.supabaseUrl = '';
    this.supabaseKey = '';
    this.listeners = new Set();
    this.eventSource = null;
    this.pollTimer = null;
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('navidad_cole_sync') : null;

    if (this.channel) {
      this.channel.onmessage = (ev) => {
        if (ev.data && ev.data.type) {
          this.emit(ev.data.type, ev.data.payload);
        }
      };
    }
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(type, payload) {
    for (const fn of this.listeners) {
      try { fn(type, payload); } catch (_) {}
    }
  }

  getCloudCreds() {
    try {
      const saved = JSON.parse(localStorage.getItem(LOCAL_CLOUD_KEY) || '{}');
      return {
        supabaseUrl: (saved.supabaseUrl || DEFAULT_CONFIG.supabaseUrl || '').trim().replace(/\/+$/, ''),
        supabaseKey: (saved.supabaseKey || DEFAULT_CONFIG.supabaseKey || '').trim()
      };
    } catch {
      return {
        supabaseUrl: (DEFAULT_CONFIG.supabaseUrl || '').trim().replace(/\/+$/, ''),
        supabaseKey: (DEFAULT_CONFIG.supabaseKey || '').trim()
      };
    }
  }

  saveCloudCreds(url, key) {
    const cleanUrl = (url || '').trim().replace(/\/+$/, '');
    const cleanKey = (key || '').trim();
    localStorage.setItem(LOCAL_CLOUD_KEY, JSON.stringify({ supabaseUrl: cleanUrl, supabaseKey: cleanKey }));
    this.supabaseUrl = cleanUrl;
    this.supabaseKey = cleanKey;
  }

  async init() {
    const creds = this.getCloudCreds();
    this.supabaseUrl = creds.supabaseUrl;
    this.supabaseKey = creds.supabaseKey;

    // 1. Si hay credenciales de Supabase configuradas, comprobar conectividad
    if (this.supabaseUrl && this.supabaseKey) {
      try {
        const ok = await this.pingSupabase();
        if (ok) {
          this.mode = 'supabase';
          this.startPolling(4000);
          return this.mode;
        }
      } catch (_) {}
    }

    // 2. Comprobar si existe nuestro backend (/api/health)
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok) {
            this.mode = 'backend';
            this.serverType = data.mode || 'server';
            if (this.serverType === 'node-server' && typeof EventSource !== 'undefined') {
              this.connectSSE();
            } else {
              this.startPolling(3500);
            }
            return this.mode;
          }
        }
      } catch (_) {}
    }

    // 3. Fallback local IndexedDB + BroadcastChannel
    this.mode = 'local';
    return this.mode;
  }

  connectSSE() {
    if (this.eventSource) this.eventSource.close();
    try {
      const es = new EventSource('/api/stream');
      es.addEventListener('photo_added', (e) => this.emit('refresh_photos', JSON.parse(e.data)));
      es.addEventListener('photo_reacted', (e) => this.emit('refresh_photos', JSON.parse(e.data)));
      es.addEventListener('photo_deleted', (e) => this.emit('refresh_photos', JSON.parse(e.data)));
      es.addEventListener('photos_cleared', () => this.emit('refresh_photos', {}));
      es.addEventListener('config_updated', () => this.emit('refresh_config', {}));
      this.eventSource = es;
    } catch (_) {
      this.startPolling(4000);
    }
  }

  startPolling(ms = 4000) {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      if (!document.hidden) {
        this.emit('poll_tick', {});
      }
    }, ms);
  }

  getModeLabel() {
    if (this.mode === 'supabase') return 'Nube en directo (Supabase)';
    if (this.mode === 'backend') return 'Servidor en directo';
    return 'Modo local (este dispositivo)';
  }

  // ---- SUPABASE HELPERS ----
  sbHeaders() {
    const headers = {
      'apikey': this.supabaseKey,
      'Content-Type': 'application/json'
    };
    // Solo añadir Bearer si es un JWT anon clásico (las claves nuevas sb_publishable_ solo usan apikey)
    if (this.supabaseKey && this.supabaseKey.startsWith('eyJ')) {
      headers['Authorization'] = `Bearer ${this.supabaseKey}`;
    }
    return headers;
  }

  async pingSupabase() {
    const res = await fetch(`${this.supabaseUrl}/rest/v1/navidad_photos?select=id&limit=1`, {
      headers: this.sbHeaders()
    });
    return res.ok;
  }

  // ---- CONFIG ----
  async loadConfig() {
    const fallback = structuredClone(DEFAULT_CONFIG);
    let loaded = null;

    if (this.mode === 'supabase') {
      try {
        const res = await fetch(`${this.supabaseUrl}/rest/v1/navidad_config?id=eq.main&select=data`, {
          headers: this.sbHeaders()
        });
        if (res.ok) {
          const rows = await res.json();
          if (rows[0] && rows[0].data) loaded = rows[0].data;
        }
      } catch (_) {}
    } else if (this.mode === 'backend') {
      try {
        const res = await fetch('/api/config', { cache: 'no-store' });
        if (res.ok) {
          const body = await res.json();
          if (body.config) loaded = body.config;
        }
      } catch (_) {}
    }

    if (!loaded) {
      try {
        const raw = localStorage.getItem(LOCAL_CONFIG_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (_) {}
    }

    const merged = {
      ...fallback,
      ...(loaded || {}),
      cycles: Array.isArray(loaded?.cycles) && loaded.cycles.length ? loaded.cycles : fallback.cycles,
      missions: Array.isArray(loaded?.missions) && loaded.missions.length ? loaded.missions : fallback.missions,
      supabaseUrl: this.supabaseUrl || loaded?.supabaseUrl || '',
      supabaseKey: this.supabaseKey || loaded?.supabaseKey || ''
    };
    return merged;
  }

  async saveConfig(config) {
    const toStore = { ...config };
    localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(toStore));

    if (this.mode === 'supabase') {
      await fetch(`${this.supabaseUrl}/rest/v1/navidad_config`, {
        method: 'POST',
        headers: { ...this.sbHeaders(), 'Prefer': 'resolution=merge-duplicates' },
        body: JSON.stringify({ id: 'main', data: toStore })
      });
    } else if (this.mode === 'backend') {
      await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toStore)
      });
    }

    if (this.channel) {
      this.channel.postMessage({ type: 'refresh_config', payload: {} });
    }
    return toStore;
  }

  // ---- PHOTOS ----
  async loadPhotos() {
    if (this.mode === 'supabase') {
      try {
        const res = await fetch(
          `${this.supabaseUrl}/rest/v1/navidad_photos?select=*&order=created_at.desc&limit=120`,
          { headers: this.sbHeaders() }
        );
        if (res.ok) {
          const rows = await res.json();
          return rows.map((r) => ({
            id: r.id,
            type: r.type || 'mission',
            cycleId: r.cycle_id || '',
            cycleName: r.cycle_name || 'Claustro',
            cycleEmoji: r.cycle_emoji || '🎄',
            cycleColor: r.cycle_color || '#C81E3B',
            missionText: r.mission_text || '',
            filterName: r.filter_name || '',
            caption: r.caption || '',
            author: r.author || '',
            imageUrl: r.image_data,
            createdAt: r.created_at || Date.now(),
            reactions: r.reactions || { heart: 0, laugh: 0, cheers: 0, tree: 0 }
          }));
        }
      } catch (_) {}
    }

    if (this.mode === 'backend') {
      try {
        const res = await fetch('/api/photos', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          return Array.isArray(data.photos) ? data.photos : [];
        }
      } catch (_) {}
    }

    return await idbGetAllPhotos();
  }

  async addPhoto(payload) {
    const compressed = await compressDataUrl(payload.imageDataUrl, 1200, 0.84);

    if (this.mode === 'supabase') {
      const id = `foto_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const row = {
        id,
        type: payload.type || 'mission',
        cycle_id: payload.cycleId || '',
        cycle_name: payload.cycleName || 'Claustro',
        cycle_emoji: payload.cycleEmoji || '🎄',
        cycle_color: payload.cycleColor || '#C81E3B',
        mission_text: payload.missionText || '',
        filter_name: payload.filterName || '',
        caption: payload.caption || '',
        author: payload.author || '',
        image_data: compressed,
        created_at: Date.now(),
        reactions: { heart: 0, laugh: 0, cheers: 0, tree: 0 }
      };
      const res = await fetch(`${this.supabaseUrl}/rest/v1/navidad_photos`, {
        method: 'POST',
        headers: { ...this.sbHeaders(), 'Prefer': 'return=representation' },
        body: JSON.stringify(row)
      });
      if (!res.ok) throw new Error('Error subiendo foto a Supabase');
      return {
        ...payload,
        id,
        imageUrl: compressed,
        createdAt: row.created_at,
        reactions: row.reactions
      };
    }

    if (this.mode === 'backend') {
      const res = await fetch('/api/photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, imageDataUrl: compressed })
      });
      if (!res.ok) throw new Error('Error guardando la foto en el servidor');
      const data = await res.json();
      return data.photo;
    }

    const photo = {
      id: `foto_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      type: payload.type === 'selfie' ? 'selfie' : 'mission',
      cycleId: payload.cycleId || '',
      cycleName: payload.cycleName || 'Claustro',
      cycleEmoji: payload.cycleEmoji || '🎄',
      cycleColor: payload.cycleColor || '#C81E3B',
      missionText: payload.missionText || '',
      filterName: payload.filterName || '',
      caption: payload.caption || '',
      author: payload.author || '',
      imageUrl: compressed,
      createdAt: Date.now(),
      reactions: { heart: 0, laugh: 0, cheers: 0, tree: 0 }
    };
    await idbPutPhoto(photo);
    if (this.channel) this.channel.postMessage({ type: 'refresh_photos', payload: photo });
    return photo;
  }

  async reactPhoto(id, emoji) {
    if (this.mode === 'supabase') {
      const photos = await this.loadPhotos();
      const target = photos.find((p) => p.id === id);
      if (!target) return null;
      const next = {
        heart: 0, laugh: 0, cheers: 0, tree: 0,
        ...(target.reactions || {})
      };
      next[emoji] = (next[emoji] || 0) + 1;
      await fetch(`${this.supabaseUrl}/rest/v1/navidad_photos?id=eq.${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: this.sbHeaders(),
        body: JSON.stringify({ reactions: next })
      });
      return next;
    }

    if (this.mode === 'backend') {
      const res = await fetch(`/api/photos/${encodeURIComponent(id)}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji })
      });
      if (res.ok) {
        const data = await res.json();
        return data.reactions;
      }
      return null;
    }

    const photos = await idbGetAllPhotos();
    const target = photos.find((p) => p.id === id);
    if (!target) return null;
    target.reactions = { heart: 0, laugh: 0, cheers: 0, tree: 0, ...(target.reactions || {}) };
    target.reactions[emoji] = (target.reactions[emoji] || 0) + 1;
    await idbPutPhoto(target);
    if (this.channel) this.channel.postMessage({ type: 'refresh_photos', payload: { id } });
    return target.reactions;
  }

  async deletePhoto(id) {
    if (this.mode === 'supabase') {
      await fetch(`${this.supabaseUrl}/rest/v1/navidad_photos?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: this.sbHeaders()
      });
      return;
    }
    if (this.mode === 'backend') {
      await fetch(`/api/photos/${encodeURIComponent(id)}`, { method: 'DELETE' });
      return;
    }
    await idbDeletePhoto(id);
    if (this.channel) this.channel.postMessage({ type: 'refresh_photos', payload: { id } });
  }

  async clearAllPhotos() {
    if (this.mode === 'supabase') {
      await fetch(`${this.supabaseUrl}/rest/v1/navidad_photos?id=neq.none`, {
        method: 'DELETE',
        headers: this.sbHeaders()
      });
      return;
    }
    if (this.mode === 'backend') {
      await fetch('/api/photos', { method: 'DELETE' });
      return;
    }
    await idbClearPhotos();
    if (this.channel) this.channel.postMessage({ type: 'refresh_photos', payload: {} });
  }
}
