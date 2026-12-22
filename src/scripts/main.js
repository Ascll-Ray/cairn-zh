import { initSiteUX } from './site-ux.js';
import { initSearchUX } from './search-ux.js';
import { initDiceRoller } from './dice-roller.js';

let lightboxDelegated = false;

function bindLightboxLoader() {
  if (lightboxDelegated) return;
  lightboxDelegated = true;

  document.addEventListener('click', async (e) => {
    const target = e.target;
    if (!(target instanceof HTMLImageElement)) return;
    const content = target.closest('.sl-markdown-content');
    if (!content) return;

    const parentLink = target.closest('a');
    const href = parentLink ? parentLink.getAttribute('href') : null;
    const isImageLink = href && /\.(png|jpe?g|webp|svg|gif|avif)($|\?)/i.test(href);
    const isHashLink = href && href.startsWith('#');
    if (!parentLink || isImageLink || isHashLink || href === target.getAttribute('src')) {
      e.preventDefault();
      e.stopPropagation();
      const { openLightbox } = await import('./lightbox.js');
      openLightbox(target.dataset.fullSrc || target.src || target.currentSrc, target.alt);
    }
  });
}

function hydratePage() {
  initSiteUX();
  initSearchUX();
  initDiceRoller();
  bindLightboxLoader();

  if (document.querySelector('.sl-markdown-content h2#怪物分类, .sl-markdown-content h2#monster-categories')) {
    import('./bestiary-filter.js').then(({ initBestiaryFilter }) => initBestiaryFilter());
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', hydratePage);
} else {
  hydratePage();
}

document.addEventListener('astro:page-load', hydratePage);
