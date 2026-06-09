// ═══════════════════════════════════════════════════════
// DRAGGABLE.JS — Drag handler untuk floating chatbot bubble + panel
// Posisi disimpan ke State (yang di-sync ke backend)
// ═══════════════════════════════════════════════════════

const Draggable = {
  /**
   * Make element draggable. Handle = element yang menerima drag event.
   * Target = element yang berpindah posisi (default = handle).
   */
  make(handle, target = null, onMove = null, onEnd = null) {
    target = target || handle;
    let isDragging = false;
    let dragOffsetX = 0, dragOffsetY = 0;
    let hasMoved = false;
    let startX = 0, startY = 0;

    const onPointerDown = (e) => {
      // Skip kalau clicked di dalam button atau interactive element
      if (e.target.closest('button, input, textarea, .chatbot-actions')) return;
      isDragging = true;
      hasMoved = false;
      const rect = target.getBoundingClientRect();
      dragOffsetX = e.clientX - rect.left;
      dragOffsetY = e.clientY - rect.top;
      startX = e.clientX;
      startY = e.clientY;
      target.classList.add('dragging');
      e.preventDefault();
    };

    const onPointerMove = (e) => {
      if (!isDragging) return;
      // Detect "movement" — kalau geser >5px, treat sebagai drag (bukan click)
      if (!hasMoved &&
          (Math.abs(e.clientX - startX) > 5 || Math.abs(e.clientY - startY) > 5)) {
        hasMoved = true;
      }
      const x = e.clientX - dragOffsetX;
      const y = e.clientY - dragOffsetY;
      // Constraint ke viewport
      const maxX = window.innerWidth - target.offsetWidth;
      const maxY = window.innerHeight - target.offsetHeight;
      const clampedX = Math.max(0, Math.min(x, maxX));
      const clampedY = Math.max(0, Math.min(y, maxY));
      target.style.left = clampedX + 'px';
      target.style.top = clampedY + 'px';
      target.style.right = 'auto';
      target.style.bottom = 'auto';
      if (onMove) onMove(clampedX, clampedY);
    };

    const onPointerUp = (e) => {
      if (!isDragging) return;
      isDragging = false;
      target.classList.remove('dragging');
      if (hasMoved && onEnd) {
        const rect = target.getBoundingClientRect();
        onEnd(rect.left, rect.top);
      }
      // Kalau tidak move (cuma klik), biarkan event click bubble normal
      target._dragJustHappened = hasMoved;
      setTimeout(() => { target._dragJustHappened = false; }, 50);
    };

    handle.addEventListener('mousedown', onPointerDown);
    document.addEventListener('mousemove', onPointerMove);
    document.addEventListener('mouseup', onPointerUp);

    // Touch support
    handle.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      onPointerDown({ clientX: t.clientX, clientY: t.clientY,
                       target: e.target, preventDefault: () => e.preventDefault() });
    });
    document.addEventListener('touchmove', (e) => {
      if (!isDragging) return;
      const t = e.touches[0];
      onPointerMove({ clientX: t.clientX, clientY: t.clientY });
    });
    document.addEventListener('touchend', (e) => {
      onPointerUp({ clientX: 0, clientY: 0 });
    });
  },

  /** Restore posisi yang tersimpan */
  restorePosition(el, x, y) {
    if (x !== null && y !== null && x !== undefined && y !== undefined) {
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    }
  },
};
