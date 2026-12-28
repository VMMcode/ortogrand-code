// Фильтры работают по данным карточек, исходный HTML доступен без JavaScript.
(() => {
  const planLayout = (count, columns) => {
    const wide = new Set();
    if (!count || columns === 1) return { wide, needsCta: false };
    if (columns === 2) {
      wide.add(0);
      return { wide, needsCta: (count - 1) % 2 === 1 };
    }
    let index = 0;
    let remaining = count;
    while (remaining >= 5) {
      wide.add(index);
      index += 5;
      remaining -= 5;
    }
    if (remaining === 4) {
      wide.add(index);
      wide.add(index + 2);
    } else if (remaining === 2 || remaining === 1) {
      wide.add(index);
    }
    return { wide, needsCta: remaining === 1 };
  };
  const planFilterRows = (widths, available, gap) => {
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
  const resolveCardHeight = (natural, readable, limit, unit) => Math.max(
    Math.ceil(readable / unit) * unit,
    Math.min(Math.ceil(natural / unit) * unit, Math.floor(limit / unit) * unit),
  );
  const root = document.querySelector('[data-doctor-catalog]');
  if (!root) return;
  const controls = root.querySelector('[data-doctor-controls]');
  const cards = [...root.querySelectorAll('[data-specialist]')];
  const buttons = [...root.querySelectorAll('[data-doctor-filter]')];
  const grid = root.querySelector('[data-doctor-grid]');
  const cta = root.querySelector('[data-doctor-cta]');
  const empty = root.querySelector('[data-doctor-empty]');
  if (!controls || !cards.length || !grid || !empty) return;
  const filterList = controls.querySelector('.doctor-catalog__options');
  const mobileFilters = window.matchMedia('(max-width: 767px)');
  let filterFrame = 0;
  const balanceFilters = () => {
    filterFrame = 0;
    if (!filterList) return;
    const items = [...filterList.children].filter(item => item.matches('.doctor-catalog__option'));
    if (mobileFilters.matches) {
      items.forEach(item => item.style.removeProperty('--doctor-filter-basis'));
      return;
    }
    const style = getComputedStyle(filterList);
    const available = filterList.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (available <= 0) return;
    const visible = items.filter(item => !item.hidden && !item.querySelector('[data-doctor-filter]')?.hidden);
    visible.forEach(item => item.setAttribute('data-filter-measuring', ''));
    const widths = visible.map(item => item.getBoundingClientRect().width);
    visible.forEach(item => item.removeAttribute('data-filter-measuring'));
    const gap = parseFloat(style.columnGap) || 0;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    let offset = 0;
    planFilterRows(widths, available, gap).forEach(size => {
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
        item.style.setProperty('--doctor-filter-basis', basis);
      });
      offset += size;
    });
  };
  const scheduleFilterLayout = () => {
    if (!filterFrame) filterFrame = requestAnimationFrame(balanceFilters);
  };
  if (filterList) {
    if (typeof ResizeObserver !== 'undefined') {
      let previousWidth = -1;
      new ResizeObserver(entries => {
        const width = entries[0].contentRect.width;
        if (width !== previousWidth) { previousWidth = width; scheduleFilterLayout(); }
      }).observe(filterList);
    } else window.addEventListener('resize', scheduleFilterLayout);
    new MutationObserver(scheduleFilterLayout).observe(filterList, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'],
    });
    mobileFilters.addEventListener('change', scheduleFilterLayout);
    document.fonts?.ready.then(scheduleFilterLayout);
    document.fonts?.addEventListener('loadingdone', scheduleFilterLayout);
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let panelAnimation;
  const fade = (target, durationToken) => {
    if (reduced.matches || !target.animate) return;
    const style = getComputedStyle(target);
    const duration = style.getPropertyValue(durationToken).trim();
    const milliseconds = parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000);
    return target.animate([
      { opacity: 0, translate: `0 ${style.getPropertyValue('--reveal-distance').trim()}` },
      { opacity: 1, translate: '0 0' },
    ], { duration: milliseconds, easing: style.getPropertyValue('--ease-out').trim() });
  };
  const state = { direction: 'all' };
  const layoutParts = new Map(cards.map(card => [card, [...card.querySelectorAll('[data-card-layout]')]]));
  let heightFrame = 0;
  let forceHeightMeasurement = false;
  let heightKey = '';
  const measureCardHeight = (force = false) => {
    const width = grid.getBoundingClientRect().width;
    if (!width) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const columns = Number(getComputedStyle(grid).getPropertyValue('--doctor-columns')) || 1;
    const key = [width.toFixed(2), columns, window.innerWidth, window.innerHeight, rem].join(':');
    if (!force && key === heightKey) return;
    const measure = document.createElement('div');
    measure.className = 'doctor-catalog__measure';
    measure.style.inlineSize = `${width / rem}rem`;
    measure.setAttribute('aria-hidden', 'true');
    measure.inert = true;
    const limit = document.createElement('div');
    limit.className = 'doctor-catalog__height-limit';
    measure.append(limit);
    const samples = [];
    cards.forEach(card => {
      [false, ...(columns > 1 ? [true] : [])].forEach(wide => {
        const sample = card.cloneNode(true);
        sample.hidden = false;
        sample.removeAttribute('id');
        sample.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
        [sample, ...sample.querySelectorAll('[data-card-layout]')].forEach(node => node.setAttribute('data-wide', String(wide)));
        measure.append(sample);
        samples.push({ sample, wide });
      });
    });
    grid.append(measure);
    try {
      let natural = 0;
      let readable = 0;
      samples.forEach(({ sample, wide }) => {
        natural = Math.max(natural, sample.getBoundingClientRect().height);
        const body = sample.querySelector('.specialist__body');
        const style = getComputedStyle(body);
        const children = [...body.children];
        const content = children.reduce((total, child) => {
          const childStyle = getComputedStyle(child);
          return total + child.getBoundingClientRect().height + (parseFloat(childStyle.marginTop) || 0) + (parseFloat(childStyle.marginBottom) || 0);
        }, 0);
        const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
        const gaps = (parseFloat(style.rowGap) || 0) * Math.max(0, children.length - 1);
        const linkStyle = getComputedStyle(sample.querySelector('.specialist__link'));
        const inset = (parseFloat(linkStyle.paddingTop) || 0) + (parseFloat(linkStyle.paddingBottom) || 0);
        // В обычной карточке оставляем минимум 4rem под фото, не сокращая текст и кнопку.
        readable = Math.max(readable, content + padding + gaps + inset + (wide ? 0 : rem * 4));
      });
      const height = resolveCardHeight(natural, readable, limit.getBoundingClientRect().height, rem / 4);
      grid.style.setProperty('--specialist-card-height', `${height / rem}rem`);
      heightKey = key;
    } finally {
      measure.remove();
    }
  };
  const scheduleCardHeight = (force = false) => {
    forceHeightMeasurement ||= force;
    if (heightFrame) return;
    heightFrame = requestAnimationFrame(() => {
      heightFrame = 0;
      measureCardHeight(forceHeightMeasurement);
      forceHeightMeasurement = false;
    });
  };
  const layoutGrid = () => {
    const columns = Number(getComputedStyle(grid).getPropertyValue('--doctor-columns')) || 1;
    const visibleCards = cards.filter(card => !card.hidden);
    const plan = planLayout(visibleCards.length, columns);
    let index = 0;
    cards.forEach(card => {
      const wide = !card.hidden && plan.wide.has(index);
      const mirrored = !card.hidden && index % 2 === 1;
      if (!card.hidden) index += 1;
      const value = String(wide);
      card.setAttribute('data-wide', value);
      card.setAttribute('data-mirrored', String(mirrored));
      layoutParts.get(card).forEach(part => {
        part.setAttribute('data-wide', value);
        part.setAttribute('data-mirrored', String(mirrored));
      });
    });
    if (cta) cta.hidden = !plan.needsCta;
    scheduleCardHeight();
  };
  const inDirection = card => state.direction === 'all' || (state.direction === 'child'
    ? card.dataset.patients.split(' ').includes('child')
    : card.dataset.directions.split(' ').includes(state.direction));
  const render = () => {
    let visible = 0;
    cards.forEach(card => {
      card.hidden = !inDirection(card);
      if (!card.hidden) visible += 1;
    });
    const pending = state.direction === 'child' && cards.some(card => card.dataset.children === 'unknown');
    buttons.forEach(button => button.setAttribute('aria-pressed', String(state[button.dataset.doctorFilter] === button.dataset.value)));
    grid.hidden = visible === 0;
    empty.hidden = visible !== 0;
    empty.querySelector('[data-doctor-empty-title]').textContent = pending ? 'Подберём врача для ребёнка' : 'Поможем выбрать специалиста';
    empty.querySelector('[data-doctor-empty-text]').textContent = pending
      ? 'Список врачей, принимающих детей, и возрастные ограничения уточняются. Оставьте заявку — администратор подскажет подходящего специалиста с учётом возраста ребёнка.'
      : 'По выбранным условиям пока нет специалистов. Измените фильтры или оставьте заявку — администратор поможет с выбором.';
    layoutGrid();
  };
  buttons.forEach(button => button.addEventListener('click', () => {
    const key = button.dataset.doctorFilter;
    const value = button.dataset.value;
    const changed = state[key] !== value;
    panelAnimation?.cancel();
    state[key] = value;
    render();
    if (changed) panelAnimation = fade(grid.hidden ? empty : grid, '--duration-base');
    const options = button.closest('.doctor-catalog__options');
    if (options.scrollWidth > options.clientWidth) {
      button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
    }
  }));
  const cancelAnimations = () => panelAnimation?.cancel();
  reduced.addEventListener('change', cancelAnimations);
  root.addEventListener('focusin', cancelAnimations);
  render();
  controls.hidden = false;
  scheduleFilterLayout();
  document.fonts?.ready.then(() => scheduleCardHeight(true));
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(layoutGrid).observe(grid);
  else window.addEventListener('resize', layoutGrid);
})();
