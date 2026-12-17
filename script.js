// Lumen: один наблюдатель переключает состояние, появление и скрытие делает CSS.
function initReveal() {
  const items = [...document.querySelectorAll('.reveal')];
  if (!items.length) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let observer;
  const sync = () => {
    observer?.disconnect();
    if (reduced.matches || !('IntersectionObserver' in window)) {
      items.forEach(item => item.setAttribute('data-reveal-visible', 'true'));
      return;
    }
    observer ??= new IntersectionObserver(entries => {
      entries.forEach(entry => {
        entry.target.setAttribute('data-reveal-visible', String(entry.isIntersecting));
      });
    }, { threshold: 0.15 });
    items.forEach(item => observer.observe(item));
  };
  sync();
  reduced.addEventListener('change', sync);
}

initReveal();

const hero = document.querySelector(".hero");
const topbar = document.querySelector(".topbar");
const header = document.querySelector(".header");

if (hero && topbar && header) {
  const updateHeroOffset = () => {
    const topbarHeight = topbar.getBoundingClientRect().height;
    const headerHeight = header.getBoundingClientRect().height;
    const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const offset = (topbarHeight + headerHeight) / rootFontSize;
    hero.style.setProperty("--hero-top-offset", offset + "rem");
  };

  updateHeroOffset();
  const observer = new ResizeObserver(updateHeroOffset);
  observer.observe(topbar, { box: "border-box" });
  observer.observe(header, { box: "border-box" });
}

function initMobileMenu() {
  const toggle = header?.querySelector("[data-burger]");
  const nav = header?.querySelector("[data-nav]");
  if (!toggle || !nav) return;

  const mobile = window.matchMedia("(max-width: 1339px)");
  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";

  const setOpen = (open) => {
    nav.toggleAttribute("data-menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
  };

  header.dataset.menuReady = "";
  toggle.addEventListener("click", () => setOpen(!isOpen()));
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a, button")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isOpen()) return;
    setOpen(false);
    toggle.focus({ preventScroll: true });
  });
  mobile.addEventListener("change", (event) => {
    if (!event.matches) setOpen(false);
  });
}

initMobileMenu();


// Services: native scroll-snap, arrows and desktop dragging, as in Lumen.
function initServices() {
  const track = document.querySelector('[data-slider="services"]');
  if (!track) return;
  const nav = document.querySelector('[data-slider-nav="services"]');
  const prev = nav?.querySelector('[data-slider-prev]');
  const next = nav?.querySelector('[data-slider-next]');
  const cards = [...track.querySelectorAll('.service-card')];
  if (!cards.length) return;
  const touch = window.matchMedia('(hover: none)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const behavior = () => reducedMotion.matches ? 'auto' : 'smooth';
  const step = () => cards[0].getBoundingClientRect().width
    + (parseFloat(getComputedStyle(track).columnGap) || 0);

  const update = () => {
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    if (prev) prev.disabled = track.scrollLeft <= 2;
    if (next) next.disabled = track.scrollLeft >= max - 2;
    if (nav) nav.hidden = max <= 2;
    if (!touch.matches) {
      cards.forEach(card => card.removeAttribute('data-active'));
      return;
    }
    const anchor = track.getBoundingClientRect().left
      + (parseFloat(getComputedStyle(track).scrollPaddingInlineStart) || 0);
    let active = cards[0];
    if (max > 2 && track.scrollLeft >= max - 2) {
      active = cards[cards.length - 1];
    } else {
      let nearest = Infinity;
      cards.forEach(card => {
        const distance = Math.abs(card.getBoundingClientRect().left - anchor);
        if (distance < nearest) { nearest = distance; active = card; }
      });
    }
    cards.forEach(card => card.setAttribute('data-active', String(card === active)));
  };

  prev?.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: behavior() }));
  next?.addEventListener('click', () => track.scrollBy({ left: step(), behavior: behavior() }));
  let ticking = false;
  track.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { update(); ticking = false; });
  }, { passive: true });
  window.addEventListener('resize', update);
  touch.addEventListener('change', update);
  const observer = new ResizeObserver(update);
  observer.observe(track);

  let drag = null;
  let moved = false;
  track.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    moved = false;
    drag = { x: event.clientX, scroll: track.scrollLeft };
  });
  window.addEventListener('pointermove', event => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > 5 && !moved) {
      moved = true;
      track.setAttribute('data-dragging', 'true');
    }
    if (moved) track.scrollLeft = drag.scroll - dx;
  });
  const finishDrag = () => {
    if (!drag) return;
    drag = null;
    track.removeAttribute('data-dragging');
    if (moved) {
      track.scrollTo({ left: Math.round(track.scrollLeft / step()) * step(), behavior: behavior() });
    }
  };
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', finishDrag);
  window.addEventListener('blur', finishDrag);
  track.addEventListener('click', event => {
    if (!moved) return;
    event.preventDefault();
    event.stopPropagation();
    moved = false;
  }, true);
  track.addEventListener('dragstart', event => event.preventDefault());

  cards.forEach(card => {
    card.addEventListener('click', event => {
      if (!touch.matches || card.getAttribute('data-active') === 'true') return;
      event.preventDefault();
      card.scrollIntoView({ behavior: behavior(), block: 'nearest', inline: 'start' });
    });
  });
  update();
}

