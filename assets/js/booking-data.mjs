// DEMO: связи по специализациям, разрешены Марьяной 15.12.2026.
// До публичного показа клиника подтверждает КАЖДУЮ связь.
// В WordPress этот объект генерируется сервером из услуг и одного поля врача.
export const catalog = {
  revision: 'demo-2026-12-15',
  confirmed: false,
  services: [
    ['consultation', 'Первичная консультация'], ['therapy', 'Лечение зубов'],
    ['extraction', 'Удаление зубов'], ['implantation', 'Имплантация'],
    ['hygiene', 'Гигиена и отбеливание'], ['braces', 'Брекеты'],
    ['aligners', 'Элайнеры'], ['periodontology', 'Пародонтология'],
    ['tmj', 'Диагностика ВНЧС'], ['prosthetics', 'Ортопедическая стоматология'],
    ['child-orthodontics', 'Детская ортодонтия'],
  ].map(([id, label]) => ({ id, label })),
  doctors: [
    ['saunina', 'Саунина Анастасия', ['consultation', 'braces', 'aligners', 'child-orthodontics', 'tmj']],
    ['kondrateva', 'Кондратьева Елена', ['consultation', 'therapy']],
    ['lunyov', 'Лунёв Анатолий', ['consultation', 'extraction', 'implantation']],
    ['didigova', 'Дидигова Валерия', ['consultation', 'braces', 'aligners', 'child-orthodontics']],
    ['sokolovich', 'Соколович Наталия', ['consultation', 'therapy', 'prosthetics']],
    ['ayzikova', 'Айзикова Екатерина', ['consultation', 'therapy']],
    ['shalak', 'Шалак Оксана', ['consultation', 'periodontology', 'extraction']],
    ['eskov', 'Еськов Максим', ['consultation', 'hygiene']],
    ['martynova', 'Мартынова Александра', ['consultation', 'therapy']],
    ['gaganidze', 'Гаганидзе Лаша', ['consultation', 'prosthetics']],
    ['borisova', 'Борисова Дарья', ['consultation', 'therapy']],
  ].map(([id, label, services]) => ({ id, label, services })),
};
