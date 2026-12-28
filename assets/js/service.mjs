import './booking.mjs';

// Общий модуль сначала создаёт формы; выбор проходит через его штатный change.
const host = document.querySelector('[data-booking-service]');

function selectPageService({ onlyIfEmpty = false } = {}) {
  const service = host?.querySelector('[name="service-id"]');
  const doctor = host?.querySelector('[name="doctor-id"]');
  const value = host?.dataset.bookingService;
  if (!service || !value || (onlyIfEmpty && service.value)) return;

  // Врач из черновика другой страницы может ограничивать список услуг.
  if (![...service.options].some(option => option.value === value) && doctor?.value) {
    doctor.value = '';
    doctor.dispatchEvent(new Event('change', { bubbles: true }));
  }
  if (![...service.options].some(option => option.value === value)) return;
  if (service.value !== value) {
    service.value = value;
    service.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

selectPageService();
document.addEventListener('click', event => {
  if (event.target.closest('[data-booking-reset]')) {
    queueMicrotask(() => selectPageService({ onlyIfEmpty: true }));
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) selectPageService({ onlyIfEmpty: true });
});

// Вкладки повторяют управление ценами главной; контекст записи остаётся braces.
document.querySelectorAll('[data-service-prices]').forEach(root => {
  const list = root.querySelector('[role="tablist"]');
  if (!list) return;
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  if (!tabs.length || panels.some(panel => !panel || !root.contains(panel))) return;
  if (tabs.length < 2) {
    list.remove();
    return;
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let animation;
  const select = (index, focus = false, scroll = false) => {
    const changed = tabs[index].getAttribute('aria-selected') !== 'true';
    animation?.cancel();
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (focus) tabs[index].focus({ preventScroll: true });
    if (scroll) tabs[index].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
    if (changed && !reduced.matches && panels[index].animate) {
      const style = getComputedStyle(panels[index]);
      const duration = style.getPropertyValue('--duration-base').trim();
      animation = panels[index].animate([
        { opacity: 0, translate: `0 ${style.getPropertyValue('--reveal-distance').trim()}` },
        { opacity: 1, translate: '0 0' },
      ], { duration: parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000), easing: style.getPropertyValue('--ease-out').trim() });
    }
  };
  tabs.forEach((tab, index) => {
    panels[index].setAttribute('role', 'tabpanel');
    panels[index].setAttribute('aria-labelledby', tab.id);
    panels[index].tabIndex = 0;
    panels[index].querySelector('.prices__category').hidden = true;
    tab.addEventListener('click', () => select(index, false, true));
    tab.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      let next;
      switch (event.key) {
        case 'ArrowRight': next = (index + 1) % tabs.length; break;
        case 'ArrowLeft': next = (index - 1 + tabs.length) % tabs.length; break;
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      select(next, true, true);
    });
  });
  select(0);
  list.hidden = false;
  reduced.addEventListener('change', () => animation?.cancel());
  root.addEventListener('focusin', () => animation?.cancel());
});

// Один список секций определяет доступные якоря, в том числе в сокращённом шаблоне.
document.querySelectorAll('.services-navigation__chip').forEach(link => {
  const target = document.getElementById(link.hash.slice(1));
  if (!target || target.hidden) {
    link.closest('.services-navigation__item').remove();
  }
});

// Количество рядов зависит от подписей и ширины, без одиночного последнего чипа.
(() => {
  const planChipRows = (widths, available, gap) => {
    if (!widths.length) return [];
    if (widths.length === 1) return [1];
    const sums = [0];
    widths.forEach(width => sums.push(sums[sums.length - 1] + width));
    const best = Array(widths.length + 1).fill(null);
    best[0] = { count: 0, cost: 0, previous: -1 };
    for (let end = 2; end <= widths.length; end += 1) {
      for (let start = end - 2; start >= 0; start -= 1) {
        if (!best[start]) continue;
        const width = sums[end] - sums[start] + gap * (end - start - 1);
        if (width > available) continue;
        const count = best[start].count + 1;
        const cost = best[start].cost + (available - width) ** 2;
        if (!best[end] || count < best[end].count || (count === best[end].count && cost < best[end].cost)) {
          best[end] = { count, cost, previous: start };
        }
      }
    }
    if (best[widths.length]) {
      const rows = [];
      for (let end = widths.length; end > 0; end = best[end].previous) rows.push(end - best[end].previous);
      return rows.reverse();
    }
    // Текст сжимаем только если ни одна раскладка без одиночных чипов не помещается.
    const count = Math.floor(widths.length / 2);
    const small = Math.floor(widths.length / count);
    const extra = widths.length % count;
    return Array.from({ length: count }, (_, index) => small + Number(index < extra));
  };
  const chipList = document.querySelector('.services-navigation__list');
  const mobileChips = window.matchMedia('(max-width: 767px)');
  let chipFrame = 0;
  const balanceChips = () => {
    chipFrame = 0;
    if (!chipList) return;
    const items = [...chipList.children].filter(item => item.matches('.services-navigation__item'));
    if (mobileChips.matches) {
      items.forEach(item => item.style.removeProperty('--service-chip-basis'));
      return;
    }
    const style = getComputedStyle(chipList);
    const available = chipList.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (available <= 0) return;
    const visible = items.filter(item => !item.hidden && !item.querySelector('.services-navigation__chip')?.hidden);
    visible.forEach(item => item.setAttribute('data-chip-measuring', ''));
    const widths = visible.map(item => item.getBoundingClientRect().width);
    visible.forEach(item => item.removeAttribute('data-chip-measuring'));
    const gap = parseFloat(style.columnGap) || 0;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    let offset = 0;
    planChipRows(widths, available, gap).forEach(size => {
      const rowWidths = widths.slice(offset, offset + size);
      const natural = rowWidths.reduce((sum, width) => sum + width, 0);
      const gaps = gap * (size - 1);
      const fits = natural + gaps <= available;
      visible.slice(offset, offset + size).forEach((item, index) => {
        // Сохраняем ширину подписи и делим только свободное место между чипами.
        // Зазор в одну --u возвращается через flex-grow и страхует перенос от округления.
        const basis = fits
          ? `calc(${rowWidths[index] / rem}rem + (100% - ${(natural + gaps) / rem}rem - var(--u)) / ${size})`
          : `calc((100% - ${gaps / rem}rem - var(--u)) * ${rowWidths[index] / (natural || 1)})`;
        item.style.setProperty('--service-chip-basis', basis);
      });
      offset += size;
    });
  };
  const scheduleChipLayout = () => {
    if (!chipFrame) chipFrame = requestAnimationFrame(balanceChips);
  };
  if (chipList) {
    if (typeof ResizeObserver !== 'undefined') {
      let previousWidth = -1;
      new ResizeObserver(entries => {
        const width = entries[0].contentRect.width;
        if (width !== previousWidth) { previousWidth = width; scheduleChipLayout(); }
      }).observe(chipList);
    } else window.addEventListener('resize', scheduleChipLayout);
    new MutationObserver(scheduleChipLayout).observe(chipList, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'],
    });
    mobileChips.addEventListener('change', scheduleChipLayout);
    document.fonts?.ready.then(scheduleChipLayout);
    document.fonts?.addEventListener('loadingdone', scheduleChipLayout);
  }
  scheduleChipLayout();
})();

// Линия и подсветка этапов повторяют страницу услуг.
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
