import { localDate } from './booking-model.mjs';

// A styled calendar writes into the ordinary CF7 date control.
// No native picker, external requests or separate date transport.
export function createBookingCalendar(root) {
  const input = root.querySelector('[name="desired-date"]');
  const trigger = root.querySelector('[data-calendar-open]');
  const popup = root.querySelector('[data-calendar-popup]');
  const title = root.querySelector('[data-calendar-title]');
  const grid = root.querySelector('[data-calendar-days]');
  const previous = root.querySelector('[data-calendar-prev]');
  const next = root.querySelector('[data-calendar-next]');
  const display = root.querySelector('[data-calendar-value]');
  const months = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
  const fullDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
  let shown = new Date();
  let focused = localDate();
  const fromIso = value => new Date(`${value}T12:00:00`);
  function monthDate(year, month, day) {
    const last = new Date(year, month + 1, 0, 12).getDate();
    return new Date(year, month, Math.min(day, last), 12);
  }
  function close(returnFocus = true) {
    popup.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus({ preventScroll: true });
  }
  function update() {
    display.textContent = input.value ? input.value.split('-').reverse().join('.') : 'Выберите дату';
    trigger.setAttribute('aria-invalid', input.getAttribute('aria-invalid') || 'false');
    trigger.setAttribute('aria-describedby', input.getAttribute('aria-describedby') || '');
    root.querySelector('[data-calendar-clear]').disabled = !input.value;
  }
  function choose(value) {
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    update();
    close();
  }
  function render(focusDay = false) {
    const today = localDate();
    const year = shown.getFullYear();
    const month = shown.getMonth();
    title.textContent = months.format(shown);
    previous.disabled = new Date(year, month, 0, 12) < fromIso(today);
    const first = new Date(year, month, 1, 12);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(year, month + 1, 0, 12).getDate();
    grid.replaceChildren();
    let row;
    for (let index = 0; index < Math.ceil((offset + count) / 7) * 7; index++) {
      if (index % 7 === 0) {
        row = document.createElement('div');
        row.className = 'booking-calendar__week';
        row.setAttribute('role', 'row');
        grid.append(row);
      }
      const number = index - offset + 1;
      if (number < 1 || number > count) {
        const blank = document.createElement('span');
        blank.setAttribute('role', 'gridcell');
        row.append(blank);
        continue;
      }
      const date = new Date(year, month, number, 12);
      const iso = localDate(date);
      const cell = document.createElement('button');
      cell.type = 'button'; cell.className = 'booking-calendar__day';
      cell.textContent = String(number);
      cell.dataset.date = iso;
      cell.setAttribute('role', 'gridcell');
      cell.setAttribute('aria-label', fullDate.format(date));
      cell.setAttribute('aria-selected', String(input.value === iso));
      if (iso === today) cell.setAttribute('aria-current', 'date');
      cell.disabled = iso < today;
      cell.tabIndex = iso === focused && !cell.disabled ? 0 : -1;
      cell.addEventListener('click', () => choose(iso));
      cell.addEventListener('keydown', event => {
        const target = fromIso(iso);
        let handled = true;
        if (event.key === 'ArrowLeft') target.setDate(target.getDate() - 1);
        else if (event.key === 'ArrowRight') target.setDate(target.getDate() + 1);
        else if (event.key === 'ArrowUp') target.setDate(target.getDate() - 7);
        else if (event.key === 'ArrowDown') target.setDate(target.getDate() + 7);
        else if (event.key === 'Home') target.setDate(target.getDate() - (target.getDay() + 6) % 7);
        else if (event.key === 'End') target.setDate(target.getDate() + 6 - (target.getDay() + 6) % 7);
        else if (event.key === 'PageUp' || event.key === 'PageDown') {
          const delta = event.key === 'PageUp' ? -1 : 1;
          const adjusted = monthDate(target.getFullYear(), target.getMonth() + delta * (event.shiftKey ? 12 : 1), target.getDate());
          target.setTime(adjusted.getTime());
        } else handled = false;
        if (!handled) return;
        event.preventDefault();
        const clamped = localDate(target) < today ? fromIso(today) : target;
        focused = localDate(clamped); shown = clamped; render(true);
      });
      row.append(cell);
    }
    if (focusDay) grid.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }
  trigger.addEventListener('click', () => {
    if (!popup.hidden) { close(); return; }
    const today = localDate();
    focused = input.value && input.value >= today ? input.value : today;
    shown = fromIso(focused);
    popup.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    render(true);
  });
  for (const [button, delta] of [[previous, -1], [next, 1]]) {
    button.addEventListener('click', () => {
      const month = monthDate(shown.getFullYear(), shown.getMonth() + delta, 1);
      const today = localDate();
      shown = month;
      focused = localDate(month) < today ? today : localDate(month);
      render();
      if (button.disabled) next.focus({ preventScroll: true });
    });
  }
  root.querySelector('[data-calendar-clear]').addEventListener('click', () => choose(''));
  root.querySelector('[data-calendar-close]').addEventListener('click', () => close());
  popup.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); close();
    }
  });
  root.addEventListener('focusout', event => {
    if (event.relatedTarget && !root.contains(event.relatedTarget)) close(false);
  });
  document.addEventListener('pointerdown', event => {
    if (!root.contains(event.target)) close(false);
  });
  root.closest('dialog')?.addEventListener('close', () => close(false));
  update();
  return { update, close: () => close(false), focus: () => trigger.focus(), invalid: value => trigger.setAttribute('aria-invalid', String(value)) };
}
