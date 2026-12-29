export const consentVersion = 'draft-2026-12-15';
export const emptyDraft = () => ({ name: '', phone: '', service: '', doctor: '', date: '', time: 'morning', consent: false, promotion: '', context: 'service', lastChoice: 'service' });
export const compatible = (catalog, service, doctor) => !service || !doctor || Boolean(catalog.doctors.find(item => item.id === doctor)?.services.includes(service));
export function applyChoice(draft, field, value, catalog) {
  const next = { ...draft, [field]: value, lastChoice: field };
  let message = '';
  if (!compatible(catalog, next.service, next.doctor)) {
    if (field === 'doctor') {
      next.service = '';
      message = 'Врач изменён. Прежняя услуга не входит в его список — выберите другую или оставьте «Помогите выбрать услугу».';
    } else {
      next.doctor = '';
      message = 'Услуга изменена. Прежний врач её не оказывает — выберите другого или оставьте «Помогите выбрать врача».';
    }
  }
  return { draft: next, message };
}
export function normalizeDraft(raw, catalog) {
  const next = emptyDraft();
  if (!raw || typeof raw !== 'object') return { draft: next, message: '' };
  for (const [key, limit] of [['name', 100], ['phone', 40], ['date', 10]]) {
    if (typeof raw[key] === 'string') next[key] = raw[key].slice(0, limit);
  }
  if (typeof raw.promotion === 'string') next.promotion = raw.promotion.trim().slice(0, 200);
  next.service = catalog.services.some(item => item.id === raw.service) ? raw.service : '';
  next.doctor = catalog.doctors.some(item => item.id === raw.doctor) ? raw.doctor : '';
  next.time = ['morning', 'day', 'evening'].includes(raw.time) ? raw.time : 'morning';
  next.consent = raw.consent === true && raw.consentVersion === consentVersion;
  next.context = raw.context === 'doctor' ? 'doctor' : 'service';
  next.lastChoice = raw.lastChoice === 'doctor' ? 'doctor' : 'service';
  const changed = Boolean((raw.service && !next.service) || (raw.doctor && !next.doctor));
  const result = applyChoice(next, next.lastChoice, next[next.lastChoice], catalog);
  if (changed) result.message = 'Список услуг или врачей обновился. Проверьте выбор; остальные данные сохранены.';
  return result;
}
export function availableOptions(draft, catalog) {
  return {
    services: catalog.services.filter(item => !draft.doctor || compatible(catalog, item.id, draft.doctor)),
    doctors: catalog.doctors.filter(item => !draft.service || compatible(catalog, draft.service, item.id)),
  };
}
export function localDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export function validateDraft(draft, today = localDate()) {
  const errors = {};
  const name = draft.name.trim();
  if (name.length < 2) errors.name = 'Введите имя: не меньше двух букв.';
  else if (!/^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u.test(name)) errors.name = 'Используйте буквы, пробел, точку, дефис или апостроф.';
  const digits = draft.phone.replace(/\D/g, '');
  if (!/^7\d{10}$/.test(digits)) errors.phone = 'Введите полный номер: +7 и ещё 10 цифр.';
  if (draft.date) {
    const parsed = new Date(`${draft.date}T12:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || Number.isNaN(parsed.getTime()) || localDate(parsed) !== draft.date) errors.date = 'Проверьте желаемую дату.';
    else if (draft.date < today) errors.date = 'Выберите сегодняшнюю или будущую дату.';
  }
  if (!draft.consent) errors.consent = 'Подтвердите согласие на обработку данных для заявки.';
  return errors;
}
export function formatPhone(raw) {
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('8')) digits = `7${digits.slice(1)}`;
  if (!digits.startsWith('7')) digits = `7${digits}`;
  const d = digits.slice(1, 11);
  return '+7' + (d.length ? ' (' + d.slice(0, 3) : '') + (d.length >= 3 ? ')' : '') + (d.length > 3 ? ' ' + d.slice(3, 6) : '') + (d.length > 6 ? '-' + d.slice(6, 8) : '') + (d.length > 8 ? '-' + d.slice(8, 10) : '');
}