initServices();

// Reusable single-open accordion. Without JS, all content stays readable.
function initAccordions() {
  document.querySelectorAll('[data-accordion]').forEach(accordion => {
    const entries = [...accordion.querySelectorAll('.accordion__trigger')].map(trigger => ({
      trigger,
      panel: document.getElementById(trigger.getAttribute('aria-controls')),
      animation: null,
    }));
    if (!entries.length || entries.some(entry => !entry.panel)) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const collapsible = accordion.hasAttribute('data-accordion-collapsible');

    const setPanel = (entry, open, animate) => {
      const { trigger, panel } = entry;
      const start = panel.getBoundingClientRect().height;
      entry.animation?.cancel();
      entry.animation = null;
      trigger.setAttribute('aria-expanded', String(open));
      if (open && !collapsible) trigger.setAttribute('aria-disabled', 'true');
      else trigger.removeAttribute('aria-disabled');
      panel.inert = !open;
      panel.setAttribute('aria-hidden', String(!open));
      panel.hidden = false;
      const end = open ? panel.scrollHeight : 0;
      if (!animate || reduced.matches || start === end) {
        panel.hidden = !open;
        return;
      }
      const style = getComputedStyle(accordion);
      const duration = style.getPropertyValue('--duration-base').trim();
      const milliseconds = parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const animation = panel.animate(
        [{ height: `${start / rem}rem` }, { height: `${end / rem}rem` }],
        { duration: milliseconds || 300, easing: style.getPropertyValue('--ease-out').trim() },
      );
      entry.animation = animation;
      animation.onfinish = () => {
        panel.hidden = !open;
        entry.animation = null;
      };
    };

    entries.forEach((entry, index) => {
      setPanel(entry, index === 0, false);
      entry.trigger.addEventListener('click', () => {
        const willOpen = entry.trigger.getAttribute('aria-expanded') !== 'true';
        if (!willOpen && !collapsible) return;
        entries.forEach(candidate => {
          const open = candidate === entry && willOpen;
          if (open !== (candidate.trigger.getAttribute('aria-expanded') === 'true')) {
            setPanel(candidate, open, true);
          }
        });
        accordion.dispatchEvent(new CustomEvent('accordion:change', {
          bubbles: true, detail: { trigger: entry.trigger, panel: entry.panel },
        }));
      });
    });
    reduced.addEventListener('change', () => {
      entries.forEach(entry => setPanel(entry,
        entry.trigger.getAttribute('aria-expanded') === 'true', false));
    });
  });
}

