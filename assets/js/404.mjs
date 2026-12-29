import './booking.mjs';

const section = document.querySelector('.error-page');
const header = document.querySelector('.header');
const topbar = document.querySelector('.topbar');

// На узком десктопе общая шапка фиксирована, а топбар скрывается.
function updateAvailableHeight() {
  const height = (header?.getBoundingClientRect().height || 0)
    + (topbar?.getBoundingClientRect().height || 0);
  const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
  section?.style.setProperty('--error-header-space', `${height / rootSize}rem`);
}

updateAvailableHeight();
const observer = new ResizeObserver(updateAvailableHeight);
if (header) observer.observe(header);
if (topbar) observer.observe(topbar);
window.addEventListener('resize', updateAvailableHeight, { passive: true });
