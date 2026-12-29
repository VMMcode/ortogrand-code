import './booking.mjs';

// Сначала пробуем штатный caption; уменьшаем только при нехватке ширины.
(() => {
  const list = document.querySelector('.breadcrumbs__list');
  const container = list?.parentElement;
  if (!container) return;
  const fit = () => {
    list.style.removeProperty('--font-size-doctor-breadcrumbs');
    const style = getComputedStyle(list);
    const items = [...list.children];
    const natural = items.reduce((sum, item) => sum + item.getBoundingClientRect().width, 0)
      + (parseFloat(style.columnGap) || 0) * Math.max(0, items.length - 1)
      + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const available = container.getBoundingClientRect().width;
    if (!available || natural <= available) return;
    const text = items.reduce((sum, item) => {
      const pill = item.firstElementChild;
      if (!pill) return sum;
      const padding = getComputedStyle(pill);
      return sum + pill.getBoundingClientRect().width
        - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight);
    }, 0);
    if (!text) return;
    const ratio = Math.max(0, (available - (natural - text)) / text);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const size = Math.floor(parseFloat(style.fontSize) * ratio / rem * 10000) / 10000;
    if (size > 0) list.style.setProperty('--font-size-doctor-breadcrumbs', `${size}rem`);
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(container);
  else window.addEventListener('resize', fit);
  document.fonts?.ready.then(fit);
  document.fonts?.addEventListener('loadingdone', fit);
  fit();
})();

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
  const firstService = host.dataset.bookingService;
  if (service && !service.value && [...service.options].some(option => option.value === firstService)) {
    service.value = firstService;
    service.dispatchEvent(new Event('change', { bubbles: true }));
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

// Бенто сохраняет компактную раскладку при неполном наборе задач.
const careList = document.querySelector('.doctor-care__list');
if (careList) {
  const cards = [...careList.children];
  const rows = cards.length < 3;
  careList.dataset.layout = rows ? 'rows' : 'bento';
  cards.forEach((card, index) => {
    card.hidden = index >= 5;
    if (rows) {
      card.dataset.layout = 'row';
      card.classList.remove('corners', 'corners--flip');
    }
  });
}

// Научные фильтры показывают только заполненные типы. Без JS виден весь перечень.
const science = document.getElementById('science');
if (science) {
  const rows = [...science.querySelectorAll('[data-science-type]')];
  const filters = [...science.querySelectorAll('[data-science-filter]')];
  const more = science.querySelector('[data-science-more]');
  let current = 'all';
  let expanded = false;
  const render = () => {
    let publication = 0;
    let number = 0;
    rows.forEach(row => {
      const type = row.dataset.scienceType;
      const matches = current === 'all' || type === current;
      const exceedsLimit = type === 'publications' && ++publication > 5 && !expanded;
      row.hidden = !matches || exceedsLimit;
      if (!row.hidden) {
        const label = row.querySelector('.catalog-card__number');
        if (label) label.textContent = String(++number).padStart(2, '0');
      }
    });
    filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scienceFilter === current)));
    if (more) {
      more.hidden = expanded || !['all', 'publications'].includes(current) || rows.filter(row => row.dataset.scienceType === 'publications').length <= 5;
      more.setAttribute('aria-expanded', String(expanded));
    }
  };
  filters.forEach(button => {
    const type = button.dataset.scienceFilter;
    if (type !== 'all' && !rows.some(row => row.dataset.scienceType === type)) {
      button.closest('.doctor-catalog__option').remove();
      return;
    }
    button.addEventListener('click', () => { current = type; render(); });
  });
  science.querySelectorAll('.doctor-catalog__filter').forEach((button, index) => button.classList.toggle('corners--flip', index % 2 === 1));
  const controls = science.querySelector('[data-science-filters]');
  if (controls) controls.hidden = rows.length === 0;
  more?.addEventListener('click', () => {
    expanded = true;
    render();
    rows.find(row => row.dataset.scienceType === 'publications')?.querySelector('a')?.focus();
  });
  render();
}

