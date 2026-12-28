const photoAttributes = ['src', 'srcset', 'sizes', 'alt', 'width', 'height'];

for (const gallery of document.querySelectorAll('[data-about-gallery]')) {
  const lead = gallery.querySelector('[data-gallery-lead]');
  const leadImage = lead?.querySelector('img');
  const leadCaption = lead?.querySelector('figcaption');
  const thumbnails = [...gallery.querySelectorAll('[data-gallery-thumbnail]')];
  if (!leadImage || !leadCaption || !thumbnails.length) continue;

  const mobile = window.matchMedia('(max-width: 768px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const animations = [];
  let swapping = false;

  const cancelAnimations = () => {
    for (const animation of animations) animation.cancel();
  };
  leadCaption.setAttribute('aria-live', 'polite');
  leadCaption.setAttribute('aria-atomic', 'true');

  const readPhoto = (image, caption) => ({
    attributes: photoAttributes.map(name => [name, image.getAttribute(name)]),
    caption: caption.textContent,
  });

  const writePhoto = (image, caption, photo) => {
    for (const [name, value] of photo.attributes) {
      if (value === null) image.removeAttribute(name);
      else image.setAttribute(name, value);
    }
    caption.textContent = photo.caption;
  };

  const syncAvailability = () => {
    for (const button of thumbnails) button.disabled = !mobile.matches;
    if (!mobile.matches) cancelAnimations();
  };

  for (const button of thumbnails) {
    const image = button.querySelector('img');
    const caption = button.closest('figure')?.querySelector('figcaption');
    if (!image || !caption) continue;

    button.addEventListener('click', async () => {
      if (!mobile.matches || button.disabled || swapping) return;
      const previous = readPhoto(leadImage, leadCaption);
      const selected = readPhoto(image, caption);
      const targets = [leadImage, image, leadCaption];
      let applied = false;

      const applySwap = () => {
        if (applied) return;
        applied = true;
        writePhoto(leadImage, leadCaption, selected);
        writePhoto(image, caption, previous);
        button.setAttribute('aria-label', `Показать крупно: ${caption.textContent.trim()}`);
      };

      swapping = true;
      gallery.setAttribute('aria-busy', 'true');
      try {
        const style = getComputedStyle(gallery);
        const time = style.getPropertyValue('--duration-base').trim();
        const duration = parseFloat(time) * (time.endsWith('ms') ? 1 : 1000);
        const easing = style.getPropertyValue('--ease-out').trim() || 'ease-out';
        if (reducedMotion.matches || !Number.isFinite(duration) || duration <= 0 ||
            targets.some(target => typeof target.animate !== 'function')) {
          applySwap();
          return;
        }

        const fade = async (from, to) => {
          const phase = targets.map(target => target.animate(
            [{ opacity: from }, { opacity: to }],
            { duration: duration / 2, easing, fill: 'forwards' },
          ));
          animations.push(...phase);
          await Promise.all(phase.map(animation => animation.finished));
        };

        await fade(1, 0);
        applySwap();
        await fade(0, 1);
      } catch {
        // При resize или смене настройки движения завершаем обмен без скрытых фото.
        applySwap();
      } finally {
        cancelAnimations();
        animations.length = 0;
        swapping = false;
        gallery.removeAttribute('aria-busy');
      }
    });
  }

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) cancelAnimations();
  });
  mobile.addEventListener('change', syncAvailability);
  syncAvailability();
}

