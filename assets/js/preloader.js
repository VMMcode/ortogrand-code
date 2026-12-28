(() => {
  const preloader = document.querySelector('[data-preloader]');
  if (!preloader) return;

  try {
    const sessionKey = 'ortogrand:preloader-seen';
    if (window.sessionStorage.getItem(sessionKey) === '1') {
      preloader.remove();
      return;
    }
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // Если браузер запретил хранилище, не повторяем прелоадер на каждом переходе.
    preloader.remove();
    return;
  }

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || typeof preloader.animate !== 'function') {
    preloader.remove();
    return;
  }

  let animations = [];
  let deadline;
  let removed = false;
  let leaving = false;
  let drawn = false;
  let loaded = document.readyState === 'complete';

  const remove = () => {
    if (removed) return;
    removed = true;
    clearTimeout(deadline);
    window.removeEventListener('load', onLoad);
    window.removeEventListener('pagehide', remove);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('focusin', remove);
    motion.removeEventListener('change', remove);
    animations.forEach((animation) => animation.cancel());
    preloader.remove();
  };

  const milliseconds = (styles, token) => {
    const value = styles.getPropertyValue(token).trim();
    return parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
  };

  const dismiss = () => {
    if (removed || leaving) return;
    leaving = true;
    preloader.setAttribute('data-leaving', '');
    try {
      const styles = getComputedStyle(preloader);
      const fade = preloader.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: milliseconds(styles, '--duration-slow'),
        easing: styles.getPropertyValue('--ease-in-out').trim(),
        fill: 'forwards',
      });
      animations.push(fade);
      fade.finished.then(remove, remove);
    } catch {
      remove();
    }
  };

  function onLoad() {
    loaded = true;
    if (drawn) dismiss();
  }

  function onPageShow(event) {
    if (event.persisted) remove();
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') remove();
  }

  window.addEventListener('load', onLoad, { once: true });
  window.addEventListener('pagehide', remove, { once: true });
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('focusin', remove, { once: true });
  motion.addEventListener('change', remove, { once: true });
  // Сторонние ресурсы не должны удерживать экран загрузки бесконечно.
  deadline = setTimeout(remove, 4000);

  try {
    const logo = preloader.querySelector('.preloader__logo');
    const styles = getComputedStyle(logo);
    const appear = milliseconds(styles, '--duration-slow');
    const stagger = milliseconds(styles, '--stagger-step');
    const startDelay = milliseconds(styles, '--duration-fast');
    const ease = styles.getPropertyValue('--ease-out').trim();

    animations = [...logo.querySelectorAll('[data-tooth]')].map((tooth, index) =>
      tooth.animate([
        { opacity: 0, translate: '0 0.25rem' },
        { opacity: 1, translate: '0 0' },
      ], { duration: appear, delay: startDelay + index * stagger, easing: ease, fill: 'both' }),
    );

    const line = logo.querySelector('[data-draw-line]').animate([
      { strokeDasharray: '1 1', strokeDashoffset: '1', opacity: 0, offset: 0 },
      { strokeDasharray: '1 1', strokeDashoffset: '0.999', opacity: 1, offset: 0.001 },
      { strokeDasharray: '1 1', strokeDashoffset: '0', opacity: 1, offset: 1 },
    ], { duration: appear * 2, delay: startDelay + appear + stagger, easing: 'linear', fill: 'both' });

    animations.push(line);
    line.finished.then(() => {
      drawn = true;
      if (loaded) dismiss();
    }, remove);
    preloader.hidden = false;
  } catch {
    remove();
  }
})();