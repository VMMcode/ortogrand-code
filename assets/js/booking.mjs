import { createBookingCalendar } from './booking-calendar.mjs';
import { bind as niceSelect } from './vendor/nice-select2.esm.js';
import { catalog } from './booking-data.mjs';
import { emptyDraft, consentVersion, normalizeDraft, availableOptions, applyChoice, validateDraft, formatPhone, localDate } from './booking-model.mjs';

// UI is independent of delivery. Static demo never sends a request.
// CF7 renders its own forms; we never clone an initialized CF7 form.
const names = { name: 'your-name', phone: 'your-phone', service: 'service-id', doctor: 'doctor-id', date: 'desired-date', time: 'time-period', consent: 'privacy-consent' };
const storageKey = 'ortogrand.booking.v1';
const hosts = [...document.querySelectorAll('[data-booking-instance]')];
const template = document.getElementById('booking-form-template');
let storageAvailable = true;
let restored;
try {
  const stored = sessionStorage.getItem(storageKey);
  try { restored = JSON.parse(stored || 'null'); }
  catch { sessionStorage.removeItem(storageKey); }
} catch { storageAvailable = false; }
let { draft, message: initialMessage } = normalizeDraft(restored, catalog);
let pending = false;
const instances = [];
const dialog = document.querySelector('[data-booking-modal]');
let opener;
let notice = initialMessage;
let keyboardFocus = false;
document.addEventListener('keydown', event => { if (event.key === 'Tab') keyboardFocus = true; }, true);
document.addEventListener('pointerdown', () => {
  keyboardFocus = false;
  document.querySelectorAll('[data-keyboard-focus]').forEach(element => element.removeAttribute('data-keyboard-focus'));
}, true);
document.addEventListener('focusin', event => {
  if (event.target.matches('.booking-form__input')) event.target.toggleAttribute('data-keyboard-focus', keyboardFocus);
});

function saveDraft() {
  try { sessionStorage.setItem(storageKey, JSON.stringify({ ...draft, consentVersion })); }
  catch { storageAvailable = false; }
}
function clearStorage() {
  try { sessionStorage.removeItem(storageKey); } catch { storageAvailable = false; }
}
const messageStates = new WeakMap();
function setMessage(box, text = '', visible = Boolean(text)) {
  if (!box) return;
  const previous = messageStates.get(box);
  if (previous?.text === text && previous.visible === visible) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const measure = () => {
    const style = getComputedStyle(box);
    const displayed = style.display !== 'none';
    const frame = { height: `${box.getBoundingClientRect().height / rem}rem`, opacity: displayed ? style.opacity : '0' };
    for (const property of ['marginBlockStart', 'marginBlockEnd', 'paddingBlockStart', 'paddingBlockEnd', 'borderTopWidth', 'borderBottomWidth']) {
      frame[property] = `${(displayed ? parseFloat(style[property]) || 0 : 0) / rem}rem`;
    }
    return frame;
  };
  const start = measure();
  previous?.animation?.cancel();
  const state = { text, visible, animation: null };
  messageStates.set(box, state);
  const finish = () => {
    if (messageStates.get(box) !== state) return;
    box.hidden = !visible;
    box.textContent = text;
    box.removeAttribute('data-message-animating');
    state.animation = null;
  };
  box.inert = !visible;
  box.setAttribute('aria-hidden', String(!visible));
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof box.animate !== 'function') {
    finish();
    return;
  }
  if (visible) {
    box.textContent = text;
    box.hidden = false;
  } else if (start.height === '0rem') {
    finish();
    return;
  }
  const parentStyle = getComputedStyle(box.parentElement);
  // Нулевая строка grid сохраняет gap: компенсируем его до полного закрытия.
  const gap = parentStyle.display === 'grid' ? (parseFloat(parentStyle.rowGap) || 0) / rem : 0;
  const collapsed = {
    height: '0rem', opacity: '0', marginBlockStart: `${-gap}rem`, marginBlockEnd: '0rem',
    paddingBlockStart: '0rem', paddingBlockEnd: '0rem', borderTopWidth: '0rem', borderBottomWidth: '0rem',
  };
  const end = visible ? measure() : collapsed;
  const from = start.height === '0rem' ? collapsed : start;
  const style = getComputedStyle(box);
  const duration = style.getPropertyValue('--duration-base').trim();
  const milliseconds = parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000);
  box.setAttribute('data-message-animating', '');
  const animation = box.animate([from, end], {
    duration: milliseconds || 300, easing: style.getPropertyValue('--ease-out').trim(),
  });
  state.animation = animation;
  animation.onfinish = finish;
}

