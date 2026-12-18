/* Подсветка этапов только на странице услуг. */
(() => {
  const timeline = document.querySelector('[data-treatment-path]');
  if (!timeline) return;
  const markers = [...timeline.querySelectorAll('.treatment-path__number')];
  const rail = timeline.querySelector('.treatment-path__rail');
  if (markers.length < 2 || !rail) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const vertical = window.matchMedia('(max-width: 1023px)');
  let observer;
  let reached = -1;

  const measure = () => {
    const parent = timeline.getBoundingClientRect();
    const first = markers[0].getBoundingClientRect();
    const last = markers[markers.length - 1].getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!rem) return;
    const x = first.left + first.width / 2 - parent.left;
    const y = first.top + first.height / 2 - parent.top;
    rail.style.insetInlineStart = `${x / rem}rem`;
    rail.style.insetBlockStart = `${y / rem}rem`;
    rail.style.inlineSize = vertical.matches ? '0.25rem' : `${(last.left + last.width / 2 - first.left - first.width / 2) / rem}rem`;
    rail.style.blockSize = vertical.matches ? `${(last.top + last.height / 2 - first.top - first.height / 2) / rem}rem` : '0.25rem';
  };
  const render = () => {
    markers.forEach((marker, index) => {
      marker.toggleAttribute('data-passed', index <= reached);
      marker.style.setProperty('--step-index', String(index));
    });
    timeline.style.setProperty('--path-progress', String(Math.max(0, reached) / (markers.length - 1)));
  };
  const sync = () => {
    observer?.disconnect();
    if (reduced.matches || !('IntersectionObserver' in window)) {
      reached = markers.length - 1;
      render();
      return;
    }
    reached = -1;
    render();
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) reached = Math.max(reached, markers.indexOf(entry.target));
      });
      render();
    }, { threshold: 0.5, rootMargin: '0px 0px -20% 0px' });
    markers.forEach(marker => observer.observe(marker));
  };
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(timeline);
  vertical.addEventListener('change', measure);
  reduced.addEventListener('change', sync);
  document.fonts?.ready.then(measure);
  measure();
  sync();
})();
