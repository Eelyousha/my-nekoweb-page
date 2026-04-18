// ─── PLAYER ORCHESTRATOR ─────────────────────────────
// Manages the cassette deck UI and delegates playback
// to one of two backends (YouTube IFrame / local Audio).

import { tapeColors }                     from './tape-colors.js';
import { YouTubeBackend, LocalAudioBackend } from './backends.js';

const ytBackend    = new YouTubeBackend();
const localBackend = new LocalAudioBackend();

let activeBackend  = null;
let currentAlbum   = null;
let manifest       = null;   // data/local-tracks.json

let progressInterval = null;
let isSeeking        = false;
let tapeSnd          = null;

// ─── УТИЛИТЫ ─────────────────────────────────────────

function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = String(Math.floor(sec % 60)).padStart(2, '0');
  return `${m}:${s}`;
}

function setReelState(running) {
  document.querySelectorAll('.big-reel, .reel').forEach(r => {
    r.style.animationPlayState = running ? 'running' : 'paused';
  });
}

function setRangeFill(input, pct) {
  input.style.setProperty('--pct', `${Math.max(0, Math.min(100, pct))}%`);
}

// ─── ДИСПЛЕЙ ТРЕКА ───────────────────────────────────

function updateTrackDisplay() {
  if (!activeBackend) return;
  const info   = activeBackend.getTrackInfo();
  const artist = currentAlbum?.artist?.toUpperCase() ?? 'ARTIST';

  const labelEl = document.getElementById('deck-track-label');
  const nameEl  = document.getElementById('deck-track-name');
  if (labelEl) labelEl.textContent = `TRACK ${String(info.index + 1).padStart(2, '0')} / ${artist}`;

  if (nameEl && info.title) {
    nameEl.innerHTML = `<span class="track-text">▶ ${info.title}</span>`;
    requestAnimationFrame(() => {
      const span     = nameEl.querySelector('.track-text');
      if (!span) return;
      const overflow = span.scrollWidth - nameEl.clientWidth;
      if (overflow > 4) {
        span.style.setProperty('--marquee-w', `-${overflow + 8}px`);
        span.classList.add('scrolling');
      }
    });
  }
}

// ─── ПРОГРЕСС ────────────────────────────────────────

function startProgressLoop() {
  clearInterval(progressInterval);
  const seekEl = document.getElementById('deck-seek');
  const timeEl = document.getElementById('deck-time');

  progressInterval = setInterval(() => {
    if (!activeBackend || isSeeking) return;
    const cur = activeBackend.getCurrentTime();
    const dur = activeBackend.getDuration();

    if (seekEl) {
      if (dur > 0) seekEl.max = dur;
      const max = +seekEl.max || 1;
      seekEl.value = cur;
      setRangeFill(seekEl, (cur / max) * 100);
    }
    if (timeEl) timeEl.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
  }, 100);
}

// ─── УПРАВЛЕНИЕ ──────────────────────────────────────

