# CLAUDE.md — nekoweb_pera-el

Personal website for pera-el.nekoweb.org. Static site, no build step, hosted on Nekoweb.

## Development

**Local server required** — ES modules and `fetch()` do not work over `file://`:
```bash
cd pera-el.nekoweb.org
python -m http.server 8000   # then open http://localhost:8000
```

**Deploy** — upload contents of `pera-el.nekoweb.org/` to Nekoweb manually.

## File structure

```
pera-el.nekoweb.org/
  index.html               # single page, all sections
  css/style.css            # all styles; injected with ?v=Date.now() to bust cache
  js/
    main.js                # entry point; top-level await; dynamic imports with ?v=
    player.js              # deck UI orchestrator (shelf, controls, progress loop)
    backends.js            # YouTubeBackend + LocalAudioBackend (shared interface)
    guestbook.js           # Supabase guestbook
    tape-colors.js         # 100-color preset for auto-assigning cassette colors
  data/
    albums.json            # album list; each entry has type: "youtube" | "local"
    posts.json             # blog posts rendered into #entries-list
    local-tracks.json      # static manifest: folder name → array of filenames
  sounds/
    songs/                 # local audio; subfolders named "YEAR - ALBUM [opus]"
    *.mp3                  # UI sounds (button click, tape insert)
  img/
    avatar.png
    favicon.svg
```

## Tech stack

- Vanilla HTML / CSS / JS — no framework, no bundler
- ES modules (`type="module"`) with dynamic imports
- YouTube IFrame API (global `onYouTubeIframeAPIReady`, hidden 1×1 iframe)
- HTML5 Audio API for local `.opus` files
- Supabase JS client for guestbook (loaded via CDN)

## Cache busting

CSS is injected via a script tag (not a static `<link>`):
```js
var l = document.createElement('link');
l.href = 'css/style.css?v=' + Date.now();
document.head.appendChild(l);
```
All dynamic JS imports also append `?v=Date.now()`. Never use a plain static `<link rel="stylesheet">` or static `import` for these files.

## CSS conventions

- All theming via custom properties defined on `:root`
- `--tape-color` — set on `.player-layout` by JS when a cassette is selected; cascades to all deck elements (buttons, reels, display, range fill)
- Palette vars: `--c1` through `--c5`, `--ink`, `--panel`, `--mono`
- `color-mix(in srgb, var(--tape-color) N%, ...)` used for dimmed variants
- No preprocessor; plain CSS with logical grouping by component

## Player architecture

Two backends share the same duck-typed interface (`js/backends.js`):

| Method | Purpose |
|--------|---------|
| `load(album, manifest)` | Load album/playlist |
| `play() / pause() / stop()` | Transport |
| `seekTo(s)` | Seek to seconds |
| `setVolume(0–100)` | Volume |
| `nextTrack() / prevTrack()` | Track navigation |
| `getCurrentTime() / getDuration()` | Progress |
| `isPlaying()` | State query |
| `getTrackInfo()` | `{ artist, title, index, total }` |
| `onStateChange` / `onTrackChange` | Callbacks assigned by `player.js` |

`player.js` holds `activeBackend` and switches it on cassette click based on `album.type`.

## Albums data model

```jsonc
// data/albums.json
[
  { "type": "youtube", "title": "...", "artist": "...", "playlist_id": "PL..." },
  { "type": "local",   "title": "...", "artist": "...", "folder": "YEAR - ALBUM [opus]" }
]
```

Local album `folder` must match a key in `data/local-tracks.json`. Colors are optional — auto-assigned from `tapeColors` preset by index if absent.

## Local audio files

Path pattern: `sounds/songs/{folder}/{filename}`  
Folder name format: `YEAR - ALBUM NAME [opus]`  
Track filename format: `NN. Track Name.opus`  
Both folder and filename are `encodeURIComponent`-encoded when building the `Audio.src`.

## Key UI elements

| ID / class | Role |
|------------|------|
| `#deck-play` | Toggles play/pause; text changes to `⏸ PAUSE` while playing |
| `#deck-stop` | Has `.active` class when stopped; inverted fill style with `var(--c5)` |
| `#deck-rew / #deck-ff` | Prev/next track; border uses 50% `--tape-color` |
| `#deck-seek` | Range input; fill via CSS `--pct` custom property |
| `#deck-vol-knob` | Circular drag knob; `Math.atan2` angle → volume |
| `.tape-shelf-panel` | Side cassette shelf with ЛИЧНОЕ / РЕМОУТЫ tabs |
| `.rec-btn` | Decorative; `rec-blink` CSS animation (no JS) |
