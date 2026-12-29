import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../assets/js/booking-data.mjs';
import { emptyDraft, consentVersion, normalizeDraft, availableOptions, applyChoice, validateDraft, formatPhone, localDate } from '../assets/js/booking-model.mjs';

test('услуга фильтрует врачей, врач фильтрует услуги; неопределённые варианты не ограничивают', () => {
  const draft = { ...emptyDraft(), service: 'extraction' };
  assert.deepEqual(availableOptions(draft, catalog).doctors.map(item => item.id), ['lunyov', 'shalak']);
  assert.deepEqual(availableOptions({ ...emptyDraft(), doctor: 'eskov' }, catalog).services.map(item => item.id), ['consultation', 'hygiene']);
  assert.equal(availableOptions(emptyDraft(), catalog).doctors.length, 11);
  assert.equal(availableOptions(emptyDraft(), catalog).services.length, 11);
});
test('новый врач сохраняет контакты, дату, время и снимает несовместимую услугу', () => {
  const before = { ...emptyDraft(), service: 'extraction', doctor: 'lunyov', name: 'Тест', phone: '+7 (999) 123-45-67', date: '2027-01-03', time: 'evening' };
  const result = applyChoice(before, 'doctor', 'didigova', catalog);
  assert.equal(result.draft.service, '');
  assert.equal(result.draft.doctor, 'didigova');
  for (const key of ['name', 'phone', 'date', 'time']) assert.equal(result.draft[key], before[key]);
  assert.ok(result.message);
  assert.equal(before.doctor, 'lunyov');
});
test('новая услуга снимает несовместимого врача; совместимая пара остаётся', () => {
  const before = { ...emptyDraft(), doctor: 'lunyov', service: 'extraction' };
  assert.equal(applyChoice(before, 'service', 'hygiene', catalog).draft.doctor, '');
  assert.equal(applyChoice(before, 'service', 'implantation', catalog).draft.doctor, 'lunyov');
});
test('все пары справочника согласованно фильтруются в обе стороны', () => {
  for (const service of catalog.services) for (const doctor of catalog.doctors) {
    const expected = doctor.services.includes(service.id);
    assert.equal(availableOptions({ ...emptyDraft(), service: service.id }, catalog).doctors.some(item => item.id === doctor.id), expected);
    assert.equal(availableOptions({ ...emptyDraft(), doctor: doctor.id }, catalog).services.some(item => item.id === service.id), expected);
  }
});
test('старый/повреждённый черновик не восстанавливает неизвестные ID и старое согласие', () => {
  const result = normalizeDraft({ name: 'Тест', doctor: 'removed', service: 'extraction', consent: true, consentVersion: 'old', time: 'wrong', arbitrary: 'secret' }, catalog);
  assert.equal(result.draft.doctor, '');
  assert.equal(result.draft.consent, false);
  assert.equal(result.draft.time, 'morning');
  assert.ok(result.message);
  assert.equal('arbitrary' in result.draft, false);
  assert.equal(normalizeDraft({ ...emptyDraft(), consent: true, consentVersion }, catalog).draft.consent, true);
});
test('восстановление несовместимой пары уважает последний выбор', () => {
  const raw = { ...emptyDraft(), doctor: 'lunyov', service: 'braces', lastChoice: 'doctor' };
  assert.equal(normalizeDraft(raw, catalog).draft.service, '');
  assert.equal(normalizeDraft({ ...raw, lastChoice: 'service' }, catalog).draft.doctor, '');
});
test('дата необязательна; прошедшая и несуществующая дата отклоняются', () => {
  const valid = { ...emptyDraft(), name: 'Тест', phone: '+7 (999) 123-45-67', consent: true };
  assert.deepEqual(validateDraft(valid, '2026-12-15'), {});
  assert.equal(validateDraft({ ...valid, date: '2026-12-15' }, '2026-12-15').date, undefined);
  assert.ok(validateDraft({ ...valid, date: '2026-12-14' }, '2026-12-15').date);
  assert.ok(validateDraft({ ...valid, date: '2027-02-30' }, '2026-12-15').date);
  assert.ok(validateDraft({ ...valid, date: 'invalid' }, '2026-12-15').date);
  assert.ok(validateDraft({ ...valid, consent: false }).consent);
});
test('маска понимает 8, +7, десятизначный номер; дата берётся локальная', () => {
  for (const raw of ['89991234567', '+79991234567', '9991234567']) assert.equal(formatPhone(raw), '+7 (999) 123-45-67');
  assert.equal(formatPhone(''), '');
  assert.equal(localDate(new Date(2027, 0, 3, 0, 1)), '2027-01-03');
});
