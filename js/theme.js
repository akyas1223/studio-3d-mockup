const themeToggleBtn = document.getElementById('theme-toggle');
const htmlElement = document.documentElement;

const savedTheme = localStorage.getItem('studio-theme') || 'light';
htmlElement.setAttribute('data-theme', savedTheme);
updateToggleText(savedTheme);

if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    const currentTheme = htmlElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    
    htmlElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('studio-theme', newTheme);
    updateToggleText(newTheme);
  });
}

function updateToggleText(theme) {
  if (!themeToggleBtn) return;
  // Tombol hanya berupa ikon; teks dipindah ke aria-label/title agar tetap terbaca pembaca layar.
  const label = theme === 'light' ? 'Beralih ke mode gelap' : 'Beralih ke mode terang';
  themeToggleBtn.textContent = '';
  themeToggleBtn.setAttribute('aria-label', label);
  themeToggleBtn.title = theme === 'light' ? 'Mode gelap' : 'Mode terang';
}

const navMenuBtn = document.getElementById('nav-menu-toggle');
const mobileDrawer = document.getElementById('mobile-nav-drawer');

if (navMenuBtn && mobileDrawer) {
  navMenuBtn.addEventListener('click', () => {
    const isOpen = !mobileDrawer.hasAttribute('hidden');
    if (isOpen) {
      mobileDrawer.setAttribute('hidden', '');
      navMenuBtn.setAttribute('aria-expanded', 'false');
    } else {
      mobileDrawer.removeAttribute('hidden');
      navMenuBtn.setAttribute('aria-expanded', 'true');
    }
  });

  mobileDrawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      mobileDrawer.setAttribute('hidden', '');
      navMenuBtn.setAttribute('aria-expanded', 'false');
    });
  });

  document.addEventListener('click', (e) => {
    if (!mobileDrawer.hasAttribute('hidden') && !mobileDrawer.contains(e.target) && !navMenuBtn.contains(e.target)) {
      mobileDrawer.setAttribute('hidden', '');
      navMenuBtn.setAttribute('aria-expanded', 'false');
    }
  });
}