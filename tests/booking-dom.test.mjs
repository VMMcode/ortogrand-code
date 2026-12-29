import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { JSDOM } = await import(process.env.ORTOGRAND_TEST_JSDOM || 'jsdom');
const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const html = await read('index.html');
const vendor = (await read('assets/js/vendor/nice-select2.esm.js')).replace(/export\{[^}]+\};?\s*$/, 'window.__niceSelect = De;');
const sources = await Promise.all(['assets/js/booking-data.mjs', 'assets/js/booking-model.mjs', 'assets/js/booking-calendar.mjs', 'assets/js/booking.mjs'].map(read));
const application = sources.map(source => source.replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '')).join('\n');
const pause = () => new Promise(resolve => setTimeout(resolve, 20));
function mount(stored, markup = html, setup) {
  const dom = new JSDOM(markup, { url: 'https://local.ortogrand.test/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: true, addEventListener() {} });
  w.Element.prototype.scrollIntoView = () => {};
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
  w.setTimeout = callback => setTimeout(callback, 0);
  w.fetch = () => { throw new Error('Demo must not send requests'); };
  if (stored) w.sessionStorage.setItem('ortogrand.booking.v1', stored);
  setup?.(w);
  w.eval(`(function(){${vendor}})()`);
  w.eval(`(function(){const niceSelect = window.__niceSelect;\n${application}\n})()`);
  const d = w.document;
  const host = kind => d.querySelector(`[data-booking-instance="${kind}"]`);
  const field = (kind, name) => host(kind).querySelector(`[name="${name}"]`);
  const input = (kind, name, value) => {
    const el = field(kind, name);
    if (el.type === 'checkbox') el.checked = value; else el.value = value;
    el.dispatchEvent(new w.Event(el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'date' ? 'change' : 'input', { bubbles: true }));
  };
  const trigger = data => {
    const button = d.createElement('button'); button.type = 'button'; button.dataset.bookingOpen = '';
    Object.assign(button.dataset, data); d.body.append(button); button.click(); return button;
  };
  return { dom, w, d, host, field, input, trigger };
}
function valid(app) {
  app.input('inline', 'your-name', 'Тест');
  app.input('inline', 'your-phone', '89991234567');
  app.input('inline', 'privacy-consent', true);
}
test('два экземпляра, уникальные ID, корректные label и ARIA-связи', async () => {
  const app = mount();
  assert.equal(app.d.querySelectorAll('form.booking-form').length, 2);
  const ids = [...app.d.querySelectorAll('[id]')].map(el => el.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const label of app.d.querySelectorAll('label[for]')) assert.ok(app.d.getElementById(label.htmlFor));
  for (const el of app.d.querySelectorAll('[aria-describedby], [aria-labelledby], [aria-controls]')) {
    for (const attr of ['aria-describedby', 'aria-labelledby', 'aria-controls']) for (const id of (el.getAttribute(attr) || '').split(/\s+/).filter(Boolean)) assert.ok(app.d.getElementById(id), `${attr}: ${id}`);
  }
  await pause(); app.dom.window.close();
});
test('контакты синхронизируются; смена врача заменяет только несовместимую услугу', async () => {
  const a = mount(); valid(a);
  a.input('inline', 'service-id', 'extraction');
  a.input('inline', 'doctor-id', 'lunyov');
  assert.equal(a.field('modal', 'your-name').value, 'Тест');
  assert.equal(a.field('modal', 'your-phone').value, '+7 (999) 123-45-67');
  assert.deepEqual([...a.field('inline', 'doctor-id').options].map(option => option.value), ['', 'lunyov', 'shalak']);
  a.trigger({ doctor: 'didigova' });
  assert.equal(a.field('modal', 'doctor-id').value, 'didigova');
  assert.equal(a.field('modal', 'service-id').value, '');
  assert.equal(a.field('inline', 'doctor-id').value, 'didigova');
  assert.match(a.host('modal').querySelector('[data-booking-notice]:not([hidden])').textContent, /Прежняя услуга/);
  a.d.querySelector('[data-booking-close]').click();
  a.trigger({});
  assert.equal(a.field('modal', 'your-name').value, 'Тест');
  await pause(); a.dom.window.close();
});
test('переход/перезагрузка восстанавливает черновик; новая вкладка изолирована', async () => {
  const a = mount(); valid(a); a.input('inline', 'desired-date', '2027-01-03'); a.trigger({ doctor: 'lunyov' });
  const b = mount(a.w.sessionStorage.getItem('ortogrand.booking.v1'));
  assert.equal(b.field('inline', 'your-name').value, 'Тест');
  assert.equal(b.field('modal', 'desired-date').value, '2027-01-03');
  assert.equal(b.field('modal', 'privacy-consent').checked, true);
  assert.equal(b.field('modal', 'doctor-id').nextElementSibling.querySelector('.current').textContent, 'Лунёв Анатолий');
  assert.equal(b.host('modal').querySelector('[data-context-field="doctor"]').hidden, false);
  const c = mount(); assert.equal(c.field('inline', 'your-name').value, '');
  assert.equal(b.host('inline').querySelector('[data-clear-draft]'), null);
  assert.equal(b.field('modal', 'your-phone').value, '+7 (999) 123-45-67');
  await pause(); for (const x of [a,b,c]) x.dom.window.close();
});
test('секция содержит оба связанных поля; модалка сохраняет один контекстный селект', async () => {
  const a = mount();
  const visible = (kind, key) => !a.host(kind).querySelector(`[data-context-field="${key}"]`).hidden;
  assert.equal(visible('inline', 'service'), true);
  assert.equal(visible('inline', 'doctor'), true);
  assert.equal(new a.w.FormData(a.host('inline').querySelector('form')).has('doctor-id'), true);
  a.trigger({ doctor: 'lunyov' });
  assert.equal(visible('modal', 'doctor'), true);
  assert.equal(visible('modal', 'service'), false);
  const data = new a.w.FormData(a.host('modal').querySelector('form'));
  assert.equal(data.get('doctor-id'), 'lunyov');
  assert.equal(data.has('service-id'), false);
  a.d.querySelector('[data-booking-close]').click();
  a.trigger({ service: 'extraction' });
  assert.equal(visible('modal', 'service'), true);
  assert.equal(visible('modal', 'doctor'), false);
  const serviceData = new a.w.FormData(a.host('modal').querySelector('form'));
  assert.equal(serviceData.has('doctor-id'), false);
  assert.equal(serviceData.get('service-id'), 'extraction');
  a.d.querySelector('[data-booking-modal]').scrollTop = 200;
  a.d.querySelector('[data-booking-close]').click();
  a.trigger({});
  assert.equal(a.d.querySelector('[data-booking-modal]').scrollTop, 0);
  await pause(); a.dom.window.close();
});
test('Nice Select: клавиши, ARIA, Escape закрывает только список', async () => {
  const a = mount(); a.trigger({});
  let combo = a.field('modal', 'service-id').nextElementSibling;
  combo.focus(); combo.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(combo.getAttribute('aria-expanded'), 'true');
  combo.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
  assert.ok(combo.getAttribute('aria-activedescendant'));
  combo.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(a.field('modal', 'service-id').value, 'child-orthodontics');
  combo = a.field('modal', 'service-id').nextElementSibling;
  combo.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  combo.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(combo.getAttribute('aria-expanded'), 'false');
  assert.equal(a.d.querySelector('dialog').open, true);
  await pause(); a.dom.window.close();
});
test('ошибки полей, первая ошибка получает фокус, дата необязательна', async () => {
  const a = mount(); const form = a.host('inline').querySelector('form');
  form.dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(a.d.activeElement, a.field('inline', 'your-name'));
  assert.equal(a.field('inline', 'your-phone').getAttribute('aria-invalid'), 'true');
  valid(a);
  assert.equal(a.host('inline').querySelector('[data-error="phone"]').textContent, '');
  await pause(); a.dom.window.close();
});
test('демо: сеть/сервер сохраняют данные, повторная попытка успешна без сетевого запроса', async () => {
  const a = mount(); valid(a);
  const form = a.host('inline').querySelector('form');
  for (const outcome of ['network-error', 'server-error', 'timeout']) {
    a.d.documentElement.dataset.bookingDemoResult = outcome;
    form.dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(form.getAttribute('aria-busy'), 'true');
    assert.equal(form.querySelector('[data-booking-fields]').disabled, true);
    await pause();
    assert.equal(form.querySelector('[data-booking-alert]').hidden, false);
    assert.equal(a.field('modal', 'your-name').value, 'Тест');
    assert.equal(form.getAttribute('aria-busy'), 'false');
  }
  a.d.documentElement.dataset.bookingDemoResult = 'success';
  form.dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  await pause();
  assert.equal(form.hidden, true);
  assert.equal(a.host('inline').querySelector('[data-booking-success]').hidden, false);
  assert.equal(a.field('modal', 'your-name').value, 'Тест');
  assert.equal(JSON.parse(a.w.sessionStorage.getItem('ortogrand.booking.v1')).instances.inline.name, '');
  assert.equal(JSON.parse(a.w.sessionStorage.getItem('ortogrand.booking.v1')).instances.modal.name, 'Тест');
  a.dom.window.close();
});

function cf7Markup() {
  const parsed = new JSDOM(html);
  const template = parsed.window.document.getElementById('booking-form-template');
  const fragment = template.content.cloneNode(true);
  const form = fragment.querySelector('form');
  form.removeAttribute('data-booking-demo');
  form.classList.add('wpcf7-form');
  form.setAttribute('data-status', 'init');
  // Match CF7's extra control wrappers, without changing layout hooks.
  for (const input of fragment.querySelectorAll('input:not([type="hidden"]), select')) {
    const wrapper = parsed.window.document.createElement('span');
    wrapper.className = 'wpcf7-form-control-wrap';
    input.replaceWith(wrapper); wrapper.append(input);
  }
  const box = parsed.window.document.createElement('div'); box.className = 'wpcf7'; box.append(fragment);
  parsed.window.document.querySelector('[data-booking-instance="inline"]').append(box);
  const result = parsed.serialize(); parsed.window.close(); return result;
}
test('CF7: готовая форма не клонируется и submit не перехватывается демо', async () => {
  const a = mount(null, cf7Markup()); valid(a);
  const form = a.host('inline').querySelector('form');
  assert.equal(a.d.querySelectorAll('form').length, 2);
  const event = new a.w.Event('submit', { bubbles: true, cancelable: true });
  form.dispatchEvent(event);
  assert.equal(event.defaultPrevented, false);
  const repeated = new a.w.Event('submit', { bubbles: true, cancelable: true });
  form.dispatchEvent(repeated);
  assert.equal(repeated.defaultPrevented, true);
  form.dataset.status = 'submitting'; await pause();
  assert.equal(form.getAttribute('aria-busy'), 'true');
  // Fields stay successful controls for FormData; inert prevents interaction.
  assert.equal(new a.w.FormData(form).get('your-name'), 'Тест');
  form.dataset.status = 'failed'; await pause();
  assert.equal(form.getAttribute('aria-busy'), 'false');
  assert.equal(form.hidden, false);
  a.dom.window.close();
});
test('CF7: invalid, spam, mailfailed сохраняют черновик; только mailsent очищает', async () => {
  const a = mount(null, cf7Markup()); valid(a);
  const wrapper = a.host('inline').querySelector('.wpcf7');
  for (const type of ['wpcf7invalid', 'wpcf7spam', 'wpcf7mailfailed']) {
    wrapper.dispatchEvent(new a.w.CustomEvent(type, { bubbles: true }));
    assert.equal(a.field('inline', 'your-name').value, 'Тест');
    assert.ok(a.w.sessionStorage.getItem('ortogrand.booking.v1'));
  }
  wrapper.dispatchEvent(new a.w.CustomEvent('wpcf7mailsent', { bubbles: true }));
  assert.equal(a.host('inline').querySelector('[data-booking-success] h2').textContent, 'Спасибо! Ваша заявка отправлена.');
  assert.equal(JSON.parse(a.w.sessionStorage.getItem('ortogrand.booking.v1')).instances.inline.name, '');
  await pause(); a.dom.window.close();
});
test('ошибки в одном экземпляре исчезают после исправления в другом', async () => {
  const a = mount();
  a.host('inline').querySelector('form').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  a.input('modal', 'your-phone', '89991234567');
  assert.equal(a.host('inline').querySelector('[data-error="phone"]').textContent, '');
  await pause(); a.dom.window.close();
});

test('нет служебных баннеров, ИИ-подписи, английского placeholder и автофокуса имени', async () => {
  const a = mount();
  assert.equal(a.d.querySelector('[data-demo-note]'), null);
  assert.equal(a.d.querySelector('[data-draft-hint]'), null);
  assert.equal(a.d.querySelector('[data-clear-draft]'), null);
  assert.equal(a.d.querySelector('.booking__caption'), null);
  assert.equal(a.field('inline', 'service-id').nextElementSibling.querySelector('.current').textContent, 'Помогите выбрать услугу');
  a.trigger({ doctor: 'lunyov' });
  assert.notEqual(a.d.activeElement, a.field('modal', 'your-name'));
  const name = a.field('inline', 'your-name');
  name.focus();
  assert.equal(name.hasAttribute('data-keyboard-focus'), false);
  a.d.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
  name.blur(); name.focus();
  assert.equal(name.hasAttribute('data-keyboard-focus'), true);
  name.dispatchEvent(new a.w.MouseEvent('pointerdown', { bubbles: true }));
  assert.equal(name.hasAttribute('data-keyboard-focus'), false);
  await pause(); a.dom.window.close();
});
test('календарь: собственный UI, выбор даты обновляет оба экземпляра и обычное поле CF7', async () => {
  const a = mount();
  const root = a.host('inline').querySelector('[data-booking-calendar]');
  const opener = root.querySelector('[data-calendar-open]');
  opener.click();
  assert.equal(opener.getAttribute('aria-expanded'), 'true');
  assert.equal(root.querySelector('[data-calendar-popup]').hidden, false);
  const day = root.querySelector('[data-calendar-days] button:not(:disabled)');
  const iso = day.dataset.date;
  day.click();
  assert.equal(a.field('inline', 'desired-date').value, iso);
  assert.equal(a.field('modal', 'desired-date').value, iso);
  assert.equal(new a.w.FormData(a.host('inline').querySelector('form')).get('desired-date'), iso);
  assert.equal(opener.getAttribute('aria-expanded'), 'false');
  assert.equal(root.querySelector('[data-calendar-value]').textContent, iso.split('-').reverse().join('.'));
  await pause(); a.dom.window.close();
});
test('календарь: стрелки, Escape без закрытия основной формы, необязательная дата очищается', async () => {
  const a = mount(); a.trigger({});
  const root = a.host('modal').querySelector('[data-booking-calendar]');
  root.querySelector('[data-calendar-open]').click();
  const selected = root.querySelector('[data-calendar-days] [tabindex="0"]');
  const previous = selected.dataset.date;
  selected.dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  assert.notEqual(a.d.activeElement.dataset.date, previous);
  a.d.activeElement.click();
  root.querySelector('[data-calendar-open]').click();
  root.querySelector('[data-calendar-popup]').dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.equal(a.d.querySelector('[data-booking-modal]').open, true);
  assert.equal(root.querySelector('[data-calendar-popup]').hidden, true);
  root.querySelector('[data-calendar-open]').click();
  root.querySelector('[data-calendar-clear]').click();
  assert.equal(a.field('modal', 'desired-date').value, '');
  assert.equal(a.field('inline', 'desired-date').value, '');
  await pause(); a.dom.window.close();
});

test('высота фото не меняется от сообщений формы, но пересчитывается при новой ширине', async () => {
  let width = 800;
  let height = 720;
  let resized;
  const a = mount(null, html, w => {
    const content = w.document.querySelector('.booking__content');
    content.getBoundingClientRect = () => ({ width, height });
    const getStyle = w.getComputedStyle.bind(w);
    w.getComputedStyle = element => element === w.document.documentElement
      ? { fontSize: '16px', getPropertyValue: () => '0.25rem' }
      : getStyle(element);
    w.ResizeObserver = class {
      constructor(callback) { resized = callback; }
      observe() {}
    };
  });
  const figure = a.d.querySelector('.booking__figure');
  const value = () => figure.style.getPropertyValue('--booking-image-height');
  assert.equal(figure.hasAttribute('data-height-fixed'), true);
  assert.equal(value(), '45rem');
  height = 780; resized();
  assert.equal(value(), '45rem');
  height = 400; resized();
  assert.equal(value(), '45rem');
  width = 700; height = 800; resized();
  assert.equal(value(), '50rem');
  figure.style.display = 'none'; resized();
  figure.style.display = ''; height = 840; resized();
  assert.equal(value(), '52.5rem');
  await pause(); a.dom.window.close();
});

test('успех модалки: один заголовок, персональный текст, закрытие и повторная запись', async () => {
  const a = mount(); valid(a); a.trigger({});
  const modal = a.d.querySelector('[data-booking-modal]');
  const host = a.host('modal');
  const form = host.querySelector('form');
  const submit = () => form.dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  submit(); await pause();
  const success = host.querySelector('[data-booking-success]');
  const title = success.querySelector('h2');
  assert.equal(success.hidden, false);
  assert.equal(modal.querySelector('.booking-modal__intro').hidden, true);
  assert.equal(modal.getAttribute('aria-labelledby'), title.id);
  assert.equal(modal.getAttribute('aria-describedby'), success.querySelector('[data-success-text]').id);
  const text = success.querySelector('[data-success-text]').textContent.replace(/\u00a0/g, ' ');
  assert.match(text, /^Тест, администратор/);
  assert.ok(text.includes('+7 (999) 123-45-67'));
  assert.equal(text.includes('15 минут'), false);
  assert.equal(a.field('inline', 'your-phone').value, '+7 (999) 123-45-67');
  assert.equal(success.querySelector('[data-booking-success-close]').hidden, false);
  assert.equal(success.querySelector('[data-booking-reset]').classList.contains('booking-form__reset--link'), true);
  success.querySelector('[data-booking-reset]').click();
  assert.equal(form.hidden, false);
  assert.equal(success.hidden, true);
  assert.equal(modal.querySelector('.booking-modal__intro').hidden, false);
  assert.equal(modal.getAttribute('aria-labelledby'), 'booking-modal-title');
  assert.equal(modal.getAttribute('aria-describedby'), 'booking-modal-description');
  valid(a); submit(); await pause();
  success.querySelector('[data-booking-success-close]').click();
  assert.equal(modal.open, false);
  a.trigger({});
  assert.equal(modal.querySelector('.booking-modal__intro').hidden, false);
  assert.equal(form.hidden, false);
  assert.equal(modal.getAttribute('aria-labelledby'), 'booking-modal-title');
  a.dom.window.close();
});
test('успех встроенной формы: персональный текст и только повторная запись', async () => {
  const a = mount(); valid(a);
  a.host('inline').querySelector('form').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  await pause();
  const success = a.host('inline').querySelector('[data-booking-success]');
  assert.equal(success.querySelector('[data-booking-success-close]').hidden, true);
  assert.equal(success.querySelector('[data-booking-reset]').classList.contains('button--primary'), true);
  assert.match(success.querySelector('[data-success-text]').textContent, /^Тест,/);
  assert.ok(success.querySelector('h2'));
  assert.equal(a.d.activeElement, success.querySelector('h2'));
  assert.equal(a.d.querySelector('.booking__intro').hidden, true);
  assert.equal(success.querySelector('h2').textContent, 'Спасибо! Ваша заявка отправлена.');
  assert.equal(success.querySelector('.booking-form__success-icon'), null);
  assert.match(success.querySelector('.booking-form__success-note').textContent, /дата и время предварительные/);
  assert.equal(success.querySelectorAll('.booking-form__summary-row').length, 3);
  assert.equal(success.querySelectorAll('.booking-form__summary-value')[0].textContent, 'Поможем подобрать');
  assert.equal(success.querySelectorAll('.booking-form__summary-value')[1].textContent, 'Поможем подобрать');
  assert.equal(success.querySelector('[data-summary-wide]').querySelector('dt').textContent, 'Удобное время');
  assert.equal(success.querySelector('.booking-form__confirmation').classList.contains('corners--sm'), true);
  assert.equal(success.querySelector('.booking-form__receipt h3').textContent, 'Детали заявки');
  assert.equal(success.querySelector('.booking-form__person').textContent, 'Тест,');
  assert.equal(success.querySelector('.booking-form__callback-phone').tagName, 'SPAN');
  assert.equal(success.querySelector('[data-success-text] a'), null);
  success.querySelector('[data-booking-reset]').click();
  assert.equal(a.host('inline').querySelector('form').hidden, false);
  assert.equal(success.hidden, true);
  assert.equal(a.d.querySelector('.booking__intro').hidden, false);
  assert.equal(a.field('inline', 'your-name').value, '');
  assert.equal(a.field('inline', 'privacy-consent').checked, false);
  valid(a); a.input('inline', 'desired-date', '2027-01-03');
  a.host('inline').querySelector('form').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  await pause();
  assert.equal(success.querySelectorAll('.booking-form__summary-row').length, 4);
  assert.equal(success.querySelector('[data-summary-wide]'), null);
  a.dom.window.close();
});

test('цены передают активную услугу из всех 11 вкладок, включая переключение клавиатурой', async () => {
  const a = mount(); valid(a); a.input('inline', 'desired-date', '2027-01-03');
  const source = await read('script.js');
  const start = source.indexOf('function initPrices() {');
  const end = source.indexOf('\ninitPrices();', start);
  assert.ok(start >= 0 && end > start);
  a.w.eval(source.slice(start, end) + '\ninitPrices();');
  const root = a.d.querySelector('[data-prices]');
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const button = root.querySelector('[data-booking-open]');
  assert.equal(tabs.length, 11);
  for (const [index, tab] of tabs.entries()) {
    const before = a.field('modal', 'service-id').value;
    tab.click();
    assert.equal(button.dataset.service, tab.textContent.trim());
    assert.equal(button.textContent, index === 0 ? 'Записаться на консультацию' : 'Записаться на приём');
    // Browsing tabs alone does not overwrite the common draft.
    assert.equal(a.field('modal', 'service-id').value, before);
    button.click();
    assert.equal(a.field('modal', 'service-id').selectedOptions[0].textContent, tab.textContent.trim());
    assert.equal(a.field('modal', 'your-name').value, 'Тест');
    assert.equal(a.field('modal', 'your-phone').value, '+7 (999) 123-45-67');
    assert.equal(a.field('modal', 'desired-date').value, '2027-01-03');
    a.d.querySelector('[data-booking-close]').click();
  }
  tabs.at(-1).dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
  button.click();
  assert.equal(a.field('modal', 'service-id').value, 'consultation');
  a.d.querySelector('[data-booking-close]').click();
  tabs[0].dispatchEvent(new a.w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  button.click();
  assert.equal(a.field('modal', 'service-id').value, 'therapy');
  a.dom.window.close();
});


test('акция — съёмная пометка на любой странице, услуги/врачи и контакты не меняются', async () => {
  const a = mount();
  a.input('inline','service-id','therapy');
  a.input('inline','your-name','Тест');
  a.input('inline','your-phone','89991234567');
  const options = [...a.field('inline','service-id').options].map(option => option.value);
  a.trigger({ promotion: 'Первая акция' });
  assert.deepEqual([...a.field('inline','service-id').options].map(option => option.value), options);
  assert.equal(a.field('modal','service-id').value, 'therapy');
  a.trigger({ promotion: 'Другая акция' });
  assert.equal(a.d.querySelectorAll('[data-booking-promotion]').length, 2);
  assert.equal(a.field('modal','promotion-name').value, 'Другая акция');
  const stored = a.w.sessionStorage.getItem('ortogrand.booking.v1');
  await pause(); a.dom.window.close();
  const restored = mount(stored);
  assert.equal(restored.field('inline','promotion-name').value, 'Другая акция');
  restored.d.querySelector('[data-booking-instance="inline"] [data-booking-promotion-remove]').click();
  assert.equal(restored.field('inline','service-id').value, 'therapy');
  assert.equal(restored.field('inline','your-name').value, 'Тест');
  assert.equal(restored.field('inline','your-phone').value, '+7 (999) 123-45-67');
  for (const kind of ['inline','modal']) {
    assert.equal(restored.field(kind,'promotion-name').value, '');
    assert.equal(restored.field(kind,'your-message').value, '');
  }
  await pause(); restored.dom.window.close();
});


test('секция: отдельные ошибки полей и заметная ошибка отправки с кликабельным телефоном', async () => {
  const a = mount();
  const form = a.host('inline').querySelector('form');
  const submit = () => form.dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  submit();
  for (const [key, text] of [['name', 'Укажите имя'], ['phone', 'Введите номер полностью'], ['consent', 'Отметьте согласие на обработку данных']]) {
    assert.equal(form.querySelector(`[data-error="${key}"]`).textContent, text);
  }
  assert.equal(form.querySelector('[data-booking-alert]').hidden, true);
  valid(a);
  a.d.documentElement.dataset.bookingDemoResult = 'network-error';
  submit();
  assert.equal(form.querySelector('[data-submit-label]').textContent, 'Отправляем…');
  assert.equal(form.querySelector('[type="submit"]').disabled, true);
  assert.equal(a.host('modal').querySelector('[type="submit"]').disabled, false);
  await pause();
  const alert = form.querySelector('[data-booking-alert]');
  assert.equal(alert.querySelector('strong').textContent, 'Не получилось отправить заявку');
  assert.equal(alert.querySelector('a').getAttribute('href'), 'tel:+79312452155');
  assert.equal(form.querySelector('[data-submit-label]').textContent, 'Отправить ещё раз');
  assert.equal(a.host('modal').querySelector('[data-booking-alert]').hidden, true);
  a.d.documentElement.dataset.bookingDemoResult = 'success';
  submit();
  assert.equal(alert.hidden, true);
  await pause();
  a.dom.window.close();
});

test('секция: сводка отражает отправленный снимок, повторный submit блокируется, модалка сохраняет своё состояние', async () => {
  const a = mount(); valid(a);
  a.input('inline', 'service-id', 'extraction');
  a.input('inline', 'doctor-id', 'lunyov');
  a.input('inline', 'desired-date', '2027-01-03');
  const time = a.host('inline').querySelector('[name="time-period"][value="evening"]');
  time.checked = true; time.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  const form = a.host('inline').querySelector('form');
  const submit = () => form.dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  submit(); submit();
  a.input('modal', 'your-name', 'Другой');
  await pause();
  const panel = a.host('inline').querySelector('[data-booking-success]');
  assert.match(panel.querySelector('[data-success-text]').textContent, /^Тест,/);
  const values = [...panel.querySelectorAll('.booking-form__summary-value')].map(el => el.textContent);
  assert.equal(values.length, 4);
  assert.equal(values[0], a.field('modal', 'service-id').selectedOptions[0].textContent);
  assert.equal(values[1], a.field('modal', 'doctor-id').selectedOptions[0].textContent);
  assert.match(values[2], /3 января 2027/);
  assert.equal(values[3], 'Вечером');
  assert.equal(a.field('modal', 'your-name').value, 'Другой');
  a.trigger({});
  a.host('modal').querySelector('form').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  await pause();
  assert.equal(panel.hidden, false);
  assert.match(panel.querySelector('[data-success-text]').textContent, /^Тест,/);
  assert.equal(a.host('modal').querySelector('[data-booking-success]').hidden, false);
  a.dom.window.close();
});


test('мобильный успех: прокрутка учитывает шапку и reduced motion; анимация ошибки сохраняет ссылку', async () => {
  for (const reduced of [false, true]) {
    const calls = [];
    const a = mount(null, html, w => {
      w.matchMedia = query => ({ matches: query === '(prefers-reduced-motion: reduce)' ? reduced : true, addEventListener() {} });
      w.scrollTo = options => calls.push(options);
      const getStyle = w.getComputedStyle.bind(w);
      w.getComputedStyle = element => element === w.document.documentElement ? { fontSize: '16px', getPropertyValue: () => '0.25rem' } : getStyle(element);
      w.document.querySelector('.header').getBoundingClientRect = () => ({ bottom: 80 });
    });
    valid(a);
    const panel = a.host('inline').querySelector('[data-booking-success]');
    panel.getBoundingClientRect = () => ({ top: -100 });
    a.host('inline').querySelector('form').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
    await pause();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].top, -196);
    assert.equal(calls[0].behavior, reduced ? 'instant' : 'smooth');
    assert.equal(a.d.querySelector('section.booking').getAttribute('aria-labelledby'), panel.querySelector('h2').id);
    a.dom.window.close();
  }
  const a = mount(null, html, w => {
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    w.Element.prototype.animate = function () {
      const animation = { cancel() {}, onfinish: null };
      setTimeout(() => animation.onfinish?.(), 0);
      return animation;
    };
  });
  valid(a);
  a.d.documentElement.dataset.bookingDemoResult = 'network-error';
  a.host('inline').querySelector('form').dispatchEvent(new a.w.Event('submit', { bubbles: true, cancelable: true }));
  await pause(); await pause();
  const alert = a.host('inline').querySelector('[data-booking-alert]');
  assert.equal(alert.querySelector('a').getAttribute('href'), 'tel:+79312452155');
  assert.equal(alert.hasAttribute('data-message-animating'), false);
  a.dom.window.close();
});

test('repeated current select values keep menus styled and closed', async () => {
  const app = mount();
  try {
    for (const name of ['service-id', 'doctor-id']) {
      const select = app.field('inline', name);
      select.dispatchEvent(new app.w.Event('change', { bubbles: true }));
      const custom = select.nextElementSibling;
      const menu = custom.querySelector('.booking-form__select-menu');
      assert.ok(menu, `${name}: menu keeps shared styling after same-value change`);
      assert.equal(custom.getAttribute('aria-expanded'), 'false');
      assert.equal(menu.getAttribute('aria-hidden'), 'true');
      custom.click();
      await pause();
      assert.equal(menu.getAttribute('aria-hidden'), 'false');
      app.d.body.click();
      await pause();
      assert.equal(menu.getAttribute('aria-hidden'), 'true');
    }
  } finally { app.dom.window.close(); }
});
