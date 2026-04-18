// ─── PLAYER BACKENDS ─────────────────────────────────
// YouTubeBackend  — wraps YouTube IFrame API
// LocalAudioBackend — wraps HTML5 Audio for local .opus files

function stripTrackName(filename) {
  return filename.replace(/^\d+\.\s*/, '').replace(/\.\w+$/, '');
}

// ─── YOUTUBE BACKEND ─────────────────────────────────

export class YouTubeBackend {
  #player = null;
  onStateChange = null;
  onTrackChange  = null;

  init(ytPlayer) {
    this.#player = ytPlayer;
  }

  load(album) {
    if (!this.#player) return;
    this.#player.stopVideo();
    // Small delay — loadPlaylist() is unreliable when called immediately after stop
    setTimeout(() => {
      this.#player?.loadPlaylist({ listType: 'playlist', list: album.playlist_id, index: 0, startSeconds: 0 });
    }, 150);
  }

  play()           { this.#player?.playVideo(); }
  pause()          { this.#player?.pauseVideo(); }
  stop()           { this.#player?.stopVideo(); this.#player?.seekTo(0, true); }
  seekTo(s)        { this.#player?.seekTo(s, true); }
  setVolume(v)     { this.#player?.setVolume(v); }
  nextTrack()      { this.#player?.nextVideo(); }
  prevTrack()      { this.#player?.previousVideo(); }
  getCurrentTime() { return this.#player?.getCurrentTime?.() ?? 0; }
  getDuration()    { return this.#player?.getDuration?.()    ?? 0; }
  isPlaying()      { return this.#player?.getPlayerState?.() === YT?.PlayerState?.PLAYING; }

  getTrackInfo() {
    const data = this.#player?.getVideoData?.() ?? {};
    const idx  = this.#player?.getPlaylistIndex?.() ?? 0;
    return { artist: '', title: data.title ?? '', index: idx, total: 0 };
  }

  // Called by player.js onStateChange event from YT
  _handleStateChange(e) {
    const playing = e.data === YT.PlayerState.PLAYING;
    this.onStateChange?.(playing);
    if (playing) this.onTrackChange?.(this.getTrackInfo());
  }
}

// ─── LOCAL AUDIO BACKEND ─────────────────────────────

export class LocalAudioBackend {
  #audio       = new Audio();
  #tracks      = [];
  #folder      = '';
  #index       = 0;
  #playing     = false;
  #loadPending = false;   // blocks the spurious pause fired by src change
  onStateChange = null;
  onTrackChange  = null;

  constructor() {
    this.#audio.addEventListener('ended', () => this.nextTrack());
    this.#audio.addEventListener('play',  () => { this.#playing = true;  this.onStateChange?.(true);  });
    this.#audio.addEventListener('pause', () => {
      if (this.#loadPending) return;   // src change in progress — not a real pause
      this.#playing = false;
      this.onStateChange?.(false);
    });
  }

  load(album, manifest) {
    this.#audio.pause();
    this.#playing = false;
    this.#folder  = album.folder ?? '';
    this.#tracks  = manifest?.[album.folder] ?? [];
    this.#loadTrack(0, false);
  }

  #loadTrack(i, autoplay = false) {
    if (!this.#tracks.length) return;
    this.#index       = i;
    this.#loadPending = true;

    const folder = encodeURIComponent(this.#folder);
    const file   = encodeURIComponent(this.#tracks[i]);
    this.#audio.src = `sounds/songs/${folder}/${file}`;
    // No explicit load() — setting src triggers browser load automatically.
    // Waiting for canplay ensures duration is valid before playback starts.

    this.onTrackChange?.(this.getTrackInfo());

    if (autoplay) {
      this.#audio.addEventListener('canplay', () => {
        this.#loadPending = false;
        this.play();
      }, { once: true });
    } else {
      this.#audio.addEventListener('loadedmetadata', () => {
        this.#loadPending = false;
      }, { once: true });
    }
  }

  play()  { this.#audio.play().catch(() => {}); }
  pause() { this.#audio.pause(); }
  stop()  { this.#audio.pause(); this.#audio.currentTime = 0; }

  seekTo(s)    { this.#audio.currentTime = s; }
  setVolume(v) { this.#audio.volume = Math.max(0, Math.min(1, v / 100)); }

  nextTrack() {
    if (this.#index < this.#tracks.length - 1) {
      this.#loadTrack(this.#index + 1, this.#playing);
    }
  }
  prevTrack() {
    // If more than 3s in, restart current track; otherwise go to previous
    if (this.#audio.currentTime > 3 || this.#index === 0) {
      this.#audio.currentTime = 0;
    } else {
      this.#loadTrack(this.#index - 1, this.#playing);
    }
  }

  getCurrentTime() { return this.#audio.currentTime; }
  getDuration()    { return isFinite(this.#audio.duration) ? this.#audio.duration : 0; }
  isPlaying()      { return this.#playing; }

  getTrackInfo() {
    return {
      artist: '',
      title:  stripTrackName(this.#tracks[this.#index] ?? ''),
      index:  this.#index,
      total:  this.#tracks.length,
    };
  }
}