// FAQ публикуется только с тремя заполненными ответами клиники.
const faq = document.getElementById('questions');
if (faq) {
  const entries = [...faq.querySelectorAll('.accordion__item')];
  const answered = entries.filter(entry => entry.querySelector('.accordion__content')?.textContent.trim());
  faq.hidden = answered.length < 3;
  entries.forEach(entry => { entry.hidden = !answered.includes(entry); });
  answered.forEach((entry, index) => {
    entry.classList.toggle('corners--flip', index % 2 === 1);
    const trigger = entry.querySelector('.accordion__trigger');
    const panel = entry.querySelector('.accordion__panel');
    trigger.setAttribute('aria-expanded', String(index === 0));
    panel.hidden = index !== 0;
    panel.inert = index !== 0;
    panel.setAttribute('aria-hidden', String(index !== 0));
  });
}

// Пустые блоки скрываются целиком; при переносе в CMS эти же условия применяются до вывода HTML.
const sectionRules = [
  ['concerns', '.doctor-care__card', 1],
  ['doctor-services', '.doctor-services__item', 1],
  ['education', '.treatment-path__step, .doctor-diplomas__item', 1],
  ['science', '.about-research__patent', 1],
  ['results', '.cases__story, .cases__compare', 2],
  ['reviews', '.reviews__card', 1],
  ['doctors', '.doctor-card', 1],
];
for (const [id, selector, minimum] of sectionRules) {
  const section = document.getElementById(id);
  if (section && section.querySelectorAll(selector).length < minimum) section.hidden = true;
}
const visit = document.getElementById('first-visit');
if (visit && !visit.querySelector('.doctor-visit__item') && visit.dataset.doctorOrthodontist !== 'true') visit.hidden = true;

const approach = document.getElementById('approach');
if (approach) {
  const text = approach.querySelector('.about-founders__quote')?.textContent.trim();
  approach.hidden = approach.hasAttribute('data-temporarily-hidden') || !text;
  const body = approach.querySelector('.about-founders__paragraph');
  if (body) body.hidden = !body.textContent.trim();
}

// Чип существует только для выведенной секции; менее трёх разделов — без навигации.
const navigation = document.querySelector('[data-doctor-navigation]');
if (navigation) {
  for (const link of navigation.querySelectorAll('.services-navigation__chip')) {
    const section = document.getElementById(link.hash.slice(1));
    if (!section?.matches('[data-doctor-section]') || section.hidden) {
      link.closest('.services-navigation__item').remove();
    } else link.closest('.services-navigation__item').hidden = false;
  }
  const links = [...navigation.querySelectorAll('.services-navigation__chip')];
  links.forEach((link, index) => link.classList.toggle('corners--flip', index % 2 === 1));
  navigation.hidden = links.length < 3;

}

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

// Без сканов нет ни галереи, ни пустого диалога; ссылка работает и без JavaScript.
(() => {
  const gallery = document.querySelector('.doctor-diplomas');
  if (!gallery?.querySelector('[data-diploma-open]')) return;
  let dialog;
  let image;
  let caption;
  let opener;
  gallery.addEventListener('click', event => {
    const link = event.target.closest('[data-diploma-open]');
    if (!link || !gallery.contains(link) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
    const preview = link.querySelector('img');
    const label = link.querySelector('.doctor-diplomas__caption')?.textContent.trim();
    if (!preview || !label) return;
    event.preventDefault();
    opener = link;
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'doctor-diplomas__dialog corners corners--sm';
      dialog.setAttribute('aria-label', 'Просмотр диплома');
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'button button--primary doctor-diplomas__dialog-close';
      close.textContent = 'Закрыть';
      close.autofocus = true;
      close.addEventListener('click', () => dialog.close());
      image = document.createElement('img');
      image.className = 'doctor-diplomas__dialog-image';
      caption = document.createElement('p');
      caption.className = 'doctor-diplomas__dialog-caption';
      dialog.append(close, image, caption);
      document.body.append(dialog);
      dialog.addEventListener('click', click => {
        if (click.target !== dialog) return;
        const box = dialog.getBoundingClientRect();
        if (click.clientX < box.left || click.clientX > box.right || click.clientY < box.top || click.clientY > box.bottom) dialog.close();
      });
      dialog.addEventListener('close', () => {
        if (opener?.isConnected) opener.focus({ preventScroll: true });
      });
    }
    image.src = link.href;
    image.alt = label;
    image.width = preview.naturalWidth || preview.width;
    image.height = preview.naturalHeight || preview.height;
    image.onload = () => {
      image.width = image.naturalWidth;
      image.height = image.naturalHeight;
    };
    caption.textContent = label;
    dialog.showModal();
  });
})();
