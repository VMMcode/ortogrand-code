/* Подсветка этапов только на странице услуг. */
(() => {
  const timeline = document.querySelector('[data-treatment-path]');
  if (!timeline) return;
  const markers = [...timeline.querySelectorAll('.treatment-path__number')];
  const rail = timeline.querySelector('.treatment-path__rail');
  if (markers.length < 2 || !rail) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = null;
  let offsets = [];

  const render = () => {
    frame = null;
    if (!offsets.length) return;
    const first = markers[0].getBoundingClientRect();
    const firstCenter = first.top + first.height / 2;
    // Заливка следует за точкой на 60% высоты окна в обе стороны прокрутки.
    const distance = window.innerHeight * 0.6 - firstCenter;
    const length = offsets[offsets.length - 1];
    const progress = reduced.matches ? 1 : Math.max(0, Math.min(1, distance / length));
    timeline.style.setProperty('--path-progress', String(progress));
    markers.forEach((marker, index) => {
      marker.toggleAttribute('data-passed', reduced.matches || distance >= offsets[index]);
    });
  };
  const schedule = () => {
    if (frame === null) frame = requestAnimationFrame(render);
  };
  const measure = () => {
    const parent = timeline.getBoundingClientRect();
    const bounds = markers.map(marker => marker.getBoundingClientRect());
    const first = bounds[0];
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!rem) return;
    offsets = bounds.map(bound => bound.top + bound.height / 2 - first.top - first.height / 2);
    rail.style.insetInlineStart = `${(first.left + first.width / 2 - parent.left) / rem}rem`;
    rail.style.insetBlockStart = `${(first.top + first.height / 2 - parent.top) / rem}rem`;
    rail.style.inlineSize = '0.125rem';
    rail.style.blockSize = `${offsets[offsets.length - 1] / rem}rem`;
    schedule();
  };
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(timeline);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', measure);
  reduced.addEventListener('change', schedule);
  document.fonts?.ready.then(measure);
  measure();
})();