function initTechnologies() {
  document.querySelectorAll('.technology').forEach(section => {
    const layout = section.querySelector('.technology__layout');
    const wrapper = section.querySelector('.technology__accordion');
    const accordion = section.querySelector('[data-accordion]');
    const visual = section.querySelector('.technology__visual');
    if (!layout || !wrapper || !accordion || !visual) return;
    const desktop = window.matchMedia('(min-width: 1025px)');
    let request = 0;
    let frame = 0;
    let lastWidth = 0;
    const images = new Map();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let photoAnimation = null;

    const showPhoto = async panel => {
      const ticket = ++request;
      if (!desktop.matches) return;
      const original = panel.querySelector('img');
      if (!original) return;
      let photo = images.get(original.src);
      if (!photo) {
        photo = original.cloneNode();
        photo.className = 'technology__photo';
        if (panel.id.endsWith('photography-panel')) photo.classList.add('technology__photo--photography');
        photo.removeAttribute('data-technology-desktop-image');
        photo.loading = 'eager';
        photo.setAttribute('aria-hidden', 'true');
        visual.append(photo);
        images.set(original.src, photo);
      }
      try { await photo.decode(); } catch { return; }
      if (ticket !== request || !desktop.matches) return;
      const previous = [...images.values()].find(image => image.getAttribute('aria-hidden') === 'false');
      if (previous === photo) return;
      photoAnimation?.cancel();
      photoAnimation = null;
      images.forEach(image => {
        image.toggleAttribute('data-photo-outgoing', image === previous);
        image.setAttribute('aria-hidden', String(image !== photo));
      });
      const cleanup = () => {
        images.forEach(image => image.removeAttribute('data-photo-outgoing'));
      };
      if (!previous || reduced.matches) { cleanup(); return; }
      const styles = getComputedStyle(visual);
      const duration = styles.getPropertyValue('--duration-slow').trim();
      const milliseconds = parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000);
      // Start explicitly at zero, even on the first display of a newly decoded image.
      // The previous image stays fully opaque underneath until the fade finishes.
      const animation = photo.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: milliseconds,
        easing: styles.getPropertyValue('--ease-in-out').trim(),
      });
      photoAnimation = animation;
      animation.onfinish = () => {
        if (photoAnimation !== animation) return;
        photoAnimation = null;
        cleanup();
      };
    };

    const measure = () => {
      frame = 0;
      if (!desktop.matches) {
        wrapper.style.removeProperty('--technology-height');
        return;
      }
      // Measure every one-open state in an inert copy without touching the live panels.
      const clone = accordion.cloneNode(true);
      clone.setAttribute('aria-hidden', 'true');
      clone.inert = true;
      clone.removeAttribute('data-accordion');
      clone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      Object.assign(clone.style, {
        position: 'fixed', visibility: 'hidden', pointerEvents: 'none',
        width: `${accordion.getBoundingClientRect().width / rem}rem`,
        inset: '0 auto auto 0',
      });
      document.body.append(clone);
      const panels = [...clone.querySelectorAll('.accordion__panel')];
      const triggers = [...clone.querySelectorAll('.accordion__trigger')];
      panels.forEach(panel => panel.getAnimations().forEach(animation => animation.cancel()));
      let maximum = 0;
      panels.forEach((_, index) => {
        panels.forEach((panel, candidate) => { panel.hidden = index !== candidate; });
        triggers.forEach((trigger, candidate) => trigger.setAttribute('aria-expanded', String(index === candidate)));
        maximum = Math.max(maximum, clone.getBoundingClientRect().height);
      });
      clone.remove();
      wrapper.style.setProperty('--technology-height', `${Math.ceil(maximum) / rem}rem`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    accordion.querySelectorAll('.accordion__image').forEach(image => {
      image.setAttribute('data-technology-desktop-image', '');
    });
    [layout, wrapper, visual].forEach(node => node.setAttribute('data-technology-ready', ''));
    const currentPanel = () => document.getElementById(
      accordion.querySelector('[aria-expanded="true"]').getAttribute('aria-controls'));
    accordion.addEventListener('accordion:change', event => showPhoto(event.detail.panel));
    reduced.addEventListener('change', () => {
      if (reduced.matches) photoAnimation?.finish();
    });
    desktop.addEventListener('change', () => {
      photoAnimation?.finish();
      schedule();
      if (desktop.matches) showPhoto(currentPanel());
      else request++;
    });
    new ResizeObserver(entries => {
      const width = entries[0].contentRect.width;
      if (width !== lastWidth) { lastWidth = width; schedule(); }
    }).observe(accordion);
    new MutationObserver(schedule).observe(accordion, {
      childList: true, subtree: true, characterData: true,
    });
    document.fonts.ready.then(schedule);
    document.fonts.addEventListener('loadingdone', schedule);
    measure();
    showPhoto(currentPanel());
  });
}