function setNotice(text) { notice = text; }
function control(form, key) { return form.elements.namedItem(names[key]); }
function setModalSuccess(item, value) {
  if (!dialog?.contains(item.host)) return;
  const panel = item.host.querySelector('[data-booking-success]');
  dialog.querySelector('.booking-modal__intro').hidden = value;
  dialog.setAttribute('aria-labelledby', value ? panel.querySelector('.booking-form__success-title').id : 'booking-modal-title');
  dialog.setAttribute('aria-describedby', value ? panel.querySelector('[data-success-text]').id : 'booking-modal-description');
  dialog.scrollTop = 0;
}


// Nice Select handles the presentation. This adapter adds explicit ARIA and
// complete keyboard selection without changing the vendor source.
function enhanceSelect(select) {
  const instance = niceSelect(select, { searchable: false, placeholder: select.options[0]?.textContent || 'Помогите выбрать' });
  let observer;
  let keyHandler;
  let blurHandler;
  function decorate() {
    observer?.disconnect();
    const custom = select.nextElementSibling;
    if (!custom?.classList.contains('nice-select')) return;
    const list = custom.querySelector('.list');
    custom.id = `${select.id}-combobox`;
    custom.setAttribute('role', 'combobox');
    custom.setAttribute('aria-haspopup', 'listbox');
    custom.setAttribute('aria-controls', `${select.id}-listbox`);
    custom.setAttribute('aria-labelledby', `${select.id}-label`);
    custom.setAttribute('aria-describedby', select.getAttribute('aria-describedby') || '');
    const menu = custom.querySelector('.nice-select-dropdown');
    menu.classList.add('booking-form__select-menu');
    custom.querySelector('.current').classList.add('booking-form__select-current');
    list.classList.add('booking-form__select-list');
    list.id = `${select.id}-listbox`;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-labelledby', `${select.id}-label`);
    custom.querySelectorAll('.option').forEach((option, index) => {
      option.classList.add('booking-form__select-option');
      option.toggleAttribute('data-corner-flip', index % 2 === 1);
    });
    function syncAria() {
      const open = custom.classList.contains('open');
      custom.setAttribute('aria-expanded', String(open));
      list.setAttribute('aria-hidden', String(!open));
      menu.setAttribute('aria-hidden', String(!open));
      select.closest('.booking-form__control')?.querySelector('.booking-form__chevron')?.toggleAttribute('data-open', open);
      const options = [...custom.querySelectorAll('.option')];
      let focused;
      options.forEach((option, index) => {
        option.id = `${select.id}-option-${index}`;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(option.dataset.value === select.value));
        option.toggleAttribute('data-focused', option.classList.contains('focus'));
        if (option.hasAttribute('data-focused')) focused = option;
      });
      if (open && focused) custom.setAttribute('aria-activedescendant', focused.id);
      else custom.removeAttribute('aria-activedescendant');
    }
    keyHandler = event => {
      const options = [...custom.querySelectorAll('.option:not(.disabled)')];
      const open = custom.classList.contains('open');
      if (event.key === 'Tab') {
        if (open) custom.click();
        return;
      }
      if (event.key === 'Escape') {
        if (!open) return;
        event.preventDefault(); event.stopImmediatePropagation();
        custom.click(); syncAria();
        return;
      }
      const navigation = ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '];
      const letter = event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (!navigation.includes(event.key) && !letter) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (!open) {
        custom.click();
        if (event.key === 'Enter' || event.key === ' ') { syncAria(); return; }
      } else if (event.key === 'Enter' || event.key === ' ') {
        const selected = options.find(item => item.classList.contains('focus')) || options.find(item => item.dataset.value === select.value);
        selected?.click();
        select.nextElementSibling?.focus();
        return;
      }
      let index = options.findIndex(item => item.classList.contains('focus'));
      if (index < 0) index = options.findIndex(item => item.dataset.value === select.value);
      if (event.key === 'Home') index = 0;
      else if (event.key === 'End') index = options.length - 1;
      else if (event.key === 'ArrowDown') index = Math.min(index + 1, options.length - 1);
      else if (event.key === 'ArrowUp') index = Math.max(index - 1, 0);
      else if (letter) {
        const match = options.findIndex((item, position) => position > index && item.textContent.trim().toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase()));
        index = match >= 0 ? match : options.findIndex(item => item.textContent.trim().toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase()));
      }
      options.forEach(item => item.classList.remove('focus'));
      options[index]?.classList.add('focus');
      options[index]?.scrollIntoView({ block: 'nearest' });
      syncAria();
    };
    blurHandler = event => { if (!custom.contains(event.relatedTarget) && custom.classList.contains('open')) { custom.click(); syncAria(); } };
    custom.addEventListener('keydown', keyHandler, true);
    custom.addEventListener('focusout', blurHandler);
    observer = new MutationObserver(syncAria);
    observer.observe(custom, { subtree: true, attributes: true, attributeFilter: ['class'] });
    syncAria();
  }
  decorate();
  return {
    update() { instance.update(); decorate(); },
    focus() { select.nextElementSibling?.focus(); },
    disabled(value) {
      if (value) instance.disable(); else instance.enable();
      const custom = select.nextElementSibling;
      custom?.setAttribute('aria-disabled', String(value));
      if (custom) { custom.tabIndex = value ? -1 : 0; custom.inert = value; }
    },
  };
}

