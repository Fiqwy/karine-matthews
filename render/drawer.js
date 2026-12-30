// ============================================================
// KARINE S. MATTHEWS — THE PHONE MENU
// One menu, used by the homepage and every page built from _pages/.
// Returns the function that closes it.
// ============================================================
export function initDrawer({ onOpen, onClose } = {}) {
  const burger = document.getElementById('burger');
  const drawer = document.getElementById('drawer');

  function open() {
    drawer.classList.add('is-open');
    drawer.removeAttribute('inert');
    drawer.setAttribute('aria-hidden', 'false');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Close menu');
    document.body.style.overflow = 'hidden';
    if (onOpen) onOpen();
    const first = drawer.querySelector('a');
    if (first) first.focus();
  }
  function close() {
    if (!drawer.classList.contains('is-open')) return;
    drawer.classList.remove('is-open');
    drawer.setAttribute('inert', '');
    drawer.setAttribute('aria-hidden', 'true');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Open menu');
    document.body.style.overflow = '';
    if (onClose) onClose();
  }
  burger.addEventListener('click', () => {
    (burger.getAttribute('aria-expanded') === 'true') ? close() : open();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) { close(); burger.focus(); }
  });
  return close;
}
