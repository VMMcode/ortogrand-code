import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
const { JSDOM } = await import(process.env.ORTOGRAND_TEST_JSDOM || 'jsdom');
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const html = await read('doctor.html');
const vendor = (await read('assets/js/vendor/nice-select2.esm.js')).replace(/export\{[^}]+\};?\s*$/, 'window.__niceSelect = De;');
const sources = await Promise.all(['assets/js/booking-data.mjs', 'assets/js/booking-model.mjs', 'assets/js/booking-calendar.mjs', 'assets/js/booking.mjs'].map(read));
const application = sources.map(source => source.replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '')).join('\n');
const profile = (await read('assets/js/doctor.mjs')).replace(/^import .*;\s*$/gm, '');
const pause = () => new Promise(resolve => setTimeout(resolve, 20));
function mount(stored, markup = html, compact = true) {
  const dom = new JSDOM(markup, { url: 'https://local.ortogrand.test/doctor.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const media = new Map();
  w.matchMedia = query => {
    if (!media.has(query)) media.set(query, {
      matches: query === '(max-width: 1099px)' ? compact : true,
      listeners: [],
      addEventListener(type, listener) { if (type === 'change') this.listeners.push(listener); },
      change(matches) { this.matches = matches; this.listeners.forEach(listener => listener({ matches })); },
    });
    return media.get(query);
  };
  w.Element.prototype.scrollIntoView = () => {};
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
  w.setTimeout = callback => setTimeout(callback, 0);
  w.fetch = () => { throw new Error('Demo must not send requests'); };
  if (stored) w.sessionStorage.setItem('ortogrand.booking.v1', JSON.stringify(stored));
  w.eval(`(function(){${vendor}})()`);
  w.eval(`(function(){const niceSelect = window.__niceSelect;\n${application}\n})()`);
  w.eval(`(function(){${profile}\n})()`);
  const d = w.document;
  const field = (kind, name) => d.querySelector(`[data-booking-instance="${kind}"] [name="${name}"]`);
  return { dom, w, d, field, media };
}
const draft = { name: 'Тест', phone: '+7 (999) 123-45-67', service: 'extraction', doctor: 'lunyov', date: '', time: 'day' };

test('первый вход выбирает врача в обоих экземплярах формы', async () => {
  const a = mount();
  assert.equal(a.field('inline', 'doctor-id').value, 'saunina');
  assert.equal(a.field('modal', 'doctor-id').value, 'saunina');
  assert.equal(a.field('inline', 'service-id').value, 'braces');
  await pause(); a.dom.window.close();
});
test('несовместимая услуга из черновика сбрасывается, контакты сохраняются', async () => {
  const a = mount(draft);
  assert.equal(a.field('inline', 'doctor-id').value, 'saunina');
  assert.equal(a.field('inline', 'service-id').value, 'braces');
  assert.equal(a.field('inline', 'your-name').value, draft.name);
  assert.equal(a.field('inline', 'your-phone').value, draft.phone);
  assert.equal(a.d.querySelector('[name="time-period"][value="day"]').checked, true);
  await pause(); a.dom.window.close();
});
test('совместимая услуга из черновика сохраняется', async () => {
  const a = mount({ ...draft, service: 'braces', doctor: 'didigova' });
  assert.equal(a.field('inline', 'doctor-id').value, 'saunina');
  assert.equal(a.field('inline', 'service-id').value, 'braces');
  await pause(); a.dom.window.close();
});
test('каждый вход модалки выбирает врача профиля после чужого выбора', async () => {
  const a = mount();
  for (const trigger of a.d.querySelectorAll('[data-booking-open]')) {
    const select = a.field('inline', 'doctor-id');
    select.value = 'didigova'; select.dispatchEvent(new a.w.Event('change', { bubbles: true }));
    trigger.click();
    assert.equal(a.field('modal', 'doctor-id').value, 'saunina');
    assert.equal(a.d.querySelector('[data-booking-modal]').open, true);
    a.d.querySelector('[data-booking-close]').click();
  }
  await pause(); a.dom.window.close();
});
test('сброс и возврат из bfcache восстанавливают пустой выбор, сохраняя выбор пользователя', async () => {
  const a = mount();
  a.d.querySelector('[data-booking-instance="inline"] [data-booking-reset]').click();
  await pause();
  assert.equal(a.field('inline', 'doctor-id').value, 'saunina');
  const doctor = a.field('inline', 'doctor-id');
  doctor.value = ''; doctor.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  a.w.dispatchEvent(new a.w.PageTransitionEvent('pageshow', { persisted: true }));
  assert.equal(doctor.value, 'saunina');
  doctor.value = 'didigova'; doctor.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  a.w.dispatchEvent(new a.w.PageTransitionEvent('pageshow', { persisted: true }));
  assert.equal(doctor.value, 'didigova');
  await pause(); a.dom.window.close();
});
test('SEO, локальные ресурсы, ссылки, уникальные ID и ARIA после создания форм', async () => {
  const a = mount();
  assert.equal(a.d.querySelectorAll('h1').length, 1);
  assert.equal(a.d.querySelector('body').firstElementChild.className, 'skip-link');
  assert.equal(a.d.querySelector('link[rel="canonical"]').getAttribute('href'), 'https://ortogrand.ru/saunina-anastasiya-andreevna');
  const graph = JSON.parse(a.d.querySelector('[type="application/ld+json"]').textContent)['@graph'];
  assert.equal(graph.find(item => item['@type'] === 'Person').worksFor['@id'], graph.find(item => item['@type'] === 'Dentist')['@id']);
  assert.equal(graph.find(item => item['@type'] === 'BreadcrumbList').itemListElement.length, 3);
  const ids = [...a.d.querySelectorAll('[id]')].map(el => el.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const el of a.d.querySelectorAll('[for], [aria-controls], [aria-labelledby], [aria-describedby]')) {
    for (const attr of ['for', 'aria-controls', 'aria-labelledby', 'aria-describedby']) {
      for (const id of (el.getAttribute(attr) || '').split(/\s+/).filter(Boolean)) assert.ok(a.d.getElementById(id), `${attr}: ${id}`);
    }
  }
  for (const el of a.d.querySelectorAll('[src], [href]')) {
    const value = el.getAttribute('src') || el.getAttribute('href');
    if (value.startsWith('#')) assert.ok(a.d.getElementById(value.slice(1)), value);
    else if (!/^(?:https?:|tel:|mailto:)/.test(value)) {
      const [path, anchor] = value.split('#');
      await access(new URL(`../${path}`, import.meta.url));
      if (anchor) assert.ok((await read(path)).includes(`id="${anchor}"`), `Missing anchor: ${value}`);
    }
  }
  for (const image of a.d.querySelectorAll('img')) assert.ok(image.hasAttribute('alt') && image.width && image.height);
  assert.ok(!a.d.querySelector('link[href$="index.css"]'));
  assert.ok(!a.d.querySelector('.header__link[aria-current="page"]'));
  await pause(); a.dom.window.close();
});
test('сокращённый профиль сохраняет обязательные блоки, запись и только существующие чипы', async () => {
  const minimal = new JSDOM(html);
  for (const section of minimal.window.document.querySelectorAll('.doctor-visit, .about-research, .cases, .about-founders')) section.remove();
  const a = mount(null, minimal.serialize());
  assert.ok(a.d.getElementById('education'));
  assert.ok(a.d.getElementById('booking'));
  assert.equal(a.field('inline', 'doctor-id').value, 'saunina');
  assert.equal(a.d.querySelectorAll('.services-navigation__chip').length, 4);
  assert.equal(a.d.querySelector('[data-doctor-navigation]').hidden, false);
  for (const link of a.d.querySelectorAll('.services-navigation__chip')) assert.ok(a.d.querySelector(link.hash));
  assert.ok(!a.d.querySelector('.doctor-profile section:empty'));
  await pause(); a.dom.window.close(); minimal.window.close();
});

test('компактный hero с крошками и одной строкой регалий, секции в заданном порядке', async () => {
  const a = mount(null, html, false);
  const hero = a.d.querySelector('main > .hero');
  assert.equal(hero.querySelector('.breadcrumbs'), null);
  assert.ok(a.d.querySelector('main > .breadcrumbs')); 
  assert.ok(hero.querySelector('.hero__portrait'));
  assert.match(hero.querySelector('.hero__meta').textContent, /Стаж 10 лет/);
  assert.equal(hero.querySelector('.hero__benefits, .hero__degree'), null);
  assert.equal(a.d.querySelector('.doctor-quote'), null);
  assert.deepEqual([...a.d.querySelectorAll('main > section')].map(section => section.id || section.classList[0]), [
    'hero', 'services-navigation', 'concerns', 'doctor-services', 'approach', 'first-visit',
    'education', 'science', 'results', 'reviews', 'questions', 'doctors', 'booking', 'contacts',
  ]);
  for (const section of a.d.querySelectorAll('main > section')) assert.ok(section.querySelector(':scope > .container'));
  assert.equal(a.d.querySelector('#questions').hidden, true);
  assert.equal(a.d.querySelector('.services-navigation__chip[href="#questions"]'), null);
  assert.equal(a.d.querySelector('.contacts-strip .button'), null);
  await pause(); a.dom.window.close();
});

test('задачи без ссылок; услуги — три цельные карточки с собственными страницами и ценами', async () => {
  const a = mount();
  assert.equal(a.d.querySelectorAll('#concerns a').length, 0);
  const links = [...a.d.querySelectorAll('.doctor-services__item > a')];
  assert.equal(links.length, 3);
  assert.deepEqual(links.map(link => link.getAttribute('href')), ['./service.html', './elaynery.html', './detskaya-ortodontiya.html']);
  assert.match(links[0].textContent, /45\s000\s₽ за челюсть/);
  assert.match(links[1].textContent, /289\s000\s₽/);
  assert.match(links[2].textContent, /18\s000\s₽/);
  for (const link of links) {
    assert.ok(link.querySelector('h3'));
    assert.ok(link.querySelector('.catalog-card__description'));
    assert.ok(link.querySelector('.catalog-card__arrow'));
    assert.equal(link.querySelectorAll('a, button').length, 0);
  }
  assert.equal(a.d.querySelector('#first-visit a[href$="#prices"]').getAttribute('href'), './index.html#prices');
  assert.equal(a.d.querySelector('#science a').getAttribute('href'), './about.html#research');
  assert.equal(a.d.querySelector('.breadcrumbs [aria-current="page"]').textContent, 'Анастасия Саунина');
  assert.equal(a.d.querySelector('h1').textContent, 'Анастасия Андреевна Саунина');
  assert.ok(!a.d.querySelector('.doctor-diplomas'));
  assert.ok(!a.d.querySelector('.doctor-diplomas__dialog'));
  await pause(); a.dom.window.close();
});

test('при двух выведенных разделах чипы скрываются, без мёртвых якорей', async () => {
  const minimal = new JSDOM(html);
  for (const section of minimal.window.document.querySelectorAll('.doctor-services, .doctor-visit, .about-research, .cases, .reviews, .about-founders')) section.remove();
  const a = mount(null, minimal.serialize());
  assert.equal(a.d.querySelectorAll('.services-navigation__chip').length, 2);
  assert.equal(a.d.querySelector('[data-doctor-navigation]').hidden, true);
  await pause(); a.dom.window.close(); minimal.window.close();
});

for (const count of [1, 2, 3, 6]) {
  test(`${count} отзывов: общая сетка услуги без отдельного слайдера профиля`, async () => {
    const fixture = new JSDOM(html);
    const list = fixture.window.document.querySelector('.reviews__list');
    const original = list.firstElementChild;
    list.replaceChildren(original);
    for (let index = 1; index < count; index++) list.append(original.cloneNode(true));
    const a = mount(null, fixture.serialize());
    assert.equal(a.d.querySelectorAll('.reviews__card').length, count);
    assert.equal(a.d.querySelector('.reviews__head .slider-nav'), null);
    assert.equal(a.d.querySelector('.reviews__list').hasAttribute('data-reviews-slider'), false);
    assert.equal(a.d.querySelectorAll('.reviews__source').length, count);
    await pause(); a.dom.window.close(); fixture.window.close();
  });
}

test('предоставленный скан открывается в одном диалоге, подпись и фокус сохраняются', async () => {
  const fixture = new JSDOM(html);
  fixture.window.document.getElementById('education').insertAdjacentHTML('beforeend', `
    <div class="doctor-diplomas"><ul class="doctor-diplomas__list" role="list"><li class="doctor-diplomas__item">
      <a class="doctor-diplomas__link" href="assets/img/saunina.webp" data-diploma-open>
        <img class="doctor-diplomas__image" src="assets/img/saunina.webp" width="1086" height="1448" alt="Тестовый скан" loading="lazy">
        <span class="doctor-diplomas__caption">Тестовый курс, 2026</span>
      </a>
    </li></ul></div>`);
  const a = mount(null, fixture.serialize());
  const link = a.d.querySelector('[data-diploma-open]');
  link.focus(); link.click();
  const dialog = a.d.querySelector('.doctor-diplomas__dialog');
  assert.equal(dialog.open, true);
  assert.equal(dialog.querySelector('img').alt, 'Тестовый курс, 2026');
  assert.equal(dialog.querySelector('img').width, 1086);
  assert.equal(dialog.querySelector('img').height, 1448);
  dialog.querySelector('button').click();
  assert.equal(dialog.open, false);
  assert.equal(a.d.activeElement, link);
  link.click();
  assert.equal(a.d.querySelectorAll('.doctor-diplomas__dialog').length, 1);
  assert.equal(dialog.open, true);
  await pause(); a.dom.window.close(); fixture.window.close();
});

test('условия скрывают пустые секции и их ссылки, коллеги без текущего врача', async () => {
  const fixture = new JSDOM(html);
  const d = fixture.window.document;
  for (const selector of ['.doctor-services__list', '.about-research__patents', '.reviews__list', '.treatment-path__list']) d.querySelector(selector).replaceChildren();
  d.querySelector('.doctor-care__list').replaceChildren();
  const a = mount(null, fixture.serialize());
  for (const id of ['concerns', 'doctor-services', 'science', 'reviews', 'education']) {
    assert.equal(a.d.getElementById(id).hidden, true, id);
    assert.equal(a.d.querySelector(`.services-navigation__chip[href="#${id}"]`), null);
  }
  assert.equal(a.d.querySelector('#first-visit').hidden, false);
  assert.equal(a.d.querySelector('.doctor-card__name').textContent, 'Валерия Дидигова');
  assert.equal(a.d.querySelectorAll('.doctor-card').length, 10);
  assert.equal(a.d.querySelector('.doctor-card__button[href="./doctor.html"]'), null);
  await pause(); a.dom.window.close(); fixture.window.close();
});
test('навигация не выделяет чип при прокрутке', async () => {
  const fixture = new JSDOM(html);
  const a = mount(null, fixture.serialize());
  const sections = [...a.d.querySelectorAll('[data-doctor-section]')];
  sections.forEach(section => { section.getBoundingClientRect = () => ({ top: 1000, height: 100 }); });
  a.d.querySelector('#education').getBoundingClientRect = () => ({ top: 0, height: 100 });
  a.w.dispatchEvent(new a.w.Event('scroll'));
  await pause();
  assert.equal(a.d.querySelectorAll('.services-navigation__chip[aria-current]').length, 0);
  a.dom.window.close(); fixture.window.close();
});

for (const count of [0, 2, 3, 5]) {
  test(`FAQ: ${count} заполненных ответов, порог показа три`, async () => {
    const fixture = new JSDOM(html);
    [...fixture.window.document.querySelectorAll('#questions .accordion__content')].slice(0, count).forEach((answer, index) => {
      answer.textContent = `Тестовый ответ ${index + 1}`;
    });
    const a = mount(null, fixture.serialize());
    assert.equal(a.d.getElementById('questions').hidden, count < 3);
    assert.equal(Boolean(a.d.querySelector('.services-navigation__chip[href="#questions"]')), count >= 3);
    const filled = [...a.d.querySelectorAll('#questions .accordion__item')].filter(item => !item.hidden);
    assert.equal(filled.length, count);
    if (count) {
      assert.equal(filled[0].querySelector('.accordion__trigger').getAttribute('aria-expanded'), 'true');
      assert.equal(filled[0].querySelector('.accordion__panel').hidden, false);
    }
    await pause(); a.dom.window.close(); fixture.window.close();
  });
}
test('научные фильтры, пустые типы и раскрытие публикаций после первых пяти', async () => {
  const fixture = new JSDOM(html);
  const d = fixture.window.document;
  const list = d.querySelector('.about-research__patents');
  for (let index = 0; index < 6; index++) {
    const row = list.firstElementChild.cloneNode(true);
    row.dataset.scienceType = 'publications';
    list.append(row);
  }
  d.querySelector('.doctor-catalog__options').insertAdjacentHTML('beforeend', '<li class="doctor-catalog__option"><button type="button" class="doctor-catalog__filter" data-science-filter="publications">Публикации</button></li><li class="doctor-catalog__option"><button class="doctor-catalog__filter" data-science-filter="conferences">Конференции</button></li>');
  const a = mount(null, fixture.serialize());
  const visible = type => [...a.d.querySelectorAll(`[data-science-type="${type}"]`)].filter(row => !row.hidden).length;
  assert.equal(a.d.querySelector('[data-science-filter="conferences"]'), null);
  assert.equal(visible('publications'), 5);
  a.d.querySelector('[data-science-filter="patents"]').click();
  assert.equal(visible('patents'), 1);
  assert.equal(visible('publications'), 0);
  a.d.querySelector('[data-science-filter="publications"]').click();
  assert.equal(visible('publications'), 5);
  a.d.querySelector('[data-science-more]').click();
  assert.equal(visible('publications'), 6);
  assert.equal(a.d.querySelector('[data-science-more]').hidden, true);
  await pause(); a.dom.window.close(); fixture.window.close();
});
test('одна задача использует строки, а шестая не растягивает бенто', async () => {
  for (const count of [1, 6]) {
    const fixture = new JSDOM(html);
    const list = fixture.window.document.querySelector('.doctor-care__list');
    if (count === 1) while (list.children.length > 1) list.lastElementChild.remove();
    else list.append(list.firstElementChild.cloneNode(true));
    const a = mount(null, fixture.serialize());
    assert.equal(a.d.getElementById('concerns').hidden, false);
    assert.equal(a.d.querySelector('.doctor-care__list').dataset.layout, count === 1 ? 'rows' : 'bento');
    assert.equal([...a.d.querySelectorAll('.doctor-care__card')].filter(card => !card.hidden).length, Math.min(5, count));
    await pause(); a.dom.window.close(); fixture.window.close();
  }
});

test('подход виден без утверждения при заполненном тексте, без портрета подпись сохраняется', async () => {
  for (const empty of [false, true]) {
    const fixture = new JSDOM(html);
    const section = fixture.window.document.getElementById('approach');
    section.querySelector('img').remove();
    if (empty) section.querySelector('blockquote').textContent = '';
    const a = mount(null, fixture.serialize());
    assert.equal(a.d.getElementById('approach').hidden, empty);
    assert.equal(Boolean(a.d.querySelector('.services-navigation__chip[href="#approach"]')), !empty);
    assert.match(a.d.querySelector('#approach figcaption').textContent, /Анастасия Саунина/);
    await pause(); a.dom.window.close(); fixture.window.close();
  }
});
