(() => {
  const logo = document.querySelector('.preloader-preview__logo');
  const replay = document.querySelector('[data-preloader-replay]');
  if (!logo || !replay || typeof logo.animate !== 'function') return;

  const teeth = [...logo.querySelectorAll('[data-tooth]')];
  const line = logo.querySelector('[data-draw-line]');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let animations = [];

  const cancel = () => {
    animations.forEach((animation) => animation.cancel());
    animations = [];
  };

  const play = () => {
    cancel();
    if (motion.matches) return;

    const styles = getComputedStyle(logo);
    const milliseconds = (token) => {
      const value = styles.getPropertyValue(token).trim();
      return parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
    };
    const appear = milliseconds('--duration-slow');
    const stagger = milliseconds('--stagger-step');
    const draw = appear * 2;
    const delay = appear + stagger;
    const ease = styles.getPropertyValue('--ease-out').trim();

    animations = teeth.map((tooth, index) => tooth.animate([
      { opacity: 0, translate: '0 0.25rem' },
      { opacity: 1, translate: '0 0' },
    ], { duration: appear, delay: index * stagger, easing: ease, fill: 'both' }));

    // pathLength нормализует длину: один штрих проходит весь открытый контур без маски.
    animations.push(line.animate([
      { strokeDasharray: '1 1', strokeDashoffset: '1', opacity: 0, offset: 0 },
      { strokeDasharray: '1 1', strokeDashoffset: '0.999', opacity: 1, offset: 0.001 },
      { strokeDasharray: '1 1', strokeDashoffset: '0', opacity: 1, offset: 1 },
    ], { duration: draw, delay, easing: 'linear', fill: 'both' }));
  };

  replay.hidden = false;
  replay.addEventListener('click', play);
  motion.addEventListener('change', cancel);
  play();
})();