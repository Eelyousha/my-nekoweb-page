// ─── YOUTUBE PLAYER ──────────────────────────────────
// Управляет кассетным деком через YouTube IFrame API.
// Альбомы (плейлисты) хранятся в data/albums.json

import { tapeColors } from './tape-colors.js';

let player          = null;
let progressInterval = null;
let isSeeking       = false;
let currentAlbum    = null;
let tapeSnd         = null;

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
  if (!player?.getVideoData) return;
  const data   = player.getVideoData();
  const idx    = player.getPlaylistIndex?.() ?? 0;
  const artist = currentAlbum?.artist?.toUpperCase() ?? 'ARTIST';

  const labelEl = document.getElementById('deck-track-label');
  const nameEl  = document.getElementById('deck-track-name');
  if (labelEl) labelEl.textContent = `TRACK ${String(idx + 1).padStart(2, '0')} / ${artist}`;
  if (nameEl && data.title) nameEl.textContent = `▶ ${data.title}`;
}

// ─── ПРОГРЕСС ────────────────────────────────────────

function startProgressLoop() {
  clearInterval(progressInterval);
  const seekEl = document.getElementById('deck-seek');
  const timeEl = document.getElementById('deck-time');

  progressInterval = setInterval(() => {
    if (!player || isSeeking) return;
    const cur = player.getCurrentTime?.() ?? 0;
    const dur = player.getDuration?.()    ?? 0;

    if (seekEl && dur > 0) {
      seekEl.max   = dur;
      seekEl.value = cur;
      setRangeFill(seekEl, (cur / dur) * 100);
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
    if (player.getPlayerState() === YT.PlayerState.PLAYING) {
      player.pauseVideo();
    } else {
      player.playVideo();
    }
  });

  rewBtn?.addEventListener('click',  () => player.previousVideo());
  ffBtn?.addEventListener('click',   () => player.nextVideo());
  stopBtn?.addEventListener('click', () => {
    player.stopVideo();
    player.seekTo(0, true);
  });

  seekEl?.addEventListener('input', () => {
    isSeeking = true;
    setRangeFill(seekEl, (seekEl.value / seekEl.max) * 100);
    const timeEl = document.getElementById('deck-time');
    if (timeEl) timeEl.textContent = `${formatTime(+seekEl.value)} / ${formatTime(+seekEl.max)}`;
  });
  seekEl?.addEventListener('change', () => {
    player.seekTo(+seekEl.value, true);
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
      player?.setVolume(volValue);
    }

    function startDrag(cx, cy) {
      dragging = true; startAngle = knobAngle(cx, cy); startVol = volValue;
    }
    function moveDrag(cx, cy) {
      if (!dragging) return;
      let delta = knobAngle(cx, cy) - startAngle;
      // Обработка перехода через ±180°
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

// ─── СИНХРОНИЗАЦИЯ СОСТОЯНИЯ ─────────────────────────

function onStateChange(e) {
  const { PLAYING, ENDED, UNSTARTED } = YT.PlayerState;
  const playing = e.data === PLAYING;

  setReelState(playing);

  const playBtn = document.getElementById('deck-play');
  if (playBtn) playBtn.textContent = playing ? '⏸ PAUSE' : '▶ PLAY';

  const stopBtn = document.getElementById('deck-stop');
  if (stopBtn) stopBtn.classList.toggle('active', e.data === ENDED || e.data === UNSTARTED);

  if (playing) updateTrackDisplay();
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
    return [{ title: 'The Mix', artist: 'Deftones', playlist_id: 'PLO4Rn7oLUrP_Ho62jJLqSvW4_dzfM2B7F', color: '#C45070' }];
  }
}

function selectAlbum(album, cardEl) {
  // Звук вставки/извлечения кассеты
  if (tapeSnd) { tapeSnd.currentTime = 0; tapeSnd.play().catch(() => {}); }

  // Обновляем активную карточку
  document.querySelectorAll('.tape-card').forEach(c => c.classList.remove('active'));
  cardEl.classList.add('active');
  currentAlbum = album;

  // Красим плеер в цвет выбранной кассеты
  applyTapeColor(album.color);

  // Сброс дисплея
  const labelEl = document.getElementById('deck-track-label');
  const nameEl  = document.getElementById('deck-track-name');
  if (labelEl) labelEl.textContent = `TRACK 01 / ${album.artist.toUpperCase()}`;
  if (nameEl)  nameEl.textContent  = '▶ загружаю...';

  // Загружаем новый плейлист (если плеер уже готов)
  if (player?.loadPlaylist) {
    player.loadPlaylist({ listType: 'playlist', list: album.playlist_id });
  }
}

function renderShelf(albums) {
  const shelf = document.getElementById('deck-shelf');
  if (!shelf) return;

  albums.forEach((album, i) => {
    // Если цвет не задан в albums.json — берём из пресета по позиции
    album.color ??= tapeColors[i % tapeColors.length];

    const card = document.createElement('div');
    card.className = `tape-card${i === 0 ? ' active' : ''}`;

    const shell = document.createElement('div');
    shell.className = 'tape-shell';
    const stripe = document.createElement('div');
    stripe.className = 'tape-stripe';
    stripe.style.background = album.color;
    const info = document.createElement('div');
    info.className = 'tape-info';
    const artist = document.createElement('span');
    artist.className = 'tape-label-artist';
    artist.textContent = album.artist;
    const title = document.createElement('span');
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

  // Применяем цвет первого альбома сразу
  applyTapeColor(albums[0]?.color);
}

// ─── ИНИЦИАЛИЗАЦИЯ ───────────────────────────────────

export async function initPlayer() {
  tapeSnd = new Audio('sounds/tape_insert_eject_short.mp3');

  // Загружаем список альбомов и рендерим полку
  const albums = await loadAlbums();
  currentAlbum = albums[0] ?? null;
  renderShelf(albums);

  // Выравниваем shelf и правую панель по высоте дека
  requestAnimationFrame(() => {
    const deckEl      = document.querySelector('.deck');
    const shelfEl     = document.querySelector('.tape-shelf-panel');
    const rightEl     = document.querySelector('.deck-right-panel');
    if (!deckEl) return;
    const h = deckEl.offsetHeight;
    if (shelfEl) shelfEl.style.maxHeight = h + 'px';
    if (rightEl) rightEl.style.height    = h + 'px';
  });

  // Скрытый контейнер для YouTube iframe
  const container = document.createElement('div');
  container.id = 'yt-player';
  container.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;left:-9999px;top:-9999px';
  document.body.appendChild(container);

  setReelState(false);

  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);

  // Глобальный коллбэк — требование YouTube API
  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player('yt-player', {
      height: 1,
      width:  1,
      playerVars: {
        listType: 'playlist',
        list:     currentAlbum?.playlist_id ?? '',
        autoplay: 0,
        controls: 0,
      },
      events: {
        onReady(e) {
          e.target.setVolume(72);
          wireControls();
          startProgressLoop();
        },
        onStateChange,
      },
    });
  };
}
