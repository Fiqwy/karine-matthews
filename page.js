// ============================================================
// KARINE S. MATTHEWS — THE PAGES BUILT FROM _pages/
// Their words, menus and accordions are all in the HTML already. This only runs the
// phone menu, the header's scrolled look, the round booking button and the footer year.
//
// ⚠️ `has-js` is never added here, the same as the legal pages: styles.css hides
// [data-reveal] and .foil-line behind it until script.js shows them, and script.js is
// for the homepage only. No Lenis here either, so scrolling is the browser's own.
// ============================================================
import { initDrawer } from './render/drawer.js';
import { refreshYear } from './render/dom.js';

const closeDrawer = initDrawer();
// Pressing Back must not bring the page up with the menu still over it.
window.addEventListener('pagehide', closeDrawer);

const nav = document.getElementById('nav');
// The homepage's round button, once the first screen is behind you. It steps aside for the
// closing section, which has buttons of its own, and stays away for the footer's links.
const float = document.getElementById('floatMsg');
const end = document.getElementById('next') || document.querySelector('.footer');
const onScroll = () => {
  nav.classList.toggle('is-scrolled', window.scrollY > 30);
  float.classList.toggle('is-visible', window.scrollY > 600 && end.getBoundingClientRect().top > window.innerHeight);
};
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll, { passive: true });
onScroll();
refreshYear();
