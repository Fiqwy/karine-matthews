// ============================================================
// KARINE S. MATTHEWS — APP SCRIPT
// Wires the homepage: Lenis + GSAP, the golden-hour motion layer, the voucher and
// booking forms. The markup itself comes from render/, which build.mjs also uses to
// write the published page, so on karinesmatthews.com the words are already in the
// HTML when this runs and it only attaches behaviour (see render/dom.js).
// ============================================================
import { content } from './content.js';
import { priceAUD } from './render/html.js';
import {
  homeOps, posterHtml, voucherChoices, voucherView, voucherValidity, bookingSessions, FORMAT_HINT, photoIsSent
} from './render/home.js';
import { homeGraph, jsonLd } from './render/schema.js';
import { PRERENDERED, applyOps, refreshYear } from './render/dom.js';

const REDUCED  = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NO_HOVER = matchMedia('(hover: none)').matches;
// FX = the desktop-only signature layer (tilt, cursor trail, sun dial, parallax,
// continuous shimmer/aurora). Hard-gated so the phone stays pristine.
const FX = !REDUCED && !NO_HOVER && window.innerWidth >= 1025;
document.documentElement.classList.add('has-js');
if (FX) document.documentElement.classList.add('fx');

function $(sel, root = document) { return root.querySelector(sel); }
function $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

// ============================================================
// SPLIT-TEXT — wraps words (and inline <em> accents) for the reveal.
// DOM-based so inline <em> foil accents survive the split intact.
// The inner-span translateY only clips visually; text stays live for
// screen readers (no aria-hidden / sr-only duplication needed).
// ============================================================
function splitElement(el) {
  const out = [];
  let wi = 0;   // word index → drives the per-word reveal cascade (--i)
  Array.from(el.childNodes).forEach(node => {
    if (node.nodeType === Node.TEXT_NODE) {
      node.textContent.split(/(\s+)/).forEach(tok => {
        if (tok === '') return;
        if (/^\s+$/.test(tok)) { out.push(document.createTextNode(tok)); return; }
        const word = document.createElement('span'); word.className = 'split-word';
        word.style.setProperty('--i', wi++);
        const inner = document.createElement('span'); inner.textContent = tok;
        word.appendChild(inner); out.push(word);
      });
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      // Reveal an inline element (e.g. <em>) as a single unit, kept intact.
      const word = document.createElement('span'); word.className = 'split-word';
      word.style.setProperty('--i', wi++);
      const inner = document.createElement('span'); inner.appendChild(node.cloneNode(true));
      word.appendChild(inner); out.push(word);
    }
  });
  el.innerHTML = '';
  out.forEach(n => el.appendChild(n));
}
function applySplits() {
  $$('.split').forEach(el => {
    if (el.dataset.split === 'done') return;
    splitElement(el);
    el.dataset.split = 'done';
  });
}

// ============================================================
// DISCLOSURE (accordion) — opens and closes the panels disclosure() writes in
// render/home.js. The rules it obeys are noted there.
// ============================================================
function initDisclosures() {
  if (REDUCED) return;
  const panels = $$('.disclose-panel');
  if (!panels.length) return;

  // Once a panel finishes opening, drop the fixed height so it can reflow with
  // the text (font swap, resize). Then let ScrollTrigger re-measure the page.
  panels.forEach(panel => {
    panel.addEventListener('transitionend', e => {
      if (e.propertyName !== 'height') return;
      if (panel.classList.contains('is-open')) panel.style.height = 'auto';
      if (window.ScrollTrigger) ScrollTrigger.refresh();
    });
  });

  document.addEventListener('click', e => {
    const btn = e.target.closest('.disclose-toggle');
    if (!btn) return;
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    if (!panel) return;
    const isOpen = btn.getAttribute('aria-expanded') === 'true';
    if (isOpen) {
      panel.style.height = panel.scrollHeight + 'px';
      void panel.offsetHeight;                 // flush the layout, no rAF needed
      panel.classList.remove('is-open');
      panel.style.height = '0px';
      btn.setAttribute('aria-expanded', 'false');
    } else {
      panel.classList.add('is-open');
      panel.style.height = panel.scrollHeight + 'px';
      btn.setAttribute('aria-expanded', 'true');
    }
  });
}

// ============================================================
// HORIZONTAL RAIL — the pendulum shop (2026-08-10)
//
// Nicholas: "all those pendulums I want that to be a horizontal scroll so that
// if they want to buy the pendulum they can control horizontally and look at
// all of them, if they don't want to they can just keep scrolling down past
// them."
//
// This is deliberately NOT the pinned + scrubbed track that #journey uses.
// A pin converts vertical scroll into horizontal travel and traps the visitor
// until the track finishes — the exact opposite of what was asked for. Here the
// browser does the scrolling natively and the page scrolls past untouched.
//
// Rules this obeys:
//  • no requestAnimationFrame and no GSAP ticker of its own — the scroll
//    listener is passive and does nothing but toggle two classes (mobile gate).
//  • the buttons are aria-disabled at the ends, never `disabled`, so reaching
//    the end of the rail cannot orphan keyboard focus.
//  • the track is focusable and arrow-key scrollable; tabbing onto a card's
//    Order-by-text button scrolls it into view natively, so nothing is stranded.
//  • under reduced motion the scroll jumps instead of gliding (see also the CSS,
//    which drops scroll-snap so there is no animated snap-back).
// ============================================================
function initRails() {
  $$('.rail').forEach(rail => {
    const track = rail.querySelector('.rail-track');
    if (!track) return;
    const prev = rail.querySelector('[data-rail-prev]');
    const next = rail.querySelector('[data-rail-next]');

    // One card plus one gap, so a click always lands on a snap point.
    const step = () => {
      const first = track.firstElementChild;
      if (!first) return Math.round(track.clientWidth * 0.8);
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return Math.round(first.getBoundingClientRect().width + gap);
    };

    const sync = () => {
      const max = track.scrollWidth - track.clientWidth;
      const atStart = track.scrollLeft <= 1;
      const atEnd = max <= 1 || track.scrollLeft >= max - 1;
      track.classList.toggle('at-start', atStart);
      track.classList.toggle('at-end', atEnd);
      if (prev) prev.setAttribute('aria-disabled', String(atStart));
      if (next) next.setAttribute('aria-disabled', String(atEnd));
    };

    const nudge = dir => track.scrollBy({ left: dir * step(), behavior: REDUCED ? 'auto' : 'smooth' });
    const wire = (btn, dir) => {
      if (!btn) return;
      btn.addEventListener('click', () => {
        if (btn.getAttribute('aria-disabled') === 'true') return;
        nudge(dir);
      });
    };
    wire(prev, -1);
    wire(next, 1);

    // Left/right move the rail. Up/down are left alone on purpose so vertical
    // page scroll always passes straight through, focus or no focus.
    track.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight')     { e.preventDefault(); nudge(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-1); }
    });

    track.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync, { passive: true });
    sync();
  });
}

// ============================================================
// INCLUSION VIDEOS — same contract as the hero video.
// The poster paints first, the <video> is only ever created when motion is
// allowed (reduced motion gets the still and no video element at all), and the
// autoplay flags are set as BOTH properties and attributes because iOS Safari
// reads the attributes. The loop is a ping-pong baked into the file, so all the
// player ever does is loop = true.
// ============================================================
function initInclusionVideos() {
  if (REDUCED) return;
  $$('[data-inclusion-video]').forEach(mount => {
    const src = mount.dataset.inclusionVideo;
    if (!src || mount.querySelector('video')) return;
    const v = document.createElement('video');
    v.className = 'inclusion-video';
    v.muted = true; v.defaultMuted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('autoplay', '');
    v.setAttribute('loop', ''); v.setAttribute('preload', 'auto');
    if (mount.dataset.poster) v.poster = mount.dataset.poster;
    if (mount.dataset.label) { v.setAttribute('role', 'img'); v.setAttribute('aria-label', mount.dataset.label); }
    v.src = src;
    mount.appendChild(v);

    // Only decode while it is actually on screen. Without this the sage clip
    // kept decoding the whole way down the page — including while the visitor
    // is still in the hero, where it competed with the hero video for decode
    // and composite budget and bought nothing. Same rule the scroll pendulum
    // already follows. rootMargin starts it just before it scrolls into view
    // so it is never caught mid-black-frame.
    const play = () => { const p = v.play(); if (p && typeof p.catch === 'function') p.catch(() => {}); };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => {
        es[0].isIntersecting ? play() : v.pause();
      }, { rootMargin: '200px' }).observe(v);
    } else {
      play();
    }
  });
}

