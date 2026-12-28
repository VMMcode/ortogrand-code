import './booking.mjs';

// Контекст профиля применяем через штатное изменение общей формы.
const host = document.querySelector('[data-booking-doctor]');

function selectPageDoctor({ onlyIfEmpty = false } = {}) {
  const doctor = host?.querySelector('[name="doctor-id"]');
  const service = host?.querySelector('[name="service-id"]');
  const value = host?.dataset.bookingDoctor;
  if (!doctor || !value || (onlyIfEmpty && doctor.value)) return;

  // Услуга из черновика другой страницы может ограничивать список врачей.
  if (![...doctor.options].some(option => option.value === value) && service?.value) {
    service.value = '';
    service.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (![...doctor.options].some(option => option.value === value)) return;
  if (doctor.value !== value) {
    doctor.value = value;
    doctor.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

selectPageDoctor();
document.addEventListener('click', event => {
  if (event.target.closest('[data-booking-reset]')) {
    queueMicrotask(() => selectPageDoctor({ onlyIfEmpty: true }));
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) selectPageDoctor({ onlyIfEmpty: true });
});

// Лента отзывов повторяет прокрутку существующих слайдеров, без клонирования карточек.
const track = document.querySelector('.reviews__list');
const previous = document.querySelector('[data-reviews-prev]');
const next = document.querySelector('[data-reviews-next]');
if (track && previous && next) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const update = () => {
    previous.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
  };
  const move = direction => track.scrollBy({
    left: direction * track.clientWidth,
    behavior: reduced.matches ? 'auto' : 'smooth',
  });
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(track);
  update();
}
