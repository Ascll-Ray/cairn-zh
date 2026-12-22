let dialog = null;
let overlayImg = null;
let toolbar = null;
let closeBtn = null;
let zoomResetBtn = null;

// Zoom & Pan State
let scale = 1.0;
let translateX = 0;
let translateY = 0;
let isDragging = false;
let isPointerDown = false;
let dragMoved = false;
let startX = 0;
let startY = 0;
let downX = 0;
let downY = 0;

// Touch Pinch State
let touchStartDist = 0;
let touchStartScale = 1.0;

function updateTransform(animate = false) {
  if (!overlayImg) return;
  overlayImg.style.transition = animate
    ? 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
    : 'none';
  overlayImg.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale})`;

  if (zoomResetBtn) {
    zoomResetBtn.textContent = `${Math.round(scale * 100)}% 重置`;
  }

  if (scale > 1.05) {
    overlayImg.style.cursor = isDragging ? 'grabbing' : 'grab';
  } else {
    overlayImg.style.cursor = 'zoom-in';
  }
}

function clampTranslation() {
  if (!overlayImg) return;
  const maxDragX = Math.max(0, (overlayImg.offsetWidth * scale - window.innerWidth) / 2) + 120;
  const maxDragY = Math.max(0, (overlayImg.offsetHeight * scale - window.innerHeight) / 2) + 120;
  translateX = Math.max(-maxDragX, Math.min(maxDragX, translateX));
  translateY = Math.max(-maxDragY, Math.min(maxDragY, translateY));
}

function setZoom(newScale, animate = true) {
  scale = Math.min(4.0, Math.max(0.8, Math.round(newScale * 100) / 100));
  if (scale <= 1.02) {
    translateX = 0;
    translateY = 0;
  } else {
    clampTranslation();
  }
  updateTransform(animate);
}

function resetZoom(animate = true) {
  scale = 1.0;
  translateX = 0;
  translateY = 0;
  updateTransform(animate);
}

function closeLightbox() {
  if (dialog && dialog.open) {
    dialog.close();
  }
}

function installClosedByFallback(el) {
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const isOutside = (e) => {
    const target = e.target;
    if (toolbar && toolbar.contains(target)) return false;
    if (closeBtn && closeBtn.contains(target)) return false;
    const r = el.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  let pressedOutside = false;
  el.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e);
  });
  el.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e)) {
      el.close();
    }
    pressedOutside = false;
  });
}

function createToolBtn(html, title, onClick, ariaLabel = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ttrpg-lightbox-tool-btn';
  btn.title = title;
  if (ariaLabel) {
    btn.setAttribute('aria-label', ariaLabel);
  }
  btn.innerHTML = html;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return btn;
}

function initLightbox() {
  if (dialog) return;

  dialog = document.createElement('dialog');
  dialog.id = 'ttrpg-lightbox-overlay';
  dialog.setAttribute('closedby', 'any');
  dialog.setAttribute('aria-label', '图片放大预览');

  overlayImg = document.createElement('img');
  overlayImg.className = 'ttrpg-lightbox-img';
  overlayImg.alt = 'Enlarged TTRPG Map / Illustration';
  overlayImg.setAttribute('draggable', 'false');

  closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ttrpg-lightbox-close';
  closeBtn.setAttribute('aria-label', '关闭图片 (ESC 或点击外侧背景)');
  closeBtn.title = '关闭 (ESC)';
  closeBtn.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeLightbox();
  });

  toolbar = document.createElement('div');
  toolbar.id = 'ttrpg-lightbox-toolbar';

  const zoomOutBtn = createToolBtn(
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
    '缩小 (滚轮向下)',
    () => setZoom(scale - 0.25, true),
    '缩小 (滚轮向下)'
  );

  zoomResetBtn = createToolBtn('100% 重置', '点击重置原始大小与居中', () => resetZoom(true));
  zoomResetBtn.classList.add('ttrpg-lightbox-reset-btn');

  const zoomInBtn = createToolBtn(
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
    '放大 (滚轮向上)',
    () => setZoom(scale + 0.25, true),
    '放大 (滚轮向上)'
  );

  const divider = document.createElement('span');
  divider.className = 'ttrpg-lightbox-divider';

  const closeToolBtn = createToolBtn(
    '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg><span>关闭</span>',
    '关闭 (ESC)',
    closeLightbox
  );

  toolbar.appendChild(zoomOutBtn);
  toolbar.appendChild(zoomResetBtn);
  toolbar.appendChild(zoomInBtn);
  toolbar.appendChild(divider);
  toolbar.appendChild(closeToolBtn);

  dialog.appendChild(overlayImg);
  dialog.appendChild(closeBtn);
  dialog.appendChild(toolbar);
  document.body.appendChild(dialog);

  overlayImg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    isPointerDown = true;
    dragMoved = false;
    downX = e.clientX;
    downY = e.clientY;
    startX = e.clientX - translateX;
    startY = e.clientY - translateY;
    try {
      overlayImg.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
  });

  overlayImg.addEventListener('pointermove', (e) => {
    if (!isPointerDown) return;
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dist > 6) {
      dragMoved = true;
      if (scale > 1.0) {
        isDragging = true;
        translateX = e.clientX - startX;
        translateY = e.clientY - startY;
        clampTranslation();
        updateTransform(false);
      }
    }
  });

  overlayImg.addEventListener('pointerup', (e) => {
    if (!isPointerDown) return;
    isPointerDown = false;
    isDragging = false;
    try {
      overlayImg.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore capture release errors
    }

    if (!dragMoved) {
      if (scale <= 1.05) {
        scale = 2.5;
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        translateX = (cx - e.clientX) * 1.3;
        translateY = (cy - e.clientY) * 1.3;
        clampTranslation();
        updateTransform(true);
      } else {
        resetZoom(true);
      }
    } else {
      updateTransform(false);
    }
  });

  overlayImg.addEventListener('pointercancel', () => {
    isPointerDown = false;
    isDragging = false;
    updateTransform(false);
  });

  dialog.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.22 : -0.22;
      setZoom(scale + delta, false);
    },
    { passive: false }
  );

  dialog.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 2) {
        touchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        touchStartScale = scale;
      }
    },
    { passive: true }
  );

  dialog.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length === 2 && touchStartDist > 0) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        setZoom(touchStartScale * (dist / touchStartDist), false);
      }
    },
    { passive: true }
  );

  dialog.addEventListener(
    'touchend',
    (e) => {
      if (e.touches.length < 2) {
        touchStartDist = 0;
      }
    },
    { passive: true }
  );

  dialog.addEventListener('close', () => {
    isPointerDown = false;
    isDragging = false;
    resetZoom(false);
    overlayImg.classList.remove('is-active');
    overlayImg.removeAttribute('src');
  });

  installClosedByFallback(dialog);
}

export function openLightbox(src, alt) {
  initLightbox();
  resetZoom(false);
  overlayImg.src = src;
  if (alt) overlayImg.alt = alt;
  overlayImg.classList.add('is-active');
  if (!dialog.open) {
    dialog.showModal();
  }
  updateTransform(false);
}