// ============================================================
// PRE-RENDERED PAGE, REDUCED MOTION
// The published HTML is written once for everyone, so it holds the version with
// accordions and a video slot. Under reduced motion both become what the templates
// would have made for this visitor: the words open and still, and a photo.
// ============================================================
function settleReduced() {
  $$('.disclose').forEach(d => {
    const still = document.createElement('div');
    still.className = d.className.replace(/^disclose\s+/, '') + ' disclose-static';
    still.append(...$('.disclose-inner', d).childNodes);
    d.replaceWith(still);
  });
  $$('[data-inclusion-video]').forEach(mount => {
    mount.innerHTML = posterHtml(mount.dataset.poster, mount.dataset.label);
  });
}

// Cinematic hero background: the poster is already painted; the video layers in when
// motion is allowed. Reduced-motion keeps the still poster only.
function mountHeroVideo() {
  const h = content.hero;
  const media = $('#heroMedia');
  if (REDUCED || !h.video || $('.hero-video', media)) return;
  const v = document.createElement('video');
  v.className = 'hero-video';
  v.muted = true; v.defaultMuted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('autoplay', '');
  v.setAttribute('loop', ''); v.setAttribute('preload', 'auto');
  if (h.poster) v.poster = h.poster;
  v.src = h.video;
  media.appendChild(v);
  const p = v.play(); if (p && typeof p.catch === 'function') p.catch(() => {});
  $('#hero').classList.add('has-video');
}

// ---- GIFT VOUCHERS: the card and the button follow what is chosen and typed ----
function wireVouchers() {
  const all = voucherChoices(content);
  if (!all.length || !$('#vouchers')) return;
  applyOps([voucherValidity(content, new Date())]);

  const wrap = $('#voucherOptions');
  const customField = $('#voucherCustomField');
  const customInput = $('#voucherAmountInput');
  const forInput = $('#voucherFor');
  const fromInput = $('#voucherFrom');

  function chosen() {
    const sel = wrap.querySelector('input[name="voucher"]:checked');
    return all.find(o => o.id === (sel && sel.value)) || all[0];
  }
  // Digits only — a voucher amount is a whole number of dollars.
  function customAmount() {
    const n = parseInt(String(customInput.value).replace(/[^0-9]/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function update() {
    const o = chosen();
    $$('.bk-session', wrap).forEach(l => l.classList.toggle('is-selected', !!l.querySelector('input:checked')));
    customField.hidden = !o.isCustom;
    applyOps(voucherView(content, o, {
      amount: o.isCustom ? customAmount() : o.amount,
      to: forInput.value.trim(),
      from: fromInput.value.trim()
    }));
  }

  wrap.addEventListener('change', update);
  [customInput, forInput, fromInput].forEach(el => el.addEventListener('input', update));
  // A reload can hand back what was typed before. By `pageshow` it has.
  window.addEventListener('pageshow', update);
}

// ============================================================
// VOICE CLAMP — long reviews open in place, they are never cut off.
//
// The rail stretches every card to the tallest, so one 673-character review
// used to set the height for all of them (the old grid did the same thing to
// its row). The quote clamps to nine lines in CSS; this measures which quotes
// actually overflow and un-clamps the rest, then wires the toggle.
//
// Deliberately NOT a scrollable box inside the card: a nested vertical scroller
// would eat page scroll the instant a thumb landed on it, which is precisely
// what this rail must never do. Clipped text stays in the DOM and readable to
// screen readers, and the button reveals it for everyone else.
// No rAF, no ticker — a measure on load, on fonts-ready and on resize.
// ============================================================
function initVoiceClamp() {
  const track = $('#voicesGrid');
  if (!track) return;
  const cards = $$('.voice-card.is-clamped, .voice-card.is-open', track);
  if (!cards.length) return;

  const measure = () => {
    cards.forEach(card => {
      if (card.classList.contains('is-open')) return;   // user opened it; leave it
      const q = card.querySelector('.voice-quote');
      if (!q) return;
      card.classList.add('is-clamped');                  // clamp first, then look
      if (q.scrollHeight <= q.clientHeight + 4) card.classList.remove('is-clamped');
    });
  };

  track.addEventListener('click', e => {
    const btn = e.target.closest('.voice-more');
    if (!btn || !track.contains(btn)) return;
    const card = btn.closest('.voice-card');
    if (!card) return;
    const open = card.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', String(open));
    const label = btn.querySelector('.voice-more-label');
    if (label) label.textContent = open ? 'Show less' : 'Read the rest';
  });

  measure();
  // Cormorant is a webfont: the first measure can run against the fallback.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure).catch(() => {});
  window.addEventListener('resize', measure, { passive: true });
}

function wirePortrait() {
  const img = $('#aboutPhoto');
  const missing = () => {
    if (img.parentElement.classList.contains('is-empty')) return;
    img.style.display = 'none';
    img.parentElement.classList.add('is-empty');
    img.parentElement.insertAdjacentHTML('beforeend',
      `<span class="portrait-note">Portrait, supplied by Karine</span>`);
  };
  img.addEventListener('error', missing);
  if (img.src && img.complete && !img.naturalWidth && img.loading !== 'lazy') missing();
}

// ============================================================
// INITIAL RENDER
// Without the build's stamp, write the words into index.html here. With it they are
// already there, and nothing below writes them again.
// ============================================================
if (!PRERENDERED) {
  applyOps(homeOps(content, { reduced: REDUCED, year: new Date().getFullYear() }));
  $('#ldSchema').textContent = jsonLd(homeGraph(content));
} else if (REDUCED) {
  settleReduced();
}
refreshYear();
mountHeroVideo();
wirePortrait();
wireVouchers();
wireBooking();
applySplits();
initDisclosures();
initInclusionVideos();
initRails();
initVoiceClamp();

// ============================================================
// PAGE-LOAD OVERTURE
// ============================================================
function runOverture() {
  if (REDUCED) { $('#overture').remove(); return Promise.resolve(); }
  return new Promise(resolve => {
    const mark = $('#overtureMark');
    const bloom = $('#overtureBloom');
    const chars = mark.textContent.split('');
    mark.innerHTML = chars.map(c => `<span class="char">${c}</span>`).join('');
    const spans = mark.querySelectorAll('.char');

    let settled = false;
    const finish = () => { if (settled) return; settled = true; const o = $('#overture'); if (o) o.remove(); resolve(); };

    const tl = gsap.timeline({
      onComplete: () => {
        gsap.to('#overture', { opacity: 0, duration: 0.55, ease: 'power2.inOut', onComplete: finish });
      }
    });
    tl.to(bloom, { scale: 1, duration: 0.8, ease: 'power3.out' }, 0)
      .to(spans, { opacity: 1, y: 0, stagger: 0.05, duration: 0.5, ease: 'power2.out' }, 0.2)
      .to(bloom, { opacity: 0.5, scale: 1.4, duration: 0.5, ease: 'power2.inOut' }, 0.9);

    // Safety net — never let the overture trap the page if GSAP stalls.
    setTimeout(finish, 2600);
  });
}

// ============================================================
// LENIS + SCROLLTRIGGER BRIDGE (single ticker raf; touch → native)
// ============================================================
const lenis = new Lenis({
  lerp: 0.09,              // continuous inertia — a buttery, premium glide (client's #1 ask)
  smoothWheel: true,
  syncTouch: false,        // touch hands scrolling back to the OS — no JS fighting the finger
  wheelMultiplier: 1,
  touchMultiplier: 1.6
});

if (window.ScrollTrigger) {
  gsap.registerPlugin(ScrollTrigger);
  if (!NO_HOVER) ScrollTrigger.normalizeScroll(true);   // desktop only — hijacks touch otherwise
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(time => lenis.raf(time * 1000));       // SINGLE raf source
  gsap.ticker.lagSmoothing(0);
} else {
  function rafLoop(time) { lenis.raf(time); requestAnimationFrame(rafLoop); }
  requestAnimationFrame(rafLoop);
}

// Anchor-link smooth scroll via Lenis. Reads the href INSIDE the handler and
// bails on non-hash links so tel:/sms:/mailto: buttons never get hijacked.
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  if (!id || id === '#' || id.length < 2) return;
  const target = document.querySelector(id);
  if (!target || target.hidden) return;
  e.preventDefault();
  if (lenis && lenis.scrollTo) {
    lenis.scrollTo(target, { offset: -60, duration: NO_HOVER ? 0.6 : 1.2 });
  } else {
    const y = target.getBoundingClientRect().top + window.scrollY - 60;
    window.scrollTo({ top: y, behavior: 'smooth' });
  }
  closeDrawer();
});

// ============================================================
// NAV / DRAWER / FLOAT
// ============================================================
const nav = $('#nav');
const burger = $('#burger');
const drawer = $('#drawer');

function openDrawer() {
  drawer.classList.add('is-open');
  drawer.removeAttribute('inert');
  drawer.setAttribute('aria-hidden', 'false');
  burger.setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
  if (lenis && lenis.stop) lenis.stop();
  const first = drawer.querySelector('a');
  if (first) first.focus();
}
function closeDrawer() {
  if (!drawer.classList.contains('is-open')) return;
  drawer.classList.remove('is-open');
  drawer.setAttribute('inert', '');
  drawer.setAttribute('aria-hidden', 'true');
  burger.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
  if (lenis && lenis.start) lenis.start();
}
burger.addEventListener('click', () => {
  (burger.getAttribute('aria-expanded') === 'true') ? closeDrawer() : openDrawer();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drawer.classList.contains('is-open')) { closeDrawer(); burger.focus(); }
});

