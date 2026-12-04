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
  themeToggleBtn.textContent = theme === 'light' ? 'Mode Gelap' : 'Mode Terang';
}