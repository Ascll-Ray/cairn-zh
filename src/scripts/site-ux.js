let scrollBound = false;
let backToTopBtn = null;

function checkScroll() {
  if (!backToTopBtn) return;
  backToTopBtn.classList.toggle('visible', window.scrollY > 400);
}

function ensureBackToTopButton() {
  backToTopBtn = document.getElementById('cairn-back-to-top');
  if (!backToTopBtn) {
    backToTopBtn = document.createElement('button');
    backToTopBtn.id = 'cairn-back-to-top';
    backToTopBtn.type = 'button';
    backToTopBtn.title = '返回顶部';
    backToTopBtn.setAttribute('aria-label', '返回页面顶部');
    backToTopBtn.textContent = '↑';
    backToTopBtn.addEventListener('click', () => {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    });
    document.body.appendChild(backToTopBtn);
  }

  // Bind scroll listener once so astro:page-load never stacks duplicate handlers.
  if (!scrollBound) {
    scrollBound = true;
    window.addEventListener('scroll', checkScroll, { passive: true });
  }
  checkScroll();
}

export function initSiteUX() {
  ensureBackToTopButton();
}