window.addEventListener('scroll', () => {
  nav.classList.toggle('is-scrolled', window.scrollY > 30);
  $('#floatMsg').classList.toggle('is-visible', window.scrollY > 600);
}, { passive: true });

// ============================================================
// CURSOR GLOW + MAGNETIC CTAS (desktop only)
// ============================================================
if (!NO_HOVER && !REDUCED) {
  const glow = $('#cursorGlow');
  let tx = 0, ty = 0, cx = 0, cy = 0;
  document.body.classList.add('has-cursor');
  window.addEventListener('mousemove', e => { tx = e.clientX; ty = e.clientY; });
  (function loop() {
    cx += (tx - cx) * 0.16; cy += (ty - cy) * 0.16;
    glow.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
    requestAnimationFrame(loop);
  })();

  $$('.btn-primary').forEach(btn => {
    btn.addEventListener('mousemove', e => {
      const r = btn.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.15;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.25;
      btn.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    btn.addEventListener('mouseleave', () => { btn.style.transform = ''; });
  });
}

// ============================================================
// STAR-TRAIL CURSOR + 3D CARD TILT (desktop signature layer, FX only)
// ============================================================
if (FX) {
  // Soft star dust that trails the cursor — throttled + self-cleaning (low churn).
  let lastStar = 0, flip = 0;
  window.addEventListener('mousemove', e => {
    const now = performance.now();
    if (now - lastStar < 70) return;
    lastStar = now;
    const s = document.createElement('div');
    s.className = 'cursor-star' + ((flip++ % 2) ? ' rose' : '');
    const size = (4.5 + Math.random() * 4).toFixed(1);
    s.style.left = (e.clientX + (Math.random() - 0.5) * 12) + 'px';
    s.style.top  = (e.clientY + (Math.random() - 0.5) * 12) + 'px';
    s.style.width = s.style.height = size + 'px';
    document.body.appendChild(s);
    s.addEventListener('animationend', () => s.remove());
  }, { passive: true });

  // Subtle 3D tilt + pointer-tracked glow on the richer cards.
  $$('.svc-card, .pendulum-card, .voice-card').forEach(card => {
    const isSvc = card.classList.contains('svc-card');
    card.addEventListener('mousemove', e => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      card.style.setProperty('--rx', ((0.5 - py) * 6).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((px - 0.5) * 7).toFixed(2) + 'deg');
      if (isSvc) {
        card.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
        card.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      }
    });
    card.addEventListener('mouseleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

// ============================================================
// IO REVEALS (with 1.5s failsafe)
// ============================================================
const revealEls = $$('[data-reveal], .split, .divider, .foil-line, .stagger');
const io = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
}, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
revealEls.forEach(el => {
  const r = el.getBoundingClientRect();
  if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('is-in');
  else io.observe(el);
});
setTimeout(() => {
  $$('[data-reveal]:not(.is-in), .split:not(.is-in), .foil-line:not(.is-in), .stagger:not(.is-in)').forEach(el => el.classList.add('is-in'));
}, 1500);

// ============================================================
// HERO CONTENT PARALLAX (desktop / non-reduced)
// ============================================================
if (window.ScrollTrigger && !REDUCED) {
  gsap.to('#heroContent', {
    yPercent: -10, opacity: 0.5, ease: 'none',
    scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 0.6 }
  });
  // Multi-plane depth: the hero video plane drifts slower than the content.
  // Overscan (scale) hides the edges while it travels. Desktop only.
  if (FX) {
    gsap.fromTo('#heroMedia',
      { yPercent: -5, scale: 1.06 },
      { yPercent: 9, scale: 1.12, ease: 'none',
        scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: 0.8 } });
  }
  // Atmosphere tile float — desktop only (one scrub per image is costly on touch).
  // Moves the TILE, not the image inside it: the tiles now hug the photo's own
  // height (nothing is cropped), so translating the <img> would have opened a
  // sliver of empty tile at the top or bottom.
  if (!NO_HOVER) {
    $$('.atmosphere-tile').forEach(tile => {
      gsap.fromTo(tile, { y: -8 }, { y: 8, ease: 'none',
        scrollTrigger: { trigger: tile, start: 'top bottom', end: 'bottom top', scrub: 1.5 } });
    });
  }
}

// ============================================================
// JOURNEY — HORIZONTAL PINNED (desktop ≥1025 only; stacks on touch/mobile)
// ============================================================
function initJourneyTimeline() {
  if (window.innerWidth < 1025 || NO_HOVER || REDUCED || !window.ScrollTrigger) return;
  const track = $('#journeyTrack');
  const wrap = $('#journeyTrackWrap');
  if (!track || !wrap) return;
  const distance = track.scrollWidth - wrap.offsetWidth + 80;
  if (distance <= 0) return;
  gsap.to(track, {
    x: -distance, ease: 'none',
    scrollTrigger: {
      trigger: wrap, start: 'top top',
      end: () => `+=${distance + window.innerHeight * 0.4}`,
      pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true
    }
  });
}
initJourneyTimeline();

// ============================================================
// SUNLIT DUST MOTES — canvas 2D, desktop only.
// The golden-hour answer to the old starfield: soft warm bokeh drifting on
// the sea breeze, with an occasional slow lens flare. Same cheap scaffold
// (DPR clamp, deterministic scatter, pauses off-screen); motes are drawn
// from one pre-rendered sprite rather than a per-frame gradient, so 150 of
// them still cost one drawImage each.
// ============================================================
function initMotes() {
  if (REDUCED || NO_HOVER || window.innerWidth < 1025) return;   // mobile shows the static CSS glints only
  const canvas = $('#heroMotes');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Colour comes from the --mote design token so a theme change carries here too.
  const tokenRaw = getComputedStyle(document.documentElement).getPropertyValue('--mote').trim();
  const rgb = (tokenRaw.match(/\d+\s*,\s*\d+\s*,\s*\d+/) || ['198, 150, 74'])[0];

  // Pre-rendered soft bokeh sprite: warm core fading to nothing at the edge.
  const SPR = 48;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = SPR;
  const sctx = sprite.getContext('2d');
  const sg = sctx.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
  sg.addColorStop(0, `rgba(255, 213, 148, 0.95)`);
  sg.addColorStop(0.35, `rgba(${rgb}, 0.55)`);
  sg.addColorStop(1, `rgba(${rgb}, 0)`);
  sctx.fillStyle = sg; sctx.fillRect(0, 0, SPR, SPR);

  let motes = [], flareT = 0, running = true, w = 0, h = 0;
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);

  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.max(1, w * DPR); canvas.height = Math.max(1, h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const count = Math.min(110, Math.floor(w * h / 13000));
    motes = Array.from({ length: count }, (_, i) => ({
      x: (i * 97.13) % w,                         // deterministic scatter (no Math.random dependency)
      y: (i * 61.7) % h,
      r: 2.2 + ((i * 13) % 10) / 10 * 6,          // bokeh orbs, not pin-prick stars
      base: 0.10 + ((i * 7) % 10) / 10 * 0.26,
      tw: 0.25 + ((i * 3) % 10) / 10 * 0.7,       // slow breathing, not a twinkle
      ph: (i % 12) / 12 * Math.PI * 2,            // phase
      drift: 0.05 + ((i * 5) % 10) / 10 * 0.10,   // sideways on the breeze
      bob: 0.12 + ((i * 11) % 10) / 10 * 0.22     // lazy vertical float
    }));
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  const sObs = new IntersectionObserver(es => { running = es[0].isIntersecting; });
  sObs.observe($('#hero'));

  let flare = null;
  function frame(t) {
    if (running) {
      const time = t * 0.001;
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        const a = m.base * (0.6 + 0.4 * Math.sin(time * m.tw + m.ph));
        m.x -= m.drift; if (m.x < -m.r) m.x = w + m.r;      // gentle leftward drift
        const y = m.y + Math.sin(time * m.bob + m.ph) * 6;  // float on the air
        ctx.globalAlpha = a;
        ctx.drawImage(sprite, m.x - m.r, y - m.r, m.r * 2, m.r * 2);
      }
      ctx.globalAlpha = 1;
      // Occasional slow lens flare drifting through the sun path
      if (!flare && time > flareT) {
        flareT = time + 9 + (Math.floor(time) % 6);
        flare = { x: w * 0.42 + (time % 1) * w * 0.24, y: h * 0.34 + (time % 0.7) * h * 0.2, life: 0 };
      }
      if (flare) {
        flare.life += 0.0045; flare.x += 0.22; flare.y -= 0.09;
        const fa = Math.sin(Math.min(1, flare.life) * Math.PI) * 0.30;   // fade in then out
        const R = 90;
        ctx.globalAlpha = Math.max(0, fa);
        ctx.drawImage(sprite, flare.x - R, flare.y - R, R * 2, R * 2);
        ctx.globalAlpha = 1;
        if (flare.life >= 1) flare = null;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ============================================================
// BOOKING BUILDER — session + format + days/times + focus, sent to Karine
// ============================================================
function sessionLabel(s) {
  if (!s) return 'a session';
  return `${s.title}${s.duration ? ' · ' + s.duration : ''}${s.enquire || !s.price ? '' : ' (' + priceAUD(content, s.price) + ')'}`;
}
function wireBooking() {
  const wrap = $('#bkSessions');
  const form = $('#bookingForm');
  if (!wrap || !form) return;
  const sessions = bookingSessions(content);
  const b = content.booking;
  // Off in the HTML until this runs. A Send pressed before then would make the browser
  // submit the form by itself, putting a name and phone number in the page address.
  form.querySelector('button[type="submit"]').disabled = false;

  const radios = $$('#bkFormat input');
  const online = radios.find(r => /Online/i.test(r.value));
  const inperson = radios.find(r => /person/i.test(r.value));
  const hint = $('#bkFormatHint');
  const platformBox = $('#bkPlatform');

  function applySelection() {
    const sel = wrap.querySelector('input[name="session"]:checked');
    $$('.bk-session', wrap).forEach(l => l.classList.toggle('is-selected', l.contains(sel)));
    const inPersonOnly = sel && sel.dataset.inperson === 'true';
    if (inPersonOnly && online && inperson) {
      inperson.checked = true;
      online.disabled = true;
      online.closest('.bk-radio').classList.add('is-disabled');
      hint.textContent = FORMAT_HINT.inPersonOnly;
    } else if (online) {
      online.disabled = false;
      online.closest('.bk-radio').classList.remove('is-disabled');
      hint.textContent = FORMAT_HINT.both;
    }
    // Platform only matters for an online session.
    const isOnlineNow = !!(online && online.checked && !online.disabled);
    if (platformBox) platformBox.hidden = !isOnlineNow;

    // Cash can only ever apply to an in-person session — online payment has to
    // be cleared BEFORE the session starts, which is her rule, not ours.
    // Same mechanism as the Reiki/Online gate above, reversed.
    const payRadios = $$('#bkPayOpts input');
    let bumped = false;
    payRadios.forEach(r => {
      const cashOnly = r.dataset.inperson === 'true';
      const blocked = cashOnly && isOnlineNow;
      r.disabled = blocked;
      r.closest('.bk-radio').classList.toggle('is-disabled', blocked);
      if (blocked && r.checked) { r.checked = false; bumped = true; }
    });
    // Never leave the group with nothing chosen after bumping cash off.
    if (bumped) {
      const next = payRadios.find(r => !r.disabled);
      if (next) next.checked = true;
    }
    const payHint = $('#bkPayHint');
    if (payHint && b.payment) {
      payHint.textContent = (isOnlineNow && b.payment.onlineHint) ? b.payment.onlineHint : (b.payment.hint || '');
    }
  }
  wrap.addEventListener('change', applySelection);
  $('#bkFormat').addEventListener('change', applySelection);
  window.addEventListener('pageshow', applySelection);   // a reload can hand back earlier choices
  applySelection();

  // Pre-select a session from the address, so another page can link straight to it:
  // /?book=reiki#book (the #book part brings the form into view). Accepts a service id
  // (its first option, same as data-book below) or `<service id>-<minutes>`, for example
  // readings-60. The length is used rather than the price, so a price change never breaks
  // a link. Anything else is ignored. This only ticks the box: it never submits or sends.
  const wanted = new URLSearchParams(location.search).get('book');
  const linked = wanted && sessions.find(s =>
    wanted === s.serviceId || (s.duration && wanted === `${s.serviceId}-${parseInt(s.duration, 10)}`));
  if (linked) {
    const box = $$('input[name="session"]', wrap).find(r => r.value === linked.id);
    if (box) { box.checked = true; applySelection(); }
  }

  // Pre-select a session when a service card's "Book" button is tapped.
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-book]');
    if (!a) return;
    const match = wrap.querySelector(`input[data-service="${a.dataset.book}"]`);
    if (match) { match.checked = true; applySelection(); }
  });

  const photo = initPhotoPicker();
  const outcome = initOutcomePanel(photo);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const sel = wrap.querySelector('input[name="session"]:checked');
    const s = sessions.find(x => x.id === (sel && sel.value));
    let fmt = (form.querySelector('input[name="format"]:checked') || {}).value || '';
    // Fold the chosen platform into the format line when the session is online.
    const isOnline = /online/i.test(fmt);
    const platform = (form.querySelector('input[name="platform"]:checked') || {}).value || '';
    if (isOnline && platform) fmt = `Online via ${platform}`;
    const when = $$('input[name="when"]:checked', form).map(i => i.value).join(', ');
    const focus = form.focus.value.trim();
    const questions = form.questions.value.trim();
    const name = form.name.value.trim();
    const phone = form.phone.value.trim();
    const pay = (form.querySelector('input[name="payment"]:checked') || {}).value || '';

    // The form carries `novalidate` and these two fields are `required`, which meant the
    // browser enforced nothing and the message went out as "My name: -" with no number
    // on it. A booking Karine cannot reply to is not a booking.
    const rules = (content.booking && content.booking.validation) || {};
    if (!name) { outcome.fieldError(form.name, rules.name); return; }
    outcome.fieldOk(form.name);
    if (!phone) { outcome.fieldError(form.phone, rules.phone); return; }
    outcome.fieldOk(form.phone);
    outcome.clearFieldError();

    let body = `Hi Karine! I'd like to book: ${sessionLabel(s)}. Format: ${fmt}.`;
    if (when) body += ` Times that suit me: ${when}.`;
    if (focus) body += ` I'd love you to focus on: ${focus}.`;
    if (questions) body += ` My questions: ${questions}.`;
    body += ` My name: ${name || '-'}${phone ? ', phone: ' + phone : ''}.`;
    if (pay) body += ` Paying by: ${pay}.`;
    // ⚠️ HONESTY: this line used to read "(Selfie attached.)" unconditionally,
    // so Karine was told a photo was coming even when none was. It now reports
    // what actually happened, so she knows when to chase one.
    const file = photo.file();
    body += file ? ` Photo: I'm sending one now.` : ` Photo: I haven't sent one yet.`;

    // ⭐ CAPTURE FIRST, HAND OFF SECOND, THEN SAY WHAT ACTUALLY HAPPENED.
    //
    // This used to be two lines: reveal a panel that said "Your message is on its way",
    // then set location.href to the sms: link. On a desktop the browser refuses that
    // link and does nothing at all, so the sentence was simply untrue and the enquiry
    // did not exist anywhere. A woman in Canada booked that way on 2026-09-16 and
    // Karine never heard from her. See content.booking.leadEndpoint for the full note.
    const btn = form.querySelector('button[type="submit"]');
    const btnLabel = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = (content.booking.sendingLabel || 'Sending…');
    }
    // Set only when the page has said "Karine has your booking" (booking.autoOpenMessages false).
    // The button then reads "Sent" and stays off until the visitor changes something in the form,
    // so a second tap cannot send the same booking twice.
    let keepSent = false;
    try {
      // ⚠️ ORDER MATTERS, AND IT IS NOT "AWAIT THE POST FIRST".
      //
      // Launching a non-http scheme like sms: needs the browser to still regard the tap as
      // a live user gesture, and that activation expires after a few seconds. Awaiting a
      // network round trip before it would put the slowest possible thing between the tap
      // and the hand-off — on exactly the poor overseas connections this fix is aimed at —
      // and could break the sms: launch on phones, where it currently works. So the POST is
      // STARTED here and not awaited: the hand-off happens within microtasks of the click,
      // and the request flies in parallel. We await its result afterwards, when all it
      // decides is which sentence to show.
      //
      // The contact details and the choices made with radio buttons, always. Since
      // 2026-12-08, when content.booking.sendFullDetails is true, the whole booking as well:
      // what they typed in the two boxes, how they are paying, whether a photo is coming, and
      // the exact message their own app is being opened with. A real booking reached Karine
      // that day with nothing behind it, because the visitor never pressed Send. See the note
      // on booking.sendFullDetails. The PHOTO itself is still never sent anywhere: `photo` is
      // only "sending" or "not_yet", a fact about the visitor's own phone.
      const lead = {
        slug: content.booking.leadSlug,
        name: name,
        phone: phone,
        session: sessionLabel(s),
        format: fmt,
        when: when,
        privacy_consent: true
      };
      if (content.booking.sendFullDetails === true) {
        lead.focus = firstChars(focus, 700);
        lead.questions = firstChars(questions, 700);
        lead.payment = pay;
        lead.photo = file ? 'sending' : 'not_yet';
        lead.message_text = firstChars(body, 1600);
      }

      // ⭐ NO AUTOMATIC HAND-OFF (2026-12-14, content.booking.autoOpenMessages === false).
      //
      // Since 8 Dec 2026 the server holds the whole booking and texts it to Karine, so opening
      // the visitor's messages app as well made people think they had to send it twice. Nicholas
      // agreed to stop, "as long as it always gets to her". So this branch WAITS for the answer
      // (nothing else is competing for the tap any more) and only says "Karine has your booking"
      // when the server says BOTH that it stored the booking and that its text to her phone was
      // accepted (`owner_texted`). Anything else, a refusal, a timeout, no signal, an old server
      // that does not send the flag, or a text that could not go, shows a "Text Karine now"
      // button instead. That button is a real sms: link with the full booking in it, so a tap
      // opens the messages app exactly as the old flow did. Either way there is a path to her.
      //
      // No automatic second try: a request that timed out here may still have reached the
      // server, and sending it again could give her the same booking twice.
      if (content.booking.autoOpenMessages === false) {
        const shrunkNow = (photoIsSent(content) && file) ? shrinkPhoto(file) : null;
        const reply = await postLeadFull(lead, 10000);
        const told = reply.ok && reply.ownerTexted === true;
        const sendingPhoto = !!(shrunkNow && reply.ok && reply.photoUpload);
        const panelId = outcome.showDirect({
          stored: reply.ok, told: told, name: name, body: body, file: file, uploading: sendingPhoto
        });
        if (sendingPhoto) {
          uploadPhoto(shrunkNow, reply.photoUpload.token)
            .then(ok => outcome.photoResult(panelId, ok));
        }
        keepSent = told;
        return;
      }

      const pending = postLeadFull(lead);
      const handOff = openMessagesApp(body);
      // ⭐ THE PHOTO TOO (2026-12-08, booking.sendPhoto). Shrinking starts only HERE, after the
      // line above has already launched the sms: link, so not even the decode can come between
      // the tap and the hand-off. It is local work: nothing is sent unless the server answers
      // the booking with an upload token, and the upload itself starts only after that answer.
      const shrunk = (photoIsSent(content) && file) ? shrinkPhoto(file) : null;
      const opened = await handOff;
      const answer = await pending;
      const uploading = !!(shrunk && answer.ok && answer.photoUpload);
      const shown = outcome.show({ stored: answer.ok, opened: opened, body: body, file: file, uploading: uploading });
      if (uploading) {
        // NOT awaited: the button comes back and the panel stays readable while it goes. The
        // panel says "on its way" until the server has answered, and only a 201 turns that into
        // "has reached Karine". Anything else, the 30 second timeout included, says it did not.
        uploadPhoto(shrunk, answer.photoUpload.token)
          .then(ok => outcome.photoResult(shown, ok));
      }
    } finally {
      if (btn && keepSent) {
        btn.textContent = ((content.booking.outcome || {}).sentLabel || 'Sent');
        const wake = () => {
          form.removeEventListener('input', wake);
          form.removeEventListener('change', wake);
          btn.disabled = false;
          btn.innerHTML = btnLabel;
        };
        form.addEventListener('input', wake);
        form.addEventListener('change', wake);
      } else if (btn) {
        btn.disabled = false;
        btn.innerHTML = btnLabel;
      }
    }
  });
}

