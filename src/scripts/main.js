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

function isEnglishPage() {
  return /^en\b/i.test(document.documentElement.lang || '');
}

function getLightboxTriggerLabel(img) {
  const alt = (img.getAttribute('alt') || '').trim();
  if (isEnglishPage()) {
    return alt ? `Enlarge image: ${alt}` : 'Enlarge image';
  }
  return alt ? `放大查看：${alt}` : '放大查看图片';
}

function wrapLightboxImages() {
  const images = document.querySelectorAll('.sl-markdown-content img');
  images.forEach((img) => {
    if (img.dataset.lightboxBound === 'true' || img.closest('button.ttrpg-lightbox-trigger')) {
      return;
    }
    if (img.closest('button')) return;

    const wrapTarget =
      img.parentElement && img.parentElement.tagName === 'PICTURE' ? img.parentElement : img;
    const parentLink = wrapTarget.closest('a');
    const href = parentLink ? parentLink.getAttribute('href') : null;
    const isImageLink = Boolean(href && /\.(png|jpe?g|webp|svg|gif|avif)($|\?)/i.test(href));
    const isHashLink = Boolean(href && href.startsWith('#'));
    const isSelfSrc = Boolean(href && href === img.getAttribute('src'));

    if (parentLink && !isImageLink && !isHashLink && !isSelfSrc) {
      return;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ttrpg-lightbox-trigger';
    btn.setAttribute('aria-label', getLightboxTriggerLabel(img));

    if (parentLink) {
      if (parentLink.children.length === 1 && parentLink.textContent.trim() === '') {
        parentLink.replaceWith(btn);
        btn.appendChild(wrapTarget);
      } else {
        return;
      }
    } else if (wrapTarget.parentNode) {
      wrapTarget.parentNode.insertBefore(btn, wrapTarget);
      btn.appendChild(wrapTarget);
    }

    img.dataset.lightboxBound = 'true';
  });
}

function bindLightboxLoader() {
  if (lightboxDelegated) return;
  lightboxDelegated = true;

  document.addEventListener('click', async (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;
    const trigger = target.closest('button.ttrpg-lightbox-trigger');
    if (!trigger) return;
    const img = trigger.querySelector('img');
    if (!img) return;

    e.preventDefault();
    e.stopPropagation();
    const { openLightbox } = await import('./lightbox.js');
    openLightbox(img.dataset.fullSrc || img.src || img.currentSrc, img.alt, trigger);
  });
}

function hydratePage() {
  initSiteUX();
  initSearchUX();
  bindDiceRollerLoader();
  wrapLightboxImages();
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
