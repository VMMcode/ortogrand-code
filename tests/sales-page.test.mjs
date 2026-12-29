import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { JSDOM } = await import(process.env.ORTOGRAND_TEST_JSDOM || 'jsdom');
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const html = await read('sales.html');
const source = await read('assets/js/sales.mjs');
const data = (await read('assets/js/booking-data.mjs')).replace(/^export /gm, '');
const vendor = (await read('assets/js/vendor/nice-select2.esm.js')).replace(/export\{[^}]+\};?\s*$/, 'window.__niceSelect = De;');
const modules = await Promise.all(['booking-model.mjs', 'booking-calendar.mjs', 'booking.mjs'].map(name => read(`assets/js/${name}`)));
const booking = modules.map(code => code.replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '')).join('\n');
const application = `{ const niceSelect = window.__niceSelect;\n${booking}\n}\n` + source.replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '');
const tick = () => new Promise(resolve => setTimeout(resolve, 25));
function mount(width = 1440, hash = '', stored) {
  const dom = new JSDOM(html, { url: `https://local.ortogrand.test/sales.html${hash}`, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const media = new Map();
  w.matchMedia = query => {
    if (!media.has(query)) media.set(query, {
      matches: query === '(max-width: 1023px)' ? width <= 1023 : query === '(max-width: 639px)' ? width <= 639 : true,
      listeners: [], addEventListener(type, callback) { this.listeners.push(callback); },
    });
    return media.get(query);
  };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
  w.Element.prototype.scrollIntoView = () => {};
  w.fetch = () => { throw new Error('No requests allowed in static demo'); };
  w.setTimeout = callback => setTimeout(callback, 0);
  if (stored) w.sessionStorage.setItem('ortogrand.booking.v1', stored);
  w.eval(`(function(){${vendor}})()`);
  w.eval(`(function(){${data}\n${application}\nwindow.__planSales = planOfferLayout;})()`);
  const d = w.document;
  return { dom, w, d, media, field: (kind, name) => d.querySelector(`[data-booking-instance="${kind}"] [name="${name}"]`) };
}
async function dispose(app) { await tick(); app.dom.window.close(); }

test('all seven offers stay visible; only the marked installment card is wide and pink', async () => {
  const a = mount();
  const cards = [...a.d.querySelectorAll('[data-offer-group] .offer-card')];
  assert.equal(cards.length, 7);
  assert.deepEqual(cards.map(card => card.dataset.wide), ['true','false','false','false','false','false','false']);
  assert.deepEqual(cards.map(card => card.dataset.tone), ['secondary','soft','soft','soft','soft','soft','soft']);
  cards.forEach(card => {
    assert.ok(card.querySelectorAll('.offer-card__tag').length <= 2);
    assert.equal(card.querySelectorAll('[data-offer-open]').length, 1);
    assert.equal(card.querySelectorAll('[data-booking-open]').length, 0);
    assert.equal(card.closest('[data-offer-group]').hidden, false);
  });
  assert.ok(cards[0].querySelector('.offer-card__metric .offer-card__benefit'));
  assert.ok(cards[0].querySelector('.offer-card__content .offer-card__title'));
  assert.ok(cards[0].querySelector('.offer-card__content .offer-card__details'));
  assert.equal(a.d.querySelector('[data-offer-slot]').hidden, false);
  await dispose(a);
});

test('explicit widths are never promoted automatically; CTA fills every gap in 909 layouts', async () => {
  const a = mount();
  for (const columns of [1,2,3]) for (let count = 0; count <= 100; count++) {
    for (const flags of [Array(count).fill(false), Array.from({length:count}, (_,i) => i===0), Array.from({length:count}, (_,i) => i%2===0)]) {
      const { fillers } = a.w.__planSales(flags, columns);
      let used = 0;
      for (let index=0; index<=flags.length; index++) {
        for (const filler of fillers.filter(item => item.before===index)) {
          assert.ok(filler.span > 0 && filler.span < columns);
          used += filler.span; assert.equal(used, columns); used = 0;
        }
        if (index < flags.length) {
          used += flags[index] && columns>1 ? 2 : 1;
          assert.ok(used <= columns);
          if (used === columns) used = 0;
        }
      }
      assert.equal(used, 0);
    }
  }
  await dispose(a);
});

test('navigation contains seven distinct card anchors, no filters or separate help strip', async () => {
  const a = mount();
  assert.equal(a.d.querySelectorAll('[data-offer-filter]').length, 0);
  const links = [...a.d.querySelectorAll('.sales-navigation__chip')];
  assert.equal(links.length, 7);
  assert.equal(new Set(links.map(link => link.hash)).size, 7);
  links.forEach(link => assert.ok(a.d.getElementById(link.hash.slice(1)).matches('.offer-card')));
  assert.equal(a.d.getElementById('offers-help-title'), null);
  assert.equal(a.d.querySelectorAll('li[data-offer-slot]').length, 1);
  await dispose(a);
});

test('CTA is present only for a free cell; all responsive widths preserve explicit flags', async () => {
  for (const width of [1440,800,360]) {
    const a = mount(width);
    assert.equal(a.d.querySelectorAll('[data-offer-group] [data-wide="true"]').length, 1);
    assert.equal(a.d.querySelector('[data-offer-slot]').hidden, width !== 1440);
    a.d.querySelectorAll('[data-offer-group]').forEach(item => item.remove());
    await tick();
    assert.equal(a.d.querySelector('[data-offers-empty]').hidden, false);
    assert.equal(a.d.querySelector('[data-offers-list]').hidden, true);
    assert.equal(a.d.querySelector('[data-offer-slot]').hidden, true);
    await dispose(a);
  }
});

test('deep link opens conditions, close clears hash and restores focus', async () => {
  const a = mount(1440, '#akciya-rassrochka');
  const dialog = a.d.getElementById('akciya-rassrochka');
  assert.equal(dialog.open, true);
  assert.equal(a.d.querySelectorAll('dialog[open]').length, 1);
  dialog.querySelector('[data-offer-close]').click();
  assert.equal(a.w.location.hash, '');
  assert.equal(a.d.activeElement, a.d.querySelector('[href="#akciya-rassrochka"]'));
  a.w.location.hash = '#promotion-hygiene';
  await tick();
  assert.equal(a.d.getElementById('akciya-gigiena').open, true);
  await dispose(a);
});

test('back/forward change conditions without stacking dialogs, all offers remain visible', async () => {
  const a = mount();
  a.d.querySelector('[href="#akciya-rassrochka"]').click();
  a.d.querySelector('[href="#akciya-gigiena"]').click();
  assert.equal(a.d.querySelectorAll('dialog[open]').length, 1);
  const returned = new Promise(resolve => a.w.addEventListener('popstate', resolve, { once: true }));
  a.w.history.back(); await returned; await tick();
  assert.equal(a.w.location.hash, '#akciya-rassrochka');
  assert.equal(a.d.getElementById('akciya-rassrochka').open, true);
  a.w.location.hash = '#akciya-otzyv'; await tick();
  assert.equal(a.d.getElementById('akciya-otzyv').open, true);
  assert.equal([...a.d.querySelectorAll('[data-offer-group]')].filter(item => !item.hidden).length, 7);
  await dispose(a);
});

test('booking from conditions adds a badge without changing the actual service', async () => {
  const a = mount();
  a.field('inline','service-id').value = 'therapy';
  a.field('inline','service-id').dispatchEvent(new a.w.Event('change', { bubbles: true }));
  a.field('inline','your-name').value = 'Тест';
  a.field('inline','your-name').dispatchEvent(new a.w.Event('input', { bubbles: true }));
  a.d.querySelector('[href="#akciya-gigiena"]').click();
  a.d.getElementById('akciya-gigiena').querySelector('[data-booking-open]').click();
  assert.equal(a.d.getElementById('akciya-gigiena').open, false);
  assert.equal(a.d.querySelectorAll('dialog[open]').length, 1);
  const select = a.field('modal','service-id');
  assert.equal(select.value, 'therapy');
  assert.equal(a.d.querySelectorAll('select[name="service-id"] option[value^="promotion-"]').length, 0);
  assert.equal(a.field('modal','your-name').value, 'Тест');
  const badge = select.form.querySelector('[data-booking-promotion]');
  assert.equal(badge.hidden, false);
  assert.equal(badge.querySelector('.booking-form__promotion-text').textContent, 'Гигиена полости рта для двоих');
  assert.ok(select.form.querySelector('[data-booking-fields]').contains(badge));
  const formData = new a.w.FormData(select.form);
  assert.equal(formData.get('service-id'), 'therapy');
  assert.equal(formData.get('promotion-name'), 'Гигиена полости рта для двоих');
  assert.equal(formData.get('your-message'), 'Акция: Гигиена полости рта для двоих');
  a.d.querySelector('[data-booking-close]').click();
  assert.equal(a.d.activeElement, a.d.querySelector('[href="#akciya-gigiena"]'));
  const stored = a.w.sessionStorage.getItem('ortogrand.booking.v1');
  await dispose(a);
  const restored = mount(1440, '', stored);
  assert.equal(restored.field('inline','service-id').value, 'therapy');
  assert.equal(restored.field('inline','your-message').value, 'Акция: Гигиена полости рта для двоих');
  assert.equal(restored.d.querySelector('[data-booking-instance="inline"] [data-booking-promotion]').hidden, false);
  await dispose(restored);
});

test('changing service preserves badge; cross removes only promotion in both forms; success clears it', async () => {
  const a = mount();
  assert.equal(a.d.querySelectorAll('[data-booking-promotion]').length, 0);
  a.d.querySelector('[href="#akciya-bonusy"]').click();
  a.d.getElementById('akciya-bonusy').querySelector('[data-booking-open]').click();
  const select = a.field('modal','service-id');
  select.value = 'consultation'; select.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  assert.equal(a.field('modal','promotion-name').value, 'Бонусы за первый визит');
  select.form.querySelector('[data-booking-promotion-remove]').click();
  assert.equal(a.field('modal','promotion-name').value, '');
  assert.equal(a.field('inline','your-message').value, '');
  assert.equal(select.value, 'consultation');
  assert.equal(a.d.querySelectorAll('[data-booking-promotion]:not([hidden])').length, 0);
  a.d.querySelector('[data-booking-close]').click();
  a.d.querySelector('[href="#akciya-drug"]').click();
  a.d.getElementById('akciya-drug').querySelector('[data-booking-open]').click();
  assert.equal(a.field('inline','your-message').value, 'Акция: Пригласите друга');
  assert.equal(a.d.querySelectorAll('[data-booking-promotion]').length, 2);
  assert.equal(a.field('modal','service-id').value, 'consultation');
  a.d.querySelector('[data-booking-instance="modal"]').dispatchEvent(new a.w.Event('wpcf7mailsent', { bubbles: true })); await tick();
  a.d.querySelector('[data-booking-reset]').click(); await tick();
  assert.equal(a.field('modal','your-message').value, '');
  assert.equal(a.field('inline','promotion-name').value, '');
  assert.equal(a.d.querySelectorAll('[data-booking-promotion]:not([hidden])').length, 0);
  await dispose(a);
});

test('all archived conditions remain in HTML, dialogs and ARIA IDs are valid', async () => {
  const a = mount();
  assert.equal(a.d.querySelectorAll('[data-promotion-dialog]').length, 7);
  assert.equal(a.d.querySelectorAll('[data-promotion-dialog] .offer-card__condition').length, 28);
  for (const value of ['500 000','30%','досрочное погашение','10 календарных дней','10 000','каждому участнику','диагностические исследования','сертификаты и абонементы']) assert.ok(a.d.body.textContent.includes(value), value);
  const ids = [...a.d.querySelectorAll('[id]')].map(el => el.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const el of a.d.querySelectorAll('[aria-describedby], [aria-labelledby], [aria-controls]')) {
    for (const attr of ['aria-describedby','aria-labelledby','aria-controls']) for (const id of (el.getAttribute(attr) || '').split(/\s+/).filter(Boolean)) assert.ok(a.d.getElementById(id), `${attr}: ${id}`);
  }
  await dispose(a);
});