// ============================================================
// LEAD CAPTURE + MESSAGES HAND-OFF
// ------------------------------------------------------------
// The two halves of sending a booking, each of which reports honestly on itself.
// ============================================================

// POST the enquiry and return whether the SERVER actually took it.
//
// ⚠️ Deliberately a JSON *string* with NO Content-Type header. That arrives as
// text/plain, which is a CORS-safelisted type, so this never fires a preflight —
// the same trick analytics.js uses. navigator.sendBeacon cannot be used here: what
// it returns means "queued inside the browser", not "the server has it", and the
// entire point of this change is to stop guessing about delivery.
async function postLead(lead) {
  return (await postLeadFull(lead)).ok;
}

// The same POST, returning what the answer said as well: { ok, photoUpload }. Added 2026-12-08
// for the photo, which needs the one-time token the platform puts in the booking's 201 answer
// when the visitor chose a photo (booking.sendPhoto). postLead above keeps its true/false for
// any other caller. `photoUpload` is null unless the answer carries a token of the exact shape
// the platform makes, so nothing odd in a reply can ever become part of a request.
//
// `ownerTexted` (2026-12-14) is true ONLY when the answer says `owner_texted: true`, which the
// platform sends when its text to the owner's phone was accepted. A missing flag, any other
// value, or an answer that cannot be read all count as false, so the page never claims she was
// told when nobody knows. `timeoutMs` is 6 seconds unless the caller is waiting on the answer
// and gives it longer (the no-hand-off branch of the submit handler gives it 10).
async function postLeadFull(lead, timeoutMs) {
  const url = content.booking && content.booking.leadEndpoint;
  if (!url) return { ok: false, photoUpload: null, ownerTexted: false };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs > 0 ? timeoutMs : 6000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      mode: 'cors',
      // keepalive so the request survives the messages app taking the screen, which is
      // the normal outcome on a phone and would otherwise cancel it in flight.
      keepalive: true,
      body: JSON.stringify(lead),
      signal: ctrl.signal
    });
    if (!res.ok) return { ok: false, photoUpload: null, ownerTexted: false };
    let photoUpload = null;
    let ownerTexted = false;
    try {
      const data = await res.json();
      const up = data && data.photo_upload;
      if (up && typeof up.token === 'string' && /^[A-Za-z0-9_-]{32,64}$/.test(up.token)) {
        photoUpload = { token: up.token };
      }
      ownerTexted = !!data && data.owner_texted === true;
    } catch (_) { /* an answer we cannot read still means the booking is stored */ }
    return { ok: true, photoUpload: photoUpload, ownerTexted: ownerTexted };
  } catch (_) {
    // Timed out, offline, blocked, refused. Every one of them means the same thing
    // to the person standing there: it did not arrive. Never report these as sent.
    return { ok: false, photoUpload: null, ownerTexted: false };
  } finally {
    clearTimeout(timer);
  }
}