function buildOptions(item, key, values) {
  const select = control(item.form, key);
  const signature = JSON.stringify([values.map(value => value.id), draft[key]]);
  if (item.signatures[key] === signature) return;
  const hadFocus = select.nextElementSibling?.contains(document.activeElement);
  const fallback = new Option(key === 'service' ? 'Помогите выбрать услугу' : 'Помогите выбрать врача', '', draft[key] === '', draft[key] === '');
  select.replaceChildren(fallback, ...values.map(value => new Option(value.label, value.id, draft[key] === value.id, draft[key] === value.id)));
  // Nice Select supports an explicit label source; do not rely on layout-dependent innerText.
  [...select.options].forEach(option => { option.dataset.display = option.textContent; });
  select.value = draft[key];
  item.signatures[key] = signature;
  if (item.selects[key]) item.selects[key].update();
  else item.selects[key] = enhanceSelect(select);
  if (hadFocus) item.selects[key].focus();
}

function render() {
  for (const item of instances) {
    item.context = item.host.dataset.bookingInstance === 'inline' ? 'both' : draft.context;
    // The section has both related choices; the modal keeps its entry context.
    const options = availableOptions(item.context === 'both' ? draft : { ...draft, [item.context === 'doctor' ? 'service' : 'doctor']: '' }, catalog);
    for (const key of ['service', 'doctor']) {
      const visible = item.context === 'both' || item.context === key;
      item.form.querySelector(`[data-context-field="${key}"]`).hidden = !visible;
      control(item.form, key).disabled = !visible;
    }
    for (const key of ['name', 'phone', 'date']) {
      const input = control(item.form, key);
      if (input.value !== draft[key]) input.value = draft[key];
      if (key === 'phone') input.dataset.digits = input.value.replace(/\D/g, '');
      input.closest('.booking-form__field')?.querySelector('.booking-form__label')?.toggleAttribute('data-raised', Boolean(input.value) || input === document.activeElement);
    }
    control(item.form, 'date').min = localDate();
    control(item.form, 'consent').checked = draft.consent;
    item.form.querySelectorAll(`[name="${names.time}"]`).forEach((input, index) => {
      input.checked = input.value === draft.time;
      input.closest('.booking-form__choice')?.toggleAttribute('data-corner-flip', index % 2 === 1);
    });
    buildOptions(item, 'service', options.services);
    buildOptions(item, 'doctor', options.doctors);
    item.selects.service.disabled(pending || (item.context !== 'both' && item.context !== 'service'));
    item.selects.doctor.disabled(pending || (item.context !== 'both' && item.context !== 'doctor'));
    item.calendar.update();
    item.host.querySelectorAll('[data-booking-notice]').forEach(box => {
      setMessage(box, notice, Boolean(notice) && box.dataset.noticeFor === (item.context === 'both' ? draft.lastChoice : item.context));
    });
  }
}
function showError(item, key, text) {
  const input = control(item.form, key);
  const error = item.form.querySelector(`[data-error="${key}"]`);
  if (!input || !error) return;
  setMessage(error, text);
  if (key === 'date') item.calendar?.invalid(Boolean(text));
  if (text) input.setAttribute('aria-invalid', 'true');
  else if (key !== 'consent' && input.value) input.setAttribute('aria-invalid', 'false');
  else input.removeAttribute('aria-invalid');
}
function clearErrors(item) {
  for (const key of ['name', 'phone', 'date', 'consent']) {
    showError(item, key, '');
    control(item.form, key).removeAttribute('aria-invalid');
  }
  item.touched.clear();
  item.edited.clear();
  setMessage(item.host.querySelector('[data-booking-alert]'));
}
function setBusy(value) {
  pending = value;
  for (const item of instances) {
    item.form.setAttribute('aria-busy', String(value));
    // Only the demo owns disabling. CF7 must collect values before disabling.
    if (item.form.hasAttribute('data-booking-demo')) {
      item.form.querySelector('[data-booking-fields]').disabled = value;
      item.form.querySelector('[type="submit"]').disabled = value;
    }
    item.form.querySelector('[data-booking-fields]').inert = value;
    item.selects.service?.disabled(value || (item.context !== 'both' && item.context !== 'service'));
    item.selects.doctor?.disabled(value || (item.context !== 'both' && item.context !== 'doctor'));
    if (value) item.calendar.close();
    item.form.querySelector('.booking-form__spinner').hidden = !value;
    item.form.querySelector('[data-submit-label]').textContent = value ? 'Отправляем…' : 'Записаться на приём';
  }
}
function success(item, demo) {
  const submittedName = draft.name.trim().split(/\s+/)[0];
  const submittedPhone = draft.phone.replace(/ /g, '\u00a0');
  draft = emptyDraft();
  clearStorage();
  setNotice('');
  instances.forEach(other => {
    other.form.hidden = false;
    other.host.querySelector('[data-booking-success]').hidden = true;
    setModalSuccess(other, false);
    clearErrors(other);
  });
  render();
  const panel = item.host.querySelector('[data-booking-success]');
  panel.querySelector('.booking-form__success-title').textContent = 'Заявка отправлена';
  panel.querySelector('[data-success-text]').textContent = `${submittedName ? submittedName + ', администратор' : 'Администратор'} свяжется с вами${submittedPhone ? ' по номеру ' + submittedPhone : ''}, чтобы согласовать приём.`;
  item.form.hidden = true;
  panel.hidden = false;
  setModalSuccess(item, true);
  if (!dialog?.contains(item.host) || dialog.open) panel.focus();
}

