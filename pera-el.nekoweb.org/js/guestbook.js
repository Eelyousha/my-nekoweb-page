// ─── GUESTBOOK · Supabase ────────────────────────────
//
// Настройка:
//   1. Зарегистрируйся на https://supabase.com и создай проект
//   2. В редакторе SQL выполни:
//        create table guestbook (
//          id         bigserial primary key,
//          author     text not null default 'anon',
//          message    text not null,
//          created_at timestamptz not null default now()
//        );
//        alter table guestbook enable row level security;
//        create policy "public read"   on guestbook for select using (true);
//        create policy "public insert" on guestbook for insert with check (
//          length(trim(message)) > 0 and length(message) <= 300
//        );
//   3. Вставь свои значения ниже (Project Settings → API):

const SUPABASE_URL  = 'https://ohintxtberfhsiffnipn.supabase.co';
const SUPABASE_ANON = 'sb_publishable_kJihI4CHoD5bfuHFhZwnqA_gMJjO1Hw';

// ─────────────────────────────────────────────────────

const ENDPOINT = `${SUPABASE_URL}/rest/v1/guestbook`;

function supaFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: {
      'apikey': SUPABASE_ANON,
      'Authorization': `Bearer ${SUPABASE_ANON}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
}

function buildEntryEl(entry) {
  const wrap = document.createElement('div');
  wrap.className = 'gb-entry';

  const meta = document.createElement('div');
  meta.className = 'gb-meta';
  meta.textContent = `${entry.author} · ${entry.created_at.slice(0, 10)}`;

  const text = document.createElement('p');
  text.className = 'gb-text';
  text.textContent = entry.message;

  wrap.appendChild(meta);
  wrap.appendChild(text);
  return wrap;
}

async function loadEntries(container) {
  container.innerHTML = '<p class="gb-loading">загружаю...</p>';

  const res = await supaFetch(`${ENDPOINT}?order=created_at.desc&limit=20`);
  if (!res.ok) throw new Error(res.status);
  const entries = await res.json();

  container.innerHTML = '';
  if (entries.length === 0) {
    container.innerHTML = '<p class="gb-loading">Записей пока нет — будь первым!</p>';
    return;
  }
  entries.forEach(e => container.appendChild(buildEntryEl(e)));
}

export function initGuestbook() {
  const container = document.querySelector('.gb-entries');
  const authorInput  = document.getElementById('gb-author');
  const messageInput = document.getElementById('gb-message');
  const submitBtn    = document.getElementById('gb-submit');

  if (!container || !submitBtn) return;

  // Не загружаем если ключи не настроены
  if (SUPABASE_URL.includes('YOUR_PROJECT')) {
    container.innerHTML = '<p class="gb-loading">⚠ Настрой Supabase в js/guestbook.js</p>';
    return;
  }

  loadEntries(container).catch(() => {
    container.innerHTML = '<p class="gb-loading">Не удалось загрузить записи.</p>';
  });

  submitBtn.addEventListener('click', async () => {
    const message = messageInput.value.trim();
    if (!message) return;

    const author = (authorInput?.value.trim() || 'anon').slice(0, 40);

    submitBtn.disabled = true;
    submitBtn.textContent = '...';

    try {
      const res = await supaFetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Prefer': 'return=minimal' },
        body: JSON.stringify({ author, message }),
      });
      if (!res.ok) throw new Error(res.status);

      messageInput.value = '';
      if (authorInput) authorInput.value = '';
      await loadEntries(container);
    } catch {
      submitBtn.textContent = '✗';
      setTimeout(() => {
        submitBtn.textContent = '→';
        submitBtn.disabled = false;
      }, 2000);
      return;
    }

    submitBtn.textContent = '→';
    submitBtn.disabled = false;
  });

  // Отправка по Enter в поле сообщения
  messageInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter') submitBtn.click();
  });
}