// ⭐ SHRINK THE PHOTO BEFORE IT IS SENT (2026-12-08).
//
// A phone photo is often 3 to 12 MB; on a weak connection that is the difference between an
// upload that finishes and one that times out. Drawn onto a canvas at 1600 px on its longest side
// and saved as a JPEG at 0.85, it is usually a few hundred KB, and a canvas keeps nothing but the
// pixels, so the location and camera data are left behind on the phone. Modern browsers turn the
// image upright (its EXIF orientation) before drawing it, so it is not sent sideways. The server
// re-encodes it again whatever arrives; this is about speed and about not sending location at all.
//
// If the browser cannot decode the file (an iPhone HEIC photo outside Safari, for example),
// NOTHING is sent and the visitor is told to text it. Until a security review on 8 Dec 2026 the
// original file was sent instead, which carried its location and camera data with it, the very
// thing the canvas exists to leave behind. Resolves to a canvas JPEG, or null. Never rejects.
function shrinkPhoto(file) {
  const MAX_EDGE = 1600;
  return new Promise(resolve => {
    let url = null;
    const done = (blob) => { if (url) URL.revokeObjectURL(url); resolve(blob || null); };
    const giveUp = () => done(null);   // could not shrink it: send nothing, never the original
    try {
      url = URL.createObjectURL(file);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight;
          if (!w || !h) { giveUp(); return; }
          const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          // A transparent PNG would turn black in a JPEG; white matches what the server does.
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(blob => (blob ? done(blob) : giveUp()), 'image/jpeg', 0.85);
        } catch (_) {
          giveUp();
        }
      };
      img.onerror = giveUp;
      img.src = url;
    } catch (_) {
      giveUp();
    }
  });
}