for (const host of hosts) {
  if (!host.querySelector('form') && template) {
    const fragment = template.content.cloneNode(true);
    const prefix = host.dataset.bookingInstance;
    fragment.querySelectorAll('[id]').forEach(element => { element.id = `${prefix}-${element.id}`; });
    for (const attribute of ['for', 'aria-describedby', 'aria-labelledby', 'aria-controls']) {
      fragment.querySelectorAll(`[${attribute}]`).forEach(element => element.setAttribute(attribute, element.getAttribute(attribute).split(/\s+/).map(id => `${prefix}-${id}`).join(' ')));
    }
    host.append(fragment);
  }
  const form = host.querySelector('form');
  if (!form) continue;
  const item = { host, form, touched: new Set(), edited: new Set(), selects: {}, signatures: {} };
  item.context = host.dataset.bookingInstance === 'inline' ? 'both' : draft.context;
  item.calendar = createBookingCalendar(host.querySelector('[data-booking-calendar]'));
  if (dialog?.contains(host)) {
    const title = host.querySelector('.booking-form__success-title');
    const modalTitle = document.createElement('h2');
    modalTitle.className = title.className;
    modalTitle.id = title.id;
    modalTitle.textContent = title.textContent;
    title.replaceWith(modalTitle);
    host.querySelector('[data-booking-reset]').className = 'booking-form__reset booking-form__reset--link';
    host.querySelector('[data-booking-success-close]').hidden = false;
    host.querySelector('[data-booking-success-close]').addEventListener('click', () => dialog.close());
  }

  instances.push(item);
  form.querySelectorAll('.wpcf7-radio input').forEach(input => {
    input.classList.add('booking-form__radio');
    input.closest('label')?.classList.add('booking-form__choice');
    input.nextElementSibling?.classList.add('booking-form__choice-label');
  });
  if (form.closest('.wpcf7')) {
    new MutationObserver(() => setBusy(form.getAttribute('data-status') === 'submitting'))
      .observe(form, { attributes: true, attributeFilter: ['data-status'] });
  }
  const keyOf = target => Object.keys(names).find(key => names[key] === target.name);
  const update = event => {
    const key = keyOf(event.target);
    if (!key || pending) return;
    item.edited.add(key);
    if (key === 'service' || key === 'doctor') {
      const result = applyChoice(draft, key, event.target.value, catalog);
      draft = result.draft;
      setNotice(result.message);
      draft.context = key;
    } else {
      if (key === 'phone' && event.type === 'input') {
        const input = event.target;
        let raw = input.value;
        if (event.inputType === 'deleteContentBackward' && raw.replace(/\D/g, '') === (input.dataset.digits || '')) raw = raw.replace(/\D/g, '').slice(0, -1);
        const position = input.selectionStart;
        const digitsBefore = raw.slice(0, position ?? raw.length).replace(/\D/g, '').length;
        const fromEnd = position === input.value.length;
        input.value = raw.replace(/\D/g, '').length <= 1 && event.inputType?.startsWith('delete') ? '' : formatPhone(raw);
        input.dataset.digits = input.value.replace(/\D/g, '');
        if (fromEnd) input.setSelectionRange(input.value.length, input.value.length);
        else {
          let count = 0; let cursor = 0;
          while (cursor < input.value.length && count < digitsBefore) { if (/\d/.test(input.value[cursor])) count++; cursor++; }
          input.setSelectionRange(cursor, cursor);
        }
      }
      draft[key] = key === 'consent' ? event.target.checked : event.target.value;
    }
    for (const other of instances) {
      if (other.touched.has(key) || key === 'consent') showError(other, key, validateDraft(draft)[key] || '');
    }
    saveDraft(); render();
  };
  form.addEventListener('input', event => { if (['name', 'phone'].includes(keyOf(event.target))) update(event); });
  form.addEventListener('change', event => { if (['service', 'doctor', 'consent', 'time', 'date'].includes(keyOf(event.target))) update(event); });
  form.addEventListener('focusin', event => {
    const key = keyOf(event.target);
    if (key === 'name' || key === 'phone') event.target.closest('.booking-form__field')?.querySelector('.booking-form__label')?.toggleAttribute('data-raised', true);
  });
  form.addEventListener('focusout', event => {
    const key = keyOf(event.target);
    if (!['name', 'phone', 'date'].includes(key)) return;
    if (key === 'phone' && event.target.value.replace(/\D/g, '').length <= 1) { draft.phone = ''; saveDraft(); render(); }
    event.target.closest('.booking-form__field')?.querySelector('.booking-form__label')?.toggleAttribute('data-raised', Boolean(draft[key]));
    if (draft[key] || item.touched.has(key) || item.edited.has(key)) {
      item.touched.add(key);
      showError(item, key, validateDraft(draft)[key] || '');
    }
  });
  host.querySelector('[data-booking-reset]').addEventListener('click', () => {
    form.hidden = false; host.querySelector('[data-booking-success]').hidden = true;
    setModalSuccess(item, false);
    control(form, 'name').focus();
  });
  form.addEventListener('submit', event => {
    if (!form.closest('.wpcf7')) return;
    if (pending) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    setBusy(true);
  }, true);
  form.addEventListener('submit', async event => {
    // The production transport belongs exclusively to CF7.
    if (form.closest('.wpcf7')) return;
    event.preventDefault();
    if (pending) return;
    const errors = validateDraft(draft);
    const alert = form.querySelector('[data-booking-alert]');
    setMessage(alert);
    ['name', 'phone', 'date', 'consent'].forEach(key => { item.touched.add(key); showError(item, key, errors[key] || ''); });
    const first = Object.keys(errors)[0];
    if (first) { if (first === 'date') item.calendar.focus(); else control(form, first).focus(); return; }
    setBusy(true);
    // Explicit deterministic demo controls; no form values trigger errors.
    const outcome = document.documentElement.dataset.bookingDemoResult || 'success';
    await new Promise(resolve => setTimeout(resolve, 1400));
    setBusy(false);
    if (!navigator.onLine || outcome === 'network-error' || outcome === 'server-error') {
      const message = !navigator.onLine || outcome === 'network-error'
        ? 'Нет связи с сервером. Данные сохранены — попробуйте ещё раз или позвоните +7 (931) 245-21-55.'
        : 'Не удалось обработать заявку. Данные сохранены — попробуйте ещё раз или позвоните +7 (931) 245-21-55.';
      setMessage(alert, message);
    } else success(item, true);
  });
}

