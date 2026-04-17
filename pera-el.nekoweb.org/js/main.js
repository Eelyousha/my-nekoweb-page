// ─── SCROLL REVEAL ───────────────────────────────────
function initReveal() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e, i) => {
      if (e.isIntersecting) {
        setTimeout(() => e.target.classList.add('visible'), i * 60);
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

// ─── POSTS ────────────────────────────────────────────
// Добавить пост: отредактируй data/posts.json
function renderPost(post) {
  const article = document.createElement('article');
  article.className = 'entry';

  const accent = document.createElement('div');
  accent.className = 'entry-accent';

  const meta = document.createElement('div');
  meta.className = 'entry-meta';

  const date = document.createElement('span');
  date.textContent = post.date;

  const tag = document.createElement('span');
  tag.className = 'entry-tag';
  tag.textContent = post.tag;

  meta.appendChild(date);
  meta.appendChild(tag);

  const title = document.createElement('h2');
  title.className = 'entry-title';
  title.textContent = post.title;

  const excerpt = document.createElement('p');
  excerpt.className = 'entry-excerpt';
  excerpt.textContent = post.excerpt;

  article.appendChild(accent);
  article.appendChild(meta);
  article.appendChild(title);
  article.appendChild(excerpt);

  // Wrap in link if href provided
  if (post.href) {
    const link = document.createElement('a');
    link.href = post.href;
    link.appendChild(article);
    return link;
  }

  return article;
}

async function loadPosts() {
  const container = document.getElementById('entries-list');
  if (!container) return;

  try {
    const res = await fetch('data/posts.json');
    if (!res.ok) throw new Error(res.status);
    const posts = await res.json();
    posts.forEach(post => container.appendChild(renderPost(post)));
  } catch {
    container.innerHTML = '<p class="entry-excerpt">Не удалось загрузить посты.</p>';
  }
}

// ─── NAV ACTIVE LINK ──────────────────────────────────
function initNav() {
  document.querySelectorAll('nav a').forEach(link => {
    link.addEventListener('click', () => {
      document.querySelectorAll('nav a').forEach(l => l.classList.remove('active'));
      link.classList.add('active');
    });
  });
}

// ─── BUTTON SOUND ─────────────────────────────────────
function initButtonSound() {
  const snd = new Audio('sounds/button_press_sound_compressed.mp3');
  document.querySelectorAll('.btn88, .deck-controls .deck-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      snd.currentTime = 0;
      snd.play().catch(() => {});
    });
  });
}

// ─── INIT ─────────────────────────────────────────────
// Динамический импорт с меткой времени — sub-модули тоже не кешируются
const _v = Date.now();
const [{ initGuestbook }, { initPlayer }] = await Promise.all([
  import(`./guestbook.js?v=${_v}`),
  import(`./player.js?v=${_v}`),
]);

loadPosts().then(initReveal);
initPlayer();
initNav();
initGuestbook();
initButtonSound();