// POST the photo with its one-time token. True ONLY when the server answered 201.
//
// ⚠️ A CORS "SIMPLE REQUEST", ON PURPOSE. A FormData body is sent as multipart/form-data, which is
// a CORS-safelisted type, and nothing here sets a header of its own, so the browser sends it
// straight away with no preflight (one fewer round trip on a weak phone connection). Do not add
// a header. No keepalive either: keepalive bodies are capped at 64 KB, and a photo is bigger.
//
// The 30 second limit covers the shrinking AND the upload. A slow, failed or refused upload
// resolves false, and the panel then tells the visitor to text the photo.
async function uploadPhoto(shrunk, token) {
  const url = content.booking && content.booking.leadEndpoint;
  if (!url || !token) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const timedOut = new Promise(resolve => ctrl.signal.addEventListener('abort', () => resolve(null)));
    const blob = await Promise.race([shrunk, timedOut]);
    if (!blob || ctrl.signal.aborted) return false;
    const form = new FormData();
    form.append('token', token);
    form.append('photo', blob, 'photo.jpg');
    const res = await fetch(`${url}/photo`, { method: 'POST', mode: 'cors', body: form, signal: ctrl.signal });
    return res.status === 201;
  } catch (_) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// The first `n` characters of a typed answer, counted the way a person counts them.
//
// The server caps these too (700 for each box, 1600 for the message) and refuses a request
// that is too large outright, which would lose the whole booking, so the site shortens first.
// Array.from walks whole characters: a plain .slice() counts UTF-16 halves and can cut an
// emoji in two, and half an emoji is a character the server's database cannot store.
function firstChars(text, n) {
  return Array.from(String(text || '')).slice(0, n).join('');
}

// Hand off to the visitor's own messages app, and report whether that happened.
//
// There is no API for "did this URL scheme launch". What there is: a real hand-off
// puts the page in the background, and a refused one leaves us sitting right here
// (Chrome logs "Not allowed to launch sms:..." and does nothing else). So watch for
// the page losing the screen, and treat a quiet timeout as a refusal. Erring this
// way is safe: the worst case is offering someone a copy of a message they have
// already got, which the wording below is written to survive.
function openMessagesApp(body) {
  return new Promise(resolve => {
    let settled = false;
    function finish(opened) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onLeave);
      resolve(opened);
    }
    function onVis() { if (document.hidden) finish(true); }
    function onLeave() { finish(true); }
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onLeave);
    const timer = setTimeout(() => finish(false), 1500);
    try {
      window.location.href = `${content.booking.smsHref}?&body=${encodeURIComponent(body)}`;
    } catch (_) {
      finish(false);
    }
  });
}

// ============================================================
// PHOTO PICKER + HAND-OFF
// ------------------------------------------------------------
// ⚠️ AN `sms:` LINK CANNOT CARRY A FILE. No web standard allows it. So the
// booking text goes by SMS (pre-addressed to her, nothing lost) and the photo
// is handed off separately through the visitor's OWN share sheet, straight
// into the same conversation.
//
// Until 8 Dec 2026 the image never left the device. Since then, with
// content.booking.sendPhoto and the platform's keep_photo switch both on, it is
// ALSO uploaded to Karine's private dashboard after the booking is stored (see
// shrinkPhoto / uploadPhoto above, and the note on booking.sendPhoto). The share
// sheet below is still offered whenever that upload did not happen.
// ============================================================
function initPhotoPicker() {
  const input   = $('#bkPhoto');
  const preview = $('#bkPhotoPreview');
  const thumb   = $('#bkPhotoThumb');
  const nameEl  = $('#bkPhotoName');
  const errEl   = $('#bkPhotoError');
  const btn     = $('#bkPhotoBtn');
  const remove  = $('#bkPhotoRemove');
  const panel   = $('#bkHandoff');
  const ph      = (content.booking && content.booking.photo) || {};

  let file = null;
  let objectUrl = null;

  // Same shape as the real return below, so a missing picker can never make the
  // outcome panel throw mid-send. A booking must survive a broken photo field.
  const noop = { file: () => null, canShare: () => false, showShare: () => {}, hideShare: () => {} };
  if (!input || !preview || !panel) return noop;

  function clearPreview() {
    // Always revoke before dropping the reference, or the blob leaks.
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
    file = null;
    thumb.removeAttribute('src');
    preview.hidden = true;
    if (btn) btn.hidden = false;
    // If they already sent once, retract the hand-off — it would otherwise sit
    // there asking them to send a photo they have just removed.
    panel.hidden = true;
    panel.classList.remove('is-open');
  }

  input.addEventListener('change', () => {
    const picked = input.files && input.files[0];
    errEl.hidden = true;
    if (!picked) { clearPreview(); return; }
    if (!picked.type || !picked.type.startsWith('image/')) {
      input.value = '';
      clearPreview();
      errEl.textContent = ph.notAnImage || 'That file is not a photo. Please choose an image.';
      errEl.hidden = false;
      return;
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    file = picked;
    objectUrl = URL.createObjectURL(file);
    thumb.src = objectUrl;
    nameEl.textContent = file.name;
    preview.hidden = false;
    if (btn) btn.hidden = true;
  });

  if (remove) {
    remove.addEventListener('click', () => {
      input.value = '';
      clearPreview();
      errEl.hidden = true;
    });
  }

  // Can this browser actually push a file into the share sheet? iOS Safari and
  // Android Chrome can; most desktops cannot. Checked per-file, as the spec
  // requires, and re-checked at hand-off time.
  function canShareFile(f) {
    try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: [f] })); }
    catch (_) { return false; }
  }

  const heading  = $('#bkHandoffHeading');
  const bodyEl   = $('#bkHandoffBody');
  const shareBtn = $('#bkHandoffBtn');

  if (shareBtn) {
    shareBtn.addEventListener('click', () => {
      if (!file) return;
      // ⚠️ navigator.share MUST be called directly inside the gesture, with no
      // await before it, or Safari rejects it as a non-user-activated share.
      // The File is already in hand, so nothing async is needed here.
      // Files only — the text already went by SMS; sharing it again would
      // duplicate the whole message in her thread.
      navigator.share({ files: [file] }).catch(err => {
        // Cancelling the share sheet is a choice, not a failure. Leave the
        // panel up so they can try again.
        if (err && err.name === 'AbortError') return;
        showFallback();
      });
    });
  }

  // ⚠️ showHandoff()/showFallback() USED TO LIVE HERE AND THEY LIED.
  // Both opened the panel with "Your message is on its way", and both ran BEFORE the
  // sms: link was attempted, so on every desktop they asserted a message that was
  // never sent. The panel is now owned by initOutcomePanel below, which is told what
  // actually happened before it says anything. All this exposes is the file and
  // whether the browser can share it.
  function showShare() {
    if (!file || !shareBtn) return;
    shareBtn.textContent = ph.handoffButton || 'Send my photo';
    shareBtn.hidden = false;
  }

  function hideShare() {
    if (shareBtn) shareBtn.hidden = true;
  }

  return {
    file: () => file,
    canShare: () => !!(file && canShareFile(file)),
    showShare,
    hideShare
  };
}

