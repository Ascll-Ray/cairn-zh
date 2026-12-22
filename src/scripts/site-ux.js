let scrollBound = false;
let backToTopBtn = null;

function focusPageTop() {
  const target =
    document.querySelector('main h1') ||
    document.querySelector('main') ||
    document.querySelector('[id="_top"]');
  if (!target) return;

  const hadTabIndex = target.hasAttribute('tabindex');
  if (!hadTabIndex) {
    target.setAttribute('tabindex', '-1');
  }
  target.focus({ preventScroll: true });
  if (!hadTabIndex) {
    target.addEventListener(
      'blur',
      () => {
        target.removeAttribute('tabindex');
      },
      { once: true }
    );
  }
}

function checkScroll() {
  if (!backToTopBtn) return;
  const isVisible = window.scrollY > 400;
  if (!isVisible && document.activeElement === backToTopBtn) {
    focusPageTop();
  }
  backToTopBtn.classList.toggle('visible', isVisible);
  backToTopBtn.hidden = !isVisible;
  backToTopBtn.inert = !isVisible;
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
    backToTopBtn.hidden = true;
    backToTopBtn.inert = true;
    backToTopBtn.addEventListener('click', () => {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
      focusPageTop();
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
