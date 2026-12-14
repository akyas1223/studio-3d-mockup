/**
 * auth-ui.js
 * Pengontrol UI Modal Login/Daftar dan Pil Profil Liquid Glass di Navbar/Topbar.
 * Dipakai bersama oleh index.html dan studio.html.
 */

import {
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  restoreCurrentUser
} from './auth-storage.js';

let initialized = false;
let onNotify = null;
let onAuthChanged = null;

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function setAuthError(message = '') {
  const errEl = document.getElementById('auth-error-msg');
  if (!errEl) return;
  errEl.textContent = message;
  errEl.classList.toggle('hidden', !message);
}

export function switchAuthTab(tabName = 'login') {
  const isRegister = tabName === 'register';
  document.querySelectorAll('#auth-tabs .auth-tab-btn').forEach((btn) => {
    const active = btn.dataset.authTab === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  document.getElementById('auth-login-form')?.classList.toggle('hidden', isRegister);
  document.getElementById('auth-register-form')?.classList.toggle('hidden', !isRegister);
  setAuthError('');
}

export function openAuthModal(defaultTab = 'login') {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  switchAuthTab(defaultTab);
  modal.classList.remove('hidden');

  const focusId = defaultTab === 'register' ? 'reg-name' : 'login-email';
  setTimeout(() => document.getElementById(focusId)?.focus(), 40);
}

export function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  modal?.classList.add('hidden');
  setAuthError('');
}

export function renderAuthNavbar() {
  const user = getCurrentUser();
  const openBtn = document.getElementById('auth-open-btn');
  const profilePill = document.getElementById('auth-profile-pill');
  const avatarEl = document.getElementById('auth-avatar-initials');
  const nameEl = document.getElementById('auth-user-name');

  if (user) {
    openBtn?.classList.add('hidden');
    profilePill?.classList.remove('hidden');
    if (avatarEl) avatarEl.textContent = getInitials(user.name);
    if (nameEl) nameEl.textContent = user.name;
  } else {
    openBtn?.classList.remove('hidden');
    profilePill?.classList.add('hidden');
  }
}

function notify(message, type = 'info') {
  if (typeof onNotify === 'function') {
    onNotify(message, type);
  }
}

export function initAuthUI(options = {}) {
  onNotify = options.onNotify || null;
  onAuthChanged = options.onAuthChange || null;

  renderAuthNavbar();

  if (initialized) return;
  initialized = true;
  restoreCurrentUser()
    .then((user) => {
      renderAuthNavbar();
      if (typeof onAuthChanged === 'function') onAuthChanged(user);
      window.dispatchEvent(new CustomEvent('studio-auth-change', { detail: { user } }));
    })
    .catch((error) => {
      console.error('[Auth] Gagal memuat sesi dari server:', error);
      notify(error.message, 'error');
    });

  const modal = document.getElementById('auth-modal');
  const openBtn = document.getElementById('auth-open-btn');
  const closeBtn = document.getElementById('auth-close-btn');
  const logoutBtn = document.getElementById('auth-logout-btn');
  const loginForm = document.getElementById('auth-login-form');
  const registerForm = document.getElementById('auth-register-form');

  openBtn?.addEventListener('click', () => openAuthModal('login'));
  closeBtn?.addEventListener('click', closeAuthModal);

  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeAuthModal();
  });

  document.querySelectorAll('#auth-tabs .auth-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
  });

  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email')?.value || '';
    const password = document.getElementById('login-password')?.value || '';
    const submitButton = loginForm.querySelector('[type="submit"]');
    if (submitButton) submitButton.disabled = true;
    try {
      const result = await loginUser({ email, password });
      if (!result.ok) {
        setAuthError(result.error);
        return;
      }

      loginForm.reset();
      closeAuthModal();
      renderAuthNavbar();
      notify(`Selamat datang kembali, ${result.user.name}!`, 'info');
      if (typeof onAuthChanged === 'function') onAuthChanged(result.user);
      window.dispatchEvent(new CustomEvent('studio-auth-change', { detail: { user: result.user } }));
    } catch (error) {
      setAuthError(error.message);
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name')?.value || '';
    const email = document.getElementById('reg-email')?.value || '';
    const password = document.getElementById('reg-password')?.value || '';
    const submitButton = registerForm.querySelector('[type="submit"]');
    if (submitButton) submitButton.disabled = true;
    try {
      const result = await registerUser({ name, email, password });
      if (!result.ok) {
        setAuthError(result.error);
        return;
      }

      registerForm.reset();
      closeAuthModal();
      renderAuthNavbar();
      notify(`Akun ${result.user.name} berhasil dibuat!`, 'info');
      if (typeof onAuthChanged === 'function') onAuthChanged(result.user);
      window.dispatchEvent(new CustomEvent('studio-auth-change', { detail: { user: result.user } }));
    } catch (error) {
      setAuthError(error.message);
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });

  logoutBtn?.addEventListener('click', async () => {
    logoutBtn.disabled = true;
    try {
      await logoutUser();
      renderAuthNavbar();
      notify('Anda telah keluar dari akun.', 'info');
      if (typeof onAuthChanged === 'function') onAuthChanged(null);
      window.dispatchEvent(new CustomEvent('studio-auth-change', { detail: { user: null } }));
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      logoutBtn.disabled = false;
    }
  });
}

// Auto-inisialisasi di halaman beranda (index.html) jika tidak diinisialisasi manual
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    if (!initialized && document.getElementById('auth-modal')) {
      initAuthUI();
    }
  });
} else if (!initialized && document.getElementById('auth-modal')) {
  initAuthUI();
}