for (const block of document.querySelectorAll('[data-research-publications]')) {
  const list = block.querySelector('[data-publications-list]');
  const button = block.querySelector('[data-publications-toggle]');
  if (!list || !button) continue;
  const items = [...list.children];
  const extra = items.slice(4);

  const publicationMobile = window.matchMedia('(max-width: 767px)');
  const sizeNumbers = () => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (!items.length || !list.clientWidth || !Number.isFinite(rem) || rem <= 0) return;
    const cards = items.map(item => item.querySelector('.about-research__publication-link'));
    const numbers = items.map(item => item.querySelector('.about-research__publication-number'));
    if (cards.some(card => !card) || numbers.some(number => !number)) return;
    const saved = items.map(item => ({
      hidden: item.hidden,
      span: item.style.getPropertyValue('--research-card-span'),
    }));
    try {
      // Измеряем и скрытые работы в обычной ширине колонки, до следующей отрисовки.
      items.forEach(item => {
        item.hidden = false;
        item.style.setProperty('--research-card-span', '1');
      });
      list.style.removeProperty('--research-card-height');
      list.style.removeProperty('--research-number-width');
      list.style.setProperty('--font-size-research-number', '0rem');
      const style = getComputedStyle(cards[0]);
      const inset = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']
        .reduce((sum, key) => sum + (parseFloat(style[key]) || 0), 0);
      const limit = Math.min(...cards.map(card => card.clientWidth)) / 4;
      let height = 0;
      let number = 0;
      for (let pass = 0; pass < 8; pass += 1) {
        height = Math.max(...cards.map(card => card.getBoundingClientRect().height));
        if (publicationMobile.matches) break;
        const next = Math.min(Math.max(0, height - inset), limit);
        list.style.setProperty('--font-size-research-number', `${next / rem}rem`);
        const width = Math.max(...numbers.map(element => element.getBoundingClientRect().width));
        list.style.setProperty('--research-number-width', `${Math.ceil(width / 4) * 4 / rem}rem`);
        if (Math.abs(next - number) < 0.25) break;
        number = next;
      }
      height = Math.max(...cards.map(card => card.getBoundingClientRect().height));
      list.style.setProperty('--research-card-height', `${Math.ceil(height / 4) * 4 / rem}rem`);
    } finally {
      items.forEach((item, index) => {
        item.hidden = saved[index].hidden;
        if (saved[index].span) item.style.setProperty('--research-card-span', saved[index].span);
        else item.style.removeProperty('--research-card-span');
      });
    }
  };
  publicationMobile.addEventListener('change', sizeNumbers);

  if (typeof ResizeObserver !== 'undefined') {
    let lastWidth = -1;
    const observer = new ResizeObserver(entries => {
      const width = entries[0].contentRect.width;
      if (width === lastWidth) return;
      lastWidth = width;
      sizeNumbers();
    });
    observer.observe(list);
  }
  document.fonts?.ready.then(sizeNumbers);

  const fillRows = () => {
    const visible = items.filter(item => !item.hidden);
    visible.forEach((item, index) => {
      const span = visible.length % 2 && index === visible.length - 1 ? 2 : 1;
      item.style.setProperty('--research-card-span', String(span));
    });
    sizeNumbers();
  };

  const setExpanded = expanded => {
    for (const item of extra) item.hidden = !expanded;
    fillRows();
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? 'Свернуть публикации' : 'Все публикации';
  };

  if (!extra.length) {
    fillRows();
    continue;
  }
  setExpanded(false);
  button.hidden = false;
  button.addEventListener('click', () => {
    setExpanded(button.getAttribute('aria-expanded') !== 'true');
  });
}


(() => {
  const root = document.querySelector('[data-research-tabs]');
  const tablist = root?.querySelector('[role="tablist"]');
  if (!tablist) return;
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  if (!tabs.length || panels.some(panel => !panel || !root.contains(panel))) return;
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

  const select = (index, focus = false) => {
    const changed = tabs[index].getAttribute('aria-selected') !== 'true';
    panelAnimation?.cancel();
    tabs.forEach((tab, current) => {
      const selected = current === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[current].hidden = !selected;
    });
    if (focus) tabs[index].focus({ preventScroll: true });
    if (focus || tablist.contains(document.activeElement)) {
      tabs[index].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
    if (changed) panelAnimation = fade(panels[index], '--duration-base');
  };
  tabs.forEach((tab, index) => {
    panels[index].setAttribute('role', 'tabpanel');
    panels[index].setAttribute('aria-labelledby', tab.id);
    panels[index].tabIndex = 0;
    panels[index].querySelector('[data-research-category]').hidden = true;
    tab.addEventListener('click', () => select(index));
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
      select(next, true);
    });
  });
  select(0);
  tablist.hidden = false;

  const selectHashPanel = () => {
    const target = document.getElementById(window.location.hash.slice(1));
    const index = panels.findIndex(panel => panel === target || panel.contains(target));
    if (index < 0) return;
    select(index);
    root.closest('.about-research')?.scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  window.addEventListener('hashchange', selectHashPanel);
  selectHashPanel();

  const cancelAnimations = () => {
    panelAnimation?.cancel();
  };
  reduced.addEventListener('change', cancelAnimations);
  root.addEventListener('focusin', cancelAnimations);
})();