initAccordions();
initTechnologies();

// Doctors: native scrolling and the same controls/dragging as services.
function initDoctors() {
  const section = document.querySelector('.doctors');
  const track = section?.querySelector('[data-slider="doctors"]');
  const nav = section?.querySelector('[data-slider-nav="doctors"]');
  if (!track || !nav || !track.children.length) return;
  const cards = [...track.children];
  const prev = nav.querySelector('[data-slider-prev]');
  const next = nav.querySelector('[data-slider-next]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const behavior = () => reduced.matches ? 'auto' : 'smooth';
  const step = () => cards[0].getBoundingClientRect().width
    + (parseFloat(getComputedStyle(track).columnGap) || 0);
  const update = () => {
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
    // Keep a focused control available when resizing makes all cards fit.
    nav.hidden = max <= 2 && !nav.contains(document.activeElement);
  };
  prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: behavior() }));
  next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: behavior() }));
  let frame = 0;
  const scheduleUpdate = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; update(); });
  };
  track.addEventListener('scroll', scheduleUpdate, { passive: true });
  new ResizeObserver(scheduleUpdate).observe(track);
  nav.addEventListener('focusout', scheduleUpdate);

  let drag = null;
  let moved = false;
  track.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    moved = false;
    drag = { x: event.clientX, scroll: track.scrollLeft };
  });
  window.addEventListener('pointermove', event => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > 5 && !moved) {
      moved = true;
      track.setAttribute('data-dragging', 'true');
    }
    if (moved) track.scrollLeft = drag.scroll - dx;
  });
  const finishDrag = () => {
    if (!drag) return;
    drag = null;
    track.removeAttribute('data-dragging');
    if (moved) track.scrollTo({ left: Math.round(track.scrollLeft / step()) * step(), behavior: behavior() });
  };
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', finishDrag);
  window.addEventListener('blur', finishDrag);
  track.addEventListener('click', event => {
    if (!moved) return;
    event.preventDefault();
    event.stopPropagation();
    moved = false;
  }, true);
  track.addEventListener('dragstart', event => event.preventDefault());
  track.addEventListener('focusin', event => {
    const card = event.target.closest('.doctor-card');
    if (!card || drag) return;
    const bounds = track.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    const padding = parseFloat(getComputedStyle(track).scrollPaddingInlineStart) || 0;
    if (rect.left < bounds.left + padding - 2 || rect.right > bounds.right - padding + 2) {
      card.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' });
    }
  });
  update();


}

initDoctors();

// Lumen's before/after curtain: pointer gestures and a native keyboard slider.
function initCases() {
  document.querySelectorAll('[data-compare]').forEach(box => {
    const range = box.querySelector('[data-compare-range]');
    if (!range) return;
    const setPosition = value => {
      const position = Math.round(Math.min(100, Math.max(0, value)));
      box.style.setProperty('--compare-position', `${position}%`);
      range.value = String(position);
      range.setAttribute('aria-valuetext',
        `До лечения — ${Math.round(position)}%, после — ${Math.round(100 - position)}%`);
    };
    range.addEventListener('input', () => setPosition(Number(range.value)));

    let pointer = null;
    let bounds = null;
    const fromPointer = event => {
      if (bounds?.width) setPosition((event.clientX - bounds.left) / bounds.width * 100);
    };
    const stop = event => {
      if (pointer !== event.pointerId) return;
      pointer = null;
      bounds = null;
      box.removeAttribute('data-dragging');
    };
    box.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || pointer !== null) return;
      event.preventDefault();
      pointer = event.pointerId;
      bounds = box.getBoundingClientRect();
      range.focus({ preventScroll: true });
      box.setPointerCapture(pointer);
      box.setAttribute('data-dragging', 'true');
      fromPointer(event);
    });
    box.addEventListener('pointermove', event => {
      if (event.pointerId === pointer) fromPointer(event);
    });
    box.addEventListener('pointerup', stop);
    box.addEventListener('pointercancel', stop);
    box.addEventListener('lostpointercapture', stop);
    setPosition(Number(range.value));
    range.hidden = false;
    box.setAttribute('data-compare-ready', '');
  });


}

