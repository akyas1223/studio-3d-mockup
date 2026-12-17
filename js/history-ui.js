import {
  deleteUserProject,
  getCurrentUser,
  getDeviceHistory,
  getUserProjects,
  hideDeviceHistoryItem
} from './auth-storage.js';

let initialized = false;
let onNotify = null;
let onLoadProject = null;
const renderedProjects = new Map();

export function closeHistoryModal() {
  document.getElementById('history-modal')?.classList.add('hidden');
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createHistoryCard(project, source) {
  const key = `${source}:${project.id}`;
  renderedProjects.set(key, project);

  const card = createElement('article', 'history-card');
  const thumbnail = createElement('div', `history-thumb${project.thumbnail ? '' : ' is-empty'}`);
  if (project.thumbnail) {
    const image = document.createElement('img');
    image.src = project.thumbnail;
    image.alt = '';
    thumbnail.appendChild(image);
  } else {
    const icon = createElement('span', 'history-thumb-icon', '3D');
    thumbnail.appendChild(icon);
  }

  const info = createElement('div', 'history-info');
  const title = project.catalogText?.title || project.fileName || 'Projek Studio 3D';
  info.appendChild(createElement('h4', 'history-title', title));

  const date = new Date(project.savedAt);
  const dateLabel = Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  const meta = [project.fileName, dateLabel].filter(Boolean).join(' • ');
  info.appendChild(createElement('p', 'history-meta', meta));

  const badges = createElement('div', 'history-badges');
  const originBadge = createElement(
    'span',
    'history-badge',
    project.origin === 'poster' ? 'Katalog' : 'Studio'
  );
  badges.appendChild(originBadge);
  if (project.modelSettings?.color) {
    const colorBadge = createElement('span', 'history-badge');
    const dot = createElement('span', 'history-color-dot');
    dot.style.backgroundColor = project.modelSettings.color;
    colorBadge.append(dot, document.createTextNode('Warna'));
    badges.appendChild(colorBadge);
  }
  info.appendChild(badges);

  if (project.aiPrompt) {
    info.appendChild(createElement('p', 'history-prompt', project.aiPrompt));
  }

  const actions = createElement('div', 'history-actions');
  const loadButton = createElement('button', 'history-load-btn', 'Muat');
  loadButton.type = 'button';
  loadButton.dataset.action = 'load';
  loadButton.dataset.entryKey = key;
  const deleteButton = createElement('button', 'history-delete-btn', 'Hapus');
  deleteButton.type = 'button';
  deleteButton.dataset.action = 'delete';
  deleteButton.dataset.entryKey = key;
  actions.append(loadButton, deleteButton);
  card.append(thumbnail, info, actions);
  return card;
}

async function renderHistory() {
  const list = document.getElementById('history-list');
  if (!list) return;

  renderedProjects.clear();
  list.replaceChildren();

  const user = getCurrentUser();
  let accountProjects = [];
  try {
    accountProjects = user ? await getUserProjects(user.userId) : [];
  } catch (error) {
    console.error('[History] Gagal memuat projek dari MySQL:', error);
    list.appendChild(createElement('p', 'history-empty', `Riwayat akun gagal dimuat: ${error.message}`));
    return;
  }
  const deviceProjects = getDeviceHistory(user?.userId || null);
  const sections = [
    { title: user ? 'Riwayat akun' : 'Riwayat perangkat', source: user ? 'account' : 'device', items: user ? accountProjects : deviceProjects }
  ];
  if (user && deviceProjects.length) {
    sections.push({ title: 'Riwayat perangkat', source: 'device', items: deviceProjects });
  }

  const allProjects = sections.flatMap((section) => section.items);
  if (!allProjects.length) {
    list.appendChild(createElement('p', 'history-empty', 'Belum ada projek tersimpan. Simpan projek untuk melihatnya di sini.'));
    return;
  }

  for (const section of sections) {
    if (!section.items.length) continue;
    const wrapper = createElement('section', 'history-section');
    const heading = createElement('div', 'history-section-title');
    heading.append(
      createElement('h4', '', section.title),
      createElement('span', 'history-section-count', String(section.items.length))
    );
    wrapper.appendChild(heading);
    for (const project of section.items) {
      wrapper.appendChild(createHistoryCard(project, section.source));
    }
    list.appendChild(wrapper);
  }
}

async function handleHistoryAction(event) {
  const button = event.target.closest('button[data-action][data-entry-key]');
  if (!button) return;

  const project = renderedProjects.get(button.dataset.entryKey);
  if (!project) return;

  try {
    if (button.dataset.action === 'load') {
      button.disabled = true;
      await onLoadProject?.(project);
      return;
    }

    if (button.dataset.action === 'delete') {
      if (button.dataset.entryKey.startsWith('account:')) {
        const user = getCurrentUser();
        if (user) await deleteUserProject(user.userId, project.id);
      } else {
        hideDeviceHistoryItem(project.catalogId || project.id);
      }
      await renderHistory();
      onNotify?.('Projek dihapus dari riwayat.', 'info');
    }
  } catch (error) {
    console.error('[History] Gagal memproses riwayat projek:', error);
    onNotify?.('Gagal memperbarui riwayat projek.', 'error');
  }
}

export function initHistoryUI(options = {}) {
  onNotify = options.onNotify || null;
  onLoadProject = options.onLoadProject || null;
  if (initialized) return;
  initialized = true;

  const modal = document.getElementById('history-modal');
  const list = document.getElementById('history-list');
  const openButton = document.getElementById('history-btn');
  const closeButton = document.getElementById('close-history-btn');

  openButton?.addEventListener('click', () => {
    renderHistory();
    modal?.classList.remove('hidden');
  });
  closeButton?.addEventListener('click', closeHistoryModal);
  modal?.addEventListener('click', (event) => {
    if (event.target === modal) closeHistoryModal();
  });
  list?.addEventListener('click', handleHistoryAction);
  window.addEventListener('studio-history-change', renderHistory);
  window.addEventListener('studio-auth-change', renderHistory);
}