render();
if (restored) saveDraft();
// Back/forward cache may restore an older DOM; session storage is authoritative.
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  try {
    const result = normalizeDraft(JSON.parse(sessionStorage.getItem(storageKey) || 'null'), catalog);
    draft = result.draft; setNotice(result.message); render();
  } catch { storageAvailable = false; render(); }
});
window.addEventListener('pagehide', () => { if (!pending) saveDraft(); });

if (dialog) {
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-booking-open]');
    if (!trigger) return;
    event.preventDefault();
    const item = instances.find(instance => dialog.contains(instance.host));
    if (!item) return;
    opener = trigger;
    if (!pending) {
      const serviceKey = trigger.dataset.service;
      const doctorKey = trigger.dataset.doctor;
      const service = catalog.services.find(value => value.id === serviceKey || value.label === serviceKey || (serviceKey === 'Консультация' && value.id === 'consultation'));
      const doctor = catalog.doctors.find(value => value.id === doctorKey || value.label === doctorKey);
      // The trigger determines which ONE contextual select is visible.
      if (doctorKey) draft.context = 'doctor';
      else if (serviceKey) draft.context = 'service';
      // A doctor-specific entry wins if a future trigger specifies both.
      for (const [key, value] of [['service', service], ['doctor', doctor]]) {
        if (!value) continue;
        const result = applyChoice(draft, key, value.id, catalog);
        const replacingChoice = Boolean(draft[key]) && draft[key] !== value.id;
        draft = result.draft;
        setNotice(result.message || (replacingChoice ? `${key === 'doctor' ? 'Выбран врач' : 'Выбрана услуга'}: ${value.label}. Остальные данные сохранены.` : ''));
      }
      if ((serviceKey && !service) || (doctorKey && !doctor)) setNotice('Этот выбор пока недоступен. Поможем подобрать услугу и врача; проверьте поля формы.');
      item.form.hidden = false;
      item.host.querySelector('[data-booking-success]').hidden = true;
      setModalSuccess(item, false);
      saveDraft(); render();
    }
    const burger = document.querySelector('[data-burger][aria-expanded="true"]');
    burger?.click();
    // Prevent the mobile virtual keyboard from opening automatically.
    dialog.querySelector('[data-booking-close]').setAttribute('autofocus', '');
    if (!dialog.open) {
      const root = document.documentElement;
      const scrollbarWidth = Math.max(0, window.innerWidth - root.clientWidth);
      const rootFontSize = parseFloat(getComputedStyle(root).fontSize);
      root.style.setProperty('--booking-scrollbar-width', `${scrollbarWidth / rootFontSize}rem`);
      dialog.showModal();
    }
    dialog.scrollTop = 0;
    // Keep initial focus on close, as opposed to auto-focusing a text field.
  });
  dialog.querySelector('[data-booking-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); });
}