// ============================================================
// THE OUTCOME PANEL
// ------------------------------------------------------------
// Four things can happen when someone presses send, and this says which one did.
// Reaching Karine's system and opening the messages app succeed or fail
// independently, so there is no single sentence that is true in every case — which
// is exactly what the old code assumed. Never collapse these back into one.
// ============================================================
function initOutcomePanel(photo) {
  const panel   = $('#bkHandoff');
  const heading = $('#bkHandoffHeading');
  const bodyEl  = $('#bkHandoffBody');
  const help    = $('#bkHandoffHelp');
  const callEl  = $('#bkHandoffCall');
  const copyBtn = $('#bkHandoffCopy');
  const msgEl   = $('#bkHandoffMsg');
  const errEl   = $('#bkError');

  const noop = { show: () => 0, showDirect: () => 0, photoResult: () => {}, fieldError: () => {}, fieldOk: () => {}, clearFieldError: () => {} };
  if (!panel || !heading || !bodyEl) return noop;

  // The photo's own line (2026-12-08), made here rather than in index.html so the page markup
  // is unchanged. It sits under the body sentence and above the share button, inside the
  // panel's polite live region, so the change from "on its way" to the result is announced.
  let photoLine = $('#bkHandoffPhoto');
  if (!photoLine) {
    photoLine = document.createElement('p');
    photoLine.id = 'bkHandoffPhoto';
    photoLine.hidden = true;
    bodyEl.insertAdjacentElement('afterend', photoLine);
  }
  // The "Text Karine" link (2026-12-14), used only when booking.autoOpenMessages is false. A real
  // <a href="sms:..."> and not a script: a tap on a link opens the messages app on every phone,
  // where a hand-off started by script after waiting on the network can be refused. Made here,
  // like the photo line, so the page markup is unchanged. It is the big gold button when the
  // text is the only thing that reaches her, and a quiet one when it is just an extra.
  let textLink = $('#bkHandoffText');
  if (!textLink) {
    textLink = document.createElement('a');
    textLink.id = 'bkHandoffText';
    textLink.className = 'btn bk-handoff-text';
    textLink.hidden = true;
    photoLine.insertAdjacentElement('afterend', textLink);
  }
  // Which send the panel is showing. An upload that finishes after the visitor has sent again
  // must not write its result over the newer booking's panel.
  let showing = 0;
  // What the no-hand-off panel needs again later: when a photo upload fails after the panel has
  // opened (photoResult), and when the visitor taps the text link (the click handler below).
  let direct = null;

  const phone = (content.booking && content.booking.phone) || '';
  const fill = (t) => String(t || '').replace('{phone}', phone);
  const smsLink = (text) => `${(content.booking && content.booking.smsHref) || ''}?&body=${encodeURIComponent(text || '')}`;

  function setTextLink(label, message, primary) {
    const can = !!(label && content.booking && content.booking.smsHref);
    textLink.textContent = label || '';
    if (can) textLink.setAttribute('href', smsLink(message)); else textLink.removeAttribute('href');
    textLink.classList.toggle('btn-primary', !!primary);
    textLink.classList.toggle('btn-ghost', !primary);
    textLink.hidden = !can;
  }

  // After a tap on "Text Karine now": if the page loses the screen, the messages app took it,
  // and the panel says what is left to do. If it does not (a computer), nothing changes: the
  // call link and the message to copy are already showing. Same test openMessagesApp uses.
  textLink.addEventListener('click', () => {
    const mine = direct;
    if (!mine || mine.told) return;
    const o = (content.booking && content.booking.outcome) || {};
    const left = () => {
      if (!document.hidden) return;
      done();
      if (direct === mine) bodyEl.textContent = fill(o.directSmsOpened);
    };
    const done = () => { clearTimeout(timer); document.removeEventListener('visibilitychange', left); };
    const timer = setTimeout(done, 2500);
    document.addEventListener('visibilitychange', left);
  });

  function fieldError(field, message) {
    if (errEl) {
      errEl.textContent = message || '';
      errEl.hidden = !message;
    }
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      try { field.focus(); } catch (_) {}
    }
  }

  // Clear ONE field the moment it passes. Without this, fixing the name but leaving the
  // phone empty returns at the phone check and the name keeps its red border and its
  // aria-invalid, telling the visitor a corrected field is still wrong.
  function fieldOk(field) {
    if (field) field.removeAttribute('aria-invalid');
  }

  function clearFieldError() {
    if (errEl) { errEl.textContent = ''; errEl.hidden = true; }
    ['#bkName', '#bkPhone'].forEach(sel => {
      const el = $(sel);
      if (el) el.removeAttribute('aria-invalid');
    });
  }

  if (copyBtn && msgEl) {
    copyBtn.addEventListener('click', async () => {
      const o = (content.booking && content.booking.outcome) || {};
      try {
        // navigator.clipboard needs a secure context, which a phone on a plain http
        // preview will not have. Falling back to select() at least leaves the text
        // highlighted and ready to copy by hand rather than doing nothing.
        await navigator.clipboard.writeText(msgEl.value);
        copyBtn.textContent = o.copyDone || 'Copied';
      } catch (_) {
        msgEl.focus();
        msgEl.select();
        copyBtn.textContent = o.copyFailed || '';
      }
    });
  }

  function show({ stored, opened, body, file, uploading }) {
    const o  = (content.booking && content.booking.outcome) || {};
    const ph = (content.booking && content.booking.photo) || {};

    // `uploading` (2026-12-08) is only ever true when the booking was stored AND the server
    // gave an upload token, so the photo variants below only replace the two "stored" bodies.
    let headingText, bodyText;
    if (stored && opened)       { headingText = o.bothHeading;   bodyText = (uploading && o.bothBodyPhoto) || o.bothBody; }
    else if (stored && !opened) { headingText = o.storedHeading; bodyText = (uploading && o.storedBodyPhoto) || o.storedBody; }
    else if (!stored && opened) { headingText = o.smsHeading;    bodyText = o.smsBody; }
    else                        { headingText = o.noneHeading;   bodyText = o.noneBody; }

    // The photo is a separate fact and gets its own sentence, never folded into the
    // one above. When it is being uploaded, that sentence is its own line and starts as
    // "on its way" (photoResult below finishes it). Otherwise it is handed over phone to
    // phone, exactly as before 2026-12-08.
    let text = fill(bodyText);
    if (file && !uploading) text = `${text} ${fill(photo.canShare() ? ph.photoShare : ph.photoManual)}`;

    heading.textContent = fill(headingText);
    bodyEl.textContent  = text;
    photoLine.textContent = uploading ? fill(ph.uploading) : '';
    photoLine.hidden = !uploading;
    direct = null;
    setTextLink('', '', false);

    if (file && !uploading && photo.canShare()) photo.showShare(); else photo.hideShare();

    // Everything needed to finish this by hand, shown whenever the messages app did
    // not open — the case that used to disappear without trace.
    const needsHelp = !opened;
    if (help) {
      if (needsHelp) {
        if (callEl) {
          callEl.textContent = fill(o.callLabel);
          callEl.setAttribute('href', (content.booking && content.booking.phoneHref) || '');
        }
        if (copyBtn) copyBtn.textContent = o.copyButton || '';
        if (msgEl) msgEl.value = body || '';
      }
      help.hidden = !needsHelp;
    }

    panel.hidden = false;
    // One frame so the reveal transition has something to animate from.
    // ⚠️ No requestAnimationFrame loop here — a single frame, then done.
    requestAnimationFrame(() => panel.classList.add('is-open'));
    try { panel.focus({ preventScroll: true }); } catch (_) {}
    showing += 1;
    return showing;
  }

  // The upload's answer (2026-12-08). `ok` is true ONLY for a 201 from the server. A photo that
  // did not go through gets the share button back where the browser can share files, so the
  // visitor can send it straight into their conversation with her.
  function photoResult(id, ok) {
    if (id !== showing) return;
    const ph = (content.booking && content.booking.photo) || {};
    photoLine.textContent = fill(ok ? ph.uploaded : ph.uploadFailed);
    photoLine.hidden = false;
    if (ok) return;
    if (direct) {
      // No hand-off happened, so there is no conversation for the share sheet to drop the photo
      // into. When she already has the booking, the quiet link becomes "Text Karine your photo".
      // When she does not, the gold "Text Karine now" button stays, and the line under the
      // booking sentence has just told them the photo needs texting too.
      if (direct.told) {
        const o = (content.booking && content.booking.outcome) || {};
        setTextLink(o.textPhotoButton, String(o.textPhotoMessage || '').replace('{name}', () => direct.name), false);
      }
      return;
    }
    if (photo.canShare()) photo.showShare();
  }

  // ⭐ THE PANEL WHEN THE MESSAGES APP IS NOT OPENED FOR THEM (2026-12-14, autoOpenMessages false).
  //
  // Three cases, and only the first may say she has the booking:
  //   told              the server stored it AND its text to her phone was accepted.
  //   stored, not told  it is in her dashboard, but nothing has made her phone buzz.
  //   not stored        nothing reached the server (no signal, a timeout, a refusal).
  // In the last two the visitor's own text is what reaches her, so the full booking goes in the
  // gold button and the call link and the copy box are shown for anyone on a computer. In the
  // first the link is only an extra, with a short message, because sending the whole booking
  // again is exactly the double-up this change removes.
  function showDirect({ stored, told, name, body, file, uploading }) {
    const o  = (content.booking && content.booking.outcome) || {};
    const ph = (content.booking && content.booking.photo) || {};
    // The name goes in through a function: as a plain replacement string, a "$&" typed into the
    // name box would be read as a pattern by String.replace.
    const named = (t) => String(t || '').replace('{name}', () => name || '');

    let headingText, text;
    if (told) {
      headingText = o.directHeading;
      text = fill(o.directBody);
      if (!file) text = `${text} ${fill(o.directNoPhoto)}`;
      else if (!uploading) text = `${text} ${fill(ph.uploadFailed)}`;
      const photoStillNeeded = !file || !uploading;
      setTextLink(photoStillNeeded ? o.textPhotoButton : o.textAlsoButton,
                  named(photoStillNeeded ? o.textPhotoMessage : o.textAlsoMessage), false);
    } else {
      headingText = stored ? o.directStoredHeading : o.directNoneHeading;
      text = fill(stored ? o.directStoredBody : o.directNoneBody);
      if (file && !uploading) text = `${text} ${fill(o.directPhotoAttach)}`;
      setTextLink(o.textNowButton, body, true);
    }

    heading.textContent = fill(headingText);
    bodyEl.textContent  = text;
    photoLine.textContent = uploading ? fill(ph.uploading) : '';
    photoLine.hidden = !uploading;
    photo.hideShare();

    if (help) {
      if (!told) {
        if (callEl) {
          callEl.textContent = fill(o.callLabel);
          callEl.setAttribute('href', (content.booking && content.booking.phoneHref) || '');
        }
        if (copyBtn) copyBtn.textContent = o.copyButton || '';
        if (msgEl) msgEl.value = body || '';
      }
      help.hidden = told;
    }

    direct = { told: told, name: name || '' };
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('is-open'));
    // The panel is the only thing that says what happened now, so it has to be on screen.
    // Focus without scrolling first (the same call show() makes), then bring it into view the
    // way every in-page link on this site scrolls: through Lenis, which owns the scroll position.
    try { panel.focus({ preventScroll: true }); } catch (_) {}
    try {
      const box = panel.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight) {
        // 72px clears the fixed header and leaves the most room under it: the not-yet-sent
        // panel is tall (sentence, gold button, call link, copy box) and the button must show.
        if (lenis && lenis.scrollTo) lenis.scrollTo(panel, { offset: -72, duration: REDUCED ? 0 : 0.6 });
        else panel.scrollIntoView({ block: 'start' });
      }
    } catch (_) {}
    showing += 1;
    return showing;
  }

  return { show, showDirect, photoResult, fieldError, fieldOk, clearFieldError };
}