function wireControls() {
  const playBtn  = document.getElementById('deck-play');
  const rewBtn   = document.getElementById('deck-rew');
  const ffBtn    = document.getElementById('deck-ff');
  const stopBtn  = document.getElementById('deck-stop');
  const seekEl   = document.getElementById('deck-seek');
  const knobEl   = document.getElementById('deck-vol-knob');
  const volLabel = document.getElementById('deck-vol-label');

  playBtn?.addEventListener('click', () => {
    if (!activeBackend) return;
    activeBackend.isPlaying() ? activeBackend.pause() : activeBackend.play();
  });

  rewBtn?.addEventListener('click',  () => activeBackend?.prevTrack());
  ffBtn?.addEventListener('click',   () => activeBackend?.nextTrack());
  stopBtn?.addEventListener('click', () => activeBackend?.stop());

  seekEl?.addEventListener('input', () => {
    isSeeking = true;
    setRangeFill(seekEl, (seekEl.value / seekEl.max) * 100);
    const timeEl = document.getElementById('deck-time');
    if (timeEl) timeEl.textContent = `${formatTime(+seekEl.value)} / ${formatTime(+seekEl.max)}`;
  });
  seekEl?.addEventListener('change', () => {
    activeBackend?.seekTo(+seekEl.value);
    isSeeking = false;
  });

  if (knobEl) {
    let volValue   = 72;
    let dragging   = false;
    let startAngle = 0;
    let startVol   = 0;
    const ind      = knobEl.querySelector('.vol-knob-indicator');

    function knobAngle(clientX, clientY) {
      const r = knobEl.getBoundingClientRect();
      return Math.atan2(
        clientY - (r.top  + r.height / 2),
        clientX - (r.left + r.width  / 2)
      ) * 180 / Math.PI;
    }

    function applyVol(v) {
      volValue = Math.max(0, Math.min(100, v));
      if (ind) ind.style.transform = `rotate(${(volValue / 100) * 270 - 135}deg)`;
      if (volLabel) volLabel.textContent = Math.round(volValue);
      activeBackend?.setVolume(volValue);
    }

    function startDrag(cx, cy) {
      dragging = true; startAngle = knobAngle(cx, cy); startVol = volValue;
    }
    function moveDrag(cx, cy) {
      if (!dragging) return;
      let delta = knobAngle(cx, cy) - startAngle;
      if (delta >  180) delta -= 360;
      if (delta < -180) delta += 360;
      applyVol(startVol + delta * (100 / 270));
    }

    knobEl.addEventListener('mousedown',  e => { startDrag(e.clientX, e.clientY); e.preventDefault(); });
    document.addEventListener('mousemove', e => moveDrag(e.clientX, e.clientY));
    document.addEventListener('mouseup',  () => { dragging = false; });

    knobEl.addEventListener('wheel', e => {
      e.preventDefault();
      applyVol(volValue - Math.sign(e.deltaY) * 3);
    }, { passive: false });

    knobEl.addEventListener('touchstart', e => {
      startDrag(e.touches[0].clientX, e.touches[0].clientY); e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchmove', e => {
      if (dragging) moveDrag(e.touches[0].clientX, e.touches[0].clientY);
    });
    document.addEventListener('touchend', () => { dragging = false; });

    applyVol(72);
  }
}

// ─── КОЛБЭКИ БЭКЕНДОВ ────────────────────────────────

function wireBackendCallbacks() {
  const playBtn = document.getElementById('deck-play');
  const stopBtn = document.getElementById('deck-stop');

  const handleState = (playing) => {
    setReelState(playing);
    if (playBtn) playBtn.textContent = playing ? '⏸ PAUSE' : '▶ PLAY';
    if (stopBtn) stopBtn.classList.toggle('active', !playing);
  };

  ytBackend.onStateChange    = handleState;
  localBackend.onStateChange = handleState;
  ytBackend.onTrackChange    = updateTrackDisplay;
  localBackend.onTrackChange = updateTrackDisplay;
}

// ─── ЦВЕТ ПЛЕЕРА ─────────────────────────────────────

function applyTapeColor(color) {
  const layout = document.querySelector('.player-layout');
  if (layout && color) layout.style.setProperty('--tape-color', color);
}

// ─── АЛЬБОМЫ / ПОЛКА ─────────────────────────────────

async function loadAlbums() {
  try {
    const res = await fetch('data/albums.json');
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } catch {
    return [{ type: 'youtube', title: 'The Mix', artist: 'Deftones', playlist_id: 'PLO4Rn7oLUrP_Ho62jJLqSvW4_dzfM2B7F', color: '#C45070' }];
  }
}

function selectAlbum(album, cardEl) {
  if (tapeSnd) { tapeSnd.currentTime = 0; tapeSnd.play().catch(() => {}); }

  document.querySelectorAll('.tape-card').forEach(c => c.classList.remove('active'));
  cardEl.classList.add('active');
  currentAlbum = album;

  applyTapeColor(album.color);

  const labelEl = document.getElementById('deck-track-label');
  const nameEl  = document.getElementById('deck-track-name');
  if (labelEl) labelEl.textContent = `TRACK 01 / ${album.artist.toUpperCase()}`;
  if (nameEl)  nameEl.textContent  = '▶ загружаю...';

  // Pause current backend before switching
  if (activeBackend) activeBackend.pause();

  activeBackend = album.type === 'local' ? localBackend : ytBackend;
  activeBackend.load(album, manifest);
}

function filterShelf(type) {
  document.querySelectorAll('#deck-shelf .tape-card').forEach(card => {
    card.style.display = card.dataset.type === type ? '' : 'none';
  });
}

