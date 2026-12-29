import './booking.mjs';

const saleDialogs = [...document.querySelectorAll('[data-promotion-dialog]')];

// Ширина задана в разметке; CTA заполняют только незанятые ячейки.
export function planOfferLayout(wideFlags, columns) {
  const fillers = [];
  let used = 0;
  wideFlags.forEach((wide, index) => {
    const span = wide && columns > 1 ? 2 : 1;
    if (used + span > columns) { fillers.push({ before: index, span: columns - used }); used = 0; }
    used = (used + span) % columns;
  });
  if (used) fillers.push({ before: wideFlags.length, span: columns - used });
  return { fillers };
}

const saleList = document.querySelector('[data-offers-list]');
const saleSlot = document.querySelector('[data-offer-slot]');
const saleEmpty = document.querySelector('[data-offers-empty]');
const saleStatus = document.querySelector('[data-offer-status]');
const saleTablet = window.matchMedia('(max-width: 1023px)');
const saleMobile = window.matchMedia('(max-width: 639px)');
const saleObserver = new MutationObserver(() => renderSales());

function renderSales() {
  saleObserver.disconnect();
  const items = [...(saleList?.querySelectorAll('[data-offer-group]') || [])];
  items.forEach(item => { item.hidden = false; });
  saleList?.querySelectorAll('[data-offer-fill-clone]').forEach(item => item.remove());
  const columns = saleMobile.matches ? 1 : saleTablet.matches ? 2 : 3;
  const { fillers } = planOfferLayout(items.map(item => item.querySelector('.offer-card').dataset.wide === 'true'), columns);
  if (saleSlot) {
    saleSlot.hidden = fillers.length === 0;
    fillers.forEach((filler, index) => {
      const slot = index === 0 ? saleSlot : saleSlot.cloneNode(true);
      if (index) slot.setAttribute('data-offer-fill-clone', '');
      slot.hidden = false;
      slot.style.gridColumn = `span ${filler.span}`;
      saleList.insertBefore(slot, items[filler.before] || null);
    });
  }
  if (saleList) saleList.hidden = items.length === 0;
  if (saleEmpty) saleEmpty.hidden = items.length !== 0;
  if (saleStatus) saleStatus.textContent = `Предложений: ${items.length}`;
  if (saleList) saleObserver.observe(saleList, { childList: true });
}
saleTablet.addEventListener('change', renderSales);
saleMobile.addEventListener('change', renderSales);
renderSales();

const saleOpeners = new WeakMap();
const bookingDialog = document.querySelector('[data-booking-modal]');
let saleBookingReturn;
function clearSaleHash(dialog) {
  if (location.hash === `#${dialog.id}` || location.hash === `#${dialog.dataset.legacyAnchor}`) {
    history.replaceState(history.state, '', location.pathname + location.search);
  }
}
function currentSale() {
  let hash;
  try { hash = decodeURIComponent(location.hash.slice(1)); } catch { return; }
  return saleDialogs.find(dialog => dialog.id === hash || dialog.dataset.legacyAnchor === hash);
}
function openSaleFromHash() {
  const target = currentSale();
  saleDialogs.forEach(dialog => { if (dialog !== target && dialog.open) dialog.close(); });
  if (!target || target.open) return;
  const link = document.querySelector(`[data-offer-open][href="#${target.id}"]`);
  if (!saleOpeners.has(target)) saleOpeners.set(target, link);
  if (bookingDialog?.open) bookingDialog.close();
  const root = document.documentElement;
  const fontSize = parseFloat(getComputedStyle(root).fontSize) || 16;
  root.style.setProperty('--booking-scrollbar-width', `${Math.max(0, window.innerWidth - root.clientWidth) / fontSize}rem`);
  target.showModal();
  target.scrollTop = 0;
  target.querySelector('[data-offer-close]').focus({ preventScroll: true });
}
document.addEventListener('click', event => {
  const link = event.target.closest('[data-offer-open]');
  if (link) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0) return;
    event.preventDefault();
    const dialog = saleDialogs.find(item => `#${item.id}` === link.hash);
    if (!dialog) return;
    saleOpeners.set(dialog, link);
    if (location.hash !== link.hash) history.pushState(history.state, '', link.hash);
    openSaleFromHash();
  }
}, false);

// Закрываем условия до открытия общей формы, чтобы не складывать два диалога.
document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-booking-open]');
  const dialog = trigger?.closest('[data-promotion-dialog]');
  if (dialog?.open) {
    saleBookingReturn = saleOpeners.get(dialog);
    dialog.close();
  } else if (trigger) saleBookingReturn = null;
}, true);
saleDialogs.forEach(dialog => {
  dialog.querySelector('[data-offer-close]').addEventListener('click', () => dialog.close());
  let backdropDown = false;
  const outside = event => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  dialog.addEventListener('pointerdown', event => { backdropDown = event.target === dialog && outside(event); });
  dialog.addEventListener('click', event => { if (backdropDown && event.target === dialog && outside(event)) dialog.close(); backdropDown = false; });
  dialog.addEventListener('close', () => {
    clearSaleHash(dialog);
    const opener = saleOpeners.get(dialog);
    if (opener?.isConnected && !bookingDialog?.open) opener.focus({ preventScroll: true });
    saleOpeners.delete(dialog);
  });
});
bookingDialog?.addEventListener('close', () => {
  if (saleBookingReturn?.isConnected) saleBookingReturn.focus({ preventScroll: true });
  saleBookingReturn = null;
});
window.addEventListener('hashchange', openSaleFromHash);
window.addEventListener('popstate', openSaleFromHash);
window.addEventListener('pageshow', openSaleFromHash);
openSaleFromHash();
