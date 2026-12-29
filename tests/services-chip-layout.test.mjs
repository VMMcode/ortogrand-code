import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../assets/js/services.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const planner = source.slice(source.indexOf('  const planChipRows ='), source.indexOf('  const chipList ='));
const plan = new Function(`${planner}return planChipRows;`)();
const naturalWidth = (widths, offset, count, gap) => widths.slice(offset, offset + count).reduce((sum, width) => sum + width, 0) + gap * (count - 1);

test('zero/one chips and the original orphan cases', () => {
  assert.deepEqual(plan([], 1000, 8), []);
  assert.deepEqual(plan([120], 1000, 8), [1]);
  assert.deepEqual(plan(Array(11).fill(120), 1300, 8), [6, 5]);
  assert.deepEqual(plan(Array(7).fill(120), 760, 8), [4, 3]);
  assert.deepEqual(plan([800, 900, 1000], 300, 8), [3]);
});

test('unequal row counts avoid unnecessary caption wrapping', () => {
  assert.deepEqual(plan([400, 400, 40, 40, 40], 850, 8), [2, 3]);
  assert.deepEqual(plan([10, 500, 500, 10, 10, 10], 700, 8), [2, 4]);
});

const partitions = count => {
  if (count === 0) return [[]];
  const result = [];
  for (let size = 2; size <= count; size += 1) {
    for (const tail of partitions(count - size)) result.push([size, ...tail]);
  }
  return result;
};
const fits = (widths, rows, available) => {
  let offset = 0;
  return rows.every(size => { const width = naturalWidth(widths, offset, size, 8); offset += size; return width <= available; });
};
test('2-200 chips: no singletons; exhaustive small cases keep natural widths whenever possible', () => {
  for (let count = 2; count <= 200; count += 1) {
    for (const available of [200, 320, 680, 1000, 1700, 3000]) {
      const widths = Array.from({ length: count }, (_, index) => 64 + (index * 73 + count * 19) % 304);
      const rows = plan(widths, available, 8);
      assert.equal(rows.reduce((sum, size) => sum + size, 0), count);
      assert.ok(rows.every(size => size >= 2));
      if (count <= 12) {
        const possible = partitions(count).filter(candidate => fits(widths, candidate, available));
        if (possible.length) {
          assert.ok(fits(widths, rows, available));
          assert.equal(rows.length, Math.min(...possible.map(candidate => candidate.length)));
        }
      }
    }
  }
});

test('actual layout: remeasure after edits/resize; clear widths for mobile scrolling', () => {
  const item = width => ({ naturalWidth: width, hidden: false, attributes: new Set(), values: new Map(),
    matches: () => true, querySelector: () => ({ hidden: false }),
    setAttribute(name) { this.attributes.add(name); }, removeAttribute(name) { this.attributes.delete(name); },
    getBoundingClientRect() { assert.ok(this.attributes.has('data-chip-measuring')); return { width }; },
    get style() { return { setProperty: (name, value) => this.values.set(name, value), removeProperty: name => this.values.delete(name) }; },
  });
  const list = { children: Array.from({ length: 11 }, (_, i) => item(100 + i * 7)), width: 900, getBoundingClientRect() { return { width: this.width }; } };
  const mobile = { matches: false, addEventListener() {} };
  const observer = class { constructor(callback) { this.callback = callback; } observe() {} };
  const document = { documentElement: {}, querySelector(selector) { assert.equal(selector, '.services-navigation__list'); return list; } };
  const getComputedStyle = node => node === list ? { paddingLeft: '4px', paddingRight: '4px', columnGap: '8px' } : { fontSize: '16px' };
  const layout = source.slice(source.indexOf('  const chipList ='), source.lastIndexOf('  scheduleChipLayout();'));
  const balance = new Function('window', 'document', 'getComputedStyle', 'ResizeObserver', 'MutationObserver', 'requestAnimationFrame', `${planner}${layout}return balanceChips;`)(
    { matchMedia: () => mobile }, document, getComputedStyle, observer, observer, () => 1,
  );
  const check = () => { balance(); assert.ok(list.children.every(el => el.values.has('--service-chip-basis'))); assert.ok(list.children.every(el => !el.attributes.has('data-chip-measuring'))); };
  check();
  list.children.push(item(250)); check();
  list.children.splice(0, 5); list.width = 650; check();
  list.children.reverse(); check();
  mobile.matches = true; balance(); assert.ok(list.children.every(el => el.values.size === 0));
  mobile.matches = false; list.width = 1800; check();
  // Long labels must retain their measured width beside short labels.
  list.children = [320, 120, 280, 100, 260, 110, 150, 210, 140, 300, 160, 310].map(item);
  list.width = 1700; check();
  const evaluate = (value, available) => new Function(`return ${value.replace(/^calc\(/, '(').replace(/var\(--u\)/g, '4').replace(/100%/g, String(available)).replace(/([\d.]+)rem/g, '($1 * 16)')};`)();
  const available = list.width - 8;
  const expected = plan(list.children.map(el => el.naturalWidth), available, 8);
  const bases = list.children.map(el => Math.round(evaluate(el.values.get('--service-chip-basis'), available) * 64) / 64);
  const actualRows = [];
  let row = [];
  let used = 0;
  bases.forEach((width, index) => {
    if (row.length && used + 8 + width > available) { actualRows.push(row); row = []; used = 0; }
    used += (row.length ? 8 : 0) + width;
    row.push(index);
  });
  if (row.length) actualRows.push(row);
  assert.deepEqual(actualRows.map(indices => indices.length), expected);
  const actualWidths = [];
  for (const indices of actualRows) {
    const free = available - indices.reduce((sum, index) => sum + bases[index], 0) - 8 * (indices.length - 1);
    for (const index of indices) {
      const width = bases[index] + free / indices.length;
      assert.ok(width >= list.children[index].naturalWidth - 0.02, `Chip squeezed from ${list.children[index].naturalWidth} to ${width}`);
      actualWidths.push(width);
    }
  }
  assert.ok(new Set(actualWidths.map(width => width.toFixed(2))).size > 1);

});