// CF7 owns submission, server validation and anti-spam. Clear the common draft
// only on mailsent, never on submit, spam, invalid or mailfailed.
for (const type of ['wpcf7mailsent', 'wpcf7mailfailed', 'wpcf7spam', 'wpcf7invalid']) {
  document.addEventListener(type, event => {
    const item = instances.find(instance => event.target.contains(instance.form));
    if (!item) return;
    if (type === 'wpcf7mailsent') success(item, false);
    else if (type !== 'wpcf7invalid') {
      const alert = item.host.querySelector('[data-booking-alert]');
      setMessage(alert, 'Не удалось отправить заявку. Данные сохранены — попробуйте ещё раз или позвоните +7 (931) 245-21-55.');
    }
  });
}

// Keep the initial photo height at each layout width. Validation messages,
// notices and success must not resize or recrop the photo.
function initBookingImageHeight() {
  const content = document.querySelector('.booking__content');
  const figure = document.querySelector('.booking__figure');
  if (!content || !figure) return;
  let previousWidth = 0;
  const measure = (force = false) => {
    if (getComputedStyle(figure).display === 'none') { previousWidth = 0; return; }
    const bounds = content.getBoundingClientRect();
    if (!bounds.width || (!force && bounds.width === previousWidth)) return;
    const rootStyle = getComputedStyle(document.documentElement);
    const fontSize = parseFloat(rootStyle.fontSize);
    if (!bounds.height || !fontSize) return;
    const unit = (parseFloat(rootStyle.getPropertyValue('--u')) || 0.25) * fontSize;
    const height = Math.ceil(bounds.height / unit) * unit;
    previousWidth = bounds.width;
    figure.style.setProperty('--booking-image-height', `${height / fontSize}rem`);
    figure.setAttribute('data-height-fixed', '');
  };
  measure();
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => measure()).observe(content);
  } else {
    window.addEventListener('resize', () => measure());
  }
  document.fonts?.ready.then(() => measure(true));
}
initBookingImageHeight();