initCases();

// Lumen's ARIA tabs. All price lists remain readable without JavaScript.
function initPrices() {
  document.querySelectorAll('[data-prices]').forEach(root => {
    const list = root.querySelector('[role="tablist"]');
    if (!list) return;
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    if (!tabs.length || panels.some(panel => !panel || !root.contains(panel))) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const section = root.closest('.prices');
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

    const select = (index, focus = false, scroll = false) => {
      const changed = tabs[index].getAttribute('aria-selected') !== 'true';
      panelAnimation?.cancel();
      tabs.forEach((tab, i) => {
        const selected = i === index;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[i].hidden = !selected;
      });
      const booking = root.querySelector('[data-booking-open]');
      if (booking) {
        booking.dataset.service = tabs[index].textContent.trim();
        booking.textContent = index === 0 ? 'Записаться на консультацию' : 'Записаться на приём';
      }
      if (focus) tabs[index].focus({ preventScroll: true });
      if (scroll) tabs[index].scrollIntoView({
        block: 'nearest', inline: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth',
      });
      if (changed) panelAnimation = fade(panels[index], '--duration-base');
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

    const cancelAnimations = () => {
      panelAnimation?.cancel();
    };
    reduced.addEventListener('change', cancelAnimations);
    section.addEventListener('focusin', cancelAnimations);
  });
}

initPrices();

// Контакты: виджет старого сайта загружается один раз, когда секция рядом.
function initContacts() {
  const section = document.querySelector('.contacts');
  const map = section?.querySelector('[data-contacts-map]');
  if (!map || map.querySelector('iframe')) return;
  const load = () => {
    if (map.querySelector('iframe')) return;
    const iframe = document.createElement('iframe');
    iframe.className = 'contacts__map-frame';
    iframe.title = 'Карта: Ортогранд, Санкт-Петербург, ул. Савушкина, 104 к.1';
    iframe.width = '800';
    iframe.height = '512';
    iframe.loading = 'lazy';
    iframe.allowFullscreen = true;
    iframe.src = map.dataset.src;
    map.append(iframe);
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      load();
      observer.disconnect();
    }, { rootMargin: '400px' });
    observer.observe(map);
    // При навигации с клавиатуры карта должна быть доступна до прокрутки.
    section.addEventListener('focusin', () => {
      load();
      observer.disconnect();
    }, { once: true });
  } else {
    load();
  }


}

initContacts();


// Lumen: два observer и набор видимых зон скрытия вместо обработчика scroll.
function initFloatCta() {
  const bar = document.querySelector('[data-float-cta]');
  const hero = document.querySelector('.hero');
  if (!bar || !hero || !('IntersectionObserver' in window)) return;
  const mobile = window.matchMedia('(max-width: 1339px)');
  const menu = document.querySelector('[data-nav]');
  const dialog = document.querySelector('[data-booking-modal]');
  const zones = [document.querySelector('#booking'), document.querySelector('.footer')].filter(Boolean);
  const state = { pastHero: false, inHideZone: new Set() };
  const render = () => {
    const overlayOpen = menu?.hasAttribute('data-menu-open') || dialog?.open;
    const visible = mobile.matches && state.pastHero && state.inHideZone.size === 0 && !overlayOpen;
    bar.toggleAttribute('data-visible', visible);
    bar.inert = !visible;
    bar.setAttribute('aria-hidden', String(!visible));
  };
  const heroObserver = new IntersectionObserver(([entry]) => {
    state.pastHero = !entry.isIntersecting;
    render();
  }, { rootMargin: '-40% 0px 0px 0px' });
  const zoneObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) state.inHideZone.add(entry.target);
      else state.inHideZone.delete(entry.target);
    });
    render();
  });
  heroObserver.observe(hero);
  zones.forEach(zone => zoneObserver.observe(zone));
  const overlayObserver = new MutationObserver(render);
  if (menu) overlayObserver.observe(menu, { attributes: true, attributeFilter: ['data-menu-open'] });
  if (dialog) overlayObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  mobile.addEventListener('change', render);
  bar.hidden = false;
  render();
}

initFloatCta();
