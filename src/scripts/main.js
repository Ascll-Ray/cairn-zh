import { initSiteUX } from './site-ux.js';
import { initSearchUX } from './search-ux.js';

let lightboxDelegated = false;
let diceDelegated = false;

function bindDiceRollerLoader() {
  if (diceDelegated) return;
  diceDelegated = true;

  document.addEventListener('click', async (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const diceBtn = target.closest('button.dice-roll');
    if (diceBtn) {
      e.stopPropagation();
      const { handleDiceButtonClick } = await import('./dice-roller.js');
      handleDiceButtonClick(diceBtn);
      return;
    }

    const tableBtn = target.closest('button.cairn-table-roll-btn');
    if (tableBtn) {
      e.stopPropagation();
      const { handleTableRollButtonClick } = await import('./dice-roller.js');
      handleTableRollButtonClick(tableBtn);
    }
  });
}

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
  bindDiceRollerLoader();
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
