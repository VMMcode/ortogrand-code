import './booking.mjs';

// Каталог повторяет раскладку, выбор одного фильтра и fade страницы врачей.
(() => {
  const planLayout = (count, columns, mobile) => ({
    needsCta: count > 0 && (mobile || columns === 1 || count % columns === columns - 1),
  });

  const root = document.querySelector('[data-story-catalog]');
  if (!root) return;
  const controls = root.querySelector('[data-story-controls]');
  const grid = root.querySelector('[data-story-grid]');
  const cards = [...grid.querySelectorAll('[data-story]')];
  const buttons = [...controls.querySelectorAll('[data-story-filter]')];
  const cta = grid.querySelector('[data-story-cta]');
  const status = root.querySelector('[data-story-count]');
  const mobile = matchMedia('(max-width: 767px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let animation;
  let current = 'all';
  const layout = () => {
    const visible = cards.filter(card => !card.hidden);
    const columns = Number(getComputedStyle(grid).getPropertyValue('--doctor-columns')) || 3;
    const plan = planLayout(visible.length, columns, mobile.matches);
    visible.forEach((card, index) => {
      const mirrored = String(index % 2 === 1);
      card.dataset.mirrored = mirrored;
      card.querySelector('.catalog-card').dataset.mirrored = mirrored;
      card.querySelector('.cases__compare').classList.toggle('corners--flip', index % 2 === 1);
      card.querySelectorAll('.catalog-card__tag').forEach((tag, tagIndex) => {
        tag.classList.toggle('corners--flip', (index + tagIndex) % 2 === 1);
      });
    });
    cta.hidden = !plan.needsCta;
    cta.querySelector('.service-catalog__cta').classList.toggle('corners--flip', visible.length % 2 === 1);
  };
  const render = () => {
    cards.forEach(card => { card.hidden = current !== 'all' && !card.dataset.tags.split(' ').includes(current); });
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.storyFilter === current)));
    layout();
    const count = cards.filter(card => !card.hidden).length;
    status.textContent = `Историй в подборке: ${count}`;
  };
  buttons.forEach(button => button.addEventListener('click', () => {
    if (current === button.dataset.storyFilter) return;
    animation?.cancel();
    current = button.dataset.storyFilter;
    render();
    if (!reduced.matches && grid.animate) {
      const style = getComputedStyle(grid);
      const duration = style.getPropertyValue('--duration-base').trim();
      animation = grid.animate([
        { opacity: 0, translate: `0 ${style.getPropertyValue('--reveal-distance').trim()}` },
        { opacity: 1, translate: '0 0' },
      ], { duration: parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000), easing: style.getPropertyValue('--ease-out').trim() });
    }
    const options = button.closest('.doctor-catalog__options');
    if (options.scrollWidth > options.clientWidth) {
      button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
    }
  }));
  root.addEventListener('focusin', () => animation?.cancel());
  reduced.addEventListener('change', () => animation?.cancel());
  mobile.addEventListener('change', layout);
  render();
  controls.hidden = false;
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(layout).observe(grid);
  else window.addEventListener('resize', layout);
})();

// Каталог открывается без врача и услуги, в том числе после перехода из истории.
function clearCatalogChoices() {
  if (!document.querySelector('[data-story-catalog]')) return;
  const inline = document.querySelector('[data-booking-instance="inline"]');
  for (const name of ['doctor-id', 'service-id']) {
    const select = inline?.querySelector(`[name="${name}"]`);
    if (!select?.value) continue;
    select.value = '';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
clearCatalogChoices();
window.addEventListener('pageshow', event => { if (event.persisted) clearCatalogChoices(); });

// Контекст истории задаётся через штатные change, сохраняя контакты и дату.
const host = document.querySelector('[data-booking-service][data-booking-doctor]');
function selectStoryContext({ onlyIfEmpty = false } = {}) {
  const service = host?.querySelector('[name="service-id"]');
  const doctor = host?.querySelector('[name="doctor-id"]');
  if (!service || !doctor || (onlyIfEmpty && (service.value || doctor.value))) return;
  if (doctor.value !== host.dataset.bookingDoctor) {
    doctor.value = '';
    doctor.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if ([...service.options].some(option => option.value === host.dataset.bookingService)) {
    service.value = host.dataset.bookingService;
    service.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if ([...doctor.options].some(option => option.value === host.dataset.bookingDoctor)) {
    doctor.value = host.dataset.bookingDoctor;
    doctor.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
selectStoryContext();
document.addEventListener('click', event => {
  if (event.target.closest('[data-booking-reset]')) queueMicrotask(() => selectStoryContext({ onlyIfEmpty: true }));
});
window.addEventListener('pageshow', event => { if (event.persisted) selectStoryContext({ onlyIfEmpty: true }); });

// Секция шаблона выводится только при указанном враче истории.
const storyDoctorSection = document.querySelector('[data-story-doctor]');
if (storyDoctorSection && !storyDoctorSection.dataset.storyDoctor?.trim()) storyDoctorSection.hidden = true;

// Без JavaScript отзыв доступен целиком; раскрытие не меняет авторский текст.
const review = document.querySelector('[data-story-review]');
const reviewToggle = document.querySelector('[data-story-review-toggle]');
if (review && reviewToggle) {
  let expanded = false;
  const measure = () => {
    review.toggleAttribute('data-review-collapsed', !expanded);
    reviewToggle.hidden = !expanded && review.scrollHeight <= review.clientHeight + 1;
  };
  reviewToggle.addEventListener('click', () => {
    expanded = !expanded;
    reviewToggle.setAttribute('aria-expanded', String(expanded));
    reviewToggle.textContent = expanded ? 'Свернуть' : 'Читать полностью';
    measure();
  });
  measure();
  document.fonts?.ready.then(measure);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(measure).observe(review.parentElement);
}

// Карточки того же направления, нативная прокрутка и общие стрелки слайдера.
const related = document.querySelector('[data-related-stories]');
if (related) {
  const track = related.querySelector('[data-stories-track]');
  const nav = related.querySelector('.slider-nav');
  const prev = related.querySelector('[data-stories-prev]');
  const next = related.querySelector('[data-stories-next]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const update = () => {
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    nav.hidden = max <= 2;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
  };
  for (const [button, direction] of [[prev, -1], [next, 1]]) {
    button.addEventListener('click', () => {
      const width = track.firstElementChild.getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0);
      track.scrollBy({ left: width * direction, behavior: reduced.matches ? 'auto' : 'smooth' });
    });
  }
  track.addEventListener('scroll', update, { passive: true });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(track);
  else window.addEventListener('resize', update);
  update();
}

// Этапы лечения: тот же прогресс по прокрутке, что на странице услуг.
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