function setupTabs(albums) {
  const header = document.getElementById('tape-shelf-tabs');
  if (!header) return;

  const LABELS = { local: 'ЛИЧНОЕ', youtube: 'РЕМОУТЫ' };
  const types  = [...new Set(albums.map(a => a.type))];

  const tabsEl = document.createElement('div');
  tabsEl.className = 'shelf-tabs';

  const firstType = albums[0]?.type ?? types[0];

  types.forEach(type => {
    const btn = document.createElement('button');
    btn.className   = 'shelf-tab' + (type === firstType ? ' active' : '');
    btn.textContent = LABELS[type] ?? type.toUpperCase();
    btn.addEventListener('click', () => {
      tabsEl.querySelectorAll('.shelf-tab').forEach(t => t.classList.remove('active'));
      btn.classList.add('active');
      filterShelf(type);
    });
    tabsEl.appendChild(btn);
  });

  header.appendChild(tabsEl);
  filterShelf(firstType);
}

function renderShelf(albums) {
  const shelf = document.getElementById('deck-shelf');
  if (!shelf) return;

  albums.forEach((album, i) => {
    album.color ??= tapeColors[i % tapeColors.length];

    const card = document.createElement('div');
    card.className   = `tape-card${i === 0 ? ' active' : ''}`;
    card.dataset.type = album.type;

    const shell  = document.createElement('div');
    shell.className = 'tape-shell';
    const stripe = document.createElement('div');
    stripe.className = 'tape-stripe';
    stripe.style.background = album.color;
    const info   = document.createElement('div');
    info.className = 'tape-info';
    const artist = document.createElement('span');
    artist.className = 'tape-label-artist';
    artist.textContent = album.artist;
    const title  = document.createElement('span');
    title.className = 'tape-label-title';
    title.textContent = album.title;
    info.appendChild(artist);
    info.appendChild(title);
    shell.appendChild(stripe);
    shell.appendChild(info);

    card.appendChild(shell);
    card.addEventListener('click', () => selectAlbum(album, card));
    shelf.appendChild(card);
  });

  setupTabs(albums);
  applyTapeColor(albums[0]?.color);
}

// ─── ИНИЦИАЛИЗАЦИЯ ───────────────────────────────────

export async function initPlayer() {
  tapeSnd = new Audio('sounds/tape_insert_eject_short.mp3');

  // Load both data sources in parallel
  const [albums, localManifest] = await Promise.all([
    loadAlbums(),
    fetch('data/local-tracks.json').then(r => r.json()).catch(() => ({})),
  ]);
  manifest     = localManifest;
  currentAlbum = albums[0] ?? null;

  renderShelf(albums);
  wireBackendCallbacks();

  // Set initial active backend based on first album type
  activeBackend = currentAlbum?.type === 'local' ? localBackend : ytBackend;

  requestAnimationFrame(() => {
    const deckEl  = document.querySelector('.deck');
    const shelfEl = document.querySelector('.tape-shelf-panel');
    const rightEl = document.querySelector('.deck-right-panel');
    if (!deckEl) return;
    const h = deckEl.offsetHeight;
    if (shelfEl) shelfEl.style.maxHeight = h + 'px';
    if (rightEl) rightEl.style.height    = h + 'px';
  });

  // Hidden container for YouTube iframe
  const container = document.createElement('div');
  container.id = 'yt-player';
  container.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;left:-9999px;top:-9999px';
  document.body.appendChild(container);

  setReelState(false);
  startProgressLoop();
  wireControls();

  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);

  window.onYouTubeIframeAPIReady = () => {
    const ytPlayer = new YT.Player('yt-player', {
      height: 1,
      width:  1,
      playerVars: {
        listType: 'playlist',
        list:     albums.find(a => a.type === 'youtube')?.playlist_id ?? '',
        autoplay: 0,
        controls: 0,
      },
      events: {
        onReady(e) {
          e.target.setVolume(72);
          ytBackend.init(e.target);
          // If first album is YouTube type, load it now
          if (currentAlbum?.type === 'youtube') {
            ytBackend.load(currentAlbum);
          }
        },
        onStateChange(e) { ytBackend._handleStateChange(e); },
      },
    });
  };

  // If first album is local, load it immediately (no YT needed)
  if (currentAlbum?.type === 'local') {
    localBackend.load(currentAlbum, manifest);
  }
}