// ============================================================
// SCROLL PENDULUM — the signature moment. Karine's REAL pendulum hangs in
// the welcome band and swings from the momentum of your scroll, then settles
// back to true when you stop. Damped spring, not a simulation: the pivot only
// moves vertically in reality, so this is a designed response, tuned to feel
// like the pendulum is reading you.
//
// ⚠️ Integrated on the SAME gsap.ticker that drives Lenis. Never add a second
// requestAnimationFrame here — that is the mobile-smoothness ship blocker.
// ============================================================
function initScrollPendulum() {
  const host = $('#welcome');
  if (!host || REDUCED || !window.gsap || $('.swing', host)) return;

  const wrap = document.createElement('div');
  wrap.className = 'swing';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = '<img class="swing-img" src="assets/hero/pendulum-cutout.webp" alt="" decoding="async">';
  host.appendChild(wrap);

  // Degrees of travel either side.
  //
  // ⚠️ THIS NUMBER IS GEOMETRICALLY TIED TO `.swing`'s `right` OFFSET IN CSS.
  // The image is much taller than it is wide, so at angle θ its bottom tip
  // sweeps sideways by height·sinθ. At the old 15° that was 139px of travel on
  // a pendulum sitting only 72px from the edge of the band, and
  // `.welcome { overflow: hidden }` sliced 65.6px off the crystal cone at the
  // far end of every swing.
  // The cutout was re-matted on 2026-08-11 (288x1082, whole pendulum, 24px of
  // transparent margin all round) so the clearance was re-measured against the
  // real alpha rather than the box: at 15° the content reaches 122.0px right of
  // the pivot with 185.8px of room. CSS reserves `--swing-w * 1` for that — see
  // the long note on `.swing` in styles.css before touching either number.
  // Phones cannot spare that much width, so the arc is tightened there instead.
  // Change one, recheck the other.
  //
  // ⚠️ MAX CLAMPS THE TARGET, NOT THE ANGLE. The spring below overshoots its
  // target by up to 1.495x before it settles, so the real travel is ±22.43° on
  // desktop and ±11.96° on mobile, not ±15/±8. That is an asymptote — no scroll
  // speed goes past it. Measure any arc-clearance change at the overshoot
  // figure; measuring at MAX under-reserves by a third.
  const MAX = window.innerWidth <= 640 ? 8 : 15;
  let angle = 0, vel = 0, smoothed = 0, lastY = window.scrollY, visible = false;

  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { rootMargin: '120px' });
  io.observe(host);

  gsap.ticker.add(() => {
    const y = window.scrollY;
    const dy = y - lastY;
    lastY = y;
    if (!visible) return;                       // no work while it is off-screen
    smoothed += (dy - smoothed) * 0.2;          // ease the raw delta so it never jitters
    const target = Math.max(-MAX, Math.min(MAX, smoothed * 0.55));
    vel += (target - angle) * 0.06;             // spring toward where the scroll pushes it
    vel *= 0.9;                                 // damping, so it settles instead of ringing
    angle += vel;
    wrap.style.setProperty('--a', angle.toFixed(3) + 'deg');
  });
}

// ============================================================
// RISING-SUN SCROLL DIAL — the golden-hour progress motif (desktop / FX)
// A gold sun that rises as you journey down the page.
// ============================================================
function initSunDial() {
  if (!FX || $('.sun-dial')) return;
  const dial = document.createElement('div');
  dial.className = 'sun-dial'; dial.setAttribute('aria-hidden', 'true');
  dial.innerHTML = '<div class="sun-disc"><div class="sun-shadow"></div></div>';
  document.body.appendChild(dial);
  const shadow = dial.querySelector('.sun-shadow');
  requestAnimationFrame(() => dial.classList.add('is-ready'));
  function update() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    shadow.style.setProperty('--p', p.toFixed(3));
  }
  update();
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
}

// ============================================================
// SHORELINE — a flowing horizon line drawn behind the closing CTA.
// The daylight replacement for the old constellation: same draw-on
// machinery, a curve instead of a star map, with three sun glints
// resting on it. Draws once as it enters view; static + visible
// under reduced motion.
// ============================================================
function initConstellation() {
  const cta = $('#cta');
  if (!cta || $('.constellation', cta)) return;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'constellation');
  svg.setAttribute('viewBox', '0 0 1200 520');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('aria-hidden', 'true');
  // A long, lazy shoreline sweep. The glints sit ON the curve, so if you
  // retune the bezier move these with it.
  // Sits low in the viewBox so it reads as a horizon under the copy rather
  // than a line through it. Glints are points ON the curve; move them with it.
  const d = 'M -40 470 C 220 412, 430 522, 660 462 S 1010 372, 1240 430';
  const glints = [[321, 467], [660, 462], [950, 402]];
  svg.innerHTML =
    `<path class="c-line" d="${d}"></path>` +
    glints.map(p => `<circle class="c-star" cx="${p[0]}" cy="${p[1]}" r="3.6"></circle>`).join('');
  cta.insertBefore(svg, cta.firstChild);
  const line = svg.querySelector('.c-line');
  if (line.getTotalLength) line.style.setProperty('--len', Math.ceil(line.getTotalLength()));
  const cio = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) { svg.classList.add('is-in'); cio.disconnect(); } });
  }, { threshold: 0.25 });
  cio.observe(cta);
}

// ============================================================
// KICK OFF
// ============================================================
initMotes();
initSunDial();
initConstellation();
initScrollPendulum();

runOverture().then(() => { if (window.ScrollTrigger) ScrollTrigger.refresh(); });

let resizeT;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => { if (window.ScrollTrigger) ScrollTrigger.refresh(); }, 200);
});
